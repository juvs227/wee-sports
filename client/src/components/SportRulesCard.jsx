import {sportName} from '../lib/sports.js';
import './SportRulesCard.css';

const rally = [
  'Point',
  'Serve into the box diagonally across the net. Two faults lose the point. Let the serve bounce once. You lose the rally if you hit out or let the ball bounce twice on your side.',
];

const fullMatch = {
  goal: 'Win two sets to take the match.',
  rules: [
    rally,
    ['Game', 'Points go 0, 15, 30, 40. Win at least four points and lead by two. At 40–40 (deuce), win two points in a row.'],
    ['Set', 'Win at least six games and lead by two. At 6–6, play a tie-break instead. Reach seven points and lead by two to win it.'],
  ],
};

const quickMatch = {
  goal: 'One tie-break decides the match.',
  rules: [
    rally,
    ['Serving', 'The first server serves one point. After that, players take turns serving two points each.'],
    ['Match', 'Reach seven points and lead by two. At 6–6, keep playing until one player leads by two.'],
  ],
};

const bowling = {
  goal: 'Highest score after ten frames wins. Tied players share the win.',
  rules: [
    ['Frame', 'Take turns trying to knock down ten pins in up to two rolls. Each pin is worth one point.'],
    ['Bonuses', 'Clear all ten on your first roll for a strike (X). Add the pins from your next two rolls. Clear all ten in two rolls for a spare (/). Add the pins from your next roll.'],
    ['Final frame', 'A strike on the first roll earns two extra rolls. A spare earns one. The game ends when everyone finishes frame ten, including any extra rolls.'],
  ],
};

export function SportRulesCard({sport, format, expanded = false}) {
  let card;
  if (sport === 'bowling') card = bowling;
  else if (sport === 'tennis') card = format === 'quick' ? quickMatch : fullMatch;
  else return null;

  return (
    <details className="sport-rules" open={expanded}>
      <summary>
        <span>
          <strong>{sportName(sport)} rules</strong>
          <span className="sport-rules__goal">{card.goal}</span>
        </span>
      </summary>
      <dl>
        {card.rules.map(([term, rule]) => (
          <div key={term}>
            <dt>{term}</dt>
            <dd>{rule}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}
