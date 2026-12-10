import {SPORT_ARENAS} from './sportArenas.js';

/** Invalidate a confirmation when the room, roster or selected arena changes. */
export function startConfirmationKey(lobby) {
  if (!lobby || lobby.phase !== 'ready' || lobby.paused || !lobby.canStart) return null;
  const arenas = SPORT_ARENAS[lobby.sport];
  return JSON.stringify([lobby.code, lobby.sport, arenas && lobby[arenas.field], lobby.gameId, lobby.inputGeneration, lobby.leaderSlot,
    lobby.players.map(player => [player.id, player.slot, player.name, player.ready, player.setup])]);
}
