# Deletes the local database server's data and builds it again from the platform-db checkout.
Set-Location (Split-Path -Parent $PSScriptRoot)
Write-Host 'This DELETES every database in the local Postgres (mydb, platform_e2e, any other).'
if ((Read-Host 'Type yes to continue') -cne 'yes') { Write-Host 'Nothing changed.'; exit 1 }
docker compose rm -sf postgres db-migrate db-roles
docker volume rm platform-db_postgres_data
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
docker compose up -d
exit $LASTEXITCODE
