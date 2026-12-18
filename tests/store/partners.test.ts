import { describe, expect, it } from 'vitest';
import type { Game, Winner } from '../../src/rules';
import { daysAttended, partnerGrid, partnerResults } from '../../src/store/actions';
import { emptyState, type AppState, type Session } from '../../src/store/types';

const game = (a: [string, string], b: [string, string], winner: Winner): Game => ({
  court: 1, pairA: a, pairB: b, winner, winPoints: 50, lossPoints: -50, swaps: [],
});

const session = (id: string, date: string, here: string[], games: Game[][], ended = true): Session => ({
  id, date, startedAt: `${date}T13:30:00Z`, courts: 1, ended,
  attendance: here.map((p) => ({ playerId: p, arrivedAt: `${date}T13:30:00Z`, onTime: true, leftAt: null, sitCount: 0, wantsToSit: false })),
  rounds: games.map((g, i) => ({ number: i + 1, games: g, sittingOut: [] })),
});

function state(sessions: Session[], currentSessionId: string | null = null): AppState {
  const s = emptyState();
  return {
    ...s,
    players: ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id, name: id.toUpperCase(), hidden: id === 'e' })),
    sessions,
    currentSessionId,
  };
}

const day1 = session('s1', '2026-12-16', ['a', 'b', 'c', 'd', 'e'], [
  [game(['a', 'b'], ['c', 'd'], 'A')],
  [game(['a', 'b'], ['c', 'e'], 'B')],
  [game(['a', 'c'], ['b', 'd'], 'none')],
]);
const day2 = session('s2', '2026-12-17', ['a', 'b', 'c', 'd'], [[game(['b', 'a'], ['c', 'd'], 'A')]], false);

describe('partners', () => {
  it('lists W and L per pair in game order, skipping no-result games', () => {
    const r = partnerResults([day1]);
    expect(r.get('a|b')).toEqual(['W', 'L']);
    expect(r.get('c|d')).toEqual(['L']);
    expect(r.get('c|e')).toEqual(['W']);
    expect(r.has('a|c')).toBe(false);
  });

  it('tonight shows the running session; all time shows counts and includes hidden players', () => {
    const s = state([day1, day2], 's2');
    const tonight = partnerGrid(s, 'tonight');
    expect(tonight.session?.id).toBe('s2');
    expect(tonight.players.map((p) => p.id).sort()).toEqual(['a', 'b', 'c', 'd']);
    expect(tonight.cell('a', 'b')).toBe('W');
    expect(tonight.cell('a', 'c')).toBe('');

    const all = partnerGrid(s, 'all');
    expect(all.players.map((p) => p.id)).toContain('e');
    expect(all.cell('b', 'a')).toBe('2W 1L');
    expect(all.cell('c', 'e')).toBe('1W 0L');
  });

  it('with no session running, tonight shows the last session', () => {
    const s = state([day1]);
    const g = partnerGrid(s, 'tonight');
    expect(g.session?.id).toBe('s1');
    expect(g.cell('a', 'b')).toBe('W, L');
  });
});

describe('days attended', () => {
  it('counts different dates ticked in, even without a game, and a date once', () => {
    const noGames = session('s3', '2026-12-17', ['e'], []);
    const sameDay = session('s4', '2026-12-17', ['a'], []);
    const d = daysAttended(state([day1, day2, noGames, sameDay]));
    expect(d.get('a')).toBe(2);
    expect(d.get('e')).toBe(2);
    expect(d.get('d')).toBe(2);
  });
});
