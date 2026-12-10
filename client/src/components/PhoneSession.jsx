import {useCallback, useEffect, useRef, useState} from 'react';
import {PHASES, isController} from '@wee/shared/protocol.js';
import {PhoneScreenTitle} from './Arena.jsx';
import {GameFrame} from './GameFrame.jsx';
import {LeaveRoomButton} from './LeaveRoomButton.jsx';
import {PhoneGameOptions} from './PhoneGameOptions.jsx';
import {PhoneReady} from './PhoneReady.jsx';
import {PhoneSoundToggle} from './PhoneSoundToggle.jsx';
import {PhoneTutorial} from './PhoneTutorial.jsx';
import {PhoneVote} from './PhoneVote.jsx';
import {PregameRules} from './PregameRules.jsx';
import {ReconnectNotice} from './ReconnectNotice.jsx';
import {RoomScanner} from './RoomScanner.jsx';
import {SportSwitcher} from './SportSwitcher.jsx';
import {errorText} from '../lib/errors.js';
import {sportName} from '../lib/sports.js';
import {useRevealHold} from '../lib/useRevealHold.js';
import './PhoneSession.css';

export function PhoneSession({lobby, reconnecting, storageWarning, error, controllerIntent, onControllerMode, onLeave, onScanLeave}) {
  const {code, sport, slot, players, gameId, phase} = lobby;
  const ownSeat = players.find(player => player.slot === slot);
  const controller = isController(sport, slot);
  const needsSetup = controller && !ownSeat?.setup;
  const tvAway = lobby.reconnecting?.some(member => member.role === 'host' || (!member.role && member.name === 'TV'));
  const disconnected = reconnecting || tvAway;
  const revealing = useRevealHold(phase) && Boolean(lobby.vote?.picks);
  const playing = phase === PHASES.GAME && !revealing;
  const tutorial = phase === PHASES.TUTORIAL && !revealing ? lobby.tutorial : null;
  const learningMove = tutorial?.learners.includes(slot) && !tutorial.done.includes(slot)
    ? tutorial.moves[tutorial.step] : null;
  const [tutorialAttempt, setTutorialAttempt] = useState(null);

  const boundary = `${sport}:${gameId}:${phase}:${lobby.inputGeneration}:${slot}`;
  const [settingsFor, setSettingsFor] = useState(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const settingsOpen = !disconnected && settingsFor === boundary;
  const closeSettings = useCallback(() => setSettingsFor(null), []);
  useEffect(() => {
    if (settingsFor !== null && !settingsOpen) closeSettings();
  }, [settingsFor, settingsOpen, closeSettings]);
  const showFrame = !disconnected && controller && (needsSetup || playing || settingsOpen);

  const stage = useRef(null);
  const currentScreen = disconnected ? 'reconnect' : showFrame
    ? (settingsOpen ? 'settings' : needsSetup ? 'setup' : 'play')
    : revealing ? 'vote-reveal' : phase;
  useEffect(() => {
    if (!document.querySelector('dialog[open]')) stage.current?.focus({preventScroll: true});
    window.scrollTo(0, 0);
  }, [currentScreen, sport]);

  let content = null;
  if (showFrame) {
    content = <header className="phone-session__screen-heading">
      <PhoneScreenTitle sport={sport}>{settingsOpen ? 'Controller settings' : needsSetup ? 'Controller setup' : 'Controller'}</PhoneScreenTitle>
      <p>{lobby.name} · {sportName(sport)}</p>
    </header>;
  } else if (!disconnected) {
    if (phase === PHASES.VOTE || revealing) {
      content = <PhoneVote key={gameId} lobby={lobby} slot={slot} />;
    } else if (tutorial) {
      content = <PhoneTutorial key={tutorial.step} lobby={lobby} slot={slot} attempt={tutorialAttempt} />;
    } else if (phase === PHASES.RULES) {
      content = <PregameRules key={gameId} lobby={lobby} slot={slot} />;
    } else if (phase === PHASES.LOBBY) {
      content = <p role="status">Getting your lobby ready…</p>;
    } else if (!playing) {
      content = <PhoneReady lobby={lobby} slot={slot} disabled={Boolean(lobby.paused)} />;
    }
  }

  const canSwitch = (phase === PHASES.LOBBY || phase === PHASES.READY) && slot === lobby.leaderSlot && !lobby.resumeGame;
  return <main className="stub phone-session" data-screen={currentScreen} data-controller-visible={showFrame}>
    <nav className="phone-session__navigation" aria-label="Controller navigation">
      <PhoneGameOptions lobby={lobby} slot={slot} disabled={reconnecting} onOpenChange={setMenuOpen}
        onControllerSettings={controller && !disconnected && !settingsOpen ? () => setSettingsFor(boundary) : undefined}>
        <PhoneSoundToggle lobby={lobby} disabled={reconnecting} />
        {canSwitch && <SportSwitcher lobby={lobby} role="player" disabled={reconnecting} />}
        <RoomScanner label="Scan another TV" activeRoom={lobby} onLeave={onScanLeave} disabled={reconnecting} />
        <LeaveRoomButton onLeave={onLeave} />
      </PhoneGameOptions>
      <span>Room <strong>{code}</strong></span>
    </nav>
    {storageWarning && <p className="alert">Browser storage is unavailable. Keep this tab open to preserve your seat.</p>}
    {error && <p className="alert" role="alert">{errorText(error)}</p>}
    {(reconnecting || Boolean(lobby.reconnecting?.length)) &&
      <ReconnectNotice lobby={lobby} reconnecting={reconnecting} compact />}
    <div className="phone-session__stage" ref={stage} tabIndex={-1}>
      {content}
      {/* Keep one sensor document across screens, including while it detects tutorial moves. */}
      {controller && <div className="phone-session__controller" hidden={!showFrame}>
        <GameFrame code={code} controller controllerIntent={controllerIntent} onControllerMode={onControllerMode}
          controllerSettingsOpen={settingsOpen} onControllerSettingsClose={closeSettings}
          player={slot + 1} players={players} sport={sport} gameId={gameId} gameState={lobby.gameState}
          generation={lobby.inputGeneration} hostEpoch={lobby.hostEpoch} matchRound={lobby.matchRound}
          playing={phase === PHASES.GAME} phase={phase}
          paused={disconnected || menuOpen || lobby.paused || (phase !== PHASES.GAME && phase !== PHASES.TUTORIAL)}
          tutorialStep={tutorial ? tutorial.step : null} tutorialMove={learningMove} onTutorialAttempt={setTutorialAttempt}
          manuallyPaused={Boolean(lobby.manuallyPaused && !disconnected && !lobby.reconnecting?.length && !lobby.setupPending?.length)}
          showPause={false} />
      </div>}
    </div>
  </main>;
}
