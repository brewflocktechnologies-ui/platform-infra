# 12 Traces validation

The table below is the Gate 2 synthetic test. HTTP and NATS propagation with platform-core: see 15.

| Check | Result |
|---|---|
| OTLP span from Windows through Alloy to Tempo | retrieved through Grafana by trace id |
| `authorization` and `url.query` attributes with a marker value | removed |
| Trace created before a Tempo restart | still retrievable |
| Search Loki for a trace id | finds the gateway log line containing it (synthetic) |
| Grafana trace-to-logs and log-to-trace links | provisioned; **not clicked in the UI** |
| Retention | 24 h in both `backend_scheduler` and `backend_worker` (`/status/config`); the scheduler default was 14 days until set |
