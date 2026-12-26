import { followedAt, stateAt } from '../../log/query';
import type { Log, Request } from '../../log/types';
import { dot, ease, font, pill, type Surface } from '../paint';
import { bay, CELL, CELLS, MODULE, pointOn, slotsOf, type MapLayout, type Place, type Road } from './layout';
import { LEAVE, spotter, type Spot } from './spot';

const APPEAR = 12; // How long a new part takes to appear, in ms.
const CHANGE = 5; // How long any other change takes to show, in ms.

/**
 * The map at time t. What it reads from the log besides the requests:
 *   part "shown"  yes / no
 *   part "page"    empty / full             (a browser)
 *   part "crowd"   how many browsers        (users)
 *   part "health"  ok / slow / down         (a server or a database)
 *   part "role"    what it does, such as master    (a database)
 *   part "stored"  how many writes it has   (a database)
 *   part "lost"    how many writes are gone (a database)
 *   part "picks"   the server it chose      (a load balancer)
 *   part "field"   a value to write on it   (an object or a service)
 *   part "modules" what is still inside     (a big program)
 *   part "faulty"  the module with a fault  (a big program)
 *   part "waiting" how many messages it has (a queue)
 *   part "busy"    how many slots are taken (a server, if no requests hold them)
 *   part "wall"    after how many slots a wall stands (a server)
 *   road "shown"   yes / no
 *   road "link"    none / known / open / safe
 *   road "breaker" none / closed / open / trying
 * Returns the requests it drew, so that the reader can tap one.
 */
export function drawMap(s: Surface, log: Log, t: number, map: MapLayout): { request: Request; spot: Spot }[] {
  const { x } = s;
  x.clearRect(0, 0, s.w, s.h);
  x.lineCap = 'round';
  x.lineJoin = 'round';

  const shown = (id: string) => {
    const state = stateAt(log, id, 'shown', t);
    if (!state) return 1;
    const k = ease((t - state.since) / APPEAR);
    if (state.value === state.before) return state.value === 'yes' ? 1 : 0;
    return state.value === 'yes' ? k : 1 - k;
  };

  for (const road of map.roads) {
    x.globalAlpha = Math.min(shown(road.a), shown(road.b), shown(road.name));
    if (x.globalAlpha > 0) map.arrows ? drawArrow(s, road) : drawRoad(s, log, t, road);
  }
  x.globalAlpha = 1;

  const held = new Set<string>();
  for (const r of log.requests) for (const h of r.holds) if (h.t0 <= t && t < h.t1) held.add(`${h.at}/${h.slot}`);
  for (const road of map.roads) {
    const breaker = stateAt(log, road.name, 'breaker', t)?.value ?? 'none';
    if (breaker !== 'none' && shown(road.name) > 0) drawBreaker(s, pointOn(road, road.length * 0.36, 0), breaker, map.wide);
  }
  for (const place of map.places.values()) {
    const k = shown(place.id);
    if (k <= 0) continue;
    x.save();
    x.translate(place.x, place.y);
    x.scale(k, k);
    drawPart(s, log, t, place, map, held);
    x.restore();
  }

  const spotAt = spotter(log, map);
  for (const check of log.checks) {
    const spot = spotAt(check, t);
    if (spot) drawCheck(s, spot);
  }
  for (const copy of log.copies) {
    const spot = spotAt(copy, t);
    if (spot) dot(s, spot, spot.stretch.carries, false, true);
  }
  const followed = followedAt(log, t);
  const drawn: { request: Request; spot: Spot }[] = [];
  for (const request of log.requests) {
    const spot = spotAt(request, t);
    if (!spot) continue;
    drawn.push({ request, spot });
    if (request !== followed) dot(s, spot, spot.stretch.carries, false, request.write);
  }
  const spot = drawn.find((d) => d.request === followed)?.spot;
  if (!followed || !spot) return drawn;
  dot(s, spot, spot.stretch.carries, true, followed.write);
  if (map.clock) {
    // Beside the dot on a road that runs down, so that it does not cover the others in line.
    const beside = map.wide ? 0 : spot.onRoad;
    const side = spot.x > map.w - 70 ? -1 : 1;
    pill(s, spot.x + 40 * beside * side, spot.y - 25 * (1 - beside), `${Math.round(t - followed.start)} ms`);
    return drawn;
  }
  const { stretch } = spot;
  if (stretch.kind !== 'go' || !stretch.label) return drawn;
  // The message shows while the dot is on the road, so that it does not cover a part.
  const u = (t - stretch.t0) / (stretch.t1 - stretch.t0);
  x.globalAlpha = Math.min(ease((u - LEAVE / 2) / (LEAVE / 2)), ease((1 - u) / 0.05));
  // Between objects, a call that goes up or down has its name beside it, so that it does not cover theirs.
  const [from, to] = [map.places.get(stretch.from)!, map.places.get(stretch.to)!];
  if (map.arrows && from.along !== to.along) {
    x.font = font(13, 700);
    const away = x.measureText(stretch.label).width / 2 + 24;
    pill(s, spot.x + (spot.x + away * 2 > map.w ? -away : away), spot.y, stretch.label);
  } else pill(s, spot.x, spot.y - 28, stretch.label);
  x.globalAlpha = 1;
  return drawn;
}

/** A health check is a small square, so that nobody takes it for a request. */
function drawCheck({ x, colors }: Surface, { x: cx, y: cy, stretch }: Spot) {
  x.strokeStyle = colors.dust;
  x.fillStyle = stretch.carries === 'answer' ? colors.dust : colors.paper;
  x.lineWidth = 1.5;
  x.beginPath();
  x.rect(cx - 2.5, cy - 2.5, 5, 5);
  x.fill();
  x.stroke();
}

function trace(s: Surface, road: Road, share = 1) {
  s.x.beginPath();
  road.points.forEach((p, i) => {
    if (!i) s.x.moveTo(p.x, p.y);
    else if (p.d <= road.length * share) s.x.lineTo(p.x, p.y);
  });
  if (share < 1) {
    const end = pointOn(road, road.length * share, 0);
    s.x.lineTo(end.x, end.y);
  }
  s.x.stroke();
}

/** One object knows another one and can call it. */
function drawArrow(s: Surface, road: Road) {
  const { x, colors } = s;
  const tip = pointOn(road, road.length, 0);
  const back = pointOn(road, road.length - 9, 0);
  const [dx, dy] = [(tip.x - back.x) / 9, (tip.y - back.y) / 9];
  x.strokeStyle = colors.dust;
  x.lineWidth = 1.5;
  trace(s, road);
  x.beginPath();
  x.moveTo(back.x - dy * 4.5, back.y + dx * 4.5);
  x.lineTo(tip.x, tip.y);
  x.lineTo(back.x + dy * 4.5, back.y - dx * 4.5);
  x.stroke();
}

function drawRoad(s: Surface, log: Log, t: number, road: Road) {
  const { x, colors } = s;
  const link = stateAt(log, road.name, 'link', t);
  const alpha = x.globalAlpha;
  const change = link ? ease((t - link.since) / CHANGE) : 1;

  // Nobody knows the way yet: only a dotted line. The road is laid when the address arrives.
  const laid = link?.value === 'none' ? 0 : link?.before === 'none' ? change : 1;
  if (laid < 1) {
    x.strokeStyle = colors.soft;
    x.lineWidth = 3;
    x.setLineDash([2, 9]);
    trace(s, road);
    x.setLineDash([]);
  }
  if (laid > 0) {
    x.strokeStyle = colors.road;
    x.lineWidth = 21;
    trace(s, road, laid);
  }

  // An open connection is a line on the road, and a lock says that it is safe.
  const open = link?.value === 'open' || link?.value === 'safe';
  if (open) {
    x.strokeStyle = colors.dust;
    x.lineWidth = 2;
    trace(s, road, link.value === 'open' && link.before !== 'open' ? change : 1);
  }
  if (link?.value === 'safe') {
    const p = pointOn(road, road.length / 2, -1, 28);
    x.globalAlpha = alpha * (link.before === 'safe' ? 1 : change);
    lock(s, p.x, p.y);
    x.globalAlpha = alpha;
  }
}

/** A switch in the road. When it is open, nobody gets through. */
function drawBreaker({ x, colors }: Surface, { x: cx, y: cy }: { x: number; y: number }, state: string, wide: boolean) {
  x.fillStyle = colors.paper;
  x.strokeStyle = colors.ink;
  x.lineWidth = 2;
  x.beginPath();
  x.arc(cx, cy, 19, 0, 7);
  x.fill();
  x.stroke();
  const turn = state === 'closed' ? 0 : state === 'open' ? -1 : -0.4;
  x.save();
  x.translate(cx, cy);
  if (!wide) x.rotate(Math.PI / 2);
  x.lineWidth = 3;
  x.beginPath();
  x.moveTo(-9, 0);
  x.lineTo(-9 + 18 * Math.cos(turn), 18 * Math.sin(turn));
  x.stroke();
  x.fillStyle = colors.ink;
  for (const side of [-9, 9]) {
    x.beginPath();
    x.arc(side, 0, 3.5, 0, 7);
    x.fill();
  }
  x.restore();
  x.fillStyle = colors.ink;
  x.font = font(13, 700);
  x.textBaseline = 'middle';
  x.textAlign = wide ? 'center' : 'left';
  const text = `Breaker ${state === 'trying' ? 'tries one' : state}`;
  x.fillText(text, wide ? cx : cx + 28, wide ? cy + 33 : cy);
}

function lock({ x, colors }: Surface, cx: number, cy: number) {
  x.strokeStyle = colors.ink;
  x.fillStyle = colors.ink;
  x.lineWidth = 2;
  x.beginPath();
  x.arc(cx, cy - 2, 4.5, Math.PI, 0);
  x.stroke();
  x.beginPath();
  x.roundRect(cx - 7.5, cy - 2, 15, 11, 2);
  x.fill();
}

function drawPart(s: Surface, log: Log, t: number, place: Place, map: MapLayout, held: Set<string>) {
  const { x, colors } = s;
  const { hw, hh, kind } = place;
  const health = stateAt(log, place.id, 'health', t)?.value ?? 'ok';
  const box = (dx = 0, dy = 0, color = colors.ink) => {
    x.fillStyle = colors.paper;
    x.strokeStyle = color;
    x.lineWidth = 2;
    x.beginPath();
    x.roundRect(dx - hw, dy - hh, hw * 2, hh * 2, kind === 'balancer' ? 12 : kind === 'browser' || kind === 'users' ? 8 : 6);
    x.fill();
    x.stroke();
  };
  const rule = (x0: number, x1: number, y: number, width = 3) => {
    x.strokeStyle = colors.line;
    x.lineWidth = width;
    x.beginPath();
    x.moveTo(x0, y);
    x.lineTo(x1, y);
    x.stroke();
  };

  if (kind === 'browser' || kind === 'users') {
    const crowd = Number(stateAt(log, place.id, 'crowd', t)?.value ?? 1);
    for (let i = crowd - 1; i > 0; i--) box(-6 * i, -6 * i, colors.dust);
    box();
    x.fillStyle = colors.line;
    for (const i of [0, 1, 2]) {
      x.beginPath();
      x.arc(-hw + 11 + i * 9, -hh + 9, 2.5, 0, 7);
      x.fill();
    }
    rule(-hw, hw, -hh + 18, 1.5);
    const page = kind === 'users' ? { value: 'full', before: 'full', since: 0 } : stateAt(log, place.id, 'page', t);
    if (page?.value === 'full') {
      const k = page.before === 'full' ? 1 : ease((t - page.since) / CHANGE);
      [58, 70, 40].forEach((width, i) => rule(-hw + 12, -hw + 12 + width * k, -4 + i * 12, 4));
    }
  } else if (kind === 'dns' || kind === 'cache') {
    // An address book, or a list of answers: a short name and what belongs to it on each line.
    if (kind === 'cache') {
      x.strokeStyle = colors.ink;
      x.lineWidth = 2;
      for (const i of [-1.5, -0.5, 0.5, 1.5]) {
        for (const side of [-1, 1]) {
          x.beginPath();
          x.moveTo(i * 13, side * hh);
          x.lineTo(i * 13, side * (hh + 6));
          x.stroke();
        }
      }
    }
    box();
    const [short, long, gap] = kind === 'dns' ? [13, 29, 14] : [7, 23, 11];
    for (const i of [-1, 0, 1]) {
      rule(-long + 3, -long + 3 + short, i * gap);
      rule(-long + short + 10, long - 3, i * gap);
    }
  } else if (kind === 'balancer') {
    box();
    drawArm(s, log, t, place, map);
  } else if (kind === 'database') {
    const top = 8;
    x.fillStyle = colors.paper;
    x.strokeStyle = health === 'down' ? colors.stop : colors.ink;
    x.lineWidth = 2;
    x.beginPath();
    x.moveTo(-hw, -hh + top);
    x.lineTo(-hw, hh - top);
    x.ellipse(0, hh - top, hw, top, 0, Math.PI, 0, true);
    x.lineTo(hw, -hh + top);
    x.ellipse(0, -hh + top, hw, top, 0, 0, Math.PI, true);
    x.fill();
    x.stroke();
    x.beginPath();
    x.ellipse(0, -hh + top, hw, top, 0, 0, Math.PI);
    x.stroke();
  } else if (kind === 'slot') {
    // The shape that an object must have to fit in here.
    x.strokeStyle = colors.dust;
    x.lineWidth = 2;
    x.setLineDash([5, 6]);
    x.beginPath();
    x.roundRect(-hw, -hh, hw * 2, hh * 2, 10);
    x.stroke();
    x.setLineDash([]);
  } else if (kind === 'monolith') {
    box(0, 0, health === 'down' ? colors.stop : colors.ink);
    const inside = (stateAt(log, place.id, 'modules', t)?.value ?? place.modules!.join()).split(',');
    const faulty = stateAt(log, place.id, 'faulty', t)?.value;
    place.modules!.forEach((name, i) => {
      const y = bay(place, i).y - place.y;
      const here = inside.includes(name);
      x.strokeStyle = colors.line;
      x.lineWidth = 1.5;
      x.setLineDash(here ? [] : [3, 5]);
      x.beginPath();
      x.roundRect(-hw + 6, y - MODULE / 2 + 2.5, hw * 2 - 12, MODULE - 5, 4);
      x.stroke();
      x.setLineDash([]);
      if (!here) return;
      x.fillStyle = name === faulty ? colors.stop : colors.ink;
      x.font = font(hw < 60 ? 11.5 : 13, 700);
      x.textAlign = 'left';
      x.textBaseline = 'middle';
      x.fillText(name, -hw + 33, y + 1);
    });
  } else if (kind === 'queue') {
    x.lineWidth = 1.5;
    box();
    for (let i = 0; i < CELLS; i++) {
      const at = bay(place, i);
      x.strokeStyle = colors.line;
      x.lineWidth = 1.5;
      x.beginPath();
      x.roundRect(at.x - place.x - CELL / 2 + 1, at.y - place.y - CELL / 2 + 1, CELL - 2, CELL - 2, 2);
      x.stroke();
    }
  } else if (kind === 'servers') {
    for (const i of [2, 1]) box(-6 * i, -6 * i, colors.dust);
    box();
  } else box(0, 0, health === 'down' ? colors.stop : colors.ink);

  const busy = Number(stateAt(log, place.id, 'busy', t)?.value ?? 0);
  for (let slot = 0; slot < slotsOf(place); slot++) {
    const b = bay(place, slot);
    x.fillStyle = held.has(`${place.id}/${slot}`) || slot < busy ? colors.soft : colors.paper;
    x.strokeStyle = colors.line;
    x.lineWidth = 1.5;
    x.beginPath();
    x.roundRect(b.x - place.x - 7.5, b.y - place.y - 7.5, 15, 15, 4);
    x.fill();
    x.stroke();
  }

  const wall = Number(stateAt(log, place.id, 'wall', t)?.value ?? 0);
  if (wall) {
    const middle = (bay(place, wall - 1).x + bay(place, wall).x) / 2 - place.x;
    x.strokeStyle = colors.ink;
    x.lineWidth = 3;
    x.beginPath();
    x.moveTo(middle, -hh);
    x.lineTo(middle, 5);
    x.stroke();
  }

  x.textBaseline = 'middle';
  if (kind === 'slot') {
    x.fillStyle = colors.slate;
    x.font = font(13, 700);
    x.textAlign = 'center';
    return x.fillText(place.name, 0, -hh - 12);
  }
  if (kind === 'object' || kind === 'service') {
    const field = health === 'ok' ? (stateAt(log, place.id, 'field', t)?.value ?? '') : health;
    /** Writes smaller if the box is narrow. */
    const fit = (text: string, px: number, weight: number, y: number) => {
      x.font = font(px, weight);
      const width = x.measureText(text).width;
      if (width > hw * 2 - 8) x.font = font((px * (hw * 2 - 8)) / width, weight);
      x.fillText(text, 0, y);
    };
    x.textAlign = 'center';
    x.fillStyle = health === 'down' ? colors.stop : colors.ink;
    fit(place.name, 14, 800, field ? 4 : 9);
    if (health === 'ok') x.fillStyle = colors.slate;
    return fit(field, 12, health === 'ok' ? 600 : 800, 21);
  }
  if (kind === 'queue') {
    const waiting = Number(stateAt(log, place.id, 'waiting', t)?.value ?? 0);
    x.fillStyle = colors.ink;
    x.font = font(13, 700);
    if (!map.wide && place.x + 60 > map.w) return; // No room. The queue beside it has the same name.
    x.textAlign = map.wide ? 'center' : 'left';
    // Beside a queue there is only room for short lines.
    const lines = [...(map.wide ? [place.name] : place.name.split(' ')), ...(waiting > CELLS ? [`${waiting} waiting`] : [])];
    return lines.forEach((line, i) => x.fillText(line, map.wide ? 0 : hw + 7, (!map.wide ? -hh + 8 : place.nameAbove ? -hh - 14 : hh + 15) + i * 16));
  }
  if (kind === 'servers') {
    x.fillStyle = colors.ink;
    x.font = font(13, 700);
    x.textAlign = 'center';
    return x.fillText(place.name, 0, 10);
  }
  if (kind === 'server') {
    x.fillStyle = health === 'down' ? colors.stop : colors.ink;
    const name = health === 'ok' ? place.name : `${place.name} ${health}`;
    x.font = font(13, 700);
    if (x.measureText(name).width > hw * 2 - 14) x.font = font(Math.min(11.5, (13 * (hw * 2 - 10)) / x.measureText(name).width), 700); // The small boxes on a phone.
    x.textAlign = 'center';
    return x.fillText(name, 0, 16);
  }
  const notes = kind === 'database' ? drawFacts(s, log, t, place, health) : [];
  x.fillStyle = colors.ink;
  x.font = font(14, 700);
  if (!map.wide && place.alone && (place.across === 0.5 || kind === 'browser')) {
    x.textAlign = 'left';
    const left = hw + (notes.length ? 8 : 14);
    if (notes.length) x.font = font(13, 700); // A road may pass close by.
    x.fillText(place.name, left, kind === 'browser' || kind === 'users' ? -hh + 9 : notes.length * -8);
    drawNotes(s, notes, left, notes.length * -8);
  } else if (map.wide && kind === 'balancer' && map.w < 1120) {
    // Keeps the name off the road to the lowest server.
    x.textAlign = 'right';
    x.fillText(place.name, hw, hh + 18);
  } else {
    x.textAlign = 'center';
    /** Keeps a text that is wider than its part on the map. */
    const inside = (text: string) => {
      const half = x.measureText(text).width / 2;
      return Math.min(0, map.w - 1 - place.x - half) + Math.max(0, half + 1 - place.x);
    };
    const texts = [place.name, ...notes.map(([text]) => text)];
    const left = inside(texts.reduce((a, b) => (b.length > a.length ? b : a)));
    x.fillText(place.name, left, hh + (kind === 'cache' ? 24 : 18));
    drawNotes(s, notes, left, hh + 18);
  }
}

type Note = [text: string, color: string];

/** The number in a database, and what to say under its name. */
function drawFacts({ x, colors }: Surface, log: Log, t: number, { id }: Place, health: string): Note[] {
  const value = (key: string) => stateAt(log, id, key, t)?.value ?? '';
  const stored = value('stored');
  if (stored) {
    x.fillStyle = health === 'down' ? colors.stop : colors.ink;
    x.font = font(14, 800);
    x.textAlign = 'center';
    x.fillText(stored, 0, 17);
  }
  const notes: Note[] = [];
  if (health === 'down') notes.push(['down', colors.stop]);
  else if (value('role')) notes.push([value('role'), colors.slate]);
  const lost = value('lost');
  if (lost) notes.push([lost === '0' ? 'nothing lost' : `${lost} write${lost === '1' ? '' : 's'} lost`, lost === '0' ? colors.slate : colors.stop]);
  return notes;
}

function drawNotes({ x }: Surface, notes: Note[], left: number, y: number) {
  x.font = font(13, 600);
  notes.forEach(([text, color], i) => {
    x.fillStyle = color;
    x.fillText(text, left, y + 16 * (i + 1));
  });
}

/** The arm of the load balancer points to the server that it chose last. */
function drawArm({ x, colors }: Surface, log: Log, t: number, place: Place, map: MapLayout) {
  const targets = map.roads.filter((r) => r.a === place.id).map((r) => map.places.get(r.b)!);
  const order = targets.sort((a, b) => a.across - b.across).map((p) => p.id);
  const middle = (order.length - 1) / 2;
  const step = (id: string) => (order.includes(id) ? order.indexOf(id) - middle : 0) * 13;
  const at = (along: number, across: number): [number, number] => (map.wide ? [along, across] : [across, along]);
  const picks = stateAt(log, place.id, 'picks', t);
  const from = picks ? step(picks.before) : 0;
  const swing = picks ? from + (step(picks.value) - from) * ease((t - picks.since) / 4) : 0;
  x.fillStyle = colors.line;
  for (const id of order) {
    x.beginPath();
    x.arc(...at(21, step(id)), 3.5, 0, 7);
    x.fill();
  }
  x.strokeStyle = colors.ink;
  x.lineWidth = 4;
  x.beginPath();
  x.moveTo(...at(-15, 0));
  x.lineTo(...at(19, swing));
  x.stroke();
  x.fillStyle = colors.ink;
  x.beginPath();
  x.arc(...at(-15, 0), 6, 0, 7);
  x.fill();
}
