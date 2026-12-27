import { box, chip, fullSquare, legend, timeline } from '../../draw/parts';
import { cross, LABEL_Y, line, rect, text } from '../../draw/svg';
import type { Drawing } from '../lesson';
import { isFlying, type Spot } from '../script';
import { CHAT_H, chatPlaces, CHATS_H, chatSpot, chatY, places, spot, type Area, type Places } from './places';
import type { Chat, LiveStory, Request } from './story';

const NAME = { poll: 'Polling', long: 'Long polling', sse: 'Server-sent events', ws: 'WebSocket' };
const sizes = (narrow: boolean) => ({ pad: narrow ? 7 : 12, title: narrow ? 14 : 16, small: narrow ? 13.5 : 14.5 });
const movingChip = ({ x, y, w, h }: Spot, s: string) => chip(x - w / 2, y - h / 2, w, h, s, { fill: 'var(--move)' });
const areaBox = ({ x, y, w, h }: Area) => box(x, y, w, h);
const plural = (n: number, thing: string) => `${n} ${thing}${n === 1 ? '' : 's'}`;
/** The numbers are only for the server. */
const withoutNumber = (s: string) => s.replace(/^\d /, '');

function drawChat(p: LiveStory, { way, requests, seen, openSince }: Chat, row: number, s: number, W: number) {
  const { narrow, miaW, serverW, from, to } = chatPlaces(W), { pad, small } = sizes(narrow), y = chatY(row);
  const delays = seen.flatMap((t, i) => (t! <= s ? t! - p.messages[i].t : [])), late = delays.length ? delays.reduce((a, b) => a + b, 0) / delays.length : 0, slow = late > 1.05;
  return (openSince && s >= openSince ? rect(from, y + 26, to - from, 26, { fill: 'var(--soft)' }) : '')
    + box(0, y, miaW, CHAT_H) + text(pad, y + 22, narrow && way === 'sse' ? 'Server-sent' : NAME[way], { size: narrow ? 14 : 15.5, weight: 650 }) + text(pad, y + 42, plural(delays.length, 'message'), { size: small, color: 'var(--sub)' })
    + box(to, y, serverW, CHAT_H) + text(to + pad, y + 22, plural(requests.filter((r) => r.a <= s).length, 'request'), { size: small, weight: 650 })
    + text(to + pad, y + 42, delays.length ? `${late.toFixed(1)} s late` : '', { size: small, color: slow ? 'var(--fail)' : 'var(--sub)', weight: slow ? 650 : 400 });
}

/** What is between Mia and her server: an open connection, a request that waits, or a broken network. */
function drawConnection(p: LiveStory, s: number, { narrow, from, to }: Places) {
  const middle = (from + to) / 2, band = (label: string) => rect(from, 68, to - from, 28, { fill: 'var(--soft)' }) + text(middle, 114, label, { size: 13.5, anchor: 'middle', color: 'var(--sub)' });
  let q = '';
  if (p.open.some((o) => s >= o.a && s < o.b)) q += band('stays open');
  if (p.requests.some((r) => r.held && s >= r.held[0] && s < r.held[1])) q += band(narrow ? 'waiting …' : 'the request waits …');
  if (p.get('cut', s)) {
    q += line(from + 6, 82, middle - 14, 82, 'var(--rule)', 2, '4 5') + line(middle + 14, 82, to - 6, 82, 'var(--rule)', 2, '4 5') + cross(middle, 82, 'var(--fail)', 6)
      + text(middle, 114, 'no network', { size: 13.5, anchor: 'middle', weight: 650, color: 'var(--fail)' });
  }
  return q;
}

/** Mia's screen: what Tom wrote on the left, and her own answers on the right. */
function drawMia(p: LiveStory, s: number, { narrow, mia }: Places) {
  const { pad, title, small } = sizes(narrow), { w: width } = mia;
  const lines = [...p.messages.map((m, i) => ({ t: p.seen[i], s: m.s, own: false })), ...p.miaWrote.map((m) => ({ ...m, own: true }))].filter((l) => l.t! <= s).sort((a, b) => a.t! - b.t!);
  return areaBox(mia) + text(pad, 22, narrow ? 'Mia' : 'Mia’s browser', { size: title, weight: 650 })
    + (lines.length ? '' : text(width / 2, 86, 'nothing yet', { size: small, anchor: 'middle', color: 'var(--sub)' }))
    + lines.map((l, i) => {
      const w = Math.round(l.s.length * 7.6 + 16), y = 36 + i * 31;
      return l.own
        ? rect(width - pad - w + 1, y + 1, w - 2, 24, { stroke: 'var(--sub)', width: 1.5, radius: 7 }) + text(width - pad - w / 2, y + 18, l.s, { size: 14, anchor: 'middle' })
        : rect(pad, y, w, 26, { fill: 'var(--safe)', radius: 7 }) + text(pad + w / 2, y + 18, l.s, { size: 14, weight: 600, anchor: 'middle', color: 'var(--on)' });
    }).join('');
}

/** A server, and the messages that are saved there. */
function drawServer(p: LiveStory, area: Area, name: string, s: number, narrow: boolean) {
  const { pad, title, small } = sizes(narrow), { x, y, h } = area, all = name === 'Server A' && !p.get('passedOn', s) ? [] : p.messages.map((m, i) => ({ ...m, seen: p.seen[i]! <= s })).filter((m) => m.t <= s);
  return areaBox(area) + text(x + pad, y + 22, name, { size: title, weight: 650 })
    + all.map((m, i) => rect(x + pad, y + 37 + i * 26, 11, 11, { fill: m.seen ? 'var(--safe)' : 'var(--wait)', radius: 2 }) + text(x + pad + 17, y + 47.5 + i * 26, m.s, { size: 14 })).join('')
    + (!all.length && h > 70 ? text(x + pad, y + 48, 'no messages', { size: small, color: 'var(--sub)' }) : '');
}

function drawTom(p: LiveStory, s: number, { narrow, tom, server2 }: Places) {
  const { pad, title } = sizes(narrow), x = tom.x + pad, { y } = tom, reply = p.get('reply', s), wrote = p.tomWrote.filter((m) => m.t <= s), last = wrote.at(-1);
  let q = areaBox(tom) + text(x, y + 22, 'Tom', { size: title, weight: 650 });
  // In a small box, there is only room for the last thing.
  if (narrow || server2) return q + text(x, y + 41, reply ? `reads “${reply}”` : last ? `wrote “${withoutNumber(last.s)}”`.slice(0, narrow ? 16 : 22) : '', { size: 13.5, color: 'var(--sub)' });
  q += wrote.map((m, i) => text(x, y + 52 + i * 24, withoutNumber(m.s), { size: 14, color: 'var(--sub)' })).join('');
  return reply ? q + text(x, y + 52 + p.tomWrote.length * 24, `Mia: ${reply}`, { size: 14, weight: 650 }) : q;
}

export function drawStage(p: LiveStory, t: number, W: number): Drawing {
  const s = p.sim(t), flying = p.flights.filter((f) => isFlying(f, s)), narrow = W < 560;
  if (p.problem === 'all') {
    const key = legend(CHATS_H, W, narrow, [fullSquare('on its way', 'move'), fullSquare('open connection', 'soft')]);
    return { h: key.h, s: p.chats.map((c, i) => drawChat(p, c, i, s, W)).join('') + flying.map((f) => movingChip(chatSpot(f, s, W), f.s)).join('') + key.s };
  }
  const G = places(W, p.problem === 'many'), { server, server2 } = G;
  const servers = server2 ? drawServer(p, server, 'Server A', s, narrow) + drawServer(p, server2, 'Server B', s, narrow) : drawServer(p, server, 'Server', s, narrow);
  const key = legend(G.H, W, narrow, [fullSquare('on its way', 'move'), fullSquare(narrow ? 'waiting' : 'Mia doesn’t have it yet', 'wait'), fullSquare('Mia has it', 'safe')]);
  return { h: key.h, s: drawConnection(p, s, G) + drawMia(p, s, G) + servers + drawTom(p, s, G) + flying.map((f) => movingChip(spot(G, f, s), f.s)).join('') + key.s };
}

export const axis = (W: number) => ({ x0: W < 560 ? 88 : 140, x1: W - 8 });

/** The requests, and how long each message waits until Mia has it. */
export function drawTrace(p: LiveStory, t: number, W: number): Drawing {
  const narrow = W < 560, { x0, x1, s, at, now, marks, finish } = timeline(p, t, axis(W));
  const endOf = (b?: number) => (b! <= s ? at(b!) : now);
  const requestBars = (list: Request[], y: number, h: number) => list.filter((r) => r.a <= s).map((r) => {
    const a = at(Math.max(0, r.a));
    return r.extra ? rect(a, y - 7, Math.max(3, endOf(r.b) - a), 5, { fill: 'var(--move)' }) : rect(a, y, Math.max(2, endOf(r.b) - a - 1.5), h, { fill: 'var(--move)', radius: 2 });
  }).join('');
  const waitBar = (i: number, seen: Chat['seen'], y: number, h: number) => rect(at(p.messages[i].t), y, Math.max(2, endOf(seen[i]) - at(p.messages[i].t)), h, { fill: 'var(--wait)', radius: 1.5 });
  const lateText = (i: number, y: number, more = '') => text(at(p.seen[i]!) + 5, y, `${(p.seen[i]! - p.messages[i].t).toFixed(1)} s${more}`, { size: 13.5, color: 'var(--sub)', halo: true });
  const arrived = p.messages.flatMap((m, i) => (m.t <= s ? i : []));
  let q = marks, y = 32;

  if (p.problem === 'all') {
    for (const c of p.chats) {
      const name = narrow ? { poll: 'Polling', long: 'Long poll.', sse: 'Server-sent', ws: 'WebSocket' }[c.way] : NAME[c.way];
      q += text(0, y + 16, name, { size: 14, weight: 650 }) + line(x0, y + 27.5, x1, y + 27.5, 'var(--rule)', 1) + requestBars(c.requests, y + 1, 9)
        + arrived.map((i) => waitBar(i, c.seen, y + 15, 8) + (c.seen[i]! <= s ? rect(at(c.seen[i]!), y + 12, 3, 14, { fill: 'var(--safe)' }) : '')).join('');
      y += 33;
    }
    const ly = y + LABEL_Y - 4, sub = { size: 13.5, color: 'var(--sub)' };
    return finish(q + rect(x0, ly - 10, 11, 11, { fill: 'var(--move)' }) + text(x0 + 16, ly, 'request', sub) + rect(x0 + 76, ly - 10, 11, 11, { fill: 'var(--wait)' }) + text(x0 + 92, ly, narrow ? 'message waits' : 'message waits, until Mia has it', sub), y, true);
  }

  q += text(0, y + 16, 'Requests', { size: 14, weight: 650 }) + requestBars(p.requests, y + 3, 16) + line(x0, y + 24.5, x1, y + 24.5, 'var(--rule)', 1);
  y += 30;
  if (p.problem === 'drop') {
    p.messages.forEach((m, i) => {
      const here = m.t <= s, ly = y + 14 + i * 20;
      q += text(0, ly, `Message ${i + 1}`, { size: 14, weight: here ? 650 : 400, color: here ? 'var(--ink)' : 'var(--sub)' });
      if (here) q += waitBar(i, p.seen, ly - 12, 14) + (p.seen[i]! <= s ? lateText(i, ly, ' late') : '');
    });
    return finish(q, y + 62);
  }
  q += text(0, y + 16, narrow ? 'Late by' : 'How late it comes', { size: 14, weight: 650 }) + arrived.map((i) => {
    const next = p.messages[i + 1], room = !next || at(next.t) - endOf(p.seen[i]) >= 44;
    return waitBar(i, p.seen, y + 3, 16) + (p.seen[i]! <= s && room ? lateText(i, y + 16.5) : '');
  }).join('');
  return finish(q, y + 24);
}
