import { describe, expect, it } from 'vitest';
import { makeRng } from '../../src/rules';
import { addPlayer, endSession, makeRound, setWinner, startSession, toggleHere, updateSettings, UserError } from '../../src/store/actions';
import {
  addGroup,
  emptyPhone,
  markGroupsBackedUp,
  openGroup,
  openState,
  renameGroup,
  restoreGroups,
  sessionsNotBackedUp,
  switchGroup,
  withOpenState,
} from '../../src/store/groups';
import { BackupError, makeBackup, readBackup } from '../../src/storage/backup';
import { firstLoad } from '../../src/storage/storage';
import { emptyState, type AppState, type Phone } from '../../src/store/types';

const T = (hhmm: string, day = '17') => new Date(`2026-12-${day}T${hhmm}:00+05:30`);
let next = 0;
const ids = () => `id${++next}`;

/** Changes the open group. */
const change = (p: Phone, f: (s: AppState) => AppState) => withOpenState(p, f(openState(p)));

/** Plays a one-round session with 8 players in the open group, and leaves it running. */
function play(p: Phone, sessionId: string, day = '17'): Phone {
  return change(p, (s0) => {
    let s = s0;
    for (let i = s.players.length + 1; i <= 8; i++) s = addPlayer(s, `Player ${i}`, `${sessionId}-p${i}`);
    s = startSession(s, sessionId, T('19:00', day));
    for (const pl of s.players) s = toggleHere(s, pl.id, T('19:05', day));
    s = makeRound(s, makeRng(1));
    return setWinner(s, 1, 1, 'A');
  });
}

/** Tuesday (1 ended session) and Pickle (1 ended session). Pickle is open. */
function twoGroups(): Phone {
  let p = renameGroup(emptyPhone('tue'), 'tue', 'Tuesday badminton');
  p = change(play(p, 'tue-1'), endSession);
  p = addGroup(p, { name: 'Pickle', sport: 'pickleball', copyFrom: null }, () => 'pic');
  return change(play(p, 'pic-1'), endSession);
}
const group = (p: Phone, id: string) => p.groups.find((g) => g.id === id)!;

describe('data saved before groups', () => {
  it('becomes the first group with nothing lost', () => {
    let old = updateSettings(addPlayer(emptyState(), 'Asha', 'a'), { winPoints: 70, timeZone: 'UTC', courtNames: ['A'] });
    old = { ...startSession(old, 's1', T('19:00')), lastBackupAt: '2026-12-01T00:00:00.000Z' };
    const p = firstLoad(undefined, old);
    expect(p.groups.length).toBe(1);
    expect(openState(p)).toMatchObject(old);
    expect(p.oldCopyGroupId).toBe(p.openGroupId);
  });

  it('is not read again once groups are saved, and a new phone starts with one empty group', () => {
    const p = twoGroups();
    expect(firstLoad(p, emptyState())).toBe(p);
    const fresh = firstLoad(undefined, undefined);
    expect(fresh.groups.map((g) => g.name)).toEqual(['My group']);
    expect(fresh.oldCopyGroupId).toBeNull();
  });
});

describe('groups', () => {
  it('nothing done in one group changes another', () => {
    const before = twoGroups();
    let p = play(before, 'pic-2', '18');
    p = change(p, (s) => updateSettings(s, { winPoints: 10, usualCourts: 5 }));
    expect(group(p, 'tue')).toEqual(group(before, 'tue'));
  });

  it('time zone, time format and reminder are shared; the rest is not', () => {
    const p = change(twoGroups(), (s) => updateSettings(s, { hour12: false, lossPoints: 0 }));
    const other = openState(switchGroup(p, 'tue')).settings;
    expect(other.hour12).toBe(false);
    expect(other.lossPoints).toBe(-50);
  });

  it('copied players get new ids, and hidden ones are left out', () => {
    let p = twoGroups();
    p = { ...p, groups: p.groups.map((g) => (g.id === 'tue' ? { ...g, players: g.players.map((x, i) => ({ ...x, hidden: i === 0 })) } : g)) };
    p = addGroup(p, { name: 'Sunday', sport: 'badminton', copyFrom: 'tue' }, ids);
    const sunday = openGroup(p);
    expect(sunday.name).toBe('Sunday');
    expect(sunday.players.map((x) => x.name)).toEqual(group(p, 'tue').players.slice(1).map((x) => x.name));
    const tue = new Set(group(p, 'tue').players.map((x) => x.id));
    expect(sunday.players.some((x) => tue.has(x.id))).toBe(false);
    expect(sunday.sessions).toEqual([]);
  });

  it('refuses empty, long and repeated names', () => {
    const p = twoGroups();
    expect(() => renameGroup(p, 'tue', '  ')).toThrow(UserError);
    expect(() => renameGroup(p, 'tue', 'x'.repeat(31))).toThrow(UserError);
    expect(() => renameGroup(p, 'tue', ' pickle ')).toThrow(/already a group/);
    expect(renameGroup(p, 'tue', 'tuesday BADMINTON').groups[0].name).toBe('tuesday BADMINTON');
  });

  it('switching, adding and restoring wait until the session ends', () => {
    const p = play(twoGroups(), 'pic-2');
    expect(() => switchGroup(p, 'tue')).toThrow(/End this session first/);
    expect(() => addGroup(p, { name: 'X', sport: 'tennis', copyFrom: null }, ids)).toThrow(/End this session first/);
    expect(() => restoreGroups(p, [{ group: group(p, 'tue'), replaceId: 'tue' }], p.shared, ids)).toThrow(/End this session first/);
  });
});

describe('backup of one group or everything', () => {
  it('names the file after what is in it', () => {
    const p = twoGroups();
    expect(makeBackup(p, 'tue', T('22:00')).name).toBe('pairplay-tuesday-badminton-2026-12-17.json');
    expect(makeBackup(p, null, T('22:00')).name).toBe('pairplay-all-2026-12-17.json');
    expect(makeBackup(renameGroup(p, 'tue', 'रविवार'), 'tue', T('22:00')).name).toBe('pairplay-रविवार-2026-12-17.json');
  });

  it('holds only the chosen group', () => {
    const p = twoGroups();
    expect(readBackup(makeBackup(p, 'tue', T('22:00')).text).groups.map((g) => g.id)).toEqual(['tue']);
    expect(readBackup(makeBackup(p, null, T('22:00')).text).groups.map((g) => g.id)).toEqual(['tue', 'pic']);
  });

  it('restores one group and leaves the others as they were', () => {
    const before = twoGroups();
    const file = readBackup(makeBackup(before, null, T('22:00')).text);
    let p = change(play(before, 'pic-2', '18'), endSession);
    p = change(play(switchGroup(p, 'tue'), 'tue-2', '19'), endSession);
    const after = restoreGroups(p, [{ group: file.groups[0], replaceId: 'tue' }], file.shared, ids);
    expect(group(after, 'tue').sessions).toEqual(group(before, 'tue').sessions);
    expect(group(after, 'pic')).toEqual(group(p, 'pic'));
  });

  it('a backup made during a session comes back with the session ended', () => {
    const p = play(twoGroups(), 'pic-2');
    const back = readBackup(makeBackup(p, 'pic', T('22:00')).text).groups[0];
    expect(back.sessions.every((s) => s.ended)).toBe(true);
    expect(back.currentSessionId).toBeNull();
  });

  it('on a new phone, brings everything back and leaves no empty group behind', () => {
    const before = change(twoGroups(), (s) => updateSettings(s, { timeZone: 'Asia/Dubai' }));
    const file = readBackup(makeBackup(before, null, T('22:00')).text);
    const p = restoreGroups(emptyPhone('new'), file.groups.map((g) => ({ group: g, replaceId: null })), file.shared, ids);
    expect(p.groups.map((g) => g.name)).toEqual(['Tuesday badminton', 'Pickle']);
    expect(p.shared.timeZone).toBe('Asia/Dubai');
    expect(p.groups.some((g) => g.id === p.openGroupId)).toBe(true);
  });

  it('gives an added group a free name', () => {
    const p = twoGroups();
    const copy = { ...group(p, 'tue'), id: 'other' };
    expect(restoreGroups(p, [{ group: copy, replaceId: null }], p.shared, ids).groups[2].name).toBe('Tuesday badminton 2');
  });

  it('refuses damaged files', () => {
    const good = JSON.parse(makeBackup(twoGroups(), null, T('22:00')).text);
    const broken: ((f: typeof good) => void)[] = [
      (f) => (f.groups = []),
      (f) => delete f.groups,
      (f) => delete f.shared,
      (f) => delete f.groups[1].players,
      (f) => delete f.groups[1].name,
      (f) => (f.groups[1].id = f.groups[0].id),
      (f) => (f.groups[0].settings.sport = 'chess'),
      (f) => f.groups[1].players.pop(),
    ];
    for (const damage of broken) {
      const copy = structuredClone(good);
      damage(copy);
      expect(() => readBackup(JSON.stringify(copy)), damage.toString()).toThrow(BackupError);
    }
  });

  it('counts sessions that are not in the last backup', () => {
    let p = twoGroups();
    expect(sessionsNotBackedUp(openGroup(p))).toBe(1);
    p = markGroupsBackedUp(p, ['pic'], T('22:00'));
    expect(sessionsNotBackedUp(openGroup(p))).toBe(0);
    expect(sessionsNotBackedUp(group(p, 'tue'))).toBe(1);
    // A session still running at backup time may have changed since.
    p = markGroupsBackedUp(play(p, 'pic-2', '18'), ['pic'], T('20:00', '18'));
    p = change(p, endSession);
    expect(sessionsNotBackedUp(openGroup(p))).toBe(1);
  });
});
