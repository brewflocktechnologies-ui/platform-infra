# Infrastructure decisions (PRODUCTOPS-8)

| # | Decision | Why |
|---|---|---|
| 1 | Keep the flat layout (`compose.yaml` at the root, one folder per component) instead of `compose/` and `config/` | `.env`, bootstrap, scripts and route files depend on it; the ticket also asks to preserve conventions |
| 2 | New services go into `compose.yaml`; local settings into `compose.local.yaml`; stage into `compose.stage.yaml` | no change to existing `COMPOSE_FILE` values |
| 3 | Valkey (`cache`), Keycloak (`identity`), OpenFGA (`authorization`, since 2026-12) and SeaweedFS (`storage`) are all off by default locally; stage enables the cache | nothing uses them yet; a laptop should not carry them |
| 4 | Databases and roles for Keycloak and OpenFGA are created by `platform-db` (`deploy/ops/bootstrap/vendor-databases.sql`) | `platform-db` owns roles and databases; a separate file avoids touching `roles.sql` |
| 5 | NATS and Centrifugo stay; this ticket adds nothing to them | they already exist and the backend uses them |
| 6 | Stage uses a read-only Docker API proxy for Traefik, TLS from Let's Encrypt (staging CA by default), and publishes only 80 and 443 | never the raw socket on a public server |
| 7 | The development realm and its test user are imported only by the local overlay | no test accounts on a server |
| 8 | Image tags pinned to the versions already running; nothing upgraded | reproducible without surprise upgrades |
| 9 | Scripts are bash, as the ticket asks (Git Bash on Windows). `docker compose` commands keep working from PowerShell | |

## Stage readiness (PRODUCTOPS-44)

| # | Decision | Why |
|---|---|---|
| 10 | On stage Keycloak has no route through the gateway (`traefik.enable=false`). `KEYCLOAK_URL` is only the issuer written into tokens | no browser calls Keycloak: platform-bff signs people in and platform-core reads the keys, both over the Docker network. A public sign-in page and token endpoint with no user is only attack surface |
| 11 | `ACME_CA_SERVER` is required on stage, with no default (amends 6) | a server that silently used the staging directory would serve certificates no browser trusts |
| 12 | Stage Traefik reads one file, `traefik/stage/dynamic.yml`: TLS options (1.2 minimum, strict SNI) and the `security-headers` middleware, attached to the `websecure` entrypoint | TLS options cannot be set by labels, and a middleware on the entrypoint covers the routers of every repository without each naming it |
| 13 | On stage `db-migrate` and `db-roles` are the profile `db`, run on purpose (`docker compose run --rm db-roles`); Keycloak and Unleash no longer wait for them | an ordinary `up` must not migrate, and `roles.sql` resets role passwords each time it runs |
| 14 | Migrations still run as the `postgres` superuser, on stage too | migration `V1.2` creates a role, and platform-db's CI proves this order (migrate as `postgres`, then `roles.sql`). Running them as `platform_migrator` needs a change in platform-db first: roles before migrations, and no `CREATE ROLE` in a migration. Until then the superuser password is used only by the `db` profile |
| 15 | On stage a slow statement is logged without its values (`log_parameter_max_length=0`) | the values are chat text and e-mail addresses |
| 16 | `no-new-privileges` on every stage container; memory limits for an 8 GB server are in `env/stage.env.example` | the limits are per environment, so they are settings, not compose values |
