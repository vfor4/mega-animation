import { clamp, mix } from '../../draw/svg';

export type Server = 1 | 2 | 3 | 4;
export type Client = 'A' | 'B';
/** M is the master. */
export type Machine = Server | Client | 'M';
export const SERVERS: Server[] = [1, 2, 3, 4];

/** Something on its way from a to b: a small message, or a piece of data. */
export interface Flight { a: Machine; b: Machine; s: string; data?: boolean; beat?: boolean; bad?: boolean; t0: number; t1: number }

/** Where everything stands: the master above the clients on the left, and four servers on the right. */
export function places(W: number) {
  const narrow = W < 560, leftW = narrow ? 106 : Math.round(W * .285), middle = narrow ? 42 : Math.round(W * .155), right = narrow ? 40 : Math.round(W * .15), serverW = W - leftW - middle - right, serverX = leftW + middle, serverH = 78, gap = 10;
  return { narrow, leftW, right, serverW, serverX, serverEnd: serverX + serverW, serverH, row: (k: number) => (k - 1) * (serverH + gap), h: 4 * serverH + 3 * gap, masterH: 158, clientY: 214 };
}
export type Places = ReturnType<typeof places>;
type Point = [number, number];

const isServer = (m: Machine): m is Server => typeof m === 'number';
const widthOf = (f: Flight, narrow: boolean) => (narrow ? (f.data ? 16 : 9) : f.data ? (f.s.length > 1 ? 25 : 18) : Math.round(f.s.length * 6.7 + 12));

/** The way it takes: on the left between clients, master and servers, and on the right between servers. */
function route(G: Places, f: Flight, w: number, h: number): Point[] {
  const { narrow, leftW, right, serverX, serverEnd, row, clientY, masterH } = G, { a, b } = f;
  if (isServer(a) && isServer(b)) {
    const x0 = serverEnd + w / 2 + 2, x1 = narrow ? serverEnd + 11 + (b % 3) * 10 : serverEnd + w / 2 + 6 + (b % 3) * Math.max(8, (right - w - 14) / 2.4), y = f.data ? 24 : b > a ? 46 : 62;
    return [[x0, row(a) + y], [x1, row(a) + y], [x1, row(b) + y], [x0, row(b) + y]];
  }
  if (!isServer(a) && !isServer(b)) {
    const client = a === 'M' ? b : a, x = Math.min(Math.max(leftW * (client === 'A' ? .24 : .76), w / 2), leftW - w / 2), low: Point = [x, clientY - h / 2 - 2], high: Point = [x, masterH + h / 2 + 2];
    return a === 'M' ? [high, low] : [low, high];
  }
  const back = isServer(a), k = (back ? a : b) as Server, other = back ? b : a, x0 = leftW + w / 2 + 2, x1 = serverX - w / 2 - 2;
  const y0 = other === 'M' ? 24 + k * 24 + (back ? 10 : 0) : clientY + (other === 'B' ? 88 : 34) + (back ? 14 : 0) + (k - 2.5) * 5;
  const y1 = row(k) + (f.data ? 24 : other === 'M' ? (back ? 64 : 12) : other === 'A' ? (back ? 58 : 42) : back ? 66 : 52);
  const turn = x0 + (x1 - x0) * (other === 'M' ? .2 + .2 * k : .75 - .15 * k), way: Point[] = [[x0, y0], [turn, y0], [turn, y1], [x1, y1]];
  return back ? way.reverse() : way;
}

/** Where it is right now, and how big it is. */
export function spot(G: Places, f: Flight, s: number) {
  const w = widthOf(f, G.narrow), h = G.narrow ? (f.data ? 16 : 9) : 17, points = route(G, f, w, h), parts = points.slice(1).map((q, i) => Math.hypot(q[0] - points[i][0], q[1] - points[i][1]));
  let d = clamp((s - f.t0) / (f.t1 - f.t0)) * parts.reduce((a, b) => a + b, 0), i = 0;
  while (i < parts.length - 1 && d > parts[i]) d -= parts[i++];
  const u = parts[i] ? Math.min(1, d / parts[i]) : 0;
  return { x: mix(points[i][0], points[i + 1][0], u), y: mix(points[i][1], points[i + 1][1], u), w, h };
}
