# Security review (phase 12)

Reviewed by reading the code paths below; no external penetration test was run.

| Area | Finding | Status |
|---|---|---|
| Client-supplied ids (autocomplete values, select values, button ids) | Every id is re-validated server side: pieces must belong to the player, items and gear are checked against the catalogues, button ids are parsed with strict regexes (`combat:`, `lobby:`, `trade:`, `duel:`). | OK |
| Money and items | All spending, selling, trading, upgrades and rewards use serializable transactions with conditional updates (`gold gte`, `quantity gte`, `slot null`, unique indexes), so no duplication or negative balance. Serialization conflicts are retried up to 3 times. | OK |
| Authorization | `/admin` checks the admin level per subcommand and writes an audit log. Trade offers can only be answered by the buyer, duels by the target, guild moderation by the leader. Registration is required for every command except `/register` and `/admin`. | OK |
| Mentions / injection | Character and guild names exclude `@`, `<`, `>` and markdown links; the client sends no mention by default (`allowedMentions.parse = []`); only trade and duel opt in for the targeted player. No raw SQL besides a health check, no `eval`, no shell calls. | OK |
| Secrets | The token is only read from `.env` (git-ignored) and is never logged. | OK |
| Abuse | Per-user rate limit on every interaction. Fights are bounded by an inactivity expiry. | OK |
| Crash handling | Uncaught exceptions stop the process (restart with systemd); stray promise rejections are logged and no longer kill the bot. | Changed in 0.20.0 |

## Known risks left
- No `package-lock.json` yet (needs `npm install` with network access): dependency versions float inside their `^` ranges until it is committed.
- Rate limiting and offers are per process; a second bot instance would not share them.
- Game balance was checked by simulation only (see CHANGELOG 0.20.0), never with real players.
- Admin audit log covers `/admin` actions only.
