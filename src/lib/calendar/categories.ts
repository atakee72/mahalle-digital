// Calendar category catalogue — single source of truth used by every
// kiosk-calendar component. Tailwind needs FULL class names at parse time,
// so we expose pre-baked class strings here rather than templating
// `bg-${color}` at the call site (which would tree-shake the colors away).
//
// CD's spec:
//   kiez        wine   ◆   text-paper on fill
//   oeffentlich teal   ▲   text-paper on fill
//   markt       ochre  ●   text-ink   on fill (ochre is bright)
//   kultur      plum   ✦   text-paper on fill
//   sport       moss   ▶   text-paper on fill
//   sonstiges   ink-soft ◇ text-paper on fill
// Added 2026-12-01 (owner): three more, each with a tone of its own —
//   kinder      tomato  ★   Kinder & Familie
//   natur       forest  ✿   Natur & Umwelt
//   lernen      blue    ■   Lernen & Beratung
// and an event may carry a SECOND category (`category2`): the main one
// keeps the colour and the sign wherever there is room for one, both
// show as a diagonal cut elsewhere. Rules at the bottom of this file.

import type { EventCategory } from '../../types';

export const CATEGORY_ORDER: EventCategory[] = [
  'kiez',
  'oeffentlich',
  'markt',
  'kultur',
  'sport',
  'sonstiges',
  'kinder',
  'natur',
  'lernen'
];

export const MAX_EVENT_CATEGORIES = 2;

export interface CategoryStyle {
  glyph: string;
  color: string;            // the fill as a hex value (gradients need the value, not a class)
  bgClass: string;          // background fill (active filter pill, event pill)
  textClass: string;        // text in this color (outline state)
  borderClass: string;      // border in this color
  textOnFill: 'text-paper' | 'text-ink';
}

export const CATEGORIES: Record<EventCategory, CategoryStyle> = {
  kiez: {
    glyph: '◆',
    color: '#b23a5b',
    bgClass: 'bg-wine',
    textClass: 'text-wine',
    borderClass: 'border-wine',
    textOnFill: 'text-paper'
  },
  oeffentlich: {
    glyph: '▲',
    color: '#3f8f9f',
    bgClass: 'bg-teal',
    textClass: 'text-teal',
    borderClass: 'border-teal',
    textOnFill: 'text-paper'
  },
  markt: {
    glyph: '●',
    color: '#e8a53a',
    bgClass: 'bg-ochre',
    textClass: 'text-ochre',
    borderClass: 'border-ochre',
    textOnFill: 'text-ink'
  },
  kultur: {
    glyph: '✦',
    color: '#6f2f59',
    bgClass: 'bg-plum',
    textClass: 'text-plum',
    borderClass: 'border-plum',
    textOnFill: 'text-paper'
  },
  sport: {
    glyph: '▶',
    color: '#6b8a4a',
    bgClass: 'bg-moss',
    textClass: 'text-moss',
    borderClass: 'border-moss',
    textOnFill: 'text-paper'
  },
  sonstiges: {
    glyph: '◇',
    color: '#3a362e',
    bgClass: 'bg-ink-soft',
    textClass: 'text-ink-soft',
    borderClass: 'border-ink-soft',
    textOnFill: 'text-paper'
  },
  kinder: {
    glyph: '★',
    color: '#d4552f',
    bgClass: 'bg-[#d4552f]',
    textClass: 'text-[#d4552f]',
    borderClass: 'border-[#d4552f]',
    textOnFill: 'text-paper'
  },
  natur: {
    glyph: '✿',
    color: '#2f6b4f',
    bgClass: 'bg-[#2f6b4f]',
    textClass: 'text-[#2f6b4f]',
    borderClass: 'border-[#2f6b4f]',
    textOnFill: 'text-paper'
  },
  lernen: {
    glyph: '■',
    color: '#3d6fb0',
    bgClass: 'bg-[#3d6fb0]',
    textClass: 'text-[#3d6fb0]',
    borderClass: 'border-[#3d6fb0]',
    textOnFill: 'text-paper'
  }
};

// ─── Two categories per event (2026-12-01) ─────────────────────────────

export function isEventCategory(v: unknown): v is EventCategory {
  return typeof v === 'string' && Object.prototype.hasOwnProperty.call(CATEGORIES, v);
}

type CategoryCarrier = { category?: unknown; category2?: unknown };

/** One or two categories, the main one first. No category = Kiez (as ever). */
export function eventCategories(ev: CategoryCarrier): EventCategory[] {
  const main: EventCategory = isEventCategory(ev.category) ? ev.category : 'kiez';
  const second = isEventCategory(ev.category2) && ev.category2 !== main ? ev.category2 : null;
  return second ? [main, second] : [main];
}

/** The filter rail: an event shows under either of its categories. */
export function eventMatchesCategories(ev: CategoryCarrier, active: ReadonlySet<string>): boolean {
  return eventCategories(ev).some((c) => active.has(c));
}

/** A tap in the event form. First chosen = main; at most two; never none. */
export function toggleCategory(selected: readonly EventCategory[], cat: EventCategory): EventCategory[] {
  if (selected.includes(cat)) {
    const rest = selected.filter((c) => c !== cat);
    return rest.length ? rest : [...selected];
  }
  if (selected.length < MAX_EVENT_CATEGORIES) return [...selected, cat];
  return [selected[0], cat];
}

/** What the server stores as `category2`: a real category that differs from the main one, else null. */
export function normalizeSecondCategory(main: unknown, second: unknown): EventCategory | null {
  return isEventCategory(second) && second !== main ? second : null;
}

/**
 * CSS `background` for a filled surface. One category: its colour. Two: a
 * diagonal cut (115deg) — half and half, or with `wedgePx` the second colour
 * only as a wedge at the right end, so text keeps the main colour under it;
 * with `leadPx` the reverse (second colour, main cut in at the left).
 */
export function splitFill(
  cats: readonly EventCategory[],
  opts: { wedgePx?: number; leadPx?: number } = {}
): string {
  const a = CATEGORIES[cats[0]].color;
  if (cats.length < 2) return a;
  const b = CATEGORIES[cats[1]].color;
  // `leadPx`: the surface is the SECOND colour, the main one only cuts in at
  // the left — the last day of a multi-day pill, which follows main-coloured days.
  if (opts.leadPx) {
    return `linear-gradient(115deg, ${a} 0 ${opts.leadPx}px, ${b} ${opts.leadPx}px 100%)`;
  }
  if (opts.wedgePx) {
    const at = `calc(100% - ${opts.wedgePx}px)`;
    return `linear-gradient(115deg, ${a} 0 ${at}, ${b} ${at} 100%)`;
  }
  return `linear-gradient(115deg, ${a} 0 50%, ${b} 50% 100%)`;
}
