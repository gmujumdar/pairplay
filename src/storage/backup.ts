import type { Winner } from '../rules';
import { updateSettings } from '../store/actions';
import { emptyState, sports, type AppState, type Player, type Session, type Settings } from '../store/types';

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
  format: 1;
  savedAt: string;
  data: AppState;
}

export function makeBackup(state: AppState, now: Date): { name: string; text: string } {
  const savedAt = isoWithOffset(now, state.settings.timeZone);
  const file: BackupFile = { app: 'pairplay', format: 1, savedAt, data: { ...state, lastBackupAt: now.toISOString() } };
  return { name: `pairplay-backup-${savedAt.slice(0, 10)}.json`, text: JSON.stringify(file, null, 2) };
}

export class BackupError extends Error {}

/** Reads and checks a backup file. Throws BackupError with a plain message if anything is wrong with it. */
export function readBackup(text: string): AppState {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new BackupError('This file is not a PairPlay backup (it could not be read).');
  }
  if (!isObject(parsed) || parsed.app !== 'pairplay') throw new BackupError('This file is not a PairPlay backup.');
  if (typeof parsed.format !== 'number' || parsed.format > 1) {
    throw new BackupError('This backup was made by a newer version of PairPlay. Reload the app and try again.');
  }
  need(isObject(parsed.data));
  return checkData(parsed.data);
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

function checkData(g: Obj): AppState {
  need(Array.isArray(g.players) && Array.isArray(g.sessions));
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
    format: 1,
    players: players as Player[],
    sessions: sessions as Session[],
    currentSessionId: typeof g.currentSessionId === 'string' ? g.currentSessionId : null,
    settings: checkSettings(g.settings),
    lastBackupAt: isTime(g.lastBackupAt) ? g.lastBackupAt : null,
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
