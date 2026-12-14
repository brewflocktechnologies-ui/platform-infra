# 0002 Keycloak and OpenFGA use the one PostgreSQL server

**Status:** accepted (PRODUCTOPS-8).

**Context.** Both need a database. The platform has one PostgreSQL, and `platform-db` owns roles and databases.

**Decision.** One database and one owner role for each, created by `platform-db`'s
`deploy/ops/bootstrap/vendor-databases.sql`. `PUBLIC` cannot connect to them. Each product migrates its own tables.

**Consequences.** One server to back up, and one failure affects all three. `platform_app` cannot open them.
