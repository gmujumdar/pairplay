import { upgrade } from './storage';
import type { AppState } from '../store/types';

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

/** Reads a backup file. Throws BackupError with a plain message if it isn't one. */
export function readBackup(text: string): AppState {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new BackupError('This file is not a PairPlay backup (it could not be read).');
  }
  const file = parsed as Partial<BackupFile>;
  if (!file || file.app !== 'pairplay' || typeof file.data !== 'object') {
    throw new BackupError('This file is not a PairPlay backup.');
  }
  if (typeof file.format !== 'number' || file.format > 1) {
    throw new BackupError('This backup was made by a newer version of PairPlay. Reload the app and try again.');
  }
  return upgrade(file.data);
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
