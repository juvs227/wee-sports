import {afterEach, beforeEach, expect, test, vi} from 'vitest';
import {BowlingMatch} from '@wee/src/bowling/match';

vi.mock('@wee/src/theme.js', () => ({}));
const runtime = vi.hoisted(() => ({world: null, match: null}));
vi.mock('@wee/src/bowling/World', () => ({BowlingWorld: class {
  constructor(_lane, _players, arenaId) {
    runtime.world = this;
    this.arenaId = arenaId;
    this.rolling = false;
    this.start = vi.fn(); this.stop = vi.fn(); this.dispose = vi.fn(); this.setAim = vi.fn();
    this.setPlayerHandedness = vi.fn();
    this.roll = vi.fn(() => { this.rolling = true; this.onState(this.getState()); return {ok: true}; });
    this.reset = vi.fn(() => {
      runtime.match = new BowlingMatch([{player: 1, name: 'Yit'}]);
      this.rolling = false;
      this.onState(this.getState());
    });
  }
  getState() { return runtime.match.getState(this.rolling); }
}}));

let listeners;
let parent;
let elements;
function node() {
  return {hidden: true, children: [], dataset: {}, style: {setProperty: vi.fn()},
    classList: {toggle: vi.fn()}, setAttribute: vi.fn(),
    append(...children) { this.children.push(...children); },
    replaceChildren(...children) { this.children = children; }};
}
beforeEach(() => {
  vi.resetModules(); vi.clearAllMocks(); vi.useFakeTimers();
  runtime.match = new BowlingMatch([{player: 1, name: 'Yit'}]);
  listeners = new Map(); elements = new Map(); parent = {postMessage: vi.fn()};
  vi.stubGlobal('window', {parent, addEventListener: (kind, callback) => listeners.set(kind, callback),
    removeEventListener: kind => listeners.delete(kind)});
  vi.stubGlobal('location', {origin: 'https://wee.test'});
  vi.stubGlobal('document', {body: node(), createElement: node, querySelector: () => node(),
    getElementById(id) { if (!elements.has(id)) elements.set(id, node()); return elements.get(id); }});
});
afterEach(() => { vi.clearAllTimers(); vi.useRealTimers(); vi.unstubAllGlobals(); });
const receive = (data, source = parent, origin = location.origin) => listeners.get('message')({data, source, origin});
const state = overrides => receive({type: 'wee:lobby-state', sport: 'bowling', paused: false,
  connected: true, playing: true, gameId: 'bowl-one', players: [{slot: 0, name: 'Yit'}], ...overrides});
const command = overrides => receive({type: 'wee:game-command', command: {id: 'cmd-1', gameId: 'bowl-one', action: 'new-match', ...overrides}});
const result = () => parent.postMessage.mock.calls.filter(([message]) => message.type === 'wee:game-command-result').at(-1)?.[0].result;

const aim = overrides => receive({type: 'wee:game-aim', event: {
  gameId: 'bowl-one', generation: 3, hostEpoch: 2, seq: 1,
  player: 1, aim: .173, locked: false, ...overrides,
}});

test('the TV opens the selected arena once per match and preserves it across a reconnect', async () => {
  await import('@wee/src/bowlingMain.ts');
  state({bowlingArena: 'orbit'});
  const orbit = runtime.world;
  expect(orbit.arenaId).toBe('orbit');
  state({bowlingArena: 'orbit', connected: false});
  state({bowlingArena: 'orbit', connected: true});
  expect(runtime.world).toBe(orbit);
  state({gameId: 'next-match', bowlingArena: 'breakwater'});
  expect(orbit.dispose).toHaveBeenCalledOnce();
  expect(runtime.world.arenaId).toBe('breakwater');
  state({gameId: 'legacy-match'});
  expect(runtime.world.arenaId).toBe('clubhouse');
});

test('a continued match restores before its first save and checkpoints each settled delivery', async () => {
  await import('@wee/src/bowlingMain.ts');
  state({paused: true});
  const match = new BowlingMatch([{player: 1, name: 'Yit'}]);
  match.record([7, 10]);
  const payload = {version: 1, boundary: 'settled', match: match.exportCheckpoint()};
  runtime.world.restoreCheckpoint = saved => {
    runtime.match = BowlingMatch.fromCheckpoint(saved.match);
    runtime.world.onState(runtime.world.getState());
    return true;
  };
  runtime.world.exportCheckpoint = () => runtime.world.rolling ? null :
    {...payload, match: runtime.match.exportCheckpoint()};
  const messages = type => parent.postMessage.mock.calls.map(([message]) => message)
    .filter(message => message.type === type);
  receive({type: 'wee:restore-checkpoint', gameId: 'bowl-one', payload});
  expect(messages('wee:restore-checkpoint-result')).toEqual([
    {type: 'wee:restore-checkpoint-result', gameId: 'bowl-one', ok: true},
  ]);
  expect(messages('wee:game-checkpoint')).toHaveLength(0);
  state({paused: false});
  receive({type: 'wee:checkpoint-request', gameId: 'bowl-one'});
  expect(messages('wee:game-checkpoint')).toEqual([{type: 'wee:game-checkpoint', gameId: 'bowl-one',
    sport: 'bowling', rulesVersion: 1, checkpointVersion: 1, payload}]);
  runtime.world.rolling = true;
  runtime.world.onState(runtime.world.getState());
  expect(messages('wee:game-checkpoint')).toHaveLength(1);
  runtime.world.rolling = false;
  runtime.match.record([]);
  runtime.world.onState(runtime.world.getState());
  expect(messages('wee:game-checkpoint')[1].payload.match.deliveries).toEqual([[7, 10], []]);
});

test('current phone aim reaches the TV precisely without rebuilding scorecards per packet', async () => {
  await import('@wee/src/bowlingMain.ts'); state({generation: 3, hostEpoch: 2});
  const getState = vi.spyOn(runtime.world, 'getState');
  aim({}); aim({seq: 2, aim: .179, locked: true});
  expect(runtime.world.setAim.mock.calls).toEqual([[.173], [.179]]);
  expect(getState).not.toHaveBeenCalled();
  aim({seq: 2, aim: -.8}); aim({seq: 0});
  expect(runtime.world.setAim).toHaveBeenCalledTimes(2);
});

test('live player handedness updates reach the bowling world', async () => {
  await import('@wee/src/bowlingMain.ts'); state();
  state({players: [{slot: 0, name: 'Yit', handedness: 'left'}]});
  expect(runtime.world.setPlayerHandedness).toHaveBeenCalledWith(1, 'left');
});

test('stale, wrong-player and inactive aim cannot move the lane guide', async () => {
  await import('@wee/src/bowlingMain.ts'); state({generation: 3, hostEpoch: 2});
  for (const invalid of [{gameId: 'old'}, {generation: 2}, {hostEpoch: 1},
    {player: 2}, {seq: -1}, {seq: 1.5}, {aim: 1.01}, {aim: NaN}, {locked: null}]) aim(invalid);
  state({generation: 3, hostEpoch: 2, paused: true}); aim({});
  state({generation: 3, hostEpoch: 2, connected: false}); aim({});
  state({generation: 3, hostEpoch: 2});
  runtime.world.rolling = true; runtime.world.onState(runtime.world.getState()); aim({});
  expect(runtime.world.setAim).not.toHaveBeenCalled();
  runtime.world.rolling = false; runtime.world.onState(runtime.world.getState());
  aim({seq: 50});
  state({generation: 4, hostEpoch: 3});
  aim({seq: 51});
  aim({generation: 4, hostEpoch: 3, seq: 0, aim: .211});
  expect(runtime.world.setAim.mock.calls).toEqual([[.173], [.211]]);
});

test('phone restart is scoped to the current match and a duplicate cannot restart twice', async () => {
  await import('@wee/src/bowlingMain.ts'); state({});
  expect(document.getElementById('replay').hidden).toBe(true);
  command({});
  expect(runtime.world.reset).toHaveBeenCalledOnce();
  expect(result()).toEqual({ok: true});
  expect(parent.postMessage).toHaveBeenCalledWith({type: 'wee:game-options', sport: 'bowling', gameId: 'bowl-one'}, location.origin);
  command({});
  expect(result()).toMatchObject({ok: false, error: 'duplicate-command'});
  expect(runtime.world.reset).toHaveBeenCalledOnce();
});

test('invalid, stale, paused, rolling and foreign-origin commands cannot reset a match', async () => {
  await import('@wee/src/bowlingMain.ts'); state({});
  command({gameId: 'old-match'}); expect(result().ok).toBe(false);
  command({action: 'close-lobby'}); expect(result().ok).toBe(false);
  state({paused: true}); command({}); expect(result().ok).toBe(false);
  state({paused: false}); runtime.world.rolling = true;
  command({}); expect(result()).toMatchObject({ok: false, error: 'ball-in-play'});
  runtime.world.rolling = false;
  receive({type: 'wee:game-command', command: {id: 'cmd-2', gameId: 'bowl-one', action: 'new-match'}}, {}, location.origin);
  receive({type: 'wee:game-command', command: {id: 'cmd-2', gameId: 'bowl-one', action: 'new-match'}}, parent, 'https://other.test');
  expect(runtime.world.reset).not.toHaveBeenCalled();
});

test('bowling P requests server pause/resume for the current game without resetting or locally resuming', async () => {
  await import('@wee/src/bowlingMain.ts'); parent.postMessage.mockClear();
  const key = overrides => listeners.get('keydown')({ key: 'p', preventDefault: vi.fn(), ...overrides });
  key({}); expect(parent.postMessage).not.toHaveBeenCalled();
  state({}); runtime.world.start.mockClear(); runtime.world.stop.mockClear(); parent.postMessage.mockClear();
  const event = { key: 'p', preventDefault: vi.fn() };
  listeners.get('keydown')(event);
  expect(event.preventDefault).toHaveBeenCalledOnce();
  expect(parent.postMessage).toHaveBeenCalledExactlyOnceWith({ type: 'wee:pause-toggle', gameId: 'bowl-one' }, location.origin);
  expect(runtime.world.stop).not.toHaveBeenCalled();
  for (const ignored of [{ key: 'Escape' }, { repeat: true }, { metaKey: true }, { target: { tagName: 'SELECT' } }]) key(ignored);
  expect(parent.postMessage).toHaveBeenCalledTimes(1);
  state({ paused: true, manuallyPaused: true });
  expect(runtime.world.stop).toHaveBeenCalledOnce();
  expect(document.getElementById('roll-status').textContent).toContain('resume on your phone or TV');
  parent.postMessage.mockClear(); key({ key: 'P' });
  expect(parent.postMessage).toHaveBeenCalledExactlyOnceWith({ type: 'wee:pause-toggle', gameId: 'bowl-one' }, location.origin);
  expect(runtime.world.start).not.toHaveBeenCalled(); expect(runtime.world.reset).not.toHaveBeenCalled();
  listeners.get('pagehide')({ persisted: false });
  expect(listeners.has('keydown')).toBe(false);
});

test('hidden bowling cannot resume or release a ball until pageshow receives a fresh unpaused snapshot', async () => {
  await import('@wee/src/bowlingMain.ts'); state({});
  const roll = () => receive({ type: 'wee:game-roll', event: { id: 'held-roll', gameId: 'bowl-one', player: 1, power: .6, aim: 0, spin: 0 } });
  listeners.get('pagehide')({ persisted: true }); runtime.world.start.mockClear();
  state({}); roll(); command({});
  expect(runtime.world.start).not.toHaveBeenCalled(); expect(runtime.world.roll).not.toHaveBeenCalled();
  expect(runtime.world.reset).not.toHaveBeenCalled(); expect(result()).toEqual({ ok: false, error: 'paused' });
  parent.postMessage.mockClear();
  listeners.get('keydown')({ key: 'p', preventDefault: vi.fn() });
  expect(parent.postMessage).not.toHaveBeenCalled();
  listeners.get('pageshow')({ persisted: true });
  expect(parent.postMessage).toHaveBeenLastCalledWith({ type: 'wee:bridge-ready' }, location.origin);
  roll(); expect(runtime.world.roll).not.toHaveBeenCalled(); expect(runtime.world.start).not.toHaveBeenCalled();
  state({ paused: true, manuallyPaused: true }); roll();
  expect(runtime.world.roll).not.toHaveBeenCalled(); expect(runtime.world.start).not.toHaveBeenCalled();
  state({}); roll();
  expect(runtime.world.start).toHaveBeenCalledOnce(); expect(runtime.world.roll).toHaveBeenCalledOnce();
  expect(runtime.world.reset).not.toHaveBeenCalled();
});

test('bowling stops when a lobby snapshot no longer contains an active game', async () => {
  await import('@wee/src/bowlingMain.ts'); state({}); runtime.world.stop.mockClear();
  state({ gameId: null, playing: false });
  expect(runtime.world.stop).toHaveBeenCalledOnce();
  expect(document.getElementById('roll').disabled).toBe(true);
  parent.postMessage.mockClear();
  listeners.get('keydown')({ key: 'p', preventDefault: vi.fn() });
  expect(parent.postMessage).not.toHaveBeenCalled();
});

test('strike callout expires once and a repeated state does not show it again', async () => {
  await import('@wee/src/bowlingMain.ts'); state({});
  runtime.match.record([]); runtime.world.onState(runtime.world.getState());
  expect(document.getElementById('callout-title').textContent).toBe('Strike!');
  expect(document.getElementById('roll-callout').hidden).toBe(false);
  vi.advanceTimersByTime(2400);
  expect(document.getElementById('roll-callout').hidden).toBe(true);
  runtime.world.onState(runtime.world.getState());
  expect(document.getElementById('roll-callout').hidden).toBe(true);
});

test('pause and starting the next roll clear a spare or strike callout immediately', async () => {
  await import('@wee/src/bowlingMain.ts'); state({});
  runtime.match.record([1, 2]); runtime.world.onState(runtime.world.getState());
  runtime.match.record([]); runtime.world.onState(runtime.world.getState());
  expect(document.getElementById('callout-title').textContent).toBe('Spare!');
  state({paused: true});
  expect(document.getElementById('roll-callout').hidden).toBe(true);
  state({paused: false});
  expect(document.getElementById('roll-callout').hidden).toBe(true);
  runtime.match.record([]); runtime.world.onState(runtime.world.getState());
  expect(document.getElementById('roll-callout').hidden).toBe(false);
  runtime.world.rolling = true; runtime.world.onState(runtime.world.getState());
  expect(document.getElementById('roll-callout').hidden).toBe(true);
});

test('a final fill-ball strike appears before the ranking, then a phone restart clears both', async () => {
  await import('@wee/src/bowlingMain.ts'); state({});
  const counter = document.getElementById('frame-counter');
  expect(counter.hidden).toBe(false);
  for (let roll = 0; roll < 12; roll++) {
    expect(counter.textContent).toBe(`Frame [${Math.min(roll + 1, 10)}/10]`);
    runtime.match.record([]);
    runtime.world.onState(runtime.world.getState());
  }
  expect(counter.textContent).toBe('Frame [10/10]');
  expect(document.getElementById('callout-title').textContent).toBe('Strike!');
  expect(document.getElementById('results').hidden).toBe(true);
  const row = document.getElementById('score-body').children[0];
  expect(row.children[10].children[0].children.map(box => box.textContent)).toEqual(['X', 'X', 'X']);
  expect(row.children[10].children[1].textContent).toBe('300');
  expect(row.children[11].textContent).toBe('300');
  vi.advanceTimersByTime(2400);
  expect(document.getElementById('roll-callout').hidden).toBe(true);
  expect(document.getElementById('results').hidden).toBe(false);
  expect(document.getElementById('result-winner').textContent).toBe('Yit wins!');
  expect(document.getElementById('result-score').textContent).toBe('300 points');
  expect(document.getElementById('replay-prompt').textContent).toBe('Play again? Choose on your phone.');
  expect(parent.postMessage).toHaveBeenCalledWith({type: 'wee:bowling-state', gameId: 'bowl-one',
    phase: 'complete', currentPlayer: null, frame: 10, winners: [1], winnerScore: 300}, location.origin);

  command({});
  expect(result()).toEqual({ok: true});
  expect(document.getElementById('results').hidden).toBe(true);
  expect(document.getElementById('roll-callout').hidden).toBe(true);
  expect(document.getElementById('frame-label').textContent).toBe('Frame 1 / 10 · Ball 1');
  expect(counter.textContent).toBe('Frame [1/10]');
  expect(document.getElementById('score-body').children[0].children[11].textContent).toBe('0');
  expect(document.getElementById('result-winner').textContent).toBe('');
  expect(document.getElementById('ranking').children).toHaveLength(0);
});

test('tied bowling totals name both winners without choosing the first seat', async () => {
  runtime.match = new BowlingMatch([{player: 1, name: 'Yit'}, {player: 2, name: 'Teammate'}]);
  await import('@wee/src/bowlingMain.ts');
  state({players: [{slot: 0, name: 'Yit'}, {slot: 1, name: 'Teammate'}]});
  while (!runtime.match.getState().complete) {
    runtime.match.record([]); runtime.world.onState(runtime.world.getState());
  }
  vi.advanceTimersByTime(2400);
  expect(document.getElementById('results').hidden).toBe(false);
  expect(document.getElementById('result-winner').textContent).toBe('Tied for first!');
  expect(document.getElementById('ranking').children.map(row => row.dataset.winner)).toEqual(['true', 'true']);
  expect(parent.postMessage).toHaveBeenCalledWith({type: 'wee:bowling-state', gameId: 'bowl-one',
    phase: 'complete', currentPlayer: null, frame: 10, winners: [1, 2], winnerScore: 300}, location.origin);
  const rows = document.getElementById('ranking').children;
  runtime.world.onState(runtime.world.getState());
  expect(document.getElementById('ranking').children).toBe(rows);
});
