import { clamp, cross, ease, LABEL_ROOM, LABEL_Y, line, marker, mix, rect, stepMarks, tag, text, tick } from '../../draw/svg';
import type { Drawing } from '../lesson';
import { NEVER } from '../time';
import { LEVELS, STATEMENT, type Executed, type Value, type Who } from './database';
import type { TransactionStory } from './story';

const usd = (v: Value) => (typeof v === 'number' ? `$${v}` : v);
const shownAs = (o: Executed, v: Value) => (o.plain ? `${v}` : usd(v));
const waitsAt = (o: Executed, s: number) => o.waits !== undefined && o.waits <= s && s < (o.goesOn ?? NEVER);

/** Where everything stands: the table on top, and below it one box for each transaction. */
function places(p: TransactionStory, W: number) {
  const narrow = W < 560, tableH = 126, gapY = 34, gapX = narrow ? 44 : 92, boxW = (W - gapX) / 2, y0 = tableH + gapY, pad = narrow ? 8 : 14, rowW = (W - 2 * pad) / p.about.rows.length;
  const [small, large] = p.way === 'ver' ? [64, 84] : p.problem === 'skew' ? [52, 66] : p.problem === 'phantom' ? [60, 80] : [46, 66], versionW = narrow ? small : large, versionGap = narrow ? 8 : 18;
  return {
    W, narrow, tableH, boxW, y0, pad, versionW, versionGap, versionY: 50, boxX: { A: 0, B: boxW + gapX }, between: tableH + gapY / 2, h: y0 + 66 + p.run.done.length * 26 - 8,
    versionX: (row: number, i: number) => pad + row * rowW + i * (versionW + versionGap), lineY: (i: number) => y0 + 66 + i * 26,
    lane: (who: Who) => boxW + gapX / 2 + (narrow ? 0 : who === 'A' ? -21 : 21),
  };
}
type Places = ReturnType<typeof places>;

/** The place of a version in its row. When one before it was thrown away, it moves up. */
const slot = (p: TransactionStory, row: number, i: number, s: number) => p.run.rows[row].slice(0, i).reduce((n, v) => n + 1 - clamp((s - v.dead - 1.3) / .4), 0);

/** The versions of one row, who has a lock on it, and which version A and B see. */
function drawRow(p: TransactionStory, row: number, s: number, G: Places) {
  const { narrow, versionW: w, versionGap, versionX, versionY: y } = G, { run } = p, versions = run.rows[row], several = run.rows.length > 1, { name } = p.about.rows[row], left = versionX(row, 0), after = left + name.length * 7;
  if (!versions.some((v) => v.t <= s)) return '';
  let q = text(left, y - 7, name, { size: 14, color: 'var(--sub)' });
  const owner = run.transactions.find((x) => s < x.end && (versions.some((v) => v.by === x && v.t <= s) || run.done.some((o) => o.by === x && o.lockedAt! <= s && o.row === row))), waiting = run.done.find((o) => o.row === row && waitsAt(o, s));
  if (owner) q += text(after + (narrow ? 8 : 12), y - 7, narrow && several ? `lock: ${owner.who}` : `locked by ${owner.who}`, { size: 13.5, weight: 650 });
  if (waiting) q += text(after + (narrow ? (several ? 62 : 92) : 100), y - 7, `${waiting.who} waits`, { size: 13.5, weight: 650, color: 'var(--wait)' });

  versions.forEach((v, i) => {
    if (v.t > s || v.dead <= s - 1.6) return;
    const x = versionX(row, slot(p, row, i, s)), old = v.c <= s && versions.some((u, j) => j > i && u.c <= s), dead = v.dead <= s, numbered = p.way === 'ver', label = usd(v.v) + (numbered ? `${narrow ? '' : ','} v${v.num}` : ''), size = numbered && narrow ? 13 : 15;
    const write = (weight: number, color: string) => text(x + w / 2, y + 19, label, { size, weight, anchor: 'middle', color: `var(--${color})` });
    if (i && !dead) q += line(x - versionGap + (narrow ? 1 : 3), y + 14, x - (narrow ? 1 : 3), y + 14, 'var(--sub)', 1.6);
    if (dead) q += rect(x + 1, y + 1, w - 2, 26, { stroke: 'var(--fail)', width: 2, radius: 4 }) + write(650, 'fail') + line(x + 7, y + 14, x + w - 7, y + 14, 'var(--fail)', 2);
    else if (old) q += rect(x + 1, y + 1, w - 2, 26, { fill: 'var(--bg)', stroke: 'var(--sub)', width: 1.6, radius: 4 }) + write(400, 'sub');
    else q += rect(x, y, w, 28, { fill: v.c <= s ? 'var(--safe)' : 'var(--wait)', radius: 4 }) + write(650, 'on');
  });

  (['A', 'B'] as const).forEach((who, j) => {
    const now = run.sees(who, row, s), before = run.sees(who, row, s - .45);
    if (now < 0) return;
    // When it sees another version than a moment ago, its label slides over.
    let u = 1;
    if (before >= 0 && before !== now) for (let d = 0; d <= .45; d += .03) {
      if (run.sees(who, row, s - d) === now) continue;
      u = d / .45;
      break;
    }
    const x = mix(versionX(row, slot(p, row, before < 0 ? now : before, s)), versionX(row, slot(p, row, now, s)), ease(u)), ly = y + 34 + j * 19;
    q += rect(x + .8, ly + .8, w - 1.6, 15.4, { fill: 'var(--bg)', stroke: 'var(--ink)', width: 1.4, radius: 8 }) + text(x + w / 2, ly + 13, w >= 60 ? `${who} sees` : who, { size: 13, weight: 650, anchor: 'middle' });
  });
  return q;
}

/** The box of A or B. After a failure, it shows the second try. */
function drawTransaction(p: TransactionStory, who: Who, s: number, G: Places) {
  const { narrow, boxW, boxX, y0, h } = G, x = boxX[who], left = x + (narrow ? 8 : 14), now = p.run.transactions.findLast((y) => y.who === who && y.t0! <= s), running = !!now && now.end > s, failed = !!now && !running && !now.ok;
  let state = 'stopped';
  if (!now) state = 'not started';
  else if (running) state = 'running';
  else if (now.ok) state = 'committed';
  else if (now.statements.some((o) => o.kind === 'rollback')) state = 'rolled back';
  return rect(x + 1, y0 + 1, boxW - 2, h - y0 - 2, { fill: 'var(--bg)', stroke: 'var(--ink)', width: 2, radius: 8 })
    + text(left, y0 + 21, `${who}: ${p.about.names[who]}`, { size: narrow ? 14.5 : 16.5, weight: 650 })
    + text(left, y0 + 39, state, { size: 13.5, color: failed ? 'var(--fail)' : running ? 'var(--move)' : 'var(--sub)', weight: failed || running ? 650 : 400 })
    + (narrow ? '' : text(x + boxW - 14, y0 + 21, LEVELS[p.level], { size: 14, anchor: 'end', color: 'var(--sub)' }));
}

/** One statement. Time runs down. */
function drawStatement(o: Executed, s: number, G: Places) {
  if (o.t0 > s) return '';
  const { narrow, boxW, boxX } = G, x = boxX[o.who], y = G.lineY(o.i), running = s < o.t1, waits = waitsAt(o, s), size = narrow ? 13.5 : 15, wording = narrow ? o.short : o.long, says = typeof wording === 'function' ? wording(o.shown!) : wording;
  let result = '';
  if (waits) result = 'waits';
  else if (running || o.error === 'crash') result = '';
  else if (o.error) result = o.error;
  else if (o.result !== undefined) result = shownAs(o, o.result) + (o.numbered ? `, v${o.num}` : '');
  return (running ? rect(x + 4, y - 17, boxW - 8, 24, { fill: 'var(--soft)', radius: 3 }) : '')
    + text(x + (narrow ? 8 : 14), y, says, { size, weight: o.kind === 'commit' || o.kind === 'rollback' ? 650 : 400, color: o.error && !running ? 'var(--fail)' : 'var(--ink)' })
    + (result ? text(x + boxW - (narrow ? 7 : 14), y, result, { size, weight: 650, anchor: 'end', color: waits ? 'var(--wait)' : o.error ? 'var(--fail)' : 'var(--ink)' }) : '');
}

/** Something between the table and a transaction. `up`: to the table. `still`: it waits there. `outline`: a signal, not a value. */
interface Move { t0: number; t1: number; x: number; s: string; up?: boolean; still?: boolean; outline?: boolean }

function movesOf(p: TransactionStory, o: Executed, G: Places): Move[] {
  const { t0, t1, waits } = o, row = o.row ?? 0, s = o.shown === undefined ? '' : shownAs(o, o.shown), middle = G.W / 2, at = (i: number) => G.versionX(row, slot(p, row, i, o.goesOn ?? t1)) + G.versionW / 2;
  switch (o.kind) {
    case 'read': return [{ t0, t1, x: at(o.from!), s }];
    case 'count': return [{ t0, t1, x: middle, s }];
    case 'insert': return [{ t0, t1, x: at(0), s, up: true }];
    case 'commit': return [{ t0, t1, x: middle, s: '✓', up: true, outline: true }];
    case 'rollback': return [{ t0, t1, x: middle, s: 'x', up: true, outline: true }];
    case 'write': {
      const last = p.run.rows[row].length - 1, x = at(o.to ?? Math.min(last, 2)), label = o.plus ? `${o.plus < 0 ? '−' : '+'}${Math.abs(o.plus)}` : s, moves: Move[] = [{ t0, t1: t0 + STATEMENT, x, s: label, up: true }];
      if (waits) moves.push({ t0: waits, t1: o.goesOn ?? NEVER, x: G.narrow ? at(Math.min(last, 1)) : x, s: label, up: true, still: true });
      return moves;
    }
    case 'lock': {
      const asks: Move = { t0, t1: waits ?? t0 + STATEMENT * .5, x: at(0), s: 'lock', up: true, outline: true }, answer: Move = { t0: o.goesOn ?? t0 + STATEMENT * .5, t1, x: at(o.from ?? 0), s };
      return waits ? [asks, { t0: waits, t1: o.goesOn!, x: at(0), s: 'lock', up: true, still: true }, answer] : [asks, answer];
    }
    default: return [];
  }
}

function drawMoves(p: TransactionStory, o: Executed, s: number, G: Places) {
  const w = G.narrow ? 34 : 38, y1 = G.between, lane = G.lane(o.who);
  return movesOf(p, o, G).filter((m) => s >= m.t0 && s < m.t1).map((m) => {
    // Along the gap under the table, then down between the two boxes.
    const start = Math.min(Math.max(m.x, w / 2 + 1), G.W - w / 2 - 1), across = Math.abs(lane - start), u = clamp((s - m.t0) / (m.t1 - m.t0)), d = m.still ? 0 : (m.up ? 1 - u : u) * (across + G.lineY(o.i) - 5 - y1);
    const x = d < across ? start + Math.sign(lane - start) * d : lane, y = d < across ? y1 : y1 + d - across, left = x - w / 2, top = y - 8.5;
    const shape = m.still || !m.outline ? rect(left, top, w, 17, { fill: m.still ? 'var(--wait)' : 'var(--move)', radius: 4 }) : rect(left + .8, top + .8, w - 1.6, 15.4, { fill: 'var(--bg)', stroke: m.s === 'x' ? 'var(--fail)' : 'var(--move)', width: 1.8, radius: 4 });
    if (m.s === '✓') return shape + tick(x, y, 'var(--ink)');
    if (m.s === 'x') return shape + cross(x, y, 'var(--fail)', 3.6);
    return shape + text(x, y + 4.7, m.s, { size: 13, weight: 650, anchor: 'middle', color: m.outline ? 'var(--ink)' : 'var(--on)' });
  }).join('');
}

/** What the small shapes mean. */
function drawLegend(top: number, W: number, narrow: boolean): Drawing {
  let x = 0, y = top, s = '';
  const item = (w: number, label: string, draw: (x: number, y: number) => string) => {
    const length = w + 6 + label.length * (narrow ? 6.8 : 7);
    if (x + length > W && x) {
      x = 0;
      y += 22;
    }
    s += draw(x, y) + text(x + w + 6, y + 13, label, { size: 14, color: 'var(--sub)' });
    x += length + (narrow ? 10 : 20);
  };
  const full = (color: string) => (x: number, y: number) => rect(x, y, 18, 17, { fill: `var(--${color})`, radius: 3 });
  item(18, 'valid', full('safe'));
  item(18, 'not committed yet', full('wait'));
  item(18, 'old version', (x, y) => rect(x + .8, y + .8, 16.4, 15.4, { stroke: 'var(--sub)', width: 1.6, radius: 3 }));
  item(24, 'what B sees', (x, y) => rect(x + .8, y + .8, 22.4, 15.4, { stroke: 'var(--ink)', width: 1.4, radius: 8 }) + text(x + 12, y + 13, 'B', { size: 13, weight: 650, anchor: 'middle' }));
  return { h: y + 20, s };
}

export function drawStage(p: TransactionStory, t: number, W: number): Drawing {
  const G = places(p, W), s = p.sim(t), { done } = p.run, legend = drawLegend(G.h + 12, W, G.narrow);
  return {
    h: legend.h,
    s: rect(1, 1, W - 2, G.tableH - 2, { fill: 'var(--bg)', stroke: 'var(--ink)', width: 2, radius: 8 }) + text(G.pad, 20, `Table “${p.about.table}”`, { size: G.narrow ? 14.5 : 16, weight: 650 })
      + p.about.rows.map((_, i) => drawRow(p, i, s, G)).join('') + drawTransaction(p, 'A', s, G) + drawTransaction(p, 'B', s, G)
      + done.map((o) => drawStatement(o, s, G)).join('') + legend.s + done.map((o) => drawMoves(p, o, s, G)).join(''),
  };
}

export const axis = (W: number) => ({ x0: W < 560 ? 66 : 76, x1: W - 8 });

/** How long each transaction runs, when it waits, and when it looks at the database. */
export function drawTrace(p: TransactionStory, t: number, W: number): Drawing {
  const { x0, x1 } = axis(W), narrow = W < 560, X = (u: number) => x0 + (x1 - x0) * u / p.end, at = (s: number) => X(Math.max(0, p.when(s))), s = p.sim(t), rowY = { A: 54, B: 90 }, { run } = p;
  let q = stepMarks(p.steps, X);
  for (const who of ['A', 'B'] as const) q += text(0, rowY[who] - 3, who, { size: 15, weight: 650 }) + line(x0, rowY[who], x1, rowY[who], 'var(--rule)', 1.2);

  for (const x of run.transactions) {
    if (x.t0 === undefined || x.t0 > s) continue;
    const y = rowY[x.who], end = Math.min(s, x.end);
    q += rect(at(x.t0), y - 16, at(end) - at(x.t0), 16, { fill: `var(--${x.end > s ? 'move' : x.ok ? 'safe' : 'fail'})`, radius: 2 });
    for (const o of run.done) {
      if (o.by !== x || o.waits === undefined || o.waits > s) continue;
      const a = at(o.waits), w = at(Math.min(s, o.goesOn ?? NEVER)) - a;
      q += rect(a, y - 16, w, 16, { fill: 'var(--wait)' }) + (w > 38 ? text(a + 4, y - 4, 'waits', { size: 13, weight: 650, color: 'var(--on)' }) : '');
    }
    x.snapshots.forEach((u, i) => {
      if (u > s) return;
      const a = at(u);
      q += tag('polygon', { points: `${a - 5},${y - 25} ${a + 5},${y - 25} ${a},${y - 17}`, fill: 'var(--ink)' }) + (run.fixed && !i ? line(a, y - 24, at(end), y - 24, 'var(--ink)', 1.6) : '');
    });
  }

  // What is valid, over time.
  const { track } = p.about, y = 126, cuts = [0, ...run.rows.flat().flatMap((v) => [v.c, v.dead]).filter((u) => u > 0 && u < p.length)].sort((a, b) => a - b), parts: { a: number; b: number; v: Value }[] = [];
  cuts.forEach((a, i) => {
    const v = track.value(run, a + 1e-6), b = cuts[i + 1] ?? p.length, last = parts.at(-1);
    if (last && last.v === v) last.b = b;
    else parts.push({ a, b, v });
  });
  q += text(0, y - 3, track.label, { size: 14, weight: 650 });
  for (const { a, b, v } of parts) {
    if (a > s) continue;
    const w = at(Math.min(s, b)) - at(a);
    q += rect(at(a), y - 17, w, 19, { fill: track.bad?.(v) ? 'var(--fail)' : 'var(--safe)', stroke: 'var(--bg)', width: 1 }) + (w > 30 ? text(at(a) + 6, y - 3, track.plain ? `${v}` : usd(v), { size: 14, weight: 650, color: 'var(--on)' }) : '');
  }

  // What the small black triangles mean.
  const bottom = y + 6, ly = bottom + LABEL_Y, meaning = run.fixed ? (narrow ? 'takes its snapshot' : 'takes its snapshot, and keeps it') : narrow ? 'looks at what’s valid now' : 'looks at what’s valid right now';
  q += tag('polygon', { points: `${x0},${ly - 9} ${x0 + 10},${ly - 9} ${x0 + 5},${ly - 1}`, fill: 'var(--ink)' }) + text(x0 + 16, ly, meaning, { size: 14, color: 'var(--sub)' });
  return { h: bottom + LABEL_ROOM, s: q + marker(X(t), bottom) };
}
