import {SPORT_ARENAS} from '../../../shared/sportArenas.js';
import {BallMark, BowlingIcon, CheckIcon} from './icons.jsx';
import './Arena.css';

function arenaImage(sport, id) {
  return `/assets/${sport}-arenas/${id}.webp`;
}

export function PhoneScreenTitle({sport, children, id}) {
  const Mark = sport === 'bowling' ? BowlingIcon : BallMark;
  return <h1 className="phone-screen-title" id={id}><Mark />{children}</h1>;
}

export function ArenaPicker({sport, selected, disabled, saving, onSelect}) {
  return (
    <fieldset className="arena-picker" disabled={disabled} aria-busy={saving}>
      <legend className="visually-hidden">Arena</legend>
      <div className="arena-picker__choices">
        {SPORT_ARENAS[sport].choices.map(({id, name}) => (
          <label key={id} className="arena-choice" data-selected={id === selected}>
            <img src={arenaImage(sport, id)} alt="" width="768" height="432" />
            <input type="radio" name={`${sport}-arena`} value={id}
              checked={id === selected} aria-disabled={saving || undefined} onChange={() => onSelect(id)} />
            <span className="arena-choice__name">{name}</span>
            {id === selected && <span className="arena-choice__mark" aria-hidden="true"><CheckIcon /></span>}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function ArenaPreview({sport, selected}) {
  const arena = SPORT_ARENAS[sport].choices.find(({id}) => id === selected);
  if (!arena) return null;
  return (
    <figure className="arena-preview">
      <img src={arenaImage(sport, arena.id)} alt="" width="768" height="432" />
      <figcaption aria-live="polite" aria-atomic="true">
        <span className="visually-hidden">Arena: </span>{arena.name}
      </figcaption>
    </figure>
  );
}
