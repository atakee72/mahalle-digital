/**
 * What a queue row (`flaggedContent`) carries so the admin sees what will be PUBLISHED (2026-12-21).
 * Before: forum rows had no photos, event rows no place or time, and a listing row showed the plain
 * text only while the detail page prints `description`. The AI checks always saw all of it.
 *
 * Pure — no server imports. Used by the create, publish and edit routes.
 */

/** Image list (`{ url }` objects or plain url strings) as urls, empty entries dropped. */
export function rowImageUrls(list: unknown): string[] {
  if (!Array.isArray(list)) return [];
  return list
    .map((i) => (typeof i === 'string' ? i : String((i as { url?: unknown })?.url ?? '')).trim())
    .filter(Boolean);
}

/** Marker in a listing row's body when the card/search text differs from the detail-page text. */
export const LISTING_PLAIN_DIFFERS = '[Karten- und Suchtext weicht ab:]';

/**
 * Listing row body: the detail page prints `description`, cards and search print the plain text.
 * Equal (the form sends both equal) = once. Different = both, the second one marked.
 */
export function listingRowBody(description: unknown, plain: unknown): string {
  const d = typeof description === 'string' ? description.trim() : '';
  const p = typeof plain === 'string' ? plain.trim() : '';
  if (!d) return p;
  if (!p || p === d) return d;
  return `${d}\n\n${LISTING_PLAIN_DIFFERS} ${p}`;
}

export type RowEventInfo = { location?: string; startDate?: Date; endDate?: Date; allDay?: boolean };

/** Event row: where and when. Invalid or missing values are left out. */
export function eventRowInfo(e: { location?: unknown; startDate?: unknown; endDate?: unknown; allDay?: unknown }): RowEventInfo {
  const date = (v: unknown): Date | undefined => {
    if (v == null || v === '') return undefined;
    const d = new Date(v as string | number | Date);
    return Number.isNaN(d.getTime()) ? undefined : d;
  };
  const info: RowEventInfo = {};
  const loc = typeof e.location === 'string' ? e.location.trim() : '';
  if (loc) info.location = loc;
  const start = date(e.startDate);
  const end = date(e.endDate);
  if (start) info.startDate = start;
  if (end) info.endDate = end;
  if (e.allDay === true) info.allDay = true;
  return info;
}
