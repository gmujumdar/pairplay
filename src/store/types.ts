import type { PlayerId, Round } from '../rules';

export interface Player {
  id: PlayerId;
  name: string;
  /** Hidden players stay in the data (and keep their points) but leave the list. */
  hidden: boolean;
}

export interface Attendance {
  playerId: PlayerId;
  arrivedAt: string;
  /** Arrived before round 1 was made. */
  onTime: boolean;
  /** Set when the player leaves; cleared if they come back. */
  leftAt: string | null;
  sitCount: number;
  /** Asked to sit out the next round. */
  wantsToSit: boolean;
}

export interface Session {
  id: string;
  /** Date in the app's time zone, YYYY-MM-DD. */
  date: string;
  startedAt: string;
  courts: number;
  attendance: Attendance[];
  rounds: Round[];
  ended: boolean;
}

export const sports = ['badminton', 'tennis', 'pickleball', 'padel', 'table-tennis'] as const;
export type Sport = (typeof sports)[number];

export interface Settings {
  sport: Sport;
  timeZone: string;
  hour12: boolean;
  winPoints: number;
  lossPoints: number;
  usualCourts: number;
  /** Names for courts 1, 2, … in order, e.g. ['A', 'B']. Empty or missing = the number. */
  courtNames: string[];
  backupReminderDays: number;
}

/** One group as the screens see it: its own data, with the shared settings filled in. */
export interface AppState {
  /** Format 1 is also how the app saved everything before groups existed. */
  format: 1;
  players: Player[];
  sessions: Session[];
  currentSessionId: string | null;
  settings: Settings;
  /** When a backup file was last saved, or null if never. */
  lastBackupAt: string | null;
  /** The session that was still running when that backup was made, if any: it may have changed since. */
  runningAtBackup?: string | null;
}

/** Settings that are the same for every group on this phone. The rest belong to one group. */
export type SharedSettings = Pick<Settings, 'timeZone' | 'hour12' | 'backupReminderDays'>;
export type GroupSettings = Omit<Settings, keyof SharedSettings>;

/** A group of players, such as "Tuesday badminton". Nothing is shared between groups. */
export interface Group {
  id: string;
  name: string;
  players: Player[];
  sessions: Session[];
  currentSessionId: string | null;
  settings: GroupSettings;
  lastBackupAt: string | null;
  runningAtBackup: string | null;
}

/** Everything saved on this phone. There is always at least one group. */
export interface Phone {
  format: 2;
  groups: Group[];
  openGroupId: string;
  shared: SharedSettings;
  /** The group made from data saved before groups existed, while the old copy is still kept. */
  oldCopyGroupId: string | null;
}

export const defaultSettings: Settings = {
  sport: 'badminton',
  timeZone: 'Asia/Kolkata',
  hour12: true,
  winPoints: 50,
  lossPoints: -50,
  usualCourts: 2,
  courtNames: [],
  backupReminderDays: 14,
};

export const emptyState = (): AppState => ({
  format: 1,
  players: [],
  sessions: [],
  currentSessionId: null,
  settings: { ...defaultSettings },
  lastBackupAt: null,
});
