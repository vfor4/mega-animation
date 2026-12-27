import { chipWidth, walk, type Point } from '../../draw/parts';
import { ease } from '../../draw/svg';
import { progress, type Spot, type Timed } from '../script';

/** The primary and its two replicas. */
export type Database = 'P' | 'R1' | 'R2';
export const DATABASES: Database[] = ['P', 'R1', 'R2'];
/** `isNumber`: the label is the number of a comment. `answer`: a replica says ok to the primary. */
export interface Flight extends Timed { a: Database | 'app'; b: Database | 'app'; s: string; isNumber?: boolean; answer?: boolean }

/** Where everything stands: the app on the left, the databases below each other on the right, and a lane next to them for the changes. */
export function places(W: number) {
  const narrow = W < 560, appW = narrow ? 86 : Math.round(W * .22), gapX = narrow ? 60 : Math.round(W * .2), h = 76, gapY = 16, x = appW + gapX, w = W - x - 50;
  return { narrow, appW, x, w, h, gapY, row: { P: 0, R1: h + gapY, R2: 2 * (h + gapY) }, H: 3 * h + 2 * gapY, lane: x + w + 13 };
}
export type Places = ReturnType<typeof places>;

export function spot(G: Places, f: Flight, s: number): Spot {
  const { appW, x, w: dbW, row, lane } = G, { a, b } = f, copies = a !== 'app' && b !== 'app', w = copies && !f.answer ? 20 : Math.max(22, chipWidth(f.s, G.narrow));
  let way: Point[];
  if (!copies) {
    const asks = a === 'app', y = row[(asks ? b : a) as Database] + (asks ? 24 : 52);
    way = [[appW + 4 + w / 2, y], [x - 4 - w / 2, y]];
    if (!asks) way.reverse();
  } else if (f.answer) way = [[x + dbW + 4 + w / 2, row.R1 + 18], [x + dbW + 4 + w / 2, row.P + 58]];
  else if (a === 'R1' || b === 'R1') way = [[lane, row[a] + 58], [lane, row[b] + 18]];
  else way = [[lane, row.P + 26], [lane + 25, row.P + 26], [lane + 25, row.R2 + 44], [lane, row.R2 + 44]];
  const [cx, cy] = walk(way, ease(progress(f, s)));
  return { x: cx, y: cy, w, h: 20 };
}
