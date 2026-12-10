/** Phone ready screen for controller setup, avatar selection, and game start. */
import { useEffect, useRef, useState } from 'react';
import { EVENTS, PHASES, isController } from '@wee/shared/protocol.js';
import { errorText } from '../lib/errors.js';
import { request } from '../lib/socket.js';
import { useCountdown } from '../lib/useCountdown.js';
import { startConfirmationKey } from '../../../shared/startConfirmation.js';
import { sportName } from '../lib/sports.js';
import { SPORT_ARENAS } from '../../../shared/sportArenas.js';
import { ArenaPicker, ArenaPreview, PhoneScreenTitle } from './Arena.jsx';
import { PhonePlayerColors } from './PhonePlayerColors.jsx';
import './PhoneReady.css';

export function PhoneReady({ lobby, slot, disabled = false }) {
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const [playerColor, setPlayerColor] = useState('#3b82f6');
  const [objectColor, setObjectColor] = useState('#ffffff');
  const [arenaChange, setArenaChange] = useState(null);
  const [arenaError, setArenaError] = useState(null);
  const [chooserScope, setChooserScope] = useState(null);
  const chooser = useRef(null);
  const pending = useRef(false);
  const dialog = useRef(null);
  const [confirmation, setConfirmation] = useState(null);
  const confirmationKey = disabled ? null : startConfirmationKey(lobby);
  const current = useRef(null);
  const boundary = `${lobby.code}:${lobby.sport}:${lobby.gameId}:${lobby.phase}:${lobby.inputGeneration ?? 0}:${slot}:${lobby.leaderSlot}`;
  if (current.current?.key !== boundary) current.current = { key: boundary };
  const pendingArena = arenaChange?.scope === current.current ? arenaChange : null;

  const counting = lobby.phase === PHASES.COUNTDOWN;
  const secondsLeft = useCountdown(counting && !disabled ? lobby.countdown?.msLeft : null);
  const ownSeat = lobby.players.find(player => player.slot === slot);
  const ready = ownSeat?.ready === true;
  const needsSetup = isController(lobby.sport, slot) && !ownSeat?.setup;
  const leaderSlot = lobby.leaderSlot ?? 0;
  const leader = lobby.players.find(player => player.slot === leaderSlot);
  const isLeader = slot === leaderSlot;
  const count = lobby.players.length;
  const readyCount = lobby.players.filter(player => player.ready).length;
  const supportsColorPicker = lobby.sport === 'tennis' || lobby.sport === 'bowling';
  const objectColorField = lobby.sport === 'bowling' ? 'ballColor' : 'racketColor';
  const arenas = SPORT_ARENAS[lobby.sport];
  const selectedArena = arenas && (lobby[arenas.field] ?? arenas.defaultId);
  const arenaSetup = Boolean(arenas) && lobby.phase === PHASES.READY;
  const canChooseArena = arenaSetup && isLeader && !needsSetup && !lobby.resumeGame && !lobby[arenas.lockedField];

  const venue = lobby.sport === 'bowling' ? 'lane' : 'court';
  const choosing = Boolean(canChooseArena && !disabled && chooserScope === current.current);

  useEffect(() => {
    if (choosing && !chooser.current?.open) chooser.current?.showModal();
  }, [choosing]);

  function closeChooser() {
    chooser.current?.close();
    setChooserScope(null);
  }

  useEffect(() => {
    if (confirmation && confirmation === confirmationKey && isLeader) dialog.current?.showModal();
    else { dialog.current?.close(); setConfirmation(null); }
  }, [confirmation, confirmationKey, isLeader]);

  useEffect(() => {
    if (ownSeat?.color) setPlayerColor(ownSeat.color);
    const savedObjectColor = ownSeat?.[objectColorField] ?? ownSeat?.color;
    if (savedObjectColor) setObjectColor(savedObjectColor);
  }, [ownSeat?.color, ownSeat?.[objectColorField], objectColorField]);

  useEffect(() => {
    setError(null);
    setSending(false);
    setArenaChange(null);
    setArenaError(null);
    setChooserScope(null);
    pending.current = false;
  }, [boundary]);

  useEffect(() => {
    if (pendingArena?.accepted && selectedArena === pendingArena.id) {
      pending.current = false;
      setArenaChange(null);
    }
  }, [pendingArena, selectedArena]);

  useEffect(() => {
    if (lobby.phase !== PHASES.READY || ready || needsSetup || disabled) return;
    let live = true;
    request(EVENTS.PLAYER_READY, { ready: true, skipTutorial: true, phase: PHASES.READY, gameId: lobby.gameId }).then(result => {
      if (live && !result?.ok) setError(result?.error ?? 'disconnected');
    });
    return () => { live = false; };
  }, [lobby.code, lobby.sport, lobby.gameId, lobby.inputGeneration, lobby.phase, slot, ready, needsSetup, disabled, attempt]);

  async function start() {
    if (pending.current || disabled || !isLeader || !lobby.canStart || counting || !confirmation || confirmation !== confirmationKey) return;
    setConfirmation(null);
    dialog.current?.close();
    const scope = current.current;
    pending.current = true;
    setSending(true);
    setError(null);
    const result = await request(EVENTS.PLAYER_START, { color: playerColor });
    if (current.current !== scope) return;
    pending.current = false;
    setSending(false);
    if (!result?.ok) setError(result?.error ?? 'disconnected');
  }

  async function changeColor(target, nextColor) {
    if (sending || disabled || lobby.phase !== PHASES.AVATARS) return;
    const scope = current.current;
    setError(null);
    if (target === 'player') setPlayerColor(nextColor);
    else setObjectColor(nextColor);
    const result = await request(EVENTS.PLAYER_COLOR_SET, { target, color: nextColor });
    if (current.current !== scope || result?.ok) return;
    const rollback = target === 'player' ? ownSeat.color : ownSeat[objectColorField] ?? ownSeat.color;
    const setColor = target === 'player' ? setPlayerColor : setObjectColor;
    if (rollback) setColor(color => color === nextColor ? rollback : color);
    setError(result?.error ?? 'disconnected');
  }

  async function chooseArena(arenaId) {
    if (!canChooseArena || disabled || pending.current || arenaId === selectedArena) return;
    const scope = current.current;
    pending.current = true;
    setArenaChange({id: arenaId, scope, accepted: false});
    setArenaError(null);
    const result = await request(EVENTS.PLAYER_ARENA_SET, {
      arenaId, code: lobby.code, generation: lobby.inputGeneration,
    });
    if (current.current !== scope) return;
    if (result?.ok) {
      // The radio stays selected until the shared room snapshot catches up.
      setArenaChange({id: arenaId, scope, accepted: true});
    } else {
      pending.current = false;
      setArenaChange(null);
      setArenaError(result?.error ?? 'disconnected');
    }
  }

  async function setAvatarReady(nextReady) {
    if (sending || disabled || needsSetup) return;
    setSending(true);
    setError(null);
    const scope = current.current;
    const result = await request(EVENTS.PLAYER_READY, { ready: nextReady, phase: PHASES.AVATARS, gameId: lobby.gameId });
    if (current.current !== scope) return;
    setSending(false);
    if (!result?.ok) setError(result?.error ?? 'disconnected');
  }

  const arenaAlert = canChooseArena && arenaError && <p className="alert" role="alert">
    {arenaError === 'wrong-generation' ? 'The lobby changed. Choose again.' : errorText(arenaError)}
  </p>;
  if (counting) return <section className="phone-countdown">
    <h1 className="phone-screen-title" role="timer">{disabled ? 'Countdown paused' : secondsLeft > 0 ? `Starting in ${secondsLeft}…` : 'Go!'}</h1>
  </section>;

  if (lobby.phase === PHASES.AVATARS) return <section className="phone-stage phone-stage--player">
    <PhoneScreenTitle sport={lobby.sport}>Your player</PhoneScreenTitle>
    {supportsColorPicker && ownSeat && <PhonePlayerColors seat={ownSeat} sport={lobby.sport} playerColor={playerColor}
      gearColor={objectColor} onChange={changeColor} disabled={disabled || sending || needsSetup} />}
    <div className="phone-stage__footer">
      {error && <p className="alert" role="alert">{errorText(error)}</p>}
      <p className="phone-stage__hint" role="status">{readyCount}/{count} ready</p>
      <button type="button" className={`btn ${ready ? 'btn--ghost' : 'btn--primary'} phone-stage__action`}
        aria-pressed={ready} disabled={sending || disabled || needsSetup} onClick={() => setAvatarReady(!ready)}>
        {ready ? 'Ready ✓ (tap to undo)' : 'Ready'}
      </button>
    </div>
  </section>;

  return <section className="phone-stage phone-stage--lobby">
    <PhoneScreenTitle sport={lobby.sport}>{sportName(lobby.sport)} lobby</PhoneScreenTitle>
    {arenaSetup && !needsSetup && <div className="phone-venue" data-can-change={canChooseArena}>
      <ArenaPreview sport={lobby.sport} selected={selectedArena} />
      {canChooseArena && <button type="button" className="btn btn--ghost phone-venue__change" disabled={disabled || sending}
        aria-haspopup="dialog" onClick={() => setChooserScope(current.current)}>Change {venue}</button>}
    </div>}
    {choosing && <dialog className="arena-sheet" ref={chooser} aria-labelledby="arena-sheet-title" onCancel={closeChooser}>
      <div className="arena-sheet__page">
        <div className="arena-sheet__nav">
          <button type="button" className="btn btn--ghost arena-sheet__back" aria-label="Back to lobby" onClick={closeChooser} autoFocus>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="m12 5-7 7 7 7M5 12h15" />
            </svg>
          </button>
          <span>Room {lobby.code}</span>
        </div>
        <PhoneScreenTitle sport={lobby.sport} id="arena-sheet-title">Choose a {venue}</PhoneScreenTitle>
        <ArenaPicker sport={lobby.sport} selected={pendingArena?.id ?? selectedArena} onSelect={chooseArena}
          disabled={disabled || sending} saving={Boolean(pendingArena)} />
        <div className="phone-stage__footer">
          {arenaAlert}
          <p className="phone-stage__hint" role="status">{pendingArena ? 'Saving…' : 'Selection appears on the TV.'}</p>
          <button className="btn btn--primary phone-stage__action" type="button" onClick={closeChooser}>Done</button>
        </div>
      </div>
    </dialog>}
    <section className="lobby-players" aria-label="Players">
      <h2>Players</h2>
      <ul className="lobby-players__list" data-compact={count > 3}>
        {lobby.players.map(player => {
          const away = lobby.reconnecting?.some(member => member.role === 'player' && member.name === player.name);
          const connected = !away && (player.setup || !isController(lobby.sport, player.slot));
          return <li key={player.slot} className="lobby-player">
            <span className="seat__badge" data-slot={player.slot} style={{'--player': `var(--p${player.slot + 1})`}}>P{player.slot + 1}</span>
            <span className="lobby-player__name">{player.name}{player.slot === slot ? ' (you)' : ''}</span>
            <span className="lobby-player__status" data-connected={Boolean(connected)}>
              {away ? 'Reconnecting' : connected ? 'Connected' : 'Setting up'}
            </span>
          </li>;
        })}
      </ul>
    </section>
    <div className="phone-stage__footer">
      {!choosing && arenaAlert}
      {error && <p className="alert" role="alert">{errorText(error)}</p>}
      {error && !ready && <button type="button" className="btn btn--ghost" disabled={disabled || sending}
        onClick={() => { setError(null); setAttempt(value => value + 1); }}>Try again</button>}
      {lobby.resumeGame ? <p className="phone-stage__hint" role="status">Choose Continue game or New game on the TV.</p>
        : !isLeader ? <p className="phone-stage__hint" role="status">{leader?.name || 'The first player'} starts the game.</p>
          : !lobby.canStart ? <p className="phone-stage__hint" role="status">Waiting for controllers…</p> : null}
      {isLeader && !lobby.resumeGame && <button type="button" className="btn btn--primary phone-stage__action"
        disabled={disabled || sending || Boolean(pendingArena) || !lobby.canStart} onClick={() => {
          if (!pending.current) setConfirmation(confirmationKey);
        }}>{sending ? 'Starting…' : 'Start game'}</button>}
    </div>
    <dialog ref={dialog} className="phone-start-confirm" aria-labelledby="phone-start-title" onCancel={() => setConfirmation(null)}>
      <h2 id="phone-start-title">Start {sportName(lobby.sport)}?</h2>
      <p>{count === 1 ? 'Solo play' : `${count} players`} · Everyone ready?</p>
      <button type="button" className="btn btn--primary" disabled={sending || !confirmationKey} onClick={start}>Start now</button>
      <button type="button" className="btn btn--ghost" onClick={() => setConfirmation(null)} autoFocus>Keep waiting</button>
    </dialog>
  </section>;
}
