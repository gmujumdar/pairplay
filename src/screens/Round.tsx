import { useState } from 'preact/hooks';
import type { ScreenProps } from '../app';
import { availableToSwapIn, currentSession, makeRound, missingResults, reshuffle, setWinner } from '../store/actions';
import { SwapScreen } from './Swap';
import type { Game, Winner } from '../rules';
import { capital, courtName, placeWord } from './words';

export function RoundScreen(props: ScreenProps) {
  const { state, run, rng, goTo } = props;
  const [swapping, setSwapping] = useState<number | null>(null);
  const session = currentSession(state);
  const total = session?.rounds.length ?? 0;
  const [viewing, setViewing] = useState<number | null>(null);
  const shown = viewing ?? total; // round number on screen
  const round = session?.rounds.find((r) => r.number === shown) ?? null;
  const isLast = shown === total;
  const name = (id: string) => state.players.find((p) => p.id === id)?.name ?? '?';
  const place = capital(placeWord(state.settings.sport));

  if (!session || !round) {
    return (
      <>
        <header class="bar">
          <h1>Round</h1>
          <p class="sub">{session ? 'No round made yet' : 'No session running'}</p>
        </header>
        <main class="screen">
          <section class="card empty">
            <p>{session ? 'Tick in the players who are here, then make round 1.' : 'Tick in the players who are here on the Tonight screen.'}</p>
            <button type="button" class="primary" onClick={() => goTo('players')}>
              Go to Tonight
            </button>
          </section>
        </main>
      </>
    );
  }

  if (swapping !== null) {
    return <SwapScreen {...props} round={round} court={swapping} onDone={() => setSwapping(null)} />;
  }

  const locked = round.games.some((g) => g.winner !== null);
  const canSwap = availableToSwapIn(round).length > 0;
  const onCourt = new Set(round.games.flatMap((g) => [...g.pairA, ...g.pairB]));
  const pick = (g: Game, w: Winner) => run((s) => setWinner(s, round.number, g.court, g.winner === w ? null : w));

  const next = () => {
    const missing = missingResults(session);
    if (missing.length > 0) {
      const which = missing.map((c) => `${place} ${courtName(state.settings, c)}`).join(', ');
      if (!confirm(`${which}: no result yet. Make the next round anyway? Those games won't count.`)) return;
    }
    if (run((s) => makeRound(s, rng()))) setViewing(null);
  };

  const sittingOut = round.sittingOut.filter((x) => !onCourt.has(x.player));
  const allDone = round.games.every((g) => g.winner !== null);

  return (
    <>
      <header class="bar">
        <div class="round-nav">
          <button type="button" class="nav" aria-label="Previous round" disabled={shown <= 1} onClick={() => setViewing(shown - 1)}>
            ‹
          </button>
          <div>
            <h1>Round {round.number}</h1>
            <p class="sub">{isLast ? (allDone ? 'All results in' : 'Tap the winning pair') : 'Earlier round. Results can still be fixed.'}</p>
          </div>
          <button type="button" class="nav" aria-label="Next round" disabled={isLast} onClick={() => setViewing(shown + 1 >= total ? null : shown + 1)}>
            ›
          </button>
        </div>
      </header>
      <main class={`screen${round.games.some((g) => courtName(state.settings, g.court).length > 2) ? ' long-names' : ''}`}>
        {sittingOut.length > 0 && (
          <p class="sitting" role="note" aria-label="Sitting out">
            <b>Sitting out:</b>{' '}
            {sittingOut.map((x) => name(x.player) + (x.volunteered ? ' (asked)' : '')).join(', ')}
          </p>
        )}
        {round.games.map((g) => (
          <section class={`card court${g.winner !== null ? ' done' : ''}`} key={g.court} aria-label={`${place} ${courtName(state.settings, g.court)}`}>
            <div class="court-no">
              <span class="court-word">{place}</span>
              <span class={`court-num${courtName(state.settings, g.court).length > 2 ? ' long' : ''}`}>{courtName(state.settings, g.court)}</span>
            </div>
            <div class="court-body">
              <PairButton game={g} side="A" label={`${name(g.pairA[0])} & ${name(g.pairA[1])}`} onPick={() => pick(g, 'A')} />
              <PairButton game={g} side="B" label={`${name(g.pairB[0])} & ${name(g.pairB[1])}`} onPick={() => pick(g, 'B')} />
              {g.winner === 'none' && <p class="hint">No result: 0 points for all four</p>}
              {g.swaps.map((x, i) => (
                <p class="hint" key={i}>
                  {name(x.in)} came in for {name(x.out)}
                </p>
              ))}
            </div>
            <details class="menu">
              <summary aria-label={`More for ${place} ${courtName(state.settings, g.court)}`}>⋯</summary>
              <div class="menu-items">
                <button type="button" aria-pressed={g.winner === 'none'} onClick={() => pick(g, 'none')}>
                  {g.winner === 'none' ? 'Undo "no result"' : 'No result'}
                </button>
                {g.winner === null && canSwap && (
                  <button type="button" onClick={() => setSwapping(g.court)}>
                    Swap a player
                  </button>
                )}
              </div>
            </details>
          </section>
        ))}
      </main>
      {isLast ? (
        <div class="actions">
          {!locked && (
            <button type="button" class="secondary" onClick={() => run((s) => reshuffle(s, rng()))}>
              Reshuffle
            </button>
          )}
          <button type="button" class="primary grow" onClick={next}>
            Make round {total + 1}
          </button>
        </div>
      ) : (
        <div class="actions">
          <button type="button" class="secondary grow" onClick={() => setViewing(null)}>
            Back to round {total}
          </button>
        </div>
      )}
    </>
  );
}

function PairButton({ game, side, label, onPick }: { game: Game; side: 'A' | 'B'; label: string; onPick: () => void }) {
  const won = game.winner === side;
  const lost = game.winner === (side === 'A' ? 'B' : 'A');
  const pts = won ? game.winPoints : lost ? game.lossPoints : null;
  return (
    <button type="button" class={`pair${won ? ' won' : ''}`} aria-pressed={won} onClick={onPick}>
      <span>{label}</span>
      {pts !== null && (
        <span class="pts">
          {won ? 'Won ' : ''}
          {pts > 0 ? `+${pts}` : `${pts}`.replace('-', '−')}
        </span>
      )}
    </button>
  );
}
