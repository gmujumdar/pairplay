import { useEffect, useState } from 'preact/hooks';
import type { Run, ScreenProps } from '../app';
import { renamePlayer, setHidden, updateSettings } from '../store/actions';
import { MAX_GROUP_NAME, renameGroup } from '../store/groups';
import { dateIn, formatDay } from '../store/time';
import { sports, type Player, type Settings, type Sport } from '../store/types';
import { BackupError, readBackup } from '../storage/backup';
import { APP_VERSION } from '../version';
import { capital, placeWord, sportNames } from './words';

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

export function SettingsScreen({ state, run, phone, group, runPhone, openPage, openRestore, storage }: ScreenProps) {
  const s = state.settings;
  const set = (change: Partial<Settings>) => run((st) => updateSettings(st, change));
  const [status, setStatus] = useState<string | null>(null);
  const last = state.lastBackupAt ? formatDay(dateIn(s.timeZone, new Date(state.lastBackupAt))) : null;

  const pickFile = async (e: Event) => {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    try {
      openRestore(readBackup(await file.text()));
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
        <p class="sub">{group.name}</p>
      </header>
      <main class="screen single">
        <section class="group">
          <h2 class="section-title">This group</h2>
          <div class="card">
            <GroupName key={group.name} name={group.name} save={(name) => runPhone((p) => renameGroup(p, group.id, name))} />
            <div class="setting">
              <label for="sport">
                Sport<span class="hint">Changes wording only</span>
              </label>
              <select id="sport" value={s.sport} onChange={(e) => set({ sport: e.currentTarget.value as Sport })}>
                {sports.map((v) => (
                  <option value={v} key={v}>
                    {sportNames[v]}
                  </option>
                ))}
              </select>
            </div>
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
            <div class="setting">
              <label for="courtNames">
                {capital(placeWord(s.sport))} names<span class="hint">Separate with commas, e.g. A, B, C. Leave empty to use numbers.</span>
              </label>
              <input
                id="courtNames"
                type="text"
                class="names"
                autocomplete="off"
                defaultValue={s.courtNames.join(', ')}
                key={s.courtNames.join(',')}
                onChange={(e) => {
                  const list = e.currentTarget.value.split(',').map((x) => x.trim());
                  while (list.length > 0 && list[list.length - 1] === '') list.pop();
                  const ok = set({ courtNames: list });
                  if (!ok) e.currentTarget.value = s.courtNames.join(', ');
                }}
              />
            </div>
            <details class="roster-list">
              <summary class="setting">
                <span>
                  Players<span class="hint">{state.players.length} saved. Rename, hide or show.</span>
                </span>
              </summary>
            {state.players.length === 0 ? (
              <p class="hint pad top">No players yet. Add them on the Tonight screen.</p>
            ) : (
              state.players.map((p) => <RosterRow key={p.id} player={p} run={run} />)
            )}
              <p class="hint pad top">Hidden players leave the Tonight list but keep their points.</p>
            </details>
          </div>
        </section>

        <section class="group">
          <h2 class="section-title">All groups on this phone</h2>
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
            <div class="setting">
              <label for="backupReminderDays">
                Remind me after (days)<span class="hint">{last ? `${group.name}: last backup ${last}` : `${group.name}: no backup yet`}</span>
              </label>
              {num('backupReminderDays', 'Backup reminder in days')}
            </div>
            <div class="buttons">
              <button type="button" class="secondary grow" onClick={() => openPage('save-backup')}>
                Save backup
              </button>
              <label class="secondary file grow">
                Restore
                <input type="file" accept="application/json,.json" class="sr-only" onChange={pickFile} />
              </label>
            </div>
            <Protection storage={storage} />
            {status && (
              <p class="note inset" role="status">
                {status}
              </p>
            )}
          </div>
        </section>

        <section class="group">
          <h2 class="section-title">Clear data</h2>
          <div class="card">
            <div class="setting">
              <span>
                Reset<span class="hint">Empty this group, or everything</span>
              </span>
              <button type="button" class="small-btn danger" onClick={() => openPage('reset', 'reset')}>
                Reset…
              </button>
            </div>
            {phone.groups.length > 1 && (
              <div class="setting">
                <span>
                  Delete group<span class="hint">Remove {group.name} from the list</span>
                </span>
                <button type="button" class="small-btn danger" onClick={() => openPage('delete-group', 'delete a group')}>
                  Delete…
                </button>
              </div>
            )}
          </div>
        </section>

        <p class="about">
          <b>PairPlay</b> · Fair play, every pair.
          <br />
          Version {APP_VERSION}
        </p>
      </main>
    </>
  );
}

/** Its own component, so a late answer redraws only this line and not a field being typed in. */
function Protection({ storage }: Pick<ScreenProps, 'storage'>) {
  const [answer, setAnswer] = useState<boolean | null | undefined>(undefined);
  useEffect(() => {
    storage.isProtected().then(setAnswer);
  }, [storage]);
  return <p class="hint pad">{protectionText(answer)}</p>;
}

/** What the browser answered when asked to keep the data. Nothing is shown until it answers. */
function protectionText(answer: boolean | null | undefined): string {
  if (answer === undefined) return '';
  if (answer) return 'This browser agreed to keep your data. Still save a backup now and then.';
  return 'This browser may clear your data if you don’t use PairPlay for a while. Save a backup after every session.';
}

function GroupName({ name, save }: { name: string; save: (name: string) => boolean }) {
  const [text, setText] = useState(name);
  return (
    <form
      class="setting"
      onSubmit={(e) => {
        e.preventDefault();
        if (!save(text)) setText(name);
      }}
    >
      <label for="group-name">Group name</label>
      <input id="group-name" class="group-name" value={text} maxLength={MAX_GROUP_NAME} autocomplete="off" onInput={(e) => setText(e.currentTarget.value)} />
      {text.trim() !== name && (
        <button type="submit" class="small-btn">
          Save
        </button>
      )}
    </form>
  );
}

function RosterRow({ player, run }: { player: Player; run: Run }) {
  const [text, setText] = useState(player.name);
  const changed = text.trim() !== player.name;
  return (
    <form
      class="setting roster"
      onSubmit={(e) => {
        e.preventDefault();
        if (!run((s) => renamePlayer(s, player.id, text))) setText(player.name);
      }}
    >
      <input aria-label={`Name of ${player.name}`} value={text} onInput={(e) => setText(e.currentTarget.value)} class={player.hidden ? 'hidden-name' : ''} />
      {changed ? (
        <button type="submit" class="small-btn">
          Save
        </button>
      ) : (
        <button type="button" class="small-btn" onClick={() => run((s) => setHidden(s, player.id, !player.hidden))}>
          {player.hidden ? 'Show' : 'Hide'}
        </button>
      )}
    </form>
  );
}
