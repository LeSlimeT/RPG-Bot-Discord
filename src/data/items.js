// Item catalogue: potions (shop, loot) and the reinforcement crystal (boss loot and trades only: no price).
// `heal` is a fixed amount of HP; a rarer potion may use `healPct` (share of max HP) instead. Order = button slot in combat (p1..p3), so do not reorder.
export const ITEMS = Object.freeze({
  HP_S: { id: "HP_S", name: "Potion de soin mineure", type: "POTION", heal: 30, price: 60 },
  HP_M: { id: "HP_M", name: "Potion de soin", type: "POTION", heal: 80, price: 200 },
  HP_L: { id: "HP_L", name: "Potion de soin majeure", type: "POTION", heal: 200, price: 600 },
  CRYSTAL_UP: { id: "CRYSTAL_UP", name: "Cristal de renfort", type: "CRYSTAL", upgradeBonus: 0.15 }
});
export const POTIONS = Object.freeze(Object.values(ITEMS).filter((i) => i.type === "POTION"));
export const getItem = (id) => (Object.hasOwn(ITEMS, id) ? ITEMS[id] : null);

export const potionAmount = (item, maxHp) => item.heal ?? Math.round(maxHp * item.healPct);
export const describeHeal = (item) => (item.heal ? `+${item.heal} PV` : `+${item.healPct * 100} % PV max`);
// One line describing what an item does, for inventories.
export const describeItem = (item) => (item.type === "POTION" ? describeHeal(item) : `+${item.upgradeBonus * 100} % de réussite à une amélioration (/gear ameliorer)`);
