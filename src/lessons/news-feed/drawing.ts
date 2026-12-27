import { box, chip, legend, timeline } from '../../draw/parts';
import { LABEL_Y, line, rect, text } from '../../draw/svg';
import type { Drawing } from '../lesson';
import { isFlying } from '../script';
import { places, spot, type Places } from './places';
import { MILLIONS, type FeedStory } from './story';

const AUTHORS = ['Anna', 'Ben', 'Cleo', 'Star'], USERS = ['Mia', 'Tom', 'Lea'];
const sizes = (narrow: boolean) => ({ pad: narrow ? 6 : 12, title: narrow ? 14 : 16, small: narrow ? 13.5 : 14.5 });
const plural = (n: number, thing: string) => `${n} ${thing}${n === 1 ? '' : 's'}`;
/** Below ten million, one digit after the point. */
const millions = (n: number) => (n >= 9.95e6 ? '10' : (n / 1e6).toFixed(1));

/** A list of posts, in as many rows as it needs. */
function drawPosts(list: number[], x: number, y: number, w: number, narrow: boolean) {
  const chipW = narrow ? 19 : 24, gap = narrow ? 2 : 3, perRow = Math.max(1, Math.floor((w + gap) / (chipW + gap)));
  return list.map((n, i) => chip(x + (i % perRow) * (chipW + gap), y + Math.floor(i / perRow) * (19 + gap), chipW, 19, n, { fill: 'var(--safe)' }, { size: 14 })).join('');
}

function drawAuthor(p: FeedStory, i: number, s: number, { narrow, w, col, authorH }: Places) {
  const { pad, title, small } = sizes(narrow), x = col(i), now = p.get(`says:author${i}`, s), style = { color: `var(--${now?.color ?? 'sub'})`, weight: now?.color ? 650 : 400 };
  return box(x, 0, w, authorH) + text(x + pad, 21, AUTHORS[i], { size: title, weight: 650 }) + drawPosts(p.get(`author${i}`, s)!, x + pad, 30, w - 2 * pad, narrow)
    + (!now?.s ? '' : narrow ? text(x + pad, 65, now.s, { size: 13.5, ...style }) : text(x + w - pad, 21, now.s, { size: small, anchor: 'end', ...style }));
}

/** The server has no ready feeds, so it collects the posts. */
function drawServer(p: FeedStory, s: number, W: number, { narrow, middleY: y, middleH }: Places) {
  const { pad, title, small } = sizes(narrow), now = p.get('collects', s), sub = { size: small, color: 'var(--sub)' };
  return box(0, y, W, middleH) + text(pad, y + 23, 'Server', { size: title, weight: 650 })
    + (now ? text(W - pad, y + 23, now.ready ? `${USERS[now.user]}’s feed is ready` : `collects for ${USERS[now.user]} …`, { ...sub, anchor: 'end' }) + drawPosts(now.posts, pad, y + 44, W - 2 * pad, narrow) : text(pad, y + 58, 'has no ready feeds', sub));
}

function drawFeed(p: FeedStory, i: number, s: number, { narrow, w, col, middleY: y, middleH }: Places) {
  const { pad, title } = sizes(narrow), x = col(i);
  return box(x, y, w, middleH) + text(x + pad, y + 21, narrow ? 'feed' : `${USERS[i]}’s feed`, { size: title, weight: 650 }) + drawPosts((i === 0 && p.get('merged', s)) || p.get(`feed${i}`, s)!, x + pad, y + 30, w - 2 * pad, narrow);
}

/** All the other followers of the star. */
function drawOthers(p: FeedStory, s: number, { narrow, w, col, middleY: y, middleH }: Places) {
  const { pad, title, small } = sizes(narrow), left = col(3), x = left + pad, n = p.flooded(s), bar = w - 2 * pad;
  return box(left, y, w, middleH) + text(x, y + 21, narrow ? 'others' : 'All the others', { size: title, weight: 650 }) + text(x, y + 46, millions(n), { size: narrow ? 17 : 20, weight: 650 }) + text(x, y + 64, narrow ? 'million' : 'million copies', { size: small, color: 'var(--sub)' })
    + rect(x, y + 72, bar, 6, { fill: 'var(--soft)' }) + rect(x, y + 72, bar * n / (MILLIONS * 1e6), 6, { fill: 'var(--move)' });
}

function drawUser(p: FeedStory, i: number, s: number, { narrow, w, col, userY: y, userH }: Places) {
  const { pad, title, small } = sizes(narrow), x = col(i), said = p.get(`says:user${i}`, s)?.s || 'app closed';
  // "sees post 8" is too long for a phone.
  const short = narrow && said.startsWith('sees') ? said.replace('sees', 'has') : said;
  return box(x, y, w, userH) + text(x + pad, y + 21, USERS[i], { size: title, weight: 650 }) + text(x + pad, y + 40, short, { size: narrow ? 13 : small, color: 'var(--sub)' });
}

/** How much work it was until now. */
function drawCounters(p: FeedStory, s: number, { narrow, col, userY: y }: Places) {
  const x = col(3) + (narrow ? 2 : sizes(narrow).pad), style = { size: narrow ? 13.5 : 16, weight: 650 }, writes = p.writes.filter((e) => e.t <= s).length + p.flooded(s);
  return text(x, y + 18, plural(p.lookups.filter((e) => e <= s).length, 'lookup'), style) + text(x, y + 38, writes >= 1e5 ? `${millions(writes)}M writes` : plural(writes, 'write'), style);
}

export function drawStage(p: FeedStory, t: number, W: number): Drawing {
  const G = places(W), { narrow } = G, s = p.sim(t);
  const middle = p.copies ? USERS.map((_, i) => drawFeed(p, i, s, G)).join('') + (p.flood ? drawOthers(p, s, G) : '') : drawServer(p, s, W, G);
  const moving = p.flights.filter((f) => isFlying(f, s)).map((f) => {
    const { x, y, w } = spot(G, f, s);
    return chip(x - w / 2, y - 10, w, 20, f.s, { fill: 'var(--move)' }, { size: f.s.length > 1 ? 13 : 14 });
  });
  const key = legend(G.H, W, narrow, [
    [20, narrow ? 'a post, 7 is newer than 6' : 'a post (7 is newer than 6)', (x, y) => chip(x, y - 1, 20, 19, 7, { fill: 'var(--safe)' }, { size: 14 })],
    [20, narrow ? 'moving' : 'on its way', (x, y) => chip(x, y - 1, 20, 19, 7, { fill: 'var(--move)' }, { size: 14 })],
  ]);
  return { h: key.h, s: AUTHORS.map((_, i) => drawAuthor(p, i, s, G)).join('') + middle + USERS.map((_, i) => drawUser(p, i, s, G)).join('') + drawCounters(p, s, G) + moving.join('') + key.s };
}

export const axis = (W: number) => ({ x0: W < 560 ? 72 : 90, x1: W - 8 });

/** When the server has to look something up, and when it has to write. */
export function drawTrace(p: FeedStory, t: number, W: number): Drawing {
  const narrow = W < 560, { x0, x1, s, at, now, marks, finish } = timeline(p, t, axis(W)), { flood } = p, bottom = 92, y = bottom + LABEL_Y, second = narrow ? 98 : 168, sub = { size: 13.5, color: 'var(--sub)' };
  const bar = (moment: number, top: number, color: string) => rect(at(moment) - (narrow ? 1.5 : 2.5), top, narrow ? 3 : 5, 20, { fill: `var(--${color})`, radius: 1 });
  let q = marks + text(0, 46, 'Lookups', { size: 14, weight: 650 }) + line(x0, 54.5, x1, 54.5, 'var(--rule)', 1.2) + p.lookups.filter((e) => e <= s).map((e) => bar(e, 32, 'wait')).join('') + text(0, 78, 'Writes', { size: 14, weight: 650 }) + line(x0, 86.5, x1, 86.5, 'var(--rule)', 1.2);
  if (flood && s > flood.a) {
    const a = at(flood.a);
    q += rect(a, 64, Math.max(1, (s < flood.b ? now : at(flood.b)) - a), 20, { fill: 'var(--move)', radius: 1 }) + (now - a > 130 ? text(a + 8, 79, '10 million copies', { size: 14, weight: 650, color: 'var(--on)' }) : '');
  }
  // Single copies of the star's post are part of the big bar.
  q += p.writes.filter((e) => e.t <= s && !(flood && !e.own && e.t > flood.a && e.t < flood.b)).map((e) => bar(e.t, 64, 'move')).join('');
  q += rect(x0, y - 11, 5, 12, { fill: 'var(--wait)' }) + text(x0 + 11, y, narrow ? 'reads a list' : 'the server reads a list', sub) + rect(x0 + second, y - 11, 5, 12, { fill: 'var(--move)' }) + text(x0 + second + 11, y, narrow ? 'saves or copies' : 'saves or copies a post', sub);
  return finish(q, bottom, true);
}
