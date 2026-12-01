<script lang="ts">
  // Single in-grid event pill rendered inside one calendar cell. Per
  // `kiosk-calendar.jsx:215–255`, the same pill component is rendered
  // in every cell the event spans, with `spanStart` / `spanMid` /
  // `spanEnd` flags driving border-radius, side borders, and which
  // piece carries the title text.

  import { format } from 'date-fns';
  import { de as deLocale, enUS } from 'date-fns/locale';
  import { CATEGORIES, eventCategories, splitFill } from '../../../lib/calendar/categories';
  import { eventSpanDays } from '../../../lib/calendar/eventTime';
  import { locale, t } from '../../../lib/kiosk-i18n';
  import type { Event as EventDoc, EventCategory } from '../../../types';

  let {
    ev,
    spanStart = true,
    spanMid = false,
    spanEnd = true,
    isLive = false,
    currentUserId = null,
    onclick
  } = $props<{
    ev: EventDoc;
    spanStart?: boolean;
    spanMid?: boolean;
    spanEnd?: boolean;
    isLive?: boolean;
    currentUserId?: string | null;
    onclick?: () => void;
  }>();

  // Ghosting for the author's own pending/reported/rejected pill —
  // dashed-color border replaces the solid ink top/bottom, reduced
  // opacity on the whole pill (title is short, badge can't fit, so
  // tinting the whole pill is the only readable signal at this size).
  const authorId = $derived.by(() => {
    const a = ev.author as any;
    if (!a) return null;
    if (typeof a === 'string') return a;
    if (a._id) return typeof a._id === 'string' ? a._id : a._id.toString?.() ?? null;
    return null;
  });
  const isAuthor = $derived(!!currentUserId && currentUserId === authorId);
  const ghostBorder = $derived.by(() => {
    if (!isAuthor) return '';
    if (ev.moderationStatus === 'rejected')
      return 'border-dashed !border-danger !border-y-2';
    if (ev.isUserReported && ev.moderationStatus === 'pending')
      return 'border-dashed !border-plum !border-y-2';
    if (ev.moderationStatus === 'pending')
      return 'border-dashed !border-warn !border-y-2';
    return '';
  });
  const ghostOpacity = $derived(ghostBorder ? 'opacity-60' : '');

  // Normalise — single-day events arrive with all three flags = true.
  const isLeading = $derived(spanStart || (!spanMid && !spanEnd));
  const isTrailing = $derived(spanEnd || (!spanMid && !spanStart));

  const cats = $derived(eventCategories(ev));
  // eventCategories() falls back to Kiez for a missing or unknown value
  const cat = $derived(cats[0] as EventCategory);
  const style = $derived(CATEGORIES[cat]);
  // Two categories: the trailing piece ends in a wedge of the second colour;
  // text keeps the MAIN colour's text rule and stops before the wedge.
  const WEDGE_PX = 18;
  // A multi-day event (owner, 2026-12-01): the main colour runs from the first
  // day, the whole LAST day is the second colour, cut in diagonally. That end
  // piece carries no text, so no text colour is at stake.
  const LEAD_PX = 10;
  const lastDay = $derived(cats.length > 1 && isTrailing && !isLeading);
  const wedge = $derived(cats.length > 1 && isTrailing && isLeading);
  const pillStyle = $derived(
    lastDay
      ? `background: ${splitFill(cats, { leadPx: LEAD_PX })}`
      : wedge
      ? `background: ${splitFill(cats, { wedgePx: WEDGE_PX })}; padding-right: ${WEDGE_PX + 6}px`
      : undefined
  );
  const dateLocale = $derived($locale === 'de' ? deLocale : enUS);

  // Multi-day events render with a `· N Tage` suffix on the title
  // (per CD's spec: "Tag der offenen Höfe · 4 Tage"). Single-day
  // events keep the bare title.
  const span = $derived(eventSpanDays(ev));
  const title = $derived(
    span > 1 ? `${ev.title} · ${span} ${$t['cal.span.days']}` : ev.title
  );
  const startDate = $derived(ev.startDate instanceof Date ? ev.startDate : new Date(ev.startDate));
  const timeLabel = $derived(
    ev.allDay ? $t['cal.allDay'] ?? '' : format(startDate, 'HH:mm', { locale: dateLocale })
  );
</script>

<button
  type="button"
  {onclick}
  onpointerdown={(e) => e.stopPropagation()}
  aria-label={title}
  data-cats={cats.join(',')}
  style={pillStyle}
  class={`block w-full text-left ${wedge || lastDay ? '' : style.bgClass} ${style.textOnFill} font-bricolage font-semibold text-[10.5px] leading-[1.3] px-1.5 py-px relative overflow-hidden whitespace-nowrap text-ellipsis border-y border-ink ${
    isLeading ? 'border-l rounded-l-[4px]' : ''
  } ${isTrailing ? 'border-r rounded-r-[4px]' : ''} ${
    spanMid || spanStart ? '-mr-px' : ''
  } ${ghostBorder} ${ghostOpacity} hover:brightness-95 transition-[filter] duration-150`}
>
  {#if isLeading}
    <!-- a block-level flex row: it ends at the pill's padding, so the title
         is cut (with an ellipsis) BEFORE a two-category wedge, never over it -->
    <span class="flex items-center gap-1 min-w-0 overflow-hidden">
      {#if isLive}
        <span
          class="inline-block w-[5px] h-[5px] rounded-full bg-ochre border border-ink shrink-0 k-cal-live-dot"
          aria-hidden="true"
        ></span>
      {/if}
      {#if !ev.allDay}
        <span class="font-dmmono text-[9px] opacity-90 font-medium">{timeLabel}</span>
      {/if}
      <span class="min-w-0 overflow-hidden text-ellipsis whitespace-nowrap">{title}</span>
    </span>
  {:else}
    <!-- mid / end pieces stay blank so the colored bar runs unbroken -->
    <span class="opacity-0 select-none" aria-hidden="true">·</span>
  {/if}
</button>
