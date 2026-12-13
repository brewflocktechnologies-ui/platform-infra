#!/usr/bin/env bash
# Applies pending migrations from the platform-db checkout, then the grants. Run after editing a migration.
set -euo pipefail
cd "$(dirname "$0")/.."
docker compose run --rm db-migrate
# Always together: a new table is invisible to the application until the grants run again
docker compose run --rm --no-deps db-roles
