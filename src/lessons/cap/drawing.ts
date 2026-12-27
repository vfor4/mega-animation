import { box, chip, fullSquare, legend, timeline, TROUBLE } from '../../draw/parts';
import { cross, line, rect, text, tick } from '../../draw/svg';
import type { Drawing } from '../lesson';
import { isFlying, progress } from '../script';
import { places, spot, type Places, type Server, type User } from './places';
import type { CapStory } from './story';

const nameOf = (p: CapStory, user: User) => (user === 'tom' ? 'Tom' : p.problem === 'ask' ? 'Shop' : 'Mia');
const sizes = (narrow: boolean) => ({ pad: narrow ? 6 : 12, title: narrow ? 14 : 16, small: narrow ? 13.5 : 14.5 });

/** What somebody says or does right now. */
function remark(p: CapStory, k: Server | User, s: number, x: number, y: number, size: number) {
  const now = p.get(`says${k}`, s);
  return now?.s ? text(x, y, now.s, { size, color: `var(--${now.color ?? 'sub'})`, weight: now.color ? 650 : 400 }) : '';
}

function drawUser(p: CapStory, user: User, s: number, G: Places) {
  const { narrow, userW, h, row, tomAt } = G, { pad, title, small } = sizes(narrow), y = row(user === 'mia' ? 'A' : tomAt), request = p.requests.findLast((r) => r.user === user && r.a <= s), waits = request && (request.b === undefined || s < request.b);
  const wish = p.get(`says${user}`, s)?.s;
  return box(0, y, userW, h) + text(pad, y + 23, nameOf(p, user), { size: title, weight: 650 })
    + (waits
      ? text(pad, y + 49, wish?.startsWith('wants') ? wish : 'asks', { size: small, color: 'var(--sub)' }) + text(pad, y + 68, 'waits …', { size: small, color: 'var(--sub)' })
      : remark(p, user, s, pad, y + 49, small));
}

function drawServer(p: CapStory, k: Server, s: number, G: Places) {
  const { narrow, x, w, h, row } = G, { pad, title, small } = sizes(narrow), y = row(k), { v, wrong } = p.get(`value${k}`, s)!, dead = k === 'C' && p.get('dead', s), cart = Array.isArray(v);
  let q = box(x, y, w, h, dead ? TROUBLE : {}) + text(x + pad, y + 23, `Server ${k}`, { size: title, weight: 650 }) + (dead ? text(x + w - pad, y + 23, 'down', { size: small, anchor: 'end', weight: 650, color: 'var(--fail)' }) : '');
  let cx = x + pad;
  for (const thing of cart ? v : [v]) {
    const cw = cart ? Math.round(thing.length * (narrow ? 6.2 : 7) + (narrow ? 8 : 14)) : thing.length * 9 + 14, color = wrong ? 'fail' : p.same(s) ? 'safe' : 'wait';
    q += dead ? chip(cx, y + 32, cw, 23, thing, { stroke: 'var(--rule)', width: 1.6 }, { color: 'var(--sub)', size: 15 }) : chip(cx, y + 32, cw, 23, thing, { fill: `var(--${color})` }, { size: cart ? (narrow ? 13 : 14) : 15 });
    cx += cw + (narrow ? 3 : 5);
  }
  return q + remark(p, k, s, x + pad, y + 74, small);
}

export function drawStage(p: CapStory, t: number, W: number): Drawing {
  const G = places(W, p.servers.length), { narrow } = G, s = p.sim(t), { small } = sizes(narrow);
  const cuts = p.cuts.filter((c) => s >= c.a && s < c.b).map(({ i }) => line(0, G.cutY(i), W, G.cutY(i), 'var(--fail)', 2, '7 5') + text(0, G.cutY(i) - 8, 'no connection', { size: small, weight: 650, color: 'var(--fail)' }));
  const rule = (p.get('rule', s) ?? []).map((words, i) => text(0, G.row('B') + 36 + i * 20, words, { size: narrow ? 13.5 : 15, weight: i || p.problem === 'ask' ? 650 : 400 }));
  const moving = p.flights.filter((f) => isFlying(f, s)).map((f) => {
    const { x, y, w } = spot(G, f, s), stopped = f.cut !== undefined && progress(f, s) > .58;
    return chip(x - w / 2, y - 9.5, w, 19, f.s, { fill: stopped || f.refused ? 'var(--fail)' : 'var(--move)' }) + (stopped ? cross(x, G.cutY(f.cut!), 'var(--fail)', 6) : '');
  });
  const key = legend(G.H, W, narrow, [fullSquare(narrow ? 'same' : 'all the same', 'safe'), fullSquare('different', 'wait'), fullSquare('on its way', 'move'), fullSquare(narrow ? 'no' : 'refused or wrong', 'fail')]);
  return { h: key.h, s: cuts.join('') + drawUser(p, 'mia', s, G) + drawUser(p, 'tom', s, G) + rule.join('') + p.servers.map((k) => drawServer(p, k, s, G)).join('') + moving.join('') + key.s };
}

export const axis = (W: number) => ({ x0: W < 560 ? 72 : 84, x1: W - 8 });

/** Is the network broken, what does each server have, and who gets an answer? */
export function drawTrace(p: CapStory, t: number, W: number): Drawing {
  const { x0, x1, s, at, now, marks, finish } = timeline(p, t, axis(W)), ROW = 25;
  let q = marks, y = 30;
  const part = (a: number, b: number, color: string, label: string) => {
    const left = at(Math.max(0, a)), right = b >= s ? now : at(b), plain = color === 'soft';
    return rect(left, y, Math.max(1.5, right - left - 1.5), 18, { fill: `var(--${color})`, radius: 2 })
      + (right - left > label.length * 7.6 + 4 ? text((left + right) / 2 - .7, y + 13.8, label, { size: 13.5, weight: 650, anchor: 'middle', color: plain ? 'var(--ink)' : 'var(--on)' }) : '');
  };

  if (p.cuts.length) {
    const a = Math.min(...p.cuts.map((c) => c.a)), b = Math.min(p.length, Math.max(...p.cuts.map((c) => c.b)));
    q += text(0, y + 14, 'Network', { size: 14, weight: 650 }) + part(0, Math.min(s, a), 'soft', 'fine');
    if (s > a) q += part(a, Math.min(s, b), 'fail', 'broken');
    if (s > b) q += part(b, s, 'soft', 'fine');
    y += ROW;
  }

  const changes = [...new Set([0, ...p.servers.flatMap((k) => p.history[`value${k}`]!.map((e) => e.t))])].filter((e) => e >= 0 && e <= s).sort((a, b) => a - b);
  for (const k of p.servers) {
    q += text(0, y + 14, `Server ${k}`, { size: 14, weight: 650 });
    const parts: { from: number; label: string; color: string }[] = [];
    for (const from of changes) {
      const { v, wrong } = p.get(`value${k}`, from)!, color = wrong ? 'fail' : p.same(from) ? 'soft' : 'wait', label = Array.isArray(v) ? v.join(', ') : v, last = parts.at(-1);
      if (last?.label !== label || last.color !== color) parts.push({ from, label, color });
    }
    parts.forEach((e, i) => { q += part(e.from, parts[i + 1]?.from ?? s, e.color, e.label); });
    y += ROW;
  }

  for (const user of ['mia', 'tom'] as const) {
    q += text(0, y + 14, nameOf(p, user), { size: 14, weight: 650 }) + line(x0, y + 20.5, x1, y + 20.5, 'var(--rule)', 1);
    for (const r of p.requests) {
      if (r.user !== user || r.a > s) continue;
      const done = r.b! <= s, a = at(r.a), b = done ? at(r.b!) : now;
      q += rect(a, y + 4, Math.max(2, b - a), 10, { fill: 'var(--move)', radius: 2 });
      if (done) q += r.ok ? tick(b + 9, y + 9, 'var(--safe)') : cross(b + 9, y + 9, 'var(--fail)');
    }
    y += ROW;
  }
  return finish(q, y);
}
