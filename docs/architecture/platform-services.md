# Platform services

```mermaid
flowchart LR
  B["Browser"] --> T["Traefik :80 (stage :443)"]
  T -->|api.platform.localhost| API["platform-core"]
  T -->|/connection| C["Centrifugo"]
  T -->|auth.platform.localhost| K["Keycloak"]
  API --> PG[("PostgreSQL<br/>platform")]
  API --> N["NATS JetStream"]
  API --> V["Valkey"]
  API --> F["OpenFGA"]
  API --> S["SeaweedFS S3"]
  API --> C
  K --> PG2[("database keycloak")]
  F --> PG3[("database openfga")]
```

| Network | Members | Why |
|---|---|---|
| `platform-local` | gateway and every service an application talks to | application traffic |
| `platform-db_platform-db-net` | PostgreSQL and what needs a database | the database is not on the application network |
| `platform-observability`, Docker API network | see `docs/observability` | |
| `traefik-docker` (stage) | Traefik and its socket proxy | no socket in Traefik |

platform-core uses Keycloak (`identity` profile). It does not use OpenFGA, Valkey or S3 yet. OpenFGA has its own `authorization` profile and stays off until authorization is built.

## Reaching services

| From | Keycloak | OpenFGA | Valkey | S3 |
|---|---|---|---|---|
| Your machine | `http://auth.platform.localhost` | `http://127.0.0.1:8090` | `127.0.0.1:6379` | `http://127.0.0.1:8333` |
| A container on `platform-local` | `http://keycloak:8080` | `http://openfga:8080` | `valkey:6379` | `http://seaweedfs:8333` |

The token issuer is always the public address (`http://auth.platform.localhost/realms/platform-dev`), also for a
token fetched inside Docker. A service must compare that string, and fetch keys from `http://keycloak:8080`.
Java on Windows may not resolve `*.localhost`: keep this in mind when the backend adds sign-in.
