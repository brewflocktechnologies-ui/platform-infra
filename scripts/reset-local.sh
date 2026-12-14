#!/usr/bin/env bash
# DELETES the local platform's data: database, messages, cache and stored files. Monitoring and SonarQube
# data are kept. Asks first.
#   scripts/reset-local.sh
source "$(dirname "$0")/lib.sh"

case "$(val COMPOSE_FILE)" in
    *compose.local.yaml*) ;;
    *) echo "This is not a developer machine (COMPOSE_FILE has no compose.local.yaml). Nothing deleted." >&2; exit 1 ;;
esac

volumes="platform-db_postgres_data platform-local_nats_data platform-local_valkey_data platform-local_seaweedfs_data"
echo "This deletes: $volumes"
read -r -p 'Type "delete local data" to continue: ' answer
[ "$answer" = "delete local data" ] || { echo "Nothing deleted."; exit 1; }

docker compose --profile "*" down
for volume in $volumes; do
    docker volume inspect "$volume" >/dev/null 2>&1 && docker volume rm "$volume"
done
echo "Deleted. scripts/up-local.sh creates an empty platform."
