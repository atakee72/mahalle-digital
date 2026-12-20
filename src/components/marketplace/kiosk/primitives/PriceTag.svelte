<script lang="ts">
  import { t } from '../../../../lib/kiosk-i18n';
  import MarketStrap from './MarketStrap.svelte';
  import type { Listing } from '../../../../types/listing';
  import { isService, servicePriceLabel } from '../../../../lib/marketplace/kinds';

  type Size = 'sm' | 'md' | 'lg';

  let { listing, size = 'md' }: {
    listing: Pick<Listing, 'listingType' | 'price' | 'originalPrice' | 'priceUnit'>;
    size?: Size;
  } = $props();

  const sz = $derived(size === 'lg'
    ? { num: 44, suffix: 14, glyph: 38 }
    : size === 'sm'
    ? { num: 22, suffix: 9, glyph: 18 }
    : { num: 30, suffix: 11, glyph: 26 });

  const vb = $derived(listing.originalPrice != null && listing.originalPrice > listing.price);
  const svc = $derived(isService(listing.listingType) ? servicePriceLabel(listing) : null);
</script>

{#if svc && !listing.priceUnit}
  <!-- a service whose pricing is not chosen yet (compose preview): no price line -->
{:else if svc}
  {#if svc.kind === 'absprache' || svc.kind === 'kostenlos'}
    <div style="display:flex; align-items:baseline; gap:6px;">
      <span style="font-family: var(--k-font-serif); font-style: italic; font-size: {sz.num * 0.72}px; font-weight: 400; color: var(--k-ink); letter-spacing: -0.01em; line-height: 1.1;">
        {svc.kind === 'absprache' ? $t['market.price.absprache'] : $t['market.price.kostenlos']}
      </span>
    </div>
  {:else}
    <div style="display:flex; align-items:baseline; gap:4px;">
      <span style="font-family: var(--k-font-serif); font-style: italic; font-size: {sz.num}px; font-weight: 400; color: var(--k-ink); letter-spacing: -0.02em; line-height: 1;">
        {svc.amount}
      </span>
      <span style="font-family: var(--k-font-serif); font-style: italic; font-size: {sz.num * 0.7}px; color: var(--k-ink); line-height: 1;">€</span>
      <span style="font-family: var(--k-font-mono); font-size: {sz.suffix}px; color: var(--k-ink-mute); margin-left: 4px; font-weight: 600; letter-spacing: 0.05em;">
        {svc.kind === 'stunde' ? $t['market.price.unit.stunde'] : $t['market.price.unit.pauschal']}
      </span>
    </div>
  {/if}
{:else if listing.listingType === 'gift'}
  <MarketStrap kind="gratis" />
{:else if listing.listingType === 'exchange'}
  <div style="display:flex; align-items:baseline; gap:6px;">
    <span style="font-family: var(--k-font-serif); font-style: italic; font-size: {sz.glyph}px; color: var(--k-teal); line-height: 1;">↔</span>
    <span style="font-family: var(--k-font-display); font-size: {sz.suffix}px; font-weight: 600; color: var(--k-ink-soft); letter-spacing: 0.02em;">
      {$t['market.price.tausch.label']}
    </span>
  </div>
{:else}
  <div style="display:flex; align-items:baseline; gap:4px;">
    <span style="font-family: var(--k-font-serif); font-style: italic; font-size: {sz.num}px; font-weight: 400; color: var(--k-ink); letter-spacing: -0.02em; line-height: 1;">
      {listing.price}
    </span>
    <span style="font-family: var(--k-font-serif); font-style: italic; font-size: {sz.num * 0.7}px; color: var(--k-ink); line-height: 1;">€</span>
    {#if vb}
      <span style="font-family: var(--k-font-mono); font-size: {sz.suffix}px; color: var(--k-ink-mute); margin-left: 4px; font-weight: 600; letter-spacing: 0.05em;">
        {$t['market.price.vb.suffix']}
      </span>
    {/if}
  </div>
{/if}
