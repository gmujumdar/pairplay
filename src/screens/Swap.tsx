import { useState } from 'preact/hooks';
import type { ScreenProps } from '../app';
import { availableToSwapIn, swapInGame } from '../store/actions';
import type { Round } from '../rules';
import { capital, courtName, placeWord } from './words';

export function SwapScreen({ state, run, now, round, court, onDone }: ScreenProps & { round: Round; court: number; onDone: () => void }) {
  const game = round.games.find((g) => g.court === court)!;
  const players = [...game.pairA, ...game.pairB];
  const options = availableToSwapIn(round);
  const name = (id: string) => state.players.find((p) => p.id === id)?.name ?? '?';
  const [out, setOut] = useState<string | null>(null);
  const [incoming, setIncoming] = useState<string | null>(options.length === 1 ? options[0] : null);
  const [left, setLeft] = useState(true);
  const place = capital(placeWord(state.settings.sport));

  const save = () => {
    if (!out || !incoming) return;
    if (run((s) => swapInGame(s, round.number, court, out, incoming, left, now()))) onDone();
  };

  return (
    <>
      <header class="bar">
        <div class="round-nav">
          <button type="button" class="nav" aria-label="Back to round" onClick={onDone}>
            ‹
          </button>
          <div>
            <h1>Swap a player</h1>
            <p class="sub">
              {place} {courtName(state.settings, court)} · Round {round.number}
            </p>
          </div>
        </div>
      </header>
      <main class="screen single">
        {options.length === 0 ? (
          <section class="card empty">
            <p>Nobody is sitting out this round, so there is no one to swap in.</p>
            <button type="button" class="primary" onClick={onDone}>
              Back to round
            </button>
          </section>
        ) : (
          <>
            <fieldset class="choices">
              <legend>1. Who has to stop?</legend>
              {players.map((p) => (
                <label class={`choice${out === p ? ' picked' : ''}`} key={p}>
                  <input type="radio" name="out" checked={out === p} onChange={() => setOut(p)} />
                  {name(p)}
                </label>
              ))}
            </fieldset>
            <fieldset class="choices">
              <legend>2. Who comes in?</legend>
              <p class="hint">Only players sitting out this round</p>
              {options.map((p) => (
                <label class={`choice${incoming === p ? ' picked' : ''}`} key={p}>
                  <input type="radio" name="in" checked={incoming === p} onChange={() => setIncoming(p)} />
                  {name(p)}
                </label>
              ))}
            </fieldset>
            {out && (
              <label class="check">
                <input type="checkbox" checked={left} onChange={() => setLeft(!left)} />
                {name(out)} has left for the night
              </label>
            )}
            {out && incoming && (
              <p class="note">
                {name(incoming)}'s sit-out still counts as their turn. Points for this game go to the players on {placeWord(state.settings.sport)} when it ends.
              </p>
            )}
          </>
        )}
      </main>
      {options.length > 0 && (
        <div class="actions">
          <button type="button" class="secondary" onClick={onDone}>
            Cancel
          </button>
          <button type="button" class="primary grow" disabled={!out || !incoming} onClick={save}>
            {out && incoming ? `Swap ${name(out)} for ${name(incoming)}` : 'Swap'}
          </button>
        </div>
      )}
    </>
  );
}
