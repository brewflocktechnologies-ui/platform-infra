# Running the local platform

## Fresh clone

```bash
git clone https://github.com/brewflocktechnologies-ui/platform-infra.git INFRA/platform-infra
cd INFRA/platform-infra
bash scripts/bootstrap.sh          # or scripts\bootstrap.ps1 in PowerShell: clones platform-db, writes .env
bash scripts/up-local.sh           # core only; --all for everything
bash scripts/verify-local.sh
```

Scripts are bash (Git Bash on Windows) and need Node for the identity checks. `platform-db` must contain
`deploy/ops/bootstrap/vendor-databases.sql`.

## Existing checkout

`docker compose up -d` behaves as before. Run bootstrap once before switching on an optional part: it adds the new
settings to `.env` without changing existing values.

## Everyday

| Want | Command |
|---|---|
| Database, gateway, messaging, realtime (the default) | `docker compose up -d` or `scripts/up-local.sh` |
| Add the cache, identity, authorization or storage | `scripts/up-local.sh cache` (any of `cache identity authorization storage`) |
| Cache, identity and storage | `scripts/up-local.sh --all` |
| Have some on with every start | `COMPOSE_PROFILES=cache,storage` in `.env` |
| What is running | `scripts/status-local.sh` |
| Check it | `scripts/verify-local.sh`, add `--persistence` to test restarts |
| Check configuration without starting | `bash tests/compose-config.sh` |
| Stop, keep data | `scripts/down-local.sh` |
| Delete local data | `scripts/reset-local.sh` (asks first) |

Sign-ins are in `.env`: Keycloak admin (`KEYCLOAK_ADMIN_PASSWORD`), test user `dev@example.test`
(`KEYCLOAK_TEST_USER_PASSWORD`). Memory when idle, everything on: about 0.85 GB plus monitoring if enabled.

## When something is wrong

| Symptom | Cause and fix |
|---|---|
| "... is empty: run scripts/bootstrap" in a container log | `.env` lacks a value: run bootstrap |
| `db-roles` says there is no `vendor-databases.sql` | update the `platform-db` checkout |
| Changed `KEYCLOAK_TEST_USER_PASSWORD` or the client secret, sign-in fails | the realm is imported only once: delete realm `platform-dev` in the admin console and restart Keycloak |
| Changed `KEYCLOAK_ADMIN_PASSWORD`, admin sign-in fails | the admin is created only on the first start: change it in the console |
| A published port listens but does not answer (Rancher Desktop) | restart that container, then Rancher Desktop |
| Port 6379 or 8333 in use | another stack is running; set `VALKEY_PORT` or `S3_PORT` |

## Stage (not yet run on a server)

`env/stage.env.example` lists every value. Needs DNS for `API_HOST` and `AUTH_HOST`, ports 80 and 443, the
migrator image and `platform-db`'s bootstrap folder on the server. Certificates come from Let's Encrypt's staging
authority until `ACME_CA_SERVER` is changed. Do not open the server to the public before the application has
sign-in.

Container settings, including passwords, are readable with `docker inspect` by anyone who can use Docker on the
machine, and on stage by the socket proxy that Traefik uses. Remove the finished one-off containers on a server
(`docker compose rm -f db-migrate db-roles openfga-migrate storage-init`). File-based secrets are a later step.
