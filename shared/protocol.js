import {isNormalVector} from './swingDetails.js';
import {getSport} from './sportRegistry.js';
/**
 * The room protocol, shared by the server, the TV and the phones.
 *
 * Ported from gameboystudio's src/net/protocol.ts. It has to stay free of DOM
 * and Node APIs, because every side imports it.
 */

/** Bumped when a message shape changes incompatibly. */
export const PROTOCOL_VERSION = 5;
export const PROTOCOL_MINOR = 2;
/** Combined phone/server queue-wait budget, excluding network travel time. */
export const TENNIS_TRANSPORT_WAIT_MS = 160;

/** A dropped connection keeps its seat for one minute. */
export const RECONNECT_MS = 60_000;

/**
 * No vowels, so a code can never spell a word. No lookalikes (0/O, 1/I, 8/B,
 * S), so nobody misreads it from the couch.
 */
export const CODE_ALPHABET = '23456789CDFGHJKLMNPQRTVWXYZ';

/** Four characters: easy to read off a TV and quick to type on a phone. */
export const CODE_LENGTH = 4;

/** Largest supported party; racket sports have two playing seats. */
export const MAX_PLAYERS = 8;
export function playerCapacity(sport) {
  return getSport(sport)?.players.max ?? 0;
}
export const NAME_MAX = 12;

/** One controller can play tennis against the bot. */
export const READY_AT_PLAYERS = 1;
/** The 5, 4, 3, 2, 1 that starts by itself once every player is ready. */
export const COUNTDOWN_SECONDS = 5;
/** How long the tutorial vote stays open. Anyone who hasn't voted by then counts as No. */
export const VOTE_SECONDS = 20;

/** Sports a lobby can be opened for. Art and copy live in client/src/lib/sports.js. */
export const OPEN_SPORTS = ['tennis', 'bowling'];

export function isController(sport, slot) {
  return Number.isInteger(slot) && slot >= 0 && slot < playerCapacity(sport);
}

/**
 * The moves each sport's tutorial teaches, in order, one step per move. A step
 * ends when every player who voted Yes has done its move. A sport with no
 * entry skips the vote and goes straight from the countdown to the game. Art
 * and copy live in client/src/lib/tutorials.js.
 */
export const TUTORIAL_MOVES = {
  tennis: ['forehand', 'backhand', 'serve'],
  bowling: ['aim', 'straight', 'curveRight', 'curveLeft'],
};

export function hasTutorial(sport) {
  return Object.hasOwn(TUTORIAL_MOVES, sport);
}

/**
 * Where a lobby is:
 *
 *   'lobby' -> 'ready' -> (everyone ready) -> 'countdown' -> 'vote' -> 'tutorial' | 'avatars'
 *   'tutorial' -> (every Yes voter did every move) -> 'avatars' -> 'game'
 *
 * Nobody touches the TV: phones press Ready, vote, and do the tutorial moves.
 * A sport without TUTORIAL_MOVES goes from 'countdown' straight to 'game'.
 * Un-readying during the countdown cancels it back to 'ready'. Seat changes
 * before the game reset readiness; an empty P1 seat waits in 'lobby'.
 */
export const PHASES = {
  LOBBY: 'lobby',
  READY: 'ready',
  COUNTDOWN: 'countdown',
  VOTE: 'vote',
  TUTORIAL: 'tutorial',
  AVATARS: 'avatars',
  GAME: 'game',
};

/**
 * Every lobby snapshot below has this shape:
 *
 *   { code, sport, phase, players: [{ slot, name, ready, setup, color, racketColor, ballColor }], countdown,
 *     vote, tutorial, paused, reconnecting: [{ name, msLeft }], setupPending: [name] }
 *
 * Create/join/resume acknowledgements additionally contain a private token
 * and role. Never send those fields in LOBBY_UPDATE or include them in a URL.
 * Bowling snapshots also carry bowlingArena and bowlingArenaLocked.
 *
 * vote is null until the vote opens. While it is open it says who has voted
 * but not what they picked: { msLeft, voted: [slot] }. Once resolved, it
 * reveals every pick: { picks: [{ slot, pick: 'yes' | 'no' | 'none' }] }.
 *
 * tutorial is null except in 'tutorial', where it is
 * { step, moves, learners: [slot], done: [slot] }. moves is the sport's
 * TUTORIAL_MOVES and step indexes it. learners are the players who voted Yes;
 * done is which of them have done the current step's move.
 *
 * ready can only be true in 'ready' and 'countdown'. countdown is null except
 * in 'countdown', where it is { msLeft }: time remaining, not a timestamp, so
 * clock skew between devices doesn't matter.
 */
export const EVENTS = {
  /** TV -> server: open a lobby. Ack: { ok, ...snapshot }. */
  HOST_CREATE: 'host:create',
  PLAYER_START: 'player:start',
  /** Lead phone -> server: { code, generation, arenaId } before starting bowling. */
  PLAYER_ARENA_SET: 'player:arena-set',
  HOST_SWITCH_SPORT: 'host:switch-sport',
  PLAYER_SWITCH_SPORT: 'player:switch-sport',
  PLAYER_AIM: 'player:aim',
  GAME_AIM: 'game:aim',
  INPUT_STATUS: 'input:status',
  PLAYER_ACTION_STATUS: 'player:action-status',
  HOST_CHECKPOINT: 'host:checkpoint',
  HOST_RECOVERY: 'host:recovery',
  HOST_RESTORE: 'host:restore',
  SESSION_RESUME: 'session:resume',
  SESSION_AWAY: 'session:away',
  SESSION_REPLACED: 'session:replaced',
  /** TV -> server: explicitly close the lobby. Refreshes use session recovery. */
  HOST_CLOSE: 'host:close',
  /** TV -> server: current lobby, if this socket hosts it. Ack: { ok, ...snapshot }. */
  LOBBY_GET: 'lobby:get',
  /** Phone -> server: take a seat. Ack: { ok, slot, name, ...snapshot }. */
  PLAYER_JOIN: 'player:join',
  /** TV or P1 -> server: { gameId }. End this match while keeping the lobby and controller setup. */
  HOST_RETURN_TO_LOBBY: 'host:return-to-lobby',
  HOST_RESOLVE_MATCH: 'host:resolve-match',
  PLAYER_RETURN_TO_LOBBY: 'player:return-to-lobby',
  /** Current TV/P1 -> server: { gameId, paused }. Explicit, shared manual pause. */
  HOST_PAUSE: 'host:pause',
  PLAYER_PAUSE: 'player:pause',
  /** Phone -> server: give the seat back. */
  PLAYER_LEAVE: 'player:leave',
  /**
   * Phone -> server: { ready: boolean }. Toggles during the ready check and the
   * countdown. Once everyone is ready, the leader confirms PLAYER_START;
   * un-readying during the countdown cancels it. Ack: { ok }.
   */
  PLAYER_READY: 'player:ready',
  /** Phone -> server: { target: 'player' | 'racket' | 'ball', color } during the avatar screen. */
  PLAYER_COLOR_SET: 'player:color-set',
  /** TV -> server: { slot, target: 'player' | 'racket' | 'ball', color } during the avatar screen. */
  HOST_PLAYER_COLOR_SET: 'host:player-color-set',
  /** Phone -> server: { watch: boolean }. One final vote per player. Ack: { ok }. */
  TUTORIAL_VOTE: 'tutorial:vote',
  /**
   * Phone -> server: { step }. This learner did the move for that step. Repeats
   * and a step that has already ended are harmless. Ack: { ok }.
   */
  TUTORIAL_MOVE: 'tutorial:move',
  /** Controller setup is reported by each phone before it can become ready. */
  PLAYER_SETUP: 'player:setup',
  PLAYER_HANDEDNESS: 'player:handedness',
  /** Current TV or seated phone -> shared TV sound preference for this lobby. */
  SOUND_SET: 'sound:set',
  /** P1 phone -> its TV: validated match options, with an actual game acknowledgement. */
  PLAYER_GAME_COMMAND: 'player:game-command',
  GAME_COMMAND: 'game:command',
  /** TV -> server: applied options, shared back to the phones in lobby snapshots. */
  HOST_GAME_OPTIONS: 'host:game-options',
  /** Joined P1/P2 -> server -> its TV. The server assigns the player number. */
  PLAYER_SWING: 'player:swing',
  GAME_SWING: 'game:swing',
  PLAYER_ROLL: 'player:roll',
  GAME_ROLL: 'game:roll',
  HOST_GAME_STATE: 'host:game-state',
  /** TV -> server -> the contacted player's phone. Transient collision feedback. */
  HOST_GAME_HIT: 'host:game-hit',
  GAME_HIT: 'game:hit',
  HOST_STROKE_RESULT: 'host:stroke-result',
  GAME_STROKE_RESULT: 'game:stroke-result',
  /** Server -> everyone in a lobby: the snapshot. */
  LOBBY_UPDATE: 'lobby:update',
  /** Server -> phones: the TV closed the lobby or its reconnect window expired. */
  ROOM_CLOSED: 'room:closed',
};

export function isSwing(event) {
  return event?.type === 'swing' && typeof event.id === 'string' && event.id.length > 0 &&
    event.id.length <= 100 && ['Forehand', 'Backhand'].includes(event.label) &&
    ['Left', 'Right'].includes(event.hand) &&
    (event.transportWaitMs === undefined || Number.isFinite(event.transportWaitMs) && event.transportWaitMs >= 0 && event.transportWaitMs <= TENNIS_TRANSPORT_WAIT_MS) &&
    (event.power === undefined || (Number.isFinite(event.power) && event.power >= 0 && event.power <= 1)) &&
    ['aim','depth'].every(key => event[key] === undefined || Number.isFinite(event[key]) && Math.abs(event[key]) <= 1) &&
    ['netNormal','swingNormal'].every(key => event[key] === undefined || isNormalVector(event[key]));
}

const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const isIdentifier = value => typeof value === 'string' && value.length > 0 && value.length <= 100;
const optionValidators = {
  assistance: value => ['beginner', 'standard'].includes(value),
  botDifficulty: value => ['beginner', 'standard'].includes(value),
  autoMove: value => typeof value === 'boolean',
  timingAssist: value => typeof value === 'boolean',
  splitView: value => typeof value === 'boolean',
};
const validPractice = practice => isRecord(practice) && typeof practice.active === 'boolean' &&
  ['alternate', 'forehand', 'backhand'].includes(practice.stroke) && ['Right', 'Left'].includes(practice.hand);

/** Commands intentionally expose game settings, never arbitrary methods or DOM selectors. */
export function isGameCommand(event, sport) {
  if (!isRecord(event) || !isIdentifier(event.id) || !isIdentifier(event.gameId)) return false;
  let fields = ['id', 'gameId', 'action'];
  let valid = false;
  if (sport === 'bowling') valid = ['new-match', 'practice-start', 'practice-stop'].includes(event.action);
  else if (sport === 'tennis') {
    if (event.action === 'configure') {
      fields.push('settings');
      valid = isRecord(event.settings) && Object.keys(event.settings).length > 0 &&
        Object.entries(event.settings).every(([key, value]) => Object.hasOwn(optionValidators, key) && optionValidators[key](value));
    } else if (event.action === 'new-match') {
      fields.push('format'); valid = ['full', 'quick'].includes(event.format);
    } else if (event.action === 'practice-start') {
      fields.push('stroke', 'hand');
      valid = ['alternate', 'forehand', 'backhand'].includes(event.stroke) && ['Right', 'Left'].includes(event.hand);
    } else valid = event.action === 'practice-stop';
  }
  return valid && Object.keys(event).every(key => fields.includes(key));
}

/** The host reports actual applied options; phones do not optimistically own simulation state. */
export function isGameOptions(snapshot, sport) {
  if (!isRecord(snapshot) || !isIdentifier(snapshot.gameId) || snapshot.sport !== sport) return false;
  if (sport === 'bowling') return snapshot.practice === undefined || typeof snapshot.practice?.active === 'boolean';

  return sport === 'tennis' && isRecord(snapshot.settings) &&
    Object.entries(optionValidators).every(([key, validate]) => validate(snapshot.settings[key])) &&
    ['full', 'quick'].includes(snapshot.settings.format) &&
    validPractice(snapshot.practice) && typeof snapshot.humanOpponent === 'boolean';
}

/** A new TV sends points and completed sets together; older status-only TVs remain valid. */
function isTennisScore(state) {
  const fields = ['score', 'sets', 'completedSets', 'targetPoints', 'setsToWin'];
  if (fields.every(field => state[field] === undefined)) return true;
  const pair = (value, max) => Array.isArray(value) && value.length === 2 && value.every(n => Number.isSafeInteger(n) && n >= 0 && n <= max);
  if (state.targetPoints !== 7 || state.setsToWin !== 2 || !pair(state.score, 10000) || !pair(state.sets, 2) ||
      !Array.isArray(state.completedSets) || state.completedSets.length > 3) return false;
  const totals = [0, 0];
  for (const set of state.completedSets) {
    if (!isRecord(set) || !pair([set.player1, set.player2], 10000) || totals.includes(2)) return false;
    const high = Math.max(set.player1, set.player2), low = Math.min(set.player1, set.player2);
    if (!(high === 7 && low <= 5 || high > 7 && high - low === 2)) return false;
    totals[set.player1 > set.player2 ? 0 : 1]++;
  }
  if (totals.some((total, index) => total !== state.sets[index])) return false;
  const winner = totals.indexOf(2) + 1;
  if (winner) {
    const final = state.completedSets.at(-1);
    if (state.score[0] !== final.player1 || state.score[1] !== final.player2) return false;
    return state.practice === true ? state.phase !== 'complete' && state.winner === null
      : state.phase === 'complete' && state.winner === winner;
  }
  return state.phase !== 'complete' && (Math.max(...state.score) < 7 || Math.abs(state.score[0] - state.score[1]) < 2);
}

/** TV-published tennis status; scoring/physics remain on the TV. */
export function isTennisState(state) {
  return ['prepare', 'serve', 'rally', 'complete'].includes(state?.phase) &&
    (state.practice === undefined || typeof state.practice === 'boolean') &&
    (state.serveAttempt === undefined || [1, 2].includes(state.serveAttempt)) &&
    [1, 2].includes(state.server) && (state.phase === 'complete'
      ? [1, 2].includes(state.winner) : state.winner === null) && isTennisScore(state);
}

/** Optional final results keep older bowling TVs compatible; names stay in the lobby roster. */
export function isBowlingState(state) {
  if (!isRecord(state) || !['ready', 'rolling', 'complete'].includes(state.phase) ||
      !Number.isInteger(state.frame) || state.frame < 1 || state.frame > 10) return false;
  if (state.phase !== 'complete') {
    return Number.isInteger(state.currentPlayer) && state.currentPlayer >= 1 && state.currentPlayer <= playerCapacity('bowling') &&
      state.winners === undefined && state.winnerScore === undefined;
  }
  if (state.currentPlayer !== null || state.frame !== 10) return false;
  if (state.winners === undefined && state.winnerScore === undefined) return true;
  return Array.isArray(state.winners) && state.winners.length > 0 && state.winners.length <= playerCapacity('bowling') &&
    state.winners.every(player => Number.isInteger(player) && player >= 1 && player <= playerCapacity('bowling')) &&
    new Set(state.winners).size === state.winners.length &&
    Number.isInteger(state.winnerScore) && state.winnerScore >= 0 && state.winnerScore <= 300;
}

export function isStrokeResult(event) {
  return typeof event?.id === 'string' && event.id.length > 0 && event.id.length <= 100 &&
    typeof event.gameId === 'string' && event.gameId.length > 0 && event.gameId.length <= 100 &&
    [1, 2].includes(event.player) && ['hit', 'miss', 'rejected'].includes(event.result) &&
    typeof event.reason === 'string' && event.reason.length <= 160 &&
    (event.receivedToPreparationMs === undefined || (Number.isFinite(event.receivedToPreparationMs) &&
      event.receivedToPreparationMs >= 0 && event.receivedToPreparationMs <= 10000)) &&
    (event.receivedToContactMs === undefined || (event.result === 'hit' &&
      Number.isFinite(event.receivedToContactMs) && event.receivedToContactMs >= 0 && event.receivedToContactMs <= 10000));
}

export function isGameSoundEvent(sport, event) {
  const events = (sport === 'tennis'
    ? ['hit', 'bounce', 'serve', 'point', 'game', 'set', 'match', 'fault', 'let', 'start', 'stop']
    : sport === 'bowling' ? ['release', 'roll', 'roll-end', 'pin', 'gutter', 'strike', 'spare', 'result', 'match', 'start', 'stop'] : []);
  return events.includes(event);
}

export function isRoll(event) {
  return event?.type === 'roll' && typeof event.id === 'string' && event.id.length > 0 &&
    event.id.length <= 100 && Number.isFinite(event.power) && event.power >= 0 && event.power <= 1 &&
    Number.isFinite(event.spin) && Math.abs(event.spin) <= 1 &&
    Number.isFinite(event.aim) && Math.abs(event.aim) <= 1;
}

export function isTennisHit(event) {
  return isGameHit(event, 'tennis');
}

export function isGameHit(event, sport) {
  return OPEN_SPORTS.includes(sport) &&
    (event?.kind === undefined || event.kind === sport) &&
    typeof event?.id === 'string' && event.id.length > 0 && event.id.length <= 100 &&
    typeof event.gameId === 'string' && event.gameId.length > 0 && event.gameId.length <= 100 &&
    Number.isInteger(event.player) && event.player >= 1 && event.player <= playerCapacity(sport);
}

export const ERRORS = {
  NO_ROOM: 'no-room',
  ROOM_FULL: 'room-full',
  BAD_NAME: 'bad-name',
  BAD_VERSION: 'bad-version',
  BAD_SPORT: 'bad-sport',
  SERVER_BUSY: 'server-busy',
  IN_PROGRESS: 'in-progress',
  NOT_PLAYER: 'not-player',
  NO_READY_CHECK: 'no-ready-check',
  BAD_READY: 'bad-ready',
  NOT_HOST: 'not-host',
  NO_VOTE: 'no-vote',
  BAD_VOTE: 'bad-vote',
  ALREADY_VOTED: 'already-voted',
  NO_TUTORIAL: 'no-tutorial',
  NOT_LEARNER: 'not-learner',
  BAD_MOVE: 'bad-move',
  BAD_SESSION: 'bad-session',
  ALREADY_IN_ROOM: 'already-in-room',
  PAUSED: 'paused',
};

/** What a resolved vote shows for each player. */
export const PICKS = {
  YES: 'yes',
  NO: 'no',
  NONE: 'none',
};

export function isRoomCode(value) {
  return (
    typeof value === 'string' &&
    value.length === CODE_LENGTH &&
    [...value].every((character) => CODE_ALPHABET.includes(character))
  );
}

/** Uppercases and drops anything a code can't contain, so typing "k7pm" still works. */
export function normalizeCode(value) {
  return [...String(value ?? '').toUpperCase()]
    .filter((character) => CODE_ALPHABET.includes(character))
    .slice(0, CODE_LENGTH)
    .join('');
}

/**
 * Strips control characters, collapses whitespace and caps the length.
 * Returns '' when nothing usable is left. Counts code points, not UTF-16
 * units, so an emoji is never cut in half.
 */
export function cleanName(value) {
  if (typeof value !== 'string') return '';
  const collapsed = value
    // eslint-disable-next-line no-control-regex -- Names deliberately strip ASCII control characters.
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return [...collapsed].slice(0, NAME_MAX).join('').trim();
}

/** Latest-state streams use server-issued epochs and SI angular velocity. */
export function isInputEnvelope(event) {
  return isRecord(event) && isIdentifier(event.gameId) &&
    Number.isSafeInteger(event.generation) && event.generation >= 0 &&
    Number.isSafeInteger(event.hostEpoch) && event.hostEpoch >= 1 &&
    Number.isSafeInteger(event.seq) && event.seq >= 0;
}
export function isAim(event) {
  return isInputEnvelope(event) && Number.isFinite(event.aim) && Math.abs(event.aim) <= 1 && typeof event.locked === 'boolean';
}
