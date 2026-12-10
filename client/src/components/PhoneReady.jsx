/** Phone ready screen for controller setup, avatar selection, and game start. */
import { useEffect, useRef, useState } from 'react';
import { EVENTS, PHASES, isController } from '@wee/shared/protocol.js';
import { errorText } from '../lib/errors.js';
import { request } from '../lib/socket.js';
import { useCountdown } from '../lib/useCountdown.js';
import { startConfirmationKey } from '../../../shared/startConfirmation.js';
import { sportName } from '../lib/sports.js';
import { SPORT_ARENAS } from '../../../shared/sportArenas.js';
import { ArenaPicker, ArenaPreview } from './Arena.jsx';

export function PhoneReady({ lobby, slot, disabled = false }) {
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const [playerColor, setPlayerColor] = useState('#3b82f6');
  const [objectColor, setObjectColor] = useState('#ffffff');
  const [arenaChange, setArenaChange] = useState(null);
  const [arenaError, setArenaError] = useState(null);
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
  const objectTarget = lobby.sport === 'bowling' ? 'ball' : 'racket';
  const objectColorField = lobby.sport === 'bowling' ? 'ballColor' : 'racketColor';
  const defaultObjectColor = playerColor;
  const arenas = SPORT_ARENAS[lobby.sport];
  const selectedArena = arenas && (lobby[arenas.field] ?? arenas.defaultId);
  const arenaSetup = Boolean(arenas) && lobby.phase === PHASES.READY;
  const canChooseArena = arenaSetup && isLeader && !needsSetup && !lobby.resumeGame && !lobby[arenas.lockedField];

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

  async function changeColor(target, event) {
    const nextColor = event.target.value;
    if (target === 'player') setPlayerColor(nextColor);
    else setObjectColor(nextColor);
    const result = await request(EVENTS.PLAYER_COLOR_SET, { target, color: nextColor });
    if (!result?.ok) setError(result?.error ?? 'disconnected');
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

  return <section className={`phone-ready${arenaSetup ? ' phone-ready--arena' : ''}`}>
    {supportsColorPicker && ownSeat && !arenaSetup ? (
      <div className="seat" style={{ justifyContent: 'center', marginBottom: '1rem' }}>
        <span className="seat__badge" data-slot={ownSeat.slot}>P{ownSeat.slot + 1}</span>
        <span>{ownSeat.name}</span>
      </div>
    ) : null}
    {lobby.phase === PHASES.AVATARS && supportsColorPicker ? (
      <div className="phone-ready__color-picker">
        <label htmlFor="phone-player-color">Choose player color</label>
        <input id="phone-player-color" type="color" value={playerColor}
          onChange={event => changeColor('player', event)}
          aria-label="Choose player color" disabled={disabled || sending} />
        <label htmlFor={`phone-${objectTarget}-color`}>
          Choose {objectTarget === 'ball' ? 'ball' : 'racket'} color
        </label>
        <input id={`phone-${objectTarget}-color`} type="color" value={objectColor || defaultObjectColor}
          onChange={event => changeColor(objectTarget, event)}
          aria-label={`Choose ${objectTarget} color`} disabled={disabled || sending} />
        <p>Pick both colors before pressing Ready. The TV preview updates as you choose.</p>
      </div>
    ) : null}
    {counting ? <h2 className="phone-ready__title" role="timer">{disabled ? 'Countdown paused' : secondsLeft > 0 ? `Starting in ${secondsLeft}…` : 'Go!'}</h2> : null}
    {lobby.phase === PHASES.AVATARS ? (
      <>
        <p className="phone-ready__count" aria-live="polite">{readyCount}/{count} ready</p>
        <button type="button" className={`btn ${ready ? 'btn--ghost' : 'btn--primary'} phone-ready__btn`}
          aria-pressed={ready} disabled={sending || disabled || needsSetup} onClick={() => setAvatarReady(!ready)}>
          {ready ? 'Ready ✓ (tap to undo)' : 'Ready'}
        </button>
      </>
    ) : !counting ? <>
      <p className="phone-ready__count" role="status">{lobby.resumeGame ? 'Choose Continue game or New game on the TV.' : needsSetup ? 'Getting your controller ready…'
        : !ready ? 'Connecting your controls…'
          : isLeader ? `${count} ${count === 1 ? 'player' : 'players'} connected. Start when everyone’s here.`
            : `You’re ready. ${leader?.name || 'The first player'} starts the game.`}</p>
      {arenaSetup && !needsSetup && (canChooseArena
        ? <ArenaPicker sport={lobby.sport} selected={pendingArena?.id ?? selectedArena} onSelect={chooseArena}
            disabled={disabled || sending} saving={Boolean(pendingArena)} />
        : <ArenaPreview sport={lobby.sport} selected={selectedArena} />)}
      {canChooseArena && arenaError && <p className="alert" role="alert">
        {arenaError === 'wrong-generation' ? 'The lobby changed. Choose your arena again.' : errorText(arenaError)}
      </p>}
      {isLeader && !lobby.resumeGame ? <button type="button" className="btn btn--primary phone-ready__btn"
        disabled={disabled || sending || Boolean(pendingArena) || !lobby.canStart} onClick={() => {
          if (!pending.current) setConfirmation(confirmationKey);
        }}>{sending ? 'Starting…' : 'Start game'}</button> : null}
    </> : null}
    {needsSetup && lobby.phase === PHASES.AVATARS ? <p className="stub__muted">Finish controller setup below to unlock Ready.</p> : null}
    {error ? <><p className="alert" role="alert">{errorText(error)}</p>
      <button type="button" className="btn btn--ghost" disabled={disabled || sending} onClick={() => {
        setError(null);
        if (ready && isLeader && lobby.canStart) setConfirmation(confirmationKey);
        else setAttempt(value => value + 1);
      }}>Try again</button></> : null}
    <dialog ref={dialog} className="phone-start-confirm" aria-labelledby="phone-start-title" onCancel={() => setConfirmation(null)}>
      <h2 id="phone-start-title">Start {sportName(lobby.sport)}?</h2>
      <p>{count === 1 ? 'Solo play' : `${count} players`} · Everyone ready?</p>
      <button type="button" className="btn btn--primary" disabled={sending || !confirmationKey} onClick={start}>Start now</button>
      <button type="button" className="btn btn--ghost" onClick={() => setConfirmation(null)} autoFocus>Keep waiting</button>
    </dialog>
  </section>;
}
