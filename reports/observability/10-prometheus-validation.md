# 10 Prometheus validation

`promtool check config` passes. Targets up (11 of 11): prometheus, alertmanager, grafana, loki, tempo, alloy,
traefik, centrifugo, nats-exporter, postgres-exporter, node-exporter.

- History was continuous across a restart (same sample count before and after).
- Traefik reports no requests to its own dashboard or API (internal services), so test traffic has to go through
  a real route.
- Missing by design: platform-core (no endpoint until Gate 3), cAdvisor (18), Valkey (does not exist).
- Retention 7 days is set by flag; expiry itself cannot be observed yet.
