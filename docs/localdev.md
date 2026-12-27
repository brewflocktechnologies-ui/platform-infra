# Local developer setup

How to get the whole platform running on a developer laptop: what to clone, how to get the settings from the master
laptop, and the order to start things in. Written for Windows with Docker Desktop; macOS and Linux notes are at the end.

The platform is one product made of several repositories. Locally it runs as one Docker stack (database, gateway,
identity, messaging) plus the services and the dashboard.

```
Browser ─► Traefik (:80) ─┬─ agentweb.platform.localhost ─► dashboard (Vite dev server, :5173)
                          │                     └─ /bff ─► platform-admin-bff ─► Keycloak, Valkey, platform-core
                          ├─ api.platform.localhost ─────► platform-core ─► PostgreSQL, NATS, Centrifugo, Unleash
                          └─ auth.platform.localhost ────► Keycloak
```

## 1. What you need installed

| Tool | Version | Used for |
|---|---|---|
| Docker Desktop | current, 8 GB or more given to Docker | every service of the stack, the app containers |
| Git and Git Bash | current | cloning; the start scripts are bash |
| GitHub account in the `brewflocktechnologies-ui` organization | | the repositories, and the design-system package |
| Node.js | 22.12 or newer (24 works) | the dashboard and the chat test tools |
| pnpm | 10.19, through Corepack: `corepack enable` then `corepack prepare pnpm@10.19.0 --activate` | the dashboard |
| JDK 25 and Maven | JDK 25, Maven 3.9 | only to run or test `platform-core` outside Docker (`mvn verify`) |
| Go | 1.27.5 | only to run or test `platform-admin-bff` outside Docker (`go test ./...`) |
| Bruno (optional) | current | the API collection in `platform-core/BRUNO` |

Ports 80, 5432, 5173, 6379 and 8180 must be free (stop local web servers and PostgreSQL).

## 2. What to clone

Pick one folder as the platform root (the examples use `E:\AGENTICAI-SUPPORT-PLATFORM`; any folder works). The
folder names matter: the scripts find each other by these relative paths.

```powershell
mkdir E:\AGENTICAI-SUPPORT-PLATFORM; cd E:\AGENTICAI-SUPPORT-PLATFORM
git clone https://github.com/brewflocktechnologies-ui/platform-infra.git INFRA\platform-infra
git clone https://github.com/brewflocktechnologies-ui/platform-db.git    DB\platform-db
git clone https://github.com/brewflocktechnologies-ui/platform-core.git  BE\platform-core
git clone https://github.com/brewflocktechnologies-ui/platform-admin-bff.git BE\BFF\platform-admin-bff
git clone https://github.com/brewflocktechnologies-ui/platform-agentweb.git FE\DASHBOARD\platform-agentweb
```

Optional:

| Repository | Folder | When |
|---|---|---|
| `platform-vuenuxt-atomic-library` | `FE\COMPONENTLIBRARY\platform-vuenuxt-atomic-library` | to change the design system, or to build it locally when you have no package token (step 5) |
| `platform-synkora` | `AI\platform-synkora` | the AI agent platform; not integrated yet, skip it |

Resulting layout:

```
<root>/
  INFRA/platform-infra      the stack, the gateway routes, scripts, this guide
  DB/platform-db            migrations and roles (the stack reads them from here)
  BE/platform-core          the core API
  BE/BFF/platform-admin-bff sign-in and the API proxy for web apps
  FE/DASHBOARD/platform-agentweb   the dashboard
```

**Branches.** Work starts from `dev`. While the PRODUCTOPS-19 and PRODUCTOPS-30 pull requests are not merged into
`dev`, the registry, sign-in and tenant screens live on their story branches: check out `story/PRODUCTOPS-30` in
`platform-core`, `platform-infra` and `platform-agentweb`, and `story/PRODUCTOPS-19` in `platform-db`
(`git switch <branch>` in each folder). After they are merged, use `dev` everywhere.

## 3. Settings and secrets: take them from the master laptop

Every service reads a git-ignored `.env`. The master laptop (the one the platform was built on) keeps a zip with the
five files that match each other. **They hold real secrets: move the zip by USB or your password manager, never
by e-mail, chat or git, and delete it after use.**

1. Get `platform-dev-env.zip` from the master laptop (`C:\Users\brewf\Documents\platform-dev-env.zip` there).
2. Unzip it **with the platform root as the destination**, so the files land here:

   | File | Holds |
   |---|---|
   | `INFRA\platform-infra\.env` | passwords and secrets of the whole stack |
   | `BE\platform-core\.env` | the core API's settings |
   | `BE\platform-core\BRUNO\.env` | the Bruno collection's secrets |
   | `BE\BFF\platform-admin-bff\.env` | the BFF's settings and its Keycloak client secret |
   | `DB\platform-db\.env` | database login for migrations, and the work-item token |
   | `FE\DASHBOARD\platform-agentweb\.env` | only `VITE_BFF_BASE=/bff` |

   Explorer hides names that start with a dot until "File name extensions" and hidden items are shown.
3. Do not edit one file alone: the database, NATS, Centrifugo, Keycloak and Valkey values must stay equal across them.
4. `DB\platform-db\.env` also contains the Plane API token. Delete that line if this person should not have it.

To rebuild the zip on the master laptop after settings changed (PowerShell, from the platform root):

```powershell
$f='INFRA\platform-infra\.env','BE\platform-core\.env','BE\platform-core\BRUNO\.env','BE\BFF\platform-admin-bff\.env','DB\platform-db\.env','FE\DASHBOARD\platform-agentweb\.env'
Compress-Archive -Path $f -DestinationPath "$HOME\Documents\platform-dev-env.zip" -Force   # keeps the folder structure
```

*Without the master laptop* (a fresh, separate environment with its own secrets): run
`powershell -ExecutionPolicy Bypass -File INFRA\platform-infra\scripts\bootstrap.ps1 -WithCore`. It writes the stack's
and `platform-core`'s `.env` with generated secrets. Then create `BE\BFF\platform-admin-bff\.env` from its `.env.example` and
fill `KEYCLOAK_CLIENT_SECRET` with `PLATFORM_BFF_CLIENT_SECRET` and `VALKEY_PASSWORD` from the stack's `.env`
(never print them: open the files in an editor). Create `FE\DASHBOARD\platform-agentweb\.env` with `VITE_BFF_BASE=/bff`.

## 4. Start the platform, in this order

Run the scripts in **Git Bash** (or `bash` from PowerShell). Wait for each step before the next.

**1. The shared stack** (database, gateway, messaging, realtime, cache, identity, flags, storage):

```bash
cd /e/AGENTICAI-SUPPORT-PLATFORM/INFRA/platform-infra
bash scripts/up-local.sh --all
```

The first run pulls images, creates the database, applies every migration from `DB\platform-db`, sets the database
roles, creates the Keycloak test users and the client `platform-bff`, and sets the feature flags. It takes minutes.
Check it:

```bash
bash scripts/status-local.sh
bash scripts/verify-local.sh        # prints PASS lines and "ALL CHECKS PASSED"
```

Monitoring is optional (Grafana, Prometheus, Loki, Tempo): `docker compose --profile observability up -d`.

**2. platform-core** (the container builds a native image: the first build takes 10 minutes or more):

```powershell
cd E:\AGENTICAI-SUPPORT-PLATFORM\BE\platform-core
docker compose up -d --build app
```

Wait until `curl.exe -s -o NUL -w "%{http_code}" -H "Host: api.platform.localhost" http://127.0.0.1/actuator/health/readiness`
prints `200`.

**3. platform-admin-bff** (the Go BFF; a Java `platform-bff` container from before can be stopped):

```powershell
cd E:\AGENTICAI-SUPPORT-PLATFORM\BE\BFF\platform-admin-bff
docker compose up -d --build --wait
```

Check: `curl.exe -s -H "Host: agentweb.platform.localhost" http://127.0.0.1/bff/session` prints `{"authenticated":false}`.
Run the BFF as a container (it reaches platform-core by name). The platform-core container publishes no port, so a BFF
started on the host with `go run ./cmd/platform-admin-bff` cannot reach it and sign-in answers "not available".

**4. The dashboard** (needs the design-system package, step 5):

```powershell
cd E:\AGENTICAI-SUPPORT-PLATFORM\FE\DASHBOARD\platform-agentweb
pnpm install
pnpm dev --host 0.0.0.0
```

`--host 0.0.0.0` is needed because the gateway (a container) reaches the dev server on your machine. Open
**http://agentweb.platform.localhost**. Without `VITE_BFF_BASE` in `.env` the dashboard runs on mock data and accepts
any sign-in; with it, sign-in goes through the BFF to Keycloak.

## 5. The design-system package

`pnpm install` fetches `@brewflocktechnologies-ui/ui-kit` from GitHub Packages. Create a GitHub token that has only
`read:packages`, and put it in your **user** `~/.npmrc` (never in a repository):

```
//npm.pkg.github.com/:_authToken=<your token>
```

No token? Build the kit from source: clone `platform-vuenuxt-atomic-library`, follow its `CLAUDE.md` (`pnpm install`,
`pnpm tokens:build`, `pnpm --filter @brewflocktechnologies-ui/ui-kit build`), pack the three packages with `pnpm pack`,
and install them in the dashboard from the tarballs without committing the change to `package.json`. This is slower and
only for testing.

## 6. Sign in and look around

| What | Where |
|---|---|
| Dashboard | http://agentweb.platform.localhost |
| API documentation (Swagger) | http://api.platform.localhost/swagger-ui/index.html |
| Keycloak admin console | http://localhost:8180 (user `admin`, password `KEYCLOAK_ADMIN_PASSWORD` in the stack's `.env`) |
| Gateway dashboard | http://traefik.platform.localhost |
| Feature flags (Unleash) | http://localhost:4242 (user `admin`, password `UNLEASH_ADMIN_PASSWORD`) |
| Grafana | http://localhost:3000 (with the observability profile) |

### Accounts and where each password is kept

No password is written in this guide or in git. Each one is a value in a git-ignored `.env` file that came with the zip
(step 3). To read one, open the file in an editor and look up the variable name; to put it on the clipboard without
showing it, use the command under the tables.

**Sign in to the platform (Keycloak realm `platform-dev`)**

| Account (e-mail) | Role | Password: variable in file |
|---|---|---|
| `admin@example.test` | platform administrator: sees the Tenants menu, creates tenants | `KEYCLOAK_TEST_USER_PASSWORD` in `INFRA\platform-infra\.env` |
| `madhusudhan@brewflock.com`, `sriniketh@brewflock.com` | platform administrators, created by `scripts/keycloak-dev-users.sh` only when their password is set | `KEYCLOAK_MADHUSUDHAN_PASSWORD`, `KEYCLOAK_SRINIKETH_PASSWORD` in the shell that runs the script (not in a file) |
| `dev@example.test` | ordinary developer user (no platform-admin role) | same |
| `agent01@example.test` to `agent10@example.test` | support agents (chat tests) | same |
| `customer01@example.test` | a signed-in customer (chat tests) | same |

All of them share that one password. Accounts must have a permanent password (no "required actions"): the form
sign-in cannot complete those. Five wrong tries lock an account for a while.

**Tools and infrastructure**

| System | Login | Password: variable in file |
|---|---|---|
| Keycloak admin console, http://localhost:8180 | user `admin` (`KEYCLOAK_ADMIN`) | `KEYCLOAK_ADMIN_PASSWORD` in the stack `.env` |
| Unleash flags, http://localhost:4242 | user `admin` | `UNLEASH_ADMIN_PASSWORD` in the stack `.env` (the API token for scripts is `UNLEASH_ADMIN_SECRET`) |
| Grafana, http://localhost:3000 | user `admin` | `GRAFANA_ADMIN_PASSWORD` in the stack `.env` |
| PostgreSQL, 127.0.0.1:5432, database `platform` | `postgres` (administration only) | `POSTGRES_PASSWORD` in the stack `.env` |
| PostgreSQL, the application's login | `platform_app` | `PLATFORM_APP_PASSWORD` in the stack `.env`, equal to `DB_PASSWORD` in `BE\platform-core\.env` |
| PostgreSQL, migrations | `platform_migrator` | `PLATFORM_MIGRATOR_PASSWORD` in the stack `.env` |
| Valkey (sessions, cache) | none | `VALKEY_PASSWORD` in the stack `.env` (also in `BE\BFF\platform-admin-bff\.env`) |
| NATS | `NATS_USER` (default `platform`) | `NATS_PASSWORD` in the stack `.env` |
| Centrifugo (realtime) | API key and token secret | `CENTRIFUGO_API_KEY`, `CENTRIFUGO_TOKEN_SECRET` in the stack `.env` |
| Object storage (SeaweedFS S3) | `S3_ACCESS_KEY` | `S3_SECRET_KEY` in the stack `.env` |
| platform-core service client (Keycloak) | client `platform-core` | `PLATFORM_CORE_CLIENT_SECRET` in the stack `.env` and the Bruno `.env` |
| platform-bff client (Keycloak) | client `platform-bff` | `PLATFORM_BFF_CLIENT_SECRET` in the stack `.env`, same value as `KEYCLOAK_CLIENT_SECRET` in `BE\BFF\platform-admin-bff\.env` |
| platform-core actuator (health details, metrics) | user `admin` | `ADMIN_PASSWORD` in `BE\platform-core\.env` |
| Plane work items | workspace `ai-support-platform` | token `PLANE_PAT` in `DB\platform-db\.env` (never print or share) |

Put one password on the clipboard without showing it (PowerShell, from the platform root; change the variable name and
file as needed):

```powershell
((Select-String -Path INFRA\platform-infra\.env -Pattern "^KEYCLOAK_TEST_USER_PASSWORD=").Line -split "=",2)[1] | Set-Clipboard
```

For a quick token for scripts: `node INFRA\platform-infra\tests\chat-setup.mjs token admin`.

## 7. Day to day

| Task | Command |
|---|---|
| Stop everything, keep data | in each of `BE\BFF\platform-admin-bff`, `BE\platform-core`: `docker compose stop app`; in `INFRA\platform-infra`: `docker compose --profile observability --profile cache --profile identity --profile flags --profile storage --profile tools stop` |
| Start again | the commands of step 4 (the images are kept, so it is fast) |
| API tests | `cd BE\platform-core; mvn verify` (needs Docker; reads `DB\platform-db` for the schema) |
| BFF tests | `cd BE\BFF\platform-admin-bff; go test ./...` (integration and contract tests: its `docs/operations/LOCAL_DEVELOPMENT.md`) |
| Dashboard checks | `pnpm check`, then `pnpm test:e2e` (run `pnpm exec playwright install chromium` once) |
| Manual API calls | open `BE\platform-core\BRUNO` in Bruno, environment `Local Gateway` |
| A token for scripts | `node INFRA\platform-infra\tests\chat-setup.mjs token admin` |

**Never** run `docker compose down -v` or delete the volumes: that deletes the database. A clean start needs the
team's approval.

Workflow rules: one Plane work item per change, branch `story/<KEY>` from `dev`, pull request against `dev`, humans
merge. Details: the root `CLAUDE.md` of the platform and each repository's own `CLAUDE.md`.

## 8. When something is wrong

| Symptom | Likely cause and fix |
|---|---|
| Gateway answers 502 or 503 | The service behind it is not up. `docker ps`, then read `docker logs <name> --tail 50` |
| `agentweb.platform.localhost` answers 404 | Traefik did not notice a new route file (Docker Desktop on Windows): `docker restart platform-traefik` |
| `agentweb.platform.localhost` answers 502 | The dashboard dev server is not running, or runs without `--host 0.0.0.0` |
| Sign-in says "not available" | The BFF cannot reach Keycloak, platform-core or Valkey: `docker logs platform-admin-bff --tail 30`. Is platform-core running as a container? |
| Sign-in says "Wrong e-mail or password" for a good password | Five wrong tries lock the account for a while (Keycloak). Wait, or unlock the user in the Keycloak console |
| `pnpm install` fails with 401 or 404 for `@brewflocktechnologies-ui` | No or wrong package token (step 5) |
| `password authentication failed` or `role "platform_app" does not exist` | `.env` files out of step with each other. Use the zip as it is, and run `docker compose up -d` in `INFRA\platform-infra` again |
| Node or Java cannot resolve `*.localhost` | Windows does not map them for those tools. The scripts use `127.0.0.1` with a `Host` header; do the same in your own tools |
| Core container crash-loops after a dependency change | Native image: build and start it (`docker compose build app`) and read its log; see `BE\platform-core\CLAUDE.md` |
| Port already in use | Another program has 80, 5432, 5173, 6379 or 8180. Stop it, or set `TRAEFIK_HTTP_PORT` in the stack's `.env` |

## 9. macOS and Linux

Use `bash scripts/...` for every script, `cp` for copies, and the same Docker commands. `*.localhost` names resolve in
browsers on both. Everything else is as above; Docker Desktop (macOS) needs the same 8 GB.

## 10. The AI agent console

The AI agent service (`AI/platform-aiagent`) has its own small console on its own host, and signs people in
through this BFF. It is not part of the dashboard.

1. Start this stack with the cache and identity parts, which the BFF needs: `bash scripts/up-local.sh cache identity`.
2. Start the agent, once per machine with its database login: in `AI/platform-aiagent`, copy `.env.example`
   to `.env` and set `AGENT_DB_PASSWORD`, then `uv run tasks.py db-role` and `uv run tasks.py up`.
   `uv run tasks.py doctor` says what is missing if it will not start.
3. Open <http://agent.platform.localhost>. It should say "Service is ready."
4. Sign in with a test user — `admin@example.test` and the test password from this repository's `.env`.
5. The console asks for a workspace. Paste the id of one you are a member of. To find one:

   ```bash
   docker compose exec -T postgres psql -U postgres -d platform -tAc \
     "SELECT t.id, t.name FROM platform.tenant t JOIN platform.tenant_membership m ON m.tenant_id = t.id
      JOIN platform.external_identity e ON e.user_id = m.user_id WHERE e.subject IS NOT NULL LIMIT 5"
   ```

   A workspace you are not a member of is refused: the id is only a request, and the database decides.
6. **New conversation**, ask it something ("What time is it?"), and the answer should appear word by word.
7. Ask it to remember something ("Please remember that my plan is Team"). It stops and asks; press
   **Confirm**, and it finishes and saves. That is the approval path.

The same path without a browser, as a check: `uv run tasks.py console-check` in the agent's repository.

## 11. What is not in this setup yet

There is no production deployment (see `docs/architecture/production-architecture.html`), no self-service sign-up
(accounts are made by a platform administrator in Keycloak), and `AI/platform-synkora` is not connected (the other agent service, `AI/platform-aiagent`, is: section 10).
