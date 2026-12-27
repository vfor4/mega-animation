import { chipWidth, walk, type Point } from '../../draw/parts';
import { ease } from '../../draw/svg';
import { progress, type Spot } from '../script';
import { WAYS, type Flight } from './story';

export interface Area { x: number; y: number; w: number; h: number }
export const CHAT_H = 54, CHATS_H = WAYS.length * CHAT_H + (WAYS.length - 1) * 12;
export const chatY = (row: number) => row * (CHAT_H + 12);

/** The four chats below each other: Mia on the left, the server on the right. */
export function chatPlaces(W: number) {
  const narrow = W < 560, miaW = narrow ? 122 : Math.round(W * .3), serverW = narrow ? 116 : Math.round(W * .26);
  return { narrow, miaW, serverW, from: miaW, to: W - serverW };
}

/** One chat: Mia, one or two servers, and Tom. On a phone, Tom stands below. */
export function places(W: number, twoServers: boolean) {
  const narrow = W < 560, miaW = narrow ? 112 : Math.round(W * .26), serverW = narrow ? 118 : Math.round(W * .24), tomW = narrow ? 118 : Math.round(W * .16), gap = narrow ? W - miaW - serverW : Math.round((W - miaW - serverW - tomW) * .56), x = miaW + gap, h = twoServers ? 206 : 176;
  const mia: Area = { x: 0, y: 0, w: miaW, h }, server: Area = { x, y: 0, w: serverW, h: twoServers ? 92 : h }, server2: Area | undefined = twoServers ? { x, y: 140, w: serverW, h: 66 } : undefined;
  const tom: Area = narrow ? { x, y: h + 46, w: tomW, h: 50 } : twoServers ? { x: W - tomW, y: 140, w: tomW, h: 66 } : { x: W - tomW, y: 0, w: tomW, h };
  return { narrow, mia, server, server2, tom, H: narrow ? h + 96 : h, from: miaW, to: x };
}
export type Places = ReturnType<typeof places>;

function moving(f: Flight, points: Point[], w: number, h: number, s: number): Spot {
  const [x, y] = walk(points, ease(progress(f, s)));
  return { x, y, w, h };
}
/** The way between Mia and her server, at this height. */
const across = (f: Flight, { from, to }: { from: number; to: number }, y: number, w: number): Point[] => {
  const points: Point[] = [[from + 4 + w / 2, y], [to - 4 - w / 2, y]];
  return f.a === 'server' ? points.reverse() : points;
};

export function chatSpot(f: Flight, s: number, W: number) {
  const G = chatPlaces(W), w = chipWidth(f.s, G.narrow);
  return moving(f, across(f, G, chatY(f.row!) + (f.a === 'mia' ? 15 : 39), w), w, 18, s);
}

export function spot(G: Places, f: Flight, s: number) {
  const { narrow, server, server2, tom } = G, w = chipWidth(f.s, narrow), up = (x: number, low: Area, high: Area): Point[] => [[x, low.y - 13], [x, high.y + high.h + 13]];
  let points: Point[];
  if (f.a === 'mia' || f.b === 'mia') points = across(f, G, f.open || f.a === 'server' ? 82 : 44, w);
  else if (f.a !== 'tom' && f.b !== 'tom') points = up(server.x + server.w / 2, server2!, server);
  else {
    const his = f.a === 'server2' || f.b === 'server2' ? server2! : server, y = server2 ? tom.y + 33 : f.a === 'tom' ? 44 : 82;
    points = narrow ? up(tom.x + tom.w / 2, tom, his) : [[tom.x - 4 - w / 2, y], [server.x + server.w + 4 + w / 2, y]];
    if (f.a !== 'tom') points.reverse();
  }
  return moving(f, points, w, 19, s);
}
