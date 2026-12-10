export const TENNIS_ARENAS = Object.freeze([
  {id: 'park', name: 'Park Club'},
  {id: 'citrus', name: 'Citrus Court'},
  {id: 'skyline', name: 'Skyline Rally'},
]);

export const DEFAULT_TENNIS_ARENA = 'park';

export function isTennisArena(id) {
  return TENNIS_ARENAS.some(arena => arena.id === id);
}
