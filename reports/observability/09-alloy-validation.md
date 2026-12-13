# 09 Alloy validation

| Check | Result |
|---|---|
| `alloy validate` (1.22.1) | pass |
| Docker discovery and log tailing through the socket proxy | logs from 15 services of `platform-local` |
| OTLP HTTP from Windows (`localhost:4318`) | 200; span reached Tempo |
| OTLP gRPC (`localhost:4317`) | published, **not tested** |
| Restart | logs and traces flow again |
| Memory limiter, batch, retry, queue | configured; behaviour under pressure **not tested** |

A service that starts after Alloy appears in Loki after the next discovery refresh (up to a minute).
