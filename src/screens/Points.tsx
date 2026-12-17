import type { ScreenProps } from '../app';
import { currentSession, pointsTable } from '../store/actions';
import { formatDay, dateIn } from '../store/time';

const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : '0');
const tone = (n: number) => (n > 0 ? 'up' : n < 0 ? 'down' : '');

export function PointsScreen({ state, goTo }: ScreenProps) {
  const rows = pointsTable(state);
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
                    <td class={`total ${tone(r.allTime.points)}`}>{signed(r.allTime.points)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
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
