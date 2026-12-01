// SI dimensions from the USBC Equipment Specifications manual (October 2025).
export const LANE = Object.freeze({
  length: 18.288,
  width: 1.0541,
  deckEnd: 19.18,
  gutterWidth: 0.235,
});

export const PIN_COM = 0.145;

export interface SettledPin {
  id: number;
  position: [number, number, number];
  quaternion: [number, number, number, number];
  standing: true;
}

export function validSettledPins(
  value: unknown,
  ids: readonly number[],
): value is SettledPin[] {
  if (
    !Array.isArray(value) ||
    value.length !== ids.length ||
    new Set(value.map(pin => pin?.id)).size !== value.length
  )
    return false;
  return value.every(pin => {
    if (
      !pin ||
      !ids.includes(pin.id) ||
      pin.standing !== true ||
      !Array.isArray(pin.position) ||
      pin.position.length !== 3 ||
      !pin.position.every(Number.isFinite) ||
      !Array.isArray(pin.quaternion) ||
      pin.quaternion.length !== 4 ||
      !pin.quaternion.every(Number.isFinite)
    )
      return false;
    const [x, y, z] = pin.position;
    const [qx, qy, qz, qw] = pin.quaternion;
    return (
      Math.abs(x) <= LANE.width / 2 + 0.02 &&
      y > PIN_COM * 0.65 &&
      y < 0.5 &&
      z >= 0 &&
      z <= LANE.deckEnd &&
      Math.abs(Math.hypot(qx, qy, qz, qw) - 1) < 0.001 &&
      1 - 2 * (qx * qx + qz * qz) > 0.65
    );
  });
}
