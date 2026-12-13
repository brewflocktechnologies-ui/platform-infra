# platform-infra

One instance of everything the platform needs: Postgres, the Traefik gateway, NATS, Centrifugo and, on a developer's machine, SonarQube and Microcks. A service repository never starts its own copy. The plan and the decisions behind it are in [PROPOSAL.md](PROPOSAL.md).

## Start on a new machine

Needs Git, Docker, and access to the platform's GitHub repositories.

```powershell
git clone <this repository> INFRA\platform-infra
cd INFRA\platform-infra
.\scripts\bootstrap.ps1 -WithCore
docker compose up -d
```

On macOS or Linux use `bash scripts/bootstrap.sh --with-core`, and `bash scripts/...` for the others.

`bootstrap` clones `platform-db` (and, if asked, `platform-core`) into the platform layout, creates `.env` with generated secrets and, for `platform-core`, a matching `.env`. Running it again changes nothing you have set.

```
<platform folder>/
  INFRA/platform-infra
  DB/platform-db          migrations and roles are read from here
  BE/platform-core
```

## Everyday commands

| Command | What |
|---|---|
| `docker compose up -d` | Database (migrated), gateway, messaging, realtime |
| `docker compose --profile tools up -d` | Also SonarQube and Microcks (about 4 GB together) |
| `docker compose ps` | Wait for "healthy" |
| `docker compose --profile tools down` | Stop; data stays in the volumes |
| `.\scripts\db-migrate.ps1` | Apply a migration you just wrote, then the grants |
| `.\scripts\db-reset.ps1` | Start from an empty database; asks first |

Every `up` runs two one-off containers: `db-migrate` (pending migrations) and `db-roles` (platform-db's `roles.sql`, which sets the role passwords to the ones in `.env`). Running platform-db's Gradle tasks by hand also works, but skips the grants.

Rebuild after the migrator's Java code changes: `docker compose build db-migrate`. Never add `-v` to `down`: it deletes all data.

## Addresses

| Address | What |
|---|---|
| http://api.platform.localhost | platform-core API |
| ws://api.platform.localhost/connection/websocket | Centrifugo (realtime) |
| http://traefik.platform.localhost | Gateway dashboard |
| 127.0.0.1:5432 | Postgres, database `mydb`, superuser `postgres` |
| 127.0.0.1:4222, 127.0.0.1:8000 | NATS; Centrifugo server API |
| http://localhost:9001, http://localhost:8585 | SonarQube; Microcks (`--profile tools`) |

`*.localhost` resolves to 127.0.0.1 in browsers and in curl. A tool that does not resolve it can call `http://127.0.0.1` with the header `Host: api.platform.localhost`.

## Files

| File | What |
|---|---|
| `compose.yaml` | The stack, the same in every environment; publishes no port |
| `compose.local.yaml` | Loopback ports, host-run routes, migrations from the checkout |
| `compose.tools.yaml` | SonarQube and Microcks |
| `env/local.env.example` | Becomes `.env`, which also selects the compose files |
| `traefik/routes/` | One route per service running on the developer's machine |

## Adding a service

**Runs in a container.** In the service's compose file, join the external network and add labels:

```yaml
services:
  app:
    networks: [platform-local]
    labels:
      - traefik.enable=true
      - traefik.http.routers.<name>.rule=Host(`<name>.platform.localhost`)
      - traefik.http.routers.<name>.entrypoints=web
      - traefik.http.services.<name>.loadbalancer.server.port=<container port>
networks:
  platform-local:
    external: true
```

**Runs on the host** (IDE, `mvn spring-boot:run`, `npm run dev`). Add `traefik/routes/<service>.yml`, pointing at `http://host.docker.internal:<port>`; Traefik picks it up without a restart. See [platform-core.yml](traefik/routes/platform-core.yml). The port must equal the one in that service's `.env`.

A database for tests is another database in the same Postgres (`platform_e2e`), not another container.

## Not here yet

Service images (developers build or run services from source until CI publishes them), a server overlay, TLS and backups. See the phases in [PROPOSAL.md](PROPOSAL.md).
