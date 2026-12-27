import { cell, cross, line, marker, MARKER_ROOM, rect, stepMarks, tag, text } from '../../draw/svg';
import type { Drawing } from '../lesson';
import { places, SERVERS, spot, type Machine, type Places, type Server } from './places';
import { SILENT, type GfsStory } from './story';
import { CHUNKS, type Facts } from './world';

type Look = NonNullable<Parameters<typeof rect>[4]>;
/** Everything as it is right now. */
type Now = <K extends keyof Facts>(key: K) => Facts[K] | undefined;

const box = (x: number, y: number, w: number, h: number, bad = false) => rect(x + 1, y + 1, w - 2, h - 2, { fill: 'var(--bg)', stroke: bad ? 'var(--fail)' : 'var(--ink)', width: bad ? 3 : 2, radius: 8 });
/** A small box with a label. */
const chip = (x: number, y: number, w: number, h: number, label: string, narrow: boolean, look: Look, ink = 'var(--on)') =>
  rect(x + .8, y + .8, w - 1.6, h - 1.6, look) + text(x + w / 2, y + h / 2 + 4.8, label, { size: narrow ? 13 : 14, weight: 650, anchor: 'middle', color: ink });

const isPair = (p: GfsStory) => p.bad === 'write' || p.bad === 'append';

/** The master: which chunks a file has, and where the copies are. */
function drawMaster(p: GfsStory, s: number, now: Now, G: Places) {
  const { narrow, leftW, masterH: h } = G, crash = p.bad === 'crash', versions = p.bad === 'die', down = p.isDown('M', s), x = narrow ? 7 : 12, w = leftW - 2 * x, size = narrow ? 13 : 14, lease = now('lease');
  let q = box(0, 0, leftW, h, down) + text(x, 20, 'Master', { size: narrow ? 15 : 17, weight: 650 });
  if (down) q += text(leftW - x, 20, 'down', { size: narrow ? 14 : 15.5, weight: 650, anchor: 'end', color: 'var(--fail)' });
  else if (!narrow) q += text(leftW - x, 20, p.bad === 'append' ? 'file /log' : 'file /books', { size: 14, anchor: 'end', color: 'var(--sub)' });

  CHUNKS.forEach((c, i) => {
    const known = now(c), y = 43 + i * 20;
    if (!known) return;
    if (crash && !now('masterMemory')) {
      q += rect(x, y - 11, w, 13, { stroke: 'var(--rule)', width: 1.2, dash: '3 3', radius: 2 });
      return;
    }
    q += text(x, y, narrow ? c : `chunk ${i + 1}`, { size, weight: 650 }) + (versions ? text(x + (narrow ? 19 : 58), y, `v${known.v}`, { size, color: 'var(--sub)' }) : '');
    const left = x + (narrow ? (versions ? 41 : 26) : versions ? 82 : 66);
    if (!known.servers.length) q += text(left, y, 'where?', { size, color: 'var(--fail)', weight: 650 });
    known.servers.forEach((k, j) => {
      const leads = c === 'c2' && lease === k, sx = left + j * (narrow ? 17 : 29);
      if (leads) q += rect(sx - 4, y - 13, narrow ? 15 : 26, 17, { fill: 'var(--ink)', radius: 3 });
      q += text(sx, y, narrow ? `${k}` : `S${k}`, { size, weight: leads ? 650 : 400, color: leads ? 'var(--bg)' : 'var(--ink)' });
    });
  });
  if (lease && !crash) q += text(x, h - 14, narrow ? `lease: S${lease}` : `lease: server ${lease}`, { size, color: 'var(--sub)' });
  if (crash) q += drawDisk(now, G, x);
  if (now('stale') && now('server3')!.length) q += text(x, h - 14, narrow ? 'S3: too old' : 'S3 is out of date', { size, weight: 650, color: 'var(--fail)' });

  const lost = p.outages.find((o) => o.k === 3);
  if (lost && s >= lost.a + .4 && s < lost.a + SILENT) {
    q += text(x, h - 24, narrow ? 'S3: silent' : 'S3 doesn’t answer', { size, weight: 650, color: 'var(--fail)' })
      + rect(x, h - 17, w, 6, { fill: 'var(--soft)' }) + rect(x, h - 17, w * (1 - (s - lost.a) / SILENT), 6, { fill: 'var(--wait)' });
  }
  return q;
}

/** What the master has on its own disk: a checkpoint, and the log since then. */
function drawDisk(now: Now, { narrow, leftW, masterH }: Places, x: number) {
  const replay = now('replay'), y = masterH - 29, look = (busy: boolean): Look => ({ fill: busy ? 'var(--move)' : 'var(--safe)', radius: 2 }), first = x + (narrow ? 28 : 46);
  return line(x, masterH - 38, leftW - x, masterH - 38, 'var(--rule)', 1.2) + text(x, y + 14, narrow ? 'disk' : 'on disk', { size: 13, color: 'var(--sub)' })
    + chip(first, y, narrow ? 18 : 74, 18, narrow ? '✓' : 'checkpoint', narrow, look(replay === 1))
    + now('log')!.map((c, i) => chip(first + (narrow ? 20 : 76) + i * (narrow ? 22 : 24), y, narrow ? 20 : 22, 18, c, narrow, look(replay === 2))).join('');
}

function drawClients(p: GfsStory, now: Now, G: Places) {
  const { narrow, leftW, clientY: y, h } = G, two = isPair(p), x = narrow ? 7 : 12, size = narrow ? 13 : 14;
  let q = box(0, y, leftW, h - y) + text(x, y + 20, two ? 'Clients' : 'Client', { size: narrow ? 15 : 17, weight: 650 });
  (['A', 'B'] as const).forEach((who, i) => {
    const does = now(who);
    if (!does) return;
    const cy = y + 30 + i * 48, cx = x + (two ? (narrow ? 14 : 18) : 0);
    if (two) q += text(x, cy + 15, who, { size: narrow ? 15 : 16, weight: 650 });
    q += cell(cx, cy, does.mark, 20, 20) + text(cx + (narrow ? 24 : 27), cy + 15, narrow ? does.short : does.long, { size, color: does.mark === 'failed' ? 'var(--fail)' : 'var(--ink)' });
  });
  if (now('cache')) q += text(x, y + 74, narrow ? 'knows:' : 'It remembers:', { size, color: 'var(--sub)' }) + text(x, y + 92, narrow ? 'c2 on 2 3 4' : 'chunk 2: S2, S3, S4', { size, weight: 650 });
  return q;
}

function drawServer(p: GfsStory, k: Server, s: number, now: Now, G: Places) {
  const { narrow, serverX, serverW, serverH, row } = G, y = row(k), x = serverX + (narrow ? 7 : 12), end = serverX + serverW - (narrow ? 7 : 12), dead = p.isDown(k, s), records = now(`places${k}`), failed = k === 4 && now('failed');
  let q = box(serverX, y, serverW, serverH, dead || failed) + text(x, y + 20, narrow ? `S${k}` : `Server ${k}`, { size: narrow ? 15 : 16, weight: 650 });
  const role = dead ? 'dead' : failed ? (narrow ? 'failed' : 'write failed') : records && now('lease') === k ? 'primary' : '';
  if (role) q += text(end, y + 20, role, { size: narrow ? 13.5 : 14.5, weight: 650, anchor: 'end', color: dead || failed ? 'var(--fail)' : 'var(--ink)' });
  if (records) return q + drawRecords(records, k, now, narrow, x, y, end);

  // The copies it has.
  const copies = now(`server${k}`)!, full = Math.min(66, (end - x - 8) / 4 - 2), w = narrow ? (copies.length > 3 ? 31 : 40) : full;
  if (!copies.length) q += text(x, y + 52, 'empty', { size: narrow ? 13 : 14, color: 'var(--sub)' });
  copies.forEach((c, i) => {
    const cx = x + i * (w + (narrow ? 1.5 : 4)), rot = k === 3 && c.c === 'c2' ? now('rot') : 0, old = p.bad === 'die' && k === 3 && now('stale'), label = p.bad === 'die' ? `${c.c} v${c.v}` : c.c;
    q += dead ? chip(cx, y + 32, w, 28, label, narrow, { stroke: 'var(--fail)', width: 1.5, radius: 3 }, 'var(--sub)') : chip(cx, y + 32, w, 28, label, narrow, { fill: rot === 2 || old ? 'var(--fail)' : 'var(--safe)', radius: 3 });
    if (rot === 1) q += rect(cx + w - 11, y + 36, 6, 20, { fill: 'var(--fail)', stroke: 'var(--bg)', width: 1 });
  });
  return q;
}

/** One chunk, place by place, and the data that waits in memory. */
function drawRecords(records: string[], k: Server, now: Now, narrow: boolean, x: number, y: number, end: number) {
  const left = x + (narrow ? 0 : 24), w = Math.min(narrow ? 29 : 44, (end - left) / records.length);
  let q = narrow ? '' : text(x, y + 44, 'c2', { size: 14, color: 'var(--sub)' });
  records.forEach((r, i) => {
    const cx = left + i * w;
    if (r === '') q += rect(cx + .8, y + 28.8, w - 3.6, 20.4, { stroke: 'var(--rule)', width: 1.3, dash: '3 3', radius: 2 });
    else if (r === '!') q += rect(cx + .8, y + 28.8, w - 3.6, 20.4, { stroke: 'var(--fail)', width: 2, radius: 2 }) + cross(cx + w / 2 - 1, y + 39, 'var(--fail)', 4);
    else if (r === 'old' || r === 'X') q += chip(cx, y + 28, w - 2, 22, r, narrow, { stroke: 'var(--ink)', width: 1.3, radius: 2 }, 'var(--ink)');
    else q += chip(cx, y + 28, w - 2, 22, r.length > 1 ? `${r[0]}${narrow ? '' : ' '}${r[1]}` : r, narrow, { fill: now('marks') && i === 2 ? 'var(--fail)' : 'var(--safe)', radius: 2 });
  });
  const memory = Object.entries(now(`memory${k}`) ?? {});
  if (memory.length) q += text(x, y + 68, narrow ? 'mem' : 'in memory', { size: 13, color: 'var(--sub)' });
  memory.forEach(([who, pieces], i) => {
    const cx = x + (narrow ? 33 : 70) + i * 26, part = pieces / 3;
    q += rect(cx + .8, y + 54.8, 20.4, 16.4, { stroke: 'var(--wait)', width: 1.6, radius: 2 }) + rect(cx, y + 54 + 18 * (1 - part), 22, 18 * part, { fill: 'var(--wait)', radius: 2 })
      + text(cx + 11, y + 67.6, who, { size: 13.5, weight: 650, anchor: 'middle', color: part > .9 ? 'var(--on)' : 'var(--ink)' });
  });
  return q;
}

/** Messages and data on their way. */
function drawFlights(p: GfsStory, s: number, G: Places) {
  const { narrow } = G;
  return p.flights.map((f) => {
    if (s < f.t0 || s >= f.t1 || p.isDown(f.a, f.t0 + .01)) return '';
    const { x, y, w, h } = spot(G, f, s), color = f.bad ? 'var(--fail)' : 'var(--move)';
    if (f.data) return rect(x - w / 2, y - h / 2, w, h, { fill: color, radius: 2 }) + (narrow && f.s.length > 1 ? '' : text(x, y + 4.6, f.s, { size: 13, weight: 650, anchor: 'middle', color: 'var(--on)' }));
    if (narrow) return tag('circle', { cx: x, cy: y, r: 3.8, fill: 'var(--bg)', stroke: color, 'stroke-width': 2 });
    return rect(x - w / 2 + .8, y - h / 2 + .8, w - 1.6, h - 1.6, { fill: 'var(--bg)', stroke: color, width: 1.6, radius: 4 }) + text(x, y + 4.5, f.s, { size: 13, weight: f.beat ? 400 : 650, anchor: 'middle', color: f.bad ? 'var(--fail)' : 'var(--ink)' });
  }).join('');
}

/** What the small shapes mean. */
function drawLegend(p: GfsStory, top: number, W: number, narrow: boolean): Drawing {
  let x = 0, y = top, s = '';
  const item = (w: number, label: string, draw: (x: number, y: number) => string) => {
    const length = w + 6 + label.length * (narrow ? 6.5 : 6.9);
    if (x + length > W && x) {
      x = 0;
      y += 22;
    }
    s += draw(x, y) + text(x + w + 6, y + 13, label, { size: 14, color: 'var(--sub)' });
    x += length + (narrow ? 15 : 20);
  };
  item(narrow ? 10 : 26, 'small message', (x, y) => (narrow ? tag('circle', { cx: x + 5, cy: y + 8.5, r: 3.8, fill: 'none', stroke: 'var(--move)', 'stroke-width': 2 }) : rect(x + .8, y + .8, 24.4, 15, { stroke: 'var(--move)', width: 1.6, radius: 4 })));
  item(17, 'data', (x, y) => rect(x, y, 17, 17, { fill: 'var(--move)', radius: 2 }));
  if (isPair(p)) item(17, 'waits in memory', (x, y) => rect(x, y, 17, 17, { fill: 'var(--wait)', radius: 2 }));
  else item(24, 'a copy of chunk 2', (x, y) => rect(x, y, 24, 17, { fill: 'var(--safe)', radius: 3 }) + text(x + 12, y + 13, 'c2', { size: 13, weight: 650, anchor: 'middle', color: 'var(--on)' }));
  return { h: y + 20, s };
}

export function drawStage(p: GfsStory, t: number, W: number): Drawing {
  const G = places(W), s = p.sim(t), now: Now = (key) => p.get(key, s), legend = drawLegend(p, G.h + 12, W, G.narrow);
  return { h: legend.h, s: drawMaster(p, s, now, G) + drawClients(p, now, G) + SERVERS.map((k) => drawServer(p, k, s, now, G)).join('') + legend.s + drawFlights(p, s, G) };
}

export const axis = (W: number) => ({ x0: W < 560 ? 54 : 76, x1: W - 8 });

/** One row for each machine. Thin: small messages. Thick: data. */
export function drawTrace(p: GfsStory, t: number, W: number): Drawing {
  const { x0, x1 } = axis(W), narrow = W < 560, X = (u: number) => x0 + (x1 - x0) * u / p.end, at = (s: number) => X(p.when(s)), s = p.sim(t), rowY = (i: number) => 44 + i * 25;
  const rows: { name: string; machines: Machine[] }[] = [{ name: isPair(p) ? 'Clients' : 'Client', machines: ['A', 'B'] }, { name: 'Master', machines: ['M'] }, ...SERVERS.map((k) => ({ name: narrow ? `S${k}` : `Server ${k}`, machines: [k] }))];
  let q = stepMarks(p.steps, X), bottom = rowY(5) + 6;

  rows.forEach(({ name, machines }, i) => {
    const y = rowY(i);
    q += text(0, y - 1, name, { size: 14, weight: 650 }) + line(x0, y, x1, y, 'var(--rule)', 1.2);
    for (const f of p.flights) {
      if (!(machines.includes(f.a) || machines.includes(f.b)) || f.t0 > s || p.isDown(f.a, f.t0 + .01)) continue;
      const a = at(f.t0), w = Math.max(1.5, at(Math.min(s, f.t1)) - a);
      q += f.data ? rect(a, y - 15, w + .3, 15, { fill: f.t1 <= s ? 'var(--safe)' : 'var(--move)' }) : rect(a, y - 4, w, 4, { fill: f.bad ? 'var(--fail)' : 'var(--sub)' });
    }
    for (const o of p.outages) {
      if (!machines.includes(o.k) || s < o.a) continue;
      const a = at(o.a), w = at(Math.min(s, o.b)) - a;
      q += rect(a, y - 3, w, 3, { fill: 'var(--fail)' }) + (w > 34 ? text(a + 4, y - 6, o.k === 'M' ? 'down' : 'dead', { size: 13.5, weight: 650, color: 'var(--fail)' }) : '');
    }
  });

  // How many copies of a chunk the master knows.
  if (p.bad === 'die') (['c2', 'c3'] as const).forEach((c, j) => {
    const y = rowY(6 + j) + 8, list = p.history[c]!.filter((e, i, all) => !i || e.v.servers.length !== all[i - 1].v.servers.length);
    q += text(0, y - 3, narrow ? c : `Copies ${c}`, { size: 14, weight: 650 });
    list.forEach((e, i) => {
      const a = Math.max(0, e.t), b = Math.min(s, list[i + 1]?.t ?? p.length), n = e.v.servers.length;
      if (b <= a) return;
      const w = at(b) - at(a);
      q += rect(at(a), y - 17, w, 18, { fill: n < 3 ? 'var(--wait)' : 'var(--safe)', stroke: 'var(--bg)', width: .8 }) + (w > 14 ? text(at(a) + 5, y - 3.5, `${n}`, { size: 13.5, weight: 650, color: 'var(--on)' }) : '');
    });
    bottom = y + 4;
  });
  return { h: bottom + MARKER_ROOM, s: q + marker(X(t), bottom) };
}
