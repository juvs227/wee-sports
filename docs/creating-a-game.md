# Creating a New Game

A game in Wee Sports has two halves: a **TV page** (the actual game, rendered on the big screen) and a **phone detector** (motion classification on the controller). They are connected by a WebSocket room managed by the server.

This guide walks through building both, modeled after tennis — the simplest complete example.

The lobby React app (`GameFrame.jsx`) loads both pages in iframes and brokers the connection — your game page just sends and listens for `postMessage` events on `window`.

---

## Step 1: Register the sport

Three files need to know your sport exists.

**`shared/sportRegistry.js`** — add an entry:
```js
mysport: {
  id: 'mysport',
  name: 'My Sport',
  players: { min: 1, max: 2 },
  soloModes: [],
  input: 'swing',          // tells the bridge to route swing inputs
  rulesVersion: 1,
  checkpointVersion: null,
  controllerVersion: 1,
  controllerCapabilities: [],
  entry: '/mysport.html',  // your TV page
}
```

**`shared/protocol.js`** — add to `OPEN_SPORTS`:
```js
export const OPEN_SPORTS = ['tennis', 'bowling', 'mysport'];
```

**`client/src/components/GameFrame.jsx`** — the bridge hardcodes a few sport checks (swing routing, state publishing). Search for `sport === 'tennis'` — you'll need to extend those conditions to include your sport. For a swing-based game, the most important one is the swing admission gate around line 213.

---

## Step 2: Build the TV game page

Create `mysport.html` at the repo root (same level as `game.html`). This is your game — whatever you want to render.

The bridge communicates with it via `postMessage`. Your page needs to handle this minimal protocol:

### Tell the bridge you're ready
```js
// Post this once your page has initialised, so the bridge starts
// sending you lobby state and routing inputs.
window.parent.postMessage({ type: 'wee:bridge-ready' }, window.location.origin);
```

### Listen for lobby state
```js
window.addEventListener('message', event => {
  if (event.origin !== window.location.origin) return;
  const data = event.data;

  if (data?.type === 'wee:lobby-state') {
    // data.playing   — true when a match is in progress
    // data.paused    — true when the lobby has paused the game
    // data.players   — array of connected players
    // data.gameId    — unique id for this match
    // data.sport     — 'mysport'
  }
});
```

### Receive swings

Swings arrive as `wee:player-swing` after the bridge validates and admits them:
```js
  if (data?.type === 'wee:player-swing') {
    const { label, hand, power, player } = data.event;
    // label: 'Forehand' | 'Backhand'
    // power: 0–1
    // player: which player number swung
    // Run your game logic here.
  }
```

Acknowledge each swing so the phone gets its delivery confirmation:
```js
    window.parent.postMessage({
      type: 'wee:swing-ack',
      gameId: data.event.gameId,
      result: { ok: true, id: data.event.id },
    }, window.location.origin);
```

That's the minimum. Tennis also uses `wee:tennis-state` to push match phase back to the phone (so the controller UI shows "Your serve" etc.), but you don't need that to start.

---

## Step 3: Write a phone detector

The detector lives in `src/controller/`. It receives calibrated sensor samples from the Motion SDK and calls `emit(struct)` when it recognises a gesture. For a swing-based game, `createAccelerationSwingStream` does the heavy lifting.

```js
// src/controller/mysportDetector.js
import { createAccelerationSwingStream } from './swingStream.js';
import { tennisPower } from './tennisPower.js';

export function createMySportDetector({ hand = 'Right', sensitivity = 1 } = {}) {
  const stream = createAccelerationSwingStream(hand);

  return {
    push(sample, emit) {
      stream.push(sample);
      for (const swing of stream.analyze()) {
        if (!swing.early && !swing.complete) continue;
        if (swing.label === 'Unknown') continue;
        emit({
          label: swing.label,                                     // 'Forehand' | 'Backhand'
          power: tennisPower(swing.peakRotation) * sensitivity,   // 0–1
        });
      }
    },
  };
}
```

**How the stream works:** `createAccelerationSwingStream` accumulates samples while linear acceleration is above 25 m/s², then classifies when it drops. It reads rotation at the peak acceleration sample to determine Forehand vs Backhand, and tracks the max rotation speed across the window to give you `peakRotation` for power. See `src/controller/swingStream.js` for details.

---

## Step 4: Wire it into main.js

`src/controller/main.js` is the phone controller page. It already handles both tennis and bowling — you add a branch for your sport.

**1. Import your detector** at the top:
```js
import { createMySportDetector } from './mysportDetector.js';
```

**2. Add a sport flag** near the existing `bowling` flag (line ~32):
```js
const bowling = query.get('sport') === 'bowling';
const mySport = query.get('sport') === 'mysport';
```

**3. Instantiate your detector** in `startMotion()` (line ~881):
```js
if (mySport) {
  motionDetector = createMySportDetector({ sensitivity: motionSensitivity });
} else if (bowling) {
  motionDetector = createBowlingDetector({ sensitivity: motionSensitivity });
} else {
  motionDetector = createTennisDetector({ ... });
}
sdk.setDetector(motionDetector);
sdk.resume();
sdkActive = true;
```

**4. Handle what the detector emits** in `handleEmit()` (line ~200):
```js
function handleEmit(struct) {
  if (mySport) {
    send(struct.label, struct.power);
    return;
  }
  // existing bowling / tennis branches below
}
```

`send()` already exists — it calls `connection.sendSwing(label, hand, power, placement)` which puts the swing on the WebSocket. Your TV game receives it as `wee:player-swing`.

---

## What you're not responsible for

The SDK and bridge handle everything below your code:

- Sensor permission, bias calibration, screen orientation — **Motion SDK**
- WebSocket room, player seats, reconnection, deduplication — **server + bridge**
- Lobby UI, player names, ready states, sport switching — **GameFrame / lobby React app**
- Controller HTML, settings panel, strength tuning — **main.js** (already there)

Your two files are `mysportDetector.js` and `mysport.html`. Everything else is plumbing that already exists.
