import { buildHistory, makePairs } from './pairing';
import { addSitOuts, pickSitOuts } from './sitout';
import type { Rng } from './random';
import type { PlayerId, Round } from './types';

export interface PlanRoundInput {
  /** In arrival order, first arrival first. */
  players: PlayerId[];
  courts: number;
  previousRounds: Round[];
  sitCounts: Record<PlayerId, number>;
  volunteers: PlayerId[];
  winPoints: number;
  lossPoints: number;
  rng: Rng;
  tries?: number;
}

export interface PlannedRound {
  round: Round;
  sitCounts: Record<PlayerId, number>;
  repeatScore: number;
}

/** Makes the next round: picks sit-outs, then pairs everyone else. */
export function planRound(input: PlanRoundInput): PlannedRound {
  const last = input.previousRounds[input.previousRounds.length - 1];
  const roundNumber = (last?.number ?? 0) + 1;
  const sit = pickSitOuts({
    players: input.players,
    courts: input.courts,
    roundNumber,
    sitCounts: input.sitCounts,
    volunteers: input.volunteers,
    satLastRound: last ? last.sittingOut.map((s) => s.player) : [],
    rng: input.rng,
  });
  const pairs = makePairs({
    playing: sit.playing,
    history: buildHistory(input.previousRounds),
    roundNumber,
    winPoints: input.winPoints,
    lossPoints: input.lossPoints,
    rng: input.rng,
    tries: input.tries,
  });
  return {
    round: { number: roundNumber, games: pairs.games, sittingOut: sit.sittingOut },
    sitCounts: addSitOuts(input.sitCounts, sit.sittingOut),
    repeatScore: pairs.score,
  };
}

/**
 * Reshuffle: new pairs for the same round, keeping the same sit-outs.
 * Only allowed before any result in the round is entered.
 */
export function reshuffleRound(round: Round, previousRounds: Round[], rng: Rng, tries?: number): Round {
  if (round.games.some((g) => g.winner !== null)) {
    throw new Error('Reshuffle is locked once a result has been entered.');
  }
  const playing = round.games.flatMap((g) => [...g.pairA, ...g.pairB]);
  const first = round.games[0];
  // Treat this round's current partners as already used, so a reshuffle gives new partners
  // whenever any other line-up allows it.
  const history = buildHistory([...previousRounds, round]);
  const { games } = makePairs({
    playing,
    history,
    roundNumber: round.number,
    winPoints: first?.winPoints ?? 50,
    lossPoints: first?.lossPoints ?? -50,
    rng,
    tries,
  });
  return { ...round, games };
}
