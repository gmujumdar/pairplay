import { describe, expect, it } from 'vitest';
import {
  addSitOuts,
  courtsUsed,
  makeRng,
  NotEnoughPlayersError,
  pickSitOuts,
  planRound,
  sitCountForNewcomer,
  type SitOutInput,
} from '../../src/rules';
import { names, playSession } from './helpers';

const base = (over: Partial<SitOutInput>): SitOutInput => ({
  players: names(9),
  courts: 2,
  roundNumber: 2,
  sitCounts: {},
  volunteers: [],
  satLastRound: [],
  rng: makeRng(1),
  ...over,
});

describe('courts used', () => {
  it('uses only as many courts as full games allow', () => {
    expect(courtsUsed(10, 4)).toBe(2);
    expect(courtsUsed(16, 4)).toBe(4);
    expect(courtsUsed(14, 2)).toBe(2);
    expect(courtsUsed(3, 2)).toBe(0);
  });
});

describe('sit-outs', () => {
  it('refuses to make a round with fewer than 4 players', () => {
    expect(() => pickSitOuts(base({ players: names(3) }))).toThrow(NotEnoughPlayersError);
  });

  it('sits out the right number of players', () => {
    expect(pickSitOuts(base({ players: names(9), courts: 2 })).sittingOut).toHaveLength(1);
    expect(pickSitOuts(base({ players: names(14), courts: 2 })).sittingOut).toHaveLength(6);
    expect(pickSitOuts(base({ players: names(10), courts: 4 })).sittingOut).toHaveLength(2);
    expect(pickSitOuts(base({ players: names(8), courts: 2 })).sittingOut).toHaveLength(0);
  });

  it.each([
    [9, 2],
    [14, 2],
    [13, 3],
    [11, 1],
    [23, 4],
  ])('nobody sits twice before everyone has sat once (%i players, %i courts)', (n, courts) => {
    for (let seed = 1; seed <= 5; seed++) {
      const { sitCountsAfterEach } = playSession(names(n), courts, 15, seed);
      for (const counts of sitCountsAfterEach) {
        const all = names(n).map((p) => counts[p] ?? 0);
        expect(Math.max(...all) - Math.min(...all)).toBeLessThanOrEqual(1);
      }
    }
  });

  it('with 9 players on 2 courts, everyone sits exactly once in 9 rounds', () => {
    const { sitCounts } = playSession(names(9), 2, 9, 7);
    for (const p of names(9)) expect(sitCounts[p]).toBe(1);
  });

  it('does not make anyone sit two rounds in a row when it can be avoided', () => {
    for (let seed = 1; seed <= 5; seed++) {
      const { rounds } = playSession(names(5), 1, 20, seed);
      for (let i = 1; i < rounds.length; i++) {
        expect(rounds[i].sittingOut[0].player).not.toBe(rounds[i - 1].sittingOut[0].player);
      }
    }
  });

  it('sits volunteers first, marks them, and counts it as their turn', () => {
    const result = pickSitOuts(base({ volunteers: ['p4'] }));
    expect(result.sittingOut).toEqual([{ player: 'p4', volunteered: true }]);
    expect(addSitOuts({}, result.sittingOut).p4).toBe(1);
  });

  it('with more volunteers than spots, the volunteer who has sat least goes', () => {
    const result = pickSitOuts(base({ volunteers: ['p1', 'p2'], sitCounts: { p1: 1, p2: 0 } }));
    expect(result.sittingOut).toEqual([{ player: 'p2', volunteered: true }]);
  });

  it('lets a volunteer sit again even if they sat last round', () => {
    const result = pickSitOuts(base({ volunteers: ['p1'], sitCounts: { p1: 1 }, satLastRound: ['p1'] }));
    expect(result.sittingOut[0].player).toBe('p1');
  });

  it('ignores volunteers who are not present', () => {
    const result = pickSitOuts(base({ volunteers: ['ghost'] }));
    expect(result.sittingOut[0].player).not.toBe('ghost');
  });

  it('in round 1, the last to arrive sit out (players are in arrival order)', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const r1 = pickSitOuts(base({ roundNumber: 1, rng: makeRng(seed) }));
      expect(r1.sittingOut).toEqual([{ player: 'p9', volunteered: false }]);
      const r1b = pickSitOuts(base({ roundNumber: 1, players: names(11), rng: makeRng(seed) }));
      expect(r1b.sittingOut.map((s) => s.player)).toEqual(['p11', 'p10', 'p9']);
    }
  });

  it('every round, the sit-out order runs from the last arrival back to the first, then repeats', () => {
    // 10 players, 2 courts: 2 sit each round.
    const players = names(10);
    let sitCounts: Record<string, number> = {};
    let satLast: string[] = [];
    const sat: string[][] = [];
    for (let round = 1; round <= 6; round++) {
      const r = pickSitOuts(base({ players, roundNumber: round, sitCounts, satLastRound: satLast }));
      sat.push(r.sittingOut.map((x) => x.player));
      sitCounts = addSitOuts(sitCounts, r.sittingOut);
      satLast = r.sittingOut.map((x) => x.player);
    }
    expect(sat).toEqual([
      ['p10', 'p9'],
      ['p8', 'p7'],
      ['p6', 'p5'],
      ['p4', 'p3'],
      ['p2', 'p1'],
      ['p10', 'p9'],
    ]);
  });

  it('volunteers come before the last arrivals in round 1', () => {
    const r1 = pickSitOuts(base({ roundNumber: 1, volunteers: ['p1'] }));
    expect(r1.sittingOut.map((s) => s.player)).toEqual(['p1']);
  });

  it('lets a newcomer play straight away', () => {
    // Round 4 with 9 players: p1..p3 have sat, others have not.
    const sitCounts = { p1: 1, p2: 1, p3: 1 };
    const newcomerCount = sitCountForNewcomer(names(9).map((p) => sitCounts[p as keyof typeof sitCounts] ?? 0));
    expect(newcomerCount).toBe(1);
    for (let seed = 1; seed <= 20; seed++) {
      const planned = planRound({
        players: [...names(9), 'new'],
        courts: 2,
        previousRounds: [],
        sitCounts: { ...sitCounts, new: newcomerCount },
        volunteers: [],
        winPoints: 50,
        lossPoints: -50,
        rng: makeRng(seed),
      });
      expect(planned.round.sittingOut.map((s) => s.player)).not.toContain('new');
    }
  });
});
