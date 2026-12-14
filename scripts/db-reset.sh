#!/usr/bin/env bash
# Deletes the local database server's data and builds it again from the platform-db checkout.
set -euo pipefail
cd "$(dirname "$0")/.."
grep -q '^COMPOSE_FILE=.*compose\.local\.yaml' .env || { echo "Not a developer machine: nothing changed." >&2; exit 1; }
echo 'This DELETES every database in the local Postgres (platform, platform_e2e, any other).'
read -r -p 'Type yes to continue: ' answer || answer=''
[ "$answer" = "yes" ] || { echo 'Nothing changed.'; exit 1; }
# Keycloak and OpenFGA keep their databases here too: stop everything, so they migrate again afterwards
docker compose --profile "*" down
docker volume rm platform-db_postgres_data
docker compose up -d
echo "If you use identity or storage, run scripts/up-local.sh now."
