import { clamp, cross, ease, line, marker, MARKER_ROOM, mix, path, rect, stepMarks, tag, text } from '../../draw/svg';
import type { Drawing } from '../lesson';
import { axis, box, hiddenBox, Layers, place, shopNews, type Point } from './parts';
import { changes, currentTry, GO, held, HIDDEN, inQueue, waiting, type Worker } from './simulation';
import type { QueueStory } from './story';
import { drawTopic, drawTopicTrace } from './topic';

export { axis };

/** The queue has room for this many messages. */
const SLOTS = 12;

/** Where everything stands, from top to bottom: Order, the queue, the workers, and sometimes a log. */
function places(p: QueueStory, W: number) {
  const narrow = W < 560, log = p.bad === 'log', pad = narrow ? 10 : 14, gap = narrow ? 4 : 6;
  const queueW = W - (log ? (narrow ? 18 : 26) : 0), slotW = Math.min(46, (queueW - 2 * pad - (SLOTS - 1) * gap) / SLOTS);
  const queueY = 126, queueH = 78, workerY = queueY + queueH + (log ? 34 : 52), workerH = log ? 58 : 84, workerGap = narrow ? 8 : 16, workerW = (W - 2 * workerGap) / 3, logY = workerY + workerH + 46;
  return {
    W, narrow, log, pad, queueW, slotW, orderY: 46, orderH: 62, orderW: narrow ? 136 : 190, queueY, queueH, workerY, workerH, workerW, logY, inside: narrow ? 9 : 13,
    h: log ? logY + queueH + 66 : workerY + workerH + 3, workerX: (i: number) => i * (workerW + workerGap), slot: (i: number) => pad + i * (slotW + gap) + slotW / 2, slotY: queueY + 52,
  };
}
type Places = ReturnType<typeof places>;

const lane = ({ queueW, queueH, pad }: Places, y: number, title: string, right: string) =>
  rect(1, y + 1, queueW - 2, queueH - 2, { fill: 'var(--bg)', stroke: 'var(--ink)', width: 2 }) + text(pad, y + 23, title, { size: 16, weight: 650 })
  + text(queueW - pad, y + 22, right, { size: 14, anchor: 'end', color: 'var(--sub)' });

function drawQueue(p: QueueStory, s: number, G: Places, L: Layers) {
  const { narrow, pad, queueW, slotW, orderW, orderY, orderH, queueY, slot, slotY } = G;
  const wait = waiting(p, s), hidden = p.messages.filter((m) => inQueue(m, s) && currentTry(m, s)).length;
  L.s += lane(G, queueY, 'Queue', `${wait} waiting${hidden ? `, ${hidden} hidden` : ''}`);
  if (!wait && !hidden) L.s += text(pad, slotY + 5, s > 1 && p.messages.some((m) => m.out <= s) ? 'empty again' : 'empty', { size: 15, color: 'var(--sub)' });

  for (const m of p.messages) {
    const x = slot(place(p.messages, m, s)), y = currentTry(m, s);
    if (s >= m.t0 && s < m.t1) {
      const start = orderW + slotW / 2 + 4, down = Math.max(x, start), mid = orderY + orderH / 2;
      L.move([[start, mid], [down, mid], [down, slotY], [x, slotY]], (s - m.t0) / .6, slotW, m.id, 'var(--move)');
    }
    if (!inQueue(m, s)) continue;
    L.s += y ? hiddenBox(x, slotY, slotW, m.id) : box(x, slotY, slotW, m.id, 'var(--wait)');
    if (y?.res === 'crash') {
      const tx = slot(4) - slotW / 2, w = narrow ? Math.min(120, queueW - pad - tx) : 190;
      L.s += text(tx, slotY - 3, `timer for ${m.id}`, { size: 14 }) + rect(tx, slotY + 5, w, 9, { fill: 'var(--soft)' }) + rect(tx, slotY + 5, w * (1 - (s - y.t0) / HIDDEN), 9, { fill: 'var(--wait)' });
    }
  }
}

function drawWorker(p: QueueStory, w: Worker, s: number, G: Places, L: Layers) {
  const { narrow, log, inside, slotW, slot, slotY, workerY: y, workerH: h } = G, early = s < w.a;
  if (early && p.bad !== 'rush' && p.bad !== 'normal') return;
  const x = G.workerX(w.i), boxW = log ? (narrow ? 170 : 230) : G.workerW;
  if (early && p.bad === 'rush') {
    L.s += rect(x + 1, y + 1, boxW - 2, h - 2, { stroke: 'var(--rule)', width: 1.3, dash: '4 4', radius: 8 });
    return;
  }

  const now = held(p, w.i, s), working = now && s < now.y.t1, crashed = s >= w.down, failed = now?.y.res === 'fail' && s >= now.y.t1 - .05, trouble = crashed || failed;
  let state = 'free';
  if (crashed) state = 'crashed';
  else if (early) state = 'busy elsewhere';
  else if (failed) state = 'failed';
  else if (working) state = narrow || log ? 'working' : 'sending an email';
  else if (now) state = 'says “done”';
  L.s += rect(x + 1, y + 1, boxW - 2, h - 2, { fill: 'var(--bg)', stroke: trouble ? 'var(--fail)' : 'var(--ink)', width: trouble ? 3 : 2, radius: 8 })
    + text(x + inside, y + 23, log ? 'Email worker' : `Worker ${w.i + 1}`, { size: narrow ? 15 : 16, weight: 650 })
    + text(x + inside, y + (log ? 44 : 43), state, { size: 14, weight: trouble ? 650 : 400, color: trouble ? 'var(--fail)' : 'var(--sub)' });
  if (working) {
    L.s += box(x + boxW - slotW / 2 - (narrow ? 7 : 12), y + (log ? 29 : 24), slotW, now.m.id, 'var(--ink)', { ink: 'var(--bg)' });
    const full = boxW - 2 * inside, needed = now.y.res === 'crash' ? 1.8 : now.y.t1 - now.y.a;
    if (!log) L.s += rect(x + inside, y + 60, full, 8, { fill: 'var(--soft)' }) + rect(x + inside, y + 60, full * (s - now.y.a) / needed, 8, { fill: 'var(--ink)' });
  }
  if (crashed) L.s += cross(x + boxW - 20, y + 24, 'var(--fail)', 6);

  for (const m of p.messages) for (const e of m.tries) {
    if (e.w !== w.i) continue;
    const a: Point = [slot(place(p.messages, m, s)), slotY + 18], b: Point = [x + boxW / 2, y - 14];
    if (s >= e.t0 && s < e.a) {
      L.over += line(...a, ...b, 'var(--move)', 1.6);
      L.move([a, b], (s - e.t0) / GO, slotW, m.id, 'var(--move)');
    }
    if (e.res !== 'crash' && s >= e.t1 && s < e.back) {
      const color = e.res === 'done' ? 'var(--safe)' : 'var(--fail)';
      L.over += line(...b, ...a, color, 1.6, '5 4');
      L.move([b, a], (s - e.t1) / GO, slotW, null, color);
    }
  }
}

/** Messages that keep failing are set aside. */
function drawDeadLetters(p: QueueStory, s: number, G: Places, L: Layers) {
  const { narrow, slotW, slot, slotY, workerY: y, workerH: h, workerW: w } = G, x = G.workerX(2), left = x + (narrow ? 8 : 13), dead = p.messages.filter((m) => m.dead);
  const here = dead.filter((m) => s >= m.out + .6);
  L.s += rect(x + 1, y + 1, w - 2, h - 2, { fill: 'var(--bg)', stroke: 'var(--ink)', width: 2, dash: '6 4' }) + text(left, y + 23, narrow ? 'Dead letters' : 'Dead letter queue', { size: narrow ? 14.5 : 16, weight: 650 });
  if (!here.length) L.s += text(left, y + 52, 'empty', { size: 14, color: 'var(--sub)' });
  here.forEach((m, i) => { L.s += box(left + slotW / 2 + i * (slotW + 5), y + 54, slotW, m.id, 'var(--fail)'); });
  for (const m of dead) if (s >= m.out && s < m.out + .6) L.move([[slot(1), slotY + 18], [x + w / 2, y - 14]], (s - m.out) / .6, slotW, m.id, 'var(--fail)');
}

/** The log keeps everything, and readers only move their bookmark. */
function drawLog(p: QueueStory, s: number, G: Places, L: Layers) {
  const { W, narrow, pad, slotW, orderW, orderY, orderH, queueH, logY, slot } = G, y = logY + 52, edge = W - (narrow ? 8 : 11), above = logY - 16, mid = orderY + orderH / 2;
  L.s += lane(G, logY, 'Log', `${p.messages.filter((m) => s >= m.t1).length} kept`) + path(`M${orderW} ${mid}H${edge}V${above}H${pad}`, 'var(--rule)', 1.3);
  p.messages.forEach((m, i) => {
    const x = slot(i);
    if (s >= m.t0 && s < m.t1) L.move([[orderW + slotW / 2 + 4, mid], [edge, mid], [edge, above], [x, above], [x, y]], (s - m.t0) / .6, slotW, null, 'var(--move)');
    if (s < m.t1) return;
    L.s += box(x, y, slotW, m.id, 'var(--safe)');
    if (p.readers.some((r) => s >= r.at[i] - .35 && s < r.at[i])) L.s += rect(x - slotW / 2 - 3, y - 17, slotW + 6, 34, { stroke: 'var(--move)', width: 3 });
  });
  p.readers.forEach((r, j) => {
    if (s < r.a) return;
    const ry = logY + queueH + 10 + j * 28, read = r.at.filter((a) => a <= s).length, u = ease(clamp((s - (r.at[read - 1] ?? r.a)) / .4));
    const x = slot(Math.max(0, read ? mix(read - 1, read, u) - 1 : 0)), w = narrow ? 70 : 78, lx = Math.max(w / 2, x);
    L.s += tag('polygon', { points: `${x - 7},${ry + 7} ${x + 7},${ry + 7} ${x},${ry - 3}`, fill: 'var(--ink)' }) + (j ? line(x, ry, x, logY + queueH + 2, 'var(--ink)', 1.6) : '')
      + rect(lx - w / 2, ry + 6, w, 20, { fill: 'var(--ink)', radius: 4 }) + text(lx, ry + 20.5, r.name, { size: 14, weight: 650, anchor: 'middle', color: 'var(--bg)' })
      + text(lx + w / 2 + 8, ry + 21, read ? `has read up to ${p.messages[read - 1].id}` : 'starts at the first one', { size: 14, color: 'var(--sub)' });
  });
}

export function drawStage(p: QueueStory, t: number, W: number): Drawing {
  if (p.topic) return drawTopic(p, t, W);
  const G = places(p, W), { narrow, orderY, orderH, orderW } = G, s = p.sim(t), L = new Layers(), sent = p.messages.filter((m) => s >= m.t0).length, left = narrow ? 10 : 13;
  L.s += shopNews(p, s, W);
  L.s += rect(1, orderY + 1, orderW - 2, orderH - 2, { fill: 'var(--bg)', stroke: 'var(--ink)', width: 2, radius: 8 }) + text(left, orderY + 24, 'Order', { size: 17, weight: 650 })
    + text(left, orderY + 46, sent ? `${sent} message${sent > 1 ? 's' : ''} sent` : 'no messages yet', { size: 14, color: 'var(--sub)' });
  drawQueue(p, s, G, L);
  p.workers.forEach((w) => drawWorker(p, w, s, G, L));
  if (p.bad === 'bad') drawDeadLetters(p, s, G, L);
  if (G.log) drawLog(p, s, G, L);
  return { h: G.h, s: L.s + L.over };
}

/** How long the line is, and who is working. */
export function drawTrace(p: QueueStory, t: number, W: number): Drawing {
  if (p.topic) return drawTopicTrace(p, t, W);
  const { x0, x1 } = axis(W), X = (u: number) => x0 + (x1 - x0) * u / p.end, at = (s: number) => X(p.when(s)), s = p.sim(t), log = p.bad === 'log', y = 66;
  const longest = Math.max(4, ...p.messages.flatMap((m) => [m.t1, m.out]).filter((x) => x < 1e8).map((x) => waiting(p, x))), height = (n: number) => 38 * n / longest;
  const rows = log ? ['In the log'] : p.workers.map((_, i) => `Worker ${i + 1}`), rowY = (i: number) => 88 + i * 24, bottom = rowY(rows.length - 1) + 15;
  const cuts = [...new Set([0, ...changes(p)])].filter((x) => x <= p.length).sort((a, b) => a - b);

  let q = stepMarks(p.steps, X) + text(0, y - 16, 'Waiting', { size: 14, weight: 650 }) + text(0, y, 'in the queue', { size: 13, color: 'var(--sub)' }) + line(x0, y, x1, y, 'var(--rule)', 1.2);
  cuts.forEach((a, i) => {
    const n = a > s ? 0 : waiting(p, a + 1e-6);
    if (n) q += rect(at(a), y - height(n), at(Math.min(s, cuts[i + 1] ?? p.length)) - at(a) + .4, height(n), { fill: 'var(--wait)' });
  });
  const now = waiting(p, s);
  if (now && X(t) < x1 - 26) q += text(X(t) + 7, y - height(now) + 5, `${now}`, { size: 14, weight: 650 });

  rows.forEach((name, i) => {
    const ry = rowY(i);
    q += text(0, ry + 5, name, { size: 14 }) + line(x0, ry, x1, ry, 'var(--rule)', 1.2);
    if (log) {
      p.messages.forEach((m, j) => {
        if (m.t1 <= s) q += rect(at(m.t1), ry - 2 - 2 * (j + 1), at(Math.min(s, p.messages[j + 1]?.t1 ?? p.length)) - at(m.t1) + .4, 4 * (j + 1) / 2 + 5, { fill: 'var(--safe)' });
      });
      return;
    }
    for (const m of p.messages) for (const e of m.tries) {
      if (e.w !== i || e.a > s) continue;
      const failed = e.res === 'fail', a = at(e.a), z = at(e.t1);
      q += rect(a, ry - 7, Math.max(1, at(Math.min(s, e.t1)) - a), 14, { fill: failed ? 'var(--fail)' : 'var(--ink)' });
      if (z - a > 22 && s >= e.t1) q += text((a + z) / 2, ry + 4.8, `${m.id}`, { size: 13, weight: 650, anchor: 'middle', color: failed ? 'var(--on)' : 'var(--bg)' });
    }
    const { down } = p.workers[i];
    if (s >= down) {
      const x = at(down);
      q += rect(x, ry - 7, at(Math.min(s, p.length)) - x, 14, { fill: 'var(--fail)' });
      if (X(t) - x > 70) q += text(x + 7, ry + 4.8, 'crashed', { size: 13, weight: 650, color: 'var(--on)' });
    }
  });
  return { h: bottom + MARKER_ROOM, s: q + marker(X(t), bottom) };
}
