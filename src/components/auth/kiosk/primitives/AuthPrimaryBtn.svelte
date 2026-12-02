<script lang="ts">
  import { onMount, type Snippet } from 'svelte';
  import { buttonWalk, twitchAntennae } from '../../../../lib/ladybird/motion';
  let {
    loading = false,
    disabled = false,
    type = 'submit',
    onclick = () => {},
    ladybird = false,
    children,
  }: {
    loading?: boolean; disabled?: boolean; type?: 'submit' | 'button';
    onclick?: () => void;
    /** The Mahalle ladybird stands on the button's top edge. ONLY for the doors into Mahalle:
     *  „Anmelden" and „Konto erstellen" (and the landing page's „Mitmachen"); never on other
     *  buttons, or it stops meaning „this way in" (owner, 2026-11-25). */
    ladybird?: boolean;
    children?: Snippet;
  } = $props();

  // The beetle goes for a short walk along the top edge now and then, stops, feels around and
  // comes back (owner, 2026-12-02); rules in `buttonWalk()`. The mouse on the button makes it
  // feel around once.
  let btnEl = $state<HTMLButtonElement | null>(null);
  let bugEl = $state<SVGSVGElement | null>(null);
  onMount(() => (ladybird ? buttonWalk(bugEl, btnEl) : undefined));
</script>

<button
  bind:this={btnEl}
  onpointerenter={(e) => { if (ladybird && e.pointerType === 'mouse') twitchAntennae(bugEl); }}
  {type}
  disabled={disabled || loading}
  {onclick}
  class="auth-primary-btn font-bricolage"
  style="position:relative; width:100%; {ladybird ? 'margin-top:14px;' : ''} display:flex; align-items:center; justify-content:center; gap:9px;
         background:{disabled ? 'var(--k-ink-mute)' : 'var(--k-ink)'}; color:var(--k-paper);
         font-size:15px; font-weight:700; padding:13px 18px; border-radius:999px;
         border:1.5px solid var(--k-ink);
         box-shadow:{disabled ? 'none' : '3px 3px 0 var(--k-accent)'};
         cursor:{disabled || loading ? 'not-allowed' : 'pointer'};"
>
  {#if loading}
    <span class="auth-spin" style="width:13px; height:13px; border-radius:50%; border:2px solid var(--k-paper); border-top-color:transparent; display:inline-block;"></span>
  {/if}
  {@render children?.()}
  {#if ladybird}
    <!-- inline styles only: this component is reached through other islands (orphaned-stylesheet trap) -->
    <svg bind:this={bugEl} data-btn-bug aria-hidden="true" viewBox="-7.5 -9.5 21 14" style="position:absolute; width:30px; height:auto; left:30px; top:0; overflow:visible; pointer-events:none; color:var(--k-ink); transform:translate(0, -89.3%);"><g data-side style="transform-origin: 3px 0px;"><g fill="none" stroke="currentColor" stroke-width="0.8" stroke-linecap="round" stroke-linejoin="round"><path data-leg d="M-3,0 L-5,2.5" style="transform-origin: -3px 0px;" /><path data-leg d="M0,0.5 L0,3" style="transform-origin: 0px 0.5px;" /><path data-leg d="M3,0 L5,2.5" style="transform-origin: 3px 0px;" /><path data-ant d="M6,-3.5 Q9,-8 10,-8" style="transform-origin: 6px -3.5px;" /><path data-ant d="M7,-2.5 Q11,-5 12,-4.5" style="transform-origin: 7px -2.5px;" /></g><circle cx="6.2" cy="-2" r="2.6" fill="currentColor" /><path d="M-6,0 A6,5 0 0 1 6,0 Z" fill="#DB472D" stroke="currentColor" stroke-width="0.75" stroke-linejoin="round" /><path d="M0,0 L0,-5" fill="none" stroke="currentColor" stroke-width="0.7" stroke-linecap="round" /><g fill="currentColor"><circle cx="-3" cy="-2" r="0.95" /><circle cx="2.6" cy="-2.8" r="0.95" /><circle cx="3.3" cy="-0.8" r="0.7" /></g></g><!-- seen from the front and from behind: shown for the middle of a turn, so the beetle never flips through an edge-on view (motion.ts) --><g data-pose="front" style="opacity:0; transform-origin: 3px 0px;"><path d="M-0.6,-0.6 L-2.8,2.5 M1.4,0 L0.6,2.6 M4.6,0 L5.4,2.6 M6.6,-0.6 L8.8,2.5" fill="none" stroke="currentColor" stroke-width="0.8" stroke-linecap="round" /><path d="M2,-4.6 Q0.6,-8 -0.8,-8.2 M4,-4.6 Q5.4,-8 6.8,-8.2" fill="none" stroke="currentColor" stroke-width="0.8" stroke-linecap="round" /><path d="M-1.9,0 A4.9,5.2 0 0 1 7.9,0 Z" fill="#DB472D" stroke="currentColor" stroke-width="0.75" stroke-linejoin="round" /><circle cx="3" cy="-2" r="2.5" fill="currentColor" /><circle cx="2.15" cy="-2.75" r="0.17" fill="var(--k-paper)" /><circle cx="4.15" cy="-2.75" r="0.17" fill="var(--k-paper)" /></g><g data-pose="back" style="opacity:0; transform-origin: 3px 0px;"><path d="M-0.6,-0.6 L-2.8,2.5 M1.4,0 L0.6,2.6 M4.6,0 L5.4,2.6 M6.6,-0.6 L8.8,2.5" fill="none" stroke="currentColor" stroke-width="0.8" stroke-linecap="round" /><path d="M2,-4.6 Q0.6,-8 -0.8,-8.2 M4,-4.6 Q5.4,-8 6.8,-8.2" fill="none" stroke="currentColor" stroke-width="0.8" stroke-linecap="round" /><path d="M-1.9,0 A4.9,5.2 0 0 1 7.9,0 Z" fill="#DB472D" stroke="currentColor" stroke-width="0.75" stroke-linejoin="round" /><path d="M3,0 L3,-5.2" fill="none" stroke="currentColor" stroke-width="0.7" stroke-linecap="round" /><g fill="currentColor"><circle cx="0.9" cy="-2.2" r="0.95" /><circle cx="5.1" cy="-2.2" r="0.95" /></g></g></svg>
  {/if}
</button>

<style>
  @keyframes authSpin { to { transform: rotate(360deg); } }
  .auth-spin { animation: authSpin 0.7s linear infinite; }
  @media (prefers-reduced-motion: reduce) { .auth-spin { animation: none; } }
</style>
