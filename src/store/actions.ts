import {
  computeStats,
  exchangePlayers,
  planRound,
  reshuffleRound,
  sitCountForNewcomer,
  swapPlayer,
  type PlayerId,
  type PlayerStats,
  type Rng,
  type Round,
  type Winner,
} from '../rules';
import { dateIn } from './time';
import type { AppState, Attendance, Player, Session, Settings } from './types';

/**
 * Every change to the app's data goes through these functions.
 * Each takes the old state and returns a new one; nothing is changed in place.
 */

export class UserError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UserError';
  }
}

export const MAX_COURTS = 20;

export function currentSession(state: AppState): Session | null {
  return state.sessions.find((s) => s.id === state.currentSessionId && !s.ended) ?? null;
}

function updateSession(state: AppState, change: (s: Session) => Session): AppState {
  const session = currentSession(state);
  if (!session) throw new UserError('Start a session first.');
  return { ...state, sessions: state.sessions.map((s) => (s.id === session.id ? change(s) : s)) };
}

const normalise = (name: string) => name.trim().replace(/\s+/g, ' ');

// ---- Roster ----

export function addPlayer(state: AppState, rawName: string, id: PlayerId): AppState {
  const name = normalise(rawName);
  if (!name) throw new UserError('Type a name first.');
  const clash = state.players.find((p) => p.name.toLowerCase() === name.toLowerCase());
  if (clash) {
    throw new UserError(
      clash.hidden ? `${clash.name} is already saved but hidden. Show hidden players to bring them back.` : `${clash.name} is already on the list. Try adding an initial, e.g. "${name} K".`,
    );
  }
  return { ...state, players: [...state.players, { id, name, hidden: false }] };
}

export function renamePlayer(state: AppState, id: PlayerId, rawName: string): AppState {
  const name = normalise(rawName);
  if (!name) throw new UserError('Type a name first.');
  if (state.players.some((p) => p.id !== id && p.name.toLowerCase() === name.toLowerCase())) {
    throw new UserError(`${name} is already on the list.`);
  }
  return { ...state, players: state.players.map((p) => (p.id === id ? { ...p, name } : p)) };
}

export function setHidden(state: AppState, id: PlayerId, hidden: boolean): AppState {
  return { ...state, players: state.players.map((p) => (p.id === id ? { ...p, hidden } : p)) };
}

// ---- Session ----

export function startSession(state: AppState, id: string, now: Date): AppState {
  const ended = state.sessions.map((s) => (s.id === state.currentSessionId ? { ...s, ended: true } : s));
  const session: Session = {
    id,
    date: dateIn(state.settings.timeZone, now),
    startedAt: now.toISOString(),
    courts: state.settings.usualCourts,
    attendance: [],
    rounds: [],
    ended: false,
  };
  return { ...state, sessions: [...ended, session], currentSessionId: id };
}

export function endSession(state: AppState): AppState {
  return { ...updateSession(state, (s) => ({ ...s, ended: true })), currentSessionId: null };
}

export function setCourts(state: AppState, courts: number): AppState {
  const n = Math.max(1, Math.min(MAX_COURTS, Math.round(courts)));
  return updateSession(state, (s) => ({ ...s, courts: n }));
}

/** Players here now (ticked in and not gone). */
/** Players here now, in the order they were ticked in (first arrival first). */
export function presentPlayers(session: Session): Attendance[] {
  return session.attendance
    .map((a, i) => ({ a, i }))
    .filter(({ a }) => a.leftAt === null)
    .sort((x, y) => (x.a.arrivedAt < y.a.arrivedAt ? -1 : x.a.arrivedAt > y.a.arrivedAt ? 1 : x.i - y.i))
    .map(({ a }) => a);
}

/**
 * Tick or untick a player.
 * Ticking in: before round 1 counts as on time. A player joining after round 1 is the latest
 * arrival, so they are first in line to sit out. A player coming back keeps their history.
 * Unticking: before they have played, they are simply removed; after, they are marked as left.
 */
export function toggleHere(state: AppState, playerId: PlayerId, now: Date): AppState {
  return updateSession(state, (s) => {
    const existing = s.attendance.find((a) => a.playerId === playerId);
    const roundsMade = s.rounds.length > 0;

    if (existing && existing.leftAt === null) {
      const hasPlayed = s.rounds.some(
        (r) =>
          r.sittingOut.some((x) => x.player === playerId) ||
          r.games.some((g) => [...g.pairA, ...g.pairB].includes(playerId)),
      );
      if (!hasPlayed) return { ...s, attendance: s.attendance.filter((a) => a.playerId !== playerId) };
      return {
        ...s,
        attendance: s.attendance.map((a) => (a.playerId === playerId ? { ...a, leftAt: now.toISOString(), wantsToSit: false } : a)),
      };
    }

    if (existing) {
      // Coming back after leaving: keep their sit count, but don't let it fall behind the others.
      const floor = roundsMade ? sitCountForNewcomer(presentPlayers(s).map((a) => a.sitCount)) : 0;
      return {
        ...s,
        attendance: s.attendance.map((a) =>
          a.playerId === playerId ? { ...a, leftAt: null, sitCount: Math.max(a.sitCount, floor) } : a,
        ),
      };
    }

    const arrival: Attendance = {
      playerId,
      arrivedAt: now.toISOString(),
      onTime: !roundsMade,
      leftAt: null,
      sitCount: roundsMade ? sitCountForNewcomer(presentPlayers(s).map((a) => a.sitCount)) : 0,
      wantsToSit: false,
    };
    return { ...s, attendance: [...s.attendance, arrival] };
  });
}

export function toggleSitNext(state: AppState, playerId: PlayerId): AppState {
  return updateSession(state, (s) => ({
    ...s,
    attendance: s.attendance.map((a) => (a.playerId === playerId ? { ...a, wantsToSit: !a.wantsToSit } : a)),
  }));
}

// ---- Rounds ----

export function lastRound(session: Session): Round | null {
  return session.rounds[session.rounds.length - 1] ?? null;
}

/** Courts in the last round with no result entered yet. */
export function missingResults(session: Session): number[] {
  const last = lastRound(session);
  return last ? last.games.filter((g) => g.winner === null).map((g) => g.court) : [];
}

export function makeRound(state: AppState, rng: Rng): AppState {
  return updateSession(state, (s) => {
    const here = presentPlayers(s);
    if (here.length < 4) throw new UserError(`At least 4 players are needed. ${here.length} ticked in.`);
    // Players go in arrival order: in round 1 the first to arrive play and the last sit out.
    const sitCounts = Object.fromEntries(here.map((a) => [a.playerId, a.sitCount]));
    const planned = planRound({
      players: here.map((a) => a.playerId),
      courts: s.courts,
      previousRounds: s.rounds,
      sitCounts,
      volunteers: here.filter((a) => a.wantsToSit).map((a) => a.playerId),
      winPoints: state.settings.winPoints,
      lossPoints: state.settings.lossPoints,
      rng,
    });
    const sat = new Set(planned.round.sittingOut.map((x) => x.player));
    return {
      ...s,
      rounds: [...s.rounds, planned.round],
      attendance: s.attendance.map((a) =>
        a.playerId in planned.sitCounts
          ? { ...a, sitCount: planned.sitCounts[a.playerId], wantsToSit: sat.has(a.playerId) ? false : a.wantsToSit }
          : a,
      ),
    };
  });
}

export function reshuffle(state: AppState, rng: Rng): AppState {
  return updateSession(state, (s) => {
    const last = lastRound(s);
    if (!last) throw new UserError('There is no round to reshuffle.');
    if (last.games.some((g) => g.winner !== null)) throw new UserError('Reshuffle is locked once a result is saved.');
    const again = reshuffleRound(last, s.rounds.slice(0, -1), rng);
    return { ...s, rounds: [...s.rounds.slice(0, -1), again] };
  });
}

/** Save, change or clear (null) the result of one game. Works on any round, so mistakes can be fixed. */
export function setWinner(state: AppState, roundNumber: number, court: number, winner: Winner): AppState {
  return updateSession(state, (s) => ({
    ...s,
    rounds: s.rounds.map((r) =>
      r.number !== roundNumber ? r : { ...r, games: r.games.map((g) => (g.court === court ? { ...g, winner } : g)) },
    ),
  }));
}

// ---- Swap ----

/**
 * Swap a player out of a game that has no result yet. The player coming in must be sitting out
 * that round; their sit-out still counts. Optionally marks the player going out as left.
 */
export function swapInGame(
  state: AppState,
  roundNumber: number,
  court: number,
  out: PlayerId,
  incoming: PlayerId,
  outHasLeft: boolean,
  now: Date,
): AppState {
  let next = updateSession(state, (s) => {
    const round = s.rounds.find((r) => r.number === roundNumber);
    const game = round?.games.find((g) => g.court === court);
    if (!round || !game) throw new UserError('That game no longer exists.');
    if (game.winner !== null) throw new UserError('Clear the result before swapping a player.');
    if (!availableToSwapIn(round, s).includes(incoming)) {
      throw new UserError('Only a player who is here and not on court can come in.');
    }
    if (round.games.some((g) => [...g.pairA, ...g.pairB].includes(incoming))) {
      throw new UserError('That player is already on court.');
    }
    const swapped = swapPlayer(game, out, incoming);
    return {
      ...s,
      rounds: s.rounds.map((r) =>
        r.number !== roundNumber ? r : { ...r, games: r.games.map((g) => (g.court === court ? swapped : g)) },
      ),
    };
  });
  if (outHasLeft) {
    next = updateSession(next, (s) => ({
      ...s,
      attendance: s.attendance.map((a) => (a.playerId === out ? { ...a, leftAt: now.toISOString(), wantsToSit: false } : a)),
    }));
  }
  return next;
}

/**
 * Players who can come on court in a round: those sitting out it, and, in the latest round,
 * anyone ticked in who is not on court (such as a late arrival). Players who left are not offered.
 */
export function availableToSwapIn(round: Round, session?: Session): PlayerId[] {
  const onCourt = new Set(round.games.flatMap((g) => [...g.pairA, ...g.pairB]));
  const gone = new Set(session ? session.attendance.filter((a) => a.leftAt !== null).map((a) => a.playerId) : []);
  const out = round.sittingOut.map((x) => x.player).filter((p) => !onCourt.has(p) && !gone.has(p));
  if (session && lastRound(session)?.number === round.number) {
    for (const a of presentPlayers(session)) if (!onCourt.has(a.playerId) && !out.includes(a.playerId)) out.push(a.playerId);
  }
  return out;
}

/** Two players on court trade places, on the same court or across courts. Both games must have no result yet. */
export function tradePlaces(state: AppState, roundNumber: number, a: PlayerId, b: PlayerId): AppState {
  return updateSession(state, (s) => {
    const round = s.rounds.find((r) => r.number === roundNumber);
    if (!round) throw new UserError('That round no longer exists.');
    const involved = round.games.filter((g) => [...g.pairA, ...g.pairB].some((p) => p === a || p === b));
    if (involved.some((g) => g.winner !== null)) throw new UserError('Clear the result before swapping players.');
    let games;
    try {
      games = exchangePlayers(round.games, a, b);
    } catch (e) {
      throw new UserError(e instanceof Error ? e.message : 'Those players cannot trade places.');
    }
    return { ...s, rounds: s.rounds.map((r) => (r.number === roundNumber ? { ...r, games } : r)) };
  });
}

// ---- Settings and points ----

export function updateSettings(state: AppState, change: Partial<Settings>): AppState {
  const next = { ...state.settings, ...change };
  const whole = (n: number) => Number.isFinite(n) && Math.round(n) === n;
  if (!whole(next.winPoints) || !whole(next.lossPoints)) throw new UserError('Points must be whole numbers.');
  if (!whole(next.usualCourts) || next.usualCourts < 1 || next.usualCourts > MAX_COURTS) {
    throw new UserError(`Courts must be between 1 and ${MAX_COURTS}.`);
  }
  if (!Array.isArray(next.courtNames)) throw new UserError('Court names could not be read.');
  const names = next.courtNames.map((n) => n.trim());
  if (names.some((n) => n.length > 12)) throw new UserError('Keep each court name to 12 letters or fewer.');
  const named = names.filter((n) => n !== '').map((n) => n.toLowerCase());
  if (new Set(named).size !== named.length) throw new UserError('Two courts have the same name.');
  next.courtNames = names;
  if (!whole(next.backupReminderDays) || next.backupReminderDays < 1 || next.backupReminderDays > 365) {
    throw new UserError('Backup reminder must be between 1 and 365 days.');
  }
  try {
    new Intl.DateTimeFormat('en', { timeZone: next.timeZone });
  } catch {
    throw new UserError('That time zone is not known.');
  }
  return { ...state, settings: next };
}

export interface PointsRow {
  player: Player;
  tonight: PlayerStats;
  allTime: PlayerStats;
}

/** Points table: everyone not hidden, plus anyone who played tonight; highest total first. */
export function pointsTable(state: AppState): PointsRow[] {
  const session = currentSession(state);
  const allTime = computeStats(state.sessions.flatMap((s) => s.rounds.flatMap((r) => r.games)));
  const tonight = computeStats(session ? session.rounds.flatMap((r) => r.games) : []);
  const zero: PlayerStats = { points: 0, played: 0, won: 0, lost: 0 };
  return state.players
    .filter((p) => !p.hidden || tonight.has(p.id))
    .map((player) => ({ player, tonight: tonight.get(player.id) ?? zero, allTime: allTime.get(player.id) ?? zero }))
    .sort((a, b) => b.allTime.points - a.allTime.points || b.tonight.points - a.tonight.points || a.player.name.localeCompare(b.player.name));
}

export type PointsColumn = 'name' | 'played' | 'tonight' | 'playedAll' | 'days' | 'total';
export type PointsSort = { column: PointsColumn; reversed: boolean };

/**
 * Re-orders the points table by one column: names A to Z, numbers highest first, or the other way
 * round when reversed. Players who are level stay in the usual order (highest total first).
 */
export function sortPoints(rows: PointsRow[], days: Map<PlayerId, number>, { column, reversed }: PointsSort): PointsRow[] {
  const number = (r: PointsRow): number => {
    if (column === 'played') return r.tonight.played;
    if (column === 'tonight') return r.tonight.points;
    if (column === 'playedAll') return r.allTime.played;
    if (column === 'days') return days.get(r.player.id) ?? 0;
    return r.allTime.points;
  };
  const compare = (a: PointsRow, b: PointsRow) =>
    column === 'name' ? a.player.name.localeCompare(b.player.name) : number(b) - number(a);
  return [...rows].sort((a, b) => (reversed ? compare(b, a) : compare(a, b)));
}

export function markBackedUp(state: AppState, now: Date): AppState {
  return { ...state, lastBackupAt: now.toISOString(), runningAtBackup: state.currentSessionId };
}

/** True when there is data worth keeping and no backup within the reminder period. */
export function backupDue(state: AppState, now: Date): boolean {
  const hasData = state.sessions.some((s) => s.rounds.length > 0);
  if (!hasData) return false;
  if (!state.lastBackupAt) return true;
  const days = (now.getTime() - new Date(state.lastBackupAt).getTime()) / 86_400_000;
  return days > state.settings.backupReminderDays;
}

// ---- Partners and attendance ----

/** Days attended per player: different session dates on which they were ticked in. */
export function daysAttended(state: AppState): Map<PlayerId, number> {
  const dates = new Map<PlayerId, Set<string>>();
  for (const s of state.sessions) {
    for (const a of s.attendance) {
      if (!dates.has(a.playerId)) dates.set(a.playerId, new Set());
      dates.get(a.playerId)!.add(s.date);
    }
  }
  return new Map([...dates].map(([id, set]) => [id, set.size]));
}

export type Outcome = 'W' | 'L';

const pairKey = (a: PlayerId, b: PlayerId) => (a < b ? `${a}|${b}` : `${b}|${a}`);

/** Results of each pair of partners, in game order. Games with no result are left out. */
export function partnerResults(sessions: Session[]): Map<string, Outcome[]> {
  const out = new Map<string, Outcome[]>();
  const add = (pair: [PlayerId, PlayerId], o: Outcome) => {
    const k = pairKey(pair[0], pair[1]);
    if (!out.has(k)) out.set(k, []);
    out.get(k)!.push(o);
  };
  for (const s of sessions) {
    for (const r of s.rounds) {
      for (const g of r.games) {
        if (g.winner !== 'A' && g.winner !== 'B') continue;
        add(g.pairA, g.winner === 'A' ? 'W' : 'L');
        add(g.pairB, g.winner === 'B' ? 'W' : 'L');
      }
    }
  }
  return out;
}

export interface PartnerGrid {
  /** The session shown for "tonight": the running one, else the last one with rounds. */
  session: Session | null;
  players: Player[];
  /** Text for the cell of two different players, or '' when they never partnered. */
  cell: (a: PlayerId, b: PlayerId) => string;
}

/**
 * Partner grid. Tonight: W or L per game, comma separated. All time: counts like "5W 2L".
 * Rows follow the Points table order; hidden players are included when they have results.
 */
export function partnerGrid(state: AppState, scope: 'tonight' | 'all'): PartnerGrid {
  const session = currentSession(state) ?? [...state.sessions].reverse().find((s) => s.rounds.length > 0) ?? null;
  const sessions = scope === 'all' ? state.sessions : session ? [session] : [];
  const results = partnerResults(sessions);
  const inGrid = new Set<PlayerId>();
  if (scope === 'tonight' && session) {
    for (const r of session.rounds) for (const g of r.games) for (const p of [...g.pairA, ...g.pairB]) inGrid.add(p);
  } else {
    for (const k of results.keys()) for (const p of k.split('|')) inGrid.add(p);
  }
  const order = pointsTable(state).map((r) => r.player.id);
  const rank = (id: PlayerId) => (order.includes(id) ? order.indexOf(id) : order.length);
  const players = state.players.filter((p) => inGrid.has(p.id)).sort((a, b) => rank(a.id) - rank(b.id));
  const cell = (a: PlayerId, b: PlayerId) => {
    const list = results.get(pairKey(a, b)) ?? [];
    if (list.length === 0) return '';
    if (scope === 'tonight') return list.join(', ');
    const w = list.filter((o) => o === 'W').length;
    return `${w}W ${list.length - w}L`;
  };
  return { session, players, cell };
}
