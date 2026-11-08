# Changelog

## [0.30.2] — Default start does the full startup
- `npm start` now runs `scripts/start.sh` (migrations, slash commands, bot) because panel hosts run `npm run start` by default; the plain `node src/index.js` is `npm run start:bare`. `start:prod` removed.

## [0.30.1] — Hosting panels (GitHub deploys)
- The web site listens on the host's `PORT` variable when `WEB_PORT` is not set.
- `prisma` moved to the dependencies and `npm install` now runs `prisma generate`, so a deploy that installs only production packages still works. New `npm run start:prod` (migrations, slash commands, bot), also used by the Docker image.
- `HOSTING.md`: section for panel hosts that give a domain (Altare and similar).

## [0.30.0] — Easy hosting
- **Docker hosting**: `docker-compose.yml`, `Dockerfile` and `Caddyfile` run the bot, its PostgreSQL database and an HTTPS reverse proxy (automatic certificate) with `docker compose up -d --build`. On start the bot applies the migrations (or creates the tables when the project has no `prisma/migrations` folder), registers the slash commands and starts the web site. Step-by-step guide in French: `HOSTING.md` (domain, redirect, backups, updates, no-domain and local test modes).
- **Simpler web configuration**: `DISCORD_CLIENT_SECRET` alone now enables the dashboard on `http://localhost:3000`. `WEB_BASE_URL` (public address when hosted) and `WEB_SESSION_SECRET` are optional; without the latter the session key is derived from the bot token.
- No schema change, no migration, no command to redeploy.

## [0.29.0] — Awakening dice and talents, profile in /menu, dungeon channels
- **Awakening with dice**: `/awaken` rolls a **class die (1-6)**, the higher the better (1 Invocateur, 2 Guerrier, 3 Archer, 4 Assassin, 5 Mage, 6 Nécromancien), then **two talent dice** (total 2-12) that draw a **talent**: every one changes attributes by a percentage, with bonuses and maluses explained in plain words (2 = Malédiction du Néant, the rarest curse; 7 = Équilibré, the most common; 12 = Élu du SYSTEM, +10 % everywhere). The result is shown after a short dice animation with both tables. A talent is permanent and applies to attributes (equipment included) in combat. Players who awakened before have no talent.
- **`/menu` → 👤 Profil** shows the full sheet (talent included) and lets players **spend their free attribute points**: pick an attribute, then +1, +5 or all. Skills are one click away.
- **Dungeon channels**: launching a dungeon (solo or group, from `/dungeon` or `/menu`) creates a **private text channel** named after the dungeon (`donjon-<name>`), visible only to the participants; the fight happens there. It is deleted one minute after the run ends. If the bot lacks the *Manage Channels* permission, the fight stays in the message as before. Optional `DUNGEON_CATEGORY_ID` puts the channels in a category. A sweep at startup and every 10 minutes deletes channels of finished runs, even after a restart.
- **Web**: the player profile shows the talent and attributes with the talent bonus; the admin section is only visible to admins.
- Needs the `Player.talentId` and `mpAt` columns: `npx prisma migrate dev --name awakening_talents`, `npx prisma generate`. No command to redeploy.

## [0.28.0] — More skill points, fleeing, menu shortcut
- **Skill points: 5 every 2 levels** (was 1): 250 at level 100, so a player can max nearly every skill (289 points to max all six). Existing players get the difference automatically (free points are computed from the level).
- **Flee**: hunts and rank exams now have a **🏃 Fuir** button (dungeons and the Tower keep **🚪 Quitter**). Damage already taken stays, no reward is given, and an abandoned rank exam is simply not passed.
- **🏠 Menu button** on every end screen (victory, defeat, left, expelled for inactivity, party fights): one click back to `/menu` instead of typing the command.
- No schema change, no migration, no command to redeploy.

## [0.27.1] — Web links in the menus
- `/menu` shows a **🌐 Espace web** button and `/panel` a **🌐 Dashboard web** button (to `/admin`) when `WEB_BASE_URL` is set. Nothing appears while the dashboard is disabled.

## [0.27.0] — Drop-down creation forms, MP regeneration, skills in /menu, fixes
- **Admin creation forms use drop-down menus** (`/panel` and the web dashboard) instead of typed numbers:
  - **Monster**: pick the level, and HP, attack, defense and XP are computed from it (same scale as the built-in monsters); attack and defense are separate fields and every number stays editable.
  - **Equipment**: menus for slot, tier (suggests level and price) and required level; then pick a statistic and type its points, one stat at a time (0 removes a bonus).
  - **Dungeon**: menus for rank, required level, rooms (1-8) and final XP; room monsters (up to 3) and the boss are picked from the list of every monster (paged by 25 in Discord).
  - Editing an item opens the same form prefilled. In `/panel` a draft lives in memory for 30 min (a restart drops it, nothing is lost).
- **World boss**: the minimum duration is now **1 minute** (it was 10, so 5 minutes answered "invalid parameter").
- **MP now behave like HP**: what a fight leaves is saved and MP come back slowly with time (setting `mp.regen_pct`, 2 %/min by default, editable in the admin settings); a dungeon rest room still refills them. Profile, menu and web show the current value. **Schema change** (`Player.mpAt`).
- **Monarch skill** is locked for the first 8 turns of every fight (solo and party), shown with its ⏳ counter.
- **Skills in `/menu`** (📖 Compétences): the full skill list and one menu to learn or upgrade a skill straight from it.
- **Restart during a dungeon or the Tower**: at startup, open fights get their idle clock restarted, so time spent offline no longer expires the run (the 5-minute limit used to eject you when the bot was down longer than that).
- Run `npx prisma migrate dev --name mp_regen`, `npx prisma generate`, then restart. No command to redeploy.

## [0.26.0] — Player web dashboard
- The web server now has a **player space** at `/` (the admin dashboard moved to `/admin`, with a link between the two for admins). Same Discord login; any member with a character can use it, no admin role needed.
- Read-only tabs: Profil (class, rank, XP, HP/MP, attributes with equipment bonus, Tower floor, duels, guild), Inventaire (gold and items), Équipement (pieces, equipped, upgrade cost and chance, sale value), Quêtes (progress and state), Classements (top 10 by level, Tower and duels, plus your own position).
- Privacy: the data is always the logged-in player's own (the id comes from the session, not the URL); other players appear only with name, level, rank, class and scores, never their Discord id.
- Same activation as the admin dashboard (`DISCORD_CLIENT_SECRET`, `WEB_SESSION_SECRET`, `WEB_BASE_URL`). No schema change, no migration, no command to redeploy.

## [0.25.0] — Admin web dashboard
- **Web dashboard** for administrators, started by the bot itself (same process, so created content is live immediately; no new dependency). Same tabs as `/panel`: Joueurs (search, level, gold, rank, class, items, gear, reset), Monstres, Équipements, Donjons (create / edit / enable / disable / delete, with every field in one form), Réglages, Boss mondial, plus a read-only Journal d'audit.
- Login with **Discord OAuth2** (`identify`): the dashboard reads your roles on the server and applies the same levels as the bot (Administrateur RPG required, reset reserved to the principal admin; levels are re-read every 30 s). Sessions are signed cookies (8 h, HttpOnly, SameSite=Lax); every change needs same-origin JSON plus a custom header (CSRF); strict CSP, all server text is inserted as text.
- Every change goes through the same services and validators as the slash commands and is written to the audit log with the suffix "(web)".
- **Off by default**: set `DISCORD_CLIENT_SECRET`, `WEB_SESSION_SECRET` (32+ chars), `WEB_BASE_URL` (and optionally `WEB_PORT`, default 3000) in `.env`, and add `<WEB_BASE_URL>/callback` as an OAuth2 redirect in the Discord developer portal. See `ADMIN_GUIDE.md`.
- Internal: the admin error messages moved to `src/systems/admin-errors.js` (shared with `/panel`).
- No schema change, no migration, no command to redeploy.

## [0.24.1] — Buy several items at once
- The shop (and `/menu` → Boutique) has a **quantity menu** (×1 to ×10): pick the quantity, then the item. The page keeps its category and quantity in its own ids (stateless).
- `/shop equipement` gets an optional `quantite`. `/shop acheter` already had it. The maximum per purchase is now **10** (was 99), for potions and gear; the check and the gold spend stay in one transaction.
- No schema change, no migration. Run `npm run commands:deploy` (`/shop equipement` has a new option).

## [0.24.0] — `/menu`: player panel
- **`/menu`** opens a private hub with buttons and menus: 🛒 Boutique (categories, one-click purchase, reuses the shop), ⚔️ Équipement (pick a piece, then equip / unequip / upgrade / upgrade with crystal / sell), 🎒 Inventaire (drink a potion), 📜 Quêtes (claim all), 🗼 Tour (progress, climb, leaderboard), 🏰 Donjons (solo or group lobby, announced publicly) and 👹 Chasse (start a hunt).
- It calls the same services as the slash commands (same rules, same anti-duplication); every id from the client is validated again. While in a run, only the Tower / dungeon resume buttons work. The shop page has a 🏠 Menu button.
- Internal: the embeds of `/gear`, `/quests`, `/tower`, `/inventory` are exported and shared with the menu (no behaviour change).
- No schema change, no migration. Run `npm run commands:deploy` (new command `/menu`).

## [0.23.0] — `/panel`: one admin panel
- **`/panel`** (Administrateur RPG) opens an ephemeral control panel with buttons, menus and forms; the six rubrics are Joueurs, Monstres, Équipements, Donjons, Réglages and Boss mondial.
  - Players: pick a member, then level, gold, rank, class, give an item (x1 or x10), give a piece (with rarity), reset (principal admin only, confirmation button, archived in the audit log).
  - Monsters / equipment / dungeons: list, create, edit (the form is prefilled with the current values), enable or disable, delete (with confirmation; refused while in use).
  - Settings: pick a setting, edit it in a form, reset it. Boss mondial: launch (form) or cancel.
- Forms hold at most 5 fields in Discord, so related numbers share one field (e.g. "50 90000" for level and HP) and dungeons take monster names instead of ids.
- Every interaction re-checks the admin level and every value is validated again by the same services as the slash commands, which stay available. Every action is audited.
- Fix: `/admin-donjon` and `/admin-reglages` no longer require the admin to have a character.
- No schema change, no migration. Run `npm run commands:deploy` (new command `/panel`).

## [0.22.0] — Administration, part 2: dungeons, settings, deletion
- **`/admin-donjon`** (`creer`, `modifier`, `supprimer`, `liste`): build dungeons from Discord: rank, level, 1 to 8 fight rooms drawn from 1 to 3 monsters (built-in or created), a boss, closing XP. They work in solo and group mode. `/dungeon` now lists them through autocomplete.
- **`/admin-reglages`** (`voir`, `modifier`, `reinitialiser`): seven settings changed live without redeploying: gold per win, gear drop chance (normal and boss), crystal drop chance (boss), shop price multiplier, world-boss strike delay, HP regeneration per minute. Defaults are the shipped values, so nothing changes until an administrator touches them. Bounds are enforced.
- **`supprimer`** added to `/admin-monstre` and `/admin-equipement`: allowed only when nothing depends on the content (no player owns the piece, no dungeon or fight uses the monster, no run is in the dungeon); otherwise disable it.
- **`/admin evenement-annuler`**: cancels the active world boss without rewards.
- Disabled content stays valid for what already started: runs and lobbies finish in a disabled dungeon, fights finish against a disabled monster, owned pieces keep working; a disabled piece can no longer be bought even with a forged menu value.
- Schema: tables `CustomDungeon`, `GameSetting`. Migration required: `npx prisma migrate dev --name admin_dungeons_settings`, then `npx prisma generate` and `npm run commands:deploy`. No data is changed or deleted.

## [0.21.0] — Administration from Discord
- **`/admin-joueur`**: `info`, `niveau` (raise), `rang`, `classe` (any base, evolved or Monarch class; a new family resets skills), `or` (add or remove), `objet`, `equipement`, `reset` (principal admin only, explicit confirmation, refused during a run; the previous state is archived in the audit log). Item and piece fields use autocomplete.
- **`/admin-monstre`** and **`/admin-equipement`**: create, modify, enable/disable and list monsters and equipment. Stored in the database (tables `CustomMonster`, `CustomGear`), loaded at startup and after each change. Monsters join `/hunt`; pieces join the shop and the loot pool of their slot and tier. Disabled pieces keep working for the players who own them; a running fight against a disabled monster still finishes.
- Every input is validated (bounds, names without mentions or markdown); every action is audited; admin commands work without having a character.
- `/hunt`: the monster choice is now an autocomplete (it must include created monsters), validated server side as before.
- `ADMIN_GUIDE.md` documents everything.
- Schema: tables `CustomMonster`, `CustomGear`. Migration required: `npx prisma migrate dev --name admin_content`, then `npx prisma generate` and `npm run commands:deploy` (three new commands, `/hunt` changed). No data is changed or deleted.

## [0.20.0] — Phase 12: hardening
- **Anti-spam**: 10 interactions per user per 10 seconds (clicking through a fight stays far below it); extra ones get an ephemeral "Ralentis" message.
- **Retries**: a serializable transaction refused by PostgreSQL because two players touched the same rows (P2034, e.g. two guild members finishing a fight together) is retried up to 3 times instead of showing an error. Applies to every transaction through the shared Prisma client.
- **Stability**: a stray unhandled promise rejection is logged and no longer shuts the bot down. The Discord client sends no mention by default; trade and duel still ping their target.
- **Operations**: `scripts/backup.sh` and `scripts/restore.sh`, `DEPLOYMENT.md` (install, update, systemd, backups), `SECURITY_REVIEW.md`.
- **Tests**: limiter, retry, and a stress test running 3000 random fights over every class and monster (must end, with finite numbers).
- **Balance (observed, not changed)**: the Tower simulation (attributes only, no gear, potions or Monarch power) shows Warrior and Summoner clearly behind the other classes against Guardians from floor 30 on, and Necromancer ahead. Left untouched until real play data exists.
- No schema change, no migration.

## [0.19.0] — Phase 11b: Monarch rank and Monarch powers
- **Second evolution**: `/evolve` works again at level 60 for an evolved class and turns it into its **Monarque** (Titans, Ombres, Arcanes, Vents, Esprits, Morts). It is the final rank and is permanent. Level 30 evolution is unchanged; the "Transcendance" quest still completes from the first evolution.
- **Monarch power**: every class tree gets a 6th skill (level 60, 6 points per level, 50 MP, 8-turn cooldown) that only Monarchs can learn: Domaine du Titan (heavy hit + weaken), Royaume des Ombres (hit + dodge), Sceau du Monarque (hit + stun), Tempête du Zénith (hit + bleed), Légion Éternelle (hit + heal 25 %), Souveraineté des Morts (hit + drain 25 %). It appears as a button in every fight mode like any active skill, and `/skills apprendre` accepts numbers 1 to 6.
- No schema change, no migration: the class is stored as a plain id and existing players are unaffected. Redeploy commands (`npm run commands:deploy`) for the new `/skills` and `/evolve` descriptions.

## [0.18.0] — Phase 11a: world events (server-wide boss)
- **`/admin evenement nom pv minutes`** (Administrateur RPG, audited) launches a world boss; one at a time per server.
- **`/worldboss voir`**: HP, deadline, top 5 damage ranking, your damage and cooldown. **`/worldboss frapper`**: one strike every 5 minutes, no counter-attack and no HP cost; damage uses your attributes and equipped gear (x10 a normal hit) and is capped to the remaining HP.
- **Rewards**, paid once to every participant in the transaction that ends the event: 300 gold + a share of 3000 gold by damage, plus a Cristal de renfort from 10 % of the damage. If the boss is not defeated in time, half the gold and no crystal (the event closes the first time anyone looks after the deadline).
- Schema: tables `WorldEvent`, `WorldEventHit`. Migration required: `npx prisma migrate dev --name world_events`, then `npx prisma generate` and `npm run commands:deploy`. No data is changed or deleted.

## [0.17.0] — Phase 10: hunter guilds, weekly guild mission, PvP foundation
- **`/guild`** (`creer` 1000 or, `rejoindre`, `quitter`, `expulser`, `info`, `liste`): open guilds of up to 20 members, unique names per server. A leader who leaves hands the guild to the oldest member; the last member leaving dissolves it. Dissolving or leaving never deletes a player.
- **Weekly guild mission**: every monster any member defeats (hunts, dungeons, Tower, exams) counts. Target: 25 kills per member. When reached, every member receives 200 gold once; resets Monday 00:00 UTC. Shown in `/guild info`.
- **`/duel defier joueur`**: friendly duel resolved automatically from attributes and equipped gear (basic attacks only, skills not used yet), with Accept / Refuse buttons. No HP, gold or items change; the win / loss record is stored.
- Schema: table `HunterGuild`, columns `Player.hunterGuildId`, `pvpWins`, `pvpLosses`. Migration required: `npx prisma migrate dev --name guilds`, then `npx prisma generate` and `npm run commands:deploy`. No data is changed or deleted.

## [0.16.0] — Phase 9c: reinforcement crystals and player trading
- **Cristal de renfort**: new item dropped by bosses (30 %). `/gear ameliorer cristal:True` burns one (win or lose) for +15 % success on that upgrade, capped at 95 %. Not sold in the shop. `/inventory` lists it with its effect.
- **`/trade offrir joueur objet [prix] [quantite]`**: offer potions, crystals or an unequipped piece (rarity and upgrade level travel with it), free or for gold. The buyer gets Accept / Refuse buttons (the seller can withdraw with Refuse); offers last 5 minutes and live in memory, so a restart cancels open ones.
- Settlement is one serializable transaction with conditional updates (seller still owns the goods, buyer still has the gold), so nothing can be duplicated or lost. Refused if either player is in a dungeon or the Tower. No schema change, no migration.

## [0.15.0] — Shop categories and risky upgrades
- `/shop liste` is now paged by category (Potions, Armes, Armures, Accessoires) with a category menu and a purchase menu for the displayed category.
- **Upgrades**: each one costs 3x the previous (e.g. a 1800-gold piece: 900, 2700, 8100, 24300, 72900) and succeeds with a decreasing chance (90, 75, 60, 45, 30 %). A failure costs the gold but never lowers or destroys the piece. `/gear voir` shows the cost and the chance.
- **Fix**: upgrades now raise the stats visibly. The old +10 % was rounded to whole points and changed nothing on small bonuses; each level now adds 15 % of the base bonus, at least +1 point. Existing pieces keep their level and simply gain the higher bonus. No migration.

## [0.14.1] — Class-aware attribute guide and direct shop purchases
- The attribute explanation in `/profile` and `/allocate` now describes each attribute for the player's own class only (e.g. "Ton attribut d'attaque", "Aucun effet en combat pour toi") and never names the other classes. Before awakening it stays neutral. The `/allocate` choices are plain attribute names again.
- `/shop liste` now has a menu to buy straight from the list (potions and equipment, one unit per pick). Refused during a dungeon or Tower run; the selected item is re-checked against the catalogues. `/shop acheter` remains for several potions at once. No schema change.

## [0.14.0] — Skills, attributes, equipment display and shared HP
- **Skills**: each level of a skill costs 1.5x the previous one, rounded up to a whole number of points (e.g. a 1-point skill costs 1, 2, 3, 4, 6; a 5-point skill 5, 8, 12, 17, 26). Skill points are always whole and never negative. `/skills voir` shows the next level's price.
- **Attributes**: `/profile` explains what each attribute does and tells each class where to put its points (attack attribute first, then Vitalité or Perception); `/allocate` shows the same after each spend and in its choices.
- **One HP pool for every mode**: hunts, exams, dungeons (solo and group) and the Tower all start from the same stored HP and save it after every turn. A defeat leaves you at 0 HP and entering any fight at 0 HP is refused; HP comes back slowly with time (2 % of max per minute), with potions, or in a dungeon's rest room. `/profile`, `/allocate` and `/tower etage` show the regenerated value instead of the raw stored one.
- **Equipment now boosts attributes** and displays like them: a weapon adds points to your class attack attribute (Force, Agilité or Intelligence), armor adds Vitalité, accessories add Perception and Agilité. Equipping, removing or upgrading shows your attributes (`Force 12 (+5)`), and `/profile` shows the same bonuses. Existing pieces keep their rarity and upgrade level; only the way their bonus is expressed changed (same strength as before). No migration.
- **Shop**: `/shop liste` shows each piece's rarity (all shop pieces are Commun), a description and its effect; boss drops can be better rarities. Equip messages show the description.
- Not in this version: crystals and player trading (9c).

## [0.13.1] — Fix
- `/shop` imported `allGear` from the wrong module, which stopped `npm run commands:deploy` and the bot from starting. Fixed. No schema change.

## [0.13.0] — Phase 9 (part 2): Equipment and upgrades
- Potions now heal **fixed amounts** (+30 / +80 / +200 HP) instead of percentages. The catalogue also supports a `healPct` field, reserved for future rare potions.
- `/inventory utiliser` now offers only the potions the player actually owns (Discord autocomplete, re-checked server side). Autocomplete is routed for every command that defines it.
- Added equipment: 3 slots (weapon, armor, accessory) x 5 tiers (levels 1 / 10 / 20 / 30 / 40). Weapons add power, armor adds defense, accessories add crit and dodge chance. Equipped pieces feed the combat stats (`derivePlayer`) in every fight, groups included.
- Pieces have a rarity (common, uncommon, rare, epic: x1 / 1.2 / 1.45 / 1.8) and an upgrade level (+0 to +5, +10 % of the bonus each). Upgrades cost gold and always succeed; resale value ignores upgrades, so buy, upgrade and sell can never turn a profit.
- Acquisition: `/shop equipement` sells common pieces; boss-class wins drop a piece 25 % of the time (uncommon to epic, tier of the monster's level), ordinary wins 3 % (common). Group members roll separately.
- Added `/gear voir`, `/gear equiper`, `/gear retirer`, `/gear ameliorer`, `/gear vendre` (piece pickers are autocomplete lists of your own pieces). One piece per slot is guaranteed by a unique index; equipping needs the piece's level; selling and upgrading are conditional updates in Serializable transactions. All gear commands are blocked during a dungeon or Tower run like every other command.
- Schema: `Gear` table. Migration required: `npx prisma migrate dev --name gear`. No data is changed or deleted.
- Not in this part: crystals and player trading (9c), set bonuses, upgrade failure risk. Gear values are formulas, not tuned by real play (Phase 12).

## [0.12.0] — Phase 9 (part 1): Gold, inventory, potions, shop
- Added gold (`Player.gold`) and an inventory (`InventoryItem`). Catalogue (`src/data/items.js`): three healing potions (+25 / +50 / +100 % max HP; 60 / 200 / 600 gold).
- Loot on every win (`src/systems/loot.js`, pure and tested): gold = 40 % of the XP, plus a 15 % chance of a minor potion. Boss-class wins (rank exams, dungeon final rooms, tower trials and guardians) always drop a potion, with a 25 % chance of a major one. Group dungeon members each get their own roll.
- Quests now pay gold (30 % of the XP) and one potion on top of the XP (main quests: a standard potion, others: a minor one).
- In every solo fight, a 🧪 button appears for each potion owned: drinking costs your turn and is refused at full HP (the potion is not consumed). Potions are not available in group fights.
- Added `/inventory voir`, `/inventory utiliser` (heals the stored HP read by the Tower), `/shop liste`, `/shop acheter`. Purchases are one conditional UPDATE inside a Serializable transaction (no double-spend, no negative gold). `/profile` shows gold.
- Schema: `Player.gold`, `InventoryItem` table. Migration required: `npx prisma migrate dev --name economy`. No data is changed or deleted.
- Not in this part: selling, equipment and upgrades (9b), crystals and player trading (9c). Gold and potion rates are formulas, not tuned by real play (Phase 12).

## [0.11.1] — Fix: lost fight message
- The fight message is private, so dismissing it used to lock the player out of the Tower/dungeon until the 5-minute idle ejection. `/tower monter` and `/dungeon entrer` now resume the player's current solo run (same turn, same HP/MP) and restart its idle clock. Group runs are public and are not affected. No schema change.

## [0.11.0] — Tower and dungeon rules
- Tower floors now chain automatically: after a victory the next floor starts at once (no more `/tower monter` between floors). HP and MP carry over; nothing heals on a win.
- Tower HP is persistent (`Player.currentHp` / `hpAt`): a defeat does not heal either. Because potions only arrive with Phase 9, HP regenerates slowly with time (2% of max HP per minute) so a defeat never locks a character. Entering at 0 HP is refused until some HP is back. Hunts, exams and dungeons are unchanged (they start at full HP).
- Dungeons and the Tower expel an idle player after 5 minutes (progression is kept). New "Quitter" button in every dungeon/tower fight (in a group, only the leader can quit for everyone).
- While in a dungeon or the Tower, every command is refused (except `/admin`); a player busy as a party member is covered too.
- Combat screens show the monster's level; names carry a tag: `[BOSS]` (last dungeon room), `[MINI BOSS]` (tower trial floors), `[GARDIEN]` (tower guardians).
- `/tower etage` shows your current HP.
- Schema: `Player.hpAt`. Migration required: `npx prisma migrate dev --name tower_health`. No data is changed or deleted.

## [0.10.0] — Phase 8: The Tower
- Added `/tower monter`, `/tower etage` and `/tower classement`. The tower is an endless ladder: each player fights their next floor (highest cleared + 1), one fight per floor, same combat UI and buttons.
- Floors are generated from the floor number (`src/systems/tower.js`, pure and tested), on the rank-exam stat curve. Every 5th floor is a **Trial** (10-turn limit: running out of turns is a defeat), every 10th a **Guardian** (named boss, double XP).
- Progress is stored on the character (`Player.towerFloor`) and only advances by one floor, guarded by the previous floor, so a replayed click can never skip or repeat a floor. Defeat costs nothing and keeps progress. Floors pay XP and count for kill quests; item rewards come with Phase 9.
- Leaderboard: top 10 by highest floor, then level.
- Schema: `Player.towerFloor` (default 0) and `TOWER` combat kind. Migration required: `npx prisma migrate dev --name tower`. No data is changed or deleted.
- Balance comes from simulation: on-level players clear normal floors, guardians become walls past floor ~30 (Warrior is weakest; final balancing is Phase 12). Not tested with real play.

## [0.9.1] — Fixes
- Every command except `/register` (and `/admin`, which has its own permission check) now answers "Tu n'es pas éveillé" to a player without a character.
- Party fights: the enemy now acts once per round, after every standing member has played (it used to retaliate after each member). Bleed ticks and stun are applied once per round; the enemy hits a random standing member; a member who defended keeps the guard until then. The embed marks members who already played with ✅. No schema change, no migration.
- Solo fights are unchanged: one enemy attack per player action.

## [0.9.0] — Phase 7 (part 2): Group dungeons
- Added `/dungeon groupe`: the leader opens a public lobby (Join / Leave / Start / Dissolve buttons); 2 to 4 players, everyone must reach the dungeon's level. Lobbies live in memory for 10 minutes (a bot restart dissolves open lobbies; nothing is lost since no fight has started).
- Party fights use the solo combat engine: members act in a fixed rotation against one shared enemy whose HP grows 80% per extra member; only the member whose turn it is can act, and the enemy retaliates against whoever just acted. A member on the ground is skipped; the group loses when everyone is down.
- Every member (also those on the ground) earns each room's XP and kill quest progress; the boss adds the clear bonus and the "Explorateur" quest. The rest room heals everyone and revives fallen members.
- A player busy in a party run (not only its leader) cannot start another fight. An idle party fight expires after 15 minutes.
- Schema: `DungeonRun.party` (JSON list of player ids, null for solo runs). Migration required: `npx prisma migrate dev --name party`. No data is changed or deleted.
- Item loot stays deferred to Phase 9. Party balance (enemy scaling) comes from a formula, not real play: final balancing is Phase 12.

## [0.8.0] — Phase 7 (part 1): Solo dungeons
- Added 5 dungeons (ranks E to A, levels 2/7/13/23/34): a random sequence of fight rooms from the dungeon's monster pool, one rest room, then a boss. Run generation is pure and tested (`src/systems/dungeon.js`).
- HP and MP carry over from room to room; the rest room heals 40% of max HP and refills MP. Defeat ends the run; XP from rooms already won is kept.
- Rewards: each room pays its monster's XP, the boss room adds a clear bonus. Item loot tables are deferred to Phase 9 (no inventory exists yet).
- Added `/dungeon liste` and `/dungeon entrer`; the fight UI is shared with `/hunt` (same buttons, one action per turn).
- Added `DungeonRun` table and `DUNGEON` combat kind (migration required: `npx prisma migrate dev --name dungeons`).
- Dungeon rooms count for kill quests; new secondary quest "Explorateur" (clear a dungeon).
- Group exploration is the next step of Phase 7. Entry levels come from a balance simulation, not real play (final balancing: Phase 12).

## [0.7.0] — Phase 6: Quests
- Added quests: 3 daily (reset 00:00 UTC), 5 secondary, 8 main (strict chain: awakening, level 5, ranks D/C, evolution, ranks B/A/S) and 2 hidden (listed only after first progress).
- Objectives: kill monsters (any, a given monster, or a minimum monster level), learn a skill, reach a level or rank, awaken, evolve. Rewards are XP only until the economy exists (Phase 9).
- Added `/quests voir` and `/quests reclamer` (claims every completed quest in one go).
- Added `PlayerQuest` table (migration required: `npx prisma migrate dev --name quests`).
- Progress is recorded in the same transaction as the action that caused it (won `/hunt`, `/skills apprendre`); exams and levels are read from the character. A quest pays once per period (claim guarded by `claimedAt IS NULL` in a Serializable transaction).
- Quests are accepted automatically; there is no accept step. Quest progress is counted even before a level-gated quest becomes visible.

## [0.6.0] — Phase 5: Solo combat
- Added a pure turn-based combat engine (`src/systems/combat.js`): attack, defend, dodge, skills (MP cost, cooldown, level scaling), critical hits, bleed / weaken / stun, victory and defeat. The random source is injectable, so every outcome is testable.
- All 30 skills now have real combat effects; passives (defense, crit, damage, enemy weakening, mana regeneration) apply automatically.
- Added `/hunt` (5 monsters) and `/exam` (rank exams D, C, B, A, S at levels 10, 20, 30, 40, 50) with Discord buttons.
- Combat is persisted (`CombatSession`, `CombatAction`; migration required: `npx prisma migrate dev --name combat`). One active fight per player, 15 minutes of inactivity expires it.
- One action per turn: each button carries the turn number and the session is updated only if it is still ACTIVE on that turn. Only the fight's owner can act; rewards are claimed once, in the same transaction as the final blow.
- Victory grants XP (first real XP source); a won exam promotes the rank. Defeat has no penalty. HP/MP loss is not persisted (no healing exists yet).
- Mana regeneration is 3 + 1 per 10 levels (+ passives); the turn log shows each skill's MP cost and the MP regained.
- Rank exams stop at rank S for now; higher ranks come with the endgame.
- Balance was checked with a simulation, not with real play: final balancing is Phase 12.

## [0.5.0] — Phase 4: Awakening and skills
- Added 6 base classes (random awakening by the SYSTEM via `/awaken`, one-shot) and 6 advanced classes (`/evolve` at level 30).
- Added skill trees: 5 skills per class (active, passive, ultimate, plus one evolution-only skill) with mana cost and cooldown data.
- Added skill points (1 per 2 levels, derived from level) and skill upgrades up to level 5 via `/skills apprendre`; `/skills voir` shows the tree.
- Added `PlayerSkill` table (migration required: `npx prisma migrate dev --name awakening_skills`).
- `/profile` shows the class display name.
- Skills form a strict chain (1 → 2 → 3 → 4 → 5) and cost different points per level: 1, 2, 3, 5 and 4.
- Mana costs and cooldowns are stored but only take effect with combat (Phase 5). Hidden and legendary classes are not part of this phase.

## [0.4.0] — Phase 3: Progression
- Added pure progression engine (`src/systems/progression.js`): XP curve, chained level-ups, level cap 100, 3 attribute points per level.
- Added `Player.unspentPoints` (migration required: `npx prisma migrate dev --name progression`).
- Added `/allocate` (atomic point spending; Vitality adds max HP, Intelligence adds max MP) and `/leaderboard` (top 10 by level then XP).
- Added `/admin xp` (RPG admin required, audit-logged) to exercise the XP engine until quests/combat exist.
- `/profile` now shows XP progress and unspent points.
- Rank progression and rank exams are deferred to Phase 5 (they need combat); rank stays E for now.
- Real XP sources (monster hunts, quests, missions, events) arrive in Phases 5-7.

## [0.3.0] — Phase 2: Players
- Added persistent Player model with unique guild/member identity.
- Added `/register` for one character per member per server.
- Added `/profile` for own or another member's profile.
- Added character-name validation and initial E-rank attributes.
- Added Phase 2 domain tests.
- XP progression, classes and stat allocation remain future phases.

## [0.2.0] — Phase 1: Foundation
- Added Discord bootstrap, slash command and event loaders.
- Added PostgreSQL/Prisma foundation.
- Added admin levels, audit-log model and services.
- Added `/system` and `/admin status`.
