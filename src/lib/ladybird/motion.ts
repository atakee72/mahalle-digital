// Small motions of the Mahalle ladybird (2026-12-02). Browser-only helpers on top of the Web
// Animations API, so no CSS has to reach an island's markup (orphaned-stylesheet trap). Every
// function is a no-op under `prefers-reduced-motion` and without `Element.animate`.
//
// The drawing marks its moving parts with data attributes, each carrying its hinge as an inline
// `transform-origin` in the drawing's own units:
//   [data-wing="near"|"far"]  the two wing cases          → flexWings()
//   [data-ant]                the two antennae            → twitchAntennae()
//   [data-leg]                the three legs              → buttonWalk()

const WING_MS = 2400;
const WING_FRAMES: Record<string, Array<[number, number]>> = {
  near: [[0, 0], [0.13, 50], [0.19, 42], [0.45, 46], [0.7, 42], [0.88, -3], [1, 0]],
  far: [[0, 0], [0.14, 76], [0.2, 66], [0.45, 71], [0.7, 66], [0.86, 0], [1, 0]],
};
const flexing = new WeakSet<Element>();

export function reducedMotion(): boolean {
  return typeof window === 'undefined' || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function canAnimate(el: Element | null): el is Element {
  return !!el && typeof (el as Element).animate === 'function' && !reducedMotion();
}

const between = (min: number, max: number) => min + Math.random() * (max - min);

/** Both wing cases swing up, hold with a slight sway and close again (2.4 s). */
export function flexWings(svg: Element | null, delay = 0): void {
  if (!canAnimate(svg) || flexing.has(svg)) return;
  flexing.add(svg);
  for (const [part, frames] of Object.entries(WING_FRAMES)) {
    svg.querySelectorAll(`[data-wing="${part}"]`).forEach((g) => {
      g.animate(
        frames.map(([offset, deg]) => ({ offset, transform: `rotate(${deg}deg)` })),
        { duration: WING_MS, delay, easing: 'ease-in-out', fill: 'backwards' },
      );
    });
  }
  setTimeout(() => flexing.delete(svg), delay + WING_MS);
}

/** A short feel-around with both antennae (0.8 s). */
export function twitchAntennae(svg: Element | null): void {
  if (!canAnimate(svg)) return;
  svg.querySelectorAll('[data-ant]').forEach((el, i) => {
    if (el.getAnimations().length) return;
    const s = i % 2 ? -1 : 1;
    el.animate(
      [0, -14, 9, -10, 5, 0].map((deg) => ({ transform: `rotate(${deg * s}deg)` })),
      { duration: 800, easing: 'ease-in-out' },
    );
  });
}

/** Twitch the antennae from time to time. Returns the stop function. */
export function idleTwitch(svg: Element | null, minMs = 6000, maxMs = 10000): () => void {
  if (!canAnimate(svg)) return () => {};
  let timer: ReturnType<typeof setTimeout>;
  const tick = () => {
    if (!document.hidden) twitchAntennae(svg);
    timer = setTimeout(tick, between(minMs, maxMs));
  };
  timer = setTimeout(tick, between(minMs, maxMs) / 2);
  return () => clearTimeout(timer);
}

/**
 * The beetle on a button's top edge goes for a short walk now and then: out along the edge, a
 * stop with a feel-around, and back to where it stood. It stays put while somebody is typing
 * (a key within the last 5 s), while the tab is hidden and while the button is disabled.
 * `svg` must be absolutely placed with `transform: translate(0, -89.3%)` and face right.
 * Returns the stop function.
 */
export function buttonWalk(svg: SVGSVGElement | null, host: HTMLElement | null): () => void {
  if (!canAnimate(svg) || !host) return () => {};
  const SPEED = 26; // px per second
  const TURN_MS = 760;
  const at = (x: number, dir: 1 | -1) => `translate(${x.toFixed(1)}px, -89.3%) scaleX(${dir})`;
  let stopped = false;
  let timer: ReturnType<typeof setTimeout>;
  let lastKey = 0;
  const onKey = () => { lastKey = Date.now(); };
  document.addEventListener('keydown', onKey, true);

  const sleep = (ms: number) => new Promise<void>((r) => { timer = setTimeout(r, ms); });
  const move = (frames: string[], ms: number, easing = 'linear') =>
    svg.animate(frames.map((transform) => ({ transform })), { duration: ms, easing, fill: 'forwards' }).finished;
  let legAnims: Animation[] = [];
  const legs = (on: boolean) => {
    legAnims.forEach((a) => a.cancel());
    legAnims = [];
    if (!on) return;
    svg.querySelectorAll('[data-leg]').forEach((el, i) => {
      const s = i % 2 ? -1 : 1;
      legAnims.push(el.animate(
        [{ transform: `rotate(${-16 * s}deg)` }, { transform: `rotate(${16 * s}deg)` }],
        { duration: 170, iterations: Infinity, direction: 'alternate', easing: 'ease-in-out' },
      ));
    });
  };

  // Turning on the spot, as ONE continuous motion: the side view narrows, a front (or back)
  // view fades over it for the middle, and the side view opens again facing the other way.
  // The side group itself goes from scaleX(1) to scaleX(-1) around the drawing's middle, which
  // is exactly what flipping the whole svg does — so at the end the svg takes over the new
  // direction and the group animations are dropped in the same frame, without a jump. A plain
  // mirror flip went through an edge-on view — „thin like paper" (owner, 2026-12-02).
  async function turn(x: number, to: 1 | -1, pose: 'front' | 'back') {
    const from = to === 1 ? -1 : 1;
    const side = svg!.querySelector('[data-side]');
    const face = svg!.querySelector(`[data-pose="${pose}"]`);
    if (!side || !face) { await move([at(x, from), at(x, to)], TURN_MS, 'ease-in-out'); return; }
    const sx = (v: number, opacity: number, offset: number) => ({ transform: `scaleX(${v})`, opacity, offset });
    const opts = { duration: TURN_MS, easing: 'ease-in-out', fill: 'forwards' } as const;
    const a = side.animate([sx(1, 1, 0), sx(0.55, 1, 0.3), sx(0.3, 0, 0.44), sx(-0.3, 0, 0.56), sx(-0.55, 1, 0.7), sx(-1, 1, 1)], opts);
    const b = face.animate([sx(0.6, 0, 0), sx(0.62, 0, 0.26), sx(0.9, 1, 0.42), sx(1, 1, 0.5), sx(0.9, 1, 0.58), sx(0.62, 0, 0.74), sx(0.6, 0, 1)], opts);
    await Promise.all([a.finished, b.finished]);
    svg!.animate([{ transform: at(x, to) }, { transform: at(x, to) }], { duration: 1, fill: 'forwards' });
    a.cancel();
    b.cancel();
  }

  async function outing() {
    const room = host!.clientWidth - svg!.getBoundingClientRect().width - 2 * 30;
    if (room < 40) return;
    const d = Math.min(room, between(70, 130)); // a short walk: at most ~5 s each way
    legs(true);
    await move([at(0, 1), at(d, 1)], (d / SPEED) * 1000);
    legs(false);
    await sleep(350);
    twitchAntennae(svg);
    await sleep(1200);
    legs(true);
    await turn(d, -1, 'front');
    await move([at(d, -1), at(0, -1)], (d / SPEED) * 1000);
    await turn(0, 1, 'back');
    legs(false);
    // home again: one more feel-around before it stands still
    await sleep(350);
    twitchAntennae(svg);
    await sleep(900);
  }

  async function loop() {
    await sleep(2500);
    while (!stopped) {
      const quiet = Date.now() - lastKey > 5000;
      if (quiet && !document.hidden && !host!.matches(':disabled')) {
        try { await outing(); } catch { /* cancelled */ }
        legs(false);
        svg!.getAnimations({ subtree: true }).forEach((a) => a.cancel());
      }
      if (stopped) break;
      // the long stand between two walks: one or two feel-arounds, so it never looks frozen
      const wait = between(9000, 14000);
      const stops = Math.random() < 0.5 ? [0.4] : [0.3, 0.68];
      let done = 0;
      for (const at of stops) {
        await sleep(wait * (at - done));
        done = at;
        if (!document.hidden && Date.now() - lastKey > 5000) twitchAntennae(svg);
      }
      await sleep(wait * (1 - done));
    }
  }
  void loop();

  return () => {
    stopped = true;
    clearTimeout(timer);
    document.removeEventListener('keydown', onKey, true);
    legs(false);
    svg.getAnimations({ subtree: true }).forEach((a) => a.cancel());
  };
}
