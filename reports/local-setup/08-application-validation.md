# Application validation (2026-12-13)

## platform-core (JVM, on Windows, port 8081)

| Check | Result |
|---|---|
| `mvn -B clean verify` | BUILD SUCCESS: 124 unit and 22 integration tests, 0 failures or skips. The `ERROR` lines in the log come from failure-handling tests |
| Testcontainers under Rancher Desktop | works with no extra settings |
| `mvn spring-boot:run -Plocal` against `mydb` | starts; readiness 200 through Traefik |
| `/actuator/health`, `/swagger-ui/index.html`, `/v3/api-docs` | 200 through Traefik |
| `GET /allocation/queue` with `X-Tenant-Key: default-org` | 200, empty (no chat data in `mydb`) |
| `/bootui/` | 200 on `http://localhost:8081`, 403 through the gateway |

The application starting and the integration tests are the schema check; Hibernate schema validation is not switched on (`ddl-auto=none`).

## Dashboard and widget

Not started: no code exists. No frontend tests, lint or builds to run.
