import { Fragment } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { makeRng } from './rules';
import { backupDue, currentSession, UserError } from './store/actions';
import { groupState, openGroup, openState, withOpenState } from './store/groups';
import type { AppState, Group, Phone } from './store/types';
import type { Backup } from './storage/backup';
import type { Storage } from './storage/storage';
import { PlayersScreen } from './screens/Players';
import { RoundScreen } from './screens/Round';
import { PointsScreen } from './screens/Points';
import { SettingsScreen } from './screens/Settings';
import { GroupsScreen, NewGroupScreen } from './screens/Groups';
import { RestoreScreen, SaveBackupScreen } from './screens/Backup';
import { DeleteGroupScreen, ResetScreen } from './screens/Reset';

export type Tab = 'players' | 'round' | 'points' | 'settings';

/** Screens opened from a tab or the top band. Each has its own Cancel button, and no tab bar. */
export type Page = 'groups' | 'new-group' | 'save-backup' | 'restore' | 'reset' | 'delete-group';

const tabs: [Tab, string][] = [
  ['players', 'Tonight'],
  ['round', 'Round'],
  ['points', 'Points'],
  ['settings', 'Settings'],
];

/** Runs a change, saves it, and shows a plain message if the change is refused. */
export type Run = (change: (s: AppState) => AppState) => boolean;
/** The same, for changes to the groups themselves. */
export type RunPhone = (change: (p: Phone) => Phone) => boolean;

export interface AppProps {
  storage: Storage;
  /** Tests pass a fixed clock and seed; the app uses the real ones. */
  now?: () => Date;
  seed?: () => number;
}

export function App({ storage, now = () => new Date(), seed = () => Date.now() }: AppProps) {
  const [phone, setPhone] = useState<Phone | null>(null);
  const [tab, setTab] = useState<Tab>('players');
  const [page, setPage] = useState<Page | null>(null);
  const [backup, setBackup] = useState<Backup | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const latest = useRef<Phone | null>(null);

  useEffect(() => {
    storage.load().then((p) => {
      latest.current = p;
      setPhone(p);
    });
  }, [storage]);

  const runPhone: RunPhone = (change) => {
    const current = latest.current;
    if (!current) return false;
    try {
      const next = change(current);
      latest.current = next;
      setPhone(next);
      setMessage(null);
      void storage.save(next);
      return true;
    } catch (e) {
      if (e instanceof UserError) {
        setMessage(e.message);
        return false;
      }
      throw e;
    }
  };
  const run: Run = (change) => runPhone((p) => withOpenState(p, change(openState(p))));

  if (!phone) return <div class="loading">Loading…</div>;

  const group = openGroup(phone);
  const state = openState(phone);
  const running = currentSession(state) !== null;

  const goTo = (to: Tab) => {
    setPage(null);
    setTab(to);
  };
  /** Opens a page. Everything except saving a backup has to wait until the session ends. */
  const openPage = (to: Page, why?: string) => {
    if (why && running) {
      setMessage(`End this session first to ${why}.`);
      return;
    }
    setMessage(null);
    setPage(to);
  };
  const openRestore = (b: Backup) => {
    setBackup(b);
    openPage('restore', 'restore');
  };

  const ctx: ScreenProps = { state, run, now, rng: () => makeRng(seed()), goTo, phone, group, runPhone, openPage, openRestore, storage };
  const anyBackupDue = phone.groups.some((g) => backupDue(groupState(phone, g), now()));

  return (
    <div class="app">
      <div class="brand">
        <span class="brand-name">
          Pair<span>Play</span>
        </span>
        <button
          type="button"
          class="brand-group"
          aria-label={`Group: ${group.name}. ${running ? 'Locked while a session is running' : 'Change group'}`}
          onClick={() => openPage('groups', 'change group')}
        >
          <span class="brand-group-name">{group.name}</span>
          {running ? (
            <svg width="12" height="14" viewBox="0 0 12 14" fill="none" stroke="#c9cfdb" stroke-width="1.6" aria-hidden="true">
              <rect x="1" y="6" width="10" height="7" rx="1.5" />
              <path d="M3 6V4a3 3 0 0 1 6 0v2" />
            </svg>
          ) : (
            <svg width="12" height="8" viewBox="0 0 12 8" fill="none" stroke="#ffc400" stroke-width="2" aria-hidden="true">
              <path d="M1 1l5 5 5-5" />
            </svg>
          )}
        </button>
      </div>
      {message && (
        <div class="message" role="alert">
          <span>{message}</span>
          <button type="button" class="link" onClick={() => setMessage(null)}>
            OK
          </button>
        </div>
      )}
      {page === null && (
        // A new key for each group, so nothing typed for one group is left showing in another.
        <Fragment key={group.id}>
          {tab === 'players' && <PlayersScreen {...ctx} />}
          {tab === 'round' && <RoundScreen {...ctx} />}
          {tab === 'points' && <PointsScreen {...ctx} />}
          {tab === 'settings' && <SettingsScreen {...ctx} />}
        </Fragment>
      )}
      {page === 'groups' && <GroupsScreen {...ctx} />}
      {page === 'new-group' && <NewGroupScreen {...ctx} />}
      {page === 'save-backup' && <SaveBackupScreen {...ctx} />}
      {page === 'restore' && backup && <RestoreScreen {...ctx} backup={backup} />}
      {page === 'reset' && <ResetScreen {...ctx} />}
      {page === 'delete-group' && <DeleteGroupScreen {...ctx} />}
      {page === null && <nav class="tabs" aria-label="Screens">
        {tabs.map(([id, label]) => (
          <button type="button" key={id} class={tab === id ? 'active' : ''} aria-current={tab === id} onClick={() => goTo(id)}>
            {label}
            {id === 'settings' && anyBackupDue && <span class="dot" aria-hidden="true" title="Backup due" />}
          </button>
        ))}
      </nav>}
    </div>
  );
}

export interface ScreenProps {
  state: AppState;
  run: Run;
  now: () => Date;
  rng: () => ReturnType<typeof makeRng>;
  goTo: (tab: Tab) => void;
  phone: Phone;
  /** The open group. `state` is the same group with the shared settings filled in. */
  group: Group;
  runPhone: RunPhone;
  openPage: (page: Page, why?: string) => void;
  openRestore: (backup: Backup) => void;
  storage: Storage;
}
