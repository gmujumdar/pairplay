import { useState } from 'preact/hooks';
import type { ScreenProps } from '../app';
import { confirmed, confirmWord, deleteGroup, hasData, resetEverything, resetGroup, sessionsNotBackedUp } from '../store/groups';
import { newId } from '../store/ids';
import type { Group } from '../store/types';
import { lastBackup, saveBackup } from './Backup';
import { Choice, PageHeader } from './Groups';
import { count } from './words';

export function ResetScreen(props: ScreenProps) {
  const { phone, group, runPhone, goTo } = props;
  const [all, setAll] = useState(false);
  const target = all ? null : group;
  const reset = () => {
    if (runPhone((p) => (all ? resetEverything(p, newId) : resetGroup(p, group.id)))) goTo('players');
  };
  return (
    <>
      <PageHeader title="Reset" sub="This can’t be undone without a backup" cancel={() => goTo('settings')} />
      <main class="screen single">
        <fieldset class="choices">
          <legend class="sr-only">What to reset</legend>
          <Choice name="what" checked={!all} pick={() => setAll(false)} title={`${group.name} only`} hint="Clears its players, sessions, points and settings. The empty group stays." />
          <Choice name="what" checked={all} pick={() => setAll(true)} title="Everything" hint={`Clears ${count(phone.groups.length, 'group')} and all settings on this phone`} />
        </fieldset>
        <ConfirmClear key={all ? 'all' : 'one'} {...props} target={target} action={all ? 'Reset everything' : `Reset ${group.name}`} onConfirm={reset} />
      </main>
    </>
  );
}

export function DeleteGroupScreen(props: ScreenProps) {
  const { phone, group, runPhone, goTo } = props;
  const only = phone.groups.length === 1;
  return (
    <>
      <PageHeader title="Delete group" sub={`Removes ${group.name} from the list`} cancel={() => goTo('settings')} />
      <main class="screen single">
        <p class="hint">
          Its players, sessions, points and settings are removed too.{' '}
          {only ? 'This is your only group, so the app then starts with a new, empty one.' : 'Your other groups are not touched.'} To keep the group and start fresh, use Reset.
        </p>
        <ConfirmClear
          {...props}
          target={group}
          action={`Delete ${group.name}`}
          onConfirm={() => {
            if (runPhone((p) => deleteGroup(p, group.id, newId))) goTo('players');
          }}
        />
      </main>
    </>
  );
}

/** Suggests a backup, then asks the organiser to type the group's name (or RESET for everything). */
function ConfirmClear(props: ScreenProps & { target: Group | null; action: string; onConfirm: () => void }) {
  const { phone, target, action, onConfirm } = props;
  const [typed, setTyped] = useState('');
  const [saved, setSaved] = useState<string | null>(null);
  const groups = (target ? [target] : phone.groups).filter(hasData);
  const ready = confirmed(typed, target);
  return (
    <form
      class="stack"
      onSubmit={(e) => {
        e.preventDefault();
        if (ready) onConfirm();
      }}
    >
      {groups.length > 0 && (
        <div class="note">
          <b>{saved ? 'Check your backup' : 'Save a backup first?'}</b>
          {saved ? (
            <div role="status">Downloading {saved}. Make sure the file is there before you go on.</div>
          ) : (
            groups.map((g) => {
              const lost = sessionsNotBackedUp(g);
              return (
                <div key={g.id}>
                  {target ? '' : `${g.name}: `}
                  {lastBackup(phone, g)}.{lost > 0 ? ` ${count(lost, 'session')} would be lost.` : ''}
                </div>
              );
            })
          )}
          <button type="button" class="secondary" onClick={() => setSaved(saveBackup(props, target?.id ?? null))}>
            {saved ? 'Save it again' : 'Save backup file'}
          </button>
        </div>
      )}
      <label class="field">
        Type {confirmWord(target)} to confirm
        <input value={typed} autocomplete="off" autocapitalize="off" spellcheck={false} onInput={(e) => setTyped(e.currentTarget.value)} />
      </label>
      <button type="submit" class="primary" disabled={!ready}>
        {action}
      </button>
    </form>
  );
}
