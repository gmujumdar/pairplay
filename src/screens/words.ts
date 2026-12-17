import type { Sport } from '../store/types';

/** Sport only changes wording: table tennis is played on tables, everything else on courts. */
export function placeWord(sport: Sport, plural = false): string {
  const word = sport === 'table-tennis' ? 'table' : 'court';
  return plural ? `${word}s` : word;
}

export const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
