<script lang="ts">
  import { resolveCategory } from '../../../../lib/marketplaceResolvers';
  import { optimizeCloudinary } from '../../../../utils/cloudinary';
  import { SERVICE_CATEGORY_KEYS } from '../../../../lib/marketplace/kinds';

  let {
    category,
    ratio = '4/3',
    label = '',
    lead = false,
    src = null,
    alt = '',
  }: {
    category?: string | null;
    ratio?: string;
    label?: string;
    lead?: boolean;
    /** When provided, renders the image on top of the riso-stripe placeholder.
        The stripes show through during load + on transparent edges of the image. */
    src?: string | null;
    alt?: string;
  } = $props();

  const resolved = $derived(resolveCategory(category));
  // Use the resolved CSS variable (or inkMute fallback for legacy).
  const colorVar = $derived(resolved.token ?? '--k-ink-mute');

  const stripeAngle = $derived(lead ? 30 : 45);
  const stripeWidth = $derived(lead ? 14 : 10);
  const stripeGap = $derived(lead ? 28 : 20);
  const padding = $derived(lead ? '18px' : '10px');
  const fontSize = $derived(lead ? '11px' : '9.5px');

  const imgUrl = $derived(src ? optimizeCloudinary(src) : null);

  // A service may have no photo: one large line glyph on the stripes instead.
  const glyphKey = $derived(
    !imgUrl && resolved.key && (SERVICE_CATEGORY_KEYS as readonly string[]).includes(resolved.key)
      ? resolved.key
      : null,
  );
</script>

<div
  style="
    width: 100%;
    aspect-ratio: {ratio};
    border-radius: var(--k-radius-md);
    border: var(--k-border-ink);
    background: repeating-linear-gradient({stripeAngle}deg, color-mix(in srgb, var({colorVar}) 20%, transparent) 0 {stripeWidth}px, var(--k-paper-warm) {stripeWidth}px {stripeGap}px);
    display: flex;
    align-items: flex-end;
    justify-content: flex-start;
    padding: {padding};
    font-family: var(--k-font-mono);
    font-size: {fontSize};
    color: var(--k-ink-mute);
    letter-spacing: 0.12em;
    text-transform: uppercase;
    position: relative;
    overflow: hidden;
  "
>
  {#if imgUrl}
    <img
      src={imgUrl}
      alt={alt}
      loading="lazy"
      style="
        position: absolute; inset: 0;
        width: 100%; height: 100%;
        object-fit: cover;
        border-radius: calc(var(--k-radius-md) - 1px);
      "
    />
  {/if}
  {#if glyphKey}
    <svg
      aria-hidden="true"
      viewBox="0 0 48 48"
      fill="none"
      stroke="currentColor"
      stroke-width="2.2"
      stroke-linecap="round"
      stroke-linejoin="round"
      style="position: absolute; top: 50%; left: 50%; height: 40%; width: auto; max-width: 60%; transform: translate(-50%, -50%); color: var({colorVar});"
    >
      {#if glyphKey === 'nachhilfe'}
        <path d="M24 12v26" />
        <path d="M24 12c-4-3-10-3-16-2v26c6-1 12-1 16 2" />
        <path d="M24 12c4-3 10-3 16-2v26c-6-1-12-1-16 2" />
      {:else if glyphKey === 'reparatur'}
        <path d="M30 8a9 9 0 0 0-8 12L8 34a3.5 3.5 0 0 0 6 6l14-14a9 9 0 0 0 12-8l-6 5-5-1-1-5 5-6z" />
      {:else if glyphKey === 'haushalt'}
        <path d="M6 24 24 8l18 16" />
        <path d="M11 20v20h26V20" />
        <path d="M20 40V28h8v12" />
      {:else if glyphKey === 'betreuung'}
        <path d="M24 40C10 30 6 22 6 16a9 9 0 0 1 18-3 9 9 0 0 1 18 3c0 6-4 14-18 24z" />
      {:else}
        <path d="m24 6 5.2 11.2 12.2 1.4-9 8.4 2.4 12L24 33l-10.8 6 2.4-12-9-8.4 12.2-1.4z" />
      {/if}
    </svg>
  {/if}
  {#if label && !imgUrl}
    <span style="background: var(--k-paper); padding: 2px 6px; border: 1px solid var(--k-rule); border-radius: 4px;">{label}</span>
  {/if}
</div>
