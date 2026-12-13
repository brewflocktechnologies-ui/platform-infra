# 15 platform-core instrumentation (Gate 3, 2026-12-13)

## Changes

- Dependencies: `spring-boot-starter-opentelemetry`, `micrometer-registry-prometheus`; test scope
  `spring-boot-starter-opentelemetry-test`, `spring-boot-starter-actuator-test`. Versions from the Boot parent.
- Metrics port: an extra Tomcat connector instead of `management.server.port` (changed from the design: moving
  health and info would have broken the end-to-end script, Bruno requests and load test). The gateway health
  check is unchanged.
- Trace context goes into the outbox payload, on to a NATS header, and is removed before Centrifugo.
- Spans and timers: `chat.event.outbox`, `.relay`, `.publish`, `.deliver`; the Centrifugo client is observed.
  Scheduled tasks, security filters and actuator requests are not observed.
- Logs: ECS JSON to a file locally, to stdout in the container.

## Results

| Check | Result |
|---|---|
| `mvn clean verify` | 128 unit and 24 integration tests passed |
| New tests | metrics port rule; metrics emitted; trace through outbox and NATS; context not sent to browsers; message text not logged |
| `chat-e2e.mjs` on a fresh database (`platform_obs_e2e`) with telemetry on | 21 of 21 |
| `/actuator/prometheus` | 200 on 127.0.0.1:9081; 401 on the main port and through the gateway |
| Prometheus target | up |
| One chat message in Tempo | request, outbox, relay, publish, deliver, Centrifugo call in one trace |
| Logs in Loki | arrive with `traceId` on lines written inside a request or delivery |
| Message text, visitor name, visitor token in Loki or Tempo | none found |

## Native image (`docker compose build app`)

Three faults that the JVM tests could not show, each fixed:

| Fault | Fix |
|---|---|
| Crash loop: setting the metrics port's address used reflection | call the typed setter |
| No traces: the exporter bean is chosen at build time and was left out | `Dockerfile` builds with it on |
| No traces or scrape: the app was not on `platform-observability` | added to `docker-compose.yml` |

A fourth, in Alloy: the container's logs were labelled `app`; now `platform-core`.

After the fixes, on the native container: `chat-e2e.mjs` 21 of 21; one trace from request to Centrifugo; metrics
on 9081 from inside Docker and 401 on port 8080; logs in Loki; no errors in the app log. The native image reports
no GC pause metrics. The local Prometheus does not scrape the container (see `docs/observability`).

`mvn clean verify` was run again after these fixes: 128 and 24 passed.

Not covered: database query spans (needs another library), inbound calls from other services (there are none),
LLM, document and retrieval metrics (those features do not exist). Ids of tenants, conversations and events
still appear in log lines; none is a metric or stream label.
