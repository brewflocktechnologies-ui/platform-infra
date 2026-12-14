# 0003: Remove OpenFGA

Date: 2026-12-14. Status: accepted (PRODUCTOPS-13).

**Context.** OpenFGA ran in this stack for later resource authorization. No application ever called it: platform-core decides from memberships and role permissions in PostgreSQL, under row-level security.

**Decision.** Remove its services, profile, port, variables, scripts and checks. platform-db no longer creates its database. platform-core keeps one `AuthorizationService` contract, so an external engine can be added later if relationship-based sharing needs it.

**Consequences.** One service and one database fewer. A machine that ran the old `authorization` profile still has its containers: `docker compose up -d --remove-orphans` removes them and keeps the data. Existing machines keep the database `openfga`, the role `openfga` and any `OPENFGA_*` values in `.env`: nothing reads them. Dropping them is a manual step for after review:

```sql
DROP DATABASE openfga;
DROP ROLE openfga;
```

This supersedes the OpenFGA parts of ADR 0001 and 0002 and of `INFRA_DECISIONS.md`.
