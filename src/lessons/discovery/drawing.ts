import { clamp, cross, line, marker, MARKER_ROOM, mix, rect, tag, text } from '../../draw/svg';
import type { Drawing } from '../lesson';
import { latest } from '../time';
import type { DiscoveryStory } from './story';
import { BEAT, EXPIRE, GO, type Copy } from './world';

type Point = [number, number];

/** Where everything stands. Calls come from above the copies, check-ins go down to the registry, and lists travel
    along the two edges. Every kind of line has its own space, so nothing passes over a box. */
function places(W: number, router: boolean) {
  const narrow = W < 560, side = narrow ? 14 : 30, gap = narrow ? 6 : 14, copyW = (W - 2 * side - 3 * gap) / 4;
  const callerY = 26, callerH = 82, copyY = callerY + callerH + 70, copyH = narrow ? 90 : 88, registryY = copyY + copyH + 42, registryH = narrow ? 84 : 86;
  const half = narrow ? (W - 20) / 2 : 240, routerW = narrow ? Math.min(98, W * .29) : 124, orderW = narrow ? routerW : 160;
  const callers: Point[] = router
    ? [[0, narrow ? Math.min(116, W * .32) : 200], [W - routerW - (narrow ? 16 : 44) - orderW, orderW]]
    : [[0, half], [W - half, half]];
  return {
    W, narrow, copyW, callerY, callerH, copyY, copyH, registryY, registryH, h: registryY + registryH + 3, pad: narrow ? 9 : 13,
    /** The left edge and the width of both callers, and of the router. */
    callers, router: [W - routerW, routerW] as Point,
    copyX: (i: number) => side + i * (copyW + gap), copyMid: (i: number) => side + i * (copyW + gap) + copyW / 2,
  };
}
type Places = ReturnType<typeof places>;

/** `s` is the picture, and `over` holds the things that move over it. */
class Layers {
  s = '';
  over = '';
  /** A dot on its way from a to b, with or without a line behind it. */
  run(a: Point, b: Point, u: number, color: string, trail = false, dash = '') {
    if (trail) this.over += line(a[0], a[1], b[0], b[1], color, 1.6, dash);
    this.over += tag('circle', { cx: mix(a[0], b[0], u), cy: mix(a[1], b[1], u), r: 6, fill: color, stroke: 'var(--bg)', 'stroke-width': 1.5 });
  }
}

/** The number of a copy in a small box, as it stands on a list. */
const badge = (x: number, y: number, id: number) =>
  rect(x - 10, y - 10.5, 20, 21, { fill: 'var(--bg)', stroke: 'var(--ink)', width: 1.6, radius: 3 }) + text(x, y + 5, `${id}`, { size: 14, weight: 650, anchor: 'middle' });
const badges = (x: number, y: number, ids: number[]) => ids.map((id, i) => badge(x + i * 23, y, id)).join('');

function drawCopy(p: DiscoveryStory, i: number, s: number, G: Places, L: Layers) {
  const { narrow, copyY: y, copyW: w, copyH: h } = G, x = G.copyX(i), mid = x + w / 2, c = p.copies.find((k) => k.id === i + 1);
  if (!c || (!p.alive(c, s) && s < c.b)) {
    L.s += rect(x + 1, y + 1, w - 2, h - 2, { stroke: 'var(--rule)', width: 1.3, dash: '4 4', radius: 8 });
    return;
  }
  const gone = s >= c.b, crashed = gone && !c.bye, fresh = s - c.live < 1.2 && c.live > 0;
  const got = p.callers.flatMap((k) => k.calls).flatMap((k) => k.tries).filter((k) => k.id === c.id && k.ok && k.t0 + GO <= s).length;
  const color = gone ? 'var(--sub)' : 'var(--ink)', state = crashed ? 'crashed' : gone ? 'shut down' : fresh ? 'new' : `${got} call${got === 1 ? '' : 's'}`;
  L.s += rect(x + 1, y + 1, w - 2, h - 2, { fill: 'var(--bg)', stroke: crashed ? 'var(--fail)' : gone ? 'var(--rule)' : 'var(--ink)', width: crashed ? 3 : 2, radius: 8, dash: gone && c.bye ? '5 4' : '' })
    + text(mid, y + 22, 'Payment', { size: narrow ? 14.5 : 16, weight: 650, anchor: 'middle', color })
    + text(mid, y + 40, `copy ${c.id}`, { size: 14.5, anchor: 'middle', color })
    + text(mid, y + 58, `10.0.0.${c.id}`, { size: 13.5, anchor: 'middle', color: 'var(--sub)' })
    + text(mid, y + 77, state, { size: 14, anchor: 'middle', weight: crashed || fresh ? 650 : 400, color: crashed ? 'var(--fail)' : 'var(--sub)' });
  if (fresh) L.s += rect(x - 3, y - 3, w + 6, h + 6, { stroke: 'var(--safe)', width: 3, radius: 10, opacity: 1 - (s - c.live) / 1.2 });
}

function drawCaller(p: DiscoveryStory, r: number, s: number, G: Places, L: Layers) {
  const { W, narrow, pad, callerY: y, callerH: h, copyY, registryY } = G, caller = p.callers[r], { mode } = caller, [x, w] = G.callers[r];
  const names = p.bad === 'router' ? (narrow ? ['By Order', 'By a router'] : ['Order looks it up', 'A router looks it up']) : ['Fixed address', 'With a registry'];
  const ids = latest(caller.lists, s)?.ids ?? [], done = caller.calls.filter((c) => c.t1 <= s), failed = done.filter((c) => !c.ok).length;
  const last = done.at(-1), hurt = last && !last.ok && s - last.t1 < 1;

  L.s += text(x, y - 10, names[r], { size: 17, weight: 650 })
    + rect(x + 1, y + 1, w - 2, h - 2, { fill: 'var(--bg)', stroke: hurt ? 'var(--fail)' : 'var(--ink)', width: hurt ? 3 : 2, radius: 8 })
    + text(x + pad, y + 21, 'Order', { size: 16, weight: 650 });
  if (mode === 'fixed') L.s += text(x + pad, y + 43, 'calls 10.0.0.1', { size: 15 });
  else if (mode === 'router') L.s += text(x + pad, y + 43, narrow ? 'the router' : 'calls the router', { size: 15 });
  else if (ids.length) L.s += (narrow ? '' : text(x + pad, y + 46, 'list:', { size: 14, color: 'var(--sub)' })) + badges(x + pad + (narrow ? 10 : 46), y + 41, ids);
  else L.s += text(x + pad, y + 43, 'no list yet', { size: 14, color: 'var(--sub)' });
  L.s += text(x + pad, y + 70, failed ? `${done.length - failed} ok, <tspan fill="var(--fail)" font-weight="650">${failed} failed</tspan>` : `${done.length} ok`, { size: 14, color: 'var(--sub)' });

  const [routerX, routerW] = G.router, wireY = y + h / 2, viaRouter = mode === 'router';
  if (viaRouter) {
    L.s += line(x + w, wireY, routerX, wireY, 'var(--rule)', 1.6) + rect(routerX + 1, y + 1, routerW - 2, h - 2, { fill: 'var(--bg)', stroke: 'var(--ink)', width: 2, radius: 8 })
      + text(routerX + routerW / 2, y + 21, 'Router', { size: 16, weight: 650, anchor: 'middle' }) + badges(routerX + routerW / 2 - (ids.length - 1) * 23 / 2, y + 46, ids);
  }

  // The calls go down to the copies.
  const from: Point = [viaRouter ? routerX + routerW / 2 : x + w / 2, y + h + 5], order: Point = [x + w + 3, wireY], router: Point = [routerX - 3, wireY];
  for (const c of caller.calls) {
    if (viaRouter && s >= c.t0 && s < c.t0 + GO) L.run(order, router, (s - c.t0) / GO, 'var(--move)');
    if (viaRouter && s >= c.t1 - GO && s < c.t1) L.run(router, order, (s - c.t1 + GO) / GO, 'var(--safe)');
    for (const e of c.tries) {
      if (s < e.t0 || s >= e.t1) continue;
      const to: Point = [G.copyMid(e.id - 1) + (r ? 10 : -10), copyY - 6];
      if (s < e.t0 + GO) L.run(from, to, (s - e.t0) / GO, 'var(--move)', true);
      else if (!e.ok) L.over += line(from[0], from[1], to[0], to[1], 'var(--fail)', 1.6, '5 4') + cross(to[0], to[1] - 5, 'var(--fail)', 5.5);
      else if (s >= e.t1 - GO) L.run(to, from, (s - e.t1 + GO) / GO, 'var(--safe)', true, '5 4');
    }
  }

  // The list travels along the outer edge, past the copies.
  const edge = r ? W - 7 : 7, top: Point = [edge, y + h + 6], bottom: Point = [edge, registryY - 6];
  if (mode !== 'fixed') L.s += line(edge, y + h, edge, registryY, 'var(--rule)', 1.4, '2 4');
  for (const f of caller.fetches) {
    if (s < f.t0 || s >= f.t1) continue;
    if (s < f.tm) L.run(top, bottom, (s - f.t0) / GO, 'var(--move)');
    else if (f.ok) L.run(bottom, top, (s - f.tm) / GO, 'var(--safe)');
    else L.over += cross(edge, registryY - 9, 'var(--fail)', 5.5);
  }
}

/** The registry. The entry of each copy is right below that copy. */
function drawRegistry(p: DiscoveryStory, s: number, G: Places, L: Layers) {
  const { W, narrow, pad, copyY, copyH, copyW: w, registryY: y, registryH: h } = G, off = !p.registryUp(s);
  L.s += rect(1, y + 1, W - 2, h - 2, { fill: 'var(--bg)', stroke: off ? 'var(--fail)' : 'var(--ink)', width: off ? 3 : 2, dash: off ? '6 5' : '' })
    + text(pad, y + 21, 'Registry', { size: 16, weight: 650 })
    + text(W - pad, y + 21, off ? 'down' : narrow ? 'time left to check in' : 'time left to check in again', { size: 14, anchor: 'end', weight: off ? 650 : 400, color: off ? 'var(--fail)' : 'var(--sub)' });

  for (const c of p.copies) {
    const x = G.copyX(c.id - 1), mid = x + w / 2, heard = p.heard(c, s), address = `10.0.0.${c.id}`;
    if (p.listed(c, s)) {
      const age = s - heard;
      L.s += tag('g', { opacity: off ? .45 : 1 }, narrow ? text(mid, y + 48, address, { size: 14, anchor: 'middle' }) : badge(mid - 34, y + 43, c.id) + text(mid - 18, y + 48, address, { size: 14.5 }));
      if (!off) L.s += rect(x + 4, y + 62, w - 8, 10, { fill: 'var(--soft)' }) + rect(x + 4, y + 62, (w - 8) * clamp(1 - age / EXPIRE), 10, { fill: age > BEAT + .6 ? 'var(--wait)' : 'var(--safe)' });
    } else if (heard > -1e8) L.s += text(mid, y + 56, 'off the list', { size: 14, anchor: 'middle', color: 'var(--sub)' });

    // The check-ins drop straight down.
    const from: Point = [mid, copyY + copyH + 6], to: Point = [mid, y - 6];
    for (const b of c.beats) {
      if (s < b.t0 || s >= b.t1 + (b.ok ? 0 : .4)) continue;
      if (s < b.t1) L.run(from, to, (s - b.t0) / .4, 'var(--safe)');
      else L.over += cross(mid, y - 10, 'var(--fail)', 5);
    }
    if (c.bye && s >= c.bye.t0 && s < c.bye.t1) {
      L.run(from, to, (s - c.bye.t0) / (c.bye.t1 - c.bye.t0), 'var(--move)');
      L.over += text(mid - 12, mix(from[1], to[1], .5) + 5, 'goodbye', { size: 14, weight: 650, anchor: 'end', halo: true });
    }
  }
}

export function drawStage(p: DiscoveryStory, t: number, W: number): Drawing {
  const G = places(W, p.bad === 'router'), s = p.sim(t), L = new Layers();
  for (let i = 0; i < 4; i++) drawCopy(p, i, s, G, L);
  p.callers.forEach((_, r) => drawCaller(p, r, s, G, L));
  drawRegistry(p, s, G, L);
  return { h: G.h, s: L.s + L.over };
}

export const axis = (W: number) => ({ x0: W < 560 ? 68 : 84, x1: W - 8 });

/** Does the list say the truth about this copy? */
function truth(p: DiscoveryStory, c: Copy, s: number) {
  if (s > p.length) return null;
  if (p.listed(c, s)) return p.alive(c, s) ? 'right' : 'dead but listed';
  return p.alive(c, s) && p.bad !== 'normal' ? 'alive but not listed' : null;
}

/** How the calls of each caller went, and whether the list is right about one copy. */
export function drawTrace(p: DiscoveryStory, t: number, W: number): Drawing {
  const { x0, x1 } = axis(W), X = (u: number) => x0 + (x1 - x0) * u / p.end, at = (s: number) => X(p.when(s)), s = p.sim(t);
  const ys = [42, 66, 96, 120], bottom = 134, focus = p.copies.find((c) => c.id === p.focus)!;
  let q = '';
  if (p.down && s >= p.down[0]) {
    q += rect(at(p.down[0]), 22, at(Math.min(s, p.down[1])) - at(p.down[0]), bottom - 22, { fill: 'var(--soft)' }) + text(at(p.down[0]) + 4, 16, 'registry down', { size: 14 });
  }
  p.steps.slice(1).forEach((k) => { q += line(X(k.t), 20, X(k.t), 26, 'var(--sub)', 1.5); });
  [...(p.bad === 'router' ? ['Order', 'Router'] : ['Fixed', 'Registry']), `Copy ${focus.id}`, 'On list'].forEach((name, i) => {
    q += text(0, ys[i] + 5, name, { size: 14, weight: i < 2 ? 650 : 400 }) + line(x0, ys[i], x1, ys[i], 'var(--rule)', 1.2);
  });
  p.callers.forEach((k, r) => k.calls.forEach((c) => {
    if (c.t1 <= s) q += rect(at(c.t1) - 2.5, ys[r] - 8, 5, 16, { fill: !c.ok ? 'var(--fail)' : c.tries.length > 1 ? 'var(--wait)' : 'var(--safe)' });
  }));

  const bar = (from: number, to: number, y: number, color: string, h = 14) => {
    const a = Math.max(0, from), b = Math.min(s, to);
    if (b > a) q += rect(at(a), y - h / 2, at(b) - at(a) + .3, h, { fill: color });
  };
  bar(focus.live, focus.b, ys[2], 'var(--safe)');
  let from = 0, before: ReturnType<typeof truth> = null;
  for (let u = 0; u <= p.length + .05; u += .05) {
    const now = truth(p, focus, u);
    if (now === before) continue;
    if (before) bar(from, u, ys[3], before === 'right' ? 'var(--safe)' : 'var(--wait)', before === 'alive but not listed' ? 5 : 14);
    from = u;
    before = now;
  }
  return { h: bottom + MARKER_ROOM, s: q + marker(X(t), bottom) };
}
