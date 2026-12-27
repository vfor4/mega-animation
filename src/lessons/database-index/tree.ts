import { line, mix, rect, text } from '../../draw/svg';

/** A real B+ tree. The leaves hold the values, and the pages above them hold signposts. */

export interface Leaf { id: number; leaf: true; values: number[] }
/** From a signpost's value on, the way is the child behind it. So there is always one child more than signposts. */
export interface Inner { id: number; leaf: false; signs: number[]; children: Page[] }
export type Page = Leaf | Inner;
/** Half of a full page moves to a new one, and `sign` goes up. `root`: the tree got a new top page. */
export interface Split { from: number; to: number; sign: number; root?: number }

/** So many values fit into a leaf, and so many children below another page. */
export const FULL = 4;

let lastId = 0;
export const makeLeaf = (values: number[]): Leaf => ({ id: ++lastId, leaf: true, values });
const makeInner = (signs: number[], children: Page[]): Inner => ({ id: ++lastId, leaf: false, signs, children });
const copy = (page: Page): Page => (page.leaf ? { ...page, values: [...page.values] } : { ...page, signs: [...page.signs], children: page.children.map(copy) });

/** All pages, level by level, from the top. */
export function levelsOf(tree: Page) {
  const levels: Page[][] = [[tree]];
  for (;;) {
    const below = levels.at(-1)!.flatMap((page) => (page.leaf ? [] : page.children));
    if (!below.length) return levels;
    levels.push(below);
  }
}
export const leavesOf = (tree: Page) => levelsOf(tree).at(-1) as Leaf[];
const smallest = (page: Page): number => (page.leaf ? page.values[0] : smallest(page.children[0]));

/** The pages from the top down to the leaf where this value belongs. */
export function route(page: Page, value: number): Page[] {
  if (page.leaf) return [page];
  const i = page.signs.findIndex((sign) => value < sign);
  return [page, ...route(page.children.at(i)!, value)];
}

/** A tree with two levels above the leaves, for values in order: 3 per leaf, and 3 leaves per page. */
export function buildTree(values: number[]) {
  const group = (pages: Page[]) => makeInner(pages.slice(1).map(smallest), pages), leaves = Array.from({ length: Math.ceil(values.length / 3) }, (_, i) => makeLeaf(values.slice(i * 3, i * 3 + 3)));
  return group([0, 3, 6].map((i) => group(leaves.slice(i, i + 3))));
}

/** Puts a value into a copy of the tree, and reports every page that had to split. */
export function insert(tree: Page, value: number): { tree: Page; splits: Split[] } {
  const splits: Split[] = [], way = route(copy(tree), value), { values } = way.at(-1) as Leaf, at = values.findIndex((v) => v > value);
  let top = way[0];
  values.splice(at < 0 ? values.length : at, 0, value);
  for (let depth = way.length - 1; depth >= 0; depth--) {
    const page = way[depth];
    let half: Page, sign: number;
    if (page.leaf) {
      if (page.values.length <= FULL) break;
      half = makeLeaf(page.values.splice(FULL / 2));
      sign = half.values[0];
    } else {
      if (page.children.length <= FULL) break;
      const middle = page.children.length >> 1;
      half = makeInner(page.signs.slice(middle), page.children.slice(middle));
      sign = page.signs[middle - 1];
      page.signs = page.signs.slice(0, middle - 1);
      page.children = page.children.slice(0, middle);
    }
    const split: Split = { from: page.id, to: half.id, sign };
    splits.push(split);
    if (depth) {
      const above = way[depth - 1] as Inner, i = above.children.indexOf(page);
      above.children.splice(i + 1, 0, half);
      above.signs.splice(i, 0, sign);
    } else {
      top = makeInner([sign], [page, half]);
      split.root = top.id;
    }
  }
  return { tree: top, splits };
}

// How a tree looks

export interface Sizes {
  narrow: boolean;
  /** The whole width, and the left edge. */
  W: number;
  /** From one leaf to the next, and how wide a leaf is at most. */
  pitch: number; leafW: number;
  /** The height of one value, and the width of one signpost. */
  lineH: number; signW: number;
  /** The top, and the way down to the next level. */
  y: number; levelH: number;
  center?: boolean;
}
/** x is the middle of the page, and y is its top. */
export interface Place { x: number; y: number; w: number; h: number }
export type Places = Record<number, Place>;

export const leafHeight = (lineH: number) => FULL * lineH + 8;
/** Where the way to this child starts: the middle of its part of the page. */
export const exitX = (at: Place, child: number, { narrow, signW }: Sizes) => at.x - at.w / 2 + (narrow ? 4 : 6) + child * signW;

/** Where every page goes. The leaves are side by side, and the others are centered above them. */
export function placeTree(tree: Page, o: Sizes) {
  const levels = levelsOf(tree), places: Places = {}, leaves = levels.at(-1)!, left = o.center ? (o.W - leaves.length * o.pitch) / 2 : 0;
  leaves.forEach((leaf, i) => { places[leaf.id] = { x: left + (i + .5) * o.pitch, y: o.y + (levels.length - 1) * o.levelH, w: Math.min(o.pitch - (o.narrow ? 4 : 7), o.leafW), h: leafHeight(o.lineH) }; });
  for (let depth = levels.length - 2; depth >= 0; depth--) {
    for (const page of levels[depth] as Inner[]) {
      const a = places[page.children[0].id], b = places[page.children.at(-1)!.id];
      places[page.id] = { x: (a.x + b.x) / 2, y: o.y + depth * o.levelH, w: page.signs.length * o.signW + (o.narrow ? 8 : 12), h: 27 };
    }
  }
  return places;
}

/** The places on the way from one tree to the next. New pages come out of the ones that split. */
export function between(before: Places, after: Places, splits: Split[], u: number) {
  const result: Places = {};
  for (const [key, to] of Object.entries(after)) {
    const id = Number(key), from = before[id] ?? before[splits.find((s) => s.to === id)?.from ?? -1] ?? before[splits.find((s) => s.root === id)?.from ?? -1] ?? to;
    result[id] = { x: mix(from.x, to.x, u), y: mix(from.y, to.y, u), w: mix(from.w, to.w, u), h: to.h };
  }
  return result;
}

export interface PageLook { fill?: string; stroke?: string; width?: number }
export interface Looks {
  page(id: number): PageLook;
  /** The background of a value, or nothing. */
  value(value: number): string;
  /** A signpost that has just come up. */
  isNewSign(sign: number): boolean;
}

const drawPage = (at: Place, look: PageLook) => rect(at.x - at.w / 2 + 1, at.y + 1, at.w - 2, at.h - 2, { fill: look.fill ?? 'var(--bg)', stroke: look.stroke ?? 'var(--ink)', width: look.width ?? 1.8, radius: 4 });

export function drawTree(tree: Page, places: Places, o: Sizes, looks: Looks) {
  const levels = levelsOf(tree), leaves = levels.at(-1) as Leaf[], { narrow, signW, lineH } = o;
  let pages = '', lines = '';
  for (const page of levels.slice(0, -1).flat() as Inner[]) {
    const at = places[page.id];
    page.children.forEach((child, i) => { lines += line(exitX(at, i, o), at.y + at.h, places[child.id].x, places[child.id].y, 'var(--rule)', 1.5); });
    pages += drawPage(at, looks.page(page.id));
    page.signs.forEach((sign, i) => {
      const x = exitX(at, i + .5, o), isNew = looks.isNewSign(sign);
      if (isNew) pages += rect(x - signW / 2 + 1, at.y + 4, signW - 2, at.h - 8, { fill: 'var(--move)', radius: 2 });
      pages += text(x, at.y + 18.5, `${sign}`, { size: narrow ? 13 : 15, weight: 650, anchor: 'middle', color: isNew ? 'var(--on)' : 'var(--ink)' });
    });
  }
  leaves.forEach((leaf, i) => {
    const at = places[leaf.id];
    // Each leaf has a link to the next one.
    if (i) {
      const before = places[leaves[i - 1].id], a = before.x + before.w / 2, b = at.x - at.w / 2;
      if (b - a > 1) lines += line(a, at.y + at.h - 10, b, at.y + at.h - 10, 'var(--sub)', 1.6);
    }
    pages += drawPage(at, looks.page(leaf.id));
    leaf.values.forEach((value, j) => {
      const y = at.y + 4 + j * lineH, fill = looks.value(value);
      if (fill) pages += rect(at.x - at.w / 2 + 3, y + 1, at.w - 6, lineH - 2, { fill, radius: 2 });
      pages += text(at.x, y + lineH - 5, `${value}`, { size: narrow ? 13.5 : 15, weight: fill ? 650 : 400, anchor: 'middle', color: fill ? 'var(--on)' : 'var(--ink)' });
    });
  });
  return lines + pages;
}
