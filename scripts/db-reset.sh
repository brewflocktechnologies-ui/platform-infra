#!/usr/bin/env bash
# Deletes the local database server's data and builds it again from the platform-db checkout.
set -euo pipefail
cd "$(dirname "$0")/.."
echo 'This DELETES every database in the local Postgres (mydb, platform_e2e, any other).'
read -r -p 'Type yes to continue: ' answer || answer=''
[ "$answer" = "yes" ] || { echo 'Nothing changed.'; exit 1; }
docker compose rm -sf postgres db-migrate db-roles
docker volume rm platform-db_postgres_data
docker compose up -d
