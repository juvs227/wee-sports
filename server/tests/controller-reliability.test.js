import {afterEach, expect, test, vi} from 'vitest';
import {createControllerSetupRelay} from '@client/lib/controllerSetupRelay.js';
import {createWebMotionAdapter} from '@wee/src/controller/webMotionAdapter.js';
import {createMotionSDK} from '@wee/src/controller/motionSDK.js';

afterEach(() => vi.useRealTimers());

test('switching back to motion reconfirms fresh readings and leaves tuning samples local', async () => {
  vi.useFakeTimers();
  const permission = vi.fn(async () => 'granted');
  const target = Object.assign(new EventTarget(), {document: new EventTarget(), isSecureContext: true,
    DeviceMotionEvent: {requestPermission: permission}});
  const onReady = vi.fn(), onSample = vi.fn(), detector = {push: vi.fn()};
  const sdk = createMotionSDK({target, onReady, onSample, detector});
  const readings = () => {
    for (let i = 0; i < 16; i++) {
      vi.advanceTimersByTime(16);
      target.dispatchEvent(Object.assign(new Event('devicemotion'), {
        rotationRate: {alpha: 0, beta: 0, gamma: 0}, accelerationIncludingGravity: {x: 0, y: 0, z: 9.8},
      }));
    }
  };
  try {
    await sdk.start({reusePermission: true});
    readings();
    expect(permission).not.toHaveBeenCalled();
    expect(onReady).toHaveBeenCalledTimes(1);
    sdk.stop();
    sdk.pause();
    detector.push.mockClear();
    onSample.mockClear();
    await sdk.start();
    readings();
    expect(permission).toHaveBeenCalledTimes(1);
    expect(onReady).toHaveBeenCalledTimes(2);
    expect(onSample).toHaveBeenCalled();
    expect(detector.push).not.toHaveBeenCalled();
    sdk.resume();
    readings();
    expect(detector.push).toHaveBeenCalled();
  } finally {
    sdk.dispose();
  }
});
function relayFixture() {
  vi.useFakeTimers();
  const request = vi.fn(async () => ({ok: true}));
  let visible = true;
  const relay = createControllerSetupRelay({request, visible: () => visible});
  return {relay, request, hide: () => {visible = false; relay.flush();}};
}

test('brief visible sensor gaps never revoke the acknowledged room setup', async () => {
  const f = relayFixture();
  await f.relay.submit('motion');
  const gap = f.relay.submit(null);
  await vi.advanceTimersByTimeAsync(400);
  expect(f.request.mock.calls).toEqual([['motion']]);
  await f.relay.submit('motion');
  expect(await gap).toEqual({ok: false, error: 'setup-superseded'});
  await vi.advanceTimersByTimeAsync(2000);
  expect(f.request.mock.calls).toEqual([['motion'], ['motion']]);
});

test('sustained silence revokes setup; initial setup and true background never wait', async () => {
  const f = relayFixture();
  await f.relay.submit(null);
  expect(f.request).toHaveBeenLastCalledWith(null);
  await f.relay.submit('motion');
  const silence = f.relay.submit(null);
  await vi.advanceTimersByTimeAsync(1500);
  expect(await silence).toEqual({ok: true});
  expect(f.request).toHaveBeenLastCalledWith(null);
  await f.relay.submit('motion');
  const background = f.relay.submit(null);
  f.hide();
  expect(await background).toEqual({ok: true});
  expect(f.request).toHaveBeenLastCalledWith(null);
});

test('iframe background/reset signals bypass grace and a departed bridge cannot revoke the next seat', async () => {
  const f = relayFixture();
  await f.relay.submit('motion');
  await f.relay.submit(null, {immediate: true});
  expect(f.request).toHaveBeenLastCalledWith(null);
  await f.relay.submit('motion');
  const stale = f.relay.submit(null);
  f.relay.reset();
  expect((await stale).error).toBe('setup-superseded');
  await vi.advanceTimersByTimeAsync(2000);
  expect(f.request.mock.calls).toEqual([['motion'], [null], ['motion']]);
});

test('scroll, blur, resize and redundant pageshow/visibility events do not reset a live sensor stream', async () => {
  const target = new EventTarget(), document = new EventTarget();
  Object.assign(target, {isSecureContext: true, DeviceMotionEvent: {}, screen: {orientation: {angle: 0}}});
  document.hidden = false;
  const onSample = vi.fn(), onReset = vi.fn();
  const adapter = createWebMotionAdapter({target, document, onSample, onReset});
  await adapter.start();
  for (const kind of ['scroll', 'blur', 'resize', 'pageshow']) target.dispatchEvent(new Event(kind));
  document.dispatchEvent(new Event('visibilitychange'));
  target.dispatchEvent(Object.assign(new Event('devicemotion'), {rotationRate: {alpha: 3, beta: 0, gamma: 0}}));
  expect(onSample).toHaveBeenCalledTimes(1);
  expect(onReset).not.toHaveBeenCalled();
  target.dispatchEvent(new Event('pagehide'));
  expect(onReset).toHaveBeenLastCalledWith('pagehide');
  target.dispatchEvent(new Event('pageshow'));
  expect(onReset).toHaveBeenLastCalledWith('pageshow');
  adapter.dispose();
});
