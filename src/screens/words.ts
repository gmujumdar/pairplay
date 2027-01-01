import type { Settings, Sport } from '../store/types';

export const sportNames: Record<Sport, string> = {
  badminton: 'Badminton',
  tennis: 'Tennis',
  pickleball: 'Pickleball',
  padel: 'Padel',
  'table-tennis': 'Table tennis',
};

/** "1 session", "2 sessions". */
export const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** Sport only changes wording: table tennis is played on tables, everything else on courts. */
export function placeWord(sport: Sport, plural = false): string {
  const word = sport === 'table-tennis' ? 'table' : 'court';
  return plural ? `${word}s` : word;
}

export const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** A court's name from Settings ("A"), or its number when it has none. */
export function courtName(settings: Pick<Settings, 'courtNames'>, court: number): string {
  return settings.courtNames[court - 1]?.trim() || String(court);
}
