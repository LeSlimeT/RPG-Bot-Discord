# SYSTEM v0.3.0 — Audit Phase 1 (complément)

## Vérifications du code

### Permissions
- Le propriétaire du serveur et les membres ayant la permission Discord Administrator sont reconnus comme administrateurs principaux.
- Les niveaux de rôles SYSTEM sont hiérarchisés : MODERATOR < RPG_ADMIN < PRINCIPAL_ADMIN.
- Les affectations de rôles sont isolées par guildId.
- À ce stade, `/admin status` est une commande de consultation ; aucune commande exposée ne modifie ou ne supprime les affectations, journaux ou personnages.
- La configuration des rôles personnalisés est annoncée comme fonctionnalité future, pas comme déjà disponible.

### Persistance
- `Player` est stocké dans PostgreSQL via Prisma.
- La contrainte unique `(guildId, discordUserId)` empêche plusieurs personnages pour un même membre sur un même serveur.
- `/profile` relit le personnage depuis PostgreSQL ; il n'utilise pas de cache mémoire.
- Les données survivent donc à un redémarrage normal du processus.
- Attention : le schéma définit `onDelete: Cascade` depuis `BotGuild`. Supprimer directement une ligne BotGuild supprimerait aussi ses joueurs, rôles admin et journaux. Aucune commande de suppression de guilde n'est exposée ; ne supprime pas ces lignes manuellement.

### Gestion des erreurs
- Les commandes qui attendent PostgreSQL différèrent maintenant leur réponse Discord pour réduire les expirations d'interaction.
- Le gestionnaire global met à jour la réponse différée au lieu d'envoyer un second message inutile.
- Les erreurs fatales non gérées provoquent maintenant un arrêt avec code de sortie 1.
- La latence négative Discord est présentée comme « Mesure en cours ».

## Résultats de vérification dans l'environnement d'audit
- `node --check` : tous les fichiers JavaScript de `src/` et `tests/` passent.
- `npm test` n'a pas pu être exécuté ici : les dépendances locales ne sont pas installées dans cet environnement. Une tentative d'installation a expiré. L'utilisateur avait précédemment confirmé 6 tests réussis sur sa machine avant ce correctif.
- Les tests doivent être relancés sur le PC de l'utilisateur après application du patch.

## Vérifications manuelles restantes sur le PC de l'utilisateur
1. Lancer `npm test` et confirmer 6 tests réussis (ou signaler tout nouveau résultat).
2. Redémarrer le bot avec `npm start` et vérifier `Database connection verified` et `SYSTEM is online`.
3. Exécuter `/profile` après le redémarrage et vérifier que le personnage existant est toujours présent.
4. Essayer `/register` une deuxième fois avec le même compte : le bot doit refuser le doublon sans créer un second personnage.
5. Tester `/profile` sur un membre sans personnage : le bot doit afficher un message adapté.
6. Tester `/admin status` avec un compte non administrateur et avec un compte administrateur.

## Protection des données
Ce correctif ne touche pas au schéma Prisma, aux migrations, au fichier `.env` ni aux données PostgreSQL. Conserver impérativement le dossier `prisma/migrations/` déjà créé sur le PC.

## Statut
Audit statique effectué et correctifs préparés. La validation finale de Phase 1 reste conditionnée aux tests et vérifications manuelles ci-dessus sur le serveur réel.
