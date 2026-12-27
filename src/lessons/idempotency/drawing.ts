import { arrowHead, cell, clamp, cross, line, mix, path, rect, tag, text, tick, token, type Mark } from '../../draw/svg';
import type { Drawing } from '../lesson';
import { VERSIONS, type Event, type IdempotencyStory, type Kind, type Version } from './story';

const HEADINGS = ['No key', 'With a key'];
const VERDICTS: ([Mark, string] | null)[] = [null, ['safe', 'charged once'], ['failed', 'charged twice']];
const WAIT_ENDS = { paid: 'paid', timeout: 'no reply', busy: 'retry later' };

type Test = (e: Event) => unknown;
const find = (p: IdempotencyStory, k: Kind, r: Version, test: Test) => p.ev.filter((e) => e.k === k && e.r === r && test(e));
const charges = (p: IdempotencyStory, r: Version, t: number) => find(p, 'work', r, (e) => e.charge && e.t1 <= t);

/** The key: a round token with a small key on it. */
function keyToken(cx: number, cy: number, o: { fill: string; stroke?: string; ink?: string; dots?: boolean }) {
  const w = o.dots ? 54 : 46, x = cx - w / 2, color = o.ink || 'var(--on)';
  return tag('g', {},
    rect(x + 1, cy - 11, w - 2, 22, { fill: o.fill, stroke: o.stroke || o.fill, width: 1.8, radius: 11 })
    + tag('circle', { cx: x + 11, cy, r: 3.6, fill: 'none', stroke: color, 'stroke-width': 1.8 })
    + path(`M${x + 15} ${cy}h7M${x + 20} ${cy}v3.5`, color, 1.8)
    + text(x + 26, cy + 5, o.dots ? 'a7…' : 'a7', { size: 14, weight: 650, color }));
}

/** Where everything stands. The two versions are side by side, and time runs downwards. */
function places(W: number) {
  const narrow = W < 560, gap = narrow ? 16 : 36, partW = (W - gap) / 2;
  const orderW = narrow ? 54 : Math.min(120, partW * .32), payW = narrow ? 88 : Math.min(210, partW * .5);
  return { narrow, gap, partW, orderW, payW, orderX: narrow ? 22 : orderW / 2, payX: partW - payW / 2, boxY: 50, boxH: 88, top: 158, H: narrow ? 330 : 300 };
}

export function drawStage(p: IdempotencyStory, t: number, W: number): Drawing {
  const { narrow, gap, partW, orderW, payW, orderX, payX, boxY, boxH, top, H } = places(W);
  const Y = (u: number) => top + p.pos(Math.min(u, p.end)) * H, boxEnd = boxY + boxH, bottom = top + H + 8;
  let all = '';

  for (const r of VERSIONS) {
    const verdict = VERDICTS[charges(p, r, t).length], blind = find(p, 'blind', r, (e) => t >= e.t0 && t < e.t1)[0];
    let s = text(0, 17, HEADINGS[r], { size: 17, weight: 650 }), work = '', results = '', moving = '';
    if (verdict) s += cell(0, 24, verdict[0], 20, 20) + text(27, 40, verdict[1], { size: 15 });

    s += line(orderX, boxEnd, orderX, bottom, 'var(--rule)', 1.5) + line(payX, boxEnd, payX, bottom, 'var(--rule)', 1.5);

    // Order waits.
    for (const e of find(p, 'wait', r, (e) => e.t0 <= t)) {
      const from = Y(e.t0), to = Y(Math.min(t, e.t1));
      s += rect(orderX - 4, from, 8, to - from, { fill: 'var(--wait)' });
      if (t < e.t1) continue;
      if (e.end === 'timeout') s += line(orderX - 9, to, orderX + 9, to, 'var(--wait)', 3) + text(orderX + 14, to + 5, 'gave up', { size: 13, weight: 650, halo: true });
      if (e.end === 'paid') s += tick(orderX, to + 12, 'var(--safe)');
    }

    // Payment works, and then saves a charge or finds the key.
    for (const e of find(p, 'work', r, (e) => e.t0 <= t)) {
      const x = payX + (e.beside ? 14 : 0), from = Y(e.t0), to = Y(Math.min(t, e.t1));
      work += rect(x - 6, from, 12, to - from, { fill: 'var(--bg)', stroke: 'var(--ink)', width: 1.8 });
      if (t < e.t1) continue;
      if (e.charge) results += token(x, to, '$48', { fill: charges(p, r, e.t1).length > 1 ? 'var(--fail)' : 'var(--safe)' });
      else if (e.seen) results += keyToken(payX + 21, to, { fill: 'var(--bg)', stroke: e.beside ? 'var(--wait)' : 'var(--safe)', ink: 'var(--ink)' });
    }

    // The messages.
    for (const e of p.ev) {
      if (e.r !== r || (e.k !== 'req' && e.k !== 'rep') || t < e.t0) continue;
      const request = e.k === 'req', xa = request ? orderX + 5 : payX - 7, xb = request ? payX - 7 : orderX + 5, ya = Y(e.t0), yb = Y(e.t1);
      const way = e.lost ? .55 : 1, u = clamp((t - e.t0) / (e.t1 - e.t0)), over = u >= way, k = Math.min(u, way);
      const x = mix(xa, xb, k), y = mix(ya, yb, k), color = over ? 'var(--ink)' : 'var(--move)', d = Math.hypot(xb - xa, yb - ya);
      s += line(xa, ya, x, y, color, 1.8, request ? '' : '5 4');
      if (over && e.lost) {
        s += cross(x, y, 'var(--fail)', 5) + text(request ? x + 10 : x - 10, y + 5, 'lost', { size: 13, anchor: request ? 'start' : 'end', halo: true, weight: 650 });
      } else if (over) {
        const label = request ? (narrow ? 'pay' : 'pay $48') + (r ? (narrow ? ' a7' : ', key a7') : '')
          : e.s === 'paid' ? (e.saved && !narrow ? 'paid (saved answer)' : 'paid') : narrow ? 'busy' : e.s!;
        s += arrowHead(xb, yb, (xb - xa) / d, (yb - ya) / d, color, true, 8) + text((xa + xb) / 2, mix(ya, yb, .5) - 10, label, { size: 13, anchor: 'middle', halo: true });
      } else if (request && r) moving += keyToken(x, y, { fill: 'var(--move)' });
      else {
        const small = request || e.s === 'paid';
        moving += tag('g', {}, rect(x - (small ? 20 : 26), y - 12, small ? 40 : 52, 24, { fill: 'var(--move)', radius: 4 })
          + text(x, y + 5, request ? '$48' : e.s === 'paid' ? 'paid' : 'wait', { size: 14, weight: 650, anchor: 'middle', color: 'var(--on)' }));
      }
    }

    // Order, and what it knows right now.
    const wait = find(p, 'wait', r, (e) => e.t0 <= t).at(-1), waiting = wait && t < wait.t1;
    const state = !wait ? '' : waiting ? 'waiting' : WAIT_ENDS[wait.end!], mark: Mark = waiting ? 'wait' : wait?.end === 'paid' ? 'safe' : '';
    s += rect(1, boxY + 1, orderW - 2, boxH - 2, { fill: 'var(--bg)', stroke: 'var(--ink)', width: 2, radius: 8 }) + text(narrow ? 7 : 12, boxY + 22, 'Order', { size: narrow ? 15 : 17, weight: 650 });
    if (narrow) {
      const words = state.split(' ');
      s += words.length > 1
        ? text(7, boxY + 46, words[0], { size: 14 }) + text(7, boxY + 63, words[1], { size: 14 })
        : text(7, boxY + 46, state, { size: waiting ? 13 : 14 });
    } else s += text(12, boxY + 43, state, { size: 15 });
    if (mark) s += cell(narrow ? 7 : 12, boxY + (narrow ? 58 : 56), mark, 20, 20);

    // Payment, and what it has saved.
    const payLeft = partW - payW, pad = narrow ? 7 : 12, charged = charges(p, r, t);
    s += rect(payLeft + 1, boxY + 1, payW - 2, boxH - 2, { fill: 'var(--bg)', stroke: 'var(--ink)', width: 2, radius: 8 }) + text(payLeft + pad, boxY + 22, 'Payment', { size: narrow ? 15 : 17, weight: 650 });
    if (!charged.length) s += text(payLeft + pad, boxY + 45, 'no charge', { size: 14, color: 'var(--sub)' });
    charged.forEach((_, i) => { s += token(payLeft + pad + 18 + i * 38, boxY + 41, '$48', { fill: i ? 'var(--fail)' : 'var(--safe)' }); });
    if (r) {
      const saved = find(p, 'work', 1, (e) => e.key && t >= e.t1).length, inUse = find(p, 'work', 1, (e) => e.busy && t >= e.t0 && t < e.t1).length;
      s += saved || inUse
        ? keyToken(payLeft + pad + (saved ? 23 : 27), boxY + 69, saved ? { fill: 'var(--safe)' } : { fill: 'var(--wait)', dots: true })
          + (narrow ? '' : text(payLeft + pad + (saved ? 54 : 62), boxY + 74, saved ? 'key saved' : 'key in use', { size: 14, color: 'var(--sub)' }))
        : text(payLeft + pad, boxY + 74, 'no key', { size: 14, color: 'var(--sub)' });
    }

    // The moment when Order can only see its own side.
    let fog = '';
    if (blind) {
      const boxX = orderW + 6, lineX = orderX + 12, right = partW + (r ? 1 : narrow ? 3 : 6), mid = (boxX + partW) / 2, y = top + H * .72;
      const gaveUp = find(p, 'wait', r, (e) => e.end === 'timeout' && e.t1 <= t).at(-1);
      fog = tag('g', { opacity: Math.min(clamp((t - blind.t0) / .5), clamp((blind.t1 - t) / .4)) },
        rect(boxX, boxY - 4, right - boxX, boxH + 9, { fill: 'var(--soft)' })
        + rect(lineX, boxEnd + 4, right - lineX, bottom - boxY - boxH - 2, { fill: 'var(--soft)' })
        + (gaveUp ? text(orderX + 18, Y(gaveUp.t1) + 5, 'gave up', { size: 13, weight: 650 }) : '')
        + text(mid, y, '?', { size: 64, weight: 650, anchor: 'middle', color: 'var(--sub)' })
        + (narrow ? '' : text(mid, y + 34, 'out of Order’s sight', { size: 15, anchor: 'middle', color: 'var(--sub)' }))
        + (verdict ? rect(-1, 22, 130, 23, { fill: 'var(--bg)' }) : ''));
    }
    all += tag('g', { transform: `translate(${r * (partW + gap)} 0)` }, s + work + results + moving + fog);
  }

  // The present moment.
  const now = Y(t);
  return { h: bottom + 2, s: all + line(0, now, W, now, 'var(--ink)', 1.2, '2 4') };
}
