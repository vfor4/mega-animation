import { arrowHead, cell, clamp, ease, line, marker, MARKER_ROOM, mix, path, rect, tag, text, type Mark } from '../../draw/svg';
import type { Drawing } from '../lesson';
import { latest } from '../time';
import { ENOUGH, OPEN_FOR, TESTS, THREADS, TIMEOUT, TRAVEL, VERSIONS, WINDOW, type BreakerState, type Request, type Version } from './simulation';
import type { BreakerStory } from './story';

const STATE_COLOR = { closed: 'var(--safe)', half: 'var(--wait)', open: 'var(--fail)' };

const breaker = (p: BreakerStory, s: number) => latest(p.runs[1].states, s)!;
const busyThreads = (p: BreakerStory, r: Version, s: number) => latest(p.runs[r].busy, s)!.n;

/** How is this version of Order doing right now? */
function verdict(p: BreakerStory, r: Version, s: number): [Mark, string] {
  const busy = busyThreads(p, r, s), away = p.runs[r].reqs.filter((q) => q.out === 'away' && q.t <= s).length;
  const tail = away ? `, ${away} turned away` : '';
  if (r && breaker(p, s).s !== 'closed') return ['wait', 'Order works, payments paused'];
  if (busy === THREADS) return ['failed', 'Order is stuck' + tail];
  return busy === THREADS - 1 ? ['wait', 'Nearly full' + tail] : ['safe', 'Order works' + tail];
}

/** Where everything stands. The versions are one under the other, and the close-up of the breaker is below them. */
function places(W: number) {
  const narrow = W < 560, orderX = narrow ? 42 : 88, payW = narrow ? 82 : Math.min(170, W * .24);
  const orderW = narrow ? Math.min(168, W - orderX - payW - 56) : 264, boxH = 98, pitch = boxH + 48;
  return {
    W, narrow, orderX, orderW, payW, boxH, pitch, top: 30, payX: W - payW,
    breakerX: (orderX + orderW + W - payW) / 2, insideY: 2 * pitch + 20, h: 2 * pitch + 20 + 144,
  };
}
type Places = ReturnType<typeof places>;

/** A request that comes in or leaves. */
function chip(x: number, y: number, label: string, o: { fill?: string; stroke?: string; opacity: number }) {
  const w = 38;
  return tag('g', { opacity: o.opacity },
    rect(x - w / 2 + 1, y - 11, w - 2, 22, { fill: o.fill || 'var(--bg)', stroke: o.stroke || o.fill, width: 1.6, radius: 3 })
    + text(x, y + 4.5, label, { size: 13, weight: 650, color: o.fill ? 'var(--on)' : 'var(--ink)', anchor: 'middle' }));
}

/** One version: the requests, Order with its threads, the wire, and Payment. `s` is simulated time. */
function drawVersion(p: BreakerStory, r: Version, s: number, G: Places) {
  const { W, narrow, orderX, orderW, payW, boxH, payX, breakerX } = G, pad = narrow ? 9 : 14, titleSize = narrow ? 15.5 : 17;
  const y = r * G.pitch + G.top, wireY = y + 58, run = p.runs[r], calls = run.reqs.flatMap((q) => q.tries);
  const down = s >= p.down[0] && s < p.down[1];
  let q = '', over = '';

  const [mark, words] = verdict(p, r, s);
  q += text(0, y - 10, r ? (narrow ? 'Breaker' : 'With a breaker') : 'No breaker', { size: 17, weight: 650 })
    + text(W - 28, y - 10, words, { size: narrow ? 14 : 15, anchor: 'end' }) + cell(W - 21, y - 25, mark, 20, 20);
  if (!narrow) q += text(0, y + 20, 'requests', { size: 14, color: 'var(--sub)' });

  // Order and its threads.
  const busy = busyThreads(p, r, s), stuck = busy === THREADS;
  q += rect(orderX + 1, y + 1, orderW - 2, boxH - 2, { fill: 'var(--bg)', stroke: stuck ? 'var(--fail)' : 'var(--ink)', width: stuck ? 3 : 2, radius: 8 })
    + text(orderX + pad, y + 21, 'Order', { size: titleSize, weight: 650 })
    + text(orderX + orderW - pad, y + 21, `${busy} of 8 ${narrow ? '' : 'threads '}busy`, { size: 14, anchor: 'end', color: stuck ? 'var(--fail)' : 'var(--sub)', weight: stuck ? 650 : 400 });
  const side = narrow ? 7 : 14, gap = narrow ? 3 : 5, w = (orderW - 2 * side - 3 * gap) / 4;
  for (let k = 0; k < THREADS; k++) {
    const x = orderX + side + (k % 4) * (w + gap), ty = y + 31 + (k >> 2) * 31;
    const request = run.reqs.find((q) => q.slot === k && q.t <= s && q.t1 > s);
    if (!request) {
      q += rect(x + .75, ty + .75, w - 1.5, 24.5, { stroke: 'var(--rule)' });
      continue;
    }
    const call = request.tries.find((c) => c.t0 <= s && c.t1 > s), wait = request.waits.find((v) => v.t0 <= s && v.t1 > s);
    const calling = call && call.res !== 'refused', hangs = call?.res === 'timeout';
    let label: string = request.kind;
    if (request.kind === 'buy' && !narrow) label = wait ? 'waits' : request.tries.length > 1 ? `try ${request.tries.length}` : 'buy';
    q += calling
      ? rect(x, ty, w, 26, { fill: 'var(--wait)' }) + (hangs && s - call.t0 > TRAVEL ? rect(x, ty + 22, w * (s - call.t0) / TIMEOUT, 4, { fill: 'var(--ink)' }) : '')
      : rect(x + 1, ty + 1, w - 2, 24, { fill: 'var(--bg)', stroke: wait ? 'var(--wait)' : 'var(--ink)', width: 1.8, dash: wait ? '4 3' : '' });
    q += text(x + w / 2, ty + (hangs ? 16 : 17.5), label, { size: 13.5, weight: 650, anchor: 'middle', color: calling ? 'var(--on)' : 'var(--ink)' });
  }

  // The wire, and the breaker on it: a switch that opens and closes.
  if (r) {
    const now = breaker(p, s), before = run.states[run.states.indexOf(now) - 1], degrees = { closed: 0, half: 16, open: 38 };
    const angle = mix(before ? degrees[before.s] : 0, degrees[now.s], ease(clamp((s - now.t) / .35))) * Math.PI / 180;
    const color = now.s === 'closed' ? 'var(--ink)' : STATE_COLOR[now.s];
    q += line(orderX + orderW, wireY, breakerX - 15, wireY, 'var(--sub)', 2) + line(breakerX + 15, wireY, payX, wireY, 'var(--sub)', 2)
      + line(breakerX - 15, wireY, breakerX - 15 + 30 * Math.cos(angle), wireY - 30 * Math.sin(angle), color, 4, now.s === 'half' ? '5 3' : '')
      + tag('circle', { cx: breakerX - 15, cy: wireY, r: 4, fill: color })
      + tag('circle', { cx: breakerX + 15, cy: wireY, r: 4, fill: 'var(--bg)', stroke: color, 'stroke-width': 2 })
      + (narrow ? '' : text(breakerX, wireY + 26, 'breaker', { size: 14, anchor: 'middle', color: 'var(--sub)' }));
  } else q += line(orderX + orderW, wireY, payX, wireY, 'var(--sub)', 2);

  // Payment, with the calls that hang there.
  const reached = calls.filter((c) => c.res !== 'refused');
  const got = reached.filter((c) => c.t0 + TRAVEL >= p.down[0] && c.t0 + TRAVEL <= s && c.t0 + TRAVEL < p.down[1]).length;
  const hanging = reached.filter((c) => c.res === 'timeout' && c.t0 + TRAVEL <= s && c.t1 > s);
  q += rect(payX + 1, y + 1, payW - 2, boxH - 2, { fill: 'var(--bg)', stroke: down ? 'var(--fail)' : 'var(--ink)', width: down ? 3 : 2, radius: 8 })
    + text(payX + pad, y + 21, 'Payment', { size: titleSize, weight: 650 })
    + text(payX + pad, y + 40, down ? 'no answer' : 'works', { size: 14, color: down ? 'var(--fail)' : 'var(--sub)', weight: down ? 650 : 400 });
  hanging.slice(0, 8).forEach((_, i) => {
    q += tag('circle', { cx: payX + (narrow ? 14 : 19) + (i % (narrow ? 4 : 8)) * 14, cy: y + 54 + (narrow ? (i >> 2) * 13 : 4), r: 4.6, fill: 'var(--wait)' });
  });
  if (got && s >= p.down[0] && s < p.down[1] + 2) q += text(payX + pad, y + 88, narrow ? `${got} calls` : `got ${got} calls`, { size: 14, color: 'var(--sub)' });

  // The calls on the wire. A refused one turns back at the breaker.
  const dot = (x: number, color: string) => { over += tag('circle', { cx: x, cy: wireY, r: 6, fill: color, stroke: 'var(--bg)', 'stroke-width': 1.5 }); };
  const from = orderX + orderW + 4, to = payX - 4;
  for (const c of calls) {
    if (s < c.t0 || s >= c.t1) continue;
    if (c.res === 'refused') {
      const u = (s - c.t0) / .4, turn = breakerX - 24;
      dot(u < .5 ? mix(from, turn, u * 2) : mix(turn, from, u * 2 - 1), u < .5 ? 'var(--move)' : 'var(--fail)');
    } else if (s < c.t0 + TRAVEL) dot(mix(from, to, (s - c.t0) / TRAVEL), 'var(--move)');
    else if (c.res !== 'timeout' && s > c.t1 - TRAVEL) dot(mix(to, from, (s - c.t1 + TRAVEL) / TRAVEL), c.res === 'ok' ? 'var(--safe)' : 'var(--fail)');
  }

  // The requests that arrive and leave. One that is turned away leaves in a lower row, so it doesn't cover
  // the next one that arrives. (In the design they share a row.)
  const rowOf = (x: Request) => (x.slot! % 2 ? 90 : 68);
  const freeRow = (x: Request) => [68, 90].find((row) =>
    !run.reqs.some((o) => o.slot != null && rowOf(o) === row && o.t1 < x.t1 + .4 && o.t1 + .6 > x.t1)) ?? 68;
  const outside = 19, door = narrow ? orderX - 19 + 2 : orderX - 19 - 4;
  for (const x of run.reqs) {
    const u = (s - x.t + .35) / .35, v = (s - x.t1) / (x.out === 'away' ? .4 : .6);
    if (u >= 0 && u < 1) over += chip(mix(outside, door, ease(u)), y + 44, x.kind, { fill: 'var(--move)', opacity: clamp(u * 4) });
    if (v < 0 || v >= 1) continue;
    const cx = mix(door, outside, ease(v)), opacity = clamp((1 - v) * 3);
    if (x.out === 'away') over += chip(cx, y + freeRow(x), x.kind, { fill: 'var(--fail)', opacity });
    else {
      const look = x.out === 'ok' ? { fill: 'var(--safe)' } : x.out === 'later' ? { stroke: 'var(--wait)' } : { fill: 'var(--fail)' };
      over += chip(cx, y + rowOf(x), x.out === 'ok' ? x.kind : x.out!, { ...look, opacity });
    }
  }
  return { q, over };
}

/** The close-up: the three states, the ways between them, and what the breaker looks at right now. */
function drawInside(p: BreakerStory, s: number, { W, narrow, insideY: y }: Places) {
  const { states, windows, tests } = p.runs[1], now = breaker(p, s), before = states[states.indexOf(now) - 1];
  const width = Math.min(W, 620), w = narrow ? [72, 58, 92] : [104, 104, 104], mid = y + 42;
  const X = [0, (width - w[1]) / 2 + (narrow ? -8 : 0), width - w[2]];
  let q = text(0, y + 6, 'Inside the breaker', { size: 17, weight: 650 });

  /** The way that was just taken is drawn stronger. */
  const taken = (a: BreakerState, b: BreakerState) => before?.s === a && now.s === b && s - now.t < 2.4;
  const strong = (on: boolean) => ({ color: on ? 'var(--ink)' : 'var(--sub)', width: on ? 3.2 : 1.5, tip: on ? 10 : 8 });
  const label = (x: number, ly: number, words: string, on: boolean) =>
    text(x, ly, words, { size: 13, anchor: 'middle', weight: on ? 650 : 400, color: strong(on).color, halo: true });
  const arrow = (x1: number, x2: number, ay: number, ly: number, words: string, on: boolean) => {
    const { color, width, tip } = strong(on);
    q += line(x1, ay, x2, ay, color, width) + arrowHead(x2, ay, Math.sign(x2 - x1), 0, color, true, tip) + label((x1 + x2) / 2, ly, words, on);
  };
  arrow(X[0] + w[0] + 4, X[1] - 4, mid, mid - 8, narrow ? '50% fail' : 'half of the calls fail', taken('closed', 'open'));
  arrow(X[1] + w[1] + 4, X[2] - 4, mid - 6, mid - 14, narrow ? 'time’s up' : 'the timer runs out', taken('open', 'half'));
  arrow(X[2] - 4, X[1] + w[1] + 4, mid + 7, mid + 24, narrow ? 'test fails' : 'one test fails', taken('half', 'open'));
  const closes = taken('half', 'closed'), c = strong(closes), xa = X[2] + w[2] / 2, xb = X[0] + w[0] / 2;
  q += path(`M${xa} ${mid + 19}v17a6 6 0 0 1 -6 6H${xb + 6}a6 6 0 0 1 -6 -6V${mid + 22}`, c.color, c.width)
    + arrowHead(xb, mid + 20, 0, -1, c.color, true, c.tip) + label(X[1] + w[1] / 2, mid + 46, '3 tests work', closes);

  ([['closed', 'Closed'], ['open', 'Open'], ['half', 'Half-open']] as const).forEach(([state, name], i) => {
    const on = now.s === state;
    q += rect(X[i] + 1, mid - 17, w[i] - 2, 34, { fill: on ? STATE_COLOR[state] : 'var(--bg)', stroke: on ? STATE_COLOR[state] : 'var(--rule)', width: 1.8, radius: 17 })
      + text(X[i] + w[i] / 2, mid + 5, name, { size: 15, weight: 650, anchor: 'middle', color: on ? 'var(--on)' : 'var(--ink)' });
  });

  const ly = mid + 76, justOpened = now.s === 'open' && before?.s === 'closed' && s - now.t < 1.2;
  const squares = (n: number, mark: (i: number) => Mark) => { for (let i = 0; i < n; i++) q += cell(i * 24, ly + 8, mark(i), 20, 20); };
  if (now.s === 'closed' || justOpened) {
    const last = latest(windows, s)!.w, failed = last.filter((ok) => !ok).length;
    q += text(0, ly, last.length < ENOUGH ? `Last 10 calls: too few to judge, needs ${ENOUGH}` : `Last 10 calls: ${failed} of ${last.length} failed${justOpened ? ', so it opens' : ', opens at half'}`, { size: 15 });
    squares(WINDOW, (i) => (last[i] == null ? '' : last[i] ? 'safe' : 'failed'));
  } else if (now.s === 'open') {
    const u = clamp((s - now.t) / OPEN_FOR);
    q += text(0, ly, 'Every call fails at once. Time until the next test:', { size: 15 })
      + rect(0, ly + 12, 234, 12, { fill: 'var(--soft)' }) + rect(0, ly + 12, 234 * (1 - u), 12, { fill: 'var(--wait)' });
  } else {
    const sent = tests.filter((c) => c.t0 >= now.t && c.t0 <= s);
    q += text(0, ly, `Test calls: ${sent.filter((c) => c.t1 <= s && c.res === 'ok').length} of 3 worked`, { size: 15 });
    squares(TESTS, (i) => (!sent[i] ? '' : sent[i].t1 > s ? 'wait' : sent[i].res === 'ok' ? 'safe' : 'failed'));
  }
  return q;
}

export function drawStage(p: BreakerStory, t: number, W: number): Drawing {
  const G = places(W), s = p.sim(t), [top, bottom] = VERSIONS.map((r) => drawVersion(p, r, s, G));
  return { h: G.h, s: top.q + bottom.q + drawInside(p, s, G) + top.over + bottom.over };
}

export const axis = (W: number) => ({ x0: W < 560 ? 84 : 96, x1: W - 8 });

/** How many threads are busy in each version, and the state of the breaker. */
export function drawTrace(p: BreakerStory, t: number, W: number): Drawing {
  const { x0, x1 } = axis(W), X = (u: number) => x0 + (x1 - x0) * u / p.end, at = (s: number) => X(p.when(s));
  const s = p.sim(t), full = 34, bottom = 138;
  let q = '';

  if (s >= p.down[0] && p.down[0] < p.length) {
    q += rect(at(p.down[0]), 20, at(Math.min(s, p.down[1])) - at(p.down[0]), bottom - 20, { fill: 'var(--soft)' }) + text(at(p.down[0]) + 4, 15, 'Payment down', { size: 14 });
  }
  p.steps.slice(1).forEach((k) => { q += line(X(k.t), 20, X(k.t), 26, 'var(--sub)', 1.5); });

  for (const r of VERSIONS) {
    const y = r ? 108 : 62, { busy } = p.runs[r];
    q += text(0, y - 17, r ? 'Breaker' : 'No breaker', { size: 14, weight: 650 }) + text(0, y - 1, 'busy threads', { size: 13, color: 'var(--sub)' })
      + line(x0, y - full, x1, y - full, 'var(--rule)', 1, '2 4');
    busy.forEach((e, i) => {
      if (e.t > s || !e.n) return;
      const a = at(e.t), z = at(Math.min(s, busy[i + 1]?.t ?? p.length));
      q += rect(a, y - full * e.n / THREADS, z - a + .4, full * e.n / THREADS, { fill: e.n === THREADS ? 'var(--fail)' : 'var(--wait)' });
    });
    q += line(x0, y, x1, y, 'var(--rule)', 1.2);
  }

  q += text(0, bottom - 6, 'state', { size: 14 });
  const { states } = p.runs[1], heights = { closed: 4, half: 9, open: 16 };
  states.forEach((e, i) => {
    if (e.t > s) return;
    const a = at(e.t), z = at(Math.min(s, states[i + 1]?.t ?? p.length)), h = heights[e.s];
    q += rect(a, bottom - 4 - h, z - a, h, { fill: STATE_COLOR[e.s] });
    if (e.s === 'open' && z - a > 40) q += text(a + 5, bottom - 7, 'open', { size: 13, weight: 650, color: 'var(--on)' });
  });
  return { h: bottom + MARKER_ROOM, s: q + marker(X(t), bottom) };
}
