import { line, marker, MARKER_ROOM, mix, rect, stepMarks, text } from '../../draw/svg';
import type { Drawing } from '../lesson';
import { axis, box, hiddenBox, Layers, place, shopNews, type Point } from './parts';
import { changes, currentTry, GO, held, inQueue, waiting } from './simulation';
import type { QueueStory, Service } from './story';

/** Where everything stands: Order and the topic on top, and below them three queues with their services. */
function places(W: number) {
  const narrow = W < 560, gap = narrow ? 8 : 16, colW = (W - 2 * gap) / 3, pad = narrow ? 7 : 12, slotGap = narrow ? 3 : 6;
  const slotW = Math.min(38, (colW - 2 * pad - 3 * slotGap) / 4), topicW = narrow ? Math.min(110, W * .31) : 180;
  return {
    narrow, colW, pad, slotW, orderW: narrow ? Math.min(104, W * .29) : 180, topicW, topicX: (W - topicW) / 2, topY: 46, topH: 62, queueY: 164, queueH: 74, serviceY: 278, serviceH: 64, h: 345,
    colX: (i: number) => i * (colW + gap), slot: (i: number, k: number) => i * (colW + gap) + pad + k * (slotW + slotGap) + slotW / 2, slotY: 214,
  };
}
type Places = ReturnType<typeof places>;

function drawService(v: Service, i: number, s: number, G: Places, L: Layers) {
  const { narrow, colW, pad, slotW, topicX, topicW, topY, topH, queueY, queueH, serviceY, serviceH, slot, slotY } = G;
  const x = G.colX(i), mid = x + colW / 2, exit: Point = [topicX + topicW / 2 + (i - 1) * (topicW * .32), topY + topH];
  if (s < v.a) {
    L.s += rect(x + 1, queueY + 1, colW - 2, queueH - 2, { stroke: 'var(--rule)', width: 1.3, dash: '4 4' })
      + rect(x + 1, serviceY + 1, colW - 2, serviceH - 2, { stroke: 'var(--rule)', width: 1.3, dash: '4 4', radius: 8 });
    return;
  }
  const wait = waiting(v, s), off = v.off && s >= v.off[0] && s < v.off[1];
  L.s += line(exit[0], exit[1], mid, queueY, 'var(--rule)', 1.6) + line(mid, queueY + queueH, mid, serviceY, 'var(--rule)', 1.6);

  // Its own queue.
  L.s += rect(x + 1, queueY + 1, colW - 2, queueH - 2, { fill: 'var(--bg)', stroke: 'var(--ink)', width: 2 }) + text(x + pad, queueY + 21, 'Queue', { size: narrow ? 14.5 : 16, weight: 650 });
  if (wait || !narrow) L.s += text(x + colW - pad, queueY + 21, narrow ? `${wait}` : `${wait} waiting`, { size: 14, anchor: 'end', color: 'var(--sub)' });
  if (v.a > 0 && s - v.a < 1.4) L.s += rect(x - 3, queueY - 3, colW + 6, queueH + 6, { stroke: 'var(--safe)', width: 3, opacity: 1 - (s - v.a) / 1.4 });
  for (const m of v.messages) {
    const mx = slot(i, place(v.messages, m, s));
    if (s >= m.t0 && s < m.t1) {
      const u = (s - m.t0) / .6;
      L.put(mix(exit[0], mix(mid, mx, .4), u), mix(exit[1] + 17, queueY - 17, u), slotW, m.id, 'var(--move)');
    }
    if (inQueue(m, s)) L.s += currentTry(m, s) ? hiddenBox(mx, slotY, slotW, m.id) : box(mx, slotY, slotW, m.id, 'var(--wait)');
  }

  // The service itself.
  const now = held(v, 0, s), got = v.messages.filter((m) => m.tries[0] && m.tries[0].t1 <= s).map((m) => m.id);
  const state = off ? 'off' : !got.length ? (narrow ? 'got nothing' : 'got nothing yet') : narrow ? `got ${got.length}` : `got ${got[0]}${got.length > 1 ? ` to ${got.at(-1)}` : ''}`;
  L.s += rect(x + 1, serviceY + 1, colW - 2, serviceH - 2, { fill: 'var(--bg)', stroke: off ? 'var(--fail)' : 'var(--ink)', width: off ? 3 : 2, radius: 8 })
    + text(x + pad + 1, serviceY + 23, v.name, { size: narrow ? 15 : 17, weight: 650 })
    + text(x + pad + 1, serviceY + 46, state, { size: 14, weight: off ? 650 : 400, color: off ? 'var(--fail)' : 'var(--sub)' });
  if (now && s < now.y.t1) L.s += box(x + colW - slotW / 2 - (narrow ? 5 : 10), serviceY + (narrow ? 43 : 32), slotW, now.m.id, 'var(--ink)', { ink: 'var(--bg)' });
  for (const m of v.messages) for (const y of m.tries) {
    const top = queueY + queueH + 13, bottom = serviceY - 13;
    if (s >= y.t0 && s < y.a) L.put(mid, mix(top, bottom, (s - y.t0) / GO), slotW, null, 'var(--move)');
    if (s >= y.t1 && s < y.back) L.put(mid, mix(bottom, top, (s - y.t1) / GO), slotW, null, 'var(--safe)');
  }
}

/** One message for several services. */
export function drawTopic(p: QueueStory, t: number, W: number): Drawing {
  const G = places(W), { narrow, pad, slotW, orderW, topicX, topicW, topY, topH } = G, s = p.sim(t), { published, services } = p.topic!, L = new Layers();
  const sent = published.filter(([, t0]) => s >= t0).length, mid = topY + topH / 2;
  L.s += shopNews(p, s, W);
  L.s += line(orderW, mid, topicX, mid, 'var(--rule)', 1.6) + rect(1, topY + 1, orderW - 2, topH - 2, { fill: 'var(--bg)', stroke: 'var(--ink)', width: 2, radius: 8 })
    + text(pad + 2, topY + 24, 'Order', { size: 17, weight: 650 }) + text(pad + 2, topY + 46, sent ? `${sent} sent` : 'none sent', { size: 14, color: 'var(--sub)' });
  L.s += rect(topicX + 1, topY + 1, topicW - 2, topH - 2, { fill: 'var(--soft)', stroke: 'var(--ink)', width: 2, radius: 8 })
    + text(topicX + topicW / 2, topY + 24, 'Topic', { size: 17, weight: 650, anchor: 'middle' })
    + text(topicX + topicW / 2, topY + 46, narrow ? 'makes copies' : 'makes a copy for each', { size: 14, anchor: 'middle', color: 'var(--sub)' });
  for (const [id, t0] of published) if (s >= t0 && s < t0 + GO) L.put(mix(orderW + slotW / 2 + 2, topicX - slotW / 2 - 2, (s - t0) / GO), mid, slotW, id, 'var(--move)');
  services.forEach((v, i) => drawService(v, i, s, G, L));
  return { h: G.h, s: L.s + L.over };
}

/** How many messages wait for each service. */
export function drawTopicTrace(p: QueueStory, t: number, W: number): Drawing {
  const { x0, x1 } = axis(W), X = (u: number) => x0 + (x1 - x0) * u / p.end, at = (s: number) => X(p.when(s)), s = p.sim(t), bottom = 134;
  let q = stepMarks(p.steps, X);
  p.topic!.services.forEach((v, i) => {
    const y = 58 + i * 36, cuts = [...new Set([v.a, ...changes(v)])].filter((x) => x <= p.length).sort((a, b) => a - b);
    q += text(0, y - 11, v.name, { size: 14, weight: 650 }) + text(0, y + 4, 'waiting', { size: 13, color: 'var(--sub)' });
    if (v.off && s >= v.off[0]) q += rect(at(v.off[0]), y - 28, at(Math.min(s, v.off[1])) - at(v.off[0]), 28, { fill: 'var(--soft)' }) + text(at(v.off[0]) + 4, y - 16, 'off', { size: 14, weight: 650, color: 'var(--fail)' });
    q += line(x0, y, x1, y, 'var(--rule)', 1.2) + (s >= v.a ? line(at(v.a), y, X(t), y, 'var(--ink)', 2) : '');
    cuts.forEach((a, j) => {
      const n = a > s ? 0 : waiting(v, a + 1e-6);
      if (n) q += rect(at(a), y - 6 * n, at(Math.min(s, cuts[j + 1] ?? p.length)) - at(a) + .4, 6 * n, { fill: 'var(--wait)' });
    });
  });
  return { h: bottom + MARKER_ROOM, s: q + marker(X(t), bottom) };
}
