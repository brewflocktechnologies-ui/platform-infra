# Rancher validation (2026-12-13)

- Kubernetes disabled with `rdctl set --kubernetes.enabled=false` (approved). To undo, set it to `true`.
- After the restart, ports 80, 443, 5432, 4222, 8000 and 8081 had no listener. The exited `k8s_*` containers were left in place.
- Context `default`, Moby 29.9.2, Compose 5.7.0. Image pulls and the `db-migrate` build succeeded.

## Host access from containers: broken by one mapping

Tested with a temporary HTTP server on Windows port 8099 and throwaway containers on `platform-local`:

| Container setting | `host.docker.internal` resolves to | Reaches Windows |
|---|---|---|
| no `extra_hosts` | `192.168.127.254` | yes |
| `host.docker.internal:host-gateway` | `172.17.0.1` | **no**, connection refused |

`compose.local.yaml` (traefik) and `compose.tools.yaml` (microcks) set that mapping, so `api.platform.localhost` could not reach an API run on Windows.

**Fixed (approved):** both mappings removed and Traefik recreated. It now resolves `192.168.127.254`, and the API is reachable through the gateway.
