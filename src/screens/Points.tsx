import { useState } from 'preact/hooks';
import type { ScreenProps } from '../app';
import { currentSession, daysAttended, partnerGrid, pointsTable } from '../store/actions';
import { formatDay, dateIn } from '../store/time';

const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : '0');
const tone = (n: number) => (n > 0 ? 'up' : n < 0 ? 'down' : '');

export function PointsScreen({ state, goTo }: ScreenProps) {
  const rows = pointsTable(state);
  const days = daysAttended(state);
  const session = currentSession(state);
  const { winPoints, lossPoints, timeZone } = state.settings;
  const last = state.lastBackupAt ? formatDay(dateIn(timeZone, new Date(state.lastBackupAt))) : null;

  return (
    <>
      <header class="bar">
        <h1>Points</h1>
        <p class="sub">
          Win {signed(winPoints)} · Loss {signed(lossPoints)} · Totals carry over
        </p>
      </header>
      <main class="screen single">
        {rows.length === 0 ? (
          <section class="card empty">
            <p>No players yet.</p>
          </section>
        ) : (
          <div class="card table-box">
            <table class="points">
              <thead>
                <tr>
                  <th scope="col" class="rank">#</th>
                  <th scope="col" class="left">Player</th>
                  <th scope="col">{session ? 'Played' : 'Played (all)'}</th>
                  {session && <th scope="col">Tonight</th>}
                  <th scope="col" class="wide">Played (all)</th>
                  <th scope="col">Days</th>
                  <th scope="col">Total</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={r.player.id}>
                    <td class="rank">{i + 1}</td>
                    <td class="left">{r.player.name}</td>
                    <td>{session ? r.tonight.played : r.allTime.played}</td>
                    {session && <td class={tone(r.tonight.points)}>{signed(r.tonight.points)}</td>}
                    <td class="wide">{r.allTime.played}</td>
                    <td>{days.get(r.player.id) ?? 0}</td>
                    <td class={`total ${tone(r.allTime.points)}`}>{signed(r.allTime.points)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Partners state={state} />
        <p class="hint">
          {last ? `Last backup: ${last}.` : 'No backup saved yet.'}{' '}
          <button type="button" class="link inline" onClick={() => goTo('settings')}>
            Backups are in Settings
          </button>
        </p>
      </main>
    </>
  );
}

function Partners({ state }: { state: ScreenProps['state'] }) {
  const [scope, setScope] = useState<'tonight' | 'all'>('tonight');
  const grid = partnerGrid(state, scope);
  const running = currentSession(state);
  const label =
    scope === 'all' ? 'All sessions' : grid.session ? (running ? 'Tonight' : `Last session · ${formatDay(grid.session.date)}`) : '';
  return (
    <section class="partners" aria-label="Partners">
      <div class="partners-head">
        <h2>Partners</h2>
        <div class="switch" role="group" aria-label="Partners for">
          <button type="button" aria-pressed={scope === 'tonight'} onClick={() => setScope('tonight')}>
            Tonight
          </button>
          <button type="button" aria-pressed={scope === 'all'} onClick={() => setScope('all')}>
            All time
          </button>
        </div>
      </div>
      {grid.players.length === 0 ? (
        <p class="hint">No games with a result yet.</p>
      ) : (
        <>
          <p class="hint">
            {label}. Each cell shows how the two did as partners{scope === 'tonight' ? ', game by game' : ''}.
          </p>
          <div class="card table-box">
            <table class="grid">
              <thead>
                <tr>
                  <th scope="col" class="corner">
                    <span class="sr-only">Player</span>
                  </th>
                  {grid.players.map((p) => (
                    <th scope="col" key={p.id}>
                      {p.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {grid.players.map((row) => (
                  <tr key={row.id}>
                    <th scope="row">{row.name}</th>
                    {grid.players.map((col) =>
                      col.id === row.id ? (
                        <td key={col.id} class="self" aria-hidden="true" />
                      ) : (
                        <td key={col.id} class={cellTone(grid.cell(row.id, col.id))}>
                          {grid.cell(row.id, col.id)}
                        </td>
                      ),
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}

/** Mostly wins: navy; mostly losses: red; even or empty: plain. Reads "W, L" and "5W 2L". */
function cellTone(text: string): string {
  const counted = text.match(/^(\d+)W (\d+)L$/);
  const w = counted ? Number(counted[1]) : (text.match(/W/g) ?? []).length;
  const l = counted ? Number(counted[2]) : (text.match(/L/g) ?? []).length;
  return w > l ? 'up' : l > w ? 'down' : '';
}
