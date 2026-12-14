# 17 Database monitoring validation

`platform_monitor`, created by platform-db's `roles.sql` (uncommitted change in that repository):

| superuser | bypassrls | member of pg_monitor | usage on schema `platform` |
|---|---|---|---|
| no | no | yes | no |

The exporter is up, `pg_up` is 1 and the PostgreSQL dashboard has data. Slow statements and errors reach Loki
from the server log. `pg_stat_statements` is not enabled. `roles.sql` without `monitor_password` was not run.
