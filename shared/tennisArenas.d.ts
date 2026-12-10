export type TennisArenaId = 'park' | 'citrus' | 'skyline';
export const TENNIS_ARENAS: ReadonlyArray<{readonly id: TennisArenaId; readonly name: string}>;
export const DEFAULT_TENNIS_ARENA: 'park';
export function isTennisArena(id: unknown): id is TennisArenaId;
