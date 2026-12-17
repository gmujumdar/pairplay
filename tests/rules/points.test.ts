import { describe, expect, it } from 'vitest';
import { computeStats, swapPlayer, type Game, type Winner } from '../../src/rules';

const g = (winner: Winner, over: Partial<Game> = {}): Game => ({
  court: 1,
  pairA: ['a', 'b'],
  pairB: ['c', 'd'],
  winner,
  winPoints: 50,
  lossPoints: -50,
  swaps: [],
  ...over,
});

describe('points and games played', () => {
  it('gives +50 to each winner and -50 to each loser', () => {
    const s = computeStats([g('A')]);
    expect(s.get('a')).toEqual({ points: 50, played: 1, won: 1, lost: 0 });
    expect(s.get('d')).toEqual({ points: -50, played: 1, won: 0, lost: 1 });
  });

  it('counts "no result" as played with no points', () => {
    const s = computeStats([g('none')]);
    expect(s.get('a')).toEqual({ points: 0, played: 1, won: 0, lost: 0 });
  });

  it('ignores games with no result entered yet', () => {
    expect(computeStats([g(null)]).size).toBe(0);
  });

  it('adds points carried in from before', () => {
    expect(computeStats([g('B')], { a: 300, z: 100 }).get('a')!.points).toBe(250);
    expect(computeStats([], { z: 100 }).get('z')!.points).toBe(100);
  });

  it('fixing a result changes the totals', () => {
    const games = [g('A'), g('A')];
    expect(computeStats(games).get('c')!.points).toBe(-100);
    games[1] = { ...games[1], winner: 'B' };
    expect(computeStats(games).get('c')!.points).toBe(0);
  });

  it('uses the points in force when each game was played', () => {
    const s = computeStats([g('A'), g('A', { winPoints: 100, lossPoints: -20 })]);
    expect(s.get('a')!.points).toBe(150);
    expect(s.get('c')!.points).toBe(-70);
  });

  it('after a swap, the players on court at the end get the points', () => {
    const swapped = swapPlayer(g(null), 'b', 'e');
    expect(swapped.pairA).toEqual(['a', 'e']);
    expect(swapped.swaps).toEqual([{ out: 'b', in: 'e' }]);
    const s = computeStats([{ ...swapped, winner: 'A' }]);
    expect(s.get('e')!.points).toBe(50);
    expect(s.has('b')).toBe(false);
  });

  it('refuses a swap that makes no sense', () => {
    expect(() => swapPlayer(g(null), 'x', 'e')).toThrow();
    expect(() => swapPlayer(g(null), 'a', 'c')).toThrow();
  });
});
