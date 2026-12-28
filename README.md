# platform-infra

One instance of everything the platform needs: Postgres, the Traefik gateway, NATS, Centrifugo and, on a developer's machine, SonarQube and Microcks. A service repository never starts its own copy. The plan and the decisions behind it are in [PROPOSAL.md](PROPOSAL.md).

## Start on a new machine

### 1. Install

| Tool | Needed for |
|---|---|
| Git (on Windows it includes Git Bash) | Cloning, the test-data script |
| Docker Desktop, running | The whole stack |
| JDK 25 and Maven | Running `platform-core` from source |
| Node.js, Bruno (optional) | End-to-end script, manual requests |

You also need access to the platform's GitHub repositories. Ports 80 and 5432 must be free: stop any local web server or PostgreSQL.

### 2. Clone this repository

The folder layout matters, so start from an empty platform folder:

```powershell
mkdir AGENTICAI-SUPPORT-PLATFORM
cd AGENTICAI-SUPPORT-PLATFORM
git clone https://github.com/brewflocktechnologies-ui/platform-infra.git INFRA\platform-infra
cd INFRA\platform-infra
```

### 3. Set up

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\bootstrap.ps1 -WithCore
```

On macOS or Linux use `bash scripts/bootstrap.sh --with-core`, and `bash scripts/...` for the other scripts.

`bootstrap` clones `platform-db` (and, with `-WithCore`, `platform-core`), creates `.env` with generated secrets and a matching `.env` for `platform-core`. No secrets need to be shared between people. Running it again changes nothing you have set.

```
<platform folder>/
  INFRA/platform-infra
  DB/platform-db          migrations and roles are read from here
  BE/platform-core
```

### 4. Start the platform

```powershell
docker compose up -d
docker compose ps
```

The optional cache and file storage use ports 6379 and 8333.

A database volume created before the database was renamed to `platform` has no such database: create it once with
`docker compose exec postgres createdb -U postgres platform`, then `docker compose up -d`.

The first run downloads and builds images, and creates the database tables and roles. Wait until the services are healthy.

### 5. Run the API

```powershell
cd ..\..\BE\platform-core
mvn spring-boot:run -Plocal
```

It works if `http://api.platform.localhost/swagger-ui/index.html` loads.

### 6. Try chat

Chat signs people in with Keycloak, so start the identity part once; that also creates the test users
(`agent01`..`agent10` and `customer01`, all `@example.test`, password `KEYCLOAK_TEST_USER_PASSWORD` in `.env`).
The web apps sign in through `platform-admin-bff` (`BE/BFF/platform-admin-bff`, the Go successor of the Java `platform-bff`), which is the confidential Keycloak client `platform-bff` (the client kept its name; password grant on the back channel, access tokens carry the audiences `platform-core` and `platform-aiagent`); its secret is `PLATFORM_BFF_CLIENT_SECRET` in `.env`. The browser never talks to Keycloak for sign-in and holds no token. `scripts/keycloak-dev-users.sh` adds the client to an existing realm (and removes the earlier browser-side `platform-agentweb` client), and turns on Keycloak's brute-force lock (five wrong passwords). `traefik/routes/platform-agentweb.yml` routes `agentweb.platform.localhost` to the dashboard's dev server on port 5173, and `traefik/routes/platform-admin-bff.yml` routes its `/bff` path to the BFF on port 8082 (rate-limited on `/bff/login`); the BFF container's own labels take over while it runs. The AI agent's console (`agent.platform.localhost`, served by the agent's own container) gets the same `/bff` routers, so it signs in through the BFF as well; they carry no body limit, because Traefik's `buffering` middleware also holds responses back and the agent answers as server-sent events. The BFF keeps its sessions in Valkey, so start the stack with the `cache` profile (`scripts/up-local.sh --all` does).
In `INFRA\platform-infra`, with Git Bash for the first line:

```powershell
bash scripts/up-local.sh identity
docker compose --profile chat-sim up -d
node tests/chat-setup.mjs
```

`chat-setup` creates a demo tenant, workspace, two inboxes, a widget site and ten agents through the API (safe to
repeat) and writes the ids and the widget key to `tests/chat-setup.local.json`. `platform-core` needs the NATS and
Centrifugo settings and `CHAT_STAFF_ORIGINS=http://chat-sim.platform.localhost` in its `.env`: run `bootstrap`
again after updating it.

- Customer: <http://chat-sim.platform.localhost/customer.html>. Paste the widget key.
- Agent: <http://chat-sim.platform.localhost/agent.html>. Paste the tenant id, workspace id and a token, then set
  the status to AVAILABLE.
- Tokens: `node tests/chat-setup.mjs token agent01` prints one (valid 15 minutes); `token admin` is the
  supervisor, `token customer01` a signed-in customer.

- The real widget: <http://chat-sim.platform.localhost/embed.html?key=KEY> loads it from
  <http://widget.platform.localhost> (service `widget-host`, same profile) the way a customer site would. Build
  it first: `pnpm build` in `FE/CHATWIDGET/platform-tenanthemes` (the design-system files), then
  `pnpm build` in `FE/CHATWIDGET/platform-widget`; the host mounts both build outputs. The widget site must allow
  `http://chat-sim.platform.localhost`. See that repository's README.

Load test (50 visitors, 10 agents, its own tenant): `node tests/chat-load/chat-load.mjs`.
With k6, including reconnects and pass/fail thresholds: `node tests/k6/run.mjs`. Realtime operations: [runbook](docs/runbooks/realtime.md).

## Rehearsing a release locally

Before any server or cloud account exists, two stand-ins let a package release and a widget deployment be
proven on this machine (work item PRODUCTOPS-40). Neither is ever used on a server.

```powershell
docker compose --profile storage --profile release-sim up -d traefik seaweedfs verdaccio cdn-sim
```

| Stand-in | For | Where |
|---|---|---|
| Verdaccio | GitHub Packages | <http://localhost:4873> (a loopback port: Node on Windows does not resolve `*.localhost` names) |
| Bucket `widget-local` in the local S3 store, behind nginx | The R2 bucket, its custom domain and the Cloudflare rules | <http://cdn.platform.localhost> |

**Packages.** `bash scripts/verify-registry.sh` signs in with a throwaway user, checks the registry (a token is
needed to read the `@brewflocktechnologies-ui` scope, a version cannot be published twice, other packages come
from npmjs) and writes `release-sim/npmrc.local` (git-ignored). To install from or publish to the stand-in, use
that file for one shell, the way CI uses the file `actions/setup-node` writes, and leave your own npm
configuration alone:

```bash
export NPM_CONFIG_USERCONFIG="$(pwd -W 2>/dev/null || pwd)/release-sim/npmrc.local"
```

No repository commits a registry line for the scope: it would override this.

**Widget files.** Upload with the same rclone commands as for R2 (remote type `s3`, provider `Other`, endpoint
`http://127.0.0.1:8333`, `force_path_style = true`, the keys `S3_ACCESS_KEY` and `S3_SECRET_KEY` of `.env`),
each pass with an explicit `Content-Type` and `Cache-Control`. Then check what is served against the build:

```bash
bash scripts/verify-cdn.sh http://cdn.platform.localhost ../../FE/CHATWIDGET/platform-widget/dist
```

It checks every file of the build (status, type, cache policy, `nosniff`, CORS, bytes equal to the build, a cache
hit on the second request, the panel's Content-Security-Policy) and that a missing key is a plain 404. Against
the real hostname the third argument is `cf-cache-status`. `release-sim/cdn.nginx.conf` says what the stand-in
reproduces: caching by file type plus `/ds/**.json`, headers added at the edge, and a request with
`X-Purge: 1` in place of a purge by URL. It cannot show Cloudflare's own purge, 404 caching, compression
choice or rule limits: those need the real stage bucket.

## Everyday commands

| Command | What |
|---|---|
| `docker compose up -d` | Database (migrated), gateway, messaging, realtime |
| `scripts/up-local.sh cache storage identity` | Also the named parts, all off by default: see [the runbook](docs/runbooks/local.md) |
| `scripts/verify-local.sh` | Check all of it |
| `docker compose --profile observability up -d` | Also metrics, logs, traces and alerts (about 0.6 GB): see [docs/observability](docs/observability/README.md) |
| `docker compose --profile quality up -d` | Also SonarQube (about 2.4 GB) |
| `docker compose --profile contract up -d` | Also Microcks (about 0.4 GB) |
| `docker compose ps` | Wait for "healthy" |
| `docker compose --profile "*" down` | Stop everything; data stays in the volumes |
| `.\scripts\db-migrate.ps1` | Apply a migration you just wrote, then the grants |
| `.\scripts\db-reset.ps1` | Start from an empty database; asks first |

Optional services are off by default. To have some start with every `up`, set `COMPOSE_PROFILES` in `.env`,
for example `COMPOSE_PROFILES=observability,contract`.

Every `up` runs two one-off containers: `db-migrate` (pending migrations) and `db-roles` (platform-db's `roles.sql`, which sets the role passwords to the ones in `.env`). Running platform-db's Gradle tasks by hand also works, but skips the grants.

Rebuild after the migrator's Java code changes: `docker compose build db-migrate`. Never add `-v` to `down`: it deletes all data.

## Addresses

| Address | What |
|---|---|
| http://api.platform.localhost | platform-core API |
| ws://api.platform.localhost/connection/websocket | Centrifugo (realtime) |
| http://traefik.platform.localhost | Gateway dashboard |
| http://chat-sim.platform.localhost/customer.html, `/agent.html` and `/embed.html` | Chat test pages (`--profile chat-sim`) |
| http://widget.platform.localhost | The built chat widget and its tokens (`--profile chat-sim`) |
| http://cdn.platform.localhost | Stand-in for the widget CDN (`--profile release-sim`) |
| http://localhost:4873 | Stand-in for GitHub Packages (`--profile release-sim`) |
| 127.0.0.1:5432 | Postgres, database `platform`, superuser `postgres` |
| 127.0.0.1:4222, 127.0.0.1:8000 | NATS (`NATS_USER`, `NATS_PASSWORD` in `.env`); Centrifugo server API |
| http://localhost:9001, http://localhost:8585 | SonarQube (`--profile quality`); Microcks (`--profile contract`) |
| 127.0.0.1:6379 | Valkey (`--profile cache`) |
| http://auth.platform.localhost | Keycloak (`--profile identity`) |
| http://unleash.platform.localhost, http://127.0.0.1:4242 | Unleash feature flags (`--profile flags`), user `admin`, password `UNLEASH_ADMIN_PASSWORD` in `.env` |
| http://127.0.0.1:8333 | SeaweedFS S3 (`--profile storage`) |

`*.localhost` resolves to 127.0.0.1 in browsers and in curl. A tool that does not resolve it can call `http://127.0.0.1` with the header `Host: api.platform.localhost`.

## Files

| File | What |
|---|---|
| `compose.yaml` | The stack, the same in every environment; publishes no port |
| `compose.local.yaml` | Loopback ports, host-run routes, migrations from the checkout |
| `compose.stage.yaml` | A single server: TLS, only ports 80 and 443 |
| `compose.tools.yaml` | SonarQube and Microcks |
| `env/local.env.example` | Becomes `.env`, which also selects the compose files |
| `traefik/routes/` | One route per service running on the developer's machine |
| `traefik/stage/` | Stage only: TLS options and the headers on every HTTPS answer |

## The API on stage

Not yet run against a real server. Decisions: `INFRA_DECISIONS.md`, 10 to 16.

1. Copy `env/stage.env.example` to `.env` on the server and fill every value. `ACME_CA_SERVER` is required.
2. First start, and each release with a migration: `docker compose run --rm db-roles`. It runs the migrations,
   then `roles.sql` and `vendor-databases.sql`. An ordinary `up` does neither.
3. `docker compose up -d`. Keycloak imports the realm `platform` (`keycloak/realm-platform.json`) once, when it
   does not exist; a later change to that file does not reach the server.
4. Keycloak has no public route. Open its console through an SSH tunnel to `127.0.0.1:8180`, create the first
   user there; Unleash is at `127.0.0.1:4242` the same way.
5. Start `platform-core`, then `platform-admin-bff`, each from its own repository with its `docker-compose.stage.yml`.

Every HTTPS answer gets the headers in `traefik/stage/dynamic.yml` (HSTS, no sniffing, no framing); a service
adds nothing for them. Only 80 and 443 are published.

## Branches and pull requests

Always create the story branch `story/<KEY>` from the latest `origin/dev`, and open its pull request against `dev` (`gh pr create --base dev`; GitHub's default is still `main`). Never branch from or open a pull request against `main`; moving `dev` into `main` is a separate step, done only when asked.

## Adding a service

**Runs in a container.** In the service's compose file, join the external network and add labels:

```yaml
services:
  app:
    networks: [platform-local]
    labels:
      - traefik.enable=true
      - traefik.http.routers.<name>.rule=Host(`<name>.platform.localhost`)
      - traefik.http.routers.<name>.entrypoints=web
      - traefik.http.services.<name>.loadbalancer.server.port=<container port>
networks:
  platform-local:
    external: true
```

**Runs on the host** (IDE, `mvn spring-boot:run`, `npm run dev`). Add `traefik/routes/<service>.yml`, pointing at `http://host.docker.internal:<port>`; Traefik normally picks it up without a restart; on Docker Desktop for Windows a file added after the stack started was not noticed, so run `docker restart platform-traefik` if the host name answers 404. See [platform-core.yml](traefik/routes/platform-core.yml). The port must equal the one in that service's `.env`.

A database for tests is another database in the same Postgres (`platform_e2e`), not another container.

## Not here yet

Service images (developers build or run services from source until CI publishes them), a server overlay, TLS and backups. See the phases in [PROPOSAL.md](PROPOSAL.md).

## Skills

Skills live in the central `platform-skills` plugin ([brewflocktechnologies-ui/platform-skills](https://github.com/brewflocktechnologies-ui/platform-skills)), not in this repository. Load it with `claude --plugin-dir <your clone>`, or set `CLAUDE_CODE_PLUGIN_DIRS` to the clone. Invoke a skill as `platform-skills:<name>`. For this repository: `platform-skills:platform-infra-stack` and `platform-skills:chat-load-testing`.
