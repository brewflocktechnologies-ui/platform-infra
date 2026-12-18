#!/usr/bin/env bash
# Logical backup of every platform database on a single-host (VPS) stack. Run from cron as the deploy user:
#   15 2 * * *  cd /opt/platform-infra && BACKUP_DIR=/var/backups/platform scripts/backup-postgres.sh
# Dumps platform, keycloak and unleash (custom format, compressed), keeps BACKUP_KEEP_DAYS days (default 14).
# Copy BACKUP_DIR off the server too (object storage or another host): a backup on the same disk is not a backup.
# Restore: docker compose exec -T postgres pg_restore -U postgres -d <db> --clean --if-exists < file.dump
set -euo pipefail
cd "$(dirname "$0")/.."
BACKUP_DIR="${BACKUP_DIR:-/var/backups/platform}"
KEEP_DAYS="${BACKUP_KEEP_DAYS:-14}"
stamp="$(date -u +%Y%m%dT%H%M%SZ)"
umask 077
mkdir -p "$BACKUP_DIR"
for db in platform keycloak unleash; do
  # A database that does not exist (profile not enabled) is skipped
  docker compose exec -T postgres psql -U postgres -tAc "SELECT 1 FROM pg_database WHERE datname='$db'" | grep -q 1 || continue
  out="$BACKUP_DIR/$db-$stamp.dump"
  docker compose exec -T postgres pg_dump -U postgres -Fc "$db" > "$out.part"
  mv "$out.part" "$out"
  echo "backup $out ($(du -h "$out" | cut -f1))"
done
find "$BACKUP_DIR" -name '*.dump' -mtime "+$KEEP_DAYS" -delete
