// What each attribute does for the player's own class, and where that class should put its points.
// Text never names the other classes. Pure rules, no database.
import { STATS } from "./progression.js";
import { ATTACK_STAT } from "./combat.js";
import { getClass } from "../data/classes.js";

const SECONDARY = { WARRIOR: "vitality", ASSASSIN: "perception", ARCHER: "perception", MAGE: "vitality", SUMMONER: "vitality", NECROMANCER: "vitality" };
const mainOf = (classId) => { const c = getClass(classId); return c ? ATTACK_STAT[c.baseId] : null; };

// classId null = not awakened yet: the attack attribute is unknown, so the text says so without naming any class.
export function statRole(stat, classId) {
  const main = mainOf(classId);
  const awakened = main !== null;
  if (stat === "vitality") return "Défense (+2 par point) et PV max (+10 par point).";
  if (stat === "perception") return "Chances de coup critique (+1 % par point).";
  if (stat === main) {
    const extra = stat === "agility" ? " et esquive (+0,5 % par point)" : stat === "intelligence" ? " et MP max (+5 par point)" : "";
    return `Ton attribut d'attaque : +3 dégâts de base par point${extra}.`;
  }
  const own = stat === "agility" ? "Esquive (+0,5 % par point)." : stat === "intelligence" ? "MP max (+5 par point)." : "Aucun effet en combat pour toi.";
  return awakened ? own : `${own === "Aucun effet en combat pour toi." ? "" : `${own} `}Peut devenir ton attribut d'attaque selon la classe que l'éveil te donnera.`.trim();
}

export function classAdvice(classId) {
  const cls = getClass(classId);
  if (!cls) return "Éveille-toi avec `/awaken` pour connaître ton attribut principal.";
  return `**${cls.name}** : l'essentiel en **${STATS[ATTACK_STAT[cls.baseId]]}** (ton attribut d'attaque), puis **${STATS[SECONDARY[cls.baseId]]}**.`;
}
export const statGuide = (classId) => Object.entries(STATS).map(([k, label]) => `**${label}** — ${statRole(k, classId)}`).join("\n");
