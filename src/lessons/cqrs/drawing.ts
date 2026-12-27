import { arrowHead, cell, ease, line, marker, MARKER_ROOM, mix, path, rect, tag, text, type Mark } from '../../draw/svg';
import type { Drawing } from '../lesson';
import { bestSellers, builtEvents, ITEMS, left, listedEvents, savedEvents, sold, stockList, VERSIONS, type Ask, type CqrsStory, type Version } from './story';

/** This many or fewer is low. */
const LOW = 3;
/** The answer of the top shop stays for this long. */
const STAYS = 7;
const SERVICES = [['Order', 'mug $48'], ['Payment', 'paid'], ['Shipping', 'sent']];

const during = <T extends { t0: number; t1: number }>(list: T[], t: number) => list.find((x) => t >= x.t0 && t < x.t1);
const part = (e: { t0: number; t1: number }, t: number) => (t - e.t0) / (e.t1 - e.t0);
const building = (p: CqrsStory, t: number) => !!p.build && t >= p.build[0] && t < p.build[1];
const isDown = (p: CqrsStory, t: number) => !!p.down && t >= p.down[0] && t < p.down[1];

/** What there is to say about a version right now. */
function verdict(p: CqrsStory, r: Version, t: number): [Mark, string] | null {
  const said = p.says.findLast((q) => q.r === r && t >= q.t0 && t < q.t1);
  if (said) return said.v;
  if (!r) return null;
  if (p.three) {
    if (p.moves.every((m) => m.t1 <= t)) return ['safe', 'list is up to date'];
    return p.services.some((s) => s.t1 <= t) ? ['wait', 'list is being filled'] : null;
  }
  const behind = savedEvents(p, t) - listedEvents(p, t);
  return behind ? ['wait', `list is ${behind} event${behind > 1 ? 's' : ''} behind`] : ['safe', 'list is up to date'];
}

/** Where everything stands: the copy for changes on the left, the updater, and the answers on the right. */
function places(p: CqrsStory, W: number) {
  const narrow = W < 560, two = p.bad === 'new';
  const leftW = narrow ? Math.min(148, W * .415) : Math.min(330, W * .4), rightW = narrow ? Math.min(124, W * .35) : Math.min(260, W * .31), updaterW = narrow ? 56 : 112;
  const gap = (W - leftW - updaterW - rightW) / 2, boxH = 133, topY = 72, bottomY = topY + boxH + 44;
  return {
    W, narrow, two, leftW, rightW, updaterW, updaterX: leftW + gap, rightX: W - rightW, boxH, topY, bottomY,
    pad: narrow ? 8 : 13, row: (i: number) => 43 + i * 24, h: bottomY + (two ? 2 * boxH + 10 : boxH) + 3,
  };
}
type Places = ReturnType<typeof places>;
/** `s` is the picture, and `over` holds the things that move over it. */
interface Layers { s: string; over: string }

const chip = (x: number, y: number, label: string, fill = 'var(--move)') =>
  tag('g', { opacity: 1 }, rect(x - 20, y - 12, 40, 24, { fill, radius: 4 }) + text(x, y + 5, label, { size: 14.5, weight: 650, color: 'var(--on)', anchor: 'middle' }));
const dot = (x: number, y: number) => tag('circle', { cx: x, cy: y, r: 5, fill: 'var(--move)' });
const frame = ({ narrow, pad }: Places, x: number, y: number, w: number, h: number, title: string, radius = 0) =>
  rect(x + 1, y + 1, w - 2, h - 2, { fill: 'var(--bg)', stroke: 'var(--ink)', width: 2, radius }) + text(x + pad, y + 21, title, { size: narrow ? 14.5 : 16, weight: 650 });

/** The copy that changes: one small bar for each event, or the three services. */
function drawChanges(p: CqrsStory, r: Version, t: number, G: Places, L: Layers) {
  const { narrow, leftW: w, boxH, pad, row } = G, y = r ? G.bottomY : G.topY;
  if (p.three) {
    L.s += frame(G, 0, y, w, boxH, narrow ? '3 services' : 'Three services');
    const scan = r ? undefined : during(p.scans, t), asking = scan ? part(scan, t) * 3 : -1;
    SERVICES.forEach(([name, value], i) => {
      const ry = y + row(i) + 6, down = i === 2 && isDown(p, t);
      if (asking >= i && asking < i + 1) L.s += rect(4, ry - 17, w - 8, 24, { stroke: down ? 'var(--fail)' : 'var(--move)', width: 2.4 });
      L.s += text(pad, ry, name, { size: 14.5 })
        + text(w - pad, ry, down ? 'down' : t >= p.services[i].t1 ? value : '…', { size: 14, anchor: 'end', weight: down ? 650 : 400, color: down ? 'var(--fail)' : 'var(--sub)' });
    });
    return;
  }

  L.s += frame(G, 0, y, w, boxH, r ? 'For changes' : narrow ? 'Everything' : 'For everything');
  if (!narrow) L.s += text(w - pad, y + 20, '1 bar = 1 event', { size: 13.5, anchor: 'end', color: 'var(--sub)' });
  const last = r ? undefined : p.scans.findLast((q) => t >= q.t0), counted = r && building(p, t) ? builtEvents(p, t) : 0;
  const barX = pad + (narrow ? 41 : 52), barW = narrow ? 5 : 8, barGap = narrow ? 3 : 4, saved = savedEvents(p, t);
  ITEMS.forEach((name, i) => {
    const ry = y + row(i) + 5, events = p.ev.filter((e) => e.i === i && e.t1 <= t);
    const scan = last && (last.only == null || last.only === i) && t < last.t1 + STAYS ? last : undefined;
    const reached = scan ? Math.floor(part(scan, t) * scan.ns.length) : -1;
    let allRead = true;
    L.s += text(pad, ry, name, { size: 14.5 });
    events.forEach((e, j) => {
      const k = scan ? scan.ns.indexOf(e.n) : -1, read = k >= 0 && k <= reached;
      if (scan && !read) allRead = false;
      const blue = (scan && read && t < scan.t1) || e.n <= counted;
      L.s += rect(barX + j * (barW + barGap), ry - 12, barW, 14, { fill: blue ? 'var(--move)' : t - e.t1 < 1.4 ? 'var(--safe)' : 'var(--ink)' });
    });
    const checked = p.bounces.some((b) => b.i === i && t >= b.t0 + 1.1 && t < b.t1 + 2.5);
    if ((scan && allRead && events.length) || checked) L.s += text(w - pad, ry, `${(G.two ? sold : left)(p, i, saved)}`, { size: 15, weight: 650, anchor: 'end' });
  });
}

/** The top shop: the answer has to be worked out first. */
function drawAnswer(p: CqrsStory, t: number, G: Places, L: Layers) {
  const { leftW, rightX: x, rightW: w, topY: y, boxH, pad, row } = G, mid = y + boxH / 2, last = p.scans.findLast((q) => t >= q.t0), saved = savedEvents(p, t);
  L.s += line(leftW, mid, x, mid, 'var(--rule)', 1.5, '4 4') + frame(G, x, y, w, boxH, 'Answer', 8);
  let answer: string[] = [];
  if (last && p.three) {
    const u = part(last, t) * 3;
    answer = [u > 1 ? 'mug $48' : '', u > 2 ? 'paid' : '', u >= 3 ? '?' : ''];
    if (u >= 3) L.s += rect(x + 1, y + 1, w - 2, boxH - 2, { stroke: 'var(--fail)', width: 3, radius: 8 });
  } else if (last && t < last.t1) answer = ['reading…'];
  else if (last && t < last.t1 + STAYS) {
    if (last.only != null) answer = [`${ITEMS[last.only]}: ${left(p, last.only, saved)} left`];
    else if (G.two) answer = bestSellers(p, saved).slice(0, 1).map(([name, n]) => `${name}: ${n} sold`);
    else answer = stockList(p, saved).filter(([, n]) => n <= LOW).map(([name, n]) => `${name}: ${n} left`);
  }
  answer.forEach((words, i) => {
    const reading = words === 'reading…';
    L.s += text(x + pad, y + row(i) + 6, words, { size: 15, weight: reading ? 400 : 650, color: reading ? 'var(--sub)' : words === '?' ? 'var(--fail)' : 'var(--ink)' });
  });
  if (during(p.scans, t)) L.over += dot(mix(leftW + 6, x - 6, t * 1.4 % 1), mid);
}

/** The bottom shop: the updater, and the lists that are ready for questions. */
function drawLists(p: CqrsStory, t: number, G: Places, L: Layers) {
  const { narrow, two, leftW, updaterX, updaterW, rightX: x, rightW: w, bottomY: y, boxH, pad, row } = G;
  const mid = y + boxH / 2, updaterMid = updaterX + updaterW / 2, listed = listedEvents(p, t), busy = building(p, t), crashed = !p.three && isDown(p, t);
  L.s += line(leftW, mid, updaterX, mid, 'var(--sub)', 1.6) + arrowHead(updaterX - 1, mid, 1, 0, 'var(--sub)', true, 8)
    + line(updaterX + updaterW, mid, x, mid, 'var(--sub)', 1.6) + arrowHead(x - 1, mid, 1, 0, 'var(--sub)', true, 8);

  L.s += rect(updaterX + 1, mid - 33, updaterW - 2, 66, { fill: 'var(--bg)', stroke: crashed ? 'var(--fail)' : 'var(--ink)', width: crashed ? 3 : 2, radius: 8 })
    + text(updaterMid, mid - 13, 'Updater', { size: narrow ? 13 : 16, weight: 650, anchor: 'middle' });
  const state = (a: string, b: string, size: number) =>
    text(updaterMid, mid + 8, a, { size: 13.5, anchor: 'middle', color: 'var(--sub)' }) + text(updaterMid, mid + 25, b, { size, anchor: 'middle', color: 'var(--sub)' });
  if (crashed) L.s += text(updaterMid, mid + 8, 'crashed', { size: narrow ? 13 : 14, weight: 650, anchor: 'middle', color: 'var(--fail)' });
  else if (p.three) L.s += state('heard', `${p.moves.filter((m) => m.m1 <= t).length} of 3`, 14);
  else if (busy) L.s += state(narrow ? 'reads' : 'reading', `${builtEvents(p, t)} of 15`, 13.5);
  else L.s += state(narrow ? 'done' : 'last event', narrow ? `to ${listed}` : `done: ${listed}`, 14);

  /** The rows of a question that is asked right now get a frame. */
  const list = (ly: number, title: string, rows: [string, number?][], ask: Ask | undefined, stock = false) => {
    L.s += frame(G, x, ly, w, boxH, title);
    rows.forEach(([name, n], i) => {
      const ry = ly + row(i) + 5;
      if (ask?.rows.includes(i)) L.s += rect(x + 4, ry - 17, w - 8, 24, { stroke: ask.old ? 'var(--fail)' : 'var(--move)', width: 2.6 });
      L.s += text(x + pad, ry, name, { size: 14.5 });
      if (n == null) return;
      L.s += text(x + w * (stock ? .62 : .8), ry, `${n}`, { size: 15, weight: 650, anchor: 'end' });
      if (stock && n <= LOW) L.s += text(x + w - pad, ry, 'low', { size: 13.5, anchor: 'end', color: 'var(--sub)' });
    });
  };
  const ask = during(p.asks, t), secondY = y + boxH + 10;
  if (p.three) list(y, 'Order 72', SERVICES.map(([, value], i) => [p.moves.some((m) => m.i === i && m.t1 <= t) ? value : '…']), ask);
  else list(y, 'Stock list', stockList(p, listed), two ? undefined : ask, true);
  if (two) {
    const ly = secondY + boxH / 2;
    L.s += rect(x + 1, secondY + 1, w - 2, boxH - 2, { stroke: 'var(--rule)', width: 1.4, dash: '4 4' });
    if (t >= p.build![0]) {
      list(secondY, 'Best sellers', bestSellers(p, builtEvents(p, t)), ask);
      L.s += path(`M${updaterMid} ${mid + 33}V${ly - 6}a6 6 0 0 0 6 6H${x - 1}`, 'var(--sub)', 1.6) + arrowHead(x - 1, ly, 1, 0, 'var(--sub)', true, 8);
    }
    if (busy) {
      const f = t * 1.2 % 1;
      L.over += dot(mix(updaterMid + 6, x - 8, f), ly) + dot(mix(leftW + 5, updaterX - 5, f), mid);
    }
  }

  const done = p.moves.findLast((m) => m.t1 <= t);
  if (done && t - done.t1 < 1.2) L.s += rect(x - 3, y - 3, w + 6, boxH + 6, { stroke: 'var(--safe)', width: 3, opacity: 1 - (t - done.t1) / 1.2 });
  for (const m of p.moves) {
    if (t < m.t0 || t >= m.t1) continue;
    if (t < m.m0) {
      const u = ease((t - m.t0) / (m.m0 - m.t0));
      L.over += chip(mix(leftW - 24, updaterMid, u), mix(y + row(m.i), mid + 4, u), m.label);
    } else if (t < m.m1) L.over += chip(updaterMid, mid + 4, m.label);
    else {
      const u = ease((t - m.m1) / (m.t1 - m.m1)), cx = mix(updaterMid, x + 24, u);
      L.over += chip(cx, mid + 4, m.label);
      if (two) L.over += chip(cx, mix(mid + 4, secondY + boxH / 2, u), m.label);
    }
  }
}

export function drawStage(p: CqrsStory, t: number, W: number): Drawing {
  const G = places(p, W), { narrow, leftW, topY, bottomY, row } = G, L: Layers = { s: '', over: '' };

  const news = p.shop.findLast((x) => x.t <= t);
  L.s += rect(0, 0, W, 34, { fill: 'var(--soft)' }) + text(12, 22, narrow ? 'Shop:' : 'In the shop:', { size: 15, color: 'var(--sub)' })
    + text(narrow ? 56 : 102, 22, news ? news.s : 'quiet right now', { size: narrow ? 15 : 16, weight: news ? 650 : 400 });

  const headings = p.three ? (narrow ? ['Ask all 3', 'With a list'] : ['Ask every service', 'Read one list (CQRS)']) : ['One copy', narrow ? 'Two copies' : 'Two copies (CQRS)'];
  for (const r of VERSIONS) {
    const y = r ? bottomY : topY, v = verdict(p, r, t);
    L.s += text(0, y - 11, headings[r], { size: 17, weight: 650 });
    if (v) L.s += text(W - 28, y - 11, v[1], { size: 15, anchor: 'end' }) + cell(W - 21, y - 26, v[0], 20, 20);
    drawChanges(p, r, t, G, L);
  }
  drawAnswer(p, t, G, L);
  drawLists(p, t, G, L);

  // Sales come down from the shop. A refused one has to go back.
  const drop = (i: number, u: number, label: string, fill?: string) => {
    for (const y of [topY, bottomY]) L.over += chip(mix(150, leftW - 26, u), mix(24, y + row(i), u), label, fill);
  };
  for (const e of p.ev) if (e.t0 > 0 && t >= e.t0 && t < e.t1) drop(e.i, ease(part(e, t)), `−${-e.amt}`);
  for (const b of p.bounces) {
    if (t < b.t0 || t >= b.t1) continue;
    const u = part(b, t);
    if (u < .42) drop(b.i, ease(u / .42), '−1');
    else drop(b.i, u < .58 ? 1 : ease((1 - u) / .42), '−1', 'var(--fail)');
  }
  for (const s of p.services) if (t >= s.t0 && t < s.t1) drop(s.i, ease(part(s, t)), '72');
  return { h: G.h, s: L.s + L.over };
}

export const axis = (W: number) => ({ x0: W < 560 ? 72 : 84, x1: W - 8 });

/** When a change is saved, and when the list knows about it. */
export function drawTrace(p: CqrsStory, t: number, W: number): Drawing {
  const { x0, x1 } = axis(W), X = (u: number) => x0 + (x1 - x0) * u / p.end;
  const names = ['Changes', 'List', ...(p.build ? ['New list'] : [])], ys = [50, 82, 114], bottom = ys[names.length - 1] + 16;
  let s = '';
  const bar = (from: number, to: number, y: number, color: string) => {
    if (t > from) s += rect(X(from), y - 7.5, Math.max(.5, X(Math.min(t, to)) - X(from)), 15, { fill: color });
  };

  if (p.down && t >= p.down[0]) {
    s += rect(X(p.down[0]), 22, X(Math.min(t, p.down[1])) - X(p.down[0]), bottom - 22, { fill: 'var(--soft)' })
      + text(X(p.down[0]) + 4, 16, p.three ? 'Shipping down' : 'updater down', { size: 14 });
  }
  p.steps.slice(1).forEach((k) => { s += line(X(k.t), 22, X(k.t), 28, 'var(--sub)', 1.5); });
  names.forEach((name, i) => { s += text(0, ys[i] + 5, name, { size: 14, weight: 650 }) + line(x0, ys[i], x1, ys[i], 'var(--rule)', 1.2); });

  const saved = p.three ? p.services.map((q) => q.t1) : p.ev.filter((e) => e.t0 > 0).map((e) => e.t1), listed = p.moves.map((m) => m.t1);
  const start = p.three ? saved[0] : 0;
  bar(start, p.end, ys[0], 'var(--safe)');
  // The list is behind from a saved change until the updater has handled it.
  const cuts = [...new Set([start, ...saved, ...listed, p.end])].filter((x) => x >= start).sort((a, b) => a - b);
  cuts.slice(0, -1).forEach((a, i) => {
    const color = saved.filter((x) => x <= a).length > listed.filter((x) => x <= a).length ? 'var(--wait)' : 'var(--safe)';
    bar(a, cuts[i + 1], ys[1], color);
    if (p.build && a >= p.build[1] - 1e-9) bar(a, cuts[i + 1], ys[2], color);
  });
  if (p.build) {
    const [from, to] = p.build;
    bar(from, to, ys[2], 'var(--move)');
    bar(to, cuts.find((c) => c > to) ?? p.end, ys[2], 'var(--safe)');
  }

  saved.forEach((a, i) => {
    if (t < a) return;
    const xa = X(a), y0 = ys[0] + 9, y1 = ys[1] - 9;
    s += line(xa, ys[0] - 9, xa, y0, 'var(--ink)', 2.2);
    if (listed[i] == null || t < listed[i]) return;
    const xb = X(listed[i]), d = Math.hypot(xb - xa, y1 - y0);
    s += line(xa, y0, xb, y1, 'var(--ink)', 1.6) + arrowHead(xb, y1, (xb - xa) / d, (y1 - y0) / d, 'var(--ink)', true, 7);
  });
  for (const a of p.asks) {
    if (t < a.t0) continue;
    const x = X(a.t0 + .5), y = ys[names.length - 1];
    s += tag('circle', { cx: x, cy: y, r: 9, fill: a.old ? 'var(--fail)' : 'var(--ink)', stroke: 'var(--bg)', 'stroke-width': 1.5 })
      + text(x, y + 4.8, '?', { size: 13.5, weight: 650, anchor: 'middle', color: a.old ? 'var(--on)' : 'var(--bg)' });
  }
  return { h: bottom + MARKER_ROOM, s: s + marker(X(t), bottom) };
}
