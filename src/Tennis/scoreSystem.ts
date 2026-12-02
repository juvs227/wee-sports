import type {BallPlayer} from './components/ball';
import type {PointReason, ServiceSide} from './tennisRules';

export type MatchFormat = 'full' | 'quick';

export interface CompletedSet {
  player1: number;
  player2: number;
}

export interface TennisScoreCheckpoint {
  version: 1;
  points: [number, number];
  games: [number, number];
  sets: CompletedSet[];
}

export interface Score {
  player1: number | 'Adv';
  player2: number | 'Adv';
  /** Games in the current set; retained for the existing scoreboard. */
  roundsPlayer1: number;
  roundsPlayer2: number;
  setsPlayer1: number;
  setsPlayer2: number;
  server: BallPlayer;
  tieBreak: boolean;
  matchWinner: BallPlayer | null;
  completedSets: CompletedSet[];
  lastPoint: PointResult | null;
  format: MatchFormat;
  serviceSide: ServiceSide;
}

export interface PointResult {
  kind: 'point' | 'game' | 'set' | 'match';
  player: 1 | 2;
  reason?: PointReason;
}

export function determinePointWinner(
  firstBounceInBounds: boolean,
  lastHitBy: BallPlayer | undefined,
  ballZ: number,
): BallPlayer {
  if (firstBounceInBounds) {
    return lastHitBy ?? (ballZ > 0 ? 'player2' : 'player1');
  }
  if (lastHitBy) {
    return lastHitBy === 'player1' ? 'player2' : 'player1';
  }
  return ballZ > 0 ? 'player2' : 'player1';
}

const opponent = (player: BallPlayer): BallPlayer =>
  player === 'player1' ? 'player2' : 'player1';

/** Best of three tie-break sets: advantage games, six games by two, tie-break at 6–6. */
export class ScoreSystem {
  private points = {player1: 0, player2: 0};
  private games = {player1: 0, player2: 0};
  private sets = {player1: 0, player2: 0};
  private server: BallPlayer = 'player1';
  private tieBreak = false;
  private tieBreakStarter: BallPlayer = 'player1';
  private matchWinner: BallPlayer | null = null;
  private completedSets: CompletedSet[] = [];
  private lastPoint: PointResult | null = null;
  private format: MatchFormat;

  public constructor(format: MatchFormat = 'full') {
    this.format = format;
    this.tieBreak = format === 'quick';
  }

  public get isComplete(): boolean {
    return this.matchWinner !== null;
  }

  public checkpoint(): TennisScoreCheckpoint {
    return {
      version: 1,
      points: [this.points.player1, this.points.player2],
      games: [this.games.player1, this.games.player2],
      sets: this.completedSets.map(set => ({...set})),
    };
  }

  public static fromCheckpoint(data: TennisScoreCheckpoint, format: MatchFormat): ScoreSystem {
    const validPair = (pair: unknown): pair is [number, number] =>
      Array.isArray(pair) && pair.length === 2 &&
      pair.every(n => Number.isSafeInteger(n) && n >= 0);
    if (data?.version !== 1 || !validPair(data.points) || !validPair(data.games) ||
        !Array.isArray(data.sets) || data.sets.length > 3 ||
        (format !== 'full' && format !== 'quick')) throw new Error('Invalid tennis score');
    const restored = new ScoreSystem(format);
    let gamesPlayed = 0;
    for (const set of data.sets) {
      if (!set || !validPair([set.player1, set.player2]) || restored.isComplete ||
          format === 'quick') throw new Error('Invalid tennis set');
      const high = Math.max(set.player1, set.player2);
      const low = Math.min(set.player1, set.player2);
      if (!(high === 6 && low <= 4 || high === 7 && (low === 5 || low === 6)))
        throw new Error('Invalid tennis set');
      const winner = set.player1 > set.player2 ? 'player1' : 'player2';
      restored.completedSets.push({...set});
      if (++restored.sets[winner] === 2) restored.matchWinner = winner;
      gamesPlayed += set.player1 + set.player2;
    }
    const [g1, g2] = data.games;
    const [p1, p2] = data.points;
    if (restored.isComplete) {
      // The final scoreboard retains the games of the last completed set.
      const final = restored.completedSets[restored.completedSets.length - 1];
      if (g1 !== final.player1 || g2 !== final.player2 || p1 || p2)
        throw new Error('Invalid final tennis score');
    } else {
      if (Math.max(g1, g2) > 6 || (Math.max(g1, g2) === 6 && Math.abs(g1 - g2) >= 2) ||
          (format === 'quick' && (g1 || g2))) throw new Error('Invalid current tennis games');
      gamesPlayed += g1 + g2;
      restored.tieBreak = format === 'quick' || (g1 === 6 && g2 === 6);
      const target = restored.tieBreak ? 7 : 4;
      if (Math.max(p1, p2) >= target && Math.abs(p1 - p2) >= 2) {
        if (format !== 'quick' || Math.max(p1, p2) !== Math.max(7, Math.min(p1, p2) + 2))
          throw new Error('Invalid current tennis points');
        restored.matchWinner = p1 > p2 ? 'player1' : 'player2';
      }
    }
    restored.games = {player1: g1, player2: g2};
    restored.points = {player1: p1, player2: p2};
    restored.server = gamesPlayed % 2 === 0 ? 'player1' : 'player2';
    if (restored.tieBreak) {
      restored.tieBreakStarter = restored.server;
      // The winning point ends a quick match before another change of server.
      const played = p1 + p2 - (restored.isComplete ? 1 : 0);
      if (Math.floor((played + 1) / 2) % 2) restored.server = opponent(restored.server);
    }
    return restored;
  }

  public getScore(): Score {
    return {
      player1: this.displayPoints('player1'),
      player2: this.displayPoints('player2'),
      roundsPlayer1: this.games.player1,
      roundsPlayer2: this.games.player2,
      setsPlayer1: this.sets.player1,
      setsPlayer2: this.sets.player2,
      server: this.server,
      tieBreak: this.tieBreak,
      matchWinner: this.matchWinner,
      completedSets: this.completedSets.map(set => ({...set})),
      lastPoint: this.lastPoint && {...this.lastPoint},
      format: this.format,
      serviceSide:
        (this.points.player1 + this.points.player2) % 2 === 0 ? 'deuce' : 'ad',
    };
  }

  public awardPoint(
    winner: BallPlayer,
    loser: BallPlayer,
    reason?: PointReason,
  ): PointResult | null {
    if (this.matchWinner || winner === loser) return null;
    this.points[winner]++;
    let kind: PointResult['kind'] = 'point';
    const target = this.tieBreak ? 7 : 4;
    if (
      this.points[winner] >= target &&
      this.points[winner] - this.points[loser] >= 2
    ) {
      kind = this.completeGame(winner);
    } else if (this.tieBreak) {
      // First server plays one point, then each player serves two points.
      const played = this.points.player1 + this.points.player2;
      this.server =
        Math.floor((played + 1) / 2) % 2 === 0
          ? this.tieBreakStarter
          : opponent(this.tieBreakStarter);
    }
    this.lastPoint = {
      kind,
      player: winner === 'player1' ? 1 : 2,
      ...(reason ? {reason} : {}),
    };
    return {...this.lastPoint};
  }

  public reset(format: MatchFormat = this.format): void {
    this.format = format;
    this.points = {player1: 0, player2: 0};
    this.games = {player1: 0, player2: 0};
    this.sets = {player1: 0, player2: 0};
    this.server = 'player1';
    this.tieBreakStarter = 'player1';
    this.tieBreak = format === 'quick';
    this.matchWinner = null;
    this.completedSets = [];
    this.lastPoint = null;
  }

  private displayPoints(player: BallPlayer): number | 'Adv' {
    if (this.tieBreak) return this.points[player];
    if (this.points.player1 >= 3 && this.points.player2 >= 3) {
      return this.points[player] > this.points[opponent(player)] ? 'Adv' : 40;
    }
    return [0, 15, 30, 40][Math.min(3, this.points[player])];
  }

  private completeGame(winner: BallPlayer): PointResult['kind'] {
    if (this.format === 'quick') {
      this.matchWinner = winner;
      return 'match';
    }
    this.games[winner]++;
    this.points = {player1: 0, player2: 0};
    // A tie-break's first server receives in the first game of the next set.
    this.server = opponent(this.tieBreak ? this.tieBreakStarter : this.server);
    if (
      this.tieBreak ||
      (this.games[winner] >= 6 &&
        this.games[winner] - this.games[opponent(winner)] >= 2)
    ) {
      this.sets[winner]++;
      this.completedSets.push({...this.games});
      this.tieBreak = false;
      if (this.sets[winner] === 2) {
        this.matchWinner = winner;
        return 'match';
      }
      this.games = {player1: 0, player2: 0};
      return 'set';
    }
    if (this.games.player1 === 6 && this.games.player2 === 6) {
      this.tieBreak = true;
      this.tieBreakStarter = this.server;
    }
    return 'game';
  }
}
