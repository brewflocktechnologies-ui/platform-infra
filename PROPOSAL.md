# platform-infra: one setup for laptop, VPS and later cloud

Status: proposal, nothing built yet. Researched 2026-12-13.

## Agreed (2026-12-13)

- **Developers run images only.** No source code or Java is needed to start the platform.
- **Postgres is defined by the platform stack**, not by `platform-db`. Its `compose.yaml` is removed (done; the server is in `LOCAL/platform-local` until phase 1 moves it here).
- **A `platform-db` developer works seamlessly with the local profile:** `bootstrap` finds the checkout and switches it on; their migration files replace the ones in the image; `db-migrate` runs migrations and then grants; `db-reset` starts from an empty database and asks first.

- **Plain Docker Compose is enough.** No Kubernetes or deploy tool for now.
- **The chat widget follows the usual embedded-widget design** (see "Chat widget").

Still open: VPN for an internal test server before customers, and a Java image before a native one.

## Recommendation

`platform-infra` holds **one Docker Compose definition** of the platform. Each environment adds a small overlay and its own `.env`. Services ship as **container images** built once by their own repository and promoted unchanged from developer to VPS to cloud. It replaces `LOCAL/platform-local`.

Use plain Compose on the VPS, deployed by a CI job over SSH. Revisit Kubernetes only when one server is not enough.

## Where we are today

| Item | State |
|---|---|
| Local stack | Works from `LOCAL/platform-local`; `LOCAL` has no remote, so no other developer can get it |
| `platform-infra` | Empty folder, not yet a git repository |
| `platform-agentweb`, `platform-widget` | Do not exist yet (`FE/*` folders are empty) |
| Images | None published; `platform-core` has no CI |
| Server | Nothing has run on one. `platform-db/deploy/` has an untested VPS draft |

## Who owns what

| Repository | Owns | Publishes |
|---|---|---|
| `platform-infra` | Compose files, gateway, routes, NATS, Centrifugo, Postgres server, env templates, scripts, deploy and backup | nothing (it consumes images) |
| `platform-db` | Schema, migrations, `roles.sql` | `platform-db-migrator` image, with migrations **and** `roles.sql` inside |
| `platform-core` | API code and Dockerfile | `platform-core` image |
| `platform-agentweb` | Agent web code and Dockerfile | `platform-agentweb` image |
| `platform-widget` | Widget code and Dockerfile | `platform-widget` image |

## Layout

```
platform-infra/
  compose.yaml            every service, by image: postgres, db-migrate, db-roles,
                          nats, centrifugo, traefik, core, agentweb, widget
  compose.local.yaml      loopback ports, build from sibling source, host-run routes
  compose.tools.yaml      SonarQube, Microcks (laptop and CI only, never a server)
  compose.vps.yaml        TLS, restart policy, memory limits, backups, socket proxy
  env/local.env.example   copied to .env on a laptop
  env/vps.env.example     copied to .env on a server
  versions.env            which image tag of each service is released
  traefik/  centrifugo/
  scripts/                bootstrap, up, deploy, backup, restore
```

`.env` picks the environment with `COMPOSE_FILE`, so the command is `docker compose up -d` everywhere.

## Developer experience

```
git clone <platform-infra>
./scripts/bootstrap      # clones the other four repos, creates .env, generates secrets
docker compose up -d     # whole platform
```

Three ways to work, all from the same files:

| Mode | For | How |
|---|---|---|
| Run everything from images | QA, demos, someone new | `up -d`; needs Docker only, no Java or Node |
| Work on one service from source on the host | Daily development | Leave that service out with a profile; Traefik sends its route to `host.docker.internal:<port>` |
| Build one service into its container | Checking before a release | `up -d --build <service>` |

Scripts exist in PowerShell and bash, since developers may be on Windows, macOS or Linux.

Folder layout stays as it is now (`BE/`, `DB/`, `FE/`, `INFRA/`). Paths are variables, so another layout works too.

## Build, release, run

1. **Build:** on merge, each repository's CI builds its image and pushes it to GitHub Container Registry, tagged with the commit SHA.
2. **Release:** a pull request in `platform-infra` changes `versions.env`. That file plus the server's `.env` is the release.
3. **Run:** a CI job (manual approval for production) connects by SSH, pulls, runs `db-migrate` and `db-roles`, then `docker compose up -d`.

Rollback is reverting `versions.env`. Migrations are forward-only, so each must work with the previous application version. Plain Compose has a few seconds of downtime per deploy.

## VPS

- **Size (estimate):** 4 vCPU, 8 GB to start. Measure before buying bigger.
- **TLS:** Traefik with Let's Encrypt. Test against the staging endpoint first, because of rate limits.
- **Exposure:** only ports 80 and 443. Postgres, NATS, the Centrifugo API and the Traefik dashboard are not published.
- **Docker socket:** give Traefik a filtering socket proxy, or use route files only. Never the raw socket on a public server.
- **Secrets:** start with a `.env` readable only by the deploy user. Move to SOPS with age keys (encrypted files in git) when a second person or server needs them.
- **Backups:** nightly `pg_dump` copied off the server, and a restore actually tested. Add continuous WAL archiving before real customer data.
- **Logs and health:** containers log to stdout; rotate with Docker's log options. Add an uptime check and disk alerts.

## Cloud, later

The images and environment variables carry over unchanged.

| Piece | Laptop and VPS | Cloud |
|---|---|---|
| Postgres 18 | container | Managed (Amazon RDS and Azure offer 18) |
| Traefik | container | Keep, or the provider's load balancer |
| NATS, Centrifugo | containers | Same containers, or hosted NATS |
| Services | Compose | Container service or Kubernetes |

To check before choosing a provider: that `roles.sql` and forced row-level security work with a managed admin user, which is not a full superuser.

## 15-factor check

| Factor | Plan | Gap today |
|---|---|---|
| 1 Codebase | One repo per deployable | `LOCAL` has no remote |
| 2 API first | OpenAPI in each service | Chat operations have no examples |
| 3 Dependencies | Declared, images pinned | `sonarqube`, `microcks`, `nats:2`, `centrifugo:v6` float |
| 4 Config | Environment only | `application.properties` defaults the profile to `local` |
| 5 Backing services | Attached by URL | none |
| 6 Build, release, run | SHA images, `versions.env` | No CI images |
| 7 Processes | Stateless | none known |
| 8 Port binding | Each service serves its port | none |
| 9 Concurrency | `--scale`; outbox and router allow several instances | Untested with two |
| 10 Disposability | Health checks, graceful shutdown | Shutdown not configured or tested |
| 11 Parity | Same images everywhere | Laptop runs JVM, container is native and untested |
| 12 Logs | stdout | none |
| 13 Admin processes | `db-migrate`, `db-roles` as one-off containers | none |
| 14 Telemetry | OpenTelemetry later | No metrics or tracing |
| 15 Authentication | Token-based | None: headers are trusted |

## Must be fixed before any public server

These are application problems. Infrastructure cannot solve them.

1. **No authentication.** `/allocation/**` is open and the tenant header is trusted.
2. **No rate limit** on starting a conversation.
3. **The widget cannot work as things stand**: see "Chat widget".
4. **The agent web must share the API's origin** (route `/chat`, `/allocation`, `/connection` on its host), or CORS and the CSRF cookie break there too.
5. **The native image and container have never been run.**

## Chat widget

The design used by hosted chat products: a small script on the customer's site that opens an iframe served by us.

| Part | Design |
|---|---|
| Embed | A few lines on the customer's site load `loader.js` (async), which adds a sandboxed iframe from `widget.<domain>`. The host page cannot read the chat |
| Loader to iframe | `postMessage`, checking the origin on both sides |
| API calls | The iframe's host also routes `/chat/visitor` and `/connection` to `platform-core`, so calls are same-origin and need no CORS |
| Which workspace | A public widget key in the snippet, in place of a tenant key and inbox id |
| Visitor identity | The visitor token in the `X-Visitor-Token` header, kept in the iframe's storage. **No cookies**, which browsers restrict inside third-party iframes |
| Allowed sites | Each workspace lists its domains; the iframe page is sent with `Content-Security-Policy: frame-ancestors <those domains>` |
| Logged-in customers (later) | The customer's server signs a short-lived JWT; we verify it, so a visitor cannot claim to be someone else |
| Abuse | Rate limit on starting a conversation and on sending |

**CSRF changes for the visitor API only.** CSRF abuses credentials the browser attaches by itself, such as cookies. The visitor API uses none, and a header token cannot be attached by another site. So `/chat/visitor/**` is exempted; every other write keeps the token. SonarQube will flag the exemption again, and it should be reviewed and recorded as safe with this reason.

| Repository | Work |
|---|---|
| `platform-db` | Widget table: public key, inbox, allowed domains, signing secret |
| `platform-core` | Start by widget key, domain list endpoint, CSRF rule for `/chat/visitor/**` |
| `platform-widget` | Loader script and iframe app |
| `platform-infra` | Widget host routes and rate limits |

## Phases

| Phase | Result | Done when |
|---|---|---|
| 1 | `platform-infra` repo with today's stack, `bootstrap`, both script sets | A second machine gets a running platform from a clone |
| 2 | Images from `platform-db` and `platform-core` CI | The stack starts with no source checked out |
| 3 | VPS overlay, deploy job, backups | A test server deploys and a backup restores |
| 4 | Authentication, widget work above, rate limits | Security review passes; only then go public |
| 5 | Front ends join as their repos appear | They run in all three developer modes |

## Alternatives considered

| Option | Why not now |
|---|---|
| Kamal 2 | No web UI and small footprint, but it does not use Compose files and brings its own proxy, so laptop and server would differ |
| Coolify, Dokploy | Friendly UI, but configuration lives partly in the tool, and they use server memory |
| Kubernetes (k3s) | Too much to operate for one server and a small team |

## Decisions needed

1. ~~Postgres server definition~~ agreed, see above.
2. **Registry:** GitHub Container Registry. Recommended, since the repositories are on GitHub.
3. ~~Widget security model~~ agreed, see "Chat widget".
4. **VPS provider and domain name.**

## Sources

- [OWASP CSRF prevention cheat sheet](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html)
- [Intercom: content security policy for the Messenger](https://www.intercom.com/help/en/articles/3894-using-intercom-with-content-security-policy)
- [Atlassian: widget security policy](https://support.atlassian.com/customer-service-management/docs/about-the-widget-security-policy/)
- [Docker: use multiple Compose files](https://docs.docker.com/compose/how-tos/multiple-compose-files/)
- [Traefik: Docker setup](https://doc.traefik.io/traefik/setup/docker/)
- [Coolify's comparison of self-hosted deploy tools](https://coolify.io/compare/coolify-vs-dokploy-vs-caprover-vs-dokku-vs-kamal) (vendor page)
- [GitGuardian: guide to SOPS](https://blog.gitguardian.com/a-comprehensive-guide-to-sops/)
- [Amazon RDS supports PostgreSQL 18](https://aws.amazon.com/about-aws/whats-new/2025/11/amazon-rds-postgresql-major-version-18)
- [Azure flexible server supports PostgreSQL 18](https://techcommunity.microsoft.com/blog/adforpostgresql/-/4469802)
