# Infrastructure startup (2026-12-13)

Command, in `platform-infra`: `docker compose up -d` (exit 0).

| Container | State | Published |
|---|---|---|
| `platform-db-local` | healthy | 127.0.0.1:5432 |
| `platform-traefik` | healthy | 127.0.0.1:80 |
| `platform-nats` | healthy, JetStream check ok | 127.0.0.1:4222 |
| `platform-centrifugo` | healthy | 127.0.0.1:8000 |
| `platform-local-db-migrate-1` | exited 0 | |
| `platform-local-db-roles-1` | exited 0 | |

Volumes `platform-db_postgres_data` and `platform-local_nats_data` and both networks were created. Tools profile not started.

| Check | Result |
|---|---|
| Container DNS to NATS and Centrifugo | ok |
| `traefik.platform.localhost/dashboard/` | 200 |
| WebSocket upgrade on `api.platform.localhost/connection/websocket` | 101 |
| `api.platform.localhost/actuator/health` | 503: the API is not started, and would still be unreachable (see report 05) |

Not yet tested: data surviving a restart.
