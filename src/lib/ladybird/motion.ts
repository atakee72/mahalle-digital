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
  const TURN_MS = 640;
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

  // Turning on the spot: the side view narrows and fades, a front (or back) view takes over
  // for the middle, then the side view opens again facing the other way. A plain mirror flip
  // went through an edge-on view — „thin like paper" (owner, 2026-12-02).
  const part = (el: Element, frames: Keyframe[], easing: string) =>
    el.animate(frames, { duration: TURN_MS / 2, easing, fill: 'forwards' }).finished;
  async function turn(x: number, to: 1 | -1, pose: 'front' | 'back') {
    const side = svg!.querySelector('[data-side]');
    const face = svg!.querySelector(`[data-pose="${pose}"]`);
    if (!side || !face) { await move([at(x, to === 1 ? -1 : 1), at(x, to)], TURN_MS, 'ease-in-out'); return; }
    const narrow = { transform: 'scaleX(0.4)', opacity: 0 };
    const mid = { transform: 'scaleX(0.62)', opacity: 1, offset: 0.55 };
    const wide = { transform: 'scaleX(1)', opacity: 1 };
    const small = { transform: 'scaleX(0.66)', opacity: 0 };
    const smallHold = { transform: 'scaleX(0.66)', opacity: 0, offset: 0.4 };
    await Promise.all([part(side, [wide, mid, narrow], 'ease-in'), part(face, [small, smallHold, wide], 'ease-out')]);
    await move([at(x, to), at(x, to)], 1);
    await sleep(140);
    await Promise.all([
      part(side, [narrow, { ...mid, offset: 0.45 }, wide], 'ease-out'),
      part(face, [wide, { ...smallHold, offset: 0.6 }, small], 'ease-in'),
    ]);
    side.getAnimations().forEach((a) => a.cancel());
    face.getAnimations().forEach((a) => a.cancel());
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
    await turn(d, -1, 'front');
    legs(true);
    await move([at(d, -1), at(0, -1)], (d / SPEED) * 1000);
    legs(false);
    await sleep(250);
    await turn(0, 1, 'back');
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
      await sleep(between(9000, 14000));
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
