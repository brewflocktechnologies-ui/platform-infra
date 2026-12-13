# Known issues (2026-12-13)

| Issue | Owner |
|---|---|
| Dashboard and widget do not exist | `platform-agentweb`, `platform-widget` |
| No authentication; tenant and agent headers are trusted | `platform-core` |
| Six of 26 tables have no forced row-level security, against the rule in the root `CLAUDE.md` | `platform-db` (or correct the rule) |
| `mydb` has no inbox or agent seed, so chat is tried on `platform_e2e` | `platform-db` |
| Flyway 10.11.0 does not list PostgreSQL 18 as supported | `platform-db` |
| Plain Linux Docker now needs its own `host.docker.internal` mapping | `platform-infra` |
| README and `SETUP_ENV.ps1` still say Docker Desktop | `platform-infra`, `platform-db` |
| BootUI answers 403 through the gateway; use `http://localhost:8081/bootui/` | `platform-core` |
| `nats`, `centrifugo`, `sonarqube`, `microcks` tags float | `platform-infra` |
| No backup or restore scripts (commands are in report 11) | `platform-infra` |
