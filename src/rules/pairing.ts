import { shuffle, type Rng } from './random';
import type { Game, PlayerId, Round } from './types';

/** How much each kind of repeat costs. Partner repeats are avoided first. */
export const PARTNER_REPEAT_COST = 100;
export const OPPONENT_REPEAT_COST = 10;
export const RECENT_REPEAT_COST = 1;
export const DEFAULT_TRIES = 3000;

interface Seen {
  count: number;
  lastRound: number;
}

/** Who has partnered or faced whom tonight. */
export interface History {
  partners: Map<string, Seen>;
  opponents: Map<string, Seen>;
}

const key = (a: PlayerId, b: PlayerId) => (a < b ? `${a}|${b}` : `${b}|${a}`);

function note(map: Map<string, Seen>, a: PlayerId, b: PlayerId, round: number) {
  const k = key(a, b);
  const seen = map.get(k);
  if (seen) {
    seen.count += 1;
    seen.lastRound = Math.max(seen.lastRound, round);
  } else {
    map.set(k, { count: 1, lastRound: round });
  }
}

/** Builds partner and opponent history from tonight's rounds. Uses the players on court at the end of each game. */
export function buildHistory(rounds: Round[]): History {
  const history: History = { partners: new Map(), opponents: new Map() };
  for (const round of rounds) {
    for (const g of round.games) {
      note(history.partners, g.pairA[0], g.pairA[1], round.number);
      note(history.partners, g.pairB[0], g.pairB[1], round.number);
      for (const a of g.pairA) for (const b of g.pairB) note(history.opponents, a, b, round.number);
    }
  }
  return history;
}

function cost(map: Map<string, Seen>, a: PlayerId, b: PlayerId, perRepeat: number, roundNumber: number): number {
  const seen = map.get(key(a, b));
  if (!seen) return 0;
  return seen.count * perRepeat + (seen.lastRound === roundNumber - 1 ? RECENT_REPEAT_COST : 0);
}

/** Repeat score for one game: 0 means no repeats at all. */
export function scoreGame(
  pairA: readonly PlayerId[],
  pairB: readonly PlayerId[],
  history: History,
  roundNumber: number,
): number {
  let score = 0;
  score += cost(history.partners, pairA[0], pairA[1], PARTNER_REPEAT_COST, roundNumber);
  score += cost(history.partners, pairB[0], pairB[1], PARTNER_REPEAT_COST, roundNumber);
  for (const a of pairA) for (const b of pairB) score += cost(history.opponents, a, b, OPPONENT_REPEAT_COST, roundNumber);
  return score;
}

export interface PairingInput {
  /** Players who will play this round (sit-outs already removed). Length must be 4 x courts. */
  playing: PlayerId[];
  history: History;
  roundNumber: number;
  winPoints: number;
  lossPoints: number;
  rng: Rng;
  tries?: number;
}

export interface PairingResult {
  games: Game[];
  /** Repeat score of the chosen line-up. 0 = no repeat partners or opponents. */
  score: number;
}

function scoreOrder(order: PlayerId[], history: History, roundNumber: number): number {
  let score = 0;
  for (let i = 0; i < order.length; i += 4) {
    score += scoreGame([order[i], order[i + 1]], [order[i + 2], order[i + 3]], history, roundNumber);
  }
  return score;
}

/**
 * Polishes a line-up: keeps swapping two players' places while that lowers the score.
 * Random tries find a good line-up fast; this finds the last few improvements they miss.
 */
function improveBySwaps(start: PlayerId[], history: History, roundNumber: number) {
  const order = start.slice();
  let score = scoreOrder(order, history, roundNumber);
  let better = true;
  while (better && score > 0) {
    better = false;
    for (let i = 0; i < order.length && score > 0; i++) {
      for (let j = i + 1; j < order.length; j++) {
        // Swapping within the same pair changes nothing.
        if (Math.floor(i / 2) === Math.floor(j / 2)) continue;
        [order[i], order[j]] = [order[j], order[i]];
        const s = scoreOrder(order, history, roundNumber);
        if (s < score) {
          score = s;
          better = true;
        } else {
          [order[i], order[j]] = [order[j], order[i]];
        }
      }
    }
  }
  return { order, score };
}

/**
 * Tries many random line-ups and keeps the one with the lowest repeat score.
 * Stops early if it finds one with no repeats, then polishes the best one by swapping players.
 */
export function makePairs(input: PairingInput): PairingResult {
  const { playing, history, roundNumber, rng } = input;
  if (playing.length % 4 !== 0) {
    throw new Error(`Players to pair must be a multiple of 4; got ${playing.length}.`);
  }
  const tries = Math.max(1, input.tries ?? DEFAULT_TRIES);
  let best: PlayerId[] = playing;
  let bestScore = Infinity;

  for (let t = 0; t < tries; t++) {
    const order = shuffle(playing, rng);
    let score = 0;
    for (let i = 0; i < order.length && score < bestScore; i += 4) {
      score += scoreGame([order[i], order[i + 1]], [order[i + 2], order[i + 3]], history, roundNumber);
    }
    if (score < bestScore) {
      best = order;
      bestScore = score;
      if (score === 0) break;
    }
  }

  if (bestScore > 0) {
    const improved = improveBySwaps(best, history, roundNumber);
    best = improved.order;
    bestScore = improved.score;
  }

  const games: Game[] = [];
  for (let i = 0; i < best.length; i += 4) {
    games.push({
      court: i / 4 + 1,
      pairA: [best[i], best[i + 1]],
      pairB: [best[i + 2], best[i + 3]],
      winner: null,
      winPoints: input.winPoints,
      lossPoints: input.lossPoints,
      swaps: [],
    });
  }
  return { games, score: bestScore };
}
