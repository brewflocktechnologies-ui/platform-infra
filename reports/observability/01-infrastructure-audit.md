# 01 Infrastructure audit

## What runs today (`compose.yaml` + overlays)

| Service | Image (tag) | Actual version | Health check | Networks |
|---|---|---|---|---|
| postgres | `postgres:18-alpine` | 18.7 | `pg_isready` | platform-db-net |
| db-migrate, db-roles | built / `postgres:18-alpine` | one-off | exit code | platform-db-net |
| traefik | `traefik:v3.8.2` | 3.8.2 | `traefik healthcheck` | platform-local |
| nats | `nats:2-alpine` | 2.15.3 | `/healthz` on 8222 | platform-local |
| centrifugo | `centrifugo/centrifugo:v6` | 6.10.5 | `/health` | platform-local |
| sonarqube, microcks (profile `tools`) | `sonarqube:community`, `microcks-uber:latest` | not checked | none | default |

## Monitoring already present

None. No Prometheus, Grafana, Loki, Tempo, Alloy, exporter or alerting exists in any repository, so nothing
would be duplicated.

| Signal | Current state |
|---|---|
| Traefik metrics | off (`traefik.yml` has no `metrics` block); access log to stdout |
| Centrifugo metrics | off (`config.json` has no `prometheus` block) |
| NATS monitoring | on (`-m 8222`), not published |
| PostgreSQL | `track_io_timing=on`, statements over 500 ms logged; no monitoring role; `pg_stat_statements` not loaded |

## Differences from the brief

- **Valkey / Redis does not exist** in any repository. The exporter, dashboard and alerts for it do not apply.
- `compose.vps.yaml` does not exist here. `platform-db/deploy/compose.vps.yaml` is an untested draft that starts
  its own Postgres; it must not be combined with this stack.
- `automation/ansible` and `docs/observability` do not exist.

## Findings

1. Traefik mounts `/var/run/docker.sock` directly. `:ro` does not restrict the Docker API. Existing behaviour,
   not changed by this work unless requested.
2. `nats:2-alpine`, `centrifugo:v6`, `postgres:18-alpine` and `microcks-uber:latest` are floating tags.
3. `scripts/bootstrap.*` generate `.env`; new secrets (Grafana admin, monitoring role) belong there.
