import { useState } from 'preact/hooks';
import type { ScreenProps } from '../app';
import { availableToSwapIn, currentSession, makeRound, missingResults, reshuffle, setWinner } from '../store/actions';
import { SwapScreen } from './Swap';
import type { Game, Winner } from '../rules';
import { capital, placeWord } from './words';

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
            <p>{session ? 'Tick in the players who are here, then make round 1.' : 'Start a session on the Players screen.'}</p>
            <button type="button" class="primary" onClick={() => goTo('players')}>
              Go to Players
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
      const which = missing.map((c) => `${place} ${c}`).join(', ');
      if (!confirm(`${which}: no result yet. Make the next round anyway? Those games won't count.`)) return;
    }
    if (run((s) => makeRound(s, rng()))) setViewing(null);
  };

  return (
    <>
      <header class="bar">
        <div class="round-nav">
          <button type="button" class="nav" aria-label="Previous round" disabled={shown <= 1} onClick={() => setViewing(shown - 1)}>
            ‹
          </button>
          <div>
            <h1>Round {round.number}</h1>
            <p class="sub">{isLast ? 'Tap the winning pair on each ' + placeWord(state.settings.sport) : `Earlier round. Results can still be fixed.`}</p>
          </div>
          <button type="button" class="nav" aria-label="Next round" disabled={isLast} onClick={() => setViewing(shown + 1 >= total ? null : shown + 1)}>
            ›
          </button>
        </div>
      </header>
      <main class="screen">
        {round.games.map((g) => (
          <section class="card court" key={g.court} aria-label={`${place} ${g.court}`}>
            <div class="court-head">
              <h2>
                {place} {g.court}
              </h2>
              {g.winner !== null ? (
                <span class="saved">{g.winner === 'none' ? 'No result' : 'Result saved'}</span>
              ) : (
                canSwap && (
                  <button type="button" class="link swap" onClick={() => setSwapping(g.court)}>
                    Swap a player
                  </button>
                )
              )}
            </div>
            <PairButton game={g} side="A" label={`${name(g.pairA[0])} & ${name(g.pairA[1])}`} onPick={() => pick(g, 'A')} />
            <span class="vs">vs</span>
            <PairButton game={g} side="B" label={`${name(g.pairB[0])} & ${name(g.pairB[1])}`} onPick={() => pick(g, 'B')} />
            {g.swaps.map((x, i) => (
              <p class="hint" key={i}>
                {name(x.in)} came in for {name(x.out)}
              </p>
            ))}
            <button type="button" class="link small" aria-pressed={g.winner === 'none'} onClick={() => pick(g, 'none')}>
              {g.winner === 'none' ? 'Undo "no result"' : 'No result'}
            </button>
          </section>
        ))}
        {round.sittingOut.some((x) => !onCourt.has(x.player)) && (
          <section>
            <h2 class="section-title">Sitting out ({round.sittingOut.filter((x) => !onCourt.has(x.player)).length})</h2>
            <div class="chips">
              {round.sittingOut.filter((x) => !onCourt.has(x.player)).map((s) => (
                <span class="tag sit" key={s.player}>
                  {name(s.player)}
                  {s.volunteered ? ' · volunteer' : ''}
                </span>
              ))}
            </div>
          </section>
        )}
      </main>
      {isLast ? (
        <div class="actions">
          <button
            type="button"
            class="secondary"
            disabled={locked}
            title={locked ? 'Locked once a result is saved' : undefined}
            onClick={() => run((s) => reshuffle(s, rng()))}
          >
            Reshuffle
          </button>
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
