import { useState } from 'preact/hooks';
import type { ScreenProps } from '../app';
import {
  addPlayer,
  backupDue,
  setStartPoints,
  currentSession,
  endSession,
  lastRound,
  makeRound,
  renamePlayer,
  setCourts,
  setHidden,
  startSession,
  toggleHere,
  toggleSitNext,
} from '../store/actions';
import { newId } from '../store/ids';
import { formatDay, formatTime } from '../store/time';
import type { Attendance, Player } from '../store/types';
import { capital, placeWord } from './words';

export function PlayersScreen({ state, run, now, rng, goTo }: ScreenProps) {
  const session = currentSession(state);
  const [name, setName] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [renaming, setRenaming] = useState('');
  const [showHidden, setShowHidden] = useState(false);
  const place = placeWord(state.settings.sport, true);

  const add = (e: Event) => {
    e.preventDefault();
    const id = newId();
    const ok = run((s) => {
      let next = addPlayer(s, name, id);
      // A new name at the session is almost always someone who is here.
      if (currentSession(next)) next = toggleHere(next, id, now());
      return next;
    });
    if (ok) setName('');
  };

  const att = (id: string) => session?.attendance.find((a) => a.playerId === id);
  const here = session ? session.attendance.filter((a) => a.leftAt === null).length : 0;
  const nextRound = session ? (lastRound(session)?.number ?? 0) + 1 : 1;
  const hiddenCount = state.players.filter((p) => p.hidden).length;

  // Here first, then left, then not here; alphabetical within each.
  const rank = (p: Player) => {
    const a = att(p.id);
    return !a ? 2 : a.leftAt ? 1 : 0;
  };
  const listed = state.players
    .filter((p) => showHidden || !p.hidden)
    .sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));

  const end = () => {
    const missing = session ? session.rounds.flatMap((r) => r.games).filter((g) => g.winner === null).length : 0;
    const note = missing > 0 ? ` ${missing} game${missing === 1 ? ' has' : 's have'} no result and won't count.` : '';
    if (confirm(`End tonight's session? Its rounds and points are kept.${note}`)) run(endSession);
  };

  const make = () => {
    if (run((s) => makeRound(s, rng()))) goTo('round');
  };

  return (
    <>
      <header class="bar">
        <div class="bar-top">
          <div>
            <p class="brand">PAIRPLAY</p>
            <h1>{session ? "Tonight's session" : 'Players'}</h1>
          </div>
          {session && (
            <button type="button" class="end-session" onClick={end}>
              End session
            </button>
          )}
        </div>
        <p class="sub">
          {session
            ? `${formatDay(session.date)} · ${here} here · round ${nextRound} next`
            : 'Fair play, every pair.'}
        </p>
      </header>
      <main class="screen">
        {backupDue(state, now()) && (
          <div class="reminder" role="note">
            <span>It's been a while since your last backup.</span>
            <button type="button" class="link" onClick={() => goTo('settings')}>
              Back up now
            </button>
          </div>
        )}
        {!session ? (
          <section class="card empty">
            <p>Start a session when players begin to arrive. Your saved players stay on the list.</p>
            <button type="button" class="primary" onClick={() => run((s) => startSession(s, newId(), now()))}>
              Start tonight's session
            </button>
          </section>
        ) : (
          <div class="card row stepper">
            <span class="label">{capital(place)}</span>
            <div class="steps">
              <button type="button" aria-label={`One less ${placeWord(state.settings.sport)}`} onClick={() => run((s) => setCourts(s, session.courts - 1))}>
                −
              </button>
              <span class="count" aria-live="polite">
                {session.courts}
              </span>
              <button type="button" aria-label={`One more ${placeWord(state.settings.sport)}`} onClick={() => run((s) => setCourts(s, session.courts + 1))}>
                +
              </button>
            </div>
          </div>
        )}

        <form class="add" onSubmit={add}>
          <label for="new-player" class="sr-only">
            New player name
          </label>
          <input id="new-player" value={name} onInput={(e) => setName(e.currentTarget.value)} placeholder="Add a player" autocomplete="off" />
          <button type="submit" class="dark">
            Add
          </button>
        </form>

        {state.players.length === 0 ? (
          <p class="hint">No players yet. Add each name once; they stay saved for every session.</p>
        ) : (
          <>
            {session && <p class="hint">Tick players as they arrive. Tap a name for more.</p>}
            <ul class="card list">
              {listed.map((p) => {
                const a = att(p.id);
                const isOpen = open === p.id;
                return (
                  <li key={p.id} class={a && !a.leftAt ? '' : 'away'}>
                    <div class="item">
                      {session && (
                        <input
                          type="checkbox"
                          checked={!!a && !a.leftAt}
                          aria-label={`${p.name} is here`}
                          onChange={() => run((s) => toggleHere(s, p.id, now()))}
                        />
                      )}
                      <button
                        type="button"
                        class="name"
                        aria-expanded={isOpen}
                        onClick={() => {
                          setOpen(isOpen ? null : p.id);
                          setRenaming(p.name);
                        }}
                      >
                        {p.name}
                        {p.hidden && ' (hidden)'}
                      </button>
                      {session && <Tag a={a} timeZone={state.settings.timeZone} hour12={state.settings.hour12} />}
                    </div>
                    {isOpen && (
                      <div class="more">
                        {session && a && !a.leftAt && (
                          <button type="button" onClick={() => run((s) => toggleSitNext(s, p.id))}>
                            {a.wantsToSit ? 'Play next round' : 'Sit out next round'}
                          </button>
                        )}
                        {session && a && !a.leftAt && session.rounds.length > 0 && (
                          <button type="button" onClick={() => run((s) => toggleHere(s, p.id, now()))}>
                            Mark as left
                          </button>
                        )}
                        <form
                          class="rename"
                          onSubmit={(e) => {
                            e.preventDefault();
                            if (run((s) => renamePlayer(s, p.id, renaming))) setOpen(null);
                          }}
                        >
                          <label for={`rename-${p.id}`} class="sr-only">
                            New name for {p.name}
                          </label>
                          <input id={`rename-${p.id}`} value={renaming} onInput={(e) => setRenaming(e.currentTarget.value)} />
                          <button type="submit">Rename</button>
                        </form>
                        <label class="start-points">
                          Points from before PairPlay
                          <input
                            type="number"
                            inputmode="numeric"
                            value={p.startPoints}
                            onChange={(e) => {
                              if (!run((s) => setStartPoints(s, p.id, Number(e.currentTarget.value)))) e.currentTarget.value = String(p.startPoints);
                            }}
                          />
                        </label>
                        <button type="button" onClick={() => run((s) => setHidden(s, p.id, !p.hidden))}>
                          {p.hidden ? 'Show in list' : 'Hide from list (keeps points)'}
                        </button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
            {hiddenCount > 0 && (
              <button type="button" class="link" onClick={() => setShowHidden(!showHidden)}>
                {showHidden ? 'Hide hidden players' : `Show hidden players (${hiddenCount})`}
              </button>
            )}
          </>
        )}
      </main>
      {session && (
        <div class="actions">
          <button type="button" class="primary" onClick={make}>
            Make round {nextRound}
          </button>
        </div>
      )}
    </>
  );
}

function Tag({ a, timeZone, hour12 }: { a?: Attendance; timeZone: string; hour12: boolean }) {
  if (!a) return <span class="tag muted">Not here</span>;
  if (a.leftAt) return <span class="tag muted">Left at {formatTime(a.leftAt, timeZone, hour12)}</span>;
  if (a.wantsToSit) return <span class="tag sit">Sits next</span>;
  return a.onTime ? <span class="tag ok">On time</span> : <span class="tag muted">Late</span>;
}
