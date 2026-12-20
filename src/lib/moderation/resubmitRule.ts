/**
 * Editing a REJECTED item (2026-12-17). Before: nobody could. Now the author may edit it and send
 * it to the queue again; an admin's edit republishes it at once.
 *
 *   'blocked'    pending item, or an item with a warning label     -> 403 edit_blocked_by_moderation
 *   'normal'     approved item                                      -> today's edit path, unchanged
 *   'unchanged'  member, rejected, nothing changed                  -> 400 resubmit_unchanged
 *   'resubmit'   member, rejected, content changed                  -> pending + a new queue row, always
 *   'republish'  admin, rejected                                    -> approved at once (no AI)
 *
 * Pure rule — no server imports (the comparison helpers are used by the edit routes only, but the
 * file stays dependency-free like adminAuthorRule.ts).
 */
export type ResubmitOutcome = 'blocked' | 'normal' | 'unchanged' | 'resubmit' | 'republish';

export function resubmitOutcome(p: {
  moderationStatus: string | null | undefined;
  hasWarningLabel?: boolean | null;
  isAdmin: boolean;
  changed: boolean;
}): ResubmitOutcome {
  if (p.hasWarningLabel) return 'blocked';
  if (p.moderationStatus === 'approved') return 'normal';
  if (p.moderationStatus !== 'rejected') return 'blocked';
  if (p.isAdmin) return 'republish';
  return p.changed ? 'resubmit' : 'unchanged';
}

/** The category on a resubmission queue row whose AI check found nothing. */
export const EDITED_AFTER_REJECT = 'edited_after_reject';

// ─── "did it change" helpers ────────────────────────────────────────────────────────────

const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : v == null ? '' : String(v).trim());

/** Image list as an ordered list of urls (items are `{ url }` objects or plain url strings). */
export function imageUrls(list: unknown): string[] {
  if (!Array.isArray(list)) return [];
  return list.map((i) => (typeof i === 'string' ? i : text((i as { url?: unknown })?.url)));
}

function sameList(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

export function sameTags(a: unknown, b: unknown): boolean {
  const norm = (v: unknown) => (Array.isArray(v) ? v.map(text) : []);
  return sameList(norm(a), norm(b));
}

export function sameImages(a: unknown, b: unknown): boolean {
  return sameList(imageUrls(a), imageUrls(b));
}

export function sameDate(a: unknown, b: unknown): boolean {
  const t = (v: unknown) => (v == null || v === '' ? null : new Date(v as string | number | Date).getTime());
  return t(a) === t(b);
}

export function sameText(a: unknown, b: unknown): boolean {
  return text(a) === text(b);
}

/** Forum posts (topic, announcement, recommendation): title, body, tags, images. */
export function postChanged(
  prev: { title?: unknown; body?: unknown; tags?: unknown; images?: unknown },
  next: { title?: unknown; body?: unknown; tags?: unknown; images?: unknown }
): boolean {
  return !(
    sameText(prev.title, next.title) &&
    sameText(prev.body, next.body) &&
    sameTags(prev.tags, next.tags) &&
    sameImages(prev.images, next.images)
  );
}

type EventFields = {
  title?: unknown; body?: unknown; tags?: unknown; location?: unknown; startDate?: unknown; endDate?: unknown;
  category?: unknown; category2?: unknown; capacity?: unknown; visibility?: unknown; allDay?: unknown;
};

/** Events: title, body, tags, location, dates, category (both), capacity, visibility, all-day. */
export function eventChanged(prev: EventFields, next: EventFields): boolean {
  const num = (v: unknown) => (v == null || v === '' ? null : Number(v));
  return !(
    sameText(prev.title, next.title) &&
    sameText(prev.body, next.body) &&
    sameTags(prev.tags, next.tags) &&
    sameText(prev.location, next.location) &&
    sameDate(prev.startDate, next.startDate) &&
    sameDate(prev.endDate, next.endDate) &&
    sameText(prev.category, next.category) &&
    sameText(prev.category2, next.category2) &&
    num(prev.capacity) === num(next.capacity) &&
    sameText(prev.visibility, next.visibility) &&
    (prev.allDay === true) === (next.allDay === true)
  );
}

/** Listings: title, rendered + plain description, images, and the fields a buyer reads. */
export function listingChanged(
  prev: Record<string, unknown>,
  next: Record<string, unknown>
): boolean {
  const textKeys = ['title', 'description', 'descriptionPlainText', 'listingType', 'exchangeFor', 'category', 'condition', 'priceUnit'];
  if (textKeys.some((k) => !sameText(prev[k], next[k]))) return true;
  if (Number(prev.price ?? 0) !== Number(next.price ?? 0)) return true;
  return !sameImages(prev.images, next.images);
}
