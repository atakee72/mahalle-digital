<script module lang="ts">
  // The logo beetle lifts its wing cases once per real page load. This module lives as long as the
  // document, so an in-app navigation (the island mounts again) does not replay it.
  let wingsShownOnLoad = false;
</script>

<script lang="ts">
  // Top navigation chrome — Editorial Kiosk canvas:
  //   left   — wine "m" disc + "mahalle" wordmark + "SCHILLERKIEZ · NEUKÖLLN"
  //   center — outlined pill nav (Forum/Kalender/News/Markt/Kiez/Blog), desktop only
  //   right  — segmented DE/EN pill toggle + ochre user disc (initials)
  //
  // Mobile shows the top bar (brand + locale toggle) plus a fixed bottom nav
  // bar (5 short labels). The avatar opens the account menu on all viewports
  // (bottom sheet on mobile); Profil is the menu's first row.

  import { locale, t, toggleLocale } from '../../../lib/kiosk-i18n';
  import { initialsOf } from '../../../lib/initials';
  import AvatarMenu from './AvatarMenu.svelte';
  import NotificationBell from './NotificationBell.svelte';
  import MastSearch from './MastSearch.svelte';
  import SearchModal from '../../search/SearchModal.svelte';
  import { navigate } from 'astro:transitions/client';
  import { untrack, onMount } from 'svelte';
  import { NO_NEWS, type SectionNews, type VisitSection } from '../../../lib/visits/visitRules';
  import { syncLocale } from '../../../lib/localeSync';
  import { initialMastState, nextMastState, MAST_HIDE_QUERY } from '../../../lib/nav/hideOnScroll';

  let { currentPath = '/', user = null } = $props<{
    currentPath?: string;
    user?: { id?: string; name?: string; image?: string | null; role?: string } | null;
  }>();

  // „New since your last visit" dots (one read per page load, members only). The
  // tab of the section that is open never shows one — opening it is the visit.
  let news = $state<SectionNews>(NO_NEWS);
  onMount(() => {
    if (!user || window.top !== window.self) return;
    fetch('/api/profile/section-news')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (d) news = { ...NO_NEWS, ...d }; })
      .catch(() => {});
  });

  // The server's copy of the DE/EN choice (mail without a browser speaks it): on load and on every toggle.
  $effect(() => { syncLocale($locale, user?.id); });

  let menuOpen = $state(false);
  let bellOpen = $state(false);

  // ─── Site search modal (2026-09-25) ──────────────────────────────────
  // The magnifier disc opens SearchModal (centred box over a blurred scrim,
  // mounted as the last child of <header> so it shares the header's z-50
  // stacking context and covers the bottom nav). Escape / scrim / Esc button
  // close it inside the modal; the modal reports whether focus should return
  // to the disc. `searchOpen` also keeps the hide-on-scroll bar in place and
  // bumps the header's z-index (below), like the menus.
  //
  // Phone „back" closes it (same afternoon): opening pushes ONE `#suche`
  // history entry via Astro's own `navigate()` — never a hand-rolled
  // pushState, see root CLAUDE.md „Astro Script + ViewTransitions": a
  // same-URL entry without a hash makes the ClientRouter refetch and swap
  // the whole page on popstate, only a hash move short-circuits to
  // `moveToLocation`. Closing via ×/Escape/scrim consumes that entry with
  // `history.back()` so a later „back" still leaves the page; closing via
  // popstate (the phone gesture) just follows it, no further history call.
  let searchOpen = $state(false);
  let searchEntryPushed = false; // plain let, not state — bookkeeping only
  let searchBackPending = false; // plain let, not state — bookkeeping only
  const SEARCH_HASH = '#suche';

  function openSearch() {
    if (searchOpen) return;
    searchOpen = true;
    // Push ONE hash entry so the phone's „back" closes the modal. Only when
    // the hash is not already there (a reload on #suche): navigate() to the
    // current href pushes nothing, and history.back() would then leave the
    // page.
    if (location.hash !== SEARCH_HASH) {
      searchEntryPushed = true;
      navigate(SEARCH_HASH); // Astro: samePage + hash → moveToLocation (pushState with the router's index), no fetch
    }
  }
  function toggleSearch() { if (searchOpen) closeSearch(true); else openSearch(); }

  function closeSearch(restoreFocus: boolean, opts: { navigating?: boolean } = {}) {
    if (!searchOpen) return;
    searchOpen = false;
    if (restoreFocus) (headerEl?.querySelector('[data-mast-search-btn]') as HTMLElement | null)?.focus({ preventScroll: true });
    // Consume our entry so a later „back" still leaves the page. Not when a
    // hit click is navigating away (the click's own navigation must win),
    // and not when the close came from popstate (the entry is already gone).
    if (searchEntryPushed && !opts.navigating && location.hash === SEARCH_HASH) {
      searchEntryPushed = false;
      searchBackPending = true;
      history.back(); // → Astro onPopState: direction back, from.hash → moveToLocation, no fetch; restores the saved scroll
    } else {
      searchEntryPushed = false;
    }
  }
  function onSearchPopState() {
    // history.back() above is async — if the disc is clicked again before its
    // popstate lands, this flag says "that traversal is our own consumption,
    // not a phone back", so a modal reopened in that window survives it.
    // Accepted degradation: that one reopen has no entry of its own — the
    // phone's next back leaves the page instead of closing it, and Escape
    // pushes nothing back.
    if (searchBackPending) { searchBackPending = false; return; }
    // Astro's moveToLocation() ends a same-page hash move with `location.href = to.href`, a
    // fragment navigation that fires a NATIVE popstate while we are still on #suche — ignore
    // it. A real „back" (or our own history.back()) lands hash-less.
    if (!searchOpen || location.hash === SEARCH_HASH) return;
    searchEntryPushed = false;
    closeSearch(true);
  }
  $effect(() => {
    window.addEventListener('popstate', onSearchPopState);
    return () => window.removeEventListener('popstate', onSearchPopState);
  });
  let avatarEl = $state<HTMLElement | null>(null);

  // ─── Hide-on-scroll (phones/tablets, 2026-09-19) ─────────────────────
  // The bar slides away on a deliberate scroll down and returns on the first
  // scroll up (rules + thresholds: lib/nav/hideOnScroll.ts). It moves by
  // animating the sticky header's `top` — NEVER transform: AvatarMenu's
  // bottom sheet and the notification panel are position:fixed CHILDREN of
  // this header, and a transformed ancestor becomes their containing block
  // (root CLAUDE.md, „backdrop-filter creates a containing block").
  let headerEl = $state<HTMLElement | null>(null);

  // ─── Logo beetle: wing flex (2026-12-02) ─────────────────────────────
  // Both wing cases swing up, hold with a slight sway and close again (2.4 s). Plays once after a
  // real load and again when the pointer enters the logo; never under reduced motion. Web
  // Animations API, so no CSS has to reach this island's markup. The two parts each exist twice
  // (paper halo + drawing), hence querySelectorAll.
  let logoBugEl = $state<SVGSVGElement | null>(null);
  let wingsBusy = false;
  const WING_MS = 2400;
  const WING_FRAMES: Record<string, Array<[number, number]>> = {
    near: [[0, 0], [0.13, 50], [0.19, 42], [0.45, 46], [0.7, 42], [0.88, -3], [1, 0]],
    far: [[0, 0], [0.14, 76], [0.2, 66], [0.45, 71], [0.7, 66], [0.86, 0], [1, 0]],
  };
  function flexWings(delay = 0) {
    const svg = logoBugEl;
    if (!svg || wingsBusy || typeof svg.animate !== 'function') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    wingsBusy = true;
    for (const [part, frames] of Object.entries(WING_FRAMES)) {
      svg.querySelectorAll<SVGGElement>(`[data-wing="${part}"]`).forEach((g) => {
        g.animate(
          frames.map(([offset, deg]) => ({ offset, transform: `rotate(${deg}deg)` })),
          { duration: WING_MS, delay, easing: 'ease-in-out', fill: 'backwards' },
        );
      });
    }
    setTimeout(() => (wingsBusy = false), delay + WING_MS);
  }
  onMount(() => {
    if (wingsShownOnLoad) return;
    wingsShownOnLoad = true;
    flexWings(600);
  });
  let mastHidden = $state(false);
  let mastH = $state(0);

  $effect(() => {
    const el = headerEl;
    if (!el) return;
    const root = document.documentElement;
    const mq = window.matchMedia(MAST_HIDE_QUERY);
    let st = initialMastState(window.scrollY);
    let raf = 0;

    // Write-only on purpose: reading `mastH` back here would make this effect
    // depend on its own write — it re-ran, and its cleanup deleted the
    // --k-mast-offset the effect below had just published (found 2026-09-19).
    const measure = () => {
      const h = el.offsetHeight;
      mastH = h;
      root.style.setProperty('--k-mast-h', `${h}px`);
    };
    const apply = () => {
      raf = 0;
      // untrack: these reads must not turn this effect into a dependent of the
      // menu flags (it would tear down and re-subscribe on every menu toggle).
      const locked = untrack(
        () =>
          !mq.matches ||
          menuOpen ||
          bellOpen ||
          searchOpen ||
          el.querySelector(':focus-visible') !== null ||
          document.querySelector('.tour-card') !== null
      );
      st = nextMastState(st, window.scrollY, root.scrollHeight - window.innerHeight, locked);
      mastHidden = st.hidden;
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(apply);
    };
    const onResize = () => {
      measure();
      onScroll();
    };

    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize);
    mq.addEventListener('change', onScroll);
    return () => {
      if (raf) cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);
      mq.removeEventListener('change', onScroll);
      root.style.removeProperty('--k-mast-h');
      root.style.removeProperty('--k-mast-offset');
    };
  });

  // Opening a menu, or keyboard focus entering the bar, brings it back at once
  // (the scroll handler only runs on scroll).
  $effect(() => {
    if (menuOpen || bellOpen || searchOpen) mastHidden = false;
  });

  // Published for whatever docks under the bar (BlogReadBar, calendar reveal).
  $effect(() => {
    if (!mastH) return; // not measured yet — consumers keep their own fallback instead of docking at 0 for a frame
    document.documentElement.style.setProperty('--k-mast-offset', mastHidden ? '0px' : `${mastH}px`);
  });

  // Avatar click toggles the account menu on ALL viewports (desktop:
  // anchored dropdown; mobile: bottom sheet — presentation switches in
  // CSS, .am-* block in global.css). /profile stays reachable as the
  // menu's first row; the href remains for no-JS/middle-click semantics.
  function handleAvatarClick(e: MouseEvent) {
    e.preventDefault();
    menuOpen = !menuOpen;
  }
  function closeMenu(restoreFocus: boolean) {
    menuOpen = false;
    // Focus returns to the avatar only when the close originated from Escape
    // or focus was still inside the menu (keyboard nav) — NOT on an
    // outside-click that landed on another interactive element (e.g. a text
    // field), which would otherwise yank focus back 140ms later.
    // preventScroll: the avatar sits in the sticky masthead, so it never needs
    // scrolling into view — and a plain focus() here yanked the page back to the
    // top right after the menu's „Führung" row had scrolled the tour's first
    // anchor into place (Kiez-Daten mobile audit, 2026-09-09).
    if (restoreFocus) avatarEl?.focus({ preventScroll: true });
  }

  // `/` is the public landing now — the Forum pill points at /forum and no
  // longer claims the root path. (Members hitting `/` get SSR-redirected.)
  const FORUM_MATCH = ['/forum', '/topics', '/announcements', '/recommendations'];

  // Calendar covers `/calendar` plus the per-event create/detail routes
  // (e.g. `/events/create`, eventually `/events/{id}`).
  const CALENDAR_MATCH = ['/calendar', '/events'];

  const topNav = $derived([
    { href: '/forum',        label: $t['nav.forum'],       match: FORUM_MATCH,       section: 'forum' },
    { href: '/calendar',     label: $t['nav.calendar'],    match: CALENDAR_MATCH,    section: 'kalender' },
    { href: '/newsboard',    label: $t['nav.news'],        match: ['/newsboard'],    section: null },
    { href: '/marketplace',  label: $t['nav.marketplace'], match: ['/marketplace'],  section: 'markt' },
    { href: '/schillerkiez', label: $t['nav.kiez'],        match: ['/schillerkiez'], section: null },
    { href: '/blog',         label: $t['nav.blog'],        match: ['/blog'],         section: 'blog' }
  ] as { href: string; label: string; match: string[]; section: VisitSection | null }[]);

  const bottomNav = $derived([
    { href: '/forum',        label: $t['nav.short.forum'],       match: FORUM_MATCH,       section: 'forum' },
    { href: '/calendar',     label: $t['nav.short.calendar'],    match: CALENDAR_MATCH,    section: 'kalender' },
    { href: '/newsboard',    label: $t['nav.short.news'],        match: ['/newsboard'],    section: null },
    { href: '/marketplace',  label: $t['nav.short.marketplace'], match: ['/marketplace'],  section: 'markt' },
    { href: '/schillerkiez', label: $t['nav.short.kiez'],        match: ['/schillerkiez'], section: null }
  ] as { href: string; label: string; match: string[]; section: VisitSection | null }[]);

  function hasDot(item: { match: string[]; section: VisitSection | null }): boolean {
    return item.section !== null && news[item.section] && !isActive(item.match);
  }

  function isActive(matches: string[]): boolean {
    return matches.some((m) => currentPath === m || (m !== '/' && currentPath.startsWith(m + '/')));
  }

  // Profile isn't a nav tab — while it's the active route only aria-current
  // marks the avatar. The extra ring it carried until 2026-09-28 (paper gap +
  // ink ring, later one ink ring) was dropped: with paper frames on every bar
  // it read as a stray black ring around the disc (user, 00:35).
  const profileActive = $derived(currentPath === '/profile' || currentPath.startsWith('/profile/'));

  // Live avatar update — the nav's `user` prop is a session snapshot (only
  // refreshed on next login/SSR). The profile page's avatar-upload flow
  // (PIdentityCard) dispatches this event on a successful save so the nav
  // reflects the new photo immediately, without a reload. Residual: other
  // tabs/windows stay stale until they revisit a page that re-derives
  // `user` — acceptable, documented in the Task 7 brief (Decision 7).
  let liveImage = $state<string | null>(null);
  $effect(() => {
    function handleAvatarUpdate(e: Event) {
      const url = (e as CustomEvent<{ url: string }>).detail?.url;
      if (url) liveImage = url;
    }
    window.addEventListener('profile:avatar-updated', handleAvatarUpdate);
    return () => window.removeEventListener('profile:avatar-updated', handleAvatarUpdate);
  });
</script>

<!-- ─── Top bar (sticky, all viewports) ───────────────────────────────── -->
<header
  bind:this={headerEl}
  data-mast-hidden={mastHidden ? 'true' : undefined}
  onfocusin={() => (mastHidden = false)}
  class="sticky {menuOpen || bellOpen || searchOpen ? 'z-50' : 'z-40'} border-b-2 border-ink transition-[top] duration-200 ease-out motion-reduce:transition-none"
  style="background: var(--k-bar); top: {mastHidden ? -(mastH + 2) : 0}px;"
>
  <!-- py-2 below lg: a lower bar on phones (user, 2026-09-10); the 44px tap
       boxes inside the 25px locale pill overflow it invisibly, so they don't
       push the row height. -->
  <div class="max-w-7xl mx-auto px-4 md:px-8 py-2 lg:py-3 flex items-center justify-between gap-4">
    <!-- Brand: wine disc + wordmark + place tagline below -->
    <a href="/" class="flex items-center gap-3 group shrink-0 kiosk-tap" onpointerenter={(e) => { if (e.pointerType === 'mouse') flexWings(); }}>
      <span
        class="relative w-9 h-9 lg:w-10 lg:h-10 rounded-full bg-wine text-paper flex items-center justify-center font-bricolage font-bold text-xl leading-none group-hover:scale-105 transition-transform duration-[180ms] ease-out"
        style="box-shadow: var(--k-bar-disc-ring), inset 0 -0.25px 0 1.75px var(--k-wine), inset 0 0 0 2px var(--k-ink);"
      >m<!-- The Mahalle ladybird hugs the disc at 2 o'clock, climbing towards 12 (2026-11-24, owner's
             idea; he chose 32 px and „it should hug the logo", no line between the two). Same
             drawing as the page-change loader (KioskLoader.astro). Everything is relative to the
             disc (D): width 80 % of D; the middle foot is pinned INSIDE the disc at 0.36 D from the
             centre (left 81.2 %, top 32 %), so the legs stand on the wine and the wing case covers
             the logo's paper ring. The paper halo keeps the beetle readable on the bar (red on the
             wine and rust bars, the ink head on the News bar) and is masked away over the logo: in
             the drawing's own units the disc centre lies straight under the foot at y = 12.45, and
             the logo incl. its ring has r ≈ 14.5 (both independent of the angle; the mask cuts at 13.8, see below). Below lg the
             bar is only 54 px high and the antennae were cut off at its top edge, so there the
             beetle sits lower on the rim (10° above 3 o'clock: left 85.5 %, top 43.7 %,
             rotate 80°); from lg it sits at 2 o'clock (30°: left 81.2 %, top 32 %, rotate 60°). -->
        <svg
          bind:this={logoBugEl}
          data-logo-bug
          aria-hidden="true"
          viewBox="-7.5 -9.5 21 14"
          class="absolute pointer-events-none overflow-visible w-[80%] h-auto left-[85.5%] top-[43.7%] [transform:translate(-35.7%,-89.3%)_rotate(80deg)_scaleX(-1)] lg:left-[81.2%] lg:top-[32%] lg:[transform:translate(-35.7%,-89.3%)_rotate(60deg)_scaleX(-1)]"
          style="transform-origin: 35.7% 89.3%; color: var(--k-ink);"
        >
          <!-- The halo is cut off INSIDE the logo's paper ring (r 13.8, the ring spans 13.2…14.5), so
               ring and halo are one white band; at 14.5 a hairline of bar colour showed between them. -->
          <mask id="logo-bug-halo" maskUnits="userSpaceOnUse" x="-40" y="-40" width="80" height="80">
            <rect x="-40" y="-40" width="80" height="80" fill="#fff" />
            <circle cx="0" cy="12.45" r="13.8" fill="#000" />
          </mask>
          <!-- Wing flex: the two [data-wing] cases turn around their front end (inline
               transform-origin, in the drawing's units). Each has a halo twin in the masked group so
               the paper edge travels with it. The low paper dome blends the body's halo into the ring. -->
          <g mask="url(#logo-bug-halo)" fill="var(--k-paper)" stroke="var(--k-paper)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M-3,0 L-5,2.5 M0,0.5 L0,3 M3,0 L5,2.5 M6,-3.5 Q9,-8 10,-8 M7,-2.5 Q11,-5 12,-4.5" fill="none" />
            <circle cx="6.2" cy="-2" r="2.6" />
            <path d="M-5.3,0 A5.3,3.1 0 0 1 5.3,0 Z" />
            <path d="M-7,-0.2 A7,3.9 0 0 1 7,-0.2 Z" stroke="none" />
            <g data-wing="near" style="transform-origin: 5.1px -0.1px;"><path d="M-6,0 A6,5 0 0 1 6,0 Z" /></g>
            <g data-wing="far" style="transform-origin: 5.9px -0.1px;"><path d="M-6,0 A6,5 0 0 1 6,0 Z" /></g>
          </g>
          <g fill="none" stroke="currentColor" stroke-width="0.8" stroke-linecap="round" stroke-linejoin="round">
            <path d="M-3,0 L-5,2.5 M0,0.5 L0,3 M3,0 L5,2.5 M6,-3.5 Q9,-8 10,-8 M7,-2.5 Q11,-5 12,-4.5" />
          </g>
          <!-- far wing case (its dark-red underside), hidden behind the near one while closed -->
          <g data-wing="far" style="transform-origin: 5.9px -0.1px;">
            <path d="M-6,0 A6,5 0 0 1 6,0 Z" fill="#8a2c1d" stroke="currentColor" stroke-width="0.75" stroke-linejoin="round" />
          </g>
          <!-- body under the wing cases, reaching down to the leg roots -->
          <path d="M-5.3,0 A5.3,3.1 0 0 1 5.3,0 Z" fill="currentColor" stroke="currentColor" stroke-width="0.75" stroke-linejoin="round" />
          <path d="M-3,-0.4 L-3,0.2 M0,-0.4 L0,0.7 M3,-0.4 L3,0.2" fill="none" stroke="currentColor" stroke-width="0.8" stroke-linecap="round" />
          <!-- near wing case: two spots (the third dot of the print drawing read as a leg joint
               riding up with the wing, owner 2026-12-02) -->
          <g data-wing="near" style="transform-origin: 5.1px -0.1px;">
            <path d="M-6,0 A6,5 0 0 1 6,0 Z" fill="#DB472D" stroke="currentColor" stroke-width="0.75" stroke-linejoin="round" />
            <path d="M0,0 L0,-5" fill="none" stroke="currentColor" stroke-width="0.7" stroke-linecap="round" />
            <g fill="currentColor">
              <circle cx="-3" cy="-2" r="0.95" />
              <circle cx="2.6" cy="-2.8" r="0.95" />
            </g>
          </g>
          <!-- antennae and head stay in front of the raised cases -->
          <path d="M6,-3.5 Q9,-8 10,-8 M7,-2.5 Q11,-5 12,-4.5" fill="none" stroke="currentColor" stroke-width="0.8" stroke-linecap="round" />
          <circle cx="6.2" cy="-2" r="2.6" fill="currentColor" />
        </svg></span>
      <span class="hidden sm:flex flex-col leading-tight">
        <span class="font-bricolage font-bold text-xl tracking-tight" style="color: var(--k-bar-fg);">
          {$t['brand.name']}
        </span>
        <span class="font-dmmono text-[10px] uppercase tracking-[0.18em] opacity-80" style="color: var(--k-bar-fg);">
          {$t['brand.location']}
        </span>
      </span>
    </a>

    <!-- Pill nav (desktop only) -->
    <nav class="hidden lg:flex items-center gap-2">
      {#each topNav as item (item.href)}
        <a
          href={item.href}
          class="px-4 py-1.5 rounded-full border-2 font-bricolage font-medium text-sm transition-colors duration-150 {
            isActive(item.match)
              ? 'bg-ink text-paper border-[color:var(--k-paper)] shadow-[inset_0_-0.25px_0_1.75px_#1b1a17,inset_0_0_0_2px_#f3ead8]'
              : 'border-ink bg-transparent text-[color:var(--k-bar-fg)] hover:bg-[var(--k-bar-hover)]'
          }"
          aria-current={isActive(item.match) ? 'page' : undefined}
        >
          {item.label}{#if hasDot(item)}<span data-nav-dot class="inline-block w-[7px] h-[7px] ml-1.5 rounded-full bg-[color:var(--k-bar-fg)] align-middle" aria-hidden="true"></span><span class="sr-only">{$t['nav.newDot']}</span>{/if}
        </a>
      {/each}
    </nav>

    <!-- Right: segmented locale toggle + avatar disc -->
    <div class="flex items-center gap-3 shrink-0">
      <!-- DE/EN segmented pill. The pill itself is a fixed 25px tall; the two
           buttons wear `.kiosk-tap-box` (44px on touch viewports) and overflow
           it invisibly, with the paint on inner spans — so the hit area grows
           without the pill (user: "too big on mobile", 2026-09-10). -->
      <div
        class="relative inline-flex items-center h-[25px] rounded-full border-2 border-[color:var(--k-bar-pill-border)] font-dmmono text-[11px] uppercase tracking-[0.12em] bg-ink"
        role="group"
        aria-label="Language"
      >
        <button
          type="button"
          onclick={() => $locale === 'en' && toggleLocale()}
          class="kiosk-tap-box inline-flex items-center justify-center"
          aria-pressed={$locale === 'de'}
        >
          <span class="inline-flex items-center justify-center w-full h-[21px] px-2.5 leading-none rounded-l-full transition-colors {
            $locale === 'de' ? 'bg-paper text-ink' : 'bg-ink text-paper hover:text-paper-warm'
          }">DE</span>
        </button>
        <button
          type="button"
          onclick={() => $locale === 'de' && toggleLocale()}
          class="kiosk-tap-box inline-flex items-center justify-center"
          aria-pressed={$locale === 'en'}
        >
          <span class="inline-flex items-center justify-center w-full h-[21px] px-2.5 leading-none rounded-r-full transition-colors {
            $locale === 'en' ? 'bg-paper text-ink' : 'bg-ink text-paper hover:text-paper-warm'
          }">EN</span>
        </button>
      </div>

      <!-- User disc (ochre + initials, or photo) -->
      {#if user?.name}
        <MastSearch open={searchOpen} onToggle={toggleSearch} {currentPath} />
        <NotificationBell onOpenChange={(o: boolean) => (bellOpen = o)} />
        <div class="relative">
          <a
            bind:this={avatarEl}
            href="/profile"
            onclick={handleAvatarClick}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            aria-label={user.name}
            aria-current={profileActive ? 'page' : undefined}
            class="relative w-9 h-9 rounded-full border-2 border-[color:var(--k-bar-pill-border)] flex items-center justify-center font-dmmono font-bold text-[11px] uppercase tracking-wider bg-paper text-ink hover:scale-105 transition-transform duration-[180ms] ease-out kiosk-tap"
          >
            {#if liveImage ?? user.image}
              <img src={liveImage ?? user.image} alt="" class="w-full h-full object-cover rounded-full" />
            {:else}
              {initialsOf(user.name)}
            {/if}
            <!-- Ink hairline just inside the paper ring (user, 2026-09-25 —
                 replaced the 09-22 bevel, which read as a shadow; the DE/EN
                 pill and the desktop tab keep theirs). Own layer, because an
                 inset shadow on the <a> would sit UNDER the photo. -->
            <span
              aria-hidden="true"
              class="pointer-events-none absolute inset-0 rounded-full shadow-[inset_0_0.4px_0_0.4px_#1b1a17]"
            ></span>
          </a>
          {#if menuOpen}
            <AvatarMenu {user} onClose={closeMenu} blogNew={news.blog && !isActive(['/blog'])} />
          {/if}
        </div>
      {:else}
        <a
          href="/login"
          aria-label="Sign in"
          class="w-9 h-9 rounded-full border-2 border-ink flex items-center justify-center bg-paper text-ink hover:scale-105 transition-transform duration-[180ms] ease-out kiosk-tap"
        >
          <svg viewBox="0 0 24 24" class="w-[18px] h-[18px]" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
            <circle cx="12" cy="8.5" r="3.5" />
            <path d="M5 19.5c1.4-3 4-4.5 7-4.5s5.6 1.5 7 4.5" />
          </svg>
        </a>
      {/if}
    </div>
  </div>
  {#if searchOpen}
    <SearchModal onClose={closeSearch} />
  {/if}
</header>

<!-- ─── Bottom mobile nav (fixed, hidden on lg+) ──────────────────────── -->
<!-- Both bars paint the section colour (--k-bar, tokens.css, 2026-09-22). -->
<nav
  class="lg:hidden fixed bottom-0 inset-x-0 z-40 border-t-2 border-ink"
  style="background: var(--k-bar);"
  aria-label="Primary"
>
  <div class="flex items-stretch justify-around max-w-md mx-auto">
    {#each bottomNav as item (item.href)}
      <a
        href={item.href}
        class="flex-1 min-h-[44px] flex items-center justify-center py-3.5 font-dmmono text-[10px] uppercase tracking-[0.12em] text-center transition-colors {
          isActive(item.match)
            ? 'font-bold bg-paper-warm text-ink shadow-[inset_0_-0.4px_0_0.4px_#ffffff] relative before:content-[""] before:absolute before:top-[1.5px] before:left-1 before:right-1 before:h-[0.5px] before:bg-ink before:pointer-events-none'
            : 'opacity-[var(--k-bar-dim)] hover:opacity-100 text-[color:var(--k-bar-fg)]'
        }"
        aria-current={isActive(item.match) ? 'page' : undefined}
      >
        {item.label}{#if hasDot(item)}<span data-nav-dot class="inline-block w-[6px] h-[6px] ml-1 rounded-full bg-[color:var(--k-bar-fg)] align-middle" aria-hidden="true"></span><span class="sr-only">{$t['nav.newDot']}</span>{/if}
      </a>
    {/each}
  </div>
</nav>
