#!/bin/sh
# Production start: prepare the database, register the slash commands, run the bot (and the web site).
set -e
if [ -d prisma/migrations ]; then npx prisma migrate deploy; else npx prisma db push --skip-generate; fi
node src/deploy-commands.js
exec node src/index.js
