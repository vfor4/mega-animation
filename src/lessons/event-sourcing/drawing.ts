import { cell, clamp, ease, line, marker, MARKER_ROOM, mix, path, rect, tag, text, type Mark as Sign } from '../../draw/svg';
import type { Drawing } from '../lesson';
import { latest } from '../time';
import { count, EVENTS_OF_YEARS, saved, SNAPSHOT, VERSIONS, type EventsStory, type Mark, type ShopEvent, type Version } from './story';

const has = (p: EventsStory, k: Mark, t: number) => p.marks.some((m) => m.k === k && t >= m.t0 && t < m.t1);

/** A change: +1 or −1. */
const change = (v: number) => (v < 0 ? `−${-v}` : `+${v}`);
/** The same inside a sum. */
const term = (v: number, first: boolean) => (first ? `${v}` : v < 0 ? ` − ${-v}` : ` + ${v}`);
const thousands = (v: number) => v.toLocaleString('en-US');

/** What does this version say about the count right now? */
function verdict(p: EventsStory, r: Version, t: number): [Sign, string] | null {
  if (p.bad === 'many') {
    const [one, all, short] = p.reads, says: [Sign, string] = ['safe', 'says 37'], replaying: [Sign, string] = ['wait', 'replaying…'];
    if (!r) return t >= one.t1 ? says : null;
    if (t < all.t1) return t >= all.t0 ? replaying : null;
    return t >= short.t0 && t < short.t1 ? replaying : says;
  }
  if (p.bad === 'race') {
    if (r) return has(p, 'right', t) ? ['safe', '1 sold, 1 told “sold out”'] : null;
    return has(p, 'oversold', t) ? ['failed', '2 sold, only 1 existed'] : null;
  }
  if (p.bad === 'wrong' && has(p, 'shelf', t)) {
    if (r) return has(p, 'fixed', t) ? ['safe', 'says 8, and why'] : has(p, 'twins', t) ? ['wait', 'says 7, mistake found'] : ['wait', 'says 7, the shelf has 8'];
    return has(p, 'typed', t) ? ['safe', 'says 8, but not why'] : has(p, 'blind', t) ? ['failed', 'says 7, no way to know why'] : ['wait', 'says 7, the shelf has 8'];
  }
  const events = saved(p, t);
  if (r) return events.length ? ['safe', `says ${count(events)}`] : null;
  return latest(p.table, t) !== p.table[0] ? ['safe', `says ${latest(p.table, t)!.v}`] : null;
}

/** Where everything stands, from top to bottom: the shop, the table, the events, their sum, and the count. */
function places(p: EventsStory, W: number) {
  const narrow = W < 560, many = p.bad === 'many', race = p.bad === 'race';
  const cols = narrow ? 4 : 8, gap = narrow ? 6 : 8, cardW = (W - (cols - 1) * gap) / cols, cardH = 78, rows = many ? 1 : narrow ? 2 : 1;
  const tableY = 70, tableH = race ? 66 : 58, eventsY = tableY + tableH + 48, eventsH = many ? 66 : rows * cardH + (rows - 1) * gap;
  const sumY = eventsY + eventsH + 26, countY = sumY + (many ? 8 : 14), countH = race ? 66 : 62;
  const boxW = race ? (narrow ? 96 : 190) : narrow ? 150 : 220;
  return {
    W, narrow, many, race, cardW, cardH, tableY, tableH, eventsY, sumY, countY, countH, boxW, h: countY + countH + 3,
    /** The middle of the number in the table, and the corner of the card of event i. */
    numberX: boxW * .62, cardX: (i: number) => (i % cols) * (cardW + gap), cardY: (i: number) => eventsY + Math.floor(i / cols) * (cardH + gap),
  };
}
type Places = ReturnType<typeof places>;
/** `s` is the picture, and `over` holds the things that move over it. */
interface Layers { s: string; over: string }

const chip = (x: number, y: number, label: string, fill = 'var(--move)') =>
  tag('g', { opacity: 1 }, rect(x - 22, y - 13, 44, 26, { fill, radius: 4 }) + text(x, y + 5.5, label, { size: 15, weight: 650, color: 'var(--on)', anchor: 'middle' }));

function card(x: number, y: number, w: number, h: number, e: ShopEvent, o: { opacity: number; stroke: string; width: number }) {
  const small = w < 94;
  return tag('g', { opacity: o.opacity },
    rect(x + 1, y + 1, w - 2, h - 2, { fill: 'var(--bg)', stroke: o.stroke, width: o.width })
    + text(x + 9, y + 20, e.type, { size: small && e.type.length > 8 ? 13 : 14.5, weight: 650 })
    + text(x + w - 8, y + 20, small && e.type.length > 7 ? '' : `${e.n}`, { size: 13, anchor: 'end', color: 'var(--sub)' })
    + text(x + 9, y + 46, change(e.amt), { size: 21, weight: 650 }) + text(x + 9, y + 66, e.ref, { size: 13, color: 'var(--sub)' }));
}

const box = (x: number, y: number, w: number, h: number, title: string, a: string, b = '', o: { stroke?: string; width?: number; size?: number } = {}) =>
  rect(x + 1, y + 1, w - 2, h - 2, { fill: 'var(--bg)', stroke: o.stroke || 'var(--ink)', width: o.width || 2, radius: 8 })
  + text(x + 11, y + 21, title, { size: o.size || 15, weight: 650 }) + text(x + 11, y + 39, a, { size: 13.5, color: 'var(--sub)' })
  + (b ? text(x + 11, y + 55, b, { size: 13.5, color: 'var(--sub)' }) : '');

/** The plain table: one number that is overwritten. */
function drawTable(p: EventsStory, t: number, G: Places, L: Layers) {
  const { narrow, race, tableY: y, tableH: h, boxW: w, numberX: x } = G, looking = p.look != null;
  const now = latest(p.table, t)!, i = p.table.indexOf(now), before = p.table[i - 1];
  L.s += rect(1, y + 1, w - 2, h - 2, { fill: 'var(--bg)', stroke: has(p, 'blind', t) && !has(p, 'typed', t) ? 'var(--fail)' : 'var(--ink)', width: 2 })
    + text(11, y + 20, 'item', { size: 13, color: 'var(--sub)' }) + text(x, y + 20, narrow && race ? 'left' : 'in stock', { size: 13, color: 'var(--sub)' })
    + text(11, y + 45, 'mug', { size: 17 }) + line(x - 10, y + 1, x - 10, y + h - 1, 'var(--rule)', 1.2);
  if (looking) L.s += text(x, y + 46, '?', { size: 22, weight: 650, color: 'var(--sub)' });
  else if (i > 0 || p.started) L.s += text(x, y + 46, `${now.v}`, { size: 22, weight: 650 });
  else L.s += text(x, y + 45, 'none yet', { size: 14, color: 'var(--sub)' });

  const age = t - now.t;
  if (i > 0 && age < 1) L.s += rect(-3, y - 3, w + 6, h + 6, { stroke: 'var(--safe)', width: 3, opacity: 1 - age });
  if (!looking && !race && i > (p.started ? 0 : 1) && age < 3) {
    // The old number drifts away.
    const u = age / 3, ox = w + 14 + u * 26, old = `${before.v}`;
    L.s += tag('g', { opacity: clamp(3 * (1 - u)) },
      text(ox, y + 38, old, { size: 20, weight: 650, color: 'var(--sub)' }) + line(ox - 3, y + 31, ox + old.length * 12 + 3, y + 31, 'var(--fail)', 2.4)
      + text(ox + 34, y + 37, 'overwritten', { size: 14, color: 'var(--sub)' }));
  }
  if (looking) L.s += text(w + 14, y + 37, narrow ? 'past counts are gone' : 'past counts are gone, so it can’t say', { size: 15, color: 'var(--sub)' });
}

/** Thousands of events, drawn as a dense strip, and how many of them were read. */
function drawStrip(p: EventsStory, t: number, G: Places, L: Layers) {
  const { W, narrow, eventsY: y, countY, countH, boxW } = G, lines = Math.floor(W / 3.4), X = (e: number) => W * e / EVENTS_OF_YEARS;
  const read = p.reads.filter((x) => x.r === 1 && t >= x.t0).at(-1), running = read && t < read.t1;
  const at = read ? mix(read.from, read.to, clamp((t - read.t0) / (read.t1 - read.t0))) : 0;
  let rest = '', done = '';
  for (let i = 0; i < lines; i++) {
    const e = (i + .5) / lines * EVENTS_OF_YEARS, d = `M${X(e).toFixed(1)} ${y + 16}v34`;
    if (read && e >= read.from && e <= at) done += d;
    else rest += d;
  }
  const snapshot = has(p, 'snap', t);
  L.s += path(rest || 'M0 0', 'var(--rule)', 1.6) + path(done || 'M0 0', running ? 'var(--move)' : 'var(--ink)', 1.6)
    + text(0, y + 9, 'event 1', { size: 13.5, color: 'var(--sub)' }) + (snapshot ? '' : text(W, y + 9, 'event 9,400', { size: 13.5, color: 'var(--sub)', anchor: 'end' }));
  if (snapshot) L.s += line(X(SNAPSHOT), y + 14, X(SNAPSHOT), y + 54, 'var(--safe)', 3) + text(X(SNAPSHOT) + 5, y + 9, 'snapshot after 9,000: 41', { size: 14, weight: 650, anchor: 'end' });
  if (running) L.over += line(X(at), y + 10, X(at), y + 56, 'var(--move)', 3);

  L.s += box(0, countY, narrow ? W * .48 : boxW, countH, read && !running ? 'Count: 37' : 'Count: ?', read ? (running ? 'replaying…' : 'worked out') : 'not worked out yet', '', { size: 17 })
    + box(narrow ? W * .52 : boxW + 14, countY, narrow ? W * .48 : boxW + 20, countH, `${thousands(read ? Math.round(at - read.from) : 0)} events read`,
      read && read.from ? 'starting at the snapshot' : 'starting at event 1', '', { size: narrow ? 15 : 17, stroke: running ? 'var(--move)' : 'var(--ink)' });
}

/** The events, a row of cards that only grows, and the count that is added up from them. */
function drawEvents(p: EventsStory, t: number, G: Places, L: Layers) {
  const { narrow, race, cardW: w, cardH: h, cardX, cardY, sumY, countY: y, countH, boxW } = G, { look } = p, events = saved(p, t);
  for (let i = 0; i < 8; i++) if (!events[i]) L.s += rect(cardX(i) + 1, cardY(i) + 1, w - 2, h - 2, { stroke: 'var(--rule)', width: 1.2, dash: '4 4' });

  const replay = p.reads.find((x) => t >= x.t0 && t < x.t1), twins = has(p, 'twins', t) && !has(p, 'look', t);
  const read = replay ? Math.min(replay.to, replay.from + Math.floor((t - replay.t0) / (replay.t1 - replay.t0) * (replay.to - replay.from + 1))) : null;
  events.forEach((e, i) => {
    const twin = twins && (e.n === 3 || e.n === 4), now = read === e.n;
    L.s += card(cardX(i), cardY(i), w, h, e, {
      opacity: look != null && e.n > look ? .22 : read && e.n > read ? .45 : 1,
      stroke: now ? 'var(--move)' : twin ? 'var(--fail)' : 'var(--ink)', width: now || twin ? 3 : 1.6,
    });
    if (t - e.t1 < 1 && e.t1 > 0) L.s += rect(cardX(i) - 3, cardY(i) - 3, w + 6, h + 6, { stroke: 'var(--safe)', width: 3, opacity: 1 - (t - e.t1) });
  });

  const added = events.slice(0, look ?? read ?? events.length), any = added.length > 0;
  if (any) {
    L.s += text(0, sumY, `${added.map((e, i) => term(e.amt, !i)).join('')} = <tspan font-weight="650" fill="var(--ink)">${count(added)}</tspan>`, { size: narrow ? 15 : 16, color: 'var(--sub)' });
  }
  const short = race && narrow, busy = read || look != null;
  const label = look != null ? `${short ? 'Event' : 'After event'} ${look}` : read ? (short ? 'Replay…' : 'Replaying…') : 'Count now';
  L.s += rect(1, y + 1, boxW - 2, countH - 2, { fill: 'var(--bg)', stroke: busy ? 'var(--move)' : 'var(--ink)', width: busy ? 3 : 2, radius: 8 })
    + text(11, y + 20, label, { size: 14, color: 'var(--sub)' }) + text(11, y + 48, any ? `${count(added)}` : 'none yet', { size: any ? 25 : 14, weight: any ? 650 : 400 })
    + (race ? '' : text(boxW - 12, y + 46, 'not stored', { size: 13.5, anchor: 'end', color: 'var(--sub)' }));
}

/** Changes on their way from the shop into both versions, and from there to the services that listen. */
function drawChanges(p: EventsStory, t: number, G: Places, L: Layers) {
  const { W, narrow, cardW, cardH, cardX, cardY, tableY, numberX, countY: y, countH, boxW } = G;
  for (const e of p.ev) {
    if (t < e.t0 || t >= e.t1) continue;
    const u = ease(clamp((t - e.t0) / (e.t1 - e.t0))), i = e.n - 1;
    L.over += chip(mix(150, cardX(i) + cardW / 2, u), mix(e.type === 'Corrected' ? y + 20 : 30, cardY(i) + cardH / 2, u), change(e.amt));
  }
  const i = p.table.findIndex((x) => x.t0 <= t && x.t > t);
  if (i > 0) {
    const row = p.table[i], u = ease(clamp((t - row.t0) / (row.t - row.t0)));
    L.over += chip(mix(150, numberX + 14, u), mix(24, tableY + 38, u), has(p, 'fixed', t) ? '= 8' : change(row.v - p.table[i - 1].v));
  }

  const w = narrow ? W - boxW - 12 : Math.min(230, W - boxW - 20), x = W - w, heard = p.msgs.filter((m) => m.t1 <= t).length;
  L.s += rect(x + 1, y + 1, w - 2, countH - 2, { fill: 'var(--soft)', stroke: has(p, 'others', t) ? 'var(--ink)' : 'var(--soft)', width: 3, radius: 8 })
    + text(x + 12, y + 25, 'Other services', { size: 15, weight: 650 }) + text(x + 12, y + 46, `heard ${heard} event${heard === 1 ? '' : 's'}`, { size: 14, color: 'var(--sub)' });
  p.msgs.forEach((m, k) => {
    if (t < m.t0 || t >= m.t1) return;
    const u = ease((t - m.t0) / (m.t1 - m.t0)), a = cardX(k) + cardW / 2, b = cardY(k) + cardH, tx = mix(a, x + w - 34, u), ty = mix(b, y + 24, u);
    L.over += line(a, b, tx, ty, 'var(--move)', 1.8) + chip(tx, ty, change(p.ev[k].amt));
  });
}

/** Two sales that work at the same time, in both versions. */
function drawSales(p: EventsStory, t: number, G: Places, L: Layers) {
  const { W, narrow, cardW, cardH, cardX, cardY, tableY, tableH, numberX, countY, countH, boxW } = G;
  const gap = narrow ? 6 : 12, w = (W - boxW - 2 * gap) / 2, X = (k: number) => boxW + gap + k * (w + gap);
  for (const r of VERSIONS) {
    for (const k of [0, 1]) {
      const now = p.sales.findLast((s) => s.r === r && s.k === k && s.t <= t), refused = now?.words[0].startsWith('refused');
      L.s += box(X(k), r ? countY : tableY, w, r ? countH : tableH, `Sale ${'AB'[k]}`, now?.words[0] ?? '', now?.words[1], { stroke: refused ? 'var(--fail)' : 'var(--ink)', width: refused ? 3 : 2 });
    }
  }
  for (const m of p.moves) {
    if (t < m.t0 || t >= m.t1) continue;
    const u = (t - m.t0) / (m.t1 - m.t0), from = X(m.k) + w / 2;
    if (!m.r) {
      L.over += chip(mix(from, numberX + 12, ease(u)), mix(tableY + 20, tableY + 38, u), '= 0');
      continue;
    }
    // Both go for the place of event 8. The refused one has to turn back.
    const tx = cardX(7) + cardW / 2, ty = cardY(7) + cardH / 2 + (m.refused ? 10 : 0);
    const way = m.refused ? (u < .5 ? ease(u * 2) : ease(2 - 2 * u)) : ease(u);
    L.over += chip(mix(from, tx, way), mix(countY + 14, ty, way), '−1', m.refused && u >= .5 ? 'var(--fail)' : 'var(--move)');
  }
}

export function drawStage(p: EventsStory, t: number, W: number): Drawing {
  const G = places(p, W), { narrow } = G, L: Layers = { s: '', over: '' };

  const news = latest(p.shop, t);
  L.s += rect(0, 0, W, 34, { fill: 'var(--soft)' }) + text(12, 22, narrow ? 'Shop:' : 'In the shop:', { size: 15, color: 'var(--sub)' })
    + (news ? text(narrow ? 56 : 102, 22, news.s, { size: 16, weight: 650 }) : '');
  for (const r of VERSIONS) {
    const y = r ? G.eventsY : G.tableY, v = verdict(p, r, t);
    L.s += text(0, y - 11, r ? 'With events' : 'A plain table', { size: 17, weight: 650 });
    if (v && p.look == null) L.s += text(W - 28, y - 11, v[1], { size: 15, anchor: 'end' }) + cell(W - 21, y - 26, v[0], 20, 20);
  }

  drawTable(p, t, G, L);
  if (G.many) drawStrip(p, t, G, L);
  else {
    drawEvents(p, t, G, L);
    (G.race ? drawSales : drawChanges)(p, t, G, L);
  }
  return { h: G.h, s: L.s + L.over };
}

export const axis = (W: number) => ({ x0: W < 560 ? 72 : 84, x1: W - 8 });

/** The counts that each version can still tell you. The table knows only the present. */
export function drawTrace(p: EventsStory, t: number, W: number): Drawing {
  const { x0, x1 } = axis(W), X = (u: number) => x0 + (x1 - x0) * u / p.end, narrow = W < 560, many = p.bad === 'many', bottom = 122;
  const height = (v: number) => Math.max(v ? 2 : 0, 32 * v / 10);
  let s = '';
  p.steps.slice(1).forEach((k) => { s += line(X(k.t), 20, X(k.t), 26, 'var(--sub)', 1.5); });

  for (const r of VERSIONS) {
    const y = r ? 112 : 62;
    s += text(0, y - 15, r ? 'Events' : 'Table', { size: 14, weight: 650 }) + text(0, y + 1, many ? 'reading' : 'count', { size: 13, color: 'var(--sub)' })
      + line(x0, y, x1, y, 'var(--rule)', 1.2);

    if (many) {
      // How long each version reads.
      for (const q of p.reads) {
        if (q.r !== r || t < q.t0) continue;
        const a = X(q.t0), z = X(Math.min(t, q.t1));
        s += rect(a, y - 20, Math.max(2, z - a), 20, { fill: t < q.t1 ? 'var(--move)' : 'var(--wait)' });
        if (t >= q.t1) s += text(z + 6, y - 5, r ? thousands(q.to - q.from) + (narrow ? '' : ' events') : '1 row', { size: 14, halo: true });
      }
    } else if (r) {
      const moments = [...new Set([0, ...p.ev.map((e) => e.t1).filter((u) => u > 0 && u <= t)])];
      moments.forEach((a, i) => {
        const events = saved(p, a + 1e-9), v = count(events);
        if (v) s += rect(X(a), y - height(v), X(moments[i + 1] ?? t) - X(a) + .3, height(v), { fill: p.look === events.length ? 'var(--move)' : 'var(--safe)' });
      });
    } else {
      const { v } = latest(p.table, t)!, x = X(t);
      if (v) s += rect(x - 9, y - height(v), 9, height(v), { fill: 'var(--safe)' });
      if (x - x0 > (narrow ? 90 : 150)) s += text(x0 + 6, y - 9, narrow ? 'past: gone' : 'past counts are gone', { size: 14, color: 'var(--sub)' });
    }
  }
  return { h: bottom + MARKER_ROOM, s: s + marker(X(t), bottom) };
}
