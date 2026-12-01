// Forum index: the newest post of the list is shown two cards wide on
// desktop while it is young (owner, 2026-12-01). Pure rule, tested.

export const LEAD_MAX_AGE_MS = 48 * 60 * 60 * 1000;

export interface LeadInput {
  /** Position in the visible list (pins excluded). */
  index: number;
  date: string | Date | undefined | null;
  now: number;
  /** The viewer's own pending / rejected / reported state, else null. */
  ownStatus: string | null | undefined;
}

export function isWideLead({ index, date, now, ownStatus }: LeadInput): boolean {
  if (index !== 0) return false;
  // Status cells are built for exactly one grid slot.
  if (ownStatus) return false;
  if (!date) return false;
  const at = new Date(date).getTime();
  if (!Number.isFinite(at)) return false;
  const age = now - at;
  // A small future skew (client clock behind the server) still counts as new.
  return age > -60_000 && age < LEAD_MAX_AGE_MS;
}
