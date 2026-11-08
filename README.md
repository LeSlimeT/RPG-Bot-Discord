# SYSTEM — Discord RPG

**Version:** 0.3.0  
**Stack:** Node.js 20+, discord.js v14, PostgreSQL, Prisma, Zod  
**Language:** French in Discord; English for internal code and technical documentation.

SYSTEM is an original persistent Discord RPG drawing broad inspiration from *Solo Leveling* and *Second Life Ranker*. It will combine hunter progression, awakening, classes, turn-based combat, dungeons, a Tower, artifacts, guilds and monarch powers. No copyrighted dialogue, artwork or passages are copied.

## Scope decision

The first playable product is **Discord-only**. No web dashboard is being built now. Administrative content tools will first live inside Discord; a web interface can be considered after the game loop is stable.

## Current release: 0.3.0 — Phase 2 player registration

Included:
- Discord bot bootstrap and automatic slash-command/event loading.
- `/system` status command and `/admin status`.
- PostgreSQL + Prisma connection and guild registration.
- Initial admin hierarchy: Moderator, RPG Admin, Principal Admin.
- Server owner and Discord Administrator permission are treated as Principal Admin.
- Configurable Discord role assignments stored in the database (management commands will be added in the admin tooling phase).
- Persistent admin audit-log model and audit service.
- Structured logs, graceful shutdown and smoke tests.
- Player registration: one character per member per server.
- Player profile lookup for self and other members.
- Persistent starting attributes, E rank, level 1, XP 0, HP and MP.

Not yet implemented: XP earning and level progression, stat allocation, classes, combat, monsters, items, quests, dungeons, Tower, economy or content CRUD. These are later phases, not fake placeholders.

## Requirements

- Node.js 20 or newer
- PostgreSQL 14 or newer
- A Discord application and bot token
- A test Discord server where you can install the bot

## Installation

1. Copy `.env.example` to `.env`.
2. Fill in `DISCORD_TOKEN`, `DISCORD_CLIENT_ID`, `DISCORD_GUILD_ID` and `DATABASE_URL`.
3. Create an empty PostgreSQL database named `system_rpg` (or update the URL).
4. Install packages and prepare the database:

```bash
npm install
npm run db:generate
npm run db:migrate
```

5. Invite the bot with the `bot` and `applications.commands` scopes. It needs permission to view channels and send messages; slash-command responses are interaction-based.
6. Register development slash commands:

```bash
npm run commands:deploy
```

7. Start the bot:

```bash
npm run dev
```

Use `/system`, `/admin status`, `/register nom:TonNom` and `/profile` in the test server.

## Admin model

| Level | Intended responsibility |
|---|---|
| Principal Admin | Full control of SYSTEM configuration and all game content |
| RPG Admin | Manage game content: monsters, items, quests, dungeons, events |
| Moderator | Player support, reports and moderation tools |

At this stage, the permission service and database model are in place. Role assignment management commands and content-management commands will be implemented when their corresponding systems are introduced. Sensitive actions must be confirmed and logged. Referenced game content should be disabled/archived rather than hard-deleted.

## Development roadmap

1. **Phase 1 — Foundation:** bot, database, loaders, logs, permissions, audit foundation. *(completed in 0.2.0)*
2. **Phase 2 — Players:** registration, profile, one character per member per server. *(implemented in 0.3.0)*
3. **Phase 3 — Progression:** XP, levels, stats, ranks and exams.
4. **Phase 4 — Awakening:** classes, skills and skill progression.
5. **Phase 5 — Combat:** secure turn-based battle engine and Discord interactions.
6. **Phase 6 — Quests:** daily, main, side and hidden quests.
7. **Phase 7 — Dungeons:** rooms, monsters, bosses, loot and groups.
8. **Phase 8 — Tower:** floors, trials, guardians and rankings.
9. **Phase 9 — Inventory & economy:** equipment, artifacts, upgrades, shops and trading.
10. **Phase 10 — Guilds & community:** guild missions, events and PvP foundations.
11. **Phase 11 — Monarchs & endgame:** special powers, evolution and world events.
12. **Phase 12 — Hardening:** balancing, security review, load tests, backups and deployment.

Admin/content tools are built alongside the feature they manage, not postponed until the very end. The Discord admin foundation starts in Phase 1; monster tools arrive with the monster/dungeon data model, item tools with inventory, and so on.

## Engineering rules

- Complete and validate one phase before moving to the next.
- Never overwrite working functionality without a reason.
- Use Prisma migrations; never silently reset or drop production data.
- Use transactions for operations that change multiple related records.
- Validate all user input; enforce ownership and server boundaries.
- Prevent duplicate combat actions, reward claims and economy transactions.
- Log sensitive admin actions and require confirmation for destructive operations.
- Keep game rules in services, not inside Discord command handlers.
- Every phase must include tests, documentation, changed-file summary and known limitations.

## Validation status

The repository includes smoke tests and Phase 2 player-domain tests and JavaScript syntax checks can be run locally. A live Discord login and PostgreSQL migration have **not** been performed from this package; those require your own credentials and database.
