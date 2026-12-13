# Configuration and port map (2026-12-13)

Variable names only; no values of secrets.

## Ports

| Port | Use | Bound to | State now |
|---|---|---|---|
| 80 | Traefik (`TRAEFIK_HTTP_PORT`) | 127.0.0.1 | **held by Rancher Kubernetes** (`wslrelay`, `host-switch`) |
| 443 | unused by the stack | | held by Rancher Kubernetes |
| 5432 | Postgres | 127.0.0.1 | free |
| 4222 | NATS client | 127.0.0.1 | free |
| 8222 | NATS monitoring | not published | |
| 8000 | Centrifugo API | 127.0.0.1 | free |
| 8081 | platform-core (`PORT`), on the host | host | free |
| 9001, 8585 | SonarQube, Microcks | 127.0.0.1 | free |
| Valkey, dashboard, widget | not defined | | |

The Traefik dashboard is served through port 80. No needed port is in a Windows excluded range.

## Routes

| URL | Target | Status |
|---|---|---|
| `api.platform.localhost` | host `:8081` (file route), or the core container (labels, higher priority) | defined |
| `api.platform.localhost/connection` | Centrifugo | defined |
| `traefik.platform.localhost` | Traefik dashboard | defined |
| `dashboard.`, `widget.`, `realtime.platform.localhost` | | not defined |

Centrifugo allows the origins `http://api.platform.localhost` and `http://localhost:8081` only. A separate frontend host would need to be added.

## Environment variables (all set)

| File | Names |
|---|---|
| `platform-infra\.env` | `COMPOSE_FILE`, `COMPOSE_PATH_SEPARATOR`, `PLATFORM_DB_DIR`, `TRAEFIK_HTTP_PORT`, `POSTGRES_PASSWORD`, `PLATFORM_APP_PASSWORD`, `PLATFORM_MIGRATOR_PASSWORD`, `MIGRATOR_DB_PASSWORD`, `CENTRIFUGO_API_KEY`, `CENTRIFUGO_TOKEN_SECRET` |
| `platform-core\.env` | `PORT`, `DB_URL`, `DB_USER`, `DB_PASSWORD`, `ADMIN_PASSWORD`, `HIBERNATE_STATISTICS`, `NATS_URL`, `CENTRIFUGO_API_URL`, `CENTRIFUGO_API_KEY`, `CENTRIFUGO_TOKEN_SECRET`, `CHAT_LOCAL_IDENTITIES`, `CHAT_SIMULATOR_DIR`, `SONAR_TOKEN`, `SONAR_USER`, `SONAR_PASS` |
| `platform-db\.env` | `DB_URL`, `DB_USER`, `DB_PASSWORD`, `ENVIRONMENT`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `PLANE_SLUG`, `PLANE_PAT` |

All three `.env` files are git-ignored. Verified equal: app password (infra and core), Centrifugo key and token secret, Postgres password (infra and db).
