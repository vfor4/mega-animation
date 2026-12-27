import { clamp, LABEL_ROOM, LABEL_Y, line, marker, MARKER_ROOM, mix, rect, stepMarks, tag, text } from '../../draw/svg';
import type { Drawing } from '../lesson';
import { PARTITIONS, SILENT, valueAt, type Team } from './simulation';
import { unread, type KafkaStory } from './story';

const ALL = Array.from({ length: PARTITIONS }, (_, k) => k);

/** Where everything stands: Order on the left, the partitions in the middle, and the workers on the right. */
function places(p: KafkaStory, W: number) {
  const narrow = W < 560, two = p.teams.length > 1, numberW = narrow ? 15 : 22, orderW = narrow ? 48 : 100, workersW = narrow ? (two ? 116 : 82) : two ? 230 : 150, gap = narrow ? 8 : 16;
  const laneX = orderW + gap, laneW = W - orderW - workersW - 2 * gap, rowH = 64, top = 24, pad = narrow ? 5 : 10, slotGap = narrow ? 2 : 6;
  const slotW = Math.min(40, (laneW - 2 * pad - numberW - (p.slots - 1) * slotGap) / p.slots);
  return {
    narrow, two, orderW, workersW, workersX: W - workersW, laneX, laneW, slotW, laneH: rowH - 15, end: top + PARTITIONS * rowH, h: top + PARTITIONS * rowH + (p.extra ? 58 : 4),
    laneY: (k: number) => top + k * rowH + 13, above: (k: number) => top + k * rowH + 6, slot: (i: number) => laneX + pad + numberW + i * (slotW + slotGap) + slotW / 2,
  };
}
type Places = ReturnType<typeof places>;
/** `s` is the picture, and `over` holds the things that move over it. */
interface Layers { s: string; over: string }

/** One partition with its messages, and the flags that say how far it has been read. */
function drawPartition(p: KafkaStory, k: number, s: number, G: Places, L: Layers) {
  const { narrow, two, orderW, laneX, laneW, laneH, slotW, slot } = G, y = G.laneY(k), my = y + 17, main = p.teams[0].partitions[k], read = valueAt(main.read, s);
  L.s += rect(laneX + 1, y + 1, laneW - 2, laneH - 2, { fill: 'var(--bg)', stroke: 'var(--ink)', width: 2 });

  for (const m of p.messages[k]) {
    const x = slot(m.i);
    if (s >= m.t0 && s < m.t1) {
      const u = (s - m.t0) / .8, turn = .78, above = G.above(k);
      L.over += tag('circle', { cx: u < turn ? mix(orderW + 8, x, u / turn) : x, cy: u < turn ? above : mix(above, my, (u - turn) / (1 - turn)), r: 5.5, fill: 'var(--move)', stroke: 'var(--bg)', 'stroke-width': 1.3 });
    }
    if (s < m.t1) continue;
    const reading = p.teams.some((g) => g.partitions[k].reads.some((r) => r.i === m.i && s >= r.t0 && s < r.t1));
    const reads = main.reads.filter((r) => r.i === m.i && r.t0 <= s), again = !two && reads.length > 1 && reads[0].ok;
    L.s += rect(x - slotW / 2 + 1, my - 12, slotW - 2, 24, two ? { fill: 'var(--bg)', stroke: 'var(--ink)', width: 1.5, radius: 3 } : { fill: m.i < read ? 'var(--safe)' : 'var(--wait)', radius: 3 })
      + text(x, my + 4.8, m.id, { size: narrow ? 13 : 14.5, weight: 650, anchor: 'middle', color: two ? 'var(--ink)' : 'var(--on)' });
    if (reading) L.s += rect(x - slotW / 2 - 1.5, my - 14.5, slotW + 3, 29, { stroke: 'var(--move)', width: 2.8, radius: 4 });
    if (again) L.s += line(x - slotW / 2 + 2, my + 14.5, x + slotW / 2 - 2, my + 14.5, 'var(--fail)', 3);
  }

  // The saved flags stand at the next message to read.
  const flags = p.teams.map((g) => valueAt(g.partitions[k].flag, s)), last = p.slots - 1, foot = y + laneH - 3;
  p.teams.forEach((g, j) => {
    if (s < g.start) return;
    const flag = flags[j], apart = two && flags[0] === flags[1] ? (j ? 1 : -1) * (narrow ? 6 : 8) : 0;
    const x = slot(Math.min(flag, last)) + (flag > last ? slotW + 2 : 0) - slotW / 2 - (narrow ? 1 : 3) + apart;
    L.s += two
      ? rect(x - 7, foot - 14, 14, 14, { fill: 'var(--ink)', radius: 2 }) + text(x, foot - 2.6, g.name[0], { size: 13, weight: 650, anchor: 'middle', color: 'var(--bg)' })
      : line(x, foot, x, foot - 15, 'var(--ink)', 2) + tag('polygon', { points: `${x},${foot - 15} ${x + (flag <= last ? 10 : -10)},${foot - 10.5} ${x},${foot - 6}`, fill: 'var(--ink)' });
  });
  L.s += text(laneX + (narrow ? 11 : 16), y + laneH / 2 + 5, `${k}`, { size: narrow ? 14 : 16, weight: 650, anchor: 'middle', color: 'var(--sub)' });
}

/** The workers of one team. Each box is as tall as the partitions it reads. */
function drawTeam(g: Team, j: number, s: number, G: Places, L: Layers) {
  const { narrow, two, laneY, laneH } = G, gap = narrow ? 6 : 12, w = two ? (G.workersW - gap) / 2 : G.workersW, x = G.workersX + j * (w + gap), mid = x + w / 2;
  const ownerOf = (k: number) => valueAt(g.partitions[k].owner, s), title = narrow ? (two ? g.name : 'Workers') : two ? `Team ${g.name}` : 'Team Email';
  L.s += text(x, 15, title, { size: narrow ? (two ? 13.5 : 15) : 17, weight: 650 });

  for (let k = 0, e = 0; k < PARTITIONS; k = e + 1) {
    const owner = ownerOf(k);
    for (e = k; e + 1 < PARTITIONS && ownerOf(e + 1) === owner;) e++;
    const y = laneY(k), h = laneY(e) + laneH - y, my = y + h / 2;
    if (s < g.start || owner == null) {
      L.s += rect(x + 1, y + 1, w - 2, h - 2, { stroke: 'var(--rule)', width: 1.4, dash: '4 4', radius: 8 });
      if (owner == null) L.s += text(mid, my + 5, narrow ? 'moving' : 'changing hands', { size: narrow ? 13 : 14, anchor: 'middle', color: 'var(--sub)' });
      continue;
    }

    const dead = !!g.die && owner === g.die.w && s >= g.die.t;
    const reading = g.partitions.flatMap((x) => x.reads.map((r) => ({ ...r, id: x.messages[r.i].id }))).find((r) => r.w === owner && s >= r.t0 && s < r.t1);
    L.s += rect(x + 1, y + 1, w - 2, h - 2, { fill: 'var(--bg)', stroke: dead ? 'var(--fail)' : 'var(--ink)', width: dead ? 3 : 2, radius: 8 });
    L.s += narrow && two
      ? text(mid, my - 18, 'Worker', { size: 14, weight: 650, anchor: 'middle' }) + text(mid, my - 1, `${owner}`, { size: 14.5, weight: 650, anchor: 'middle' })
      : text(mid, my - 2, `Worker ${owner}`, { size: narrow ? 14.5 : 16, weight: 650, anchor: 'middle' });
    L.s += text(mid, my + 16, dead ? 'silent' : !reading ? 'free' : narrow ? reading.id : `reading ${reading.id}`, { size: 14, weight: dead ? 650 : 400, anchor: 'middle', color: dead ? 'var(--fail)' : 'var(--sub)' });

    // "I'm still here."
    const beat = !dead && g.die ? clamp(1 - s % 1.1 / .6) : 0;
    if (beat) L.s += tag('circle', { cx: x + w - 13, cy: y + 13, r: 5, fill: 'var(--safe)', opacity: beat });
    if (dead && s < g.die!.t + SILENT) {
      L.s += rect(x + 10, my + 26, w - 20, 7, { fill: 'var(--soft)' }) + rect(x + 10, my + 26, (w - 20) * (1 - (s - g.die!.t) / SILENT), 7, { fill: 'var(--wait)' });
    }
  }
}

export function drawStage(p: KafkaStory, t: number, W: number): Drawing {
  const G = places(p, W), { narrow, orderW, workersX, workersW, laneX, laneY, end } = G, s = p.sim(t), L: Layers = { s: '', over: '' };
  const top = laneY(0), bottom = end - 2, sent = p.messages.flat().filter((m) => m.t0 <= s).length;
  L.s += text(laneX, 15, narrow ? 'Topic “orders”' : 'Topic “orders”, 4 partitions', { size: narrow ? 15 : 17, weight: 650 });
  L.s += rect(1, top, orderW - 2, bottom - top, { fill: 'var(--bg)', stroke: 'var(--ink)', width: 2, radius: 8 })
    + text(orderW / 2, (top + bottom) / 2 - 4, 'Order', { size: narrow ? 14.5 : 17, weight: 650, anchor: 'middle' })
    + text(orderW / 2, (top + bottom) / 2 + 16, `${sent}${narrow ? '' : ' sent'}`, { size: 14, anchor: 'middle', color: 'var(--sub)' });
  for (const k of ALL) drawPartition(p, k, s, G, L);
  p.teams.forEach((g, j) => drawTeam(g, j, s, G, L));

  if (p.extra) {
    const y = end + 4, mid = workersX + workersW / 2;
    L.s += s >= p.extra.t
      ? rect(workersX + 1, y + 1, workersW - 2, 50, { fill: 'var(--bg)', stroke: 'var(--ink)', width: 2, radius: 8 })
        + text(mid, y + 22, `Worker ${p.extra.w}`, { size: narrow ? 14.5 : 16, weight: 650, anchor: 'middle' })
        + text(mid, y + 40, narrow ? 'no work' : 'nothing to do', { size: 14, anchor: 'middle', color: 'var(--sub)' })
      : rect(workersX + 1, y + 1, workersW - 2, 50, { stroke: 'var(--rule)', width: 1.3, dash: '4 4', radius: 8 });
  }
  return { h: G.h, s: L.s + L.over };
}

export const axis = (W: number) => ({ x0: W < 560 ? 80 : 104, x1: W - 8 });

/** How many messages are still unread: in each partition, in all of them, or for each team. */
export function drawTrace(p: KafkaStory, t: number, W: number): Drawing {
  const { x0, x1 } = axis(W), X = (u: number) => x0 + (x1 - x0) * u / p.end, at = (s: number) => X(p.when(s)), s = p.sim(t);
  const two = p.teams.length > 1, one = p.bad === 'more', { die } = p.teams[0], total = (g: Team) => (x: number) => ALL.reduce((a, k) => a + unread(p, g, k, x), 0);
  let rows: { name: string; unread: (s: number) => number }[], height: number, rowY: (i: number) => number;
  if (two) [rows, height, rowY] = [p.teams.map((g) => ({ name: g.name, unread: total(g) })), 30, (i) => 66 + i * 44];
  else if (one) [rows, height, rowY] = [[{ name: 'All 4', unread: total(p.teams[0]) }], 62, () => 92];
  else [rows, height, rowY] = [ALL.map((k) => ({ name: `Partition ${k}`, unread: (x) => unread(p, p.teams[0], k, x) })), 19, (i) => 48 + i * 27];
  const bottom = rowY(rows.length - 1) + 8;

  const cuts = [...new Set([0, ...p.messages.flat().map((m) => m.t1), ...p.teams.flatMap((g) => g.partitions.flatMap((x) => x.read.map((l) => l.t)))])]
    .filter((x) => x >= 0 && x <= p.length).sort((a, b) => a - b).filter((x, i, a) => !i || !(a[i + 1] - x < .16));
  const most = Math.max(3, ...rows.flatMap((r) => cuts.map((c) => r.unread(c + 1e-6))));

  let q = '';
  if (die && s >= die.t) q += rect(at(die.t), 22, at(Math.min(s, die.t + SILENT)) - at(die.t), bottom - 22, { fill: 'var(--soft)' }) + text(at(die.t), bottom + LABEL_Y, 'worker 2 silent', { size: 14 });
  if (one) {
    for (const [a, label] of [[0, '1 worker'], [8, '2'], [14.6, '4'], [p.extra!.t, '5']] as const) {
      if (s >= a) q += line(at(a), bottom - 8, at(a), bottom + LABEL_Y - 14, 'var(--ink)', 1.6) + text(at(a), bottom + LABEL_Y, label, { size: 14 });
    }
  }
  q += stepMarks(p.steps, X) + text(0, 16, 'Unread', { size: 14, color: 'var(--sub)' });

  rows.forEach((row, i) => {
    const y = rowY(i), high = (n: number) => height * n / most;
    q += text(0, y, row.name, { size: 14, weight: 650 }) + line(x0, y, x1, y, 'var(--rule)', 1.2);
    cuts.forEach((a, j) => {
      const n = a > s ? 0 : row.unread(a + 1e-6);
      if (n) q += rect(at(a), y - high(n), at(Math.min(s, cuts[j + 1] ?? p.length)) - at(a) + .4, high(n), { fill: 'var(--wait)' });
    });
    const now = row.unread(s);
    if (now && X(t) < x1 - 20) q += text(X(t) + 7, y - 2, `${now}`, { size: 14, weight: 650 });
  });
  return { h: bottom + (die || one ? LABEL_ROOM : MARKER_ROOM), s: q + marker(X(t), bottom) };
}
