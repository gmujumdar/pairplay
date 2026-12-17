import type { Game, PlayerId } from './types';

export interface PlayerStats {
  points: number;
  played: number;
  won: number;
  lost: number;
}

const empty = (): PlayerStats => ({ points: 0, played: 0, won: 0, lost: 0 });

/**
 * Works out points and games played from game results.
 * Totals are never stored, so fixing a result fixes every total.
 * - Winner entered: winners get the game's winPoints, losers its lossPoints.
 * - 'none' (no result): counts as played, no points.
 * - null (not entered yet): not counted.
 * Points go to the players on court at the end of the game (after swaps).
 */
export function computeStats(games: Iterable<Game>, startPoints: Record<PlayerId, number> = {}): Map<PlayerId, PlayerStats> {
  const stats = new Map<PlayerId, PlayerStats>();
  const get = (p: PlayerId) => {
    let s = stats.get(p);
    if (!s) {
      s = empty();
      s.points = startPoints[p] ?? 0;
      stats.set(p, s);
    }
    return s;
  };
  for (const p of Object.keys(startPoints)) get(p);

  for (const g of games) {
    if (g.winner === null) continue;
    const winners = g.winner === 'A' ? g.pairA : g.winner === 'B' ? g.pairB : [];
    const losers = g.winner === 'A' ? g.pairB : g.winner === 'B' ? g.pairA : [];
    for (const p of [...g.pairA, ...g.pairB]) get(p).played += 1;
    for (const p of winners) {
      const s = get(p);
      s.points += g.winPoints;
      s.won += 1;
    }
    for (const p of losers) {
      const s = get(p);
      s.points += g.lossPoints;
      s.lost += 1;
    }
  }
  return stats;
}

/** Applies a mid-game swap. The swapped-in player takes the leaving player's place in the same pair. */
export function swapPlayer(game: Game, out: PlayerId, incoming: PlayerId): Game {
  const replace = (pair: [PlayerId, PlayerId]): [PlayerId, PlayerId] =>
    [pair[0] === out ? incoming : pair[0], pair[1] === out ? incoming : pair[1]];
  if (![...game.pairA, ...game.pairB].includes(out)) {
    throw new Error(`${out} is not playing on court ${game.court}.`);
  }
  if ([...game.pairA, ...game.pairB].includes(incoming)) {
    throw new Error(`${incoming} is already playing on court ${game.court}.`);
  }
  return {
    ...game,
    pairA: replace(game.pairA),
    pairB: replace(game.pairB),
    swaps: [...game.swaps, { out, in: incoming }],
  };
}
