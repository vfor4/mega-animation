import { cell, clamp, LABEL_ROOM, LABEL_Y, line, marker, mix, rect, stepMarks, tag, text } from '../../draw/svg';
import type { Drawing } from '../lesson';
import { latest } from '../time';
import { places, spot, type Places } from './places';
import { MAPS, REDUCES, SILENT, splitsOn, WORKERS, type Job, type Run, type Task } from './simulation';
import type { MapReduceStory } from './story';

const EACH = Array.from({ length: WORKERS }, (_, k) => k);
const HOLLOW = { stroke: 'var(--rule)', width: 1.3, dash: '3 3', radius: 2, ink: 'var(--sub)' };

type Look = Parameters<typeof rect>[4] & { ink?: string };
const box = (x: number, y: number, w: number, h: number, dead = false) => rect(x + 1, y + 1, w - 2, h - 2, { fill: 'var(--bg)', stroke: dead ? 'var(--fail)' : 'var(--ink)', width: dead ? 3 : 2, radius: 8 });
/** A small box with a short label. */
const chip = (x: number, y: number, w: number, label: string, { ink = 'var(--on)', ...look }: Look) => rect(x, y, w, 16.5, look) + text(x + w / 2, y + 13, label, { size: 13, weight: 650, anchor: 'middle', color: ink });
const progress = (x: number, y: number, w: number, u: number) => rect(x, y, w, 6, { fill: 'var(--soft)' }) + rect(x, y, w * clamp(u), 6, { fill: 'var(--move)' });

/** One line in the master's list. */
function drawTask(x: Task, kind: 'map' | 'reduce', y: number, s: number, J: Job, G: Places) {
  const { narrow, masterW } = G, now = latest(x.log, s)!, left = narrow ? 29 : 71, lost = now.state === 'idle' && now.t > J.offset && s < now.t + 1.4, running = now.state === 'run', who = now.w.map((k) => `W${k + 1}`).join(', ');
  let q = text(narrow ? 6 : 12, y + 13.5, narrow ? kind[0] + x.i : `${kind} ${x.i}`, { size: 14, weight: running ? 650 : 400 });
  if (lost) q += cell(left, y, 'failed', 17, 17);
  else if (now.state === 'idle') q += rect(left + .7, y + .7, 15.6, 15.6, { stroke: 'var(--rule)', width: 1.4, dash: '3 3' });
  else q += running ? rect(left, y, 17, 17, { fill: 'var(--move)' }) : cell(left, y, 'safe', 17, 17);
  if (narrow && now.w.length > 1 && running) q += text(left + 20, y + 35.5, `+W${now.w[1] + 1}`, { size: 14 });

  let label = '';
  if (lost) label = 'lost';
  else if (running) label = narrow ? `W${now.w[0] + 1}` : who;
  else if (now.state === 'done' && kind === 'map') label = masterW > 185 ? `files on ${who}` : narrow ? who : `on ${who}`;
  else if (now.state === 'done' && !narrow) label = 'done';
  return q + text(left + (narrow ? 20 : 23), y + 13.5, label, { size: 14, color: lost ? 'var(--fail)' : running ? 'var(--ink)' : 'var(--sub)' });
}

function drawMaster(J: Job, s: number, G: Places) {
  const { narrow, masterW, h } = G, x = narrow ? 6 : 12, w = masterW - 2 * x;
  let q = box(0, 0, masterW, h) + text(narrow ? 8 : 12, 20, 'Master', { size: narrow ? 15 : 17, weight: 650 });
  q += J.maps.map((m, i) => drawTask(m, 'map', 32 + i * 22, s, J, G)).join('') + line(x, 169.5, masterW - x, 169.5, 'var(--rule)', 1.2) + J.reduces.map((r, i) => drawTask(r, 'reduce', 177 + i * 22, s, J, G)).join('');
  const lost = J.deadAt.findIndex((t) => t < 1e8), since = J.deadAt[lost];
  if (s >= J.end) q += cell(x, h - 36, 'safe', 17, 17) + text(narrow ? 28 : 35, h - 22.5, narrow ? 'job done' : 'Job done', { size: 14, weight: 650 });
  else if (lost >= 0 && s >= since + .3 && s < J.givenUpAt[lost]) {
    q += text(x, h - 46, narrow ? `W${lost + 1}: silent` : `W${lost + 1} doesn’t answer`, { size: 14, weight: 650, color: 'var(--fail)' })
      + rect(x, h - 36, w, 7, { fill: 'var(--soft)' }) + rect(x, h - 36, w * (1 - (s - since) / SILENT), 7, { fill: 'var(--wait)' });
  }
  return q;
}

/** What a worker does right now, in a few words. */
function status(e: Run | undefined, s: number, narrow: boolean, slow: boolean) {
  if (!e) return 'free';
  if (e.type === 'map') return !narrow && e.read && s < e.read.t1 ? `reads split ${e.id}` : `map ${e.id}`;
  if (slow) return narrow ? `slow, r${e.id}` : `slow, reduce ${e.id}`;
  if (narrow) return `reduce ${e.id}`;
  return `reduce ${e.id} ${s >= e.add ? 'adds up' : s >= e.sort ? 'sorts' : e.fetch.some((f) => f.t0 <= s && s < f.t1) ? 'fetches' : 'waits'}`;
}

function drawWorker(p: MapReduceStory, J: Job, k: number, s: number, G: Places) {
  const { narrow, workerX, workerW, workerH, row } = G, y = row(k), pad = narrow ? 7 : 11, x = workerX + pad, w = workerW - 2 * pad, end = x + w, dead = s >= J.deadAt[k];
  const e = J.runs.findLast((e) => e.w === k && e.t0 <= s && s < e.end), reducing = e?.type === 'reduce', slow = p.bad === 'slow' && k === 1 && s >= J.lastMap && !dead, trouble = dead || (slow && reducing);
  let q = box(workerX, y, workerW, workerH, dead) + text(x, y + 18, narrow ? `W${k + 1}` : `Worker ${k + 1}`, { size: narrow ? 15 : 16, weight: 650 });
  q += text(end, y + 18, dead ? 'dead' : status(e, s, narrow, slow), { size: 14, weight: trouble ? 650 : 400, anchor: 'end', color: trouble ? 'var(--fail)' : e ? 'var(--ink)' : 'var(--sub)' });

  // The splits it has a copy of, and what it works on.
  const top = y + (narrow ? 25 : 28), splits = splitsOn(k), hideSplits = narrow && reducing;
  if (!hideSplits && !dead) splits.forEach((i, j) => {
    const on = e && !reducing && e.id === i;
    q += chip(x + j * 17, top, 15, `${i}`, { stroke: on ? 'var(--move)' : 'var(--ink)', width: on ? 2.4 : 1.3, radius: 2, ink: 'var(--ink)' });
  });
  const bx = hideSplits ? x : x + splits.length * 17 + (narrow ? 5 : 12), bw = end - bx;
  if (e && !reducing) q += progress(bx, top + 5, bw, (s - e.start) / ((e.ok ? e.end : e.start + 3) - e.start));
  if (e && reducing) {
    const step = narrow ? 17.4 : Math.min(18, bw / 6), used = MAPS * step;
    for (let i = 0; i < MAPS; i++) {
      const f = e.fetch.find((f) => f.m === i && f.t0 <= s), ready = e.known[i] && latest(J.maps[i].log, s)!.state === 'done';
      const color = f ? (f.t1 <= s ? 'safe' : 'move') : ready ? 'wait' : null;
      q += chip(bx + i * step, top, step - 2, `${i}`, color ? { fill: `var(--${color})`, radius: 2 } : HOLLOW);
    }
    if (s >= e.sort && !narrow && bw > used + 30) q += progress(bx + used + 6, top + 5, bw - used - 6, (s - e.sort) / (e.end - e.sort));
  }

  // Map results on its own disk, one part for each reducer.
  J.disk.filter((d) => d.w === k && d.t <= s).forEach((d, j) => {
    const dx = x + (narrow ? 0 : j * (w / 2)), dy = y + (narrow ? 46 + j * 18 : 54);
    let px = dx + 21;
    q += text(dx, dy + 13, `m${d.m}`, { size: 13, color: 'var(--sub)' });
    for (let i = 0; i < REDUCES; i++) {
      const pw = J.big(i) > 1 ? (narrow ? 26 : 27) : 14.5;
      q += chip(px, dy, pw, `${i}`, dead ? { stroke: 'var(--fail)', width: 1.4, radius: 2, ink: 'var(--sub)' } : { fill: 'var(--safe)', radius: 2 });
      px += pw + 1.8;
    }
  });
  return q;
}

/** The output files, and the ones that still have a temporary name. */
function drawOutput(p: MapReduceStory, J: Job, s: number, G: Places) {
  const { narrow, outX, outW, h } = G, mid = outX + outW / 2, top = narrow ? 36 : 50, w = outW - (narrow ? 10 : 18), x = outX + (outW - w) / 2;
  let q = box(outX, 0, outW, h) + text(mid, 20, narrow ? 'Out' : 'Output', { size: narrow ? 15 : 17, weight: 650, anchor: 'middle' }) + (narrow ? '' : text(mid, 37, 'in GFS', { size: 14, anchor: 'middle', color: 'var(--sub)' }));
  for (let i = 0; i < REDUCES; i++) {
    const y = top + i * ((h - top) / 4), runs = J.runs.filter((e) => e.type === 'reduce' && e.id === i), done = runs.some((e) => e.end <= s && e.ok), temporary = runs.filter((e) => e.temp <= s && s < e.end);
    q += done
      ? rect(x, y, w, 26, { fill: 'var(--safe)', radius: 3 }) + text(mid, y + 18, `out ${i}`, { size: narrow ? 13 : 14.5, weight: 650, anchor: 'middle', color: 'var(--on)' })
      : rect(x + .7, y + .7, w - 1.4, 24.6, { stroke: 'var(--rule)', width: 1.4, dash: '4 4', radius: 3 });
    if (p.bad !== 'slow' && done) continue;
    // Usually it stands in the place of the file. When a second one is possible, they stand below.
    const lift = temporary.length > 1 || p.bad === 'slow' ? 0 : 30;
    temporary.forEach((e, j) => {
      q += rect(x + 1, y + 30 + j * 21 - lift, w - 2, 18, { fill: 'var(--bg)', stroke: 'var(--move)', width: 1.6, radius: 3 }) + text(mid, y + 43.5 + j * 21 - lift, narrow ? `tmp ${e.w + 1}` : `temp W${e.w + 1}`, { size: 13, anchor: 'middle' });
    });
  }
  return q;
}

/** Messages, pings, and files on the network. */
function drawTravel(p: MapReduceStory, J: Job, s: number, G: Places) {
  const { narrow, masterW, workerX, workerH, row } = G;
  let q = '';
  for (const m of J.messages) {
    if (s < m.t0 || s >= m.t1) continue;
    const w = narrow ? 11 : 52, a = masterW + w / 2 + 2, b = workerX - w / 2 - 2, u = (s - m.t0) / (m.t1 - m.t0), x = m.dir > 0 ? mix(a, b, u) : mix(b, a, u), y = row(m.w) + G.line(m.line);
    q += narrow ? tag('circle', { cx: x, cy: y, r: 5.5, fill: 'var(--move)' }) : chip(x - w / 2, y - 8.5, w, m.s, { fill: 'var(--move)', radius: 4 });
  }
  if (p.bad === 'die') for (const k of EACH) {
    // A ping goes out and comes back. A dead worker doesn't answer.
    const u = (s + k * .23) % 1.7 / .8, busy = J.messages.some((m) => m.w === k && m.line === 3 && m.t0 <= s && s < m.t1);
    if (s < 1 || s >= J.givenUpAt[k] || s >= J.end || u >= 1 || busy || (s - u * .8 >= J.deadAt[k] - .4 && u >= .5)) continue;
    const w = narrow ? 8 : 9, a = masterW + w, b = workerX - w;
    q += tag('circle', { cx: u < .5 ? mix(a, b, u * 2) : mix(b, a, u * 2 - 1), cy: row(k) + workerH - (narrow ? 8 : 7), r: 3.6, fill: 'var(--bg)', stroke: 'var(--sub)', 'stroke-width': 1.6 });
  }
  for (const m of J.moves) {
    const dead = J.deadAt[m.from];
    if (s < m.t0 || s >= m.t1 || (s >= dead && m.t1 > dead)) continue;
    const { x, y, w } = spot(G, m, s);
    q += narrow ? tag('circle', { cx: x, cy: y, r: m.big! > 1 ? 7 : 5.2, fill: 'var(--move)', stroke: 'var(--bg)', 'stroke-width': 1 }) : chip(x - w / 2, y - 8.5, w, m.s, { fill: 'var(--move)', radius: 3 });
  }
  return q;
}

/** What the small boxes mean. */
function drawLegend(top: number, W: number, narrow: boolean): Drawing {
  let x = 0, y = top, s = '';
  const item = (w: number, label: string, draw: (x: number, y: number) => string) => {
    const length = w + 6 + label.length * (narrow ? 6.5 : 6.9);
    if (x + length > W && x) {
      x = 0;
      y += 22;
    }
    s += draw(x, y) + text(x + w + 6, y + 13, label, { size: 14, color: 'var(--sub)' });
    x += length + (narrow ? 12 : 20);
  };
  item(15, 'a copy of split 0', (x, y) => chip(x, y, 15, '0', { stroke: 'var(--ink)', width: 1.3, radius: 2, ink: 'var(--ink)' }));
  item(37, 'from map 0, for reduce 1', (x, y) => text(x, y + 13, 'm0', { size: 13, color: 'var(--sub)' }) + chip(x + 21, y, 15, '1', { fill: 'var(--safe)', radius: 2 }));
  item(15, 'ready to fetch', (x, y) => chip(x, y, 15, '4', { fill: 'var(--wait)', radius: 2 }));
  return { h: y + 20, s };
}

export function drawStage(p: MapReduceStory, t: number, W: number): Drawing {
  const G = places(W), s = p.sim(t), J = p.job(s), legend = drawLegend(G.h + 12, W, G.narrow);
  return { h: legend.h, s: drawMaster(J, s, G) + EACH.map((k) => drawWorker(p, J, k, s, G)).join('') + drawOutput(p, J, s, G) + legend.s + drawTravel(p, J, s, G) };
}

export const axis = (W: number) => ({ x0: W < 560 ? 34 : 76, x1: W - 8 });

/** One row for each worker. */
export function drawTrace(p: MapReduceStory, t: number, W: number): Drawing {
  const { x0, x1 } = axis(W), narrow = W < 560, X = (u: number) => x0 + (x1 - x0) * u / p.end, at = (s: number) => X(p.when(s)), s = p.sim(t), rowY = (k: number) => 50 + k * 31, bottom = rowY(3) + 6;
  const bar = (a: number, b: number, y: number, h: number, color: string, label?: string) => {
    const x = at(a), w = at(Math.min(b, s)) - x;
    if (w <= 0) return '';
    return rect(x + .5, y - h, Math.max(1, w - 1), h, { fill: `var(--${color})`, radius: 1.5 }) + (label && w > (narrow ? 20.5 : 23.5) ? text(x + (narrow ? 2.5 : 5), y - 4.8, label, { size: 13, weight: 650, color: 'var(--on)' }) : '');
  };
  let q = stepMarks(p.steps, X) + EACH.map((k) => text(0, rowY(k) - 3, narrow ? `W${k + 1}` : `Worker ${k + 1}`, { size: 14, weight: 650 }) + line(x0, rowY(k), x1, rowY(k), 'var(--rule)', 1.2)).join('');

  for (const J of p.jobs) {
    for (const e of J.runs) {
      if (e.t0 > s) continue;
      const y = rowY(e.w), color = e.end > s ? 'move' : e.ok ? 'safe' : 'fail';
      if (e.type === 'map') {
        q += bar(e.t0, e.end, y, 18, s >= J.deadAt[e.w] ? 'fail' : color, `m${e.id}`);
        continue;
      }
      // Low while it waits, higher while it fetches, and full height while it sorts and adds up.
      q += rect(at(e.t0), y - 4, Math.max(0, at(Math.min(s, e.sort, e.end)) - at(e.t0)), 4, { fill: 'var(--wait)' }) + e.fetch.map((f) => bar(f.t0, f.t1, y, 11, f.t1 <= s ? 'safe' : 'move')).join('') + bar(e.sort, e.end, y, 18, color, `r${e.id}`);
    }
    if (s >= J.lastMap && p.bad !== 'die') {
      const x = at(J.lastMap);
      q += line(x, 28, x, bottom, 'var(--ink)', 1.2, '2 4') + text(Math.min(x, x1 - 78), bottom + LABEL_Y, 'last map done', { size: 13.5, anchor: 'middle', color: 'var(--sub)' });
    }
    J.deadAt.forEach((d, k) => { if (s >= d) q += text(at(d) + 6, rowY(k) - 4, 'dead', { size: 14, weight: 650, color: 'var(--fail)' }); });
    if (J.offset && s >= J.offset - .3) {
      const x = at(J.offset - .3);
      q += line(x, 6, x, bottom, 'var(--ink)', 2) + text(x + 6, 16, 'with a combiner', { size: 13.5, weight: 650 });
    }
  }
  return { h: bottom + LABEL_ROOM, s: q + marker(X(t), bottom) };
}
