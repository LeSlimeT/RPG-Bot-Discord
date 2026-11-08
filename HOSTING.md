# Héberger SYSTEM (bot + site web) sur un serveur

Objectif : tout faire tourner sur un petit serveur (VPS) avec **une seule commande**, et avoir le site (joueurs sur `/`, admins sur `/admin`) à une vraie adresse en HTTPS, au lieu de `localhost`.

## Ce qu'il te faut
- Un serveur Linux (VPS) avec Docker installé : Hetzner, OVH, Scaleway, Oracle Cloud gratuit… 1 Go de RAM suffit.
- Un nom de domaine (ou sous-domaine) dont l'enregistrement **A** pointe vers l'adresse IP du serveur (par exemple `system.tondomaine.com`).
- Les ports **80** et **443** ouverts sur le serveur.

## Installation (une fois)
1. Copie tout le dossier du projet sur le serveur (zip + `scp`, ou git). **Garde ton dossier `prisma/migrations`** s'il existe : il est utilisé pour créer la base.
2. Dans le dossier, crée le fichier `.env` (modèle : `.env.example`) avec au minimum :
   ```
   DISCORD_TOKEN=...
   DISCORD_CLIENT_ID=...
   DISCORD_GUILD_ID=...
   DISCORD_CLIENT_SECRET=...
   WEB_BASE_URL=https://system.tondomaine.com
   DB_PASSWORD=un_long_mot_de_passe
   DOMAIN=system.tondomaine.com
   ```
   (`DATABASE_URL` n'est pas utilisé avec Docker : la base est créée pour toi.)
3. Portail développeur Discord → ton application → **OAuth2 → Redirects** : ajoute `https://system.tondomaine.com/callback` (exactement `WEB_BASE_URL` + `/callback`).
4. Lance tout :
   ```
   docker compose up -d --build
   ```
   Au premier démarrage : la base PostgreSQL est créée, les tables sont appliquées, les commandes slash sont enregistrées, le bot démarre, et Caddy obtient tout seul le certificat HTTPS.
5. Ouvre `https://system.tondomaine.com` et connecte-toi avec Discord. Les boutons 🌐 de `/menu` et `/panel` pointent maintenant vers ce site.

## Hébergeur avec panel (Altare et similaires, déploiement depuis GitHub)
Si l'hébergeur te donne un domaine, rien d'autre à acheter : le bot sert lui-même le site.
1. **Portail Discord** → OAuth2 → Redirects : ajoute `https://TON-DOMAINE/callback` (le domaine donné par l'hébergeur, en `https`).
2. **Variables d'environnement** du bot (dans le panel) : `DISCORD_TOKEN`, `DISCORD_CLIENT_ID`, `DISCORD_GUILD_ID`, `DATABASE_URL` (ta base, par exemple Supabase en connexion directe ou session pooler), et pour le site :
   ```
   DISCORD_CLIENT_SECRET=...
   WEB_BASE_URL=https://TON-DOMAINE
   ```
   `WEB_BASE_URL` : sans `/` à la fin, exactement l'adresse que tu tapes dans le navigateur.
3. **Port** : le site écoute sur la variable `PORT` du panel si elle existe, sinon sur `WEB_PORT` (3000 par défaut). Si l'hébergeur te demande « quel port ton application utilise », donne celui-là (ou fixe `WEB_PORT` à la valeur qu'il impose).
4. **Commande de démarrage** : `npm run start` (c'est la commande par défaut de la plupart des panels ; elle applique les migrations, enregistre les commandes slash, lance le bot). `npm install` génère le client Prisma tout seul.
5. Redémarre, ouvre `https://TON-DOMAINE` : les joueurs arrivent sur leur espace, les admins ont `/admin`. Les boutons 🌐 de `/menu` et `/panel` apparaissent.
Le dossier `prisma/migrations` doit être dans ton dépôt GitHub (privé) : fais `git add prisma/migrations` si ce n'est pas déjà le cas.

## Sans nom de domaine
Mets `DOMAIN=:80` et `WEB_BASE_URL=http://IP_DU_SERVEUR` (et le redirect `http://IP_DU_SERVEUR/callback` dans Discord). Le site marche en HTTP simple : ne l'utilise que pour tester, les sessions ne sont pas chiffrées.

## Tester sur ton PC avant
`DOMAIN=localhost`, `WEB_BASE_URL=https://localhost`, redirect `https://localhost/callback`, puis `docker compose up -d --build` : le site est sur https://localhost (le navigateur demandera d'accepter le certificat local).

## Au quotidien
| Action | Commande |
|---|---|
| Voir les logs du bot | `docker compose logs -f bot` |
| Redémarrer | `docker compose restart bot` |
| Mettre à jour (nouveau zip) | remplace les fichiers puis `docker compose up -d --build` (migrations et commandes sont réappliquées au démarrage) |
| Sauvegarder la base | `docker compose exec -T db pg_dump -U system system \| gzip > sauvegarde-$(date +%F).sql.gz` |
| Restaurer | `gunzip -c sauvegarde.sql.gz \| docker compose exec -T db psql -U system system` (bot arrêté) |
| Tout arrêter | `docker compose down` (les données restent ; `-v` les efface !) |

## Sans Docker
Voir `DEPLOYMENT.md` (Node + PostgreSQL + systemd). Pour le HTTPS, mets Caddy ou nginx devant le port 3000 du bot et renseigne `WEB_BASE_URL`.

## Bon à savoir
- Un seul bot à la fois : ne lance pas aussi le bot sur ton PC avec le même token.
- Les salons de donjon demandent la permission **Gérer les salons** pour le bot.
- Ne partage jamais `.env` (token, secret, mot de passe).
- Si tu changes `DISCORD_TOKEN`, les sessions web existantes sont déconnectées (la clé de session en dérive) ; fixe `WEB_SESSION_SECRET` pour l'éviter.
