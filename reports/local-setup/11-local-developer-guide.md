# Local developer guide (Windows, Rancher Desktop)

Before you start: Rancher Desktop running with Moby and **Kubernetes off** (it takes port 80).

## Start

```powershell
cd E:\AGENTICAI-SUPPORT-PLATFORM\INFRA\platform-infra
docker compose up -d
```

```powershell
cd E:\AGENTICAI-SUPPORT-PLATFORM\BE\platform-core
mvn spring-boot:run -Plocal
```

API: http://api.platform.localhost/swagger-ui/index.html. Gateway: http://traefik.platform.localhost.

## Everyday commands (in `platform-infra`)

| Task | Command | Safety |
|---|---|---|
| Status | `docker compose ps` | safe |
| Logs | `docker compose logs --tail=100` | safe |
| Restart | `docker compose restart` | safe |
| Migrate | `.\scripts\db-migrate.ps1` | applies forward-only migrations |
| Stop | Ctrl+C the API, then `docker compose --profile tools down` | safe, data kept |
| Reset database | `.\scripts\db-reset.ps1` | **destroys every database**; asks first |
| `down -v`, `docker volume rm` | | **destroys data** |

## Backup

Keep dump files outside the repositories.

```powershell
docker exec platform-db-local pg_dump -U postgres -Fc -f /tmp/mydb.dump mydb
```

```powershell
docker cp platform-db-local:/tmp/mydb.dump $HOME\mydb.dump
```

## Restore

Restores into a new database, leaving `mydb` untouched. Tested with `platform_e2e`. Roles belong to the server and come from `docker compose up`, not from the dump.

```powershell
docker cp $HOME\mydb.dump platform-db-local:/tmp/mydb.dump
```

```powershell
docker exec platform-db-local createdb -U postgres mydb_restored
```

```powershell
docker exec platform-db-local pg_restore -U postgres -d mydb_restored --exit-on-error /tmp/mydb.dump
```

## Try chat

In Git Bash from `platform-core` (drops and recreates `platform_e2e` only):

```bash
bash dev-tools/e2e/setup-db.sh
```

Then start the API with `DB_URL` pointing at `platform_e2e`; see `platform-core\docs\chat\README.md`.
