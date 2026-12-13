# 11 Logs validation

| Check | Result |
|---|---|
| Loki `-verify-config` | pass |
| Stream labels | `environment`, `service`, `service_name` only |
| Gateway request with `?token=<marker>` | logged, marker replaced by `<redacted>` |
| PostgreSQL error with a `DETAIL` line | error kept, `DETAIL` line dropped |
| Logs still queryable after restarts | yes |
| Compactor and retention | enabled in config; **deletion not observed** (needs more than 24 h) |
| Application (platform-core) logs | **not collected**: it runs on Windows (Gate 3) |

SQL text in PostgreSQL `STATEMENT` lines is kept, so a hand-written statement with literal values is stored.
