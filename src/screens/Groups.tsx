import { useState } from 'preact/hooks';
import type { ScreenProps } from '../app';
import { addGroup, MAX_GROUP_NAME, switchGroup } from '../store/groups';
import { newId } from '../store/ids';
import { sports, type Sport } from '../store/types';
import { count, sportNames } from './words';

export function GroupsScreen({ phone, runPhone, goTo, openPage }: ScreenProps) {
  return (
    <>
      <PageHeader title="Groups" sub="Each has its own players, points and settings" cancel={() => goTo('players')} />
      <main class="screen single">
        <ul class="card list">
          {phone.groups.map((g) => (
            <li key={g.id}>
              <button
                type="button"
                class="group-row"
                onClick={() => {
                  if (runPhone((p) => switchGroup(p, g.id))) goTo('players');
                }}
              >
                <span>
                  {g.name}
                  <span class="hint">
                    {sportNames[g.settings.sport]} · {count(g.players.length, 'player')} · {count(g.sessions.length, 'session')}
                  </span>
                </span>
                {g.id === phone.openGroupId && <span class="tag open">Open now</span>}
              </button>
            </li>
          ))}
        </ul>
        <button type="button" class="secondary" onClick={() => openPage('new-group', 'add a group')}>
          + New group
        </button>
        <p class="hint">You can change group only when no session is running.</p>
      </main>
    </>
  );
}

export function NewGroupScreen({ phone, runPhone, goTo, openPage }: ScreenProps) {
  const [name, setName] = useState('');
  const [sport, setSport] = useState<Sport>('badminton');
  const [copyFrom, setCopyFrom] = useState<string | null>(null);
  const sources = phone.groups
    .map((g) => ({ id: g.id, name: g.name, players: g.players.filter((p) => !p.hidden).length }))
    .filter((g) => g.players > 0);

  const create = (e: Event) => {
    e.preventDefault();
    if (runPhone((p) => addGroup(p, { name, sport, copyFrom }, newId))) goTo('players');
  };

  return (
    <>
      <PageHeader title="New group" sub="You can change this later in Settings" cancel={() => openPage('groups')} />
      <main class="screen single">
        <form class="stack" onSubmit={create}>
          <label class="field">
            Group name
            <input value={name} maxLength={MAX_GROUP_NAME} autocomplete="off" placeholder="e.g. Sunday badminton" onInput={(e) => setName(e.currentTarget.value)} />
          </label>
          <label class="field">
            Sport
            <select value={sport} onChange={(e) => setSport(e.currentTarget.value as Sport)}>
              {sports.map((s) => (
                <option value={s} key={s}>
                  {sportNames[s]}
                </option>
              ))}
            </select>
          </label>
          {sources.length > 0 && (
            <fieldset class="choices">
              <legend>Players</legend>
              <Choice name="copy" checked={copyFrom === null} pick={() => setCopyFrom(null)} title="Start with an empty list" hint="Add names on the Tonight screen" />
              {sources.map((g) => (
                <Choice
                  key={g.id}
                  name="copy"
                  checked={copyFrom === g.id}
                  pick={() => setCopyFrom(g.id)}
                  title={`Copy names from ${g.name}`}
                  hint={`${count(g.players, 'name')}, starting at 0 points`}
                />
              ))}
            </fieldset>
          )}
          <button type="submit" class="primary">
            Create group
          </button>
        </form>
      </main>
    </>
  );
}

/** Header of a page opened from a tab: title, one line, and Cancel. */
export function PageHeader({ title, sub, cancel }: { title: string; sub: string; cancel: () => void }) {
  return (
    <header class="bar">
      <div class="bar-top">
        <div>
          <h1>{title}</h1>
          <p class="sub">{sub}</p>
        </div>
        <button type="button" class="cancel" onClick={cancel}>
          Cancel
        </button>
      </div>
    </header>
  );
}

export function Choice(props: { name: string; checked: boolean; pick: () => void; title: string; hint: string }) {
  return (
    <label class={`choice${props.checked ? ' picked' : ''}`}>
      <input type="radio" name={props.name} checked={props.checked} onChange={props.pick} />
      <span>
        {props.title}
        <span class="hint">{props.hint}</span>
      </span>
    </label>
  );
}
