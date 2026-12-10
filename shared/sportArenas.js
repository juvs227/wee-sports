import {BOWLING_ARENAS, DEFAULT_BOWLING_ARENA, isBowlingArena} from './bowlingArenas.js';
import {TENNIS_ARENAS, DEFAULT_TENNIS_ARENA, isTennisArena} from './tennisArenas.js';

/** Lobby field names are part of the wire protocol. Legacy saves use each sport's original venue. */
export const SPORT_ARENAS = Object.freeze({
  tennis: {
    choices: TENNIS_ARENAS, defaultId: DEFAULT_TENNIS_ARENA, legacyId: 'park', isValid: isTennisArena,
    field: 'tennisArena', lockedField: 'tennisArenaLocked',
  },
  bowling: {
    choices: BOWLING_ARENAS, defaultId: DEFAULT_BOWLING_ARENA, legacyId: 'clubhouse', isValid: isBowlingArena,
    field: 'bowlingArena', lockedField: 'bowlingArenaLocked',
  },
});
