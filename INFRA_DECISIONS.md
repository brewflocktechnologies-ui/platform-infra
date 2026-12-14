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
