import { planRound, makeRng, type PlayerId, type Round } from '../../src/rules';

export const names = (n: number): PlayerId[] => Array.from({ length: n }, (_, i) => `p${i + 1}`);

/** Plays a whole session with no volunteers or late arrivals and returns every round. */
export function playSession(players: PlayerId[], courts: number, rounds: number, seed: number) {
  const rng = makeRng(seed);
  let previous: Round[] = [];
  let sitCounts: Record<PlayerId, number> = {};
  const sitCountsAfterEach: Record<PlayerId, number>[] = [];
  for (let r = 0; r < rounds; r++) {
    const planned = planRound({
      players,
      courts,
      previousRounds: previous,
      sitCounts,
      volunteers: [],
      late: [],
      winPoints: 50,
      lossPoints: -50,
      rng,
    });
    previous = [...previous, planned.round];
    sitCounts = planned.sitCounts;
    sitCountsAfterEach.push(sitCounts);
  }
  return { rounds: previous, sitCounts, sitCountsAfterEach };
}

export const pairKey = (a: PlayerId, b: PlayerId) => (a < b ? `${a}|${b}` : `${b}|${a}`);

export function countPartnerRepeats(rounds: Round[]): number {
  const seen = new Set<string>();
  let repeats = 0;
  for (const r of rounds)
    for (const g of r.games)
      for (const [a, b] of [g.pairA, g.pairB]) {
        const k = pairKey(a, b);
        if (seen.has(k)) repeats++;
        seen.add(k);
      }
  return repeats;
}
