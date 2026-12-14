# 20 Security and retention (local)

- Published on 127.0.0.1 only: 3000, 9090, 9093, 4317, 4318. Loki, Tempo, exporters, proxy and Traefik's
  metrics port publish nothing. Prometheus, Alertmanager and OTLP have **no authentication**: any local process
  can read or write to them.
- Every container on `platform-local` can reach Traefik's metrics port and Centrifugo's `/metrics`; neither is
  routed by the gateway.
- Docker API: only the proxy mounts the socket for this stack, GET on containers and networks, on an internal
  network. That exposes all containers' environment variables and files to Alloy and the proxy.
- Secrets: generated into the git-ignored `.env`; none found in any committable file of platform-infra.
- Images are pinned to tags; digests are in 08 and not yet used in Compose.
- Retention: see 11, 12 and `docs/observability`. Storage is single-copy named volumes.
- Before committing: platform-infra is public.
