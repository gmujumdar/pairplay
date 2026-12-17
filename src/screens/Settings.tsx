import { useState } from 'preact/hooks';
import type { ScreenProps } from '../app';
import { markBackedUp, updateSettings } from '../store/actions';
import { dateIn, formatDay } from '../store/time';
import type { Settings, Sport } from '../store/types';
import { BackupError, downloadBackup, makeBackup, readBackup } from '../storage/backup';

const sports: [Sport, string][] = [
  ['badminton', 'Badminton'],
  ['tennis', 'Tennis'],
  ['pickleball', 'Pickleball'],
  ['padel', 'Padel'],
  ['table-tennis', 'Table tennis'],
];

const zones: [string, string][] = [
  ['Asia/Kolkata', 'India (IST)'],
  ['Asia/Dubai', 'Dubai'],
  ['Asia/Singapore', 'Singapore'],
  ['Europe/London', 'London'],
  ['America/New_York', 'New York'],
  ['America/Los_Angeles', 'Los Angeles'],
  ['Australia/Sydney', 'Sydney'],
  ['UTC', 'UTC'],
];

export function SettingsScreen({ state, run, now }: ScreenProps) {
  const s = state.settings;
  const set = (change: Partial<Settings>) => run((st) => updateSettings(st, change));
  const [status, setStatus] = useState<string | null>(null);
  const last = state.lastBackupAt ? formatDay(dateIn(s.timeZone, new Date(state.lastBackupAt))) : null;

  const save = () => {
    const at = now();
    const { name, text } = makeBackup(state, at);
    downloadBackup(name, text);
    run((st) => markBackedUp(st, at));
    setStatus(`Saved ${name}. Keep it somewhere safe, e.g. Google Drive or WhatsApp to yourself.`);
  };

  const restore = async (e: Event) => {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    try {
      const data = readBackup(await file.text());
      const people = data.players.length;
      const sessions = data.sessions.length;
      if (!confirm(`Replace everything on this phone with this backup (${people} players, ${sessions} sessions)? This can't be undone.`)) return;
      run(() => data);
      setStatus(`Restored ${people} players and ${sessions} sessions.`);
    } catch (err) {
      setStatus(err instanceof BackupError ? err.message : 'That file could not be read.');
    }
  };

  // Number fields save when the organiser leaves the field.
  const num = (key: 'winPoints' | 'lossPoints' | 'usualCourts' | 'backupReminderDays', label: string) => (
    <input
      id={key}
      type="number"
      inputmode="numeric"
      class="num"
      aria-label={label}
      value={s[key]}
      onChange={(e) => {
        const ok = set({ [key]: Number(e.currentTarget.value) } as Partial<Settings>);
        if (!ok) e.currentTarget.value = String(s[key]);
      }}
    />
  );

  return (
    <>
      <header class="bar">
        <h1>Settings</h1>
        <p class="sub">Apply to every session on this phone</p>
      </header>
      <main class="screen single">
        <section class="group">
          <h2 class="section-title">Sport</h2>
          <div class="card">
            <div class="setting">
              <label for="sport">
                Sport<span class="hint">Changes wording only</span>
              </label>
              <select id="sport" value={s.sport} onChange={(e) => set({ sport: e.currentTarget.value as Sport })}>
                {sports.map(([v, l]) => (
                  <option value={v} key={v}>
                    {l}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </section>

        <section class="group">
          <h2 class="section-title">Date and time</h2>
          <div class="card">
            <div class="setting">
              <label for="tz">Time zone</label>
              <select id="tz" value={s.timeZone} onChange={(e) => set({ timeZone: e.currentTarget.value })}>
                {zones.map(([v, l]) => (
                  <option value={v} key={v}>
                    {l}
                  </option>
                ))}
              </select>
            </div>
            <div class="setting">
              <span id="fmt">Time format</span>
              <div class="segmented" role="group" aria-labelledby="fmt">
                <button type="button" aria-pressed={s.hour12} onClick={() => set({ hour12: true })}>
                  8:40 pm
                </button>
                <button type="button" aria-pressed={!s.hour12} onClick={() => set({ hour12: false })}>
                  20:40
                </button>
              </div>
            </div>
          </div>
        </section>

        <section class="group">
          <h2 class="section-title">Points and courts</h2>
          <div class="card">
            <div class="setting">
              <label for="winPoints">Points for a win</label>
              {num('winPoints', 'Points for a win')}
            </div>
            <div class="setting">
              <label for="lossPoints">
                Points for a loss<span class="hint">Changes apply from the next round</span>
              </label>
              {num('lossPoints', 'Points for a loss')}
            </div>
            <div class="setting">
              <label for="usualCourts">Usual number of courts</label>
              {num('usualCourts', 'Usual number of courts')}
            </div>
          </div>
        </section>

        <section class="group">
          <h2 class="section-title">Backup</h2>
          <div class="card">
            <div class="setting">
              <label for="backupReminderDays">
                Remind me after (days)<span class="hint">{last ? `Last backup: ${last}` : 'No backup yet'}</span>
              </label>
              {num('backupReminderDays', 'Backup reminder in days')}
            </div>
            <div class="buttons">
              <button type="button" class="dark grow" onClick={save}>
                Save backup file
              </button>
              <label class="secondary file grow">
                Restore
                <input type="file" accept="application/json,.json" class="sr-only" onChange={restore} />
              </label>
            </div>
            {status && (
              <p class="hint pad" role="status">
                {status}
              </p>
            )}
          </div>
        </section>
        <p class="about">
          <b>PairPlay</b> · Fair play, every pair.
        </p>
      </main>
    </>
  );
}
