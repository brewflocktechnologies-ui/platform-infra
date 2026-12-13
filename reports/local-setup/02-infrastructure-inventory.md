# Infrastructure inventory (2026-12-13)

## Compose (`INFRA\platform-infra`, project `platform-local`)

`.env` selects `compose.yaml`, `compose.local.yaml`, `compose.tools.yaml` through `COMPOSE_FILE`, so the command is `docker compose up -d` (not the `-f` form in the brief).

| Service | Container | Image | Tag check |
|---|---|---|---|
| postgres | `platform-db-local` | `postgres:18-alpine` | resolves |
| db-migrate (one-off) | | built from `platform-db` | base images not verified (`eclipse-temurin` manifest check hung) |
| db-roles (one-off) | | `postgres:18-alpine` | resolves |
| traefik | `platform-traefik` | `traefik:v3.8.2` | resolves |
| nats (JetStream) | `platform-nats` | `nats:2-alpine` (floating) | resolves |
| centrifugo | `platform-centrifugo` | `centrifugo/centrifugo:v6` (floating) | resolves |
| sonarqube, microcks (profile `tools`) | | `community`, `latest` (floating) | not checked |

- Networks: `platform-local`, `platform-db_platform-db-net`.
- Volumes: `platform-db_postgres_data`, `platform-local_nats_data`. None exist yet.
- Scripts: `bootstrap`, `db-migrate`, `db-reset` (**destructive**, asks first), each in `.ps1` and `.sh`. No Makefile (`make` is not installed).
- Not present: Valkey, backup, restore, TLS, server overlay.

## Database (`platform-db`)

- Database `mydb`, schema `platform`, 26 tables with forced row-level security on the chat tables, keyed on `app.tenant_id`.
- Flyway 10.11.0 through its own Java runner; two streams (`ddl`, `dml`), 68 DDL scripts; Gradle 9.1.0 wrapper.
- Roles: `postgres` (migrations), `platform_app` (application, with session time limits), `platform_migrator`.
- Extension: `pgcrypto`. No pgvector.
- Seeds tenants only; `mydb` has no inboxes or agents.

## Backend (`platform-core`)

- Spring Boot 4.1.2, Java 25, Maven (no wrapper), Spring Modulith. Profile `local` reads `.env`.
- Run: `mvn spring-boot:run -Plocal`. Health: `/actuator/health/readiness`.
- NATS (`jnats`) and Centrifugo are integrated. No Redis or Valkey.
- Demo database: `bash dev-tools/e2e/setup-db.sh` drops and recreates `platform_e2e` only.
- Tests: the repository's chat report records 123 unit, 22 integration and 21 end-to-end checks passing. **Not re-run here.**

## Frontends

Nothing to inspect. No Node version, scripts, ports or API settings exist.

## Toolchain on this machine

JDK 25.0.3 (`JAVA_HOME` set), Maven 3.9.16, Node 24.18.0, npm 12.0.2, pnpm 10.11.0, Git 2.54.0, k6. Not found: `make`, `yarn`, `psql`, `bru`.
