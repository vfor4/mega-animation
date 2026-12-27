import { arrowHead, cell, clamp, cross, ease, line, marker, MARKER_ROOM, mix, rect, tag, text, token, type Mark } from '../../draw/svg';
import type { Drawing } from '../lesson';
import { VERSIONS, type Event, type Kind, type OutboxStory, type Version } from './story';

const HEADINGS = ['Save, then send', 'With an outbox'];

type Test = (e: Event) => boolean;
const find = (p: OutboxStory, k: Kind, r: Version, test: Test = () => true) => p.ev.filter((e) => e.k === k && e.r === r && test(e));
const running = (p: OutboxStory, k: Kind, r: Version, t: number, test: Test = () => true): Event | undefined =>
  find(p, k, r, (e) => t >= e.t0 && t < e.t1 && test(e))[0];
/** The orders for which this has already happened. */
const finished = (p: OutboxStory, k: Kind, r: Version, t: number) => p.ns.filter((n) => find(p, k, r, (e) => e.n === n && e.t1 <= t).length);

/** Do the database and Shipping agree right now? */
function verdict(p: OutboxStory, r: Version, t: number): [Mark, string] | null {
  const saved = finished(p, 'save', r, t), delivered = finished(p, 'deliver', r, t), lost = find(p, 'lost', r, (e) => e.t0 <= t);
  if (!saved.length) return null;
  if (lost.length) return ['failed', 'Shipping never hears'];
  return saved.length === delivered.length ? ['safe', 'Shipping knows'] : ['wait', 'Shipping doesn’t know yet'];
}

/** Where everything stands. Both versions have the same places, one under the other. */
function places(p: OutboxStory, W: number) {
  const narrow = W < 560, left = narrow ? 142 : Math.min(330, W * .36), shipW = narrow ? 88 : Math.min(230, W * .24);
  const relayW = narrow ? 52 : 88, brokerW = narrow ? 24 : 78, serviceH = narrow ? 60 : 48, gap = narrow ? 22 : 26;
  const dbH = p.ns.length > 1 ? 104 : 78, H = serviceH + gap + dbH, shipX = W - 1 - shipW, space = (shipX - left - relayW - brokerW) / 3;
  return {
    narrow, left, shipW, relayW, brokerW, serviceH, gap, dbH, H, shipX,
    relayX: left + space, brokerX: left + 2 * space + relayW, pitch: H + 30 + 20, top: 30, h: 2 * (H + 30) + 20 + 2,
  };
}

export function drawStage(p: OutboxStory, t: number, W: number): Drawing {
  const G = places(p, W), { narrow, left, shipW, relayW, brokerW, serviceH, gap, dbH, H, shipX, relayX, brokerX } = G, pad = narrow ? 10 : 16;
  let s = '', over = '';
  const part = (e: Event) => (t - e.t0) / (e.t1 - e.t0);
  const fly = (x1: number, y1: number, x2: number, y2: number, u: number, n: number, fill = 'var(--move)') => {
    const x = mix(x1, x2, ease(u)), y = mix(y1, y2, ease(u));
    over += line(x1, y1, x, y, 'var(--move)', 1.8) + token(x, y, n, { message: true, fill });
  };

  for (const r of VERSIONS) {
    const y = r * G.pitch + G.top, dbY = y + serviceH + gap, laneY = r ? dbY + dbH / 2 + 6 : y + serviceH / 2;

    // The name of the version, and whether its two sides agree right now.
    const v = verdict(p, r, t);
    s += text(0, y - 10, HEADINGS[r], { size: 17, weight: 650 });
    if (v) s += text(W - 28, y - 10, v[1], { size: 15, anchor: 'end' }) + cell(W - 21, y - 25, v[0], 20, 20);

    // The broker.
    const down = running(p, 'down', r, t), brokerMid = brokerX + brokerW / 2, brokerY = y + (narrow ? H / 2 + 2 : H / 2);
    s += rect(brokerX + 1, y + 1, brokerW - 2, H - 2, down ? { fill: 'var(--bg)', stroke: 'var(--fail)', width: 2, dash: '6 5' } : { fill: 'var(--soft)', stroke: 'var(--soft)' })
      + (narrow
        ? text(brokerMid + 5, brokerY, 'broker', { size: 14, anchor: 'middle', color: 'var(--sub)', transform: `rotate(-90 ${brokerMid + 5} ${brokerY})` })
        : text(brokerMid, brokerY - 2, 'Broker', { size: 15, anchor: 'middle', color: 'var(--sub)' }));
    if (down) s += narrow ? cross(brokerMid, brokerY - 36, 'var(--fail)', 5) : text(brokerMid, brokerY + 16, 'down', { size: 15, weight: 650, anchor: 'middle', color: 'var(--fail)' });

    // The order service, a running process with memory.
    const crash = running(p, 'crash', r, t, (e) => e.who === 'svc'), crashed = find(p, 'crash', r, (e) => e.who === 'svc' && e.t1 <= t)[0];
    const take = running(p, 'take', r, t), incoming = take || running(p, 'save', r, t);
    const inMemory = r === 0 ? finished(p, 'save', 0, t).find((n) => !p.ev.some((e) => e.r === 0 && e.n === n && (e.k === 'send' || e.k === 'bounce' || e.k === 'lost') && e.t0 <= t)) : undefined;
    const gone = r === 0 ? find(p, 'lost', 0, (e) => t >= e.t0 && t - e.t0 < 3)[0] : undefined;
    const memX = left - pad - 26, memY = y + serviceH / 2 + (narrow ? 10 : 0);
    s += rect(1, y + 1, left - 2, serviceH - 2, { fill: 'var(--bg)', stroke: crash ? 'var(--fail)' : 'var(--ink)', width: crash ? 3 : 2, radius: 8 })
      + text(pad, y + 20, 'Order service', { size: narrow ? 15.5 : 17, weight: 650 });
    let state = 'waiting', bad = false;
    if (crash) [state, bad] = ['crashed', true];
    else if (incoming) state = narrow ? 'new order' : `new order ${incoming.n}`;
    else if (inMemory) state = narrow ? 'in memory' : 'message in memory';
    else if (gone) [state, bad] = [narrow ? 'lost' : 'message lost', true];
    else if (crashed && t - crashed.t1 < 9) state = narrow || r ? 'restarted' : 'restarted, memory empty';
    s += text(pad, y + (narrow ? 44 : 39), state, { size: 14, color: bad ? 'var(--fail)' : 'var(--sub)', weight: crash ? 650 : 400 });
    if (take) over += token(left - pad - 18, y + serviceH / 2, take.n, { fill: 'var(--move)', opacity: clamp(part(take) * 3) });
    if (inMemory) s += token(memX, memY, inMemory, { message: true, stroke: 'var(--wait)', ink: 'var(--ink)' });
    if (gone) s += token(memX, memY, gone.n, { message: true, stroke: 'var(--fail)', ink: 'var(--fail)', dash: '4 4', opacity: clamp(3 - (t - gone.t0)) });

    // Its database: one table, or two tables filled by one commit.
    const tableW = (left - 2 * pad - 8) / 2, ordersX = pad + tableW / 2, outboxX = pad + tableW + 8 + tableW / 2, rowY = (i: number) => dbY + 58 + i * 26;
    s += rect(1, dbY + 1, left - 2, dbH - 2, { fill: 'var(--bg)', stroke: 'var(--ink)', width: 2 }) + text(pad, dbY + 20, 'Database', { size: narrow ? 15.5 : 17, weight: 650 });
    s += text(ordersX, dbY + 38, 'orders', { size: 14, color: 'var(--sub)', anchor: 'middle' });
    if (r) s += text(outboxX, dbY + 38, 'outbox', { size: 14, color: 'var(--sub)', anchor: 'middle' });
    p.ns.forEach((n, i) => {
      const save = find(p, 'save', r, (e) => e.n === n)[0], ry = rowY(i);
      if (t < save.t0) return;
      if (t < save.t1) {
        // The order moves into its table, and with an outbox the message moves with it.
        const u = ease(clamp((t - save.t0) / (.62 * (save.t1 - save.t0)))), fromX = left - pad - 18, ty = mix(y + serviceH / 2, ry, u);
        over += token(mix(fromX, ordersX, u), ty, n, { fill: 'var(--move)' });
        if (r) over += token(mix(fromX - 24, outboxX, u), ty, n, { message: true, fill: 'var(--move)' });
        return;
      }
      s += token(ordersX, ry, n, { fill: 'var(--safe)' });
      if (r) {
        const mark = find(p, 'mark', 1, (e) => e.n === n)[0];
        s += mark && t >= mark.t0 + .4
          ? token(outboxX, ry, n, { message: true, ticked: true, stroke: 'var(--safe)', ink: 'var(--ink)', dash: '3 3' })
          : token(outboxX, ry, n, { message: true, fill: 'var(--safe)' });
        if (mark && t >= mark.t0 && t < mark.t1) over += line(relayX, laneY, outboxX + 27, ry, 'var(--move)', 1.8);
      }
      if (t - save.t1 < 2.2) {
        // A frame shows what was saved together.
        const x1 = ordersX - 21, x2 = r ? outboxX + 29 : ordersX + 21;
        over += tag('g', { opacity: clamp(2.2 - (t - save.t1)) },
          rect(x1, ry - 14.5, x2 - x1, 29, { stroke: 'var(--safe)', width: 3 })
          + (narrow ? '' : text(left - pad, dbY + 20, r ? 'one commit' : 'commit', { size: 14, weight: 650, anchor: 'end' })));
      }
    });

    // The relay, only in the outbox version.
    const relayMid = relayX + relayW / 2;
    if (r) {
      const relayCrash = running(p, 'crash', 1, t, (e) => e.who === 'relay');
      s += rect(relayX + 1, laneY - 37, relayW - 2, 56, { fill: 'var(--bg)', stroke: relayCrash ? 'var(--fail)' : 'var(--ink)', width: relayCrash ? 3 : 2, radius: 8 })
        + text(relayMid, laneY - 19, 'Relay', { size: narrow ? 15 : 16, weight: 650, anchor: 'middle' })
        + (relayCrash ? cross(relayMid, laneY + 3, 'var(--fail)', 6) : narrow ? '' : text(relayMid, laneY + 5, 'checks', { size: 14, anchor: 'middle', color: 'var(--sub)' }));
    }

    // Shipping.
    const got = finished(p, 'deliver', r, t), copy = find(p, 'deliver', r, (e) => !!e.dup && t >= e.t1)[0], shipMid = shipX + shipW / 2;
    s += rect(shipX + 1, y + 1, shipW - 2, H - 2, { fill: 'var(--bg)', stroke: 'var(--ink)', width: 2, radius: 8 })
      + text(shipMid, y + 26, 'Shipping', { size: narrow ? 15.5 : 17, weight: 650, anchor: 'middle' })
      + text(shipMid, y + 47, got.length ? 'has to ship' : narrow ? 'no orders' : 'has heard nothing', { size: 14, color: 'var(--sub)', anchor: 'middle' });
    got.forEach((n, i) => {
      const arrived = find(p, 'deliver', r, (e) => e.n === n)[0], gy = y + 68 + i * 28;
      s += token(shipMid, gy, n, { fill: 'var(--safe)' });
      if (t - arrived.t1 < 1) over += rect(shipMid - 22, gy - 16, 44, 32, { stroke: 'var(--safe)', width: 3, opacity: 1 - (t - arrived.t1) });
    });
    const bold = { size: 14, weight: 650, anchor: 'middle' };
    if (copy) s += narrow ? text(shipMid, y + 100, 'copy', bold) + text(shipMid, y + 116, 'ignored', bold) : text(shipMid, y + 102, 'copy ignored', bold);

    // Messages on the move.
    const from = r ? relayMid : memX, ly = laneY + (r ? 3 : 0);
    for (const e of p.ev) {
      if (e.r !== r || t < e.t0 || t >= e.t1) continue;
      const u = part(e);
      if (e.k === 'read') fly(outboxX, rowY(p.ns.indexOf(e.n)), relayMid, laneY + 3, u, e.n);
      if (e.k === 'send') fly(from, ly, brokerMid, ly, u, e.n);
      if (e.k === 'deliver') fly(brokerMid, ly, shipX + (narrow ? 14 : 20), ly, u, e.n);
      if (e.k === 'bounce') fly(from, ly, brokerX - 24, ly, u < .5 ? u * 2 : 2 - u * 2, e.n, u < .5 ? 'var(--move)' : 'var(--fail)');
    }
  }
  return { h: G.h, s: s + over };
}

export const axis = (W: number) => ({ x0: W < 560 ? 72 : 84, x1: W - 8 });

/** For each version: when the database knows about an order, and when Shipping does. */
export function drawTrace(p: OutboxStory, t: number, W: number): Drawing {
  const { x0, x1 } = axis(W), X = (u: number) => x0 + (x1 - x0) * u / p.end, bottom = 172, wide = W >= 560;
  const two = p.ns.length > 1, barH = two ? 6.5 : 15;
  let s = '', top = '';

  const down = find(p, 'down', 0)[0];
  if (down && t >= down.t0) s += rect(X(down.t0), 22, X(Math.min(t, down.t1)) - X(down.t0), bottom - 22, { fill: 'var(--soft)' }) + text(X(down.t0) + 4, 16, 'broker down', { size: 14 });
  p.steps.slice(1).forEach((q) => { s += line(X(q.t), 22, X(q.t), 28, 'var(--sub)', 1.5); });

  for (const r of VERSIONS) {
    const dbY = 52 + r * 76, shipY = 82 + r * 76;
    s += text(0, dbY - 15, HEADINGS[r], { size: 14, weight: 650, halo: true });
    for (const [y, name] of [[dbY, 'Database'], [shipY, 'Shipping']] as const) s += text(0, y + 5, name, { size: 14 }) + line(x0, y, x1, y, 'var(--rule)', 1.2);

    p.ns.forEach((n, i) => {
      const saved = find(p, 'save', r, (e) => e.n === n)[0].t1;
      const delivered = find(p, 'deliver', r, (e) => e.n === n)[0]?.t1 ?? 1e9, lost = find(p, 'lost', r, (e) => e.n === n)[0]?.t0 ?? 1e9;
      const bar = (y: number, from: number, to: number, color: string) => {
        if (t > from) s += rect(X(from), y + (two && i ? .5 : -7.5), X(Math.min(t, to, p.end)) - X(from), barH, { fill: color });
      };
      bar(dbY, saved, 1e9, 'var(--safe)');
      bar(shipY, saved, Math.min(delivered, lost), 'var(--wait)');
      bar(shipY, lost, 1e9, 'var(--fail)');
      bar(shipY, delivered, 1e9, 'var(--safe)');
    });

    for (const e of p.ev) {
      if (e.r !== r || (e.k !== 'send' && e.k !== 'bounce') || t < e.t0) continue;
      const arrival = e.k === 'send' ? find(p, 'deliver', r, (q) => q.n === e.n && q.t0 >= e.t1 - 1e-6)[0] : undefined;
      const end = arrival ? arrival.t1 : e.t0 + (e.t1 - e.t0) / 2, u = clamp((t - e.t0) / (end - e.t0));
      const ax = X(e.t0), ay = dbY + 9, bx = X(end), by = arrival ? shipY - 9 : shipY - 15, d = Math.hypot(bx - ax, by - ay), color = u < 1 ? 'var(--move)' : 'var(--ink)';
      top += line(ax, ay, mix(ax, bx, u), mix(ay, by, u), color, 1.8);
      if (u === 1) top += arrival ? arrowHead(bx, by, (bx - ax) / d, (by - ay) / d, color, true, 8) : cross(bx, by, 'var(--fail)', 3.5);
      if (arrival?.dup && t >= arrival.t1) top += text(wide ? bx + 6 : ax - 4, dbY + 22, wide ? 'copy, ignored' : 'copy', { size: 13, halo: true, anchor: wide ? 'start' : 'end' });
    }
  }

  const crashes = p.ev.filter((e) => e.k === 'crash');
  if (crashes.length && t >= crashes[0].t0) {
    const x = X(crashes[0].t0), both = crashes.length > 1, y = both ? 20 : 104;
    top += line(x, y, x, bottom, 'var(--fail)', 2.2, '5 4')
      + text(x + (both ? 0 : 5), both ? 15 : y + 9, both ? 'crash' : 'relay crash', { size: 14, weight: 650, anchor: both ? 'middle' : 'start', halo: true });
  }
  return { h: bottom + MARKER_ROOM, s: s + top + marker(X(t), bottom) };
}
