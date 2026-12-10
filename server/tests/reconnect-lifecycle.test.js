import {beforeEach, afterEach, expect, test, vi} from 'vitest';
import {EVENTS} from '@wee/shared/protocol.js';
const h = vi.hoisted(() => ({
  refs: [],
  states: [],
  effects: [],
  ri: 0,
  si: 0,
  handlers: new Map(),
  request: vi.fn(),
  save: vi.fn(),
  clear: vi.fn(),
}));
vi.mock('react', () => ({
  useRef(value) {
    return (h.refs[h.ri++] ??= {current: value});
  },
  useState(value) {
    const i = h.si++;
    if (!(i in h.states))
      h.states[i] = typeof value === 'function' ? value() : value;
    return [
      h.states[i],
      next => {
        h.states[i] = typeof next === 'function' ? next(h.states[i]) : next;
      },
    ];
  },
  useCallback(fn) {
    return fn;
  },
  useEffect(fn) {
    h.effects.push(fn);
  },
}));
vi.mock('@client/lib/socket.js', () => ({
  request: h.request,
  socket: {
    connected: true,
    on(event, fn) {
      h.handlers.set(event, fn);
    },
    off(event) {
      h.handlers.delete(event);
    },
    emit: vi.fn(),
  },
}));
vi.mock('@client/lib/reconnect.js', () => ({
  loadToken: () => 'private',
  saveToken: h.save,
  clearToken: h.clear,
}));
import {useReconnect} from '@client/lib/useReconnect.js';
import {socket} from '@client/lib/socket.js';
let cleanup;
beforeEach(() => {
  vi.useFakeTimers();
  h.refs = [];
  h.states = [];
  h.effects = [];
  h.handlers.clear();
  vi.clearAllMocks();
  socket.connected = true;
  vi.stubGlobal('window', new EventTarget());
  vi.stubGlobal('document', new EventTarget());
});
afterEach(() => {
  cleanup?.();
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
function render(role = 'player') {
  h.ri = 0;
  h.si = 0;
  return useReconnect(role, 'K7PM');
}
const restored = {
  ok: true,
  code: 'K7PM',
  token: 'private',
  phase: 'game',
  gameId: 'old-game',
};

test.each(['close', 'leave'])(
  'a delayed resume cannot restore gameplay after %s',
  async action => {
    let reply;
    h.request.mockImplementation(event =>
      event === EVENTS.SESSION_RESUME
        ? new Promise(resolve => {
            reply = resolve;
          })
        : Promise.resolve({ok: true}),
    );
    const view = render();
    cleanup = h.effects[0]();
    if (action === 'close') h.handlers.get(EVENTS.ROOM_CLOSED)({code: 'K7PM'});
    else expect(await view.leave()).toBe(true);
    reply(restored);
    await Promise.resolve();
    expect(render().snapshot).toBe(null);
    expect(h.save).not.toHaveBeenCalled();
    if (action === 'leave')
      expect(h.request).toHaveBeenCalledWith(EVENTS.PLAYER_LEAVE, {
        code: 'K7PM',
        token: 'private',
      });
  },
);

test('closing a room during the motion permission sheet invalidates its pending join', () => {
  h.request.mockReturnValue(new Promise(() => {}));
  const view = render();
  cleanup = h.effects[0]();
  const ticket = view.beginJoin();
  h.handlers.get(EVENTS.ROOM_CLOSED)({code: 'K7PM'});
  expect(view.accept(restored, ticket)).toBe(false);
  expect(render().snapshot).toBe(null);
});

test.each([true, false])(
  'leaving is immediate with an unresponsive or offline connection (connected=%s)',
  async connected => {
    h.request.mockReturnValue(new Promise(() => {}));
    const view = render();
    cleanup = h.effects[0]();
    view.accept(restored);
    const ticket = view.beginJoin();
    socket.connected = connected;
    expect(await view.leave()).toBe(true);
    expect(render().snapshot).toBe(null);
    expect(render().reconnecting).toBe(false);
    expect(h.clear).toHaveBeenCalledWith('player', 'K7PM');
    expect(view.accept(restored, ticket)).toBe(false);
    expect(
      h.request.mock.calls.filter(([event]) => event === EVENTS.PLAYER_LEAVE),
    ).toHaveLength(connected ? 1 : 0);
  },
);

test('route unmount without an explicit leave reserves the seat and rejects a delayed resume', async () => {
  let reply;
  h.request.mockReturnValue(
    new Promise(resolve => {
      reply = resolve;
    }),
  );
  const view = render();
  cleanup = h.effects[0]();
  const ticket = view.beginJoin();
  cleanup();
  cleanup = null;
  await vi.advanceTimersByTimeAsync(0);
  expect(socket.emit).toHaveBeenCalledWith(EVENTS.SESSION_AWAY, {code: 'K7PM'});
  expect(h.clear).not.toHaveBeenCalled();
  reply(restored);
  await Promise.resolve();
  expect(view.accept(restored, ticket)).toBe(false);
  expect(h.save).not.toHaveBeenCalled();
});

test.each(['no-room', 'bad-session'])(
  'a %s response clears the saved return shortcut',
  async error => {
    h.request.mockResolvedValue({ok: false, error});
    render();
    cleanup = h.effects[0]();
    await Promise.resolve();
    expect(h.clear).toHaveBeenCalledWith('player', 'K7PM');
    expect(render().snapshot).toBe(null);
    expect(render().reconnecting).toBe(false);
  },
);

test('a saved-room account mismatch stops reconnecting without discarding a valid seat token', async () => {
  h.request.mockResolvedValue({ok: false, error: 'recovery-owner-required'});
  render();
  cleanup = h.effects[0]();
  await Promise.resolve();
  expect(render().reconnecting).toBe(false);
  expect(render().ended).toBe('recovery-owner-required');
  expect(render().snapshot).toBe(null);
  expect(h.clear).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(10000);
  expect(h.request).toHaveBeenCalledTimes(1);
});

test.each(['timeout', 'rate-limited', 'server-shutting-down'])(
  'a transient %s keeps retrying the same seat',
  async error => {
    h.request
      .mockResolvedValueOnce({ok: false, error})
      .mockResolvedValue(restored);
    render();
    cleanup = h.effects[0]();
    await Promise.resolve();
    expect(render().reconnecting).toBe(true);
    await vi.advanceTimersByTimeAsync(2000);
    expect(render().snapshot).toEqual(restored);
    expect(render().reconnecting).toBe(false);
    expect(h.clear).not.toHaveBeenCalled();
  },
);

test('confirmed leave sends player:leave and unmount does not reserve a reconnect seat', async () => {
  h.request.mockResolvedValue({ok: true});
  const view = render();
  cleanup = h.effects[0]();
  view.accept(restored);
  expect(await view.leave()).toBe(true);
  cleanup();
  cleanup = null;
  await vi.advanceTimersByTimeAsync(0);
  expect(h.request).toHaveBeenCalledWith(EVENTS.PLAYER_LEAVE, {
    code: 'K7PM',
    token: 'private',
  });
  expect(socket.emit).not.toHaveBeenCalledWith(
    EVENTS.SESSION_AWAY,
    expect.anything(),
  );
  expect(h.clear).toHaveBeenCalledWith('player', 'K7PM');
});

test('a hidden phone announces its departure immediately and does not resume until visible', async () => {
  h.request.mockResolvedValue(restored);
  const view = render();
  cleanup = h.effects[0]();
  await Promise.resolve();
  view.accept(restored);
  h.request.mockClear();

  document.hidden = true;
  document.dispatchEvent(new Event('visibilitychange'));

  expect(socket.emit).toHaveBeenCalledWith(EVENTS.SESSION_AWAY, {code: 'K7PM'});
  expect(render().reconnecting).toBe(true);
  expect(h.clear).not.toHaveBeenCalled();

  await vi.advanceTimersByTimeAsync(10000);
  expect(h.request).not.toHaveBeenCalled();

  document.hidden = false;
  document.dispatchEvent(new Event('visibilitychange'));
  await Promise.resolve();

  expect(h.request).toHaveBeenCalledWith(
    EVENTS.SESSION_RESUME,
    expect.objectContaining({code: 'K7PM', token: 'private'}),
  );
  expect(render().reconnecting).toBe(false);
});

test('hiding the controller invalidates a pending resume response', async () => {
  let resolveResume;
  h.request.mockReturnValue(
    new Promise(resolve => {
      resolveResume = resolve;
    }),
  );
  render();
  cleanup = h.effects[0]();

  document.hidden = true;
  document.dispatchEvent(new Event('visibilitychange'));
  resolveResume(restored);
  await Promise.resolve();

  expect(render().snapshot).toBe(null);
  expect(render().reconnecting).toBe(true);
  expect(h.save).not.toHaveBeenCalled();
});


test.each(['host', 'player'])('%s uses the same playing colors on old bowling snapshots', async role => {
  h.request.mockResolvedValue({...restored, sport: 'bowling', players: [{slot: 7, name: 'Taylor'}]});
  render(role);
  cleanup = h.effects[0]();
  await Promise.resolve();
  expect(render(role).snapshot.players[0]).toMatchObject({color: '#99602c', ballColor: '#99602c', racketColor: '#99602c'});
  h.handlers.get(EVENTS.LOBBY_UPDATE)({code: 'K7PM', players: [{slot: 7, color: '#012345', ballColor: '#abcdef'}]});
  expect(render(role).snapshot.players[0]).toMatchObject({color: '#012345', ballColor: '#abcdef', racketColor: '#012345'});
});
