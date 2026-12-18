import { useState } from 'preact/hooks';
import type { ScreenProps } from '../app';
import { availableToSwapIn, currentSession, swapInGame, tradePlaces } from '../store/actions';
import type { PlayerId, Round } from '../rules';
import { capital, courtName, placeWord } from './words';

export function SwapScreen({ state, run, now, round, court, onDone }: ScreenProps & { round: Round; court: number; onDone: () => void }) {
  const game = round.games.find((g) => g.court === court)!;
  const players = [...game.pairA, ...game.pairB];
  const session = currentSession(state) ?? undefined;
  const bench = availableToSwapIn(round, session);
  const name = (id: string) => state.players.find((p) => p.id === id)?.name ?? '?';
  const [out, setOut] = useState<PlayerId | null>(null);
  const [other, setOther] = useState<PlayerId | null>(null);
  const [left, setLeft] = useState(false);
  const word = placeWord(state.settings.sport);
  const place = capital(word);

  const partnerOf = (p: PlayerId) => (game.pairA.includes(p) ? game.pairA : game.pairB).find((x) => x !== p);
  const sameCourt = out ? players.filter((p) => p !== out && p !== partnerOf(out)) : [];
  const otherCourts = round.games
    .filter((g) => g.court !== court && g.winner === null)
    .map((g) => ({ court: g.court, players: [...g.pairA, ...g.pairB] }));
  const fromBench = other !== null && bench.includes(other);

  const pickOut = (p: PlayerId) => {
    setOut(p);
    setOther(null);
  };

  const save = () => {
    if (!out || !other) return;
    const ok = fromBench
      ? run((s) => swapInGame(s, round.number, court, out, other, left, now()))
      : run((s) => tradePlaces(s, round.number, out, other));
    if (ok) onDone();
  };

  const option = (p: PlayerId) => (
    <label class={`choice${other === p ? ' picked' : ''}`} key={p}>
      <input type="radio" name="other" checked={other === p} onChange={() => setOther(p)} />
      {name(p)}
    </label>
  );

  return (
    <>
      <header class="bar">
        <div class="round-nav">
          <button type="button" class="nav" aria-label="Back to round" onClick={onDone}>
            ‹
          </button>
          <div>
            <h1>Swap players</h1>
            <p class="sub">
              {place} {courtName(state.settings, court)} · Round {round.number}
            </p>
          </div>
        </div>
      </header>
      <main class="screen single">
        <fieldset class="choices">
          <legend>1. Who moves?</legend>
          {players.map((p) => (
            <label class={`choice${out === p ? ' picked' : ''}`} key={p}>
              <input type="radio" name="out" checked={out === p} onChange={() => pickOut(p)} />
              {name(p)}
            </label>
          ))}
        </fieldset>
        {out && (
          <fieldset class="choices">
            <legend>2. Swap with</legend>
            <p class="hint">On this {word} (changes partners)</p>
            {sameCourt.map(option)}
            {otherCourts.map((g) => (
              <div key={g.court}>
                <p class="hint">
                  On {word} {courtName(state.settings, g.court)}
                </p>
                {g.players.map(option)}
              </div>
            ))}
            {bench.length > 0 && <p class="hint">Not playing this round</p>}
            {bench.map(option)}
          </fieldset>
        )}
        {out && other && fromBench && (
          <label class="check">
            <input type="checkbox" checked={left} onChange={() => setLeft(!left)} />
            {name(out)} has left for the night
          </label>
        )}
        {out && other && (
          <p class="note">
            {fromBench
              ? `${name(other)} comes in for ${name(out)}. Points for this game go to the players on ${word} when it ends.`
              : `${name(out)} and ${name(other)} trade places.`}
          </p>
        )}
      </main>
      <div class="actions">
        <button type="button" class="secondary" onClick={onDone}>
          Cancel
        </button>
        <button type="button" class="primary grow" disabled={!out || !other} onClick={save}>
          {out && other ? (fromBench ? `Swap ${name(out)} for ${name(other)}` : `Swap ${name(out)} and ${name(other)}`) : 'Swap'}
        </button>
      </div>
    </>
  );
}
