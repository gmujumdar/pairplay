import {
  computeStats,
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
  return { ...state, players: [...state.players, { id, name, hidden: false, startPoints: 0 }] };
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
export function presentPlayers(session: Session): Attendance[] {
  return session.attendance.filter((a) => a.leftAt === null);
}

/**
 * Tick or untick a player.
 * Ticking in: before round 1 counts as on time. A player joining after round 1 counts as
 * having sat once, so they play straight away. A player coming back keeps their history.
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
      const floor = roundsMade ? sitCountForNewcomer(presentPlayers(s).map((a) => a.sitCount)) - 1 : 0;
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
    // The first round is made from the players ticked in so far; everyone ticked before it is on time.
    const sitCounts = Object.fromEntries(here.map((a) => [a.playerId, a.sitCount]));
    const planned = planRound({
      players: here.map((a) => a.playerId),
      courts: s.courts,
      previousRounds: s.rounds,
      sitCounts,
      volunteers: here.filter((a) => a.wantsToSit).map((a) => a.playerId),
      late: here.filter((a) => !a.onTime).map((a) => a.playerId),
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
    if (!round.sittingOut.some((x) => x.player === incoming)) {
      throw new UserError('Only a player sitting out this round can come in.');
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

/** Players sitting out a round who are not (any longer) on court: the ones who can still come in. */
export function availableToSwapIn(round: Round): PlayerId[] {
  const onCourt = new Set(round.games.flatMap((g) => [...g.pairA, ...g.pairB]));
  return round.sittingOut.map((x) => x.player).filter((p) => !onCourt.has(p));
}

// ---- Settings and points ----

export function updateSettings(state: AppState, change: Partial<Settings>): AppState {
  const next = { ...state.settings, ...change };
  const whole = (n: number) => Number.isFinite(n) && Math.round(n) === n;
  if (!whole(next.winPoints) || !whole(next.lossPoints)) throw new UserError('Points must be whole numbers.');
  if (!whole(next.usualCourts) || next.usualCourts < 1 || next.usualCourts > MAX_COURTS) {
    throw new UserError(`Courts must be between 1 and ${MAX_COURTS}.`);
  }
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

export function setStartPoints(state: AppState, id: PlayerId, points: number): AppState {
  if (!Number.isFinite(points) || Math.round(points) !== points) throw new UserError('Points must be a whole number.');
  return { ...state, players: state.players.map((p) => (p.id === id ? { ...p, startPoints: points } : p)) };
}

export interface PointsRow {
  player: Player;
  tonight: PlayerStats;
  allTime: PlayerStats;
}

/** Points table: everyone not hidden, plus anyone who played tonight; highest total first. */
export function pointsTable(state: AppState): PointsRow[] {
  const session = currentSession(state);
  const starts = Object.fromEntries(state.players.map((p) => [p.id, p.startPoints]));
  const allTime = computeStats(state.sessions.flatMap((s) => s.rounds.flatMap((r) => r.games)), starts);
  const tonight = computeStats(session ? session.rounds.flatMap((r) => r.games) : []);
  const zero: PlayerStats = { points: 0, played: 0, won: 0, lost: 0 };
  return state.players
    .filter((p) => !p.hidden || tonight.has(p.id))
    .map((player) => ({ player, tonight: tonight.get(player.id) ?? zero, allTime: allTime.get(player.id) ?? { ...zero, points: player.startPoints } }))
    .sort((a, b) => b.allTime.points - a.allTime.points || b.tonight.points - a.tonight.points || a.player.name.localeCompare(b.player.name));
}

export function markBackedUp(state: AppState, now: Date): AppState {
  return { ...state, lastBackupAt: now.toISOString() };
}

/** True when there is data worth keeping and no backup within the reminder period. */
export function backupDue(state: AppState, now: Date): boolean {
  const hasData = state.sessions.some((s) => s.rounds.length > 0);
  if (!hasData) return false;
  if (!state.lastBackupAt) return true;
  const days = (now.getTime() - new Date(state.lastBackupAt).getTime()) / 86_400_000;
  return days > state.settings.backupReminderDays;
}
