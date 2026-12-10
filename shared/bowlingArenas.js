export const BOWLING_ARENAS = Object.freeze([
  {id: 'clubhouse', name: 'Clubhouse Lanes'},
  {id: 'breakwater', name: 'Breakwater Lanes'},
  {id: 'orbit', name: 'Orbit Bowl'},
]);

export const DEFAULT_BOWLING_ARENA = 'breakwater';

export function isBowlingArena(id) {
  return BOWLING_ARENAS.some(arena => arena.id === id);
}
