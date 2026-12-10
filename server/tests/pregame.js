import assert from 'node:assert/strict';
import { COUNTDOWN_SECONDS, EVENTS, PHASES } from '../../shared/protocol.js';

export function readyForCountdown(store, code, playerIds) {
  const avatars = store.lobby(code);
  assert.equal(avatars.phase, PHASES.AVATARS);
  for (const id of playerIds) {
    assert.equal(store.setReady(id, {phase: avatars.phase, gameId: avatars.gameId, ready: true, skipTutorial: true}).ok, true);
  }
  const {phase, gameId} = store.lobby(code);
  assert.equal(phase, PHASES.RULES);
  for (const id of playerIds) {
    assert.equal(store.setReady(id, {phase, gameId, ready: true}).ok, true);
  }
  assert.equal(store.lobby(code).phase, PHASES.COUNTDOWN);
}

export function finishPregame(store, code, playerIds, advance) {
  readyForCountdown(store, code, playerIds);
  advance(COUNTDOWN_SECONDS * 1000);
  assert.deepEqual(store.finishCountdown(code), {code});
  assert.equal(store.lobby(code).phase, PHASES.GAME);
}

export async function finishPregameOnPhones(store, code, phones, advance) {
  const avatars = store.lobby(code);
  assert.equal(avatars.phase, PHASES.AVATARS);
  for (const phone of phones) {
    const result = await phone.timeout(2000).emitWithAck(EVENTS.PLAYER_READY, {
      phase: avatars.phase, gameId: avatars.gameId, ready: true, skipTutorial: true,
    });
    assert.equal(result.ok, true);
  }
  const {phase, gameId} = store.lobby(code);
  assert.equal(phase, PHASES.RULES);
  for (const phone of phones) {
    const result = await phone.timeout(2000).emitWithAck(EVENTS.PLAYER_READY, {phase, gameId, ready: true});
    assert.equal(result.ok, true);
  }
  assert.equal(store.lobby(code).phase, PHASES.COUNTDOWN);
  advance(COUNTDOWN_SECONDS * 1000);
  assert.deepEqual(store.finishCountdown(code), {code});
  assert.equal(store.lobby(code).phase, PHASES.GAME);
}
