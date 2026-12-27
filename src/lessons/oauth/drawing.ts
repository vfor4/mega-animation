import { box, chip, chipWidth, emptyBox, fullSquare, legend, timeline, type Meaning } from '../../draw/parts';
import { cross, line, rect, text, tick } from '../../draw/svg';
import type { Drawing } from '../lesson';
import { isFlying } from '../script';
import { places, spot, type Area, type Party, type Places } from './places';
import type { Item, OAuthStory } from './story';

/** On a computer there is room for "access token". */
const full = (label: string, narrow: boolean) => (narrow ? label : label.replace(/^(access|refresh)/, '$1 token'));
/** The box of the app is narrow on a phone. */
const short = (words: string, narrow: boolean) => (narrow ? words.replace('has the calendar', 'has calendar') : words);
const sizes = (narrow: boolean) => ({ pad: narrow ? 6 : 12, title: narrow ? 14 : 16, small: narrow ? 13.5 : 14.5 });

/** Something that somebody has. When it's dead, it's crossed out. */
function drawItem(x: number, y: number, { label, state }: Item, narrow: boolean) {
  const words = full(label, narrow), w = chipWidth(words, narrow);
  if (state !== 'dead') return { w, s: chip(x, y, w, 19, words, { fill: state === 'stolen' ? 'var(--fail)' : 'var(--safe)' }) };
  return { w, s: chip(x, y, w, 19, words, { stroke: 'var(--rule)', width: 1.6 }, { color: 'var(--sub)', weight: 400 }) + line(x + 5, y + 9.5, x + w - 5, y + 9.5, 'var(--sub)', 1.4) };
}
/** Things next to each other. */
function drawRow(items: Item[], x: number, y: number, narrow: boolean) {
  return items.map((item) => {
    const { w, s } = drawItem(x, y, item, narrow);
    x += w + 6;
    return s;
  }).join('');
}

const areaBox = ({ x, y, w, h }: Area, look = {}) => box(x, y, w, h, look);

function drawParty(p: OAuthStory, who: Party, s: number, { narrow, areas }: Places) {
  const area = areas[who], { pad, title, small } = sizes(narrow), x = area.x + pad, { y } = area, now = p.says(who, s), service = p.problem === 'service', items = p.has(who, s);
  const remark = (cy: number) => (now?.s ? text(x, cy, short(now.s, narrow), { size: small, color: `var(--${now.color ?? 'sub'})`, weight: now.color ? 650 : 400 }) : '');
  const name = (words: string) => text(x, y + (who === 'login' ? 23 : 22), words, { size: title, weight: 650 });
  switch (who) {
    case 'login': return areaBox(area) + name('Login server') + remark(48) + drawRow(items, narrow ? 98 : 124, 9, narrow);
    case 'thief': return areaBox(area, items.some((i) => i.state === 'stolen') ? { stroke: 'var(--fail)' } : {}) + name('Thief') + drawRow(items, narrow ? x : area.x + 70, y + (narrow ? 31 : 9), narrow) + remark(y + (narrow ? 66 : 46));
    case 'browser': if (service) return emptyBox(area.x, y, area.w, area.h, 1.5) + text(x, y + 23, 'No browser', { size: title, color: 'var(--sub)' }) + text(x, y + 43, 'and no user', { size: small, color: 'var(--sub)' });
  }
  const names = { browser: 'Browser', app: p.problem === 'stolen' ? 'Phone app' : service ? 'Service' : 'Your app', api: service ? 'Orders API' : 'Calendar API' };
  return areaBox(area) + name(names[who]) + items.map((item, i) => drawItem(x, y + 32 + i * 23, item, narrow).s).join('') + remark(y + (who === 'api' && narrow ? 44 : 118));
}

function meanings(p: OAuthStory, narrow: boolean): Meaning[] {
  const list: Meaning[] = [
    fullSquare('on its way', 'move'), fullSquare('valid', 'safe'),
    [17, narrow ? 'dead' : 'used or expired', (x, y) => rect(x + .8, y + .8, 15.4, 15.4, { stroke: 'var(--rule)', width: 1.7, radius: 3 }) + line(x + 3, y + 8.5, x + 14, y + 8.5, 'var(--sub)', 1.4)],
  ];
  if (p.thief) list.push(fullSquare(narrow ? 'thief' : 'in the wrong hands, or refused', 'fail'));
  else if (p.problem === 'expire') list.push(fullSquare('refused', 'fail'));
  return list;
}

export function drawStage(p: OAuthStory, t: number, W: number): Drawing {
  const G = places(W, p.thief), { narrow } = G, s = p.sim(t), key = legend(G.H, W, narrow, meanings(p, narrow));
  const parties: Party[] = ['login', 'browser', 'app', 'api', ...(p.thief ? ['thief' as const] : [])];
  const moving = p.flights.filter((f) => isFlying(f, s)).map((f) => {
    const { x, y, w } = spot(G, f, s);
    return chip(x - w / 2, y - 9.5, w, 19, f.s, { fill: f.bad ? 'var(--fail)' : 'var(--move)' });
  });
  return { h: key.h, s: parties.map((who) => drawParty(p, who, s, G)).join('') + moving.join('') + key.s };
}

export const axis = (W: number) => ({ x0: W < 560 ? 74 : 104, x1: W - 8 });

/** How long each token is valid, and when somebody uses it. */
export function drawTrace(p: OAuthStory, t: number, W: number): Drawing {
  const { x0, x1, s, at, now, marks, finish } = timeline(p, t, axis(W)), narrow = W < 560, ROW = 25;
  let q = marks;
  p.tokens.forEach((k, i) => {
    const y = 34 + i * ROW, started = s >= k.a;
    q += text(0, y + 15, full(k.name, narrow), { size: 14, color: started ? 'var(--ink)' : 'var(--sub)', weight: started ? 650 : 400 }) + line(x0, y + 21.5, x1, y + 21.5, 'var(--rule)', 1);
    if (!started) return;
    const until = Math.min(s, k.b ?? p.length), a = at(k.a), b = until >= s ? now : at(until);
    q += rect(a, y + 3, Math.max(2, b - a), 16, { fill: k.thief ? 'var(--fail)' : 'var(--safe)', radius: 2 });
    // A tick stands in the bar, and a cross behind it.
    let end = b;
    for (const { name, s: when, ok } of p.uses) {
      if (name !== k.name || when > s) continue;
      const x = at(when);
      if (ok) q += tick(Math.min(x - 9, b - 9) < a + 6 ? a + Math.max(7, (b - a) / 2) : x - 9, y + 11, 'var(--on)');
      else {
        const cx = Math.max(x, b + 9);
        q += cross(cx, y + 11, 'var(--fail)');
        end = Math.max(end, cx + 5);
      }
    }
    if (!k.why || k.b! > s) return;
    const length = k.why.length * 7;
    if (end + 8 + length < x1) q += text(end + 7, y + 16, k.why, { size: 13.5, color: 'var(--sub)', halo: true });
    else if (b - a > length + 30) q += text(a + 8, y + 16, k.why, { size: 13.5, color: 'var(--on)' });
  });
  return finish(q, 34 + p.tokens.length * ROW);
}
