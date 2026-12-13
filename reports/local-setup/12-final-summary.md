# Final summary (2026-12-13)

Everything below was observed on this machine unless marked otherwise.

1. **Working:** Postgres, Traefik, NATS JetStream, Centrifugo, migrations, `platform-core` on the JVM, chat end to end, contract test, restart persistence, backup and restore.
2. **Not working or absent:** dashboard, widget, authentication. BootUI through the gateway.
3. **Containers:** `platform-db-local`, `platform-traefik`, `platform-nats`, `platform-centrifugo` healthy; `platform-local-db-migrate-1` and `platform-local-db-roles-1` exited 0. Microcks and SonarQube off.
4. **Ports:** API 8081; Traefik 80; Postgres 5432; NATS 4222; Centrifugo 8000 (all but the API on 127.0.0.1).
5. **URLs:** `http://api.platform.localhost`, `ws://api.platform.localhost/connection/websocket`, `http://traefik.platform.localhost`.
6. **Migrations:** DDL 68 applied (v27.1), DML 2 applied (v1.2).
7. **Tests:** 124 unit, 22 integration, 21 end-to-end, 20 contract operations, all passed.
8. **Blockers to the brief's definition of done:** no dashboard or widget code.
9. **Manual steps:** keep Rancher's Kubernetes off.
10. **Start:** report 11, "Start".
11. **Stop:** report 11, "Stop".
12. **Backup and restore:** report 11.

Changes made: Kubernetes disabled; `host-gateway` mapping removed from `compose.local.yaml` and `compose.tools.yaml`; reports added.

Valkey was not added: nothing uses it.
