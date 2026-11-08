// Pure dungeon rules: run generation and room navigation. Fight rooms, then one rest room, then the boss.
export const REST = "REST";
export const REST_HEAL = 0.4;

// rng is injectable so generation is testable; rooms are monster ids from the dungeon's pool.
export function generateRooms(dungeon, rng = Math.random) {
  const fights = Array.from({ length: dungeon.rooms }, () => dungeon.pool[Math.floor(rng() * dungeon.pool.length)]);
  return [...fights, REST, dungeon.boss];
}

export const isBossRoom = (rooms, index) => index === rooms.length - 1;

// The rest room is crossed automatically: clearing the room before it lands on the room after it.
export function nextRoom(rooms, index) {
  return rooms[index + 1] === REST ? { index: index + 2, rested: true } : { index: index + 1, rested: false };
}

export const applyRest = (hp, maxHp) => Math.min(maxHp, hp + Math.round(maxHp * REST_HEAL));

// Room numbers skip the rest room: "Salle 4/4" is the boss.
export function roomLabel(rooms, index) {
  const isFight = (id) => id !== REST;
  return { room: rooms.slice(0, index + 1).filter(isFight).length, total: rooms.filter(isFight).length, boss: isBossRoom(rooms, index) };
}
