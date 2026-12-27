import { box, chip, dot, emptyBox, fullSquare, legend, smallDot, timeline, TROUBLE, type Point } from '../../draw/parts';
import { arrowHead, clamp, LABEL_Y, line, mix, rect, tag, text } from '../../draw/svg';
import type { Drawing } from '../lesson';
import { nextOnRing, placeOf, SERVERS, slotOf, SLOTS, USERS, wrap, type RingPlace, type Rule, type Server } from './servers';
import { TOO_MANY, TRAVEL, type Asking, type Home, type Moving, type SplitStory } from './story';

const COLOR = { must: 'wait', new: 'move', ok: 'safe' } as const;
interface Area { x: number; w: number; y: number; h: number }

/** Four servers side by side, and the app or the map of the users next to them. */
function places(p: SplitStory, W: number) {
  const narrow = W < 560, columns = (x: number, w: number, y: number, h: number) => {
    const gap = narrow ? 8 : 14, width = (w - 3 * gap) / 4;
    return SERVERS.map((_, i): Area => ({ x: x + i * (width + gap), w: width, y, h }));
  };
  const style = { narrow, title: narrow ? 14 : 16, small: narrow ? 13.5 : 14.5 };
  let servers: Area[], map = { w: W, h: 58 };
  if (p.asking) servers = columns(0, W, 58 + (narrow ? 76 : 84), 176);
  else if (narrow) {
    map = { w: W, h: { mod: 208, slots: 204 }[p.way] ?? 236 };
    servers = columns(0, W, map.h + 14, 170);
  } else {
    map = { w: Math.round(W * .42), h: 268 };
    servers = columns(map.w + 24, W - map.w - 24, 0, map.h);
  }
  return { ...style, servers, map, pad: narrow ? 6 : servers[0].w < 100 ? 7 : 10, H: servers[0].y + servers[0].h };
}
type Places = ReturnType<typeof places>;

// The app asks the servers

function drawApp(p: SplitStory, { requests }: Asking, s: number, { narrow, title, small, map: { w, h }, pad }: Places) {
  const done = requests.filter((r) => r.end <= s), last = done.slice(-8), average = last.reduce((sum, r) => sum + r.end - r.t, 0) / last.length, slow = average > 2.5;
  const asks = p.problem === 'star' ? (narrow ? 'asks for users' : 'asks for users, and for the star’s page') : p.way === 'mail' ? (narrow ? '“Who is mia@…?”' : '“Who has mia@mail.com?”') : '“Show me user 7”';
  return box(0, 0, w, h) + text(pad + 2, 23, 'App', { size: title, weight: 650 }) + text(pad + 2, 44, asks, { size: small, color: 'var(--sub)' }) + text(w - pad - 2, 23, `${done.length} answered`, { size: small, anchor: 'end', weight: 650 })
    + text(w - pad - 2, 44, done.length ? `${average.toFixed(1)} s each` : '', { size: small, anchor: 'end', color: slow ? 'var(--fail)' : 'var(--sub)', weight: slow ? 650 : 400 });
}

/** What a server works on, and how much is waiting. */
function drawBusyServer(p: SplitStory, asking: Asking, k: Server, s: number, { x, y, w, h }: Area, { narrow, title, pad }: Places) {
  const waiting = asking.waiting(k, s), job = asking.working(k, s), bar = w - 2 * pad, perRow = Math.floor((bar + 3) / 14);
  let q = box(x, y, w, h) + text(x + pad, y + 23, narrow ? k : `Server ${k}`, { size: title, weight: 650 });
  if (p.problem === 'star' && (k === 'C' || p.way === 'copies')) q += text(x + w - pad, y + 23, narrow ? 'star' : '+ star', { size: 13.5, anchor: 'end', color: 'var(--sub)' });
  q += rect(x + pad, y + 34, bar, 8, { fill: 'var(--soft)', radius: 2 });
  if (job) q += rect(x + pad, y + 34, bar * clamp((s - job.a) / (job.b - job.a)), 8, { fill: 'var(--move)', radius: 2 });
  for (let i = 0; i < Math.min(waiting, perRow * 5); i++) q += rect(x + pad + (i % perRow) * 14, y + 53 + Math.floor(i / perRow) * 14, 11, 11, { fill: 'var(--wait)', radius: 2 });
  return q + text(x + pad, y + h - 30, `${waiting}`, { size: narrow ? 18 : 20, weight: 650, color: waiting > 4 ? 'var(--fail)' : 'var(--ink)' }) + text(x + pad, y + h - 12, 'waiting', { size: narrow ? 13 : 14, color: 'var(--sub)' });
}

function drawAsking(p: SplitStory, asking: Asking, s: number, W: number): Drawing {
  const G = places(p, W), key = legend(G.H, W, G.narrow, [smallDot('a request', 'move'), [11, 'waits', (x, y) => rect(x, y + 3, 11, 11, { fill: 'var(--wait)', radius: 2 })]]);
  const moving = asking.jobs.filter((j) => s >= j.sent && s < j.arrives).map((j) => {
    const { x, w, y } = G.servers[SERVERS.indexOf(j.server)];
    return dot(x + w / 2, mix(G.map.h + 9, y - 9, (s - j.sent) / TRAVEL), 'move');
  });
  return { h: key.h, s: drawApp(p, asking, s, G) + SERVERS.map((k, i) => drawBusyServer(p, asking, k, s, G.servers[i], G)).join('') + moving.join('') + key.s };
}

// The users move between the servers

function drawServer({ get, usersOf }: Moving, k: Server, s: number, { x, y, w, h }: Area, { narrow, title, small, pad }: Places) {
  if (!get('on', s)!.includes(k)) return emptyBox(x, y, w, h);
  const users = usersOf(k, s), dead = !!get('dead', s)?.includes(k), trouble = dead || users.length > TOO_MANY, tight = w < 100, chipW = tight ? 20 : 24, perRow = Math.max(3, Math.floor((w - 2 * pad + 3) / (chipW + 2)));
  return box(x, y, w, h, trouble ? TROUBLE : {}) + text(x + pad, y + 22, narrow || tight ? k : `Server ${k}`, { size: title, weight: 650 })
    + text(x + pad, y + 41, dead ? 'dead' : `${users.length} user${users.length === 1 ? '' : 's'}`, { size: narrow ? 13 : small, color: trouble ? 'var(--fail)' : 'var(--sub)', weight: trouble ? 650 : 400 })
    + users.map((user, i) => chip(x + pad + (i % perRow) * (chipW + 2), y + 50 + Math.floor(i / perRow) * 19, chipW, 17, user, { fill: `var(--${COLOR[get(`user${user}`, s)!.state]})`, opacity: dead ? .45 : undefined })).join('');
}

interface MapState { homes: Home[]; show?: number | null; moved: number }
const homeOf = ({ homes }: MapState, user: number) => homes[user - 1];

function drawRing(p: SplitStory, places: RingPlace[], old: RingPlace[] | undefined, state: MapState, { narrow, small, map }: Places) {
  const { show, moved } = state, R = narrow ? 76 : 102, cx = map.w / 2, cy = map.h / 2, many = p.way === 'many', size = many ? 18 : 22, letter = { size: many ? 13.5 : 15, weight: 650, anchor: 'middle' };
  const at = (a: number, r: number): Point => [cx + r * Math.sin(a * 2 * Math.PI), cy - r * Math.cos(a * 2 * Math.PI)];
  const arc = (a: number, b: number, color: string, width: number) => {
    const length = wrap(b - a), [x1, y1] = at(a, R), [x2, y2] = at(a + length, R);
    return tag('path', { d: `M${x1} ${y1}A${R} ${R} 0 ${length > .5 ? 1 : 0} 1 ${x2} ${y2}`, fill: 'none', stroke: `var(--${color})`, 'stroke-width': width });
  };
  let q = tag('circle', { cx, cy, r: R, fill: 'none', stroke: 'var(--rule)', 'stroke-width': 3 });
  for (const user of USERS) {
    const a = placeOf(user);
    if (homeOf(state, user).state === 'must') q += arc(a - .012, Math.min(a + .03, a + nextOnRing(user, places).distance), 'wait', 4);
  }
  if (show) q += arc(placeOf(show), nextOnRing(show, places).at, 'move', 5);
  for (const { server, at: a } of places) {
    const [x, y] = at(a, R);
    q += rect(x - size / 2, y - size / 2, size, size, { fill: 'var(--ink)', radius: 4 }) + text(x, y + 5, server, { ...letter, color: 'var(--bg)' });
  }
  // The places of dead servers.
  for (const { server, at: a } of old ?? []) {
    if (places.some((q) => q.at === a)) continue;
    const [x, y] = at(a, R);
    q += rect(x - size / 2 + .8, y - size / 2 + .8, size - 1.6, size - 1.6, { fill: 'var(--bg)', stroke: 'var(--fail)', width: 1.6, radius: 4 }) + text(x, y + 5, server, { ...letter, color: 'var(--fail)' });
  }
  for (const user of USERS) {
    const [x, y] = at(placeOf(user), R + 19), { state: home } = homeOf(state, user);
    q += home !== 'ok' || show === user ? chip(x - 10, y - 8.5, 20, 17, user, { fill: `var(--${show === user ? 'move' : COLOR[home]})` }) : text(x, y + 4.7, `${user}`, { size: 13, anchor: 'middle', color: 'var(--sub)' });
  }
  const hint = { size: 13.5, anchor: 'middle', color: 'var(--sub)' };
  if (moved && p.problem === 'add') return q + text(cx, cy - 2, `${moved} of 24`, { size: narrow ? 16 : 18, weight: 650, anchor: 'middle' }) + text(cx, cy + 17, 'moved', { ...hint, size: small });
  return q + text(cx, cy - 12, 'next server,', hint) + text(cx, cy + 6, 'clockwise', hint)
    + tag('path', { d: `M${cx - 16} ${cy + 19}q16 12 31 0`, fill: 'none', stroke: 'var(--sub)', 'stroke-width': 1.5 }) + arrowHead(cx + 15, cy + 19, .75, -.66, 'var(--sub)', true, 7);
}

/** Fields side by side. A field with a colour is full. */
function drawGrid(columns: number, count: number, top: number, { narrow, map }: Places, content: (i: number, x: number, y: number, w: number, h: number) => { color?: string; s: string }) {
  const gap = 4, w = (map.w - gap * (columns - 1)) / columns, h = (map.h - top - (narrow ? 6 : 4) - gap * 3) / 4;
  return Array.from({ length: count }, (_, i) => {
    const x = (i % columns) * (w + gap), y = top + Math.floor(i / columns) * (h + gap), { color, s } = content(i, x, y, w, h);
    return rect(x + .7, y + .7, w - 1.4, h - 1.4, color ? { fill: `var(--${color})`, radius: 4 } : { stroke: 'var(--rule)', width: 1.4, radius: 4 }) + s;
  }).join('');
}

function drawRemainders(count: number, state: MapState, G: Places) {
  const { narrow, title, small, map } = G, { show, moved } = state;
  return text(0, 16, `ID ÷ ${count}, remainder:`, { size: title, weight: 650 }) + text(0, 36, SERVERS.slice(0, count).map((k, i) => `${i} = ${k}`).join(',  '), { size: small, color: 'var(--sub)' })
    + (moved ? text(map.w, 16, narrow ? `${moved} moved` : `${moved} of 24 moved`, { size: small, anchor: 'end', weight: 650 }) : '')
    + drawGrid(6, 24, 46, G, (i, x, y, w, h) => {
      const user = i + 1, home = homeOf(state, user), to = SERVERS[user % count], color = show === user ? 'move' : home.state === 'ok' ? undefined : COLOR[home.state];
      return {
        color, s: text(x + w / 2, y + h / 2 - 2, `${user}`, { size: 14, weight: 650, anchor: 'middle', color: color ? 'var(--on)' : 'var(--ink)' })
          + text(x + w / 2, y + h / 2 + 14, home.state === 'must' ? `${home.at} → ${to}` : to, { size: 13, anchor: 'middle', color: color ? 'var(--on)' : 'var(--sub)' }),
      };
    });
}

function drawSlots(owners: Server[], state: MapState, G: Places) {
  const { narrow, title, small, map } = G, { show, moved } = state, pad = narrow ? 6 : 8;
  return text(0, 16, '16 slots', { size: title, weight: 650 }) + text(map.w, 16, `${moved} of 24 users moved`, { size: small, anchor: 'end', weight: moved ? 650 : 400, color: moved ? 'var(--ink)' : 'var(--sub)' })
    + drawGrid(4, SLOTS, 26, G, (i, x, y, w, h) => {
      const users = USERS.filter((user) => slotOf(user) === i), has = (what: Home['state']) => users.some((user) => homeOf(state, user).state === what);
      const color = has('must') ? 'wait' : has('new') || (show && users.includes(show)) ? 'move' : undefined, ink = color ? 'var(--on)' : 'var(--ink)';
      return { color, s: text(x + pad, y + 16, `${i + 1}`, { size: 13, color: color ? 'var(--on)' : 'var(--sub)' }) + text(x + w - pad, y + 16.5, owners[i], { size: 15, weight: 650, anchor: 'end', color: ink }) + text(x + pad, y + h - 8, users.join(', '), { size: 13.5, color: ink }) };
    });
}

function drawMap(p: SplitStory, rule: Rule & { old?: RingPlace[] }, state: MapState, G: Places) {
  switch (rule.kind) {
    case 'ring': return drawRing(p, rule.places, rule.old, state, G);
    case 'remainder': return drawRemainders(rule.count, state, G);
    case 'slots': return drawSlots(rule.owners, state, G);
  }
}

export function drawStage(p: SplitStory, t: number, W: number): Drawing {
  const s = p.sim(t);
  if (p.asking) return drawAsking(p, p.asking, s, W);
  const moving = p.moving!, G = places(p, W), { narrow } = G, state = { homes: USERS.map((user) => moving.get(`user${user}`, s)!), show: moving.get('show', s), moved: moving.moves.filter((e) => e <= s).length };
  const key = legend(G.H, W, narrow, [[20, narrow ? 'user' : 'a user’s data', (x, y) => chip(x, y, 20, 17, 7, { fill: 'var(--safe)' })], fullSquare('has to move', 'wait'), fullSquare('just moved', 'move')]);
  return { h: key.h, s: SERVERS.map((k, i) => drawServer(moving, k, s, G.servers[i], G)).join('') + drawMap(p, moving.get('rule', s)!, state, G) + key.s };
}

export const axis = (W: number) => ({ x0: W < 560 ? 72 : 84, x1: W - 8 });

/** How full or how busy every server is. */
export function drawTrace(p: SplitStory, t: number, W: number): Drawing {
  const { x0, x1, s, at, marks, finish } = timeline(p, t, axis(W)), { moving, asking } = p;
  const load = (k: Server, e: number) => (asking ? asking.waiting(k, e) + (asking.working(k, e) ? 1 : 0) : moving!.get('dead', e)?.includes(k) ? 0 : moving!.usersOf(k, e).length);
  const colorOf = (n: number) => (asking ? (n > 4 ? 'fail' : n > 1 ? 'wait' : 'safe') : n > TOO_MANY ? 'fail' : 'safe');
  let most = 12;
  if (moving && p.way === 'one') most = 18;
  else if (p.way === 'one' || p.way === 'mail') most = Math.max(12, ...SERVERS.map((k) => load(k, p.length - .1)));
  const moments = (moving ? [...new Set([0, ...moving.moves, ...moving.deaths])] : Array.from({ length: Math.ceil(p.length / .15) }, (_, i) => i * .15)).filter((e) => e <= s).sort((a, b) => a - b);

  let q = marks, y = 30;
  for (const k of SERVERS) {
    const base = y + 22, on = !moving || moving.get('on', s)!.includes(k), curves: Record<string, string> = { safe: '', fail: '', wait: '' };
    const put = (from: number, to: number, n: number) => { if (n) curves[colorOf(n)] += `M${at(from).toFixed(1)} ${base}V${(base - n * 22 / most).toFixed(1)}H${at(to).toFixed(1)}V${base}z`; };
    let from = 0, now = load(k, 0);
    for (const e of moments) {
      const n = load(k, e);
      if (n === now) continue;
      put(from, e, now);
      from = e;
      now = n;
    }
    put(from, s, now);
    q += text(0, y + 17, `Server ${k}`, { size: 14, weight: on ? 650 : 400, color: on ? 'var(--ink)' : 'var(--sub)' })
      + Object.entries(curves).map(([color, d]) => (d ? tag('path', { d, fill: `var(--${color})`, 'shape-rendering': 'crispEdges' }) : '')).join('') + line(x0, base + .8, x1, base + .8, 'var(--rule)', 1.4);
    y += 28;
  }
  const bottom = y - 3;
  return finish(q + text(x0, bottom + LABEL_Y - 3, moving ? 'How many users every server has' : 'How many requests every server has', { size: 13.5, color: 'var(--sub)' }), bottom, true);
}
