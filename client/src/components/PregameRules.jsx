import {useState} from 'react';
import {EVENTS, PHASES} from '@wee/shared/protocol.js';
import {errorText} from '../lib/errors.js';
import {request} from '../lib/socket.js';
import {SportRulesCard} from './SportRulesCard.jsx';

export function PregameRules({lobby, slot}) {
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(null);
  const tv = slot === undefined;
  const Container = tv ? 'main' : 'section';
  const ready = lobby.players.some(player => player.slot === slot && player.ready);
  const readyCount = lobby.players.filter(player => player.ready).length;

  async function confirm() {
    if (ready || sending || lobby.paused) return;
    setSending(true);
    setError(null);
    const result = await request(EVENTS.PLAYER_READY, {phase: PHASES.RULES, gameId: lobby.gameId, ready: true});
    setSending(false);
    if (!result?.ok) setError(result?.error ?? 'disconnected');
  }

  return (
    <Container className={`pregame-rules${tv ? ' pregame-rules--tv' : ''}`}>
      <SportRulesCard sport={lobby.sport} format={lobby.gameOptions?.settings?.format} heading={tv ? 'h1' : 'h2'} />
      <p className="pregame-rules__status" role="status">{readyCount} of {lobby.players.length} ready</p>
      {tv ? <p>The countdown starts when everyone taps Ready to play on their phone.</p> : (
        <button type="button" className="btn btn--primary" disabled={ready || sending || lobby.paused} onClick={confirm}>
          {ready ? 'Ready' : 'Ready to play'}
        </button>
      )}
      {error && !ready ? <p className="alert" role="alert">{errorText(error)}</p> : null}
    </Container>
  );
}
