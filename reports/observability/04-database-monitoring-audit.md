# 04 Database monitoring audit (platform-db)

| Area | Found |
|---|---|
| Server | PostgreSQL 18.7, one instance, in platform-infra |
| Migrations | Flyway through platform-db's own migrator |
| Roles | `deploy/ops/bootstrap/roles.sql` (not Flyway), idempotent, run by the `db-roles` one-off on every `up` |
| Existing roles | `platform_migrator`, `platform_app`; no monitoring role |
| Extensions | `pgcrypto`. `pg_stat_statements` only in the unused VPS draft |

## Recommendation

Role ownership is platform-db's, so add the monitoring role to `roles.sql`, not to a migration and not to
platform-infra:

- `platform_monitor`, `LOGIN`, `GRANT pg_monitor`, connection limit 5; no superuser, no access to the `platform`
  schema.
- Password passed with `-v monitor_password=...`, skipped when the variable is not given, so other callers of
  the file keep working.
- platform-infra's `db-roles` passes it from `.env`.

`pg_monitor` exposes query text in `pg_stat_activity`; only the exporter uses the role and it does not export
query text by default. `pg_stat_statements` needs a Postgres restart and is left out until slow-query logs
(already on, collected by Loki) prove insufficient.
