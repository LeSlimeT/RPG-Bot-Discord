# Deployment

## First install on a server
1. Install Node.js 20+, PostgreSQL 14+ and `postgresql-client` (for the backups).
2. Copy the project, then `cp .env.example .env` and fill `DISCORD_TOKEN`, `DISCORD_CLIENT_ID`, `DISCORD_GUILD_ID`, `DATABASE_URL`; set `NODE_ENV=production`.
3. `npm install` (commit the generated `package-lock.json`; later installs use `npm ci`).
4. `npm run db:deploy` (applies the migrations in `prisma/migrations`, never `db:migrate` in production) and `npx prisma generate`.
5. `npm run commands:deploy`, then `npm start`.

## Every update
`git pull` or extract the new version, `npm ci`, `npm run db:deploy`, `npx prisma generate`, `npm run commands:deploy` (only when a changelog entry mentions commands), restart the bot. Read the CHANGELOG entry first: it says whether a migration is required.

## Keeping it running (systemd)
```
[Unit]
Description=SYSTEM Discord bot
After=network.target postgresql.service

[Service]
WorkingDirectory=/opt/system
ExecStart=/usr/bin/node src/index.js
Restart=always
RestartSec=5
User=system

[Install]
WantedBy=multi-user.target
```
The bot shuts down cleanly on SIGTERM and logs every uncaught error as JSON; `Restart=always` brings it back after a crash. In-memory state (group lobbies, trade offers, duel challenges) is lost on restart; fights, runs and all player data live in PostgreSQL.

## Backups
`./scripts/backup.sh` writes `backups/system-<UTC date>.sql.gz` and keeps the 14 latest. Schedule it daily, e.g. `0 4 * * * cd /opt/system && ./scripts/backup.sh`, and copy the folder off the machine. To restore: stop the bot, `./scripts/restore.sh backups/<file>` (destructive, asks for confirmation), start the bot. Test a restore on a spare database before you need it.

## Limits to know
- Anti-spam: 10 interactions per user per 10 seconds (in memory, per process).
- Conflicting simultaneous database transactions are retried up to 3 times.
- One bot process only: the limiter and in-memory offers are not shared between processes.
