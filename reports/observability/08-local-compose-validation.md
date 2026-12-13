# 08 Local Compose validation (Gate 2, 2026-12-13)

| Check | Result |
|---|---|
| `docker compose --profile observability config -q` | pass |
| Services without the profile | postgres, db-migrate, db-roles, traefik, nats, centrifugo: no monitoring service |
| `up -d` | all services running; `db-migrate` and `db-roles` exit 0 |
| `down` then `up -d` | 11 of 11 scrape targets up; 4 tenants before and after |
| `scripts/observability.ps1 validate`, `health`, `backup` | each exit 0 |
| Backup | six archives written; services restarted. **Restore not tested** |
| `scripts/bootstrap.ps1` on the existing `.env` | added both new secrets, changed no existing value. `bootstrap.sh` not run |

Memory at rest (`docker stats`): about 530 MB for the monitoring containers, Grafana 263 MB of it. No load test.

## Changed from the design

- cAdvisor removed (18).
- Node Exporter has no host mount: on Windows, `/` resolved to the whole `C:` drive inside the container. It was
  mounted read-only for a few minutes during this session, then removed.
- Socket proxy permissions reduced to containers and networks.
- No VPS overlay or `.sh` twin of the script yet (Gate 5).

## Image digests tested

| Image | Digest |
|---|---|
| prom/prometheus:v3.17.0 | sha256:a6f2ddb4d32d78318cb4b13444db5bc15121785be19b74599ae1067a9a20761c |
| prom/alertmanager:v0.35.1 | sha256:4e3d029e69c7f61dd53a2b31a3dc427a2b81736cffca185c0854075e07969e36 |
| grafana/grafana:13.4.0 | sha256:0dcf4655bb133fe9f477dadc16c89b28d3da234b4598221ea693c391ac0d68b2 |
| grafana/loki:3.7.11 | sha256:4c86f2ad5003304c8da84d29da2279b04eb999d716f8089c88e4fa4a44b0781e |
| grafana/tempo:3.1.2 | sha256:9864b014568ad47fb5e8aab0a7b177c93fd4c0de73d80b2d7375a17cf0b0a731 |
| grafana/alloy:v1.22.1 | sha256:74a1164f67d9ca7aa08e2d83cbe757bfcc1347376f89b90ac41ab1b668881ee9 |
| tecnativa/docker-socket-proxy:3.4 | sha256:0467aabfeed03217eda01a041ac7b207d764370658c6f3e1d48a08cbe2d8204d |
| quay.io/prometheuscommunity/postgres-exporter:v0.21.1 | sha256:a88794758ad461c75f3825b51cde4bde730bdff04b3b24d00efe14217e41f615 |
| natsio/prometheus-nats-exporter:0.20.3 | sha256:4b8ddc1c86fec360b5cd3d5e1fbc6fb52bdafd5805bba3901cc52926538af255 |
| prom/node-exporter:v1.13.1 | sha256:7296504d4ada44b7d7ab4431e27e9f9900d8488f8d55842f4b12ae2704e16dfe |
