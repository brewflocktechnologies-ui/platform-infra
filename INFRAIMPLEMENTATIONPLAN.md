# Implementation plan (PRODUCTOPS-8)

| Step | Work | Check |
|---|---|---|
| 1.1 | Pin versions, memory limits, `compose.stage.yaml`, `env/stage.env.example` | both merged configurations validate |
| 1.2 | Traefik route for Keycloak, stage TLS and socket proxy | only intended routes and ports |
| 1.3 | Keycloak and OpenFGA databases and roles (`platform-db`) | each role connects to its own database only |
| 1.4 | Keycloak with a development realm, `platform-core` client, test user | discovery, token, signature verification |
| 1.5 | OpenFGA with datastore migration, store and minimal model | allowed and denied checks |
| 1.6 | Valkey with password, memory limit, persistence | set, get, delete, TTL, restart |
| 1.7 | SeaweedFS S3 with private bucket | upload, download, list, delete, bad credentials, restart |
| 1.8 | Scripts, tests, documentation, independent review, report | `scripts/verify-local.sh` passes |

Not in this phase: business tables, tenant APIs, chat, AI, NATS or Centrifugo changes, the backend's login.
