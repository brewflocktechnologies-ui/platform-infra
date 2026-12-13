# Database validation (2026-12-13)

PostgreSQL 18.7, database `mydb`, newly created.

| Check | Result |
|---|---|
| DDL migrations | 68 applied, at v27.1 |
| DML migrations | 2 applied (history also holds a baseline row), at v1.2 |
| Tables in schema `platform` | 26 |
| Tables with forced row-level security | **20 of 26** |
| `platform_app`, `platform_migrator` | not superuser, no `BYPASSRLS` |
| `platform_app` password login from the database network | ok |
| Rows visible without `app.tenant_id` | 0 in `chat_contact` (the table is empty, so this proves little; see the isolation tests at Gate 3) |
| Seeded tenants | `default-org`, `eng-team`, `data-science`, `qa-team` |

- The six tables without forced row-level security are expected to be the foundation tables (`tenant`, `organization`, `platform_user`, `role`, `workspace`, `subscription`), which have no RLS scripts. This differs from the platform contract in the root `CLAUDE.md` ("every table"). It belongs to `platform-db`.
- Flyway warns that PostgreSQL 18 is newer than it supports (latest tested: 16). Migrations succeeded.
- Schema validation from `platform-core` is not done yet.
