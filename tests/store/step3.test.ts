import { describe, expect, it } from 'vitest';
import { makeRng } from '../../src/rules';
import {
  addPlayer,
  availableToSwapIn,
  backupDue,
  currentSession,
  endSession,
  makeRound,
  markBackedUp,
  pointsTable,
  sortPoints,
  type PointsColumn,
  setWinner,
  startSession,
  swapInGame,
  tradePlaces,
  toggleHere,
  updateSettings,
  UserError,
} from '../../src/store/actions';
import { isoWithOffset, readBackup, BackupError } from '../../src/storage/backup';
import { emptyState, type AppState } from '../../src/store/types';

const T = (hhmm: string, day = '17') => new Date(`2026-12-${day}T${hhmm}:00+05:30`);

function session(n: number, seed = 1): AppState {
  let s = emptyState();
  for (let i = 1; i <= n; i++) s = addPlayer(s, `Player ${i}`, `p${i}`);
  s = startSession(s, 's1', T('19:00'));
  for (let i = 1; i <= n; i++) s = toggleHere(s, `p${i}`, T('19:05'));
  return makeRound(s, makeRng(seed));
}

describe('swap a player', () => {
  it('brings in a player who is sitting out and can mark the other as left', () => {
    let s = session(9);
    const round = currentSession(s)!.rounds[0];
    const sitter = round.sittingOut[0].player;
    const out = round.games[1].pairA[0];
    expect(availableToSwapIn(round)).toEqual([sitter]);
    s = swapInGame(s, 1, 2, out, sitter, true, T('19:30'));
    const after = currentSession(s)!;
    expect(after.rounds[0].games[1].pairA[0]).toBe(sitter);
    expect(availableToSwapIn(after.rounds[0])).toEqual([]);
    expect(after.attendance.find((a) => a.playerId === out)!.leftAt).not.toBeNull();
    // The swapped-in player's sit-out still counts.
    expect(after.attendance.find((a) => a.playerId === sitter)!.sitCount).toBe(1);
  });

  it('refuses players who are not sitting out, and games with a result', () => {
    let s = session(9);
    const round = currentSession(s)!.rounds[0];
    const onCourt = round.games[0].pairA[0];
    expect(() => swapInGame(s, 1, 2, round.games[1].pairA[0], onCourt, false, T('19:30'))).toThrow(UserError);
    s = setWinner(s, 1, 2, 'A');
    expect(() => swapInGame(s, 1, 2, round.games[1].pairA[0], round.sittingOut[0].player, false, T('19:30'))).toThrow(/Clear the result/);
  });
});

describe('sorting the points table', () => {
  const stats = (points: number, played: number) => ({ points, played, won: 0, lost: 0 });
  const row = (id: string, tonight: [number, number], allTime: [number, number]) => ({
    player: { ...session(4).players[0], id, name: id },
    tonight: stats(...tonight),
    allTime: stats(...allTime),
  });
  // In the usual order: highest total first.
  const rows = [row('Chen', [-50, 1], [200, 4]), row('Asha', [50, 3], [100, 9]), row('Ben', [50, 2], [0, 6])];
  const days = new Map([['Chen', 2], ['Asha', 5]]);
  const order = (column: PointsColumn, reversed = false) => sortPoints(rows, days, { column, reversed }).map((r) => r.player.name);

  it('puts names A to Z and numbers highest first, and the other way round when reversed', () => {
    expect(order('name')).toEqual(['Asha', 'Ben', 'Chen']);
    expect(order('played')).toEqual(['Asha', 'Ben', 'Chen']);
    expect(order('playedAll')).toEqual(['Asha', 'Ben', 'Chen']);
    expect(order('days')).toEqual(['Asha', 'Chen', 'Ben']);
    expect(order('total')).toEqual(['Chen', 'Asha', 'Ben']);
    expect(order('total', true)).toEqual(['Ben', 'Asha', 'Chen']);
  });

  it('keeps players who are level in the usual order, both ways', () => {
    expect(order('tonight')).toEqual(['Asha', 'Ben', 'Chen']);
    expect(order('tonight', true)).toEqual(['Chen', 'Asha', 'Ben']);
  });
});

describe('points table', () => {
  it('shows tonight and all-time, highest total first, and carries over between sessions', () => {
    let s = session(8);
    s = setWinner(s, 1, 1, 'A');
    s = setWinner(s, 1, 2, 'none');
    const g = currentSession(s)!.rounds[0].games[0];
    let table = pointsTable(s);
    expect(table[0].tonight.points).toBe(50);
    const winner = table.find((r) => r.player.id === g.pairA[0])!;
    expect(winner.tonight).toEqual({ points: 50, played: 1, won: 1, lost: 0 });
    const court2 = currentSession(s)!.rounds[0].games[1].pairA[0];
    expect(table.find((r) => r.player.id === court2)!.tonight.played).toBe(1);

    s = endSession(s);
    s = startSession(s, 's2', T('19:00', '18'));
    table = pointsTable(s);
    const again = table.find((r) => r.player.id === g.pairA[0])!;
    expect(again.tonight.points).toBe(0);
    expect(again.allTime.points).toBe(50);
    expect(again.allTime.played).toBe(1);
  });
});

describe('settings', () => {
  it('validates values', () => {
    const s = emptyState();
    expect(updateSettings(s, { winPoints: 100 }).settings.winPoints).toBe(100);
    expect(() => updateSettings(s, { winPoints: 1.5 })).toThrow(UserError);
    expect(() => updateSettings(s, { usualCourts: 0 })).toThrow(UserError);
    expect(() => updateSettings(s, { timeZone: 'Mars/Base' })).toThrow(UserError);
  });

  it('a new win value applies to new rounds only', () => {
    let s = session(8);
    s = setWinner(s, 1, 1, 'A');
    s = updateSettings(s, { winPoints: 100, lossPoints: 0 });
    s = makeRound(s, makeRng(2));
    s = setWinner(s, 2, 1, 'A');
    const games = currentSession(s)!.rounds.flatMap((r) => r.games);
    expect(games[0].winPoints).toBe(50);
    expect(games[2].winPoints).toBe(100);
  });
});

/** A file made by version 0.2.0 or older, before groups. */
const oldFile = (s: AppState) => JSON.stringify({ app: 'pairplay', format: 1, savedAt: '2026-12-17T22:00:00+05:30', data: s });

describe('backup from before groups', () => {
  it('writes times with the India offset', () => {
    expect(isoWithOffset(new Date('2026-12-17T15:10:00Z'), 'Asia/Kolkata')).toBe('2026-12-17T20:40:00+05:30');
    expect(isoWithOffset(new Date('2026-12-17T15:10:00Z'), 'UTC')).toBe('2026-12-17T15:10:00+00:00');
  });

  it('reads as one group, with the session ended', () => {
    const s = setWinner(session(9), 1, 1, 'B');
    const back = readBackup(oldFile(s));
    expect(back.old).toBe(true);
    expect(back.groups.length).toBe(1);
    expect(back.groups[0].players).toEqual(s.players);
    expect(back.groups[0].sessions[0].rounds).toEqual(s.sessions[0].rounds);
    expect(back.groups[0].sessions[0].ended).toBe(true);
    expect(back.groups[0].currentSessionId).toBeNull();
  });

  it('refuses files that are not backups', () => {
    expect(() => readBackup('not json')).toThrow(BackupError);
    expect(() => readBackup('{"hello":1}')).toThrow(/not a PairPlay backup/);
    expect(() => readBackup('{"app":"pairplay","format":9,"data":{}}')).toThrow(/newer version/);
  });

  it('refuses damaged or incomplete files', () => {
    const good = JSON.parse(oldFile(setWinner(session(9), 1, 1, 'B')));
    expect(() => readBackup(JSON.stringify(good))).not.toThrow();
    const broken: [string, (f: typeof good) => void][] = [
      ['no data', (f) => delete f.data],
      ['empty data', (f) => (f.data = {})],
      ['data is null', (f) => (f.data = null)],
      ['players missing', (f) => delete f.data.players],
      ['sessions missing', (f) => delete f.data.sessions],
      ['a player who played is missing', (f) => f.data.players.pop()],
      ['same player twice', (f) => f.data.players.push(f.data.players[0])],
      ['a round without games', (f) => delete f.data.sessions[0].rounds[0].games],
      ['an unknown winner', (f) => (f.data.sessions[0].rounds[0].games[0].winner = 'C')],
      ['points that are not a number', (f) => (f.data.sessions[0].rounds[0].games[0].winPoints = null)],
      ['a bad date', (f) => (f.data.sessions[0].startedAt = 'yesterday')],
      ['settings missing', (f) => delete f.data.settings],
      ['a bad setting', (f) => (f.data.settings.usualCourts = 0)],
    ];
    for (const [what, damage] of broken) {
      const copy = structuredClone(good);
      damage(copy);
      expect(() => readBackup(JSON.stringify(copy)), what).toThrow(/damaged or incomplete/);
    }
    // A file cut off half way.
    expect(() => readBackup(JSON.stringify(good).slice(0, 500))).toThrow(BackupError);
  });

  it('reads files from before court names were added', () => {
    const file = JSON.parse(oldFile(session(8)));
    delete file.data.settings.courtNames;
    expect(readBackup(JSON.stringify(file)).groups[0].settings.courtNames).toEqual([]);
  });

  it('reminds when the last backup is too old', () => {
    let s = session(8);
    expect(backupDue(s, T('22:00'))).toBe(true);
    s = markBackedUp(s, T('22:00'));
    expect(backupDue(s, T('22:00', '30'))).toBe(false);
    expect(backupDue(s, new Date('2027-01-05T12:00:00+05:30'))).toBe(true);
  });
});

describe('court names', () => {
  it('saves trimmed names and refuses duplicates or long names', () => {
    let s = updateSettings(emptyState(), { courtNames: [' A ', 'B'] });
    expect(s.settings.courtNames).toEqual(['A', 'B']);
    expect(() => updateSettings(s, { courtNames: ['A', 'a'] })).toThrow(UserError);
    expect(() => updateSettings(s, { courtNames: ['Centre court one'] })).toThrow(UserError);
    s = updateSettings(s, { courtNames: [] });
    expect(s.settings.courtNames).toEqual([]);
  });

  it('falls back to the number when a court has no name', async () => {
    const { courtName } = await import('../../src/screens/words');
    expect(courtName({ courtNames: ['A', ''] }, 1)).toBe('A');
    expect(courtName({ courtNames: ['A', ''] }, 2)).toBe('2');
    expect(courtName({ courtNames: ['A'] }, 3)).toBe('3');
  });
});

describe('swap players: always available', () => {
  it('two players on the same court trade places, which changes partners', () => {
    let s = session(8);
    const g = currentSession(s)!.rounds[0].games[0];
    const [a, b] = g.pairA;
    const [c, d] = g.pairB;
    s = tradePlaces(s, 1, a, c);
    const after = currentSession(s)!.rounds[0].games[0];
    expect(after.pairA).toEqual([c, b]);
    expect(after.pairB).toEqual([a, d]);
    expect(after.swaps).toEqual([{ out: a, in: c, exchange: true }]);
  });

  it('players on different courts can trade, but not partners, and not after a result', () => {
    let s = session(8);
    const [g1, g2] = currentSession(s)!.rounds[0].games;
    expect(() => tradePlaces(s, 1, g1.pairA[0], g1.pairA[1])).toThrow(UserError);
    s = tradePlaces(s, 1, g1.pairA[0], g2.pairB[1]);
    const [n1, n2] = currentSession(s)!.rounds[0].games;
    expect(n1.pairA[0]).toBe(g2.pairB[1]);
    expect(n2.pairB[1]).toBe(g1.pairA[0]);
    s = setWinner(s, 1, 1, 'A');
    expect(() => tradePlaces(s, 1, n1.pairB[0], n2.pairA[0])).toThrow(/Clear the result/);
  });

  it('a player who arrives after the round was made can come in', () => {
    let s = session(8);
    s = addPlayer(s, 'Late', 'late');
    s = toggleHere(s, 'late', T('19:40'));
    const round = currentSession(s)!.rounds[0];
    expect(availableToSwapIn(round, currentSession(s)!)).toEqual(['late']);
    s = swapInGame(s, 1, 1, round.games[0].pairA[0], 'late', false, T('19:41'));
    expect(currentSession(s)!.rounds[0].games[0].pairA[0]).toBe('late');
  });
});
