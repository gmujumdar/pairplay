import { useState } from 'preact/hooks';
import type { ScreenProps } from '../app';
import { hasData, markGroupsBackedUp, restoreGroups, type RestoreItem } from '../store/groups';
import { newId } from '../store/ids';
import { dateIn, formatDay, formatTime } from '../store/time';
import type { Group, Phone } from '../store/types';
import { downloadBackup, makeBackup, type Backup } from '../storage/backup';
import { Choice, PageHeader } from './Groups';
import { count } from './words';

export function lastBackup(phone: Phone, g: Group): string {
  return g.lastBackupAt ? `Last backup: ${formatDay(dateIn(phone.shared.timeZone, new Date(g.lastBackupAt)))}` : 'No backup yet';
}

/** Downloads a backup of one group (or everything, when groupId is null) and notes the date. Returns the file name. */
export function saveBackup({ phone, runPhone, now }: Pick<ScreenProps, 'phone' | 'runPhone' | 'now'>, groupId: string | null): string {
  const at = now();
  const { name, text, ids } = makeBackup(phone, groupId, at);
  downloadBackup(name, text);
  runPhone((p) => markGroupsBackedUp(p, ids, at));
  return name;
}

export function SaveBackupScreen(props: ScreenProps) {
  const { phone, group, goTo } = props;
  const [all, setAll] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  return (
    <>
      <PageHeader title="Save backup" sub="One file you can keep outside this phone" cancel={() => goTo('settings')} />
      <main class="screen single">
        <fieldset class="choices">
          <legend class="sr-only">What to back up</legend>
          <Choice
            name="what"
            checked={!all}
            pick={() => setAll(false)}
            title={`${group.name} only`}
            hint={`${count(group.players.length, 'player')} · ${count(group.sessions.length, 'session')}. ${lastBackup(phone, group)}`}
          />
          <Choice name="what" checked={all} pick={() => setAll(true)} title="Everything" hint={`${count(phone.groups.length, 'group')} in one file`} />
        </fieldset>
        <button type="button" class="primary" onClick={() => setSaved(saveBackup(props, all ? null : group.id))}>
          Save backup file
        </button>
        {saved && (
          <p class="note" role="status">
            Downloading {saved}. Check that the file is there, then keep a copy somewhere safe, such as Google Drive or WhatsApp to yourself.
          </p>
        )}
      </main>
    </>
  );
}

const ADD = 'add';

export function RestoreScreen({ phone, runPhone, goTo, backup }: ScreenProps & { backup: Backup }) {
  const { timeZone, hour12 } = phone.shared;
  const unused = phone.groups.length === 1 && !hasData(phone.groups[0]);
  const [picked, setPicked] = useState<string[]>(backup.groups.length === 1 ? [backup.groups[0].id] : []);
  // A file from before groups doesn't say which group it is, so the organiser chooses.
  const [oldInto, setOldInto] = useState(unused ? phone.groups[0].id : ADD);

  const onPhone = (g: Group) => phone.groups.find((x) => x.id === (backup.old ? oldInto : g.id));
  const chosen = backup.groups.filter((g) => picked.includes(g.id));
  const replaced = chosen.map(onPhone).filter((g): g is Group => !!g && hasData(g));
  const when = backup.savedAt
    ? `Backup from ${formatDay(dateIn(timeZone, new Date(backup.savedAt)))}, ${formatTime(backup.savedAt, timeZone, hour12)}`
    : 'Backup file';

  const restore = () => {
    const items: RestoreItem[] = chosen.map((g) => {
      const old = onPhone(g);
      // Data from before groups takes the name of the group it goes into.
      return { group: backup.old && old ? { ...g, name: old.name } : g, replaceId: old?.id ?? null };
    });
    if (runPhone((p) => restoreGroups(p, items, backup.shared, newId))) goTo('players');
  };

  return (
    <>
      <PageHeader title="Restore" sub={when} cancel={() => goTo('settings')} />
      <main class="screen single">
        {backup.old ? (
          <>
            <p class="hint">
              This file was made before groups: {count(backup.groups[0].players.length, 'player')}, {count(backup.groups[0].sessions.length, 'session')}.
            </p>
            <fieldset class="choices">
              <legend>Where should it go?</legend>
              <Choice name="into" checked={oldInto === ADD} pick={() => setOldInto(ADD)} title="Add as a new group" hint="Your groups stay as they are" />
              {phone.groups.map((g) => (
                <Choice
                  key={g.id}
                  name="into"
                  checked={oldInto === g.id}
                  pick={() => setOldInto(g.id)}
                  title={hasData(g) ? `Replace ${g.name}` : `Put it in ${g.name}`}
                  hint={hasData(g) ? `Now ${count(g.players.length, 'player')}, ${count(g.sessions.length, 'session')}` : 'Empty now'}
                />
              ))}
            </fieldset>
          </>
        ) : (
          <>
            <p class="hint">Tick the groups to bring back. Groups you leave unticked stay as they are.</p>
            <div class="choices">
              {backup.groups.map((g) => {
                const old = onPhone(g);
                const on = picked.includes(g.id);
                return (
                  <label class={`choice${on ? ' picked' : ''}`} key={g.id}>
                    <input type="checkbox" checked={on} onChange={() => setPicked(on ? picked.filter((x) => x !== g.id) : [...picked, g.id])} />
                    <span>
                      {g.name}
                      <span class="hint">
                        File: {count(g.sessions.length, 'session')}. {old ? `Phone: ${count(old.sessions.length, 'session')}` : 'Not on this phone'}
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
          </>
        )}
        {replaced.length > 0 && (
          <p class="note">
            {replaced.map((g) => g.name).join(', ')} on this phone will be replaced by the copy in the file. This can’t be undone.
          </p>
        )}
        <button type="button" class="primary" disabled={chosen.length === 0} onClick={restore}>
          Restore{chosen.length > 0 ? ` ${count(chosen.length, 'group')}` : ''}
        </button>
      </main>
    </>
  );
}
