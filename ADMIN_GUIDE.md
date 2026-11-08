# Guide de l'administrateur

Tout se fait dans Discord, sans toucher au code. Qui peut administrer : le propriétaire du serveur et les membres ayant la permission Discord « Administrateur » (administrateur principal), ou les rôles configurés dans le jeu. Chaque action est inscrite dans le journal d'audit.

## Le panneau : `/panel` (le plus simple)
Tape `/panel` : un menu à boutons ouvre les rubriques Joueurs, Monstres, Équipements, Donjons, Réglages et Boss mondial. Tu choisis dans des listes, tu modifies dans des formulaires pré-remplis, et tu confirmes les actions dangereuses par un bouton. Les mêmes contrôles de sécurité et le même journal d'audit que les commandes ci-dessous, qui restent disponibles.
Formulaires : les nombres liés partagent un champ séparé par des espaces (ex. « 50 90000 » = niveau 50, 90 000 PV). Pour un équipement : « arme 3 » (emplacement, palier), « 20 1800 » (niveau requis, prix), « 13 0 0 0 » (bonus attaque, vitalité, perception, agilité). Pour un donjon : « C 12 4 900 » (rang, niveau, salles, XP final) et les noms exacts des monstres.

## Joueurs : `/admin-joueur` (Administrateur RPG)
| Sous-commande | Effet |
|---|---|
| `info joueur` | Fiche complète : niveau, rang, classe, PV/PM, or, attributs, Tour, PvP, compétences, équipement. |
| `niveau joueur niveau` | Monte le joueur à un niveau plus élevé (+3 points d'attributs par niveau). Pour redescendre : `reset`. |
| `rang joueur rang` | Change le rang (E à TRANSCENDENT). |
| `classe joueur classe` | Change la classe (base, évoluée ou Monarque). Changer de famille réinitialise les compétences (les points sont rendus). |
| `or joueur montant` | Ajoute de l'or, ou en retire avec un nombre négatif. |
| `objet joueur objet [quantite]` | Donne potions ou cristaux. |
| `equipement joueur piece [rarete]` | Donne une pièce (intégrée ou créée par toi) avec la rareté voulue. |
| `reset joueur confirmer` | **Administrateur principal.** Remet à zéro : niveau 1, classe, attributs, or, objets, équipement, compétences, quêtes, Tour, PvP. Nom et guilde conservés. Refusé si le joueur est dans un donjon ou la Tour. L'état précédent complet est archivé dans le journal d'audit (action `player.reset`). |

## Monstres : `/admin-monstre`
`creer nom niveau pv attaque defense xp` ajoute un monstre à `/hunt` ; `modifier monstre …` change n'importe quel champ ; `actif:Faux` le retire de `/hunt` (un combat déjà lancé se termine normalement) ; `liste` montre tout.

## Équipements : `/admin-equipement`
`creer nom emplacement palier niveau_requis prix [attaque] [vitalite] [perception] [agilite] [description]` : la pièce apparaît dans la boutique et peut tomber en butin au palier choisi (une chance égale à celle des pièces du même emplacement et palier). Le bonus « attaque » s'applique à l'attribut d'attaque de la classe du porteur. `modifier` change ou désactive (`actif:Faux`) : les joueurs qui la possèdent la gardent et elle fonctionne toujours. Les rareté et améliorations s'appliquent comme aux pièces intégrées. `liste` montre tout.

## Donjons : `/admin-donjon`
`creer nom rang niveau_requis salles monstre1 boss xp_final [monstre2] [monstre3]` : les salles de combat sont tirées au hasard parmi les monstres choisis (intégrés ou créés avec `/admin-monstre`), puis une salle de repos, puis le boss. Fonctionne en solo et en groupe. `modifier`, `actif:Faux` pour le retirer de `/dungeon` (les explorations en cours se terminent), `supprimer` (refusé tant qu'une exploration est en cours), `liste`.

## Réglages : `/admin-reglages`
`voir` affiche tout ; `modifier reglage valeur` ; `reinitialiser reglage`. Réglages : or par victoire (part de l'XP, 0.4 = 40 %), chance de pièce d'équipement (victoire normale / boss), chance de Cristal (boss), multiplicateur des prix de la boutique, délai entre deux frappes du boss mondial (minutes), régénération de PV par minute (0.02 = 2 % des PV max). Effet immédiat, sans redémarrage.

## Suppression
`supprimer` existe pour monstres, équipements et donjons créés, seulement si plus rien n'en dépend ; sinon désactive avec `actif:Faux`.

## Autres
`/admin xp` (donner de l'XP), `/admin evenement` (lancer un boss mondial), `/admin evenement-annuler` (l'annuler sans récompense), `/admin status`.

## Limites
Les quêtes, les compétences de classe, la Tour et les monstres/donjons intégrés ne sont pas modifiables depuis Discord (seuls les contenus créés le sont). Les réglages couvrent les sept valeurs ci-dessus, pas tout le jeu.


## Web dashboard (optional)

The bot can serve the same controls as `/panel` as a web page.

1. In the Discord developer portal → your application → **OAuth2**: copy the *Client Secret* and add the redirect `<WEB_BASE_URL>/callback` (for example `https://admin.example.com/callback` or `http://localhost:3000/callback`).
2. In `.env`: `DISCORD_CLIENT_SECRET=...`, `WEB_SESSION_SECRET=` (at least 32 random characters, `openssl rand -hex 32`), `WEB_BASE_URL=...`, optionally `WEB_PORT=3000`. Restart the bot: the log shows "Admin dashboard listening".
3. Open `WEB_BASE_URL`, click *Se connecter avec Discord*. You need the Administrateur RPG level (or Discord Administrator / server owner) on the server set in `DISCORD_GUILD_ID`.

Production: put it behind HTTPS (reverse proxy such as Caddy or nginx) and use an `https://` `WEB_BASE_URL` so the session cookie is marked Secure. Do not expose the port without HTTPS. The dashboard only manages administrator-created content, like `/panel`; the built-in game content is not editable. Every action is audited with "(web)" after the admin's name.

The same server also hosts the **player space** at the root address (`/`): players log in with Discord and see their profile, inventory, gear, quests and the rankings (read-only). The admin dashboard is at `/admin`.

Hosting the bot and the web site on a server with one command: see `HOSTING.md`.
