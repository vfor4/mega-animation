import { cell, clamp, cross, ease, line, mix, path, rect, tag, text, type Mark as Sign } from '../../draw/svg';
import type { Drawing } from '../lesson';
import { latest } from '../time';
import { ownWork, SERVICES, type Click, type Mark, type Run, type TracingStory } from './story';

/** What was in the logs already: other clicks, and how long they took in each service. */
const OLD_IDS = ['b2', 'c9', 'd4', 'f1'];
const OLD_TIMES = [[.6, .4, .5, .7], [.5, .3, .4, .6], [.1, .1, .1, .1], [.3, .2, .2, .3], [.2, .1, .1, .2]];

const has = (p: TracingStory, k: Mark, s: number) => p.marks.some((m) => m.k === k && s >= m.a && s < m.b);
const seconds = (v: number) => `${(Math.round(v * 10) / 10).toFixed(1)} s`;

const verdictText = (W: number, y: number, [mark, words]: [Sign, string]) =>
  text(W - 28, y, words, { size: 15, anchor: 'end' }) + cell(W - 21, y - 15, mark, 20, 20);

/** Many clicks, and two ways to choose which traces to keep. */
function drawMany(clicks: Click[], s: number, W: number): Drawing {
  const narrow = W < 560, cols = narrow ? 10 : 20, gap = narrow ? 5 : 8, colW = (W - (cols - 1) * gap) / cols, rowH = 40, height = 40 / cols * rowH;
  const started = clicks.filter((m) => m.a <= s), isProblem = (m: Click) => (m.slow || m.fail) && m.b <= s;
  let q = '', y = 62;

  for (const way of ['keptAtStart', 'keptAtEnd'] as const) {
    const atEnd = way === 'keptAtEnd', kept = started.filter((m) => m[way] && (!atEnd || m.b <= s)).length;
    const problems = started.filter(isProblem), lost = problems.filter((m) => !m[way]).length;
    q += text(0, y - 2, atEnd ? 'Decide at the end' : 'Decide at the start', { size: 17, weight: 650 });
    if (lost) q += verdictText(W, y - 2, ['failed', `kept ${kept}, lost ${lost} problem${lost > 1 ? 's' : ''}`]);
    else if (problems.length) q += verdictText(W, y - 2, ['safe', `kept ${kept}, with every problem`]);
    else if (kept) q += verdictText(W, y - 2, ['safe', `kept ${kept}`]);

    for (const m of started) {
      const x = m.i % cols * (colW + gap), base = y + 12 + (Math.floor(m.i / cols) + 1) * rowH - 6, w = Math.min(colW, 22), bx = x + (colW - w) / 2;
      const h = Math.max(3, (m.slow ? 31 : 7 + (m.d - .3) * 22) * clamp((s - m.a) / (m.b - m.a))), problem = isProblem(m);
      q += line(x, base + .5, x + colW, base + .5, 'var(--rule)', 1);
      if (atEnd && m.b > s) q += rect(bx, base - h, w, h, { fill: 'var(--wait)' });
      else if (m[way]) q += rect(bx, base - h, w, h, { fill: problem ? 'var(--fail)' : 'var(--ink)' });
      else q += rect(bx + 1, base - h, w - 2, h, { stroke: problem ? 'var(--fail)' : 'var(--rule)', width: 1.6, dash: problem ? '3 3' : '' });
      if (m.fail && problem) q += cross(bx + w / 2, base - h - 8, 'var(--fail)', 4);
    }
    y += height;
    if (atEnd) {
      const ly = y + 36;
      q += text(0, ly, `Being held right now: ${started.filter((m) => m.b > s).length}`, { size: 15 })
        + rect(0, ly + 17, 18, 12, { fill: 'var(--ink)' }) + text(24, ly + 28, 'kept', { size: 14.5 })
        + rect(68.75, ly + 17.75, 17, 11, { stroke: 'var(--sub)', width: 1.4 }) + text(92, ly + 28, 'thrown away', { size: 14.5 })
        + rect(184, ly + 17, 18, 12, { fill: 'var(--wait)' }) + text(208, ly + 28, 'being held', { size: 14.5 });
    } else y += 62;
  }
  return { h: y + 72, s: q };
}

/** Everything about the click that runs right now. `u` is the real time since it started, in seconds. */
interface Now { s: number; W: number; narrow: boolean; run: Run | null; u: number; cut: boolean; id: string; idOf(service: number): string }

/** The services with their logs, and the calls between them. */
function drawServices(p: TracingStory, { s, W, narrow, run, u, cut, idOf }: Now) {
  const gap = narrow ? 5 : 16, w = (W - 4 * gap) / 5, mid = (i: number) => i * (w + gap) + w / 2, y = 112, h = 94;
  const showIds = has(p, 'ids', s), ask = has(p, 'ask', s);
  let q = text(0, 60, 'Each service’s own log', { size: 17, weight: 650 }), over = '';

  SERVICES.forEach((name, i) => {
    const x = i * (w + gap), active = run?.spans.some((m) => m.s === i && u >= m.a && u < m.b);
    q += rect(x + 1, y + 1, w - 2, h - 2, { fill: 'var(--bg)', stroke: active ? 'var(--move)' : 'var(--ink)', width: active ? 3 : 2, radius: 8 })
      + text(x + w / 2, y + 20, name, { size: narrow ? 13 : 16, weight: 650, anchor: 'middle' });

    type Entry = { id: string; d: number; mine?: boolean };
    const old = OLD_TIMES[i].map((d, j): Entry => ({ id: OLD_IDS[j], d }));
    const mine = (run?.spans ?? []).filter((m) => m.s === i && m.b <= u).map((m): Entry => ({ id: idOf(i), d: m.b - m.a, mine: true }));
    const log = [...old.slice(0, 2), ...mine, ...(run && u > run.length + .02 ? [old[2]] : [])].slice(-3);
    log.forEach((entry, j) => {
      const ly = y + 42 + j * 19, slow = ask && entry.d > 1, found = showIds && entry.mine;
      if (showIds) q += text(x + (narrow ? 6 : w / 2 - 28), ly, entry.id, { size: 14, weight: found ? 650 : 400, color: found ? 'var(--ink)' : 'var(--sub)' });
      q += text(showIds ? x + w - (narrow ? 5 : w / 2 - 34) : x + w / 2, ly, seconds(entry.d), {
        size: 14, anchor: showIds ? 'end' : 'middle', weight: slow || found ? 650 : 400, color: slow ? 'var(--fail)' : found ? 'var(--ink)' : 'var(--sub)',
      });
      if (found) q += rect(x + 4, ly - 14, w - 8, 19, { stroke: 'var(--move)', width: 2 });
    });
  });

  // The calls carry the ID from service to service.
  if (run) for (const m of run.spans) {
    if (m.p < 0) continue;
    const from = run.spans[m.p].s, a = mid(from), b = mid(m.s), high = Math.min(44, Math.abs(b - a) * .36 + 10);
    const point = (v: number) => [mix(a, b, v), y - 4 - 4 * high * v * (1 - v) * .8];
    const travel = .55 / run.U, there = (u - m.a) / travel, back = (u - m.b) / travel;
    if (u >= m.a && u < m.b + travel) q += path(`M${a} ${y - 4}Q${(a + b) / 2} ${y - 4 - high * 1.6} ${b} ${y - 4}`, 'var(--rule)', 1.6);
    if (there >= 0 && there < 1) {
      const [x, cy] = point(ease(there));
      over += tag('g', { opacity: 1 }, rect(x - 16, cy - 11, 32, 22, { fill: 'var(--move)', radius: 4 }) + text(x, cy + 5, idOf(from), { size: 14, weight: 650, color: 'var(--on)', anchor: 'middle' }));
    }
    if (back >= 0 && back < 1) {
      const [x, cy] = point(1 - ease(back));
      over += tag('circle', { cx: x, cy, r: 5.5, fill: 'var(--safe)' });
    }
  }
  if (cut && u > .3 && u < .3 + 1.5 / run!.U) over += text(mid(3), y - 26, 'ID not understood', { size: 14, weight: 650, anchor: 'middle', halo: true, color: 'var(--fail)' });
  return { q, over };
}

/** The trace: one row for each service. It draws itself while the click runs. */
function drawWaterfall(p: TracingStory, { s, W, narrow, run, u, cut, id }: Now) {
  const y0 = 250, rowH = 28, x0 = narrow ? 112 : 158, x1 = W - 6, bottom = y0 + 5 * rowH;
  const span = run ? (run.kind === 'fixed' ? 2.2 : run.length) : p.bad === 'normal' ? .5 : 3, X = (v: number) => x0 + (x1 - x0) * v / span;
  const broken = cut && u > .3, gap = has(p, 'gap', s);
  let q = text(0, y0 - 14, broken ? 'Traces a7 and k3' : run ? `Trace ${id}` : 'The trace', { size: 17, weight: 650 });
  if (run) {
    q += verdictText(W, y0 - 14, broken ? ['failed', 'broken into two'] : u >= run.length ? [run.length > 1 ? 'wait' : 'safe', `the whole trip: ${seconds(run.length)}`] : ['wait', 'running…']);
  }

  const unit = span < 1 ? .1 : .5;
  for (let v = 0; v <= span + 1e-6; v += unit) {
    q += line(X(v), y0, X(v), bottom + 2, 'var(--rule)', 1, '2 4');
    if (Math.round(v / unit) % 2) continue;
    q += text(X(v), bottom + 18, span < 1 ? v.toFixed(1) + (v ? '' : ' s') : `${v.toFixed(0)} s`, { size: 13.5, anchor: v === 0 ? 'start' : X(v) > x1 - 14 ? 'end' : 'middle', color: 'var(--sub)' });
  }

  SERVICES.forEach((name, i) => {
    const y = y0 + i * rowH + 5, spans = run ? run.spans.filter((m) => m.s === i && m.a <= u) : [], apart = cut && i > 2, last = spans.at(-1);
    let row = text(narrow ? i * 3 : i * 8, y + 14, name, { size: narrow ? 14 : 15, weight: 650, color: last ? 'var(--ink)' : 'var(--sub)' });
    if (last) {
      row += text(x0 - 9, y + 14, apart && u < last.b ? 'k3' : seconds(Math.min(u, last.b) - spans[0].a), { size: 14, anchor: 'end', color: 'var(--sub)' });
      const blame = has(p, 'blame', s) && i === 4;
      for (const x of spans) {
        // Hollow is waiting, and filled is own work.
        row += rect(X(x.a) + .75, y + .75, Math.max(1, X(Math.min(u, x.b)) - X(x.a) - 1.5), 17.5, { fill: 'var(--bg)', stroke: apart ? 'var(--fail)' : 'var(--sub)', width: 1.3, dash: apart ? '5 3' : '' });
        for (const [a, b] of ownWork(run!.spans, x)) {
          if (a < u) row += rect(X(a), y, Math.max(1, X(Math.min(b, u)) - X(a)), 19, { fill: u < b ? 'var(--move)' : blame ? 'var(--fail)' : 'var(--ink)' });
        }
        if (blame) row += text((X(x.a) + X(x.b)) / 2, y + 14.5, '2.4 s of its own work', { size: 14, weight: 650, anchor: 'middle', color: 'var(--on)' });
      }
      const note = (color: string, words: string) => {
        row += rect(X(.3), y - 3, X(2.85) - X(.3), 25, { stroke: color, width: 2.6 }) + text((X(.3) + X(2.85)) / 2, y + 14.5, words, { size: 14, weight: 650, anchor: 'middle' });
      };
      if (i === 2 && has(p, 'stairs', s)) row += rect(X(.1) - 4, y - 4, X(1.67) - X(.1) + 8, 27, { stroke: 'var(--move)', width: 2.6 }) + text(X(1.67) + 10, y + 15, '8 calls', { size: 14, weight: 650, halo: true });
      if (i === 1 && has(p, 'wait1', s)) note('var(--move)', 'only waiting');
      if (i === 1 && gap) note('var(--fail)', 'waiting for…?');
    }
    q += gap && apart ? tag('g', { opacity: .22 }, row) : row;
  });
  if (cut && u > .4 && !gap) q += line(0, y0 + 3 * rowH + 1, W, y0 + 3 * rowH + 1, 'var(--fail)', 2, '6 5');

  const ly = bottom + 42;
  q += rect(0, ly - 11, 22, 13, { fill: 'var(--ink)' }) + text(28, ly, 'own work', { size: 14.5 })
    + rect(104.75, ly - 10.25, 21, 12, { fill: 'var(--bg)', stroke: 'var(--sub)', width: 1.3 }) + text(133, ly, narrow ? 'waiting for another' : 'waiting for another service', { size: 14.5 });
  return { q, h: ly + 8 };
}

export function drawStage(p: TracingStory, t: number, W: number): Drawing {
  const narrow = W < 560, s = p.sim(t), news = latest(p.shop, s);
  const shop = rect(0, 0, W, 34, { fill: 'var(--soft)' }) + text(12, 22, narrow ? 'Shop:' : 'In the shop:', { size: 15, color: 'var(--sub)' })
    + (news ? text(narrow ? 56 : 102, 22, news.s, { size: narrow ? 15 : 16, weight: 650 }) : '');
  if (p.many) {
    const many = drawMany(p.many, s, W);
    return { h: many.h, s: shop + many.s };
  }
  const run = p.runs.findLast((r) => s >= r.r0) ?? null, cut = !!run?.cut && has(p, 'cut', s), id = run && p.runs.indexOf(run) ? 'm9' : 'a7';
  const now: Now = { s, W, narrow, run, u: run ? (s - run.r0) / run.U : -1, cut, id, idOf: (i) => (cut && i > 2 ? 'k3' : id) };
  const services = drawServices(p, now), trace = drawWaterfall(p, now);
  return { h: trace.h, s: shop + services.q + trace.q + services.over };
}
