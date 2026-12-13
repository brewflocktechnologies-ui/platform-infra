# Phase 0 baseline

Date: 2026-12-13. Source: `E:\AGENTICAI-SUPPORT-PLATFORM\init.txt`. Read-only inspection: no container was started or stopped, no configuration or database was changed, nothing was installed.

Status: this is the state before any change. For the current state see [12 final summary](12-final-summary.md).

Details: [01 repositories](01-repository-inventory.md), [02 infrastructure](02-infrastructure-inventory.md), [03 configuration and ports](03-configuration-and-port-map.md), [04 risks](04-risk-register.md).

## Findings

- The backend, database and infrastructure repositories exist and already form a working stack on paper: `docker compose config` passes, and `.env` secrets match across the three.
- **The dashboard and widget do not exist.** Both local folders are empty. GitHub `platform-agentweb` holds only a README; there is no `platform-widget` repository.
- **Rancher Desktop has Kubernetes enabled** (1.37.3). Its Traefik holds ports 80 and 443. The brief requires Kubernetes disabled.
- Docker CLI is connected to Rancher Desktop (context `default`, Moby 29.9.2, Compose 5.7.0). Docker Desktop is not installed; its stale `desktop-linux` context remains.
- No platform images, volumes or networks exist, so **there is no local database to back up**.
- **Valkey is not used** by any repository.

## Where the brief differs from the workspace

| Brief | Actual |
|---|---|
| Five repositories, siblings under the root | Three, under `BE\`, `DB\`, `INFRA\`; `FE\` folders are empty. The infra scripts expect this nested layout, so there is no path mismatch |
| Valkey in the stack | Not defined, not referenced |
| Do not add `host-gateway` | Already present in `compose.local.yaml` and `compose.tools.yaml` |
| `dashboard.` and `widget.platform.localhost` | No routes; realtime is `api.platform.localhost/connection`, not `realtime.` |
| Authentication | Not built: tenant and agent headers are trusted |

## Cannot meet the definition of done as written

Dashboard, widget and authentication are development work, not local setup. What can be verified now: infrastructure, migrations, API, realtime, chat end to end (through the simulator pages in `platform-core`) and tenant isolation.

## Proposed plan

| Gate | Work | Needs from you |
|---|---|---|
| 1 | Disable Kubernetes in Rancher Desktop; recheck ports 80 and 443; validate image pulls | Approval (it restarts Rancher) |
| 2 | `docker compose up -d` in `platform-infra` (creates the network and volumes, migrates, applies roles); test that Traefik reaches the Windows host | Approval. If `host-gateway` breaks the route, approve removing it |
| 3 | `mvn spring-boot:run -Plocal`; health, Swagger; `mvn clean verify`; `setup-db.sh`, `chat-e2e.mjs`, `chat-contract.mjs` | Approval |
| 4 | Restart-persistence check, everyday scripts for what is missing (up, down, status, backup, restore), reports 05 to 12 | None beyond the above |

Recommended: leave Valkey out and record dashboard and widget as out of scope.
