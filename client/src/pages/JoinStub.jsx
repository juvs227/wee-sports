import {PhoneSession} from '../components/PhoneSession.jsx';
import {RoomScanner} from '../components/RoomScanner.jsx';
import {createControllerCapabilities} from '../../../shared/controllerCapabilities.js';
/** Browser phone entry, reconnecting seat and active controller shell. */

import {useCallback, useEffect, useState} from 'react';
import {Link, useNavigate, useSearchParams} from 'react-router-dom';
import {
  CODE_LENGTH,
  EVENTS,
  NAME_MAX,
  PROTOCOL_VERSION,
  cleanName,
  isRoomCode,
  normalizeCode,
} from '@wee/shared/protocol.js';
import {errorText} from '../lib/errors.js';
import {request} from '../lib/socket.js';
import {useReconnect} from '../lib/useReconnect.js';
import {ReconnectNotice} from '../components/ReconnectNotice.jsx';
import {usePhoneLink} from '../lib/usePhoneLink.js';
import {ThemeToggle} from '../components/ThemeToggle.jsx';
import {
  requestControllerIntent,
  rememberControllerIntent,
  rememberedControllerIntent,
} from '../lib/controllerStart.js';

const NAME_KEY = 'wee:name';

/** Remembering the last name is a convenience; storage can be blocked, so it may fail. */
function loadName() {
  try {
    return localStorage.getItem(NAME_KEY) ?? '';
  } catch {
    return '';
  }
}

function saveName(name) {
  try {
    localStorage.setItem(NAME_KEY, name);
  } catch {
    // Private mode or blocked storage; the name just isn't remembered.
  }
}

export default function JoinStub() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const linkedCode = normalizeCode(params.get('code'));
  const [code, setCode] = useState(linkedCode);
  useEffect(() => {
    setCode(linkedCode);
  }, [linkedCode]);
  const [name, setName] = useState(loadName);
  const [controllerIntent, setControllerIntent] = useState(
    rememberedControllerIntent,
  );
  const prefersTouch = false;
  const controllerMode = useCallback(mode => {
    const intent = {
      mode,
      permission: mode === 'motion' ? 'granted' : 'unavailable',
    };
    rememberControllerIntent(intent);
    setControllerIntent(previous =>
      previous?.mode === mode ? previous : intent,
    );
  }, []);
  const {
    url: secureUrl,
    loading: phoneLinkLoading,
    status: phoneLinkStatus,
  } = usePhoneLink(code);
  const needsSecurePage = window.location.protocol === 'http:';
  const openingSecurePage =
    needsSecurePage &&
    (phoneLinkLoading ||
      Boolean(secureUrl) ||
      ['connecting', 'reconnecting'].includes(phoneLinkStatus));
  useEffect(() => {
    // React Router can arrive here without an HTTP request, so server redirects
    // alone cannot recover a phone that joined from an old LAN homepage.
    if (needsSecurePage && !phoneLinkLoading && secureUrl)
      window.location.replace(secureUrl);
  }, [needsSecurePage, phoneLinkLoading, secureUrl]);
  const {
    snapshot: seat,
    reconnecting,
    ended,
    storageWarning,
    accept,
    beginJoin,
    leave: leaveSession,
  } = useReconnect('player', code);
  useEffect(() => {
    if (ended === 'ended')
      navigate('/home', {
        replace: true,
        state: {controllerNotice: 'Room closed. Scan the TV to play again.'},
      });
  }, [ended, navigate]);
  const [error, setError] = useState(null);
  const [joining, setJoining] = useState(false);
  const canJoin =
    !openingSecurePage &&
    isRoomCode(code) &&
    Boolean(cleanName(name)) &&
    !joining;

  async function join(event) {
    event.preventDefault();
    if (!canJoin) return;
    setJoining(true);
    setError(null);
    const joinOperation = beginJoin();
    // Start the browser permission prompt directly on this tap, before joining.
    const permission =
      controllerIntent?.mode === 'touch' || prefersTouch
        ? Promise.resolve({mode: 'touch', permission: 'unavailable'})
        : requestControllerIntent();
    const playerName = cleanName(name);
    const [result, intent] = await Promise.all([
      request(EVENTS.PLAYER_JOIN, {
        v: PROTOCOL_VERSION,
        code,
        name: playerName,
        capabilities: createControllerCapabilities({
          motion: typeof DeviceMotionEvent !== 'undefined',
          orientation: typeof DeviceOrientationEvent !== 'undefined',
          haptics: typeof navigator.vibrate === 'function',
        }),
      }),
      permission,
    ]);
    setJoining(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    saveName(playerName);
    rememberControllerIntent(intent);
    setControllerIntent(intent);
    if (!accept(result, joinOperation)) return;
    setParams(
      {code, ...(params.get('diagnostics') === '1' ? {diagnostics: '1'} : {})},
      {replace: true},
    );
  }

  async function leave() {
    if (!(await leaveSession())) return false;
    navigate('/home', {
      replace: true,
      state: {controllerNotice: 'You left the room.'},
    });
    return true;
  }

  if (openingSecurePage)
    return (
      <main className="stub">
        <p className="eyebrow">Wee Sports · phone controller</p>
        <h1>Opening your controller…</h1>
        <p className="stub__muted" role="status">
          Connecting your phone for motion play.
        </p>
        <Link className="btn btn--ghost" to="/home">
          Go home
        </Link>
      </main>
    );

  if (seat) {
    return <PhoneSession key={seat.code} lobby={seat} reconnecting={reconnecting}
      storageWarning={storageWarning} error={error} controllerIntent={controllerIntent}
      onControllerMode={controllerMode} onLeave={leave} onScanLeave={leaveSession} />;
  }

  if (reconnecting)
    return <ReconnectNotice reconnecting homeHref="/home" onLeave={leave} />;

  return (
    <main className="stub phone-join">
      <div className="session-heading">
        <p className="eyebrow">Wee Sports · phone controller</p>
        <ThemeToggle />
      </div>
      <h1>
        Pick up.
        <br />
        Play.
      </h1>
      {ended ? (
        <p className="alert" role="alert">
          {ended === 'replaced'
            ? 'This controller is active in another tab. Continue there or reload this page.'
            : ended === 'expired'
              ? 'Your reconnect window expired. Join again if the lobby is still open.'
              : ended === 'recovery-owner-required'
                ? 'Sign in to the profile that saved this game, then return here to reconnect.'
                : 'This game has ended. Check the TV for a new lobby.'}
        </p>
      ) : null}
      <p className="stub__muted">
        Your phone is the controller. Watch the TV and swing.
      </p>

      {error ? (
        <p className="alert" role="alert">
          {errorText(error)}
        </p>
      ) : null}

      {!isRoomCode(code) ? <RoomScanner /> : null}
      <form onSubmit={join} noValidate>
        {!isRoomCode(normalizeCode(params.get('code'))) ? (
          <div className="field">
            <label htmlFor="join-code">Lobby code</label>
            <input
              id="join-code"
              className="code-input"
              value={code}
              onChange={event => setCode(normalizeCode(event.target.value))}
              placeholder="K7PM"
              maxLength={CODE_LENGTH}
              size={CODE_LENGTH}
              autoCapitalize="characters"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
            />
          </div>
        ) : (
          <p className="phone-join__code">Game {code}</p>
        )}
        <div className="field phone-join__name">
          <label htmlFor="join-name">Your playing name</label>
          <input
            id="join-name"
            className="text-input"
            value={name}
            onChange={event => setName(event.target.value)}
            maxLength={NAME_MAX}
            autoComplete="nickname"
            enterKeyHint="go"
            placeholder="Your name"
            required
          />
        </div>
        <div className="stub__actions">
          <button
            type="submit"
            className="btn btn--primary"
            disabled={!canJoin}
          >
            {joining ? 'Connecting…' : 'Play'}
          </button>
          <Link
            className="btn btn--ghost"
            to="/home"
            onClick={() => {
              if (joining) void leaveSession();
            }}
          >
            Go home
          </Link>
        </div>
      </form>
      <p className="phone-join__hint">
        Allow motion if asked. Touch controls work too.
      </p>
    </main>
  );
}
