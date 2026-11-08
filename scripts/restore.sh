#!/usr/bin/env bash
# Restores a dump into the database of DATABASE_URL. DESTRUCTIVE: it replaces the current data.
# Usage: ./scripts/restore.sh backups/system-XXXX.sql.gz   (stop the bot first)
set -euo pipefail
cd "$(dirname "$0")/.."
[ -f .env ] && set -a && . ./.env && set +a
: "${DATABASE_URL:?DATABASE_URL is not set}"
file="${1:?give the dump file}"
read -r -p "This replaces ALL data in the target database. Type YES to continue: " answer
[ "$answer" = "YES" ] || exit 1
url="${DATABASE_URL%%\?*}"
psql "$url" -v ON_ERROR_STOP=1 -c 'DROP SCHEMA public CASCADE; CREATE SCHEMA public;'
gunzip -c "$file" | psql "$url" -v ON_ERROR_STOP=1
echo "Restore done. Start the bot again."
