# 05 Ports and networks

## Published today (loopback only)

| Port | Service |
|---|---|
| 80 | Traefik |
| 5432 | Postgres |
| 4222 | NATS |
| 8000 | Centrifugo |
| 9001, 8585 | SonarQube, Microcks (`tools`) |
| 8081 | platform-core on the host (not Docker; listens on all interfaces) |

## Proposed additions

| Port | Service | Local | VPS |
|---|---|---|---|
| 3000 | Grafana | 127.0.0.1 | 127.0.0.1, reached by SSH tunnel |
| 9090 | Prometheus | 127.0.0.1 | not published |
| 9093 | Alertmanager | 127.0.0.1 | not published |
| 4317, 4318 | Alloy OTLP | 127.0.0.1 | not published |
| 9081 | platform-core management (host) | used by Prometheus | container network only |

Loki, Tempo, exporters, the socket proxy and Traefik's new metrics entrypoint publish nothing.

## Networks

- New `platform-observability`: the monitoring services, plus Traefik, NATS, Centrifugo (scrape targets).
- `postgres-exporter` also joins `platform-db-net`; Postgres itself is not moved.
- A separate internal network for Alloy and the Docker socket proxy only.

## Container to Windows host

`host.docker.internal` resolved to the Windows host (192.168.127.254) from a container and reached a temporary
server there, verified earlier today during the local setup. A `host-gateway` mapping breaks it. Still to test:
scraping the management port, and whether it can be bound to 127.0.0.1 and still be reached.
