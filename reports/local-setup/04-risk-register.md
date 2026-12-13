# Risk register (2026-12-13)

| # | Risk | Severity | Basis | Action |
|---|---|---|---|---|
| 1 | Kubernetes Traefik holds port 80, so the platform gateway cannot bind or is bypassed | Blocker | verified | Disable Kubernetes in Rancher Desktop |
| 2 | Dashboard and widget do not exist | Blocker for the definition of done | verified | Take out of scope, or plan as development work |
| 3 | `extra_hosts: host.docker.internal:host-gateway` may override Rancher's host mapping, breaking the route to the API on Windows | High | **not tested** | Test at Gate 2; remove only if it fails |
| 4 | No authentication: `X-Tenant-Key` and, with `CHAT_LOCAL_IDENTITIES=true`, `X-Agent-Id` are trusted | High before any server, accepted locally | documented in repositories | Keep ports on loopback |
| 5 | Integration tests (Testcontainers) may need extra settings under Rancher Desktop | Medium | **not tested** | Run `mvn clean verify` at Gate 3 |
| 6 | Floating image tags (`nats`, `centrifugo`, `sonarqube`, `microcks`) | Medium | verified | Pin once a version is proven |
| 7 | No backup or restore scripts | Medium | verified | Add at Gate 4, before any data worth keeping |
| 8 | Flyway 10.11.0 predates Postgres 18 | Low | assumption; repository CI targets 18 | Watch migration warnings |
| 9 | `mydb` has no inboxes or agents, so chat cannot be tried there | Low | verified | Use `platform_e2e` |
| 10 | `platform-core` and `platform-infra` are public while the app has no authentication | Low | verified | Confirm this is intended |
| 11 | Native image and container path are unverified | Low for local | documented in `PROPOSAL.md` | Run the API on the JVM |
