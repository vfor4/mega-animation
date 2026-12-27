import { box, chip, dot, emptyBox, legend, timeline, TROUBLE } from '../../draw/parts';
import { clamp, LABEL_Y, line, mix, rect, text } from '../../draw/svg';
import type { Drawing } from '../lesson';
import { current, TO_BALANCER, TO_SERVER, type ReleaseStory, type Request, type State } from './story';

/** An error needs this long for its way back. */
const BACK = .5, TABLE_H = 88;

/** From left to right: the users, the load balancer, the servers. The table of the database stands below. */
function places(W: number, p: ReleaseStory) {
  const narrow = W < 560, hasTable = p.problem === 'column', usersW = narrow ? 58 : Math.round(W * .16), balancerW = narrow ? 70 : Math.round(W * .2), balancerX = usersW + (narrow ? 25 : Math.round(W * .09)), serverX = balancerX + balancerW + (narrow ? 30 : Math.round(W * .11));
  const serverH = hasTable ? 56 : 46, step = serverH + 8, h = Math.max(p.problem === 'one' ? 170 : p.servers.length * step - 8, 150);
  return { W, narrow, hasTable, usersW, balancerX, balancerW, serverX, serverW: W - serverX, serverH, row: (i: number) => i * step, h, H: h + (hasTable ? 102 : 0), pad: narrow ? 6 : 12, title: narrow ? 14 : 16.5 };
}
type Places = ReturnType<typeof places>;

function drawUsers(p: ReleaseStory, s: number, { narrow, usersW, h, pad, title }: Places) {
  const done = p.requests.filter((r) => r.t2 + (r.ok ? 0 : BACK) <= s), errors = done.filter((r) => !r.ok).length, big = { size: narrow ? 17 : 20, weight: 650 }, small = { size: narrow ? 13 : 14, color: 'var(--sub)' };
  return box(0, 0, usersW, h) + text(pad, 21, 'Users', { size: title, weight: 650 }) + text(pad, 46, `${done.length - errors}`, big) + text(pad, 63, narrow ? 'fine' : 'answered', small)
    + text(pad, 92, `${errors}`, { ...big, color: errors ? 'var(--fail)' : 'var(--ink)' }) + text(pad, 109, 'errors', small);
}

function drawBalancer(p: ReleaseStory, s: number, { narrow, balancerX, balancerW, h, title }: Places) {
  const x = balancerX + balancerW / 2, style = { size: title, weight: 650, anchor: 'middle' }, share = current(p.share, s).v;
  let q = box(balancerX, 0, balancerW, h);
  if (p.problem === 'one') q += text(x, 21, 'Proxy', style);
  else q += narrow ? text(x, 21, 'Load', style) + text(x, 38, 'balancer', { ...style, size: 13.5 }) : text(x, 21, 'Load balancer', style);
  return share === null ? q : q + text(x, narrow ? 66 : 54, narrow ? `v2: ${share * 100}%` : `${share * 100}% to v2`, { ...style, size: narrow ? 13 : 15 });
}

function serverName(problem: string, i: number, narrow: boolean) {
  if (problem === 'one') return i ? 'New' : 'Old';
  if (problem !== 'blue') return narrow ? `S${i + 1}` : `Server ${i + 1}`;
  return i < 3 ? (narrow ? `B${i + 1}` : `Blue ${i + 1}`) : narrow ? `G${i - 2}` : `Green ${i - 2}`;
}
const SAYS: Record<State, string> = { running: 'running', standby: 'standby', finishes: 'finishes', starts: 'starts', check: 'health check', stopped: 'stopped', empty: '' };

const versionChip = (x: number, y: number, w: number, h: number, version: number, size?: number) =>
  (version === 1 ? chip(x, y, w, h, 'v1', { fill: 'var(--bg)', stroke: 'var(--sub)', width: 1.6 }, { color: 'var(--ink)', size }) : chip(x, y, w, h, `v${version}`, { fill: 'var(--safe)' }, { size }));

function drawServer(p: ReleaseStory, i: number, s: number, { narrow, hasTable, serverX: x, serverW: w, serverH: h, row, pad }: Places) {
  const { state, version, from, to } = current(p.servers[i], s), y = row(i), stopped = state === 'stopped';
  if (state === 'empty') return emptyBox(x, y, w, h);
  const baseline = y + (hasTable ? 22 : 28.5), nameW = p.problem === 'one' ? (narrow ? 30 : 42) : narrow ? 22 : 70, small = narrow ? 13.5 : 14.5;
  let q = box(x, y, w, h, stopped ? TROUBLE : {}) + text(x + pad, baseline, serverName(p.problem, i, narrow), { size: narrow ? 14.5 : 16, weight: 650 }) + versionChip(x + pad + nameW, y + (hasTable ? 7 : 14), 30, 19, version, 14)
    + text(x + w - pad, baseline, narrow && state === 'check' ? 'healthy?' : SAYS[state], { size: small, anchor: 'end', weight: stopped ? 650 : 400, color: stopped ? 'var(--fail)' : state === 'running' ? 'var(--ink)' : 'var(--sub)' });
  if (state === 'starts') q += rect(x + pad, y + h - 9, w - 2 * pad, 4, { fill: 'var(--soft)' }) + rect(x + pad, y + h - 9, (w - 2 * pad) * clamp((s - from!) / (to! - from!)), 4, { fill: 'var(--move)' });
  else if (hasTable) q += text(x + pad, y + 43, version === 1 ? 'uses name' : version === 2 && p.way === 'small' ? (narrow ? 'writes both' : 'writes both, reads name') : 'uses full_name', { size: small, color: 'var(--sub)' });
  return q;
}

function drawTable(p: ReleaseStory, s: number, { W, narrow, h, pad }: Places) {
  const { columns, copied } = current(p.table, s), y = h + 14, w = narrow ? 92 : 120, left = narrow ? pad : 150;
  return box(0, y, W, TABLE_H)
    + (narrow ? text(W - pad, y + 20, 'Table', { size: 14, weight: 650, anchor: 'end' }) + text(W - pad, y + 37, '“users”', { size: 14, anchor: 'end', color: 'var(--sub)' }) : text(pad, y + 22, 'Table “users”', { size: 16, weight: 650 }))
    + columns.map((column, i) => {
      const x = left + i * (w + 6);
      return text(x + 8, y + 20, column, { size: narrow ? 14 : 15, weight: 650 }) + ['Mia', 'Tom', 'Eva'].map((name, k) => {
        const filled = column === 'name' || k < copied, top = y + 26.7 + k * 19;
        return rect(x + .7, top, w - 1.4, 17, { stroke: filled ? 'var(--ink)' : 'var(--rule)', width: 1.2, dash: filled ? '' : '3 3', radius: 2 }) + (filled ? text(x + 8, top + 13.1, name, { size: 13.5 }) : '');
      }).join('');
    }).join('');
}

/** A request on its way, or its error on the way back. */
function drawRequest(r: Request, s: number, { usersW, balancerX, balancerW, serverX, serverH, row, h }: Places) {
  if (s < r.t0) return '';
  // Three lanes, so that requests don't cover each other.
  const lane = 130 + (r.i % 3) * 13 - (h < 160 ? 8 : 0), users = usersW + 8, before = balancerX - 8, after = balancerX + balancerW + 8, server = serverX - 8;
  if (s < r.t1) return dot(mix(users, before, (s - r.t0) / TO_BALANCER), lane, 'move');
  if (r.server === undefined) return s < r.t1 + BACK ? dot(mix(before, users, (s - r.t1) / BACK), lane - 44, 'fail') : '';
  const y = row(r.server) + serverH / 2 - 5;
  if (s < r.t2) return dot(mix(after, server, (s - r.t1) / TO_SERVER), y, 'move');
  return !r.ok && s < r.t2 + BACK ? dot(mix(server, after, (s - r.t2) / BACK), y + 13, 'fail') : '';
}

export function drawStage(p: ReleaseStory, t: number, W: number): Drawing {
  const G = places(W, p), s = p.sim(t), key = legend(G.H, W, G.narrow, [
    [28, 'old version', (x, y) => versionChip(x, y, 28, 17, 1)], [28, 'new version', (x, y) => versionChip(x, y, 28, 17, 2)], [12, 'error', (x, y) => dot(x + 6, y + 8.5, 'fail')],
  ]);
  return {
    h: key.h,
    s: drawUsers(p, s, G) + drawBalancer(p, s, G) + p.servers.map((_, i) => drawServer(p, i, s, G)).join('') + (G.hasTable ? drawTable(p, s, G) : '') + p.requests.map((r) => drawRequest(r, s, G)).join('') + key.s,
  };
}

export const axis = (W: number) => ({ x0: W < 560 ? 60 : 76, x1: W - 8 });

/** Who answered the requests, and how many got an error. */
export function drawTrace(p: ReleaseStory, t: number, W: number): Drawing {
  const { x0, x1, s, at, now, marks, finish } = timeline(p, t, axis(W)), base = 96, SPAN = .8, UNIT = 56 / 3;
  let q = marks + text(0, 58, 'Requests', { size: 14, weight: 650 }) + line(x0, base, x1, base, 'var(--rule)', 1.2);
  for (let from = 0; from < s; from += SPAN) {
    const list = p.requests.filter((r) => r.t2 >= from && r.t2 < from + SPAN && r.t2 <= s), x = at(from), w = Math.min(Math.max(1.5, at(Math.min(from + SPAN, p.length)) - x - 1), Math.max(1.5, now - x));
    let y = base;
    for (const [n, color] of [[list.filter((r) => r.ok && r.version === 1).length, 'sub'], [list.filter((r) => r.ok && r.version! > 1).length, 'safe'], [list.filter((r) => !r.ok).length, 'fail']] as const) {
      if (!n) continue;
      y -= n * UNIT;
      q += rect(x, y, w, n * UNIT - 1, { fill: `var(--${color})` });
    }
  }
  const bottom = base + 4, y = bottom + LABEL_Y;
  let x = x0;
  for (const [label, color] of [['v1', 'sub'], [p.way === 'small' ? 'v2 and v3' : 'v2', 'safe'], ['error', 'fail']]) {
    q += rect(x, y - 10, 11, 11, { fill: `var(--${color})` }) + text(x + 16, y, label, { size: 14, color: 'var(--sub)' });
    x += 30 + label.length * 7.4;
  }
  return finish(q, bottom, true);
}
