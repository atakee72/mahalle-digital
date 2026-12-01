<script lang="ts">
  // The filled category label. One category: the plain chip (label only,
  // as it always was). Two: ONE chip of two halves joined by a diagonal
  // cut that leans like "/" (the right half is clipped to a slanted left
  // edge and overlaps the left half by CUT px). Each half carries its own
  // glyph + label in its own text colour — text never crosses the cut.
  // No <style> block on purpose (nested island, scoped CSS is orphaned in
  // the prod build): Tailwind classes + inline style only.

  import type { Snippet } from 'svelte';
  import { CATEGORIES } from '../../../lib/calendar/categories';
  import { t } from '../../../lib/kiosk-i18n';
  import type { EventCategory } from '../../../types';

  let {
    cats,
    variant = 'tag',
    class: extra = '',
    children
  } = $props<{
    cats: EventCategory[];
    /** 'tag' = small mono label (agenda, previews); 'pill' = the detail-modal chip. */
    variant?: 'tag' | 'pill';
    class?: string;
    /** Extra content appended inside the LAST half (e.g. the team label). */
    children?: Snippet;
  }>();

  const CUT = 7; // px the slanted edge leans over

  const label = (c: EventCategory): string => {
    const s = $t[`cal.cat.${c}.label` as const] as string;
    return variant === 'pill' ? (s ?? '').toUpperCase() : s;
  };

  const frame = $derived(
    variant === 'pill'
      ? 'inline-flex items-stretch rounded-full border-2 border-ink overflow-hidden font-bricolage font-bold text-[12px] tracking-[0.04em]'
      : 'inline-flex items-stretch rounded overflow-hidden font-dmmono font-semibold uppercase tracking-[0.1em] text-[10px]'
  );
  const pad = $derived(variant === 'pill' ? 'px-3 py-1 gap-2' : 'px-2 py-0.5 gap-1');
  const two = $derived(cats.length > 1);
  const main = $derived(CATEGORIES[cats[0]]);
  const second = $derived(two ? CATEGORIES[cats[1]] : null);
</script>

{#if !second}
  <span
    data-cat-chip
    data-cats={cats.join(',')}
    class={`${frame} ${extra}`}
  >
    <span class={`inline-flex items-center whitespace-nowrap ${pad} ${main.bgClass} ${main.textOnFill}`}>
      {#if variant === 'pill'}<span aria-hidden="true">{main.glyph}</span>{/if}
      <span>{label(cats[0])}</span>
      {#if children}{@render children()}{/if}
    </span>
  </span>
{:else}
  <span
    data-cat-chip
    data-cats={cats.join(',')}
    class={`${frame} ${extra}`}
  >
    <span
      class={`inline-flex items-center whitespace-nowrap ${pad} ${main.bgClass} ${main.textOnFill}`}
      style={`padding-right: ${CUT + 6}px`}
    >
      <span aria-hidden="true">{main.glyph}</span>
      <span>{label(cats[0])}</span>
    </span>
    <span
      class={`inline-flex items-center whitespace-nowrap ${pad} ${second.bgClass} ${second.textOnFill}`}
      style={`margin-left: -${CUT}px; padding-left: ${CUT + 6}px; clip-path: polygon(${CUT}px 0, 100% 0, 100% 100%, 0 100%)`}
    >
      <span aria-hidden="true">{second.glyph}</span>
      <span>{label(cats[1])}</span>
      {#if children}{@render children()}{/if}
    </span>
  </span>
{/if}
