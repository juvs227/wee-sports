import {afterEach, beforeEach, expect, test, vi} from 'vitest';
import {EVENTS, PHASES} from '@wee/shared/protocol.js';

const h = vi.hoisted(() => ({effects: [], refs: [], states: [], ri: 0, si: 0, request: vi.fn(async () => ({ok: true}))}));
vi.mock('react', async () => ({...(await vi.importActual('react')),
  useRef(value) {return h.refs[h.ri++] ??= {current: value};},
  useState(value) {const i = h.si++; if (!(i in h.states)) h.states[i] = value;
    return [h.states[i], next => {h.states[i] = typeof next === 'function' ? next(h.states[i]) : next;}];},
  useEffect(effect, deps) {h.effects.push({effect, deps});},
}));
vi.mock('@client/lib/socket.js', () => ({request: h.request}));
vi.mock('@client/lib/useCountdown.js', () => ({useCountdown: () => 5}));
import {PhoneReady} from '@client/components/PhoneReady.jsx';
import {ArenaPicker, ArenaPreview} from '@client/components/Arena.jsx';
import {TvReady} from '@client/components/TvReady.jsx';
import {PhonePlayerColors} from '@client/components/PhonePlayerColors.jsx';

beforeEach(() => {
  h.effects = []; h.refs = []; h.states = []; h.request.mockReset(); h.request.mockResolvedValue({ok: true});
  vi.stubGlobal('React', {createElement: (type, props, ...children) => ({type, props: props ?? {}, children})});
});
afterEach(() => vi.unstubAllGlobals());
const text = node => Array.isArray(node) ? node.map(text).join('') : node && typeof node === 'object' ? text(node.children) : typeof node === 'string' ? node : '';
const nodes = node => Array.isArray(node) ? node.flatMap(nodes) : node && typeof node === 'object' ? [node, ...nodes(node.children)] : [];
const lobby = (extra = {}) => ({code: 'ABCD', phase: PHASES.READY, sport: 'bowling', gameId: null,
  leaderSlot: 0, canStart: true, players: [{slot: 0, name: 'Sam', setup: 'motion', ready: false}], ...extra});
function mount(initial = {}) {
  let props = {lobby: lobby(), slot: 0, ...initial}, previous = [], cleanups = [], tree;
  function render(changes = {}) {
    props = {...props, ...changes}; h.ri = 0; h.si = 0; h.effects = [];
    tree = PhoneReady(props);
    h.effects.forEach(({effect, deps}, index) => {
      if (!previous[index] || deps.some((dep, i) => !Object.is(dep, previous[index].deps[i]))) {
        cleanups[index]?.(); cleanups[index] = effect();
      }
    });
    previous = h.effects;
  }
  render();
  return {render, component: type => nodes(tree).find(node => node.type === type),
    button(label) {return nodes(tree).find(node => node.type === 'button' && text(node) === label);}, text: () => text(tree)};
}

test.each(['motion', 'buttons'])('accepted %s setup gets ready without an extra tap or starting the match', setup => {
  mount({lobby: lobby({players: [{slot: 0, name: 'Sam', setup, ready: false}]})});
  expect(h.request).toHaveBeenCalledExactlyOnceWith(EVENTS.PLAYER_READY, {ready: true, skipTutorial: true, phase: PHASES.READY, gameId: null});
});

test.each([{setup: null}, {ready: true}, {disabled: true}, {phase: PHASES.AVATARS}, {phase: PHASES.RULES}, {phase: PHASES.COUNTDOWN}, {phase: PHASES.GAME}])(
  'automatic readiness respects setup and lifecycle: %j', ({setup = 'motion', ready = false, phase = PHASES.READY, disabled = false}) => {
    mount({disabled, lobby: lobby({phase, players: [{slot: 0, setup, ready}]})});
    expect(h.request).not.toHaveBeenCalled();
  });

test('the current leader explicitly starts a ready roster and duplicate taps are coalesced', async () => {
  const f = mount({lobby: lobby({players: [{slot: 0, name: 'Sam', setup: 'buttons', ready: true}]})});
  expect(h.request).not.toHaveBeenCalled();
  let finish;
  h.request.mockImplementationOnce(() => new Promise(resolve => {finish = resolve;}));
  f.button('Start game').props.onClick(); f.render();
  expect(h.request).not.toHaveBeenCalled();
  const action = f.button('Start now').props.onClick;
  const first = action(); action();
  expect(h.request).toHaveBeenCalledExactlyOnceWith(EVENTS.PLAYER_START, {color: '#3b82f6'});
  finish({ok: true}); await first;
});

test('guests wait for the current leader; incomplete setup cannot start a game', async () => {
  const players = [{slot: 0, name: 'Sam', ready: true, setup: 'buttons'}, {slot: 1, name: 'Ari', ready: true, setup: 'buttons'}];
  const f = mount({slot: 1, lobby: lobby({players})});
  expect(f.button('Start game')).toBeUndefined();
  expect(f.text()).toContain('Sam starts the game.');
  f.render({slot: 0, lobby: lobby({players, canStart: false})});
  expect(f.button('Start game').props.disabled).toBe(true);
  await f.button('Start game').props.onClick();
  expect(h.request).not.toHaveBeenCalled();
});

test('returning from a match restores readiness and waits for a new explicit Start', async () => {
  const playing = lobby({phase: PHASES.GAME, gameId: 'finished', players: [{slot: 0, setup: 'motion', ready: true}]});
  const f = mount({lobby: playing});
  f.render({lobby: lobby()});
  expect(h.request).toHaveBeenCalledExactlyOnceWith(EVENTS.PLAYER_READY, {ready: true, skipTutorial: true, phase: PHASES.READY, gameId: null});
  f.render({lobby: lobby({players: [{slot: 0, setup: 'motion', ready: true}]})});
  f.button('Start game').props.onClick(); f.render();
  await f.button('Start now').props.onClick();
  expect(h.request).toHaveBeenLastCalledWith(EVENTS.PLAYER_START, {color: '#3b82f6'});
});

test('a stale Start reply cannot put an error on the returned lobby', async () => {
  const ready = lobby({players: [{slot: 0, setup: 'buttons', ready: true}]});
  const f = mount({lobby: ready});
  let finish;
  h.request.mockImplementationOnce(() => new Promise(resolve => {finish = resolve;}));
  f.button('Start game').props.onClick(); f.render();
  const first = f.button('Start now').props.onClick();
  f.render({lobby: {...ready, phase: PHASES.AVATARS, gameId: 'next'}});
  f.render({lobby: {...ready, canStart: false}});
  finish({ok: false, error: 'timeout'}); await first; f.render();
  expect(f.text()).not.toContain("Couldn't reach");
});

test('cancelling or changing the roster invalidates a start confirmation', async () => {
  const ready=lobby({players:[{slot:0,name:'Sam',setup:'buttons',ready:true}]});
  const f=mount({lobby:ready});
  f.button('Start game').props.onClick();f.render();
  f.button('Keep waiting').props.onClick();f.render();
  await f.button('Start now').props.onClick();
  expect(h.request).not.toHaveBeenCalled();
  f.button('Start game').props.onClick();f.render();
  f.render({lobby:{...ready,players:[...ready.players,{slot:1,name:'Ari',setup:'buttons',ready:true}]}});
  await f.button('Start now').props.onClick();
  expect(h.request).not.toHaveBeenCalled();
  f.render();f.button('Start game').props.onClick();f.render();
  await f.button('Start now').props.onClick();
  expect(h.request).toHaveBeenCalledExactlyOnceWith(EVENTS.PLAYER_START, {color: '#3b82f6'});
});

const venueCases = [
  {sport: 'tennis', field: 'tennisArena', initial: 'park', pick: 'skyline', other: 'citrus', pickName: 'Skyline Rally'},
  {sport: 'bowling', field: 'bowlingArena', initial: 'breakwater', pick: 'orbit', other: 'clubhouse', pickName: 'Orbit Bowl'},
];

test.each(venueCases)('$sport leader chooses an arena before Start, and an arena change invalidates confirmation', async ({sport, field, initial, pick, other}) => {
  const ready = lobby({players: [{slot: 0, name: 'Sam', ready: true, setup: 'buttons'}],
    sport, inputGeneration: 12, [field]: initial});
  const f = mount({lobby: ready});
  const change = sport === 'bowling' ? 'Change lane' : 'Change court';
  expect(f.component(ArenaPicker)).toBeUndefined();
  expect(f.component(ArenaPreview).props.selected).toBe(initial);
  f.button(change).props.onClick(); f.render();
  const picker = f.component(ArenaPicker);
  expect(picker.props.sport).toBe(sport);
  expect(picker.props.selected).toBe(initial);
  let finish;
  h.request.mockImplementationOnce(() => new Promise(resolve => {finish = resolve;}));
  const selection = picker.props.onSelect(pick);
  picker.props.onSelect(other);
  f.render();
  expect(f.component(ArenaPicker).props.selected).toBe(pick);
  expect(f.button('Start game').props.disabled).toBe(true);
  expect(h.request).toHaveBeenCalledExactlyOnceWith(EVENTS.PLAYER_ARENA_SET,
    {code: ready.code, arenaId: pick, generation: 12});
  finish({ok: true}); await selection;
  f.render();
  expect(f.component(ArenaPicker).props.selected).toBe(pick);
  expect(f.button('Start game').props.disabled).toBe(true);
  f.render({lobby: {...ready, [field]: pick}});
  f.render();
  expect(f.component(ArenaPicker).props.selected).toBe(pick);
  f.button('Done').props.onClick(); f.render();
  expect(f.component(ArenaPicker)).toBeUndefined();
  expect(f.component(ArenaPreview).props.selected).toBe(pick);
  expect(f.button('Start game').props.disabled).toBe(false);
  f.button('Start game').props.onClick(); f.render();
  f.render({lobby: ready});
  await f.button('Start now').props.onClick();
  expect(h.request).toHaveBeenCalledTimes(1);
});

test('a rejected arena choice restores the room selection and a late reply cannot affect a new lobby', async () => {
  const ready = lobby({players: [{slot: 0, name: 'Sam', ready: true, setup: 'buttons'}], bowlingArena: 'clubhouse'});
  const f = mount({lobby: ready});
  f.button('Change lane').props.onClick(); f.render();
  h.request.mockResolvedValueOnce({ok: false, error: 'timeout'});
  await f.component(ArenaPicker).props.onSelect('orbit');
  f.render();
  expect(f.component(ArenaPicker).props.selected).toBe('clubhouse');
  expect(f.text()).toContain("Couldn't reach");
  expect(f.button('Start game').props.disabled).toBe(false);

  let finish;
  h.request.mockImplementationOnce(() => new Promise(resolve => {finish = resolve;}));
  const oldRequest = f.component(ArenaPicker).props.onSelect('orbit');
  f.render({lobby: {...ready, bowlingArena: 'orbit'}});
  expect(f.button('Start game').props.disabled).toBe(true);
  f.render({lobby: {...ready, code: 'EFGH', bowlingArena: 'breakwater'}});
  expect(f.component(ArenaPicker)).toBeUndefined();
  expect(f.component(ArenaPreview).props.selected).toBe('breakwater');
  f.button('Change lane').props.onClick(); f.render();
  finish({ok: true}); await oldRequest; f.render();
  expect(f.component(ArenaPicker).props.selected).toBe('breakwater');
  expect(f.button('Start game').props.disabled).toBe(false);
});

test.each(venueCases)('$sport guests and resumed matches show a read-only arena after controller setup', ({sport, field, pick}) => {
  const players = [0, 1].map(slot => ({slot, ready: true, setup: 'buttons'}));
  const ready = lobby({sport, players, [field]: pick});
  const f = mount({lobby: ready, slot: 1});
  expect(f.component(ArenaPicker)).toBeUndefined();
  expect(f.component(ArenaPreview).props).toMatchObject({sport, selected: pick});
  expect(f.button(sport === 'bowling' ? 'Change lane' : 'Change court')).toBeUndefined();
  f.render({slot: 0, lobby: {...ready, resumeGame: {gameId: 'saved'}, [field + 'Locked']: true}});
  expect(f.component(ArenaPicker)).toBeUndefined();
  expect(f.component(ArenaPreview).props.selected).toBe(pick);
  expect(f.button('Start game')).toBeUndefined();
  f.render({lobby: {...ready, players: [{slot: 0, setup: null}]}});
  expect(f.component(ArenaPicker)).toBeUndefined();
  expect(f.component(ArenaPreview)).toBeUndefined();
});

test.each(venueCases)('$sport TV preview uses the selected arena image from the lobby snapshot', ({sport, field, initial, pick, pickName}) => {
  const preview = fields => {
    const ready = TvReady({lobby: lobby({sport, ...fields})});
    return nodes(ready).find(node => node.type === ArenaPreview);
  };
  expect(preview({}).props.selected).toBe(initial);
  const selected = preview({[field]: pick});
  const figure = ArenaPreview(selected.props);
  expect(text(figure)).toContain(pickName);
  expect(nodes(figure).find(node => node.type === 'img').props.src).toBe(`/assets/${sport}-arenas/${pick}.webp`);
});

test.each(venueCases)('$sport player setup shows the personal preview and sends sport-specific colors', async ({sport}) => {
  const seat = {slot: 0, name: 'Sam', setup: 'buttons', color: '#112233', racketColor: '#aabbcc', ballColor: '#556677'};
  const f = mount({lobby: lobby({sport, phase: PHASES.AVATARS, players: [seat]})});
  f.render();
  expect(f.component(ArenaPreview)).toBeUndefined();
  expect(f.component(ArenaPicker)).toBeUndefined();
  const colors = f.component(PhonePlayerColors);
  const gear = sport === 'bowling' ? 'ball' : 'racket';
  expect(colors.props.playerColor).toBe(seat.color);
  expect(colors.props.gearColor).toBe(seat[gear + 'Color']);
  await colors.props.onChange(gear, '#9784f1');
  f.render();
  expect(h.request).toHaveBeenCalledExactlyOnceWith(EVENTS.PLAYER_COLOR_SET, {target: gear, color: '#9784f1'});
  expect(f.component(PhonePlayerColors).props.gearColor).toBe('#9784f1');
});

test.each([true, false])('closing the picker during a save keeps Start synchronized (accepted=%s)', async accepted => {
  const ready = lobby({bowlingArena: 'breakwater', players: [{slot: 0, ready: true, setup: 'buttons'}]});
  const f = mount({lobby: ready});
  f.button('Change lane').props.onClick(); f.render();
  let finish;
  h.request.mockImplementationOnce(() => new Promise(resolve => {finish = resolve;}));
  const save = f.component(ArenaPicker).props.onSelect('orbit');
  f.render();
  f.button('Done').props.onClick(); f.render();
  expect(f.component(ArenaPicker)).toBeUndefined();
  expect(f.button('Start game').props.disabled).toBe(true);
  finish(accepted ? {ok: true} : {ok: false, error: 'timeout'});
  await save; f.render();
  if (accepted) {
    expect(f.button('Start game').props.disabled).toBe(true);
    f.render({lobby: {...ready, bowlingArena: 'orbit'}});
    f.render();
  } else {
    expect(f.text()).toContain("Couldn't reach");
  }
  expect(f.component(ArenaPreview).props.selected).toBe(accepted ? 'orbit' : 'breakwater');
  expect(f.button('Start game').props.disabled).toBe(false);
});
