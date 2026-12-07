// Dependency-pure pin rules shared by the admin island (optimistic UI)
// and the server helper. No mongodb/connectDB imports here — this file
// is bundled into a client:only="svelte" island.

export const MAX_PINS = 3;

interface Pinnable {
  _id?: unknown;
  pinnedUntil?: string | Date | null;
}

/** True when the item currently holds a pin. */
function isCurrentlyPinned(item: Pinnable, now = Date.now()): boolean {
  return !!item.pinnedUntil && new Date(item.pinnedUntil).getTime() > now;
}

/**
 * Given the items that are currently pinned, return the ONE item that must
 * lose its pin so a new pin fits under MAX_PINS — or null if there's room.
 * The oldest pin (earliest pinnedUntil) goes. `excludeId` is the item being
 * (re-)pinned; it never displaces itself.
 */
export function pickDisplaced<T extends Pinnable>(pinned: T[], excludeId?: string): T | null {
  const candidates = pinned
    .filter((it) => isCurrentlyPinned(it))
    .filter((it) => String(it._id) !== excludeId);
  if (candidates.length < MAX_PINS) return null;
  return candidates
    .slice()
    .sort((a, b) => new Date(a.pinnedUntil!).getTime() - new Date(b.pinnedUntil!).getTime())[0];
}

// ── Order of the pinned ones (2026-12-07) ───────────────────────────────
// The admin can arrange the pins by hand; the place is stored as `pinOrder`
// (0 = top). A pin WITHOUT an order (freshly posted or re-pinned) stands
// above the ordered ones, latest pin end first — the rule from before.

interface Orderable extends Pinnable {
  pinOrder?: number | null;
}

const hasOrder = (it: Orderable) => typeof it.pinOrder === 'number';
const until = (it: Orderable) => (it.pinnedUntil ? new Date(it.pinnedUntil).getTime() : 0);

/** The pinned items in display order. Returns a new array. */
export function sortPins<T extends Orderable>(pinned: T[]): T[] {
  return pinned.slice().sort((a, b) => {
    const ao = hasOrder(a);
    const bo = hasOrder(b);
    if (ao && bo) return (a.pinOrder as number) - (b.pinOrder as number) || until(b) - until(a);
    if (ao !== bo) return ao ? 1 : -1;
    return until(b) - until(a);
  });
}

/** `ids` with `id` moved to `toIndex` (clamped at the end; a negative index or an unknown id changes nothing). */
export function movePin(ids: string[], id: string, toIndex: number): string[] {
  const from = ids.indexOf(id);
  if (from === -1 || toIndex < 0) return ids.slice();
  const out = ids.slice();
  out.splice(from, 1);
  out.splice(Math.min(toIndex, out.length), 0, id);
  return out;
}

/** True when both lists hold exactly the same ids, each once. */
export function sameIdSet(a: string[], b: string[]): boolean {
  if (a.length !== b.length || new Set(a).size !== a.length) return false;
  const set = new Set(b);
  return set.size === b.length && a.every((x) => set.has(x));
}
