import { describe, expect, it } from 'vitest';
import { addPlayer, startSession, updateSettings } from '../../src/store/actions';
import { addGroup, confirmed, deleteGroup, emptyPhone, openGroup, openState, renameGroup, resetEverything, resetGroup, withOpenState } from '../../src/store/groups';
import type { Phone } from '../../src/store/types';

/** Two groups with players; "Pickle" is open. "Tuesday" came from data saved before groups. */
function phone(): Phone {
  let p: Phone = { ...renameGroup(emptyPhone('tue'), 'tue', 'Tuesday'), oldCopyGroupId: 'tue' };
  p = withOpenState(p, addPlayer(openState(p), 'Asha', 'a'));
  p = addGroup(p, { name: 'Pickle', sport: 'pickleball', copyFrom: null }, () => 'pic');
  return withOpenState(p, updateSettings(addPlayer(openState(p), 'Ben', 'b'), { winPoints: 10, hour12: false }));
}

describe('reset', () => {
  it('empties one group but keeps its place, name and sport', () => {
    const before = phone();
    const p = resetGroup(before, 'pic');
    const g = openGroup(p);
    expect([g.id, g.name, g.settings.sport]).toEqual(['pic', 'Pickle', 'pickleball']);
    expect(g.players).toEqual([]);
    expect(g.sessions).toEqual([]);
    expect(g.settings.winPoints).toBe(50);
    expect(p.groups[0]).toEqual(before.groups[0]);
    expect(p.shared.hour12).toBe(false);
  });

  it('everything leaves one empty group and default settings', () => {
    const p = resetEverything(phone(), () => 'new');
    expect(p).toEqual(emptyPhone('new'));
  });

  it('forgets the copy of the old data only when its group is cleared', () => {
    expect(resetGroup(phone(), 'pic').oldCopyGroupId).toBe('tue');
    expect(resetGroup(phone(), 'tue').oldCopyGroupId).toBeNull();
    expect(deleteGroup(phone(), 'tue', () => 'new').oldCopyGroupId).toBeNull();
    expect(resetEverything(phone(), () => 'n').oldCopyGroupId).toBeNull();
  });

  it('waits until the session ends', () => {
    const p = phone();
    const running = withOpenState(p, startSession(openState(p), 's', new Date()));
    for (const f of [() => resetGroup(running, 'pic'), () => resetEverything(running, () => 'n'), () => deleteGroup(running, 'pic', () => 'new')]) {
      expect(f).toThrow(/End this session first/);
    }
  });
});

describe('delete group', () => {
  it('removes it and opens another', () => {
    const before = phone();
    const p = deleteGroup(before, 'pic', () => 'new');
    expect(p.groups).toEqual([before.groups[0]]);
    expect(p.openGroupId).toBe('tue');
  });
  it('leaves a new empty group when it was the only one, and keeps the shared settings', () => {
    const before = phone();
    const only = { ...before, groups: [before.groups[1]], openGroupId: 'pic', shared: { ...before.shared, hour12: false } };
    const p = deleteGroup(only, 'pic', () => 'new');
    expect(p.groups).toEqual([openGroup(emptyPhone('new'))]);
    expect(p.openGroupId).toBe('new');
    expect(p.shared.hour12).toBe(false);
  });
});

describe('typed confirmation', () => {
  it('ignores capitals and extra spaces, and nothing else', () => {
    const g = { ...openGroup(emptyPhone('x')), name: 'Tuesday badminton' };
    expect(confirmed('  tuesday  BADMINTON ', g)).toBe(true);
    expect(confirmed('tuesday', g)).toBe(false);
    expect(confirmed('', g)).toBe(false);
    expect(confirmed('reset', null)).toBe(true);
    expect(confirmed('Tuesday badminton', null)).toBe(false);
  });
});
