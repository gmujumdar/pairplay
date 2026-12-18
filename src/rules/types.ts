export type PlayerId = string;

/** Who won a game. null = not entered yet. 'none' = game stopped, no result. */
export type Winner = 'A' | 'B' | 'none' | null;

export interface Swap {
  out: PlayerId;
  in: PlayerId;
  /** True when two players already on court traded places (no one left the court). */
  exchange?: boolean;
}

export interface Game {
  court: number;
  /** The players on court when the game ended (after any swaps). */
  pairA: [PlayerId, PlayerId];
  pairB: [PlayerId, PlayerId];
  winner: Winner;
  /** Points in force when the game was played, so later setting changes don't rewrite history. */
  winPoints: number;
  lossPoints: number;
  swaps: Swap[];
}

export interface SitOut {
  player: PlayerId;
  volunteered: boolean;
}

export interface Round {
  number: number;
  games: Game[];
  sittingOut: SitOut[];
}
