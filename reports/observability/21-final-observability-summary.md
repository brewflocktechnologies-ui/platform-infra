# 21 Summary after Gate 3 (not final: Gates 4 to 6 remain)

| # | Acceptance criterion | State |
|---|---|---|
| 1 | Repeatable start | met |
| 2 | Prometheus scrapes expected metrics | met, including platform-core |
| 3 | Dashboards provisioned | met |
| 4 | Loki receives application logs | met |
| 5 | Tempo receives backend traces | met |
| 6 | Trace and log correlation | trace ids in logs; UI links not clicked |
| 7, 8 | Centrifugo, NATS and JetStream metrics | met |
| 9 | Restricted PostgreSQL role | met |
| 10 | Valkey | not applicable |
| 11 | Container logs | met |
| 12 | Works on Rancher Desktop | met, limits in 18 |
| 13 | Application instrumentation tests | met (15) |
| 14 | Frontend telemetry | deferred (03) |
| 15, 16 | Production Compose, VPS documentation | not started |
| 17 | Retention verified | configured; expiry not observed |
| 18 | Alerts fire and recover | met for three rules |
| 19 | Nothing exposed publicly | met locally |
| 20 | Existing startup intact | plain `up` has no monitoring services; platform-core started and served health through the gateway |

Reports 16 and 19 belong to deferred and later work.

Next: the remaining Gate 4 failure tests, then Gate 5 (VPS overlay).
