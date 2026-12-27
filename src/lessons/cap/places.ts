import { chipWidth, walk, type Point } from '../../draw/parts';
import { ease } from '../../draw/svg';
import { progress, type Spot, type Timed } from '../script';

export type Server = 'A' | 'B' | 'C';
export type User = 'mia' | 'tom';
/** Something on its way. `refused`: the answer is no. `cut`: it stops at this broken connection, counted from the top. */
export interface Flight extends Timed { a: Server | User; b: Server | User; s: string; refused?: boolean; cut?: number }

/** Where everything stands: servers below each other on the right, and each user next to the closest one. With three servers, there is a lane from A to C. */
export function places(W: number, servers: number) {
  const narrow = W < 560, three = servers === 3, userW = narrow ? 96 : Math.round(W * .24), gapX = narrow ? 78 : Math.round(W * .2), lane = three ? (narrow ? 36 : 54) : 0, h = 84, gapY = three ? 62 : 82, x = userW + gapX;
  return {
    narrow, userW, lane, h, gapY, x, w: W - x - lane, H: servers * h + (servers - 1) * gapY, tomAt: (three ? 'C' : 'B') as Server,
    row: (k: Server) => 'ABC'.indexOf(k) * (h + gapY), cutY: (i: number) => h + i * (h + gapY) + gapY / 2,
  };
}
export type Places = ReturnType<typeof places>;

const isUser = (k: Server | User): k is User => k === 'mia' || k === 'tom';

export function spot(G: Places, f: Flight, s: number): Spot {
  const { userW, x, w: serverW, h, gapY, lane, row } = G, { a, b } = f, w = chipWidth(f.s, G.narrow);
  let way: Point[];
  if (isUser(a) || isUser(b)) {
    const asks = isUser(a), y = row((asks ? a : b) === 'mia' ? 'A' : G.tomAt) + (asks ? 26 : 58);
    way = [[userW + 4 + w / 2, y], [x - 4 - w / 2, y]];
    if (!asks) way.reverse();
  } else {
    const ya = row(a), yb = row(b), down = yb > ya, far = Math.abs(yb - ya) > h + gapY + 1;
    const cx = far ? x + serverW + lane / 2 + 1 : x + serverW * (down ? .27 : .73), start = far ? ya + h / 2 : down ? ya + h + 12 : ya - 12, end = far ? yb + h / 2 : down ? yb - 12 : yb + h + 12;
    way = [[cx, start], [cx, f.cut === undefined ? end : G.cutY(f.cut) + (down ? -17 : 17)]];
  }
  const [cx, cy] = walk(way, ease(Math.min(1, progress(f, s) * (f.cut === undefined ? 1 : 1.7))));
  return { x: cx, y: cy, w, h: 19 };
}
