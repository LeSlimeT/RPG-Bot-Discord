// Player-facing messages for the error codes the admin services throw (shared by /panel and the web dashboard).
export const ERRORS = {
  NO_PLAYER: "Ce joueur n'a pas de personnage sur ce serveur.", NOT_FOUND: "Élément introuvable (il a peut-être été supprimé).",
  INVALID_FORMAT: "Format invalide : vérifie les nombres demandés dans chaque champ.", INVALID_NAME: "Nom invalide (2 à 30 caractères : lettres, chiffres, espaces, ' _ . -).",
  INVALID_LEVEL: "Niveau invalide.", INVALID_HP: "PV invalides.", INVALID_ATTACK: "Attaque invalide.", INVALID_DEFENSE: "Défense invalide.", INVALID_XP: "XP invalide.",
  INVALID_SLOT: "Emplacement invalide : arme, armure ou accessoire.", INVALID_TIER: "Palier invalide (1 à 5).", INVALID_PRICE: "Prix invalide.", INVALID_BONUS: "Il faut au moins un bonus, entre 1 et 500.",
  INVALID_POOL: "Choisis 1 à 3 monstres de salle.", INVALID_BOSS: "Choisis un boss final.", INVALID_RANK: "Rang invalide.", INVALID_ROOMS: "1 à 8 salles.",
  INVALID_EVENT: "Paramètres invalides.", EVENT_RUNNING: "Un boss mondial est déjà en cours.", NO_EVENT: "Aucun boss mondial en cours.", IN_USE: "Encore utilisé (joueurs, donjon, combat ou exploration en cours) : désactive-le plutôt.",
  INVALID_VALUE: "Valeur hors de la plage autorisée.", UNKNOWN_SETTING: "Réglage inconnu.", LEVEL_NOT_HIGHER: "Le niveau doit être supérieur au niveau actuel (pour redescendre : reset).",
  STALE_PLAYER: "Le joueur a changé pendant l'opération : réessaie.", INVALID_CLASS: "Classe inconnue.", INVALID_AMOUNT: "Montant invalide.", INVALID_ITEM: "Objet inconnu.", NOT_ENOUGH_GOLD: "Pas assez d'or pour ce retrait.",
  DRAFT_EXPIRED: "Ce formulaire a expiré : rouvre « Créer » ou « Modifier ».",
  IN_RUN: "Ce joueur est dans un donjon ou dans la Tour : attends la fin de son aventure."
};
