# Applies pending migrations from the platform-db checkout, then the grants. Run after editing a migration.
Set-Location (Split-Path -Parent $PSScriptRoot)
docker compose run --rm db-migrate
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
# Always together: a new table is invisible to the application until the grants run again
docker compose run --rm --no-deps db-roles
exit $LASTEXITCODE
