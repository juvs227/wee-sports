# Tennis response and strength

## November 2 branch integration: transport and stale input

This follow-up did not reproduce a progressively slower third hit. It did find
two delivery risks: lobby swings had no current-game identifier, and normal
Socket.IO emission could buffer input despite a comment saying otherwise.
An initial attempt to reject every busy transport immediately also dropped a
healthy polling stroke while a routine TV status broadcast occupied its response.
That behavior is covered by the new transport regression and was corrected.

Lobby tennis input now carries the server's current game ID through phone,
server and TV. Each sending hop permits one stroke to wait for transport
writability for at most **80 ms**, allowing a normal polling handoff. An already
writable connection has no intentional wait. A longer stall or additional waiting
stroke receives an explicit `network-busy` result, shown on the phone. Settings,
readiness and other reliable commands retain their ordinary delivery path.

The phone-to-server and server-to-TV waits are separate: congestion can add up to
**160 ms of permitted local waiting** across both hops. A late timer does not
extend the send deadline, although a blocked event loop can delay the rejection.
After emission, swings use volatile delivery with no automatic retry. Before
forwarding a waiting stroke, the server rechecks current phone/TV ownership and
the game; pause, resume or Play again during that wait cancels the old input.
The bridge likewise invalidates pending waits on its lifecycle changes, rejects
old game messages and ignores acknowledgements belonging to a replacement game.
Standalone prototype clients retain their legacy swing shape.

Validation on this Mac used real Socket.IO clients and the lobby server, with
104 strokes per transport at 250 ms intervals, across multiple heartbeats and
with concurrent TV status broadcasts. These are **local delivery acknowledgement
round trips**, excluding sensor recognition, browser rendering and racket contact.

| Transport | Delivered exactly once | Median | p95 | Third / last stroke |
| --- | --- | --- | --- | --- |
| WebSocket | 104 / 104 | 1.90 ms | 2.73 ms | 2.01 / 1.86 ms |
| HTTP polling | 104 / 104 | 12.38 ms | 16.82 ms | 9.54 / 15.46 ms |

Additional regressions cover persistent congestion without replay, bounded pending
input without bursts, pause/resume and same-ID replay during a wait, replacement
phone/TV sessions, old game input/late replies, timeout cleanup, and the phone's
manual-pause cue without recalibration. Physics, motion thresholds, power mapping,
scoring and contact assistance are unchanged by this transport update.

This is not a zero-latency guarantee or a physical phone measurement. Packets
already accepted by a network transport can still arrive late, including within
the same game; the wait deadline is not an end-to-end packet-age limit. Real
Wi-Fi, phone sensor cadence, device load and hosted-server distance still need
the stage measurements described below. A delivery acknowledgement means the
TV received the stroke, not that it hit the ball.

References: Socket.IO documents [offline buffering](https://socket.io/docs/v4/client-offline-behavior/),
[volatile events](https://socket.io/docs/v4/emitting-events/#volatile-events),
and [acknowledgement timeouts](https://socket.io/docs/v4/emitting-events/#with-timeout).

## November 2 follow-up: repeated returns

The reported third-hit slowdown was not consistently reproduced in local tests.
There was a measurable source of repeated work in the TV's assistance search:
every swept contact prediction cloned bounds, matrices and vectors. A single
stroke can run hundreds of these predictions. The sweep now reuses private
scratch values while performing the same contact calculation; it never changes
the caller's racket bounds, transforms or ball positions.

An instrumented replay with the shipped player/racket models, 24 alternating
returns, a 300 ms input lead and 120 Hz steps measured **67,544 → 1,054 clone calls**
inside assistance (98.4% fewer). Instrumented assistance CPU time totaled about
**32.8 → 12.7 ms across all 24 returns** on this Mac. The probe wrapped
`assistedStartTime` using `performance.now()` and counted Vector3/Matrix4/Box3
clone calls only while that function ran. This is a local allocation/CPU
comparison, not a measurement of phone-to-screen latency or proof of the exact
third-hit cause. Timings vary with hardware and instrumentation.

The permanent actual-model regression now checks 24 consecutive returns with
both hands/strokes, then one missed ball awarding one point. A separate 120-case
rotated/scaled sweep test alternates hits, misses and singular transforms and
verifies inputs remain untouched. Controller replay of 50 identical strokes did
not show growing recognition time; maps, listeners and audio voices were checked
for accumulation. Motion classification, physics, hitbox sizes and power mapping
remain unchanged. Use the stage measurements below when testing on a real phone
to distinguish recognition, delivery and contact timing.

Measurement reference: [MDN high precision timing](https://developer.mozilla.org/en-US/docs/Web/API/Performance_API/High_precision_timing).

## What was delaying a hit

The existing path is phone sensors → local classification → parent page → Node
relay → TV page → tennis animation/contact. Fast mode previously required a
peak of 800 degrees/second and waited for motion to fall below half that peak
for 40 ms. Gentler recognized swings waited for full completion. Messages carried
only stroke direction and hand, so tennis did not know how strongly you swung.

## Focused changes

- Fast mode keeps the team's direction rules and strength floor. It confirms
  after a sustained decline below 72% of peak, with at least 40 ms since peak,
  24 degrees of travel and sustained motion evidence. A single sharp jolt or
  small grip adjustment cannot trigger a completed stroke. Gentle fast strokes
  require observed stillness first so returning the phone does not send a second
  shot. Follow-through suppression and sensor-gap handling remain in place.
- Calibrated peak rotation maps smoothly to a bounded strength input. This is a
  game control, not a force measurement. Power saturates at 1200 degrees/second;
  swinging harder adds nothing. The phone briefly shows Gentle/Medium/Strong.
- Strength makes a small change to target flight time (54–66 ticks around the
  previous 60-tick baseline). The existing trajectory solver still checks net
  clearance and landing area and can choose a slower safe arc. Court targets,
  gravity, bounce response, contact hitboxes and scoring are preserved. Buttons,
  bots and old clients retain the previous medium-strength default.
- A phone serve skips the opening 20% of the animation. It still needs
  actual racket contact; no hit is awarded just for detecting motion.
- Solo play opens with a full-width view from behind your player. Two human seats
  share the TV in split screen. The standalone game offers an optional bot view
  under **Play options & practice**.
- Socket.IO tries WebSocket first with polling fallback. Controller help shows
  acknowledgement round-trip timing, measured on one clock. It excludes motion
  recognition and does **not** measure time to visible ball contact; standalone
  prototype timing reaches only the server, while lobby timing includes TV
  delivery acknowledgement.

## Your manual test

Restart your existing session yourself with `npm run dev`, then use the new QR.
The secure session rebuilds its pages; refreshing an old built session alone
will not apply code changes. Keep Response on **Fast confirmation** and the
return-motion filter enabled.

1. Calibrate, start solo tennis and try relaxed deliberate swings from rest.
2. Compare gentle and stronger strokes. Tiny grip changes should do nothing;
   returning the phone should not create another stroke.
3. Try both forehand and backhand. Vibration should follow real contact only.
4. If it still feels late, open Settings → Motion settings / Controller help and
   capture the recognition and delivery numbers, plus the phone/browser used.
   Large delivery time points toward the network; fast delivery with late contact
   points toward timing/rendering and needs a different fix.

The team's five saved recordings retain all 19 expected stroke labels and peaks.
Offline replay recognizes them 17–134 ms earlier after peak than the previous
fast mode. These are detector measurements, not live network or device results.
Those detector measurements were collected offline. They do not measure live
phone, network or hosted-deployment latency.

See [Railway setup](railway.md) for permanent hosting.

## Making an accepted stroke reach the ball

The latest contact review found missed returns after a stroke had already arrived
at the TV. A queued stroke could start when its nominal strike-plane timer fired,
even though assisted foot movement had not yet brought the authored racket path
within reach. Left-handed inputs could also use an offset cached for the other
stroke animation. A slightly late input could lose timing assistance just after
the ball crossed that single cached plane, despite another part of the racket
path still being able to meet it.

The TV now keeps early inputs for up to **650 ms in Standard / 750 ms in Beginner**.
A queued animation starts when the actual authored path predicts reachable
contact; otherwise it briefly retries while movement catches up, within that
bounded window. Its offsets match the selected hand and stroke. Incoming balls
slightly past the nominal plane can still use the full-path timing check. Inputs
are cleared at point changes and pause, and no input can replay into a later shot.

The collision check still requires the real moving racket and ball to intersect.
There is no guaranteed-hit award, ball teleport or larger hitbox. Forehand and
backhand classification, authored animations, power mapping and court rules are
retained. Cached matrix decomposition reduces repeated work in the collision
prediction path; this targets local processing rather than internet delay.
Actual-model regressions cover both hands, earlier/later arrivals and authored
contacts. The stage measurements below distinguish these local timing problems
from slow motion recognition or network delivery during a physical phone test.

## Separate response measurements

**Controller settings → Response timing** keeps up to 40 recent valid samples
per stage and shows median/p95, rather than mixing different delays into one number:

- **Motion confirmation:** detected motion start to the phone's accepted stroke.
  This includes the deliberate gesture itself; it is not network latency.
- **Delivery acknowledgement round trip:** phone send to acknowledgement. In a
  homepage lobby this includes TV delivery acknowledgement; in standalone mode it
  reaches the relay server only. It does not wait for a racket hit.
- **TV arrival to contact:** time from the TV accepting that input to its actual
  racket contact. Successful contacts only; available through the homepage lobby.

Each stage uses one local monotonic clock. The values are not synchronized
one-way measurements and must not be added to claim total motion-to-screen latency.
Contact results carry a swing ID, game ID and player seat. The server only routes
a result from the current TV for a recent input to that input's phone. Paused,
disconnected, duplicate, wrong-game and expired results do not update the metrics.
These diagnostic messages are optional and are never required to finish a swing.

The latest result distinguishes hit, miss or rejected input and includes the
TV's reason. Brief miss guidance appears on the clean play screen; the detailed
measurements stay in settings. See [the complete upgrade guide](tennis-upgrade.md)
for practice, match options, serving rules and sound activation.

## Comfortable-swing rehearsal

After still calibration, tennis offers **Tune comfortable swings**. It is optional;
**Skip for now** retains the existing power curve and does not block readiness.
The same card is available under **Controller settings**. Hold the phone upright
in the chosen playing hand, make three relaxed forehands and then three backhands,
and pause at rest between them. The controller stays awake during this step when
the browser supports it.

Rehearsal uses the team's existing completed-stroke classifier in a separate
stream. Unknown, early, simple-mode, duplicated, unusually large, incomplete or
wrong-step strokes do not train it. It does not send practice swings to the TV.
The phone temporarily clears its ready setup while rehearsing, which pauses an
active match; cancelling, finishing or timing out restores the calibrated setup.
Disconnected, hidden or stale-sensor sessions cancel incomplete rehearsal data.

Three consistent recognized peaks for each stroke produce a median-based power
multiplier, bounded to 0.75–1.75. The existing smooth 0.2–1 power curve still clips
at its endpoints. Recognition thresholds, the team's forehand/backhand rules and
return-motion suppression are unchanged. This is a comfortable game-power scale,
not a physical force measurement or automatic classifier retraining.

The profile stays in this browser's recent setup cache for this site. Changing the playing
hand, starting a new full calibration or selecting **Use default strength** clears
it. Reloading can restore it after fresh sensor verification (below). A failed retuning leaves an existing
valid profile unchanged; only six accepted, sufficiently consistent strokes can
replace it. No profile is inferred from ordinary match play.

The grip instruction follows the [W3C Device Orientation and Motion specification](https://www.w3.org/TR/orientation-event/):
motion coordinates belong to the physical device; rotating the displayed page
does not automatically rotate those axes. This feature intentionally does not
remap the team's gyro axes based on screen orientation.

Offline checks cover profile bounds, monotonic power, rejected/duplicate samples,
timeouts, real sensor-to-rehearsal flow, isolated practice input, cancellation and
reset behavior. The five team recordings still retain all 19 expected labels.
Comfort and perceived power across different real phones remain a manual test.

## Reusing phone setup between games

Rematches and temporary reconnects already kept calibration in memory. Reloading
the controller, rejoining a lobby or changing sports used to recreate that memory
and force a full calibration. The phone now keeps its last verified gyro bias,
playing hand and optional comfortable-power profile in `localStorage` for up to
two hours. A QR opened in a new tab of the same browser and origin can reuse it.
It carries the current calibration/classifier version and contains only the
coarse offset/profile values, not motion recordings. If persistent storage is
blocked, it falls back to `sessionStorage` for the current tab.

A saved entry alone never makes a controller ready. If the browser still grants
motion access, fresh finite readings start a short **Checking motion** step:
500 ms of continuous stillness, at least ten samples and no sensor gaps. The
measured offset must remain close to the saved one. Once checked, the controller
restores the chosen hand and power profile and publishes its ready setup.
Changed sensor zero instead triggers the normal longer calibration and clears
the old power tuning. Moving, missing, stale or hidden-page readings cannot pass.

If the browser requires permission again, **Resume motion** requests it from the
tap and performs that same fresh-data check. It does not repeat the full setup
unless readings have changed. **Calibrate again** remains available in controller
settings. Changing the hand before verification discards the unverified profile;
changing it after verification retains the hand-independent gyro bias and resets
the stroke-specific power tuning.

Permission prompts are tied to the latest setup choice. Choosing buttons,
changing hands, hiding/leaving the page or starting a newer request cancels the
older request's setup action; a late permission result cannot switch the phone
back to motion or replace the newer choice.

Using a different secure origin (for example a new temporary tunnel URL), another
browser, an expired/version-mismatched entry or disabled storage may require full
setup again. With session-only fallback, closing the tab loses its saved setup.
The game continues to work when both storage options are unavailable. This uses
[same-origin local storage](https://developer.mozilla.org/en-US/docs/Web/API/Window/localStorage)
with [same-tab session storage](https://developer.mozilla.org/en-US/docs/Web/API/Window/sessionStorage)
as fallback, and respects [motion permission's user-gesture requirement](https://developer.mozilla.org/en-US/docs/Web/API/DeviceMotionEvent/requestPermission_static).

Offline regressions cover reload and a new same-origin controller tab without a
second permission request when actual readings are available; denied permission/no sensors; profile expiry/version and
hand mismatch; changed bias; moving/hidden samples; and storage failures. Live
permission persistence varies by phone/browser and still needs the device check.
