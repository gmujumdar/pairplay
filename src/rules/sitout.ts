import type { Rng } from './random';
import type { PlayerId, SitOut } from './types';

export const PLAYERS_PER_GAME = 4;

export class NotEnoughPlayersError extends Error {
  constructor(public readonly present: number) {
    super(`At least ${PLAYERS_PER_GAME} players are needed; ${present} present.`);
    this.name = 'NotEnoughPlayersError';
  }
}

/** Courts that can hold a full game: the smaller of the court count and players / 4. */
export function courtsUsed(playerCount: number, courts: number): number {
  return Math.max(0, Math.min(courts, Math.floor(playerCount / PLAYERS_PER_GAME)));
}

export interface SitOutInput {
  /** Players present and not marked as left, in the order they arrived (first arrival first). */
  players: PlayerId[];
  courts: number;
  /** 1 for the first round of the session. */
  roundNumber: number;
  /** How many times each player has sat out tonight. Missing = 0. */
  sitCounts: Record<PlayerId, number>;
  /** Players who asked to sit out next round. */
  volunteers: PlayerId[];
  /** Players who sat out the previous round. */
  satLastRound: PlayerId[];
  rng: Rng;
}

export interface SitOutResult {
  courtsUsed: number;
  sittingOut: SitOut[];
  playing: PlayerId[];
}

/**
 * Picks who sits out this round.
 * Order: volunteers first, then players who have sat the fewest times, avoiding anyone who sat
 * last round; among equals, the latest arrival sits first. So the sit-out order runs from the last
 * to arrive back to the first, round after round, and nobody sits twice until everyone has sat once.
 */
export function pickSitOuts(input: SitOutInput): SitOutResult {
  const { players, courts } = input;
  if (players.length < PLAYERS_PER_GAME) throw new NotEnoughPlayersError(players.length);

  const used = courtsUsed(players.length, courts);
  const spots = players.length - used * PLAYERS_PER_GAME;
  const present = new Set(players);
  const count = (p: PlayerId) => input.sitCounts[p] ?? 0;
  const satLast = new Set(input.satLastRound);
  const arrival = new Map(players.map((p, i) => [p, i]));

  // Fewest sits first, then not back-to-back, then the latest arrival first.
  const byTurn = (list: PlayerId[]) =>
    [...list].sort(
      (a, b) =>
        count(a) - count(b) ||
        Number(satLast.has(a)) - Number(satLast.has(b)) ||
        (arrival.get(b) ?? 0) - (arrival.get(a) ?? 0),
    );

  const chosen: SitOut[] = [];
  const isChosen = (p: PlayerId) => chosen.some((s) => s.player === p);

  // 1. Volunteers. If there are more volunteers than spots, those whose turn it is go first.
  const volunteers = byTurn(unique(input.volunteers).filter((p) => present.has(p)));
  for (const p of volunteers.slice(0, spots)) chosen.push({ player: p, volunteered: true });

  // 2. Everyone else, in turn.
  const rest = byTurn(players.filter((p) => !isChosen(p)));
  for (const p of rest.slice(0, spots - chosen.length)) chosen.push({ player: p, volunteered: false });

  const sitting = new Set(chosen.map((s) => s.player));
  return {
    courtsUsed: used,
    sittingOut: chosen,
    playing: players.filter((p) => !sitting.has(p)),
  };
}

/** New sit counts after a round's sit-outs. */
export function addSitOuts(sitCounts: Record<PlayerId, number>, sittingOut: SitOut[]): Record<PlayerId, number> {
  const next = { ...sitCounts };
  for (const s of sittingOut) next[s.player] = (next[s.player] ?? 0) + 1;
  return next;
}

/**
 * Sit count for a player who joins after round 1.
 * They start level with those who have sat the least, so, as the latest arrival, they are first
 * in line to sit out (whoever came last sits first).
 */
export function sitCountForNewcomer(sitCountsOfPresent: number[]): number {
  if (sitCountsOfPresent.length === 0) return 0;
  return Math.min(...sitCountsOfPresent);
}

function unique<T>(items: T[]): T[] {
  return [...new Set(items)];
}
