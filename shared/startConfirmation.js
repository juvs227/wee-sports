/** Invalidate a confirmation when the room, roster or selected arena changes. */
export function startConfirmationKey(lobby) {
  if (!lobby || lobby.phase !== 'ready' || lobby.paused || !lobby.canStart) return null;
  return JSON.stringify([lobby.code, lobby.sport, lobby.bowlingArena, lobby.gameId, lobby.inputGeneration, lobby.leaderSlot,
    lobby.players.map(player => [player.id, player.slot, player.name, player.ready, player.setup])]);
}
