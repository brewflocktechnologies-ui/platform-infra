# Phase 1 verification (PRODUCTOPS-8), 2026-12-14

Windows 11, Rancher Desktop (Moby 29.9.2), Compose 5.7.0. Branch `story/PRODUCTOPS-8` in `platform-infra` and
`platform-db`.

## Results

| Command | Exit | Result |
|---|---|---|
| `bash tests/compose-config.sh` | 0 | local and stage valid; local ports loopback only; stage public ports 80 and 443; no socket in stage Traefik; Keycloak admin hidden; no dev realm; no floating tags |
| `bash scripts/up-local.sh` | 0 | eight services healthy; bucket and OpenFGA store created |
| `bash scripts/verify-local.sh --persistence` | 0 | 46 checks passed: health, exposure, database separation, Valkey, Keycloak discovery, token and signature, OpenFGA allow and deny, S3 operations and refusals, data surviving recreated containers |
| `scripts\bootstrap.ps1`, then `bash scripts/bootstrap.sh` | 0 | new settings added; the second run changed nothing |
| `scripts/status-local.sh`, `scripts/down-local.sh` | 0 | all containers removed, volumes kept |
| `mvn spring-boot:run` (platform-core, unchanged) | - | healthy through the gateway after the database permission change |

Idle memory, everything of Phase 1: about 830 MB (Keycloak 500 MB).

## Definition of done

| Item | State |
|---|---|
| Containers start and are healthy | met |
| PostgreSQL, Keycloak, OpenFGA, Valkey, SeaweedFS checks | met |
| Persistence survives recreation | met |
| No unintended public services | met locally; stage checked as configuration only |
| Secrets not committed | met: only example files with empty values |
| Local and stage configurations validate | met |
| Fresh-clone startup documented | documented (`docs/runbooks/local.md`); **not rehearsed on a clean machine** |
| Independent review, no open Critical or High | met (`independent-review.md`) |

## Not done or not verified

- The stage overlay has never run on a server: TLS, the socket proxy, the Keycloak path rule and the SSH tunnel are
  untested.
- `reset-local.sh` and `db-reset` were not run: they delete data.
- `down-local.sh` then `up-local.sh` on empty volumes was not run.
- Passwords are visible in `docker inspect`.
- Health checks exist for the Phase 1 services; some monitoring containers still have none, and monitoring has no
  memory limits.
- platform-core does not use any of the new services yet.

## Depends on

- `platform-db`: `deploy/ops/bootstrap/vendor-databases.sql` on `story/PRODUCTOPS-8`.
- `platform-db` pull request #4 (monitoring role) is still open: without it, `main` of `platform-db` creates no
  `platform_monitor` role on a new machine and the monitoring database exporter fails.

## Update: optional services off by default

Valkey became the `cache` profile, off by default like `identity` and `storage`.

| Command | Exit | Result |
|---|---|---|
| `docker compose up -d` then `verify-local.sh` | 0 | only PostgreSQL, Traefik, NATS and Centrifugo run; 6 checks passed, 4 services reported off |
| `up-local.sh --all` then `verify-local.sh --persistence` | 0 | 47 checks passed |
| `tests/compose-config.sh` | 0 | also checks that a plain local start runs only the core |

The figures and commands above that say eight services start by default no longer apply: they need `--all`.
