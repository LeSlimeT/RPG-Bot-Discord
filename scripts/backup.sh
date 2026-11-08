#!/usr/bin/env bash
# Dumps the SYSTEM database to backups/system-<date>.sql.gz and keeps the 14 most recent dumps.
# Usage: DATABASE_URL=... ./scripts/backup.sh   (or run it from the project folder with a .env file)
set -euo pipefail
cd "$(dirname "$0")/.."
[ -f .env ] && set -a && . ./.env && set +a
: "${DATABASE_URL:?DATABASE_URL is not set}"
mkdir -p backups
url="${DATABASE_URL%%\?*}" # pg_dump rejects Prisma's ?schema=public suffix
out="backups/system-$(date -u +%Y%m%dT%H%M%SZ).sql.gz"
pg_dump --no-owner --no-privileges "$url" | gzip > "$out"
[ -s "$out" ] || { echo "backup is empty" >&2; rm -f "$out"; exit 1; }
ls -1t backups/system-*.sql.gz | tail -n +15 | xargs -r rm --
echo "Backup written: $out"
