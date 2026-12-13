# End-to-end validation (2026-12-13)

Database `platform_e2e` (test data only), API on Windows, traffic through Traefik.

| Check | Result |
|---|---|
| `node dev-tools/e2e/chat-e2e.mjs` | 21 of 21 passed |
| `node dev-tools/e2e/chat-contract.mjs` (Microcks) | 20 of 20 operations passed |
| Data after `docker compose --profile tools down` and `up -d` | unchanged: `mydb` 4 tenants; `platform_e2e` 2 tenants, 5 messages; JetStream 1 stream, 1 consumer, 34 messages |
| Backup of `platform_e2e` and restore into a new database | counts, 20 row-level security policies and `platform_app` grant matched |

The 21 checks cover: queueing and automatic allocation, capacity, messages both ways over WebSocket, internal notes hidden from customers, idempotent retry, history, resolve and reassignment, recovery from Centrifugo and NATS outages, and that another tenant and another customer cannot read a conversation.

## Limits of the tenant isolation result

- It proves REST reads across tenants are refused; `AllocationIT` also covers isolation and the missing `app.tenant_id` case.
- Cross-tenant subscription to a realtime channel was not tested separately here.
- Identity itself is unauthenticated: a caller who sends another tenant's key is treated as that tenant.
- Six of 26 tables have no forced row-level security.

Not tested: the simulator pages in a browser, load (k6), SonarQube, the native image and the container.
