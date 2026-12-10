// Seat identity follows the existing tennis colors and the lobby's P5–P8 palette.
const seatColors = ['#3b82f6', '#ef4444', '#2b9a66', '#e0a100', '#8555cf', '#16838d', '#c44c78', '#99602c'];

export function defaultPlayerColor(slot) {
  return seatColors[slot] ?? seatColors[0];
}

/** Older bowling rooms can have no saved colors for the fifth through eighth seats. */
export function withDefaultPlayerColors(player) {
  if (player.color && player.racketColor && player.ballColor) return player;
  const color = player.color ?? defaultPlayerColor(player.slot);
  return {...player, color, racketColor: player.racketColor ?? color, ballColor: player.ballColor ?? color};
}
