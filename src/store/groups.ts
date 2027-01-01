import { addPlayer, currentSession, UserError } from './actions';
import {
  defaultSettings,
  emptyState,
  type AppState,
  type Group,
  type GroupSettings,
  type Phone,
  type SharedSettings,
  type Sport,
} from './types';

/**
 * Groups: each has its own players, sessions, points and settings.
 * The screens and actions.ts only ever see one group, through openState() and withOpenState().
 */

export const DEFAULT_GROUP_NAME = 'My group';
export const MAX_GROUP_NAME = 30;

const tidy = (name: string) => name.trim().replace(/\s+/g, ' ');
const same = (a: string, b: string) => tidy(a).toLowerCase() === tidy(b).toLowerCase();

export function splitSettings(s: AppState['settings']): { own: GroupSettings; shared: SharedSettings } {
  const { timeZone, hour12, backupReminderDays, ...own } = s;
  return { own, shared: { timeZone, hour12, backupReminderDays } };
}

export function groupFromState(state: AppState, id: string, name: string): Group {
  return {
    id,
    name,
    players: state.players,
    sessions: state.sessions,
    currentSessionId: state.currentSessionId,
    settings: splitSettings(state.settings).own,
    lastBackupAt: state.lastBackupAt,
    runningAtBackup: state.runningAtBackup ?? null,
  };
}

export const emptyGroup = (id: string, name = DEFAULT_GROUP_NAME): Group => groupFromState(emptyState(), id, name);

export function emptyPhone(id: string): Phone {
  return { format: 2, groups: [emptyGroup(id)], openGroupId: id, shared: splitSettings(defaultSettings).shared, oldCopyGroupId: null };
}

/** Data saved before groups existed becomes the first group. */
export function phoneFromOldState(state: AppState, id: string): Phone {
  return {
    format: 2,
    groups: [groupFromState(state, id, DEFAULT_GROUP_NAME)],
    openGroupId: id,
    shared: splitSettings(state.settings).shared,
    oldCopyGroupId: id,
  };
}

// ---- One group at a time ----

export function openGroup(phone: Phone): Group {
  return phone.groups.find((g) => g.id === phone.openGroupId) ?? phone.groups[0];
}

export function groupState(phone: Phone, group: Group): AppState {
  return {
    format: 1,
    players: group.players,
    sessions: group.sessions,
    currentSessionId: group.currentSessionId,
    settings: { ...group.settings, ...phone.shared },
    lastBackupAt: group.lastBackupAt,
    runningAtBackup: group.runningAtBackup,
  };
}

export const openState = (phone: Phone): AppState => groupState(phone, openGroup(phone));

/** Puts a changed open group back. Shared settings change for every group. */
export function withOpenState(phone: Phone, state: AppState): Phone {
  const open = openGroup(phone);
  const changed = groupFromState(state, open.id, open.name);
  return {
    ...phone,
    groups: phone.groups.map((g) => (g.id === open.id ? changed : g)),
    shared: splitSettings(state.settings).shared,
  };
}

// ---- Changing groups ----

export function sessionRunning(phone: Phone): boolean {
  return phone.groups.some((g) => currentSession(groupState(phone, g)) !== null);
}

/** Groups can't be switched, added, restored, reset or deleted in the middle of a session. */
export function needNoSession(phone: Phone, what: string) {
  if (sessionRunning(phone)) throw new UserError(`End this session first to ${what}.`);
}

function checkName(phone: Phone, rawName: string, exceptId?: string): string {
  const name = tidy(rawName);
  if (!name) throw new UserError('Type a group name first.');
  if (name.length > MAX_GROUP_NAME) throw new UserError(`Keep the group name to ${MAX_GROUP_NAME} letters or fewer.`);
  const clash = phone.groups.find((g) => g.id !== exceptId && same(g.name, name));
  if (clash) throw new UserError(`There is already a group called ${clash.name}.`);
  return name;
}

export function switchGroup(phone: Phone, id: string): Phone {
  if (id === phone.openGroupId) return phone;
  needNoSession(phone, 'change group');
  if (!phone.groups.some((g) => g.id === id)) throw new UserError('That group no longer exists.');
  return { ...phone, openGroupId: id };
}

export function renameGroup(phone: Phone, id: string, rawName: string): Phone {
  const name = checkName(phone, rawName, id);
  return { ...phone, groups: phone.groups.map((g) => (g.id === id ? { ...g, name } : g)) };
}

/** Adds a group and opens it. Copied players get new ids, so points never mix between groups. */
export function addGroup(
  phone: Phone,
  input: { name: string; sport: Sport; copyFrom: string | null },
  newId: () => string,
): Phone {
  needNoSession(phone, 'add a group');
  const name = checkName(phone, input.name);
  let state: AppState = { ...emptyState(), settings: { ...defaultSettings, sport: input.sport } };
  const source = input.copyFrom ? phone.groups.find((g) => g.id === input.copyFrom) : undefined;
  for (const p of source?.players ?? []) if (!p.hidden) state = addPlayer(state, p.name, newId());
  const group = groupFromState(state, newId(), name);
  return { ...phone, groups: [...phone.groups, group], openGroupId: group.id };
}

// ---- Reset and delete ----

/** What the organiser types to confirm. Capitals and extra spaces don't matter. */
export const confirmWord = (group: Group | null) => (group ? group.name : 'RESET');
export const confirmed = (typed: string, group: Group | null) => same(typed, confirmWord(group));

/** Empties a group. It stays in the list with the same id, name and sport. */
export function resetGroup(phone: Phone, id: string): Phone {
  needNoSession(phone, 'reset');
  const groups = phone.groups.map((g) => {
    if (g.id !== id) return g;
    const empty = emptyGroup(g.id, g.name);
    return { ...empty, settings: { ...empty.settings, sport: g.settings.sport } };
  });
  return { ...phone, groups, oldCopyGroupId: phone.oldCopyGroupId === id ? null : phone.oldCopyGroupId };
}

/** Removes every group and setting. The app starts again with one empty group. */
export function resetEverything(phone: Phone, newId: () => string): Phone {
  needNoSession(phone, 'reset');
  return emptyPhone(newId());
}

/** Removes a group. If it was the only one, the app starts again with a new empty group. */
export function deleteGroup(phone: Phone, id: string, newId: () => string): Phone {
  needNoSession(phone, 'delete a group');
  const left = phone.groups.filter((g) => g.id !== id);
  const groups = left.length > 0 ? left : [emptyGroup(newId())];
  return {
    ...phone,
    groups,
    openGroupId: phone.openGroupId === id ? groups[0].id : phone.openGroupId,
    oldCopyGroupId: phone.oldCopyGroupId === id ? null : phone.oldCopyGroupId,
  };
}

// ---- Backups ----

export const hasData = (g: Group) => g.players.length > 0 || g.sessions.length > 0;

/** Sessions that started after a group's last backup, or were still running when it was made. */
export function sessionsNotBackedUp(g: Group): number {
  const at = g.lastBackupAt ? new Date(g.lastBackupAt).getTime() : -Infinity;
  return g.sessions.filter((s) => s.id === g.runningAtBackup || new Date(s.startedAt).getTime() > at).length;
}

export function markGroupsBackedUp(phone: Phone, ids: string[], now: Date): Phone {
  return {
    ...phone,
    groups: phone.groups.map((g) =>
      ids.includes(g.id) ? { ...g, lastBackupAt: now.toISOString(), runningAtBackup: g.currentSessionId } : g,
    ),
  };
}

/** One group from a backup file, and where it goes: over a group on this phone, or added as a new one. */
export interface RestoreItem {
  group: Group;
  replaceId: string | null;
}

/** Brings back the chosen groups. Groups not chosen stay exactly as they are. */
export function restoreGroups(phone: Phone, items: RestoreItem[], shared: SharedSettings, newId: () => string): Phone {
  needNoSession(phone, 'restore');
  if (items.length === 0) throw new UserError('Pick at least one group to restore.');
  const targets = items.flatMap((i) => (i.replaceId ? [i.replaceId] : []));
  if (new Set(targets).size !== targets.length) throw new UserError('Two groups cannot replace the same group.');

  const fresh = !phone.groups.some(hasData);
  let groups = phone.groups;
  // A phone that has never been used holds one empty "My group". Don't leave it behind.
  if (fresh && groups.length === 1 && groups[0].name === DEFAULT_GROUP_NAME && targets.length === 0) groups = [];

  let firstId = '';
  for (const { group, replaceId } of items) {
    const old = replaceId ? groups.find((g) => g.id === replaceId) : undefined;
    const taken = groups.filter((g) => g !== old).map((g) => g.name);
    const id = old ? old.id : groups.some((g) => g.id === group.id) ? newId() : group.id;
    const restored = { ...group, id, name: freeName(group.name, taken) };
    groups = old ? groups.map((g) => (g === old ? restored : g)) : [...groups, restored];
    firstId ||= id;
  }
  return {
    ...phone,
    groups,
    openGroupId: firstId,
    shared: fresh ? shared : phone.shared,
    oldCopyGroupId: groups.some((g) => g.id === phone.oldCopyGroupId) ? phone.oldCopyGroupId : null,
  };
}

function freeName(name: string, taken: string[]): string {
  if (!taken.some((t) => same(t, name))) return name;
  for (let n = 2; ; n++) {
    const next = `${name.slice(0, MAX_GROUP_NAME - 4)} ${n}`;
    if (!taken.some((t) => same(t, next))) return next;
  }
}
