/** Date (YYYY-MM-DD) in the given time zone. */
export function dateIn(timeZone: string, at: Date): string {
  // en-CA formats dates as YYYY-MM-DD.
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(at);
}

/** "8:40 pm" or "20:40". */
export function formatTime(iso: string, timeZone: string, hour12: boolean): string {
  return new Intl.DateTimeFormat('en-IN', { timeZone, hour: 'numeric', minute: '2-digit', hour12 })
    .format(new Date(iso))
    .replace(/\s?(AM|PM)$/i, (m) => ' ' + m.trim().toLowerCase());
}

/** "Wed 17 Dec" for a YYYY-MM-DD date. */
export function formatDay(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  return new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(
    new Date(Date.UTC(y, m - 1, d)),
  );
}
