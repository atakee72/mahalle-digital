/**
 * Shared default query options for the calendar. Used by BOTH the SSR
 * prefetch (calendar.astro → lib/eventsQuery.ts) and the client island
 * (CalendarPageInner).
 *
 * Dependency-free (pure JS + Date) so it can be imported from both server
 * (MongoDB) and client code without dragging server-only modules into the
 * browser bundle. See CLAUDE.md "Server-only modules bleeding into client
 * bundles" for the pattern.
 *
 * The range is the whole VISIBLE GRID of the month (first Monday to last
 * Sunday), not the month alone (2026-12-30): the grid shows the last days of
 * the month before and the first days of the month after, and with a
 * month-only range those days always looked empty.
 *
 * The grid days are computed in the caller's LOCAL zone (the browser's — the
 * same zone date-fns uses for the grid cells). The server prefetch runs in UTC,
 * so one day is added on each side; the views place an event by the day it
 * covers, a day too many in the answer shows nowhere.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

/** First and last moment of the month grid (Monday-first weeks), local zone. */
export function calendarGridRange(month: Date): { start: Date; end: Date } {
  const y = month.getFullYear();
  const m = month.getMonth();
  const first = new Date(y, m, 1);
  const last = new Date(y, m + 1, 0);
  const lead = (first.getDay() + 6) % 7; // days of the month before
  const tail = 6 - ((last.getDay() + 6) % 7); // days of the month after
  return {
    start: new Date(y, m, 1 - lead, 0, 0, 0, 0),
    end: new Date(y, m + 1, tail, 23, 59, 59, 999),
  };
}

/** True when the event covers at least one moment of the month (local zone). */
export function eventTouchesMonth(
  ev: { startDate: Date | string; endDate?: Date | string | null },
  month: Date
): boolean {
  const y = month.getFullYear();
  const m = month.getMonth();
  const monthStart = new Date(y, m, 1, 0, 0, 0, 0).getTime();
  const monthEnd = new Date(y, m + 1, 0, 23, 59, 59, 999).getTime();
  const start = new Date(ev.startDate).getTime();
  const end = ev.endDate ? new Date(ev.endDate).getTime() : start;
  return start <= monthEnd && (Number.isNaN(end) ? start : end) >= monthStart;
}

/**
 * True when the AGENDA of the month lists the event (2026-12-30): every event
 * of the month, plus the events that START on the grey days AFTER it (the rest
 * of the last visible week — 1–3 Jan under December). The grey days BEFORE the
 * month stay out: they belong to the month before and are mostly past.
 */
export function eventInAgendaRange(
  ev: { startDate: Date | string; endDate?: Date | string | null },
  month: Date
): boolean {
  if (eventTouchesMonth(ev, month)) return true;
  const monthEnd = new Date(month.getFullYear(), month.getMonth() + 1, 0, 23, 59, 59, 999).getTime();
  const start = new Date(ev.startDate).getTime();
  return start > monthEnd && start <= calendarGridRange(month).end.getTime();
}

export function getDefaultCalendarQueryOptions(now: Date = new Date()) {
  const { start, end } = calendarGridRange(now);
  return {
    sortBy: 'startDate' as const,
    sortOrder: 'asc' as const,
    dateFrom: new Date(start.getTime() - DAY_MS),
    dateTo: new Date(end.getTime() + DAY_MS),
  };
}
