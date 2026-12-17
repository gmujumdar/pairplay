import { expect, it } from 'vitest';
import { courtsUsed, makeRng, planRound, type PlayerId, type Round } from '../../src/rules';
import { names } from './helpers';

it('never crashes and never loses a player, for 4 to 40 players on 1 to 8 courts', () => {
  for (let n = 4; n <= 40; n++) {
    for (let courts = 1; courts <= 8; courts++) {
      const players = names(n);
      const rng = makeRng(n * 100 + courts);
      let previous: Round[] = [];
      let sitCounts: Record<PlayerId, number> = {};
      for (let r = 0; r < 3; r++) {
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
          tries: 100,
        });
        const { round } = planned;
        expect(round.games).toHaveLength(courtsUsed(n, courts));
        const seen = [
          ...round.games.flatMap((g) => [...g.pairA, ...g.pairB]),
          ...round.sittingOut.map((s) => s.player),
        ].sort();
        expect(seen).toEqual(players.slice().sort());
        previous = [...previous, round];
        sitCounts = planned.sitCounts;
      }
    }
  }
});
