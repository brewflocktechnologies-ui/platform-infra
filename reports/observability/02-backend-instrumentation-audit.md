# 02 Backend instrumentation audit (platform-core)

| Area | Found |
|---|---|
| Versions | Spring Boot 4.1.2, Java 25, Maven, Spring Modulith 2.1.1, jnats 2.27.0 |
| Actuator | present; exposes `health,info` only; probes enabled |
| Micrometer registry, tracing, OpenTelemetry | none. `opentelemetry.version=1.67.0` is set in `pom.xml` with no OpenTelemetry dependency declared in it |
| Logging | SLF4J, default console pattern, plain text; no logback file |
| Security | `SecurityConfig` chains deny unknown paths; `/actuator/health*` and `/info` public, other actuator paths need the admin user |
| Outbound HTTP | one: `RealtimePipeline` to Centrifugo, built with static `RestClient.builder()` |
| NATS | `RealtimePipeline`: outbox relay publishes to `chat.events.<tenant>.<type>`, consumer `chat-realtime` |
| Jobs | `@Scheduled` in `Router` and `RealtimePipeline` |
| Database | JPA plus `JdbcClient`, Hikari; no Valkey |
| Tests | 124 unit and 22 integration tests passed on this commit earlier today (`mvn -B clean verify`) |

## What instrumentation has to change

- **Trace continuity is broken by the outbox.** The HTTP request writes a row; a scheduled job publishes it
  later, on another thread, with no trace context. To join them, `ChatEvents` adds a `traceparent` field to the
  outbox JSON payload (already `jsonb`, so **no migration**), the relay copies it to a NATS header, and it is
  removed before the event goes to Centrifugo.
- The static `RestClient.builder()` will not be traced or measured. Inject the auto-configured builder.
- `/actuator/**` is reachable through the gateway on `api.platform.localhost`. A Prometheus endpoint needs its
  own management port (proposed 9081) so it is never routed. The Traefik health check in
  `traefik/routes/platform-core.yml` then needs `/readyz` on the main port
  (`management.endpoint.health.probes.add-additional-paths=true`).
- The app runs natively on Windows, so a collector cannot read its stdout. See 07 for the log path.
- Logged values today are ids (conversation, tenant, agent, event) and exception text; no message content was
  seen. Ids stay in log lines, never in Loki or Prometheus labels.
