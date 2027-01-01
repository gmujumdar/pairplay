import type { Winner } from '../rules';
import { updateSettings } from '../store/actions';
import { markGroupsBackedUp, splitSettings } from '../store/groups';
import { emptyState, sports, type Group, type Phone, type Player, type Session, type Settings, type SharedSettings } from '../store/types';

/** ISO time with the time zone's offset, e.g. 2026-12-17T20:40:00+05:30, so a backup reads the same anywhere. */
export function isoWithOffset(at: Date, timeZone: string): string {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })
      .formatToParts(at)
      .map((p) => [p.type, p.value]),
  );
  const local = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second);
  const offsetMin = Math.round((local - Math.floor(at.getTime() / 1000) * 1000) / 60000);
  const sign = offsetMin >= 0 ? '+' : '-';
  const abs = Math.abs(offsetMin);
  const off = `${sign}${String(Math.floor(abs / 60)).padStart(2, '0')}:${String(abs % 60).padStart(2, '0')}`;
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:${parts.second}${off}`;
}

export interface BackupFile {
  app: 'pairplay';
  /** 2 = one or more groups. 1 = made before groups existed: one set of players and sessions. */
  format: 2;
  savedAt: string;
  shared: SharedSettings;
  groups: Group[];
}

/** "Tuesday badminton" → "tuesday-badminton". Keeps letters of any language. */
const fileWord = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '') || 'group';

/** A backup of one group, or of everything when groupId is null. */
export function makeBackup(phone: Phone, groupId: string | null, now: Date): { name: string; text: string; ids: string[] } {
  const savedAt = isoWithOffset(now, phone.shared.timeZone);
  const groups = phone.groups.filter((g) => groupId === null || g.id === groupId);
  const ids = groups.map((g) => g.id);
  const file: BackupFile = {
    app: 'pairplay',
    format: 2,
    savedAt,
    shared: phone.shared,
    groups: markGroupsBackedUp({ ...phone, groups }, ids, now).groups,
  };
  const what = groupId === null ? 'all' : fileWord(groups[0].name);
  return { name: `pairplay-${what}-${savedAt.slice(0, 10)}.json`, text: JSON.stringify(file, null, 2), ids };
}

export class BackupError extends Error {}

export interface Backup {
  savedAt: string | null;
  shared: SharedSettings;
  groups: Group[];
  /** True for a file made before groups existed: it has no group name or id of its own. */
  old: boolean;
}

/** Reads and checks a backup file. Throws BackupError with a plain message if anything is wrong with it. */
export function readBackup(text: string): Backup {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new BackupError('This file is not a PairPlay backup (it could not be read).');
  }
  if (!isObject(parsed) || parsed.app !== 'pairplay') throw new BackupError('This file is not a PairPlay backup.');
  if (typeof parsed.format !== 'number' || parsed.format > 2) {
    throw new BackupError('This backup was made by a newer version of PairPlay. Reload the app and try again.');
  }
  const savedAt = isTime(parsed.savedAt) ? parsed.savedAt : null;

  if (parsed.format === 1) {
    const data = parsed.data;
    need(isObject(data));
    const settings = checkSettings(data.settings);
    const group = checkGroup({ ...data, id: 'old-backup', name: 'Restored group', settings }, settings);
    return { savedAt, shared: splitSettings(settings).shared, groups: [group], old: true };
  }

  need(parsed.format === 2 && Array.isArray(parsed.groups) && parsed.groups.length > 0 && isObject(parsed.shared));
  const shared = parsed.shared;
  const groups = (parsed.groups as unknown[]).map((g) => {
    need(isObject(g) && isObject(g.settings));
    return checkGroup(g, checkSettings({ ...g.settings, ...shared }));
  });
  need(unique(groups.map((g) => g.id)));
  return { savedAt, shared: splitSettings(checkSettings(shared)).shared, groups, old: false };
}

// ---- Checks. A damaged file must be refused before anything on the phone changes. ----

type Obj = Record<string, unknown>;
const isObject = (x: unknown): x is Obj => typeof x === 'object' && x !== null && !Array.isArray(x);
const isText = (x: unknown): x is string => typeof x === 'string' && x !== '';
const isNumber = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const isTime = (x: unknown): x is string => typeof x === 'string' && !Number.isNaN(new Date(x).getTime());
const unique = (xs: unknown[]) => new Set(xs).size === xs.length;

function need(ok: boolean): asserts ok {
  if (!ok) throw new BackupError('This backup file is damaged or incomplete. Nothing was changed.');
}

/** Missing settings get their default (older files have fewer); wrong ones are refused. */
function checkSettings(raw: unknown): Settings {
  need(isObject(raw));
  try {
    const s = updateSettings(emptyState(), raw as Partial<Settings>).settings;
    need(typeof s.hour12 === 'boolean' && sports.includes(s.sport));
    return s;
  } catch (e) {
    if (e instanceof BackupError) throw e;
    return need(false) as never;
  }
}

function checkGroup(g: Obj, settings: Settings): Group {
  need(isText(g.id) && isText(g.name) && Array.isArray(g.players) && Array.isArray(g.sessions));
  const players = g.players as unknown[];
  need(players.every((p) => isObject(p) && isText(p.id) && isText(p.name) && typeof p.hidden === 'boolean'));
  const ids = new Set((players as Player[]).map((p) => p.id));
  need(ids.size === players.length);

  const known = (x: unknown) => typeof x === 'string' && ids.has(x);
  const pair = (x: unknown) => Array.isArray(x) && x.length === 2 && x.every(known);
  const game = (x: unknown) =>
    isObject(x) &&
    isNumber(x.court) &&
    pair(x.pairA) &&
    pair(x.pairB) &&
    ['A', 'B', 'none', null].includes(x.winner as Winner) &&
    isNumber(x.winPoints) &&
    isNumber(x.lossPoints) &&
    Array.isArray(x.swaps) &&
    x.swaps.every((w) => isObject(w) && known(w.out) && known(w.in));
  const round = (x: unknown) =>
    isObject(x) &&
    isNumber(x.number) &&
    Array.isArray(x.games) &&
    x.games.every(game) &&
    Array.isArray(x.sittingOut) &&
    x.sittingOut.every((o) => isObject(o) && known(o.player));
  const here = (x: unknown) =>
    isObject(x) && known(x.playerId) && isTime(x.arrivedAt) && isNumber(x.sitCount) && (x.leftAt === null || isTime(x.leftAt));
  const sessions = g.sessions as unknown[];
  need(
    sessions.every(
      (s) =>
        isObject(s) &&
        isText(s.id) &&
        typeof s.date === 'string' &&
        /^\d{4}-\d{2}-\d{2}$/.test(s.date) &&
        isTime(s.startedAt) &&
        isNumber(s.courts) &&
        Array.isArray(s.attendance) &&
        s.attendance.every(here) &&
        Array.isArray(s.rounds) &&
        s.rounds.every(round),
    ),
  );
  need(unique((sessions as Session[]).map((s) => s.id)));

  return {
    id: g.id,
    name: g.name,
    players: players as Player[],
    // A session that was running when the backup was made comes back ended.
    sessions: (sessions as Session[]).map((s) => ({ ...s, ended: true })),
    currentSessionId: null,
    settings: splitSettings(settings).own,
    lastBackupAt: isTime(g.lastBackupAt) ? g.lastBackupAt : null,
    runningAtBackup: null,
  };
}

/** Starts a download of the backup file in the browser. */
export function downloadBackup(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
