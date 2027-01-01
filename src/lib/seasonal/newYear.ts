// New-year confetti: the days it may show, decided on the server in Berlin time.
// The browser's clock is never asked (a wrong device clock would show it in March).

/** First and last Berlin day (inclusive) of the 2027 greeting. */
export const NEW_YEAR_FIRST_DAY = '2027-01-01';
export const NEW_YEAR_LAST_DAY = '2027-01-06';

/** Key of the flag in the browser's localStorage; its value is the Berlin day of the last burst (once a day per device). */
export const NEW_YEAR_FLAG = 'mh-newyear-2027';

/** The calendar day in Europe/Berlin as `YYYY-MM-DD`. */
export function berlinDay(now: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Berlin',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

export function isNewYearWindow(now: Date): boolean {
  const day = berlinDay(now);
  return day >= NEW_YEAR_FIRST_DAY && day <= NEW_YEAR_LAST_DAY;
}

/** Who gets the confetti: a signed-in member, not a demo visitor, not the print page. */
export function showNewYearConfetti(input: {
  now: Date;
  signedIn: boolean;
  demo: boolean;
  pathname: string;
}): boolean {
  if (!input.signedIn || input.demo) return false;
  if (input.pathname.replace(/\/+$/, '').endsWith('/druck')) return false;
  return isNewYearWindow(input.now);
}

/** Pages where a member writes: the snow pauses there (it would drift over the text). */
export function snowPausedOn(pathname: string): boolean {
  const path = pathname.replace(/\/+$/, '');
  return /\/(create|edit|submit|clip)(\/|$)/.test(path) || path === '/event-clipper';
}
