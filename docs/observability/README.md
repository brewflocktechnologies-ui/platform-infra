# Observability

Prometheus, Alertmanager, Grafana, Loki, Tempo and Alloy, with exporters for PostgreSQL, NATS and the Docker
host. One Compose definition (`compose.observability.yaml`) plus an overlay per environment. Only the local
overlay exists so far.

## Run it

```powershell
.\scripts\bootstrap.ps1
.\scripts\observability.ps1 up
.\scripts\observability.ps1 health
```

An existing `.env` also needs `:compose.observability.yaml:compose.observability.local.yaml` appended to
`COMPOSE_FILE`; `bootstrap` adds the new secrets but does not change that line.

| What | Where |
|---|---|
| Grafana (user `admin`, `GRAFANA_ADMIN_PASSWORD` in `.env`) | http://localhost:3000 |
| Prometheus | http://localhost:9090 |
| Alertmanager | http://localhost:9093 |
| OTLP for applications on this machine | `localhost:4317` (gRPC), `localhost:4318` (HTTP) |
| OTLP for containers on the monitoring network | `alloy:4317`, `alloy:4318` |

`down` stops the monitoring services and keeps their data. To stop the whole platform use
`docker compose --profile "*" down`, never with `-v`.

## What is collected

| Signal | Source |
|---|---|
| Metrics | every monitoring service, Traefik, Centrifugo, PostgreSQL, NATS and JetStream, the Docker host |
| Logs | containers of the `platform-local` and `platform-core-service` Compose projects, and `agent-api` and `model-gateway` of `platform-aiagent` |
| Traces | whatever sends OTLP to Alloy, including platform-core |

platform-core sends nothing by default. On this machine, set these in its `.env` (see its `.env.example`): `METRICS_PORT`,
`METRICS_ADDRESS`, `TRACING_EXPORT_ENABLED=true`, `OTLP_TRACES_ENDPOINT`, `TRACING_SAMPLE_RATE`, `LOG_FILE`. Its
metrics are read from port 9081 (`observability/targets/local`), on the host or as a container, and its log from
`BE/platform-core/logs`; as a container it logs to stdout and sends traces to Alloy. `TargetDown` and `ApiUnavailable`
fire only when neither is up.

platform-aiagent is scraped as a container only, at `platform-aiagent:9091`
(`observability/targets/local/platform-aiagent.yml`): unlike platform-core it is never run from an IDE on the
host, so there is no `host.docker.internal` target. It joins the monitoring network through its own
`compose.monitoring.yaml`, so start it with
`docker compose -f compose.yaml -f compose.monitoring.yaml up -d`; without that override the target is down.
Its traces reach Alloy only when its Langfuse keys are set, because Langfuse's SDK is what makes the spans.
What each of its six metrics means is in `AI/platform-aiagent/docs/operations/RUNBOOK.md`, "Where to look".
They are per instance and reset by a restart, and the agent's own ledger, not `agent_model_cost_usd_total`,
is the authority on money. Dashboard: "AI agent".

Two of its containers are in Loki: `agent-api` as `service="platform-aiagent"` (JSON, one object a line, with
`request_id`, never message text or a token) and `model-gateway` as `service="platform-aiagent-gateway"`,
which is where the provider's status shows up (429, 401). The five Langfuse containers of the same Compose
project are left out, and so is the separate RAGFlow project `platform-aiagent-ragflow`: Alloy keeps
`<project>;<service>` pairs, and its regexes are fully anchored, so `platform-aiagent` never matches
`platform-aiagent-ragflow`.

Not collected: per-container CPU and memory, per-query database timings, browser telemetry. There is no Valkey
or Redis in the platform.

## Alerts

`observability/prometheus/rules/platform.yml`, tested by `prometheus/tests/platform.test.yml`. They are shown in
Prometheus, Alertmanager and Grafana and **sent nowhere**: choose a destination and add it to
`observability/alertmanager/alertmanager.yml`.

No monitoring on the same machine can report that the machine is down. A server needs an outside uptime check.

## Dashboards

The JSON in `observability/grafana/dashboards` is the source; edits made in Grafana are not kept.

## Security

- Ports are bound to 127.0.0.1. Loki, Tempo and the exporters publish none.
- Alloy reaches Docker through a proxy that allows only reading containers and networks. That still includes
  **every container's environment variables and files** on this Docker, so treat Alloy and the proxy as
  holding all secrets. The proxy sits on an internal network shared only with Alloy.
- Alloy drops PostgreSQL `DETAIL` and parameter lines, which repeat row values, and masks values that follow
  words such as `password`, `token` or `api_key`. This is pattern matching: it is a safety net, not permission
  to log secrets. SQL text in `STATEMENT` lines is kept.
- Traces lose authorization, cookie and query-string attributes in Alloy.
- Traefik still mounts the Docker socket directly, as before.

## Storage and retention

| Data | Local default | Setting in `.env` |
|---|---|---|
| Metrics | 7 days | `PROMETHEUS_RETENTION` |
| Logs | 72 hours | `LOKI_RETENTION` (24h or more) |
| Traces | 24 hours | `TEMPO_RETENTION` |

Named volumes `platform-observability_*`, single copy, on one disk. Loki deletes expired data about two hours
after it expires. For durability, move Loki and Tempo to S3-compatible storage.

`.\scripts\observability.ps1 backup` stops the services, writes one archive per volume to `backups/`
(git-ignored) and starts them again. To restore: stop the service, unpack its archive into an empty volume of
the same name, start it.

## Limits on a developer machine

- "Docker host" is the Rancher Desktop VM, not Windows. Node Exporter has no host mount there (`/` would be the
  `C:` drive), so its network figures are only its own.
- cAdvisor is not run: with Docker's containerd image store it sees no containers without the containerd
  socket, which gives full control of the host.
- A container that is recreated can leave its published port unresponsive on Rancher Desktop; restarting the
  container fixes it (seen once, on NATS).
