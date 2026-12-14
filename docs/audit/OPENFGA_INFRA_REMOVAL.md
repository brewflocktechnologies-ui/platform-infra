# OpenFGA removal from platform-infra

Decision and manual cleanup: [ADR 0003](../adr/0003-remove-openfga.md).

| Removed | Verified |
|---|---|
| services `openfga-migrate`, `openfga` and profile `authorization`; port 8090 | no OpenFGA service in `docker compose --profile "*" config`; no container |
| `OPENFGA_*` in env examples, bootstrap and db-roles | compose validation |
| checks in `verify-local.sh` and `tests/identity.mjs`; `openfga/model.json` | full persistence run passes |
| references in README, runbook, architecture | read |

**Kept:** database `openfga`, role `openfga` (present after the run) and any `OPENFGA_*` in a developer's `.env`. No volume was deleted. Past reports and plans still mention OpenFGA as history.
