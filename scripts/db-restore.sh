#!/usr/bin/env bash
# Restores a dump made by db-backup.sh into the Docker database, replacing its contents.
# Usage: pnpm db:restore backups/taggify_20261204_120000.dump
set -euo pipefail
cd "$(dirname "$0")/.."
FILE="${1:-}"
if [ -z "$FILE" ] || [ ! -f "$FILE" ]; then
  echo "Usage: pnpm db:restore <path-to-dump>"; exit 1
fi
echo "This replaces everything in the taggify database with $FILE."
read -r -p "Type RESTORE to continue: " CONFIRM
[ "$CONFIRM" = "RESTORE" ] || { echo "Cancelled."; exit 1; }
docker exec -i taggify-postgres pg_restore -U taggify -d taggify --clean --if-exists --no-owner < "$FILE"
echo "Restore complete."
