// Snowfall: when it shows. Pure rules (no database, no browser) — the stored switch is read in
// snowSwitch.ts and handed in here.
//
// Two things decide, in this order:
//   1. the admin's switch („Schnee an/aus" on /admin/schnee), as long as it has not run out —
//      it wins over the calendar in both directions;
//   2. the calendar window below (Berlin days, both included).
// A switch always carries its last day, so a switched-on snow ends by itself and cannot be
// forgotten; after that day the calendar decides again.
import { berlinDay } from './newYear';

/** The calendar window of the winter 2026/27: the snow falls on these Berlin days by itself. */
export const SNOW_FIRST_DAY = '2027-01-01';
export const SNOW_LAST_DAY = '2027-01-31';

/** How long a switched-on snow may run; the admin page offers exactly these. */
export const SNOW_ON_DAYS = [3, 7, 14] as const;

/** The stored switch: on or off, through the Berlin day `untilDay` (included). */
export type SnowSwitch = { mode: 'on' | 'off'; untilDay: string };

export type SnowState = {
  on: boolean;
  /** Who decided: the admin's switch, or the calendar. */
  by: 'switch' | 'calendar';
  /** Last Berlin day of this state, when there is one (an „off" by the calendar has none). */
  untilDay?: string;
};

const DAY = /^\d{4}-\d{2}-\d{2}$/;

export function isSnowWindow(day: string): boolean {
  return day >= SNOW_FIRST_DAY && day <= SNOW_LAST_DAY;
}

/** A Berlin day plus n calendar days, as `YYYY-MM-DD`. */
export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Only a well-formed switch counts; anything else in the database is treated as „no switch". */
export function parseSnowSwitch(doc: unknown): SnowSwitch | null {
  const d = doc as { mode?: unknown; untilDay?: unknown } | null | undefined;
  if (!d || (d.mode !== 'on' && d.mode !== 'off')) return null;
  if (typeof d.untilDay !== 'string' || !DAY.test(d.untilDay)) return null;
  return { mode: d.mode, untilDay: d.untilDay };
}

/** Is it snowing now, and who says so? */
export function snowState(now: Date, sw: SnowSwitch | null): SnowState {
  const today = berlinDay(now);
  if (sw && today <= sw.untilDay) return { on: sw.mode === 'on', by: 'switch', untilDay: sw.untilDay };
  if (isSnowWindow(today)) return { on: true, by: 'calendar', untilDay: SNOW_LAST_DAY };
  return { on: false, by: 'calendar' };
}

/**
 * What a press on the admin page stores. `null` = remove the switch (the calendar decides).
 *  - on:  snow from now through today + `days`.
 *  - off: inside the calendar window, off through the window's last day; outside it there is
 *         nothing to hold back, so the switch is just removed.
 *  - calendar: remove the switch.
 */
export function switchFor(
  action: 'on' | 'off' | 'calendar',
  now: Date,
  days: number = SNOW_ON_DAYS[1],
): SnowSwitch | null {
  const today = berlinDay(now);
  if (action === 'on') {
    const n = (SNOW_ON_DAYS as readonly number[]).includes(days) ? days : SNOW_ON_DAYS[1];
    return { mode: 'on', untilDay: addDays(today, n) };
  }
  if (action === 'off' && isSnowWindow(today)) return { mode: 'off', untilDay: SNOW_LAST_DAY };
  return null;
}

/** Who may see snow at all: a signed-in member, not a demo visitor, not the print page. */
export function snowAudience(input: { signedIn: boolean; demo: boolean; pathname: string }): boolean {
  if (!input.signedIn || input.demo) return false;
  return !input.pathname.replace(/\/+$/, '').endsWith('/druck');
}
