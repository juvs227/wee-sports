import {BOWLING_ARENAS, DEFAULT_BOWLING_ARENA} from '../../../shared/bowlingArenas.js';
import {CheckIcon} from './icons.jsx';
import './BowlingArena.css';

function arenaImage(id) {
  return `/assets/bowling-arenas/${id}.webp`;
}

export function BowlingArenaPicker({selected = DEFAULT_BOWLING_ARENA, disabled, saving, onSelect}) {
  return (
    <fieldset className="arena-picker" disabled={disabled} aria-busy={saving}>
      <legend>Arena {saving && <span className="arena-picker__saving">Saving…</span>}</legend>
      <div className="arena-picker__choices">
        {BOWLING_ARENAS.map(({id, name}) => (
          <label key={id} className="arena-choice" data-selected={id === selected}>
            <input type="radio" name="bowling-arena" value={id}
              checked={id === selected} aria-disabled={saving || undefined} onChange={() => onSelect(id)} />
            <img src={arenaImage(id)} alt="" width="160" height="90" />
            <span className="arena-choice__name">{name}</span>
            <span className="arena-choice__mark" aria-hidden="true">
              {id === selected && <CheckIcon />}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function BowlingArenaPreview({selected = DEFAULT_BOWLING_ARENA}) {
  const arena = BOWLING_ARENAS.find(({id}) => id === selected);
  if (!arena) return null;
  return (
    <figure className="arena-preview">
      <img src={arenaImage(arena.id)} alt="" width="768" height="432" />
      <figcaption aria-live="polite" aria-atomic="true">
        <span className="visually-hidden">Arena: </span>{arena.name}
      </figcaption>
    </figure>
  );
}
