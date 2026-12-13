# 03 Dashboard instrumentation audit (platform-agentweb)

| Area | Found |
|---|---|
| Stack | Vue 3.5, Vite 7, TypeScript, pnpm 10, Vue Router 5, Pinia, TanStack Query |
| API client | `src/api/index.ts` returns a **mock** backed by JSON files. No HTTP calls exist |
| Authentication | mock; sign-in accepts anything |
| Error handling | per-mutation `onError` toasts and `LoadError`; no `app.config.errorHandler`, no `unhandledrejection` handler |
| Telemetry, web vitals | none |
| Runtime configuration | none; only `import.meta.env.MODE` |
| Delivery | static `dist/`; `Jenkinsfile` builds and tests, does not deploy; no Dockerfile |

## Recommendation: defer browser telemetry

There is no API to fail, no authentication to protect an ingestion endpoint, and no deployed origin to restrict
CORS to. An unauthenticated telemetry endpoint would be the only real endpoint the app calls. Revisit when the
backend-for-frontend with sign-in exists. The "Dashboard/browser" Grafana dashboard is deferred with it, and
acceptance criterion 14 is met only in the sense that nothing is transmitted.

## Widget (`platform-widget`, empty)

When it exists: W3C `traceparent` on API calls, error and web-vital capture without message content or page
URLs with query strings, a public ingestion endpoint with rate limit and payload limit, and telemetry failures
that never affect the host page.
