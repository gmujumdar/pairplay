import { useEffect, useRef, useState } from 'preact/hooks';
import { makeRng } from './rules';
import { backupDue, UserError } from './store/actions';
import type { AppState } from './store/types';
import type { Storage } from './storage/storage';
import { PlayersScreen } from './screens/Players';
import { RoundScreen } from './screens/Round';
import { PointsScreen } from './screens/Points';
import { SettingsScreen } from './screens/Settings';

export type Tab = 'players' | 'round' | 'points' | 'settings';

const tabs: [Tab, string][] = [
  ['players', 'Tonight'],
  ['round', 'Round'],
  ['points', 'Points'],
  ['settings', 'Settings'],
];

/** Runs a change, saves it, and shows a plain message if the change is refused. */
export type Run = (change: (s: AppState) => AppState) => boolean;

export interface AppProps {
  storage: Storage;
  /** Tests pass a fixed clock and seed; the app uses the real ones. */
  now?: () => Date;
  seed?: () => number;
}

export function App({ storage, now = () => new Date(), seed = () => Date.now() }: AppProps) {
  const [state, setState] = useState<AppState | null>(null);
  const [tab, setTab] = useState<Tab>('players');
  const [message, setMessage] = useState<string | null>(null);
  const latest = useRef<AppState | null>(null);

  useEffect(() => {
    storage.load().then((s) => {
      latest.current = s;
      setState(s);
    });
  }, [storage]);

  const run: Run = (change) => {
    const current = latest.current;
    if (!current) return false;
    try {
      const next = change(current);
      latest.current = next;
      setState(next);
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

  if (!state) return <div class="loading">Loading…</div>;

  const ctx = { state, run, now, rng: () => makeRng(seed()), goTo: setTab, storage };

  return (
    <div class="app">
      <div class="brand">
        <span class="brand-name">
          Pair<span>Play</span>
        </span>
        <span class="brand-tag">Fair play, every pair.</span>
      </div>
      {message && (
        <div class="message" role="alert">
          <span>{message}</span>
          <button type="button" class="link" onClick={() => setMessage(null)}>
            OK
          </button>
        </div>
      )}
      {tab === 'players' && <PlayersScreen {...ctx} />}
      {tab === 'round' && <RoundScreen {...ctx} />}
      {tab === 'points' && <PointsScreen {...ctx} />}
      {tab === 'settings' && <SettingsScreen {...ctx} />}
      <nav class="tabs" aria-label="Screens">
        {tabs.map(([id, label]) => (
          <button type="button" key={id} class={tab === id ? 'active' : ''} aria-current={tab === id} onClick={() => setTab(id)}>
            {label}
            {id === 'settings' && backupDue(state, now()) && <span class="dot" aria-hidden="true" title="Backup due" />}
          </button>
        ))}
      </nav>
    </div>
  );
}

export interface ScreenProps {
  state: AppState;
  run: Run;
  now: () => Date;
  rng: () => ReturnType<typeof makeRng>;
  goTo: (tab: Tab) => void;
  storage: Storage;
}
