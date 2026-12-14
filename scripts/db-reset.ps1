# Deletes the local database server's data and builds it again from the platform-db checkout.
Set-Location (Split-Path -Parent $PSScriptRoot)
if (-not (Select-String -Path .env -Pattern '^COMPOSE_FILE=.*compose\.local\.yaml' -Quiet)) { Write-Host 'Not a developer machine: nothing changed.'; exit 1 }
Write-Host 'This DELETES every database in the local Postgres (platform, platform_e2e, any other).'
if ((Read-Host 'Type yes to continue') -cne 'yes') { Write-Host 'Nothing changed.'; exit 1 }
# Keycloak and OpenFGA keep their databases here too: stop everything, so they migrate again afterwards
docker compose --profile '*' down
docker volume rm platform-db_postgres_data
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
docker compose up -d
Write-Host 'If you use identity or storage, run scripts/up-local.sh now.'
exit $LASTEXITCODE
