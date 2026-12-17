import { describe, expect, it } from 'vitest';
import { makeRng } from '../../src/rules';
import {
  addPlayer,
  currentSession,
  endSession,
  lastRound,
  makeRound,
  missingResults,
  presentPlayers,
  renamePlayer,
  reshuffle,
  setCourts,
  setHidden,
  setWinner,
  startSession,
  toggleHere,
  toggleSitNext,
  UserError,
} from '../../src/store/actions';
import { dateIn, formatDay, formatTime } from '../../src/store/time';
import { emptyState, type AppState } from '../../src/store/types';

const T = (hhmm: string) => new Date(`2026-12-17T${hhmm}:00+05:30`);

function withPlayers(n: number): AppState {
  let s = emptyState();
  for (let i = 1; i <= n; i++) s = addPlayer(s, `Player ${i}`, `p${i}`);
  return startSession(s, 's1', T('19:00'));
}

function tickAll(s: AppState, ids: string[], at = '19:05'): AppState {
  for (const id of ids) s = toggleHere(s, id, T(at));
  return s;
}

const ids = (n: number) => Array.from({ length: n }, (_, i) => `p${i + 1}`);

describe('roster', () => {
  it('adds players and refuses duplicate names', () => {
    let s = addPlayer(emptyState(), '  Asha  ', 'a');
    expect(s.players[0].name).toBe('Asha');
    expect(() => addPlayer(s, 'asha', 'b')).toThrow(UserError);
    expect(() => addPlayer(s, '   ', 'b')).toThrow(UserError);
    s = renamePlayer(s, 'a', 'Asha K');
    expect(s.players[0].name).toBe('Asha K');
  });

  it('hiding keeps the player saved', () => {
    const s = setHidden(addPlayer(emptyState(), 'Asha', 'a'), 'a', true);
    expect(s.players).toHaveLength(1);
    expect(s.players[0].hidden).toBe(true);
  });
});

describe('session', () => {
  it('starts with the usual courts and the India date', () => {
    const s = startSession(emptyState(), 's1', new Date('2026-12-17T20:00:00Z')); // 1:30 am on 18 Dec in India
    expect(currentSession(s)!.courts).toBe(2);
    expect(currentSession(s)!.date).toBe('2026-12-18');
  });

  it('keeps courts between 1 and 20', () => {
    const s = withPlayers(0);
    expect(currentSession(setCourts(s, 0))!.courts).toBe(1);
    expect(currentSession(setCourts(s, 99))!.courts).toBe(20);
  });

  it('marks arrivals before round 1 as on time, and later ones as late', () => {
    let s = tickAll(withPlayers(9), ids(8));
    s = makeRound(s, makeRng(1));
    s = toggleHere(s, 'p9', T('19:30'));
    const att = currentSession(s)!.attendance;
    expect(att.find((a) => a.playerId === 'p1')!.onTime).toBe(true);
    expect(att.find((a) => a.playerId === 'p9')!.onTime).toBe(false);
  });

  it('round 1: first to arrive play, last to arrive sit out, whatever the names', () => {
    let s = withPlayers(10);
    const order = ['p7', 'p2', 'p10', 'p5', 'p1', 'p9', 'p3', 'p8', 'p4', 'p6'];
    order.forEach((id, i) => (s = toggleHere(s, id, T(`19:${String(i).padStart(2, '0')}`))));
    expect(presentPlayers(currentSession(s)!).map((a) => a.playerId)).toEqual(order);
    s = makeRound(s, makeRng(3));
    expect(lastRound(currentSession(s)!)!.sittingOut.map((x) => x.player)).toEqual(['p6', 'p4']);
  });

  it('a late arrival in round 2 is the latest arrival, so they sit out first', () => {
    let s = tickAll(withPlayers(10), ids(9));
    s = makeRound(s, makeRng(1)); // 9 here: p9 sits
    expect(currentSession(s)!.rounds[0].sittingOut.map((x) => x.player)).toEqual(['p9']);
    s = toggleHere(s, 'p10', T('19:30'));
    s = makeRound(s, makeRng(2)); // 10 here: 2 sit
    expect(currentSession(s)!.rounds[1].sittingOut.map((x) => x.player)).toEqual(['p10', 'p8']);
  });

  it('unticking before playing removes the player; after playing marks them as left', () => {
    let s = tickAll(withPlayers(9), ids(9));
    s = toggleHere(s, 'p9', T('19:06'));
    expect(currentSession(s)!.attendance).toHaveLength(8);
    s = makeRound(s, makeRng(1));
    s = toggleHere(s, 'p1', T('20:40'));
    const p1 = currentSession(s)!.attendance.find((a) => a.playerId === 'p1')!;
    expect(p1.leftAt).not.toBeNull();
    expect(presentPlayers(currentSession(s)!)).toHaveLength(7);
    // Coming back keeps their history.
    s = toggleHere(s, 'p1', T('20:50'));
    expect(currentSession(s)!.attendance.find((a) => a.playerId === 'p1')!.leftAt).toBeNull();
  });

  it('players who left are not put in later rounds', () => {
    let s = tickAll(withPlayers(9), ids(9));
    s = makeRound(s, makeRng(1));
    s = toggleHere(s, 'p3', T('20:00'));
    s = makeRound(s, makeRng(2));
    const r2 = currentSession(s)!.rounds[1];
    const all = [...r2.games.flatMap((g) => [...g.pairA, ...g.pairB]), ...r2.sittingOut.map((x) => x.player)];
    expect(all).not.toContain('p3');
    expect(r2.sittingOut).toHaveLength(0);
  });

  it('refuses a round with fewer than 4 players', () => {
    const s = tickAll(withPlayers(3), ids(3));
    expect(() => makeRound(s, makeRng(1))).toThrow(/At least 4/);
  });

  it('a volunteer sits out next round, then the request is cleared', () => {
    let s = tickAll(withPlayers(9), ids(9));
    s = toggleSitNext(s, 'p4');
    s = makeRound(s, makeRng(1));
    const session = currentSession(s)!;
    expect(session.rounds[0].sittingOut).toEqual([{ player: 'p4', volunteered: true }]);
    expect(session.attendance.find((a) => a.playerId === 'p4')!.wantsToSit).toBe(false);
    expect(session.attendance.find((a) => a.playerId === 'p4')!.sitCount).toBe(1);
  });

  it('records, fixes and clears results, and reports missing ones', () => {
    let s = tickAll(withPlayers(8), ids(8));
    s = makeRound(s, makeRng(1));
    expect(missingResults(currentSession(s)!)).toEqual([1, 2]);
    s = setWinner(s, 1, 1, 'A');
    expect(missingResults(currentSession(s)!)).toEqual([2]);
    s = setWinner(s, 1, 1, 'B');
    expect(currentSession(s)!.rounds[0].games[0].winner).toBe('B');
    s = setWinner(s, 1, 2, 'none');
    expect(missingResults(currentSession(s)!)).toEqual([]);
  });

  it('reshuffle keeps sit-outs and is locked after a result', () => {
    let s = tickAll(withPlayers(9), ids(9));
    s = makeRound(s, makeRng(1));
    const before = currentSession(s)!.rounds[0];
    s = reshuffle(s, makeRng(2));
    expect(currentSession(s)!.rounds[0].sittingOut).toEqual(before.sittingOut);
    s = setWinner(s, 1, 1, 'A');
    expect(() => reshuffle(s, makeRng(3))).toThrow(/locked/);
  });

  it('ending a session keeps it in history', () => {
    let s = tickAll(withPlayers(8), ids(8));
    s = makeRound(s, makeRng(1));
    s = endSession(s);
    expect(currentSession(s)).toBeNull();
    expect(s.sessions[0].rounds).toHaveLength(1);
  });
});

describe('time', () => {
  it('formats in India time', () => {
    expect(formatTime('2026-12-17T15:10:00Z', 'Asia/Kolkata', true)).toBe('8:40 pm');
    expect(formatTime('2026-12-17T15:10:00Z', 'Asia/Kolkata', false)).toBe('20:40');
    expect(formatDay('2026-12-17')).toBe('Thu 17 Dec');
    expect(dateIn('Asia/Kolkata', new Date('2026-12-17T19:00:00Z'))).toBe('2026-12-18');
  });
});
