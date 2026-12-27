import { chipWidth, walk, type Point } from '../../draw/parts';
import { ease } from '../../draw/svg';
import { progress, type Spot, type Timed } from '../script';

export type Author = `author${number}`;
export type User = `user${number}`;
export type Feed = `feed${number}`;
export type Party = Author | User | Feed | 'server';
export interface Flight extends Timed { a: Party; b: Party; s: string }
export const indexOf = (k: Party) => Number(k.at(-1));

/** Four columns. On top the authors, in the middle the server or the ready feeds, below the users. */
export function places(W: number) {
  const narrow = W < 560, gap = narrow ? 8 : 16, w = (W - 3 * gap) / 4, col = (i: number) => i * (w + gap), authorH = 72, middleH = narrow ? 100 : 88, userH = 52, middleY = authorH + (narrow ? 72 : 80), userY = middleY + middleH + 54;
  return { narrow, w, col, center: (i: number) => col(i) + w / 2, authorH, middleH, middleY, userH, userY, H: userY + userH };
}
export type Places = ReturnType<typeof places>;

export function spot(G: Places, f: Flight, s: number): Spot {
  const w = f.s.length > 1 ? chipWidth(f.s, G.narrow) : 22, isMiddle = (k: Party) => k === 'server' || k.startsWith('feed');
  const leaves = isMiddle(f.a), middle = leaves ? f.a : f.b, other = leaves ? f.b : f.a, i = indexOf(other), isAuthor = other.startsWith('author'), up = isAuthor ? leaves : !leaves;
  // What goes up is a little to the left, and what comes down is on the right.
  const column = middle === 'server' ? i : indexOf(middle), aside = column === i ? (up ? -1 : 1) * Math.min(18, G.w * .22) : up ? -9 : 9;
  const inside: Point = [G.center(column) + aside, isAuthor ? G.middleY - 13 : G.middleY + G.middleH + 13], outside: Point = [G.center(i) + aside, isAuthor ? G.authorH + 13 : G.userY - 13];
  const [x, y] = walk(leaves ? [inside, outside] : [outside, inside], ease(progress(f, s)));
  return { x, y, w, h: 20 };
}
