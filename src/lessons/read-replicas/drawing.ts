import { box, chip, legend, timeline, TROUBLE } from '../../draw/parts';
import { line, rect, text } from '../../draw/svg';
import type { Drawing } from '../lesson';
import { isFlying } from '../script';
import { DATABASES, places, spot, type Database, type Places } from './places';
import type { ReplicaStory } from './story';

/** A comment that isn't there yet. */
const missing = (x: number, y: number, comment: number) => rect(x + .8, y + .8, 19.4, 19.4, { stroke: 'var(--sub)', width: 1.4, dash: '3 3', radius: 3 }) + text(x + 10.5, y + 15.5, `${comment}`, { size: 14, anchor: 'middle', color: 'var(--sub)' });

function drawApp(p: ReplicaStory, s: number, { narrow, appW, H }: Places) {
  const x = narrow ? 6 : 12, size = narrow ? 13.5 : 14.5, { v, bad } = p.get('sees', s)!, note = p.get('note', s);
  const about = p.problem !== 'normal' ? 'Mia sees' : narrow ? 'The page' : 'The page shows';
  let q = box(0, 0, appW, H) + text(x, 22, 'App', { size: narrow ? 14 : 16.5, weight: 650 }) + text(x, 62, about, { size, color: 'var(--sub)' })
    + text(x, 94, `${v}`, { size: narrow ? 30 : 36, weight: 650, color: bad ? 'var(--fail)' : 'var(--ink)' }) + text(x, 113, 'comments', { size, color: 'var(--sub)' });
  if (note?.color === 'wait') q += rect(x, 133, 8, 8, { fill: 'var(--wait)' }) + text(x + 12, 142, note.s, { size, weight: 650 });
  else if (note) q += text(x, 142, note.s, { size, weight: 650, color: `var(--${note.color ?? 'ink'})` });
  return q;
}

/** One database with its comments. The ones that are missing are dashed. */
function drawDatabase(p: ReplicaStory, k: Database, s: number, G: Places) {
  const { narrow, x, w, h, row } = G, y = row[k], pad = narrow ? 6 : 12, size = narrow ? 13.5 : 14.5, replaced = p.get('replaced', s), dead = k === 'P' && p.get('dead', s), has = p.get(k, s)!, newest = p.get(replaced ? 'R1' : 'P', s)!;
  const name = { P: replaced ? 'Old primary' : 'Primary', R1: replaced ? 'New primary' : 'Replica 1', R2: 'Replica 2' }[k];
  let state = '';
  if (dead) state = 'down';
  else if (narrow) state = '';
  else if (k === 'P' || (k === 'R1' && replaced)) state = 'all writes';
  else state = has < newest ? `${newest - has} behind` : 'up to date';
  let q = box(x, y, w, h, dead ? TROUBLE : {}) + text(x + pad, y + 23, name, { size: narrow ? 14 : 16.5, weight: 650 })
    + (state ? text(x + w - pad, y + 23, state, { size, anchor: 'end', color: dead ? 'var(--fail)' : 'var(--sub)', weight: dead ? 650 : 400 }) : '');

  // Only the newest ones fit.
  const room = narrow ? 5 : Math.min(9, Math.floor((w - 2 * pad) / 23)), old = p.get('P', s)!, first = Math.max(1, (dead ? old : Math.max(newest, old)) - room + 1), end = Math.max(has, dead ? has : newest);
  for (let comment = first; comment < first + room && comment <= end; comment++) {
    const cx = x + pad + (comment - first) * 23, cy = y + 42;
    if (comment > has) q += missing(cx, cy, comment);
    else q += dead ? chip(cx, cy, 21, 21, comment, { stroke: 'var(--rule)', width: 1.6 }, { size: 14, color: 'var(--sub)' }) : chip(cx, cy, 21, 21, comment, { fill: 'var(--safe)' }, { size: 14 });
  }
  return q;
}

export function drawStage(p: ReplicaStory, t: number, W: number): Drawing {
  const G = places(W), { narrow } = G, s = p.sim(t);
  const moving = p.flights.filter((f) => isFlying(f, s)).map((f) => {
    const { x, y, w } = spot(G, f, s);
    return chip(x - w / 2, y - 10, w, 20, f.s, { fill: 'var(--move)' }, { size: f.isNumber ? 14 : 13 });
  });
  const key = legend(G.H, W, narrow, [
    [21, narrow ? 'a comment' : 'a comment that’s there', (x, y) => chip(x, y - 2, 21, 21, 3, { fill: 'var(--safe)' }, { size: 14 })],
    [21, narrow ? 'missing' : 'still missing', (x, y) => missing(x, y - 2, 4)],
    [21, 'on its way', (x, y) => chip(x, y - 2, 21, 21, 5, { fill: 'var(--move)' }, { size: 14 })],
  ]);
  return { h: key.h, s: drawApp(p, s, G) + DATABASES.map((k) => drawDatabase(p, k, s, G)).join('') + moving.join('') + key.s };
}

export const axis = (W: number) => ({ x0: W < 560 ? 84 : 96, x1: W - 8 });

/** How many changes each replica is behind, and what the reader sees. */
export function drawTrace(p: ReplicaStory, t: number, W: number): Drawing {
  const { x0, x1, s, at, now, marks, finish } = timeline(p, t, axis(W)), { history } = p, UNIT = 9;
  let q = marks, y = 30;
  for (const k of ['R1', 'R2'] as const) {
    const base = y + 4 * UNIT, moments = [...new Set([0, ...[history.P!, history[k]!, history.replaced ?? []].flat().map((e) => e.t)])].filter((e) => e >= 0 && e <= s).sort((a, b) => a - b);
    q += text(0, base - 4, `Replica ${k[1]}`, { size: 14, weight: 650 }) + line(x0, base + .8, x1, base + .8, 'var(--rule)', 1.4);
    moments.forEach((e, i) => {
      const behind = p.get(p.get('replaced', e) ? 'R1' : 'P', e)! - p.get(k, e)!, a = at(e), b = moments[i + 1] != null ? at(moments[i + 1]) : now;
      if (behind > 0) q += rect(a, base - behind * UNIT, Math.max(1, b - a), behind * UNIT, { fill: 'var(--wait)' });
    });
    y = base + 12;
  }
  q += text(x0, y + 10, 'How many comments are missing', { size: 13.5, color: 'var(--sub)' });
  y += 22;

  const seen = history.sees!.filter((e) => e.t <= s).filter((e, i, all) => !i || e.v.v !== all[i - 1].v.v || e.v.bad !== all[i - 1].v.bad);
  q += text(0, y + 17, p.problem === 'normal' ? 'Page shows' : 'Mia sees', { size: 14, weight: 650 });
  seen.forEach(({ t: from, v: { v, bad } }, i) => {
    const a = at(Math.max(0, from)), b = seen[i + 1] ? at(seen[i + 1].t) : now;
    q += rect(a, y + 2, Math.max(1, b - a - 1.5), 21, { fill: bad ? 'var(--fail)' : 'var(--soft)', radius: 2 })
      + (b - a > 16 ? text((a + b) / 2 - 1, y + 17.5, `${v}`, { size: 14, weight: 650, anchor: 'middle', color: bad ? 'var(--on)' : 'var(--ink)' }) : '');
  });
  return finish(q, y + 26);
}
