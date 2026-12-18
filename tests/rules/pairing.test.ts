import { describe, expect, it } from 'vitest';
import {
  buildHistory,
  makePairs,
  makeRng,
  planRound,
  reshuffleRound,
  scoreGame,
  PARTNER_REPEAT_COST,
  OPPONENT_REPEAT_COST,
  type Round,
} from '../../src/rules';
import { countPartnerRepeats, names, playSession } from './helpers';

const game = (a: [string, string], b: [string, string]) => ({
  court: 1,
  pairA: a,
  pairB: b,
  winner: null,
  winPoints: 50,
  lossPoints: -50,
  swaps: [],
});

describe('pairing', () => {
  it('puts every playing player in exactly one game', () => {
    const { games } = makePairs({
      playing: names(12),
      history: buildHistory([]),
      roundNumber: 1,
      winPoints: 50,
      lossPoints: -50,
      rng: makeRng(3),
    });
    expect(games.map((g) => g.court)).toEqual([1, 2, 3]);
    const all = games.flatMap((g) => [...g.pairA, ...g.pairB]).sort();
    expect(all).toEqual(names(12).sort());
  });

  it('refuses a player count that is not a multiple of 4', () => {
    expect(() =>
      makePairs({ playing: names(6), history: buildHistory([]), roundNumber: 1, winPoints: 50, lossPoints: -50, rng: makeRng(1) }),
    ).toThrow();
  });

  it('scores repeat partners 10 times higher than repeat opponents', () => {
    const history = buildHistory([{ number: 1, sittingOut: [], games: [game(['a', 'b'], ['c', 'd'])] }]);
    // Same partners a+b again, new opponents: one partner repeat.
    expect(scoreGame(['a', 'b'], ['x', 'y'], history, 3)).toBe(PARTNER_REPEAT_COST);
    // New partners, but a faces c again: one opponent repeat.
    expect(scoreGame(['a', 'x'], ['c', 'y'], history, 3)).toBe(OPPONENT_REPEAT_COST);
    // Last round's repeats cost one point more, so older repeats are preferred.
    expect(scoreGame(['a', 'x'], ['c', 'y'], history, 2)).toBe(OPPONENT_REPEAT_COST + 1);
    expect(scoreGame(['a', 'x'], ['y', 'z'], history, 2)).toBe(0);
  });

  it('gives 8 players on 2 courts a new partner every round for 7 rounds', () => {
    for (let seed = 1; seed <= 5; seed++) {
      const { rounds } = playSession(names(8), 2, 7, seed);
      expect(countPartnerRepeats(rounds)).toBe(0);
    }
  });

  it('avoids repeat partners in a typical session (14 players, 2 courts, 7 rounds)', () => {
    for (let seed = 1; seed <= 5; seed++) {
      const { rounds } = playSession(names(14), 2, 7, seed);
      expect(countPartnerRepeats(rounds)).toBe(0);
    }
  });

  it('keeps repeats rare in a long session (16 players, 4 courts, 15 rounds)', () => {
    for (let seed = 1; seed <= 3; seed++) {
      const { rounds } = playSession(names(16), 4, 15, seed);
      // 120 partnerships are played; a perfect schedule has 0 repeats.
      expect(countPartnerRepeats(rounds)).toBeLessThanOrEqual(4);
    }
  });

  it('gives the same line-up for the same seed', () => {
    const a = playSession(names(10), 2, 3, 42).rounds;
    const b = playSession(names(10), 2, 3, 42).rounds;
    expect(a).toEqual(b);
  });
});

describe('reshuffle', () => {
  const plan = () =>
    planRound({
      players: names(10),
      courts: 2,
      previousRounds: [],
      sitCounts: {},
      volunteers: [],
      winPoints: 50,
      lossPoints: -50,
      rng: makeRng(5),
    }).round;

  it('makes new pairs but keeps the same players sitting out', () => {
    const round = plan();
    const again = reshuffleRound(round, [], makeRng(99));
    expect(again.sittingOut).toEqual(round.sittingOut);
    const players = (r: Round) => r.games.flatMap((g) => [...g.pairA, ...g.pairB]).sort();
    expect(players(again)).toEqual(players(round));
  });

  it('gives every player a new partner when possible, every time', () => {
    const partners = (r: Round) => new Set(r.games.flatMap((g) => [g.pairA, g.pairB].map((p) => [...p].sort().join('+'))));
    for (const n of [4, 5, 8, 9, 12]) {
      for (let seed = 1; seed <= 50; seed++) {
        const first = planRound({
          players: names(n), courts: Math.floor(n / 4), previousRounds: [], sitCounts: {}, volunteers: [],
          winPoints: 50, lossPoints: -50, rng: makeRng(seed),
        }).round;
        const again = reshuffleRound(first, [], makeRng(seed + 1000));
        const before = partners(first);
        for (const p of partners(again)) expect(before.has(p)).toBe(false);
      }
    }
  });

  it('after earlier rounds, still avoids the current partners when another choice exists', () => {
    // 4 players, round 2: one split was used in round 1, one is on court now, one is left.
    const r1: Round = { number: 1, games: [game(['a', 'b'], ['c', 'd'])], sittingOut: [] };
    const r2: Round = { number: 2, games: [game(['a', 'c'], ['b', 'd'])], sittingOut: [] };
    for (let seed = 1; seed <= 30; seed++) {
      const again = reshuffleRound(r2, [r1], makeRng(seed));
      const pairs = [again.games[0].pairA, again.games[0].pairB].map((p) => [...p].sort().join('+')).sort();
      expect(pairs).toEqual(['a+d', 'b+c']);
    }
  });

  it('is locked once a result is entered', () => {
    const round = plan();
    round.games[0].winner = 'A';
    expect(() => reshuffleRound(round, [], makeRng(1))).toThrow(/locked/);
  });
});
