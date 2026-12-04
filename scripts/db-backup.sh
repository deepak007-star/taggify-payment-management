#!/usr/bin/env bash
# Dumps the Postgres database from the Docker container into backups/taggify_<timestamp>.dump
# (custom format, compressed). Run from the repository root: pnpm db:backup
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p backups
STAMP=$(date +%Y%m%d_%H%M%S)
OUT="backups/taggify_${STAMP}.dump"
docker exec taggify-postgres pg_dump -U taggify -d taggify -Fc > "$OUT"
echo "Backup written to $OUT ($(du -h "$OUT" | cut -f1))"
