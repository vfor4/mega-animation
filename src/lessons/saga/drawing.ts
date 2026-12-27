import { arrowHead, cell, clamp, cross, database, ease, line, marker, MARKER_ROOM, mix, rect, text, tick, undoArrow, type Mark } from '../../draw/svg';
import type { Drawing } from '../lesson';
import type { Commit, Lane, SagaStory, Service } from './story';

/** What each database says after a commit. */
const SAYS: Record<Service, Record<string, string>> = {
  order: { '': 'no order yet', pending: 'order 71: pending', cancelled: 'order 71: cancelled', confirmed: 'order 71: confirmed' },
  stock: { '': '5 in stock', held: '4 left, 1 held', free: '5 in stock' },
  pay: { '': 'no charge', charged: '$48 charged' },
  ship: { '': 'no parcel', booked: '1 parcel booked' },
};
const PARTS: { v: Service; name: string; kind: string[]; kindNarrow: string[] }[] = [
  { v: 'stock', name: 'Stock', kind: ['can be undone'], kindNarrow: ['can be', 'undone'] },
  { v: 'pay', name: 'Payment', kind: ['point of no return'], kindNarrow: ['point of', 'no return'] },
  { v: 'ship', name: 'Shipping', kind: ['retried until it works'], kindNarrow: ['retried until', 'it works'] },
];
const LANES: [Lane, string][] = [['cust', 'Customer'], ['order', 'Order'], ['stock', 'Stock'], ['pay', 'Payment'], ['ship', 'Shipping']];

const commits = (p: SagaStory, v: Service) => p.ev.filter((e): e is Commit => e.k === 'tx' && e.v === v);
const working = (p: SagaStory, t: number, v: Service) => commits(p, v).find((e) => t >= e.t0 && t < e.t1);
const lastCommit = (p: SagaStory, t: number, v: Service) => commits(p, v).filter((e) => e.t1 <= t).at(-1);
const saved = (p: SagaStory, t: number, v: Service) => commits(p, v).filter((e) => e.ok && e.set && e.t1 <= t).at(-1)?.set || '';
const markOf = (p: SagaStory, t: number, v: Service): Mark => {
  const e = lastCommit(p, t, v);
  return !e ? '' : !e.ok ? 'failed' : e.set === 'pending' ? 'wait' : e.undo != null ? 'undone' : 'safe';
};

/** Where everything stands on the map. */
function places(W: number) {
  const narrow = W < 560, gap = narrow ? 8 : 18, partW = (W - 6 - 2 * gap) / 3;
  const custH = 36, orderY = custH + 48, orderH = narrow ? 140 : 98;
  const brokerY = orderY + orderH + 34, partY = brokerY + 24 + 40, partH = narrow ? 116 : 100;
  return {
    narrow, gap, partW, custH, orderY, orderH, brokerY, partY, partH, h: partY + partH + 3,
    partX: (i: number) => i * (partW + gap),
    partMid: (i: number) => i * (partW + gap) + partW / 2,
  };
}

/** The box of a service. It is red after a failure, and a frame fades out after a commit. */
function service(p: SagaStory, t: number, v: Service, x: number, y: number, w: number, h: number) {
  const busy = working(p, t, v), last = lastCommit(p, t, v);
  const failed = last && !last.ok && !busy && t - last.t1 < 4.2, fresh = last && last.ok && t - last.t1 < .9;
  const color = failed ? 'var(--fail)' : 'var(--ink)';
  return rect(x + 6, y - 5, w - 1, h, { fill: 'var(--bg)', stroke: color, width: 1.2 })
    + rect(x + 1, y, w - 1, h, { fill: 'var(--bg)', stroke: color, width: busy || failed ? 3 : 2 })
    + (fresh ? rect(x - 3, y - 4, w + 7, h + 8, { stroke: 'var(--safe)', width: 3, opacity: 1 - (t - last.t1) / .9 }) : '');
}

/** The thin bar that fills while a service works. */
function workBar(p: SagaStory, t: number, v: Service, x: number, y: number, w: number) {
  const e = working(p, t, v);
  return e ? rect(x, y, w, 3, { fill: 'var(--soft)' }) + rect(x, y, w * (t - e.t0) / (e.t1 - e.t0), 3, { fill: 'var(--ink)' }) : '';
}

function packet(x: number, y: number, s: string, color: string) {
  const w = s.length * 7.3 + 18;
  return rect(x - w / 2, y - 13, w, 26, { fill: color, radius: 4 }) + text(x, y + 5, s, { size: 14, weight: 600, color: 'var(--on)', anchor: 'middle' });
}

export function drawStage(p: SagaStory, t: number, W: number): Drawing {
  const G = places(W), { narrow, partW, orderH, custH, orderY, brokerY, partY, partH } = G, mid = (W - 6) / 2;
  let s = '', trails = '', packets = '';

  // The message broker is behind everything that passes through it.
  s += rect(0, brokerY, W, 24, { fill: 'var(--soft)' }) + text(G.partX(1) - G.gap / 2, brokerY + 17, 'message broker', { size: 14, color: 'var(--sub)', anchor: 'middle' });

  for (const e of p.ev) {
    if (t < e.t0 || t >= e.t1) continue;
    if (e.k === 'msg') {
      const up = !!e.reply || e.b === 'cust', i = PARTS.findIndex((q) => q.v === e.a || q.v === e.b), side = narrow ? 0 : up ? 16 : -16;
      const x = (i < 0 ? mid : G.partMid(i)) + side, dir = up ? -1 : 1;
      const from = i < 0 ? (up ? orderY : custH) : up ? partY - 5 : orderY + orderH;
      const to = i < 0 ? (up ? custH : orderY - 5) : up ? orderY + orderH : partY - 5;
      const y = mix(from + dir * 15, to - dir * 15, ease((t - e.t0) / (e.t1 - e.t0)));
      trails += line(x, from, x, y, 'var(--move)', e.call ? 3 : 1.8, e.reply ? '6 5' : '');
      packets += packet(x, y, e.s, 'var(--move)');
    }
    if (e.k === 'wait') {
      // The message goes back to the broker, rests, and is delivered again.
      const since = t - e.t0, left = e.t1 - t, rests = since >= .45 && left >= .45;
      const y = since < .45 ? mix(partY - 20, brokerY + 13, ease(since / .45)) : left < .45 ? mix(partY - 20, brokerY + 13, ease(left / .45)) : brokerY + 13;
      packets += packet(G.partMid(2), y, 'book parcel', rests ? 'var(--wait)' : 'var(--move)');
    }
  }
  s += trails;
  s += rect(mid - (narrow ? 66 : 80), 2, narrow ? 132 : 160, custH - 2, { fill: 'var(--soft)' }) + text(mid, 26, 'Customer', { size: 16, weight: 600, anchor: 'middle' });

  // The order service also runs the saga.
  s += service(p, t, 'order', 0, orderY, W - 7, orderH) + text(16, orderY + 28, 'Order service', { size: 17, weight: 650 })
    + database(17, orderY + (narrow ? 45 : 52)) + text(40, orderY + (narrow ? 56 : 63), SAYS.order[saved(p, t, 'order')], { size: 16 });
  const orderMark = markOf(p, t, 'order');
  if (orderMark) s += cell(narrow ? W - 44 : 204, orderY + (narrow ? 39 : 46), orderMark);
  s += workBar(p, t, 'order', 17, orderY + (narrow ? 68 : 78), narrow ? W - 60 : 210);

  const gap = narrow ? 6 : 8, logW = narrow ? (W - 7 - 32 - 3 * gap) / 4 : Math.min(76, (W - 300) / 4 - gap);
  const logX = narrow ? 16 : W - 7 - 16 - 4 * logW - 3 * gap, logY = orderY + (narrow ? 92 : 42);
  s += text(logX, logY - (narrow ? 6 : 14), 'saga log', { size: 14, color: 'var(--sub)' });
  ['order', 'stock', 'payment', 'shipping'].forEach((name, i) => {
    const v = p.log.filter((l) => l.i === i && l.t <= t).at(-1)?.v, x = logX + i * (logW + gap);
    s += cell(x, logY, v === 'done' ? 'safe' : v ?? '', logW, 26) + text(x + logW / 2, logY + 42, name, { size: narrow ? 13 : 14, anchor: 'middle', color: 'var(--sub)' });
  });

  PARTS.forEach(({ v, name, kind, kindNarrow }, i) => {
    const x = G.partX(i), w = partW - 1, pad = narrow ? 12 : 16, mark = markOf(p, t, v);
    const says = v === 'stock' && p.bad === 'stock' ? '0 in stock' : SAYS[v][saved(p, t, v)] || '';
    s += service(p, t, v, x, partY, w, partH) + text(x + pad, partY + 28, name, { size: narrow ? 16 : 17, weight: 650 })
      + (mark ? cell(x + w - pad - 20, narrow ? partY + partH - 32 : partY + 12, mark) : '')
      + (narrow ? '' : database(x + 17, partY + 46))
      + text(x + (narrow ? pad : 40), partY + 57, narrow ? says.replace(' parcel booked', ' parcel').replace('4 left, ', '') : says, { size: narrow ? 14.5 : 16 })
      + workBar(p, t, v, x + pad, partY + 67, w - 2 * pad)
      + (narrow ? kindNarrow : kind).map((k, j) => text(x + pad, partY + 88 + j * 17, k, { size: narrow ? 13 : 14, color: 'var(--sub)' })).join('');
  });
  return { h: G.h, s: s + packets };
}

export const axis = (W: number) => ({ x0: W < 560 ? 70 : 88, x1: W - 8 });

export function drawTrace(p: SagaStory, t: number, W: number): Drawing {
  const { x0, x1 } = axis(W), X = (u: number) => x0 + (x1 - x0) * u / p.end;
  const Y = (v: Lane) => 42 + LANES.findIndex(([lane]) => lane === v) * 31, bottom = 42 + 4 * 31 + 18, wide = W >= 700;
  let s = '', top = '';

  // From the first real failure on, the saga undoes. Shipping only tries again.
  const failure = p.ev.some((e) => e.k === 'tx' && !e.ok && e.v !== 'ship') && p.log.find((l) => l.v === 'failed');
  if (failure && t >= failure.t) s += rect(X(failure.t), 22, X(t) - X(failure.t), bottom - 22, { fill: 'var(--soft)' }) + text(X(failure.t) + 6, 15, 'undoing', { size: 14 });
  p.steps.forEach((q) => { s += line(X(q.t), 24, X(q.t), 30, 'var(--sub)', 1.5); });
  LANES.forEach(([v, name]) => { s += line(x0, Y(v), x1, Y(v), 'var(--rule)', 1.2) + text(0, Y(v) + 5, name, { size: W < 560 ? 14 : 15 }); });

  const pivot = p.ev.find((e) => e.k === 'tx' && e.pivot);
  if (pivot && t >= pivot.t1) {
    const x = X(pivot.t1);
    top += line(x, 22, x, bottom, 'var(--ink)', 1.5, '4 4') + text(x, 15, 'point of no return', { size: 14, anchor: 'middle' });
  }

  for (const e of p.ev) {
    if (e.t0 > t) continue;
    const part = clamp((t - e.t0) / (e.t1 - e.t0)), done = t >= e.t1;
    if (e.k === 'msg') {
      const ax = X(e.t0), ay = Y(e.a), bx = X(e.t1), by = Y(e.b), d = Math.hypot(bx - ax, by - ay), color = done ? 'var(--sub)' : 'var(--move)';
      s += line(ax, ay, mix(ax, bx, part), mix(ay, by, part), color, e.call ? 2.6 : 1.6, e.reply ? '5 4' : '')
        + (done ? arrowHead(bx, by, (bx - ax) / d, (by - ay) / d, color, !e.call) : '');
    }
    if (e.k === 'wait') s += rect(X(e.t0), Y(e.v) - 3.5, X(Math.min(t, e.t1)) - X(e.t0), 7, { fill: 'var(--wait)' });
    if (e.k === 'tx') {
      const x = X(e.t0), w = X(Math.min(t, e.t1)) - x, full = X(e.t1) - x, y = Y(e.v) - 9, mid = x + full / 2;
      const undone = e.T != null && p.ev.some((q) => q.k === 'tx' && q.undo === e.T && q.t1 <= t);
      if (!done) top += rect(x, y, w, 18, { fill: 'var(--bg)', stroke: 'var(--ink)', width: 1.8 });
      else if (!e.ok) top += rect(x, y, full, 18, { fill: 'var(--fail)' }) + cross(mid, y + 9, 'var(--on)', Math.min(4, full / 4));
      else if (undone) top += rect(x + 1, y + 1, full - 2, 16, { fill: 'var(--bg)', stroke: 'var(--safe)', width: 1.8, dash: '3 3' });
      else top += rect(x, y, full, 18, { fill: 'var(--safe)' }) + (full > 13 ? (e.undo != null ? undoArrow : tick)(mid, y + 9, 'var(--on)') : '');
      if (wide && done) top += text(mid, y - 5, e.s, { size: 13, anchor: 'middle', halo: true });
    }
  }

  return { h: bottom + MARKER_ROOM, s: s + top + marker(X(t), bottom) };
}
