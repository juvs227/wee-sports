import {TennisPlayerAvatar} from './PlayerAvatar.jsx';
import {EquipmentAvatar} from './EquipmentAvatar.jsx';
import {CheckIcon} from './icons.jsx';

const playerSwatches = [
  ['Blue', '#3b82f6'], ['Coral', '#ef4444'], ['Gold', '#e0a100'], ['Green', '#2b9a66'], ['Violet', '#9766dd'],
];
const gearSwatches = [
  ['White', '#ffffff'], ['Blue', '#3b82f6'], ['Pink', '#eb78bb'], ['Lime', '#bbd848'], ['Violet', '#9766dd'],
];

function ColorRow({target, label, swatches, value, disabled, onChange}) {
  const custom = !swatches.some(([, hex]) => hex === value);
  return <fieldset className="color-row" disabled={disabled}>
    <legend>{label}</legend>
    <div className="color-row__choices">
      {swatches.map(([name, hex]) => (
        <label key={hex} className="color-chip" style={{'--chip': hex}} data-selected={hex === value}>
          <input type="radio" name={target + '-swatch'} aria-label={name} value={hex}
            checked={hex === value} onChange={() => onChange(target, hex)} />
          {hex === value && <CheckIcon />}
        </label>
      ))}
      <label className="color-chip color-chip--custom" style={{'--chip': value}} data-selected={custom}>
        <input type="color" id={'phone-' + target + '-color'} aria-label={'Choose ' + label.toLowerCase()}
          title={'Choose any ' + label.toLowerCase()} value={value} onChange={event => onChange(target, event.target.value)} />
        {custom ? <CheckIcon /> : <span aria-hidden="true">+</span>}
      </label>
    </div>
  </fieldset>;
}

export function PhonePlayerColors({seat, sport, playerColor, gearColor, disabled, onChange}) {
  const bowling = sport === 'bowling';
  return <>
    <div className="player-look" data-sport={sport}>
      <div className="player-look__figure" style={{'--pawn': playerColor}}>
        <TennisPlayerAvatar slot={seat.slot} name={seat.name} color={playerColor} size={224} />
        <div className="player-look__gear">
          <EquipmentAvatar slot={seat.slot} name={seat.name} color={gearColor} bowling={bowling} />
        </div>
      </div>
    </div>
    <ColorRow target="player" label="Player color" swatches={playerSwatches} value={playerColor}
      disabled={disabled} onChange={onChange} />
    <ColorRow target={bowling ? 'ball' : 'racket'} label={bowling ? 'Ball color' : 'Racket color'}
      swatches={gearSwatches} value={gearColor} disabled={disabled} onChange={onChange} />
  </>;
}
