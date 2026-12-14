# Infrastructure verification (PRODUCTOPS-13), 2026-12-15, Docker Desktop

| Check | Result |
|---|---|
| `tests/compose-config.sh` (local and stage) | PASS 8/8 |
| `scripts/up-local.sh --all` | PASS |
| `scripts/verify-local.sh --persistence` | PASS 37/37, none skipped |
| Internal services and unknown hosts through the gateway | PASS, 404 |
| Published ports | all on 127.0.0.1; no 8090 |
| Privileged containers | none; local Traefik mounts the Docker socket (open, Low) |
| Memory limits and restart policy | set on every service |
| Monitoring: metrics, traces, container logs | PASS, see platform-core `docs/audit/E2E_VERIFICATION.md` |

Open: the log collector re-reads the whole file of an application running on a Windows host, repeating lines (Medium); local Prometheus scrapes platform-core only when it runs on the host (Low). Not tested: Stage server, image vulnerabilities, backup restore.
