# UI helpers: scroll-fade and playwright-cli

Moved verbatim out of the root `CLAUDE.md` on 2026-12-17; the root keeps a short rules version. Headings are the former root headings (one level down).

#### Horizontal scroll-fade utility (peek + scroll shadow)
Reusable pattern for horizontally-scrolling pill/chip rows where you want the off-screen edge to read as "fades into more content" rather than "ends here". Two pieces:

- **CSS class `.kiosk-scroll-fade`** in `global.css` — applies a `mask-image` gradient keyed off `data-scroll-left` / `data-scroll-right` attributes (3 states: right-fade only, both-fade, left-fade only).
- **Svelte action `scrollFade`** in `src/lib/scrollFade.ts` — writes those data-attributes from a scroll listener + `ResizeObserver`. Cleans up on destroy.

Usage:
```svelte
<script>
  import { scrollFade } from '../../../lib/scrollFade';
</script>
<div use:scrollFade class="kiosk-scroll-fade no-scrollbar flex overflow-x-auto gap-2">
  {#each items as item}
    <button class="shrink-0">…</button>   <!-- shrink-0 is essential — keeps pills at natural width so the row scrolls -->
  {/each}
</div>
```

Self-disables when the host has no box (e.g. `lg:contents` to dissolve the wrapper on desktop): `scrollWidth/clientWidth` read 0, no attrs match, no fade applies. So you can pair it with responsive layouts that switch from "scroll on mobile" to "flex-wrap on desktop" without extra responsive CSS. **Caveat:** `mask-image` masks the entire painted output including borders — if the scroll host has a `border-b border-dashed`, the dashed line will fade at the edges in mid-scroll. Move the border to a sibling element if that looks distracting. React-side: import the function directly and drive it from a `useEffect` — the lifecycle just doesn't get the Svelte action's automatic mount/destroy. Used today: forum TagBar (filters + tag rows), calendar mobile category rail, event-compose category rail.

### UI Verification (playwright-cli)

`@playwright/cli` (Microsoft, v0.1.x — released May 2026, **not** the old deprecated `playwright-cli` package) is installed globally for browser verification. Lets the assistant navigate the running dev server, capture token-efficient YAML snapshots of the a11y tree, click/fill elements, and read console logs — without needing the user to send screenshots.

- **Install** (already done; one-time): `npm install -g @playwright/cli@latest && playwright-cli install-browser chromium && playwright-cli install`. System libs `libnspr4` + `libnss3` required on bare WSL Ubuntu (everything else usually pre-installed).
- **Workspace files**: `.playwright/cli.config.json` (config) and `.playwright-cli/` (per-session snapshots + console logs). Both are gitignored.
- **Common flow**: `playwright-cli open <url>` opens the browser, navigates, and captures a snapshot at `.playwright-cli/page-<timestamp>.yml`. Element refs (`[ref=eN]`) in the YAML are usable with `click`, `fill`, `type`, `hover`, etc. Always `playwright-cli close` at the end of a verification session — daemons survive across commands.
- **Caveat: `client:only` Svelte/React islands**. The initial snapshot fires at `domcontentloaded`, before islands hydrate. `<main>` will look empty on Forum pages. Either re-snapshot after a delay, or use `wait-for` for a known post-hydration selector.
- **Caveat: auth-gated routes**. `/topics/create`, `/admin/*` redirect to `/login`. Two ways to verify auth-only UI: (a) scripted login — `goto /login` → `fill` email + password → `click Login` (requires test creds in chat — avoid); (b) cookie reuse — user logs in once in their normal browser, copies session cookie, assistant sets it on the CLI session (preferred — no creds in chat history).
- **When to use it**: any time the user reports a visual issue ("there's a gap", "looks wrong on mobile") OR you've made a UI change you want to verify before declaring done. Avoids the "I theorized it was invisible — actually no, the user could see it" trap from the May 2026 mobile-compose polish session.
