export type BowlingArenaId = 'clubhouse' | 'breakwater' | 'orbit';
export const BOWLING_ARENAS: ReadonlyArray<{readonly id: BowlingArenaId; readonly name: string}>;
export const DEFAULT_BOWLING_ARENA: 'breakwater';
export function isBowlingArena(id: unknown): id is BowlingArenaId;
