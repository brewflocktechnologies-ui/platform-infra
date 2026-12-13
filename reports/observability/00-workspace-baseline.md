# 00 Workspace baseline (Gate 0, 2026-12-13)

State before any observability change. Only these reports were added.

## Repositories

| Repository | Path | Branch | Working tree | Head |
|---|---|---|---|---|
| platform-infra | `INFRA/platform-infra` | `story/PRODUCTOPS-3` (PR #1 open) | clean before these reports | `f8758f5` |
| platform-core | `BE/platform-core` | `story/PRODUCTOPS-3` | clean | `16500cf` |
| platform-db | `DB/platform-db` | `story/PRODUCTOPS-3` | clean | `15095a0` |
| platform-agentweb | `FE/DASHBOARD/platform-agentweb` | `main` | clean | `d55460c` |

Each has its own `.git` and a `github.com/brewflocktechnologies-ui/<name>` remote. The workspace root is not a
repository. `FE/CHATWIDGET/platform-widget` exists and is empty.

## Builds and Compose entry points

| Repository | Dockerfile | Compose | Started with |
|---|---|---|---|
| platform-infra | none | `compose.yaml`, `compose.local.yaml`, `compose.tools.yaml` (selected by `COMPOSE_FILE` in `.env`) | `docker compose up -d` |
| platform-core | native image (GraalVM 25) | `docker-compose.yml` (optional container run) | `mvn spring-boot:run -Plocal`, port 8081 |
| platform-db | migrator image | `deploy/compose.vps.yaml` (unused draft) | through platform-infra |
| platform-agentweb | none | none | `pnpm dev` |

## Local environment

| Item | Value |
|---|---|
| Docker context / server / Compose | `default` / 29.9.2 / 5.7.0 |
| Runtime | Rancher Desktop WSL distribution, cgroup v2, overlayfs snapshotter, Kubernetes disabled |
| Docker VM | 24 CPU, 11.5 GiB RAM |
| Windows host | 23.7 GB RAM, 12.2 GB free at audit time; C: 298 GB free, E: 134 GB free |
| Volumes to preserve | `platform-db_postgres_data`, `platform-local_nats_data` |
| Platform containers | stopped. Exited `k8s_*` containers from the earlier Kubernetes install remain |
| Ports 80, 3000, 3100, 3200, 4317, 4318, 5173, 5432, 7777, 8000, 8080, 8081, 8222, 9081, 9090, 9093, 9100, 9121, 9187, 12345 | free |

Commands: `git status -sb`, `docker version`, `docker info`, `docker ps -a`, `docker volume ls`, `netstat -ano`.
