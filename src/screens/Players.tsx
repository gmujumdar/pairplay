import { useState } from 'preact/hooks';
import type { ScreenProps } from '../app';
import { courtsUsed } from '../rules';
import {
  addPlayer,
  backupDue,
  currentSession,
  endSession,
  lastRound,
  makeRound,
  presentPlayers,
  setCourts,
  startSession,
  toggleHere,
  toggleSitNext,
} from '../store/actions';
import { markGroupsBackedUp, openState, withOpenState } from '../store/groups';
import { newId } from '../store/ids';
import { formatDay } from '../store/time';
import type { Attendance, Player } from '../store/types';
import { downloadBackup, makeBackup } from '../storage/backup';
import { capital, placeWord } from './words';

/**
 * The main screen: tick players in as they arrive and make the round.
 * Ticking the first player starts tonight's session. Rename and hide live in Settings.
 */
export function PlayersScreen({ state, run, now, rng, goTo, phone, group, runPhone }: ScreenProps) {
  const session = currentSession(state);
  const [name, setName] = useState('');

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

  const tick = (id: string) =>
    run((s) => {
      const started = currentSession(s) ? s : startSession(s, newId(), now());
      return toggleHere(started, id, now());
    });

  const present = session ? presentPlayers(session) : [];
  const arrival = new Map(present.map((a, i) => [a.playerId, i + 1]));
  const att = (id: string) => session?.attendance.find((a) => a.playerId === id);
  const visible = state.players.filter((p) => !p.hidden);
  const byId = new Map(state.players.map((p) => [p.id, p]));
  const here = present.map((a) => byId.get(a.playerId)).filter((p): p is Player => !!p);
  const left = visible.filter((p) => att(p.id)?.leftAt);
  const notHere = visible.filter((p) => !att(p.id));

  const nextRound = session ? (lastRound(session)?.number ?? 0) + 1 : 1;
  const courts = session ? courtsUsed(here.length, session.courts) : 0;
  const playing = courts * 4;
  const sits = here.length - playing;
  const place = placeWord(state.settings.sport);

  const end = () => {
    if (!session) return;
    const missing = session.rounds.flatMap((r) => r.games).filter((g) => g.winner === null).length;
    const note = missing > 0 ? ` ${missing} game${missing === 1 ? ' has' : 's have'} no result and won't count.` : '';
    if (!confirm(`End tonight's session? Its rounds and points are kept.${note}`)) return;
    const ended = withOpenState(phone, endSession(state));
    if (backupDue(openState(ended), now()) && confirm('Save a backup file before you go? It keeps your points safe if this phone is lost.')) {
      const at = now();
      const { name: file, text, ids } = makeBackup(ended, group.id, at);
      downloadBackup(file, text);
      runPhone(() => markGroupsBackedUp(ended, ids, at));
    } else {
      run(endSession);
    }
    goTo('points');
  };

  const make = () => {
    if (run((s) => makeRound(s, rng()))) goTo('round');
  };

  const row = (p: Player, a: Attendance | undefined) => {
    const isHere = !!a && !a.leftAt;
    return (
      <li key={p.id} class={isHere ? 'here' : 'away'}>
        <label class="item">
          <input type="checkbox" checked={isHere} aria-label={`${p.name} is here`} onChange={() => tick(p.id)} />
          {isHere && <span class="order" aria-label={`arrived ${arrival.get(p.id)}`}>{arrival.get(p.id)}</span>}
          <span class="name">{p.name}</span>
          {isHere && !a!.onTime && <span class="tag muted">Late</span>}
          {a?.leftAt && <span class="tag muted">Left</span>}
        </label>
        {isHere && (
          <button
            type="button"
            class="sit-toggle"
            aria-pressed={a!.wantsToSit}
            aria-label={`${p.name} sits out next round`}
            onClick={() => run((s) => toggleSitNext(s, p.id))}
          >
            {a!.wantsToSit ? 'Sits next' : 'Sit'}
          </button>
        )}
      </li>
    );
  };

  return (
    <>
      <header class="bar">
        <div class="bar-top">
          <div>
            <h1>Tonight</h1>
            <p class="sub">{session ? `${formatDay(session.date)} · ${here.length} here` : 'Tick players in as they arrive.'}</p>
          </div>
          {session && (
            <button type="button" class="end-session" onClick={end}>
              End session
            </button>
          )}
        </div>
        {session && (
          <div class="courts">
            <span>{capital(placeWord(state.settings.sport, true))}</span>
            <button type="button" aria-label={`One less ${place}`} onClick={() => run((s) => setCourts(s, session.courts - 1))}>
              −
            </button>
            <span class="count" aria-live="polite">
              {session.courts}
            </span>
            <button type="button" aria-label={`One more ${place}`} onClick={() => run((s) => setCourts(s, session.courts + 1))}>
              +
            </button>
          </div>
        )}
      </header>
      <main class="screen single">
        {state.players.length === 0 ? (
          <p class="hint">Add your group's names once. They stay saved on this phone for every session.</p>
        ) : (
          here.length === 0 && <p class="hint">Tick players as they arrive. The first to arrive play first.</p>
        )}

        {here.length > 0 && (
          <section>
            <h2 class="section-title">Here ({here.length})</h2>
            <ul class="card list">{here.map((p) => row(p, att(p.id)))}</ul>
          </section>
        )}

        {notHere.length > 0 && (
          <section>
            {here.length > 0 && <h2 class="section-title">Not here ({notHere.length})</h2>}
            <ul class="card list">{notHere.map((p) => row(p, undefined))}</ul>
          </section>
        )}

        {left.length > 0 && (
          <section>
            <h2 class="section-title">Left ({left.length})</h2>
            <ul class="card list">{left.map((p) => row(p, att(p.id)))}</ul>
          </section>
        )}

        <form class="add" onSubmit={add}>
          <label for="new-player" class="sr-only">
            New player name
          </label>
          <input id="new-player" value={name} onInput={(e) => setName(e.currentTarget.value)} placeholder="New player's name" autocomplete="off" />
          <button type="submit" class="secondary">
            Add
          </button>
        </form>
      </main>
      {session && here.length > 0 && (
        <div class="actions">
          <button type="button" class="primary" onClick={make}>
            Make round {nextRound}
            {here.length >= 4 && <span class="detail">{playing} play{sits > 0 ? ` · ${sits} sit${sits === 1 ? 's' : ''}` : ''}</span>}
          </button>
        </div>
      )}
    </>
  );
}
