import { clamp, ease } from '../../draw/svg';
import { between, drawTree, insert, leafHeight, leavesOf, levelsOf, makeLeaf, placeTree, type Page, type Sizes, type Split } from './tree';

export const growHtml = `<section id="grow" aria-labelledby="growh">
<h2 id="growh">Grow your own tree</h2>
<p>Add numbers and watch the pages split. A leaf has space for 4 values, and a page above can point to 4 others.</p>
<form id="grow-add"><input id="grow-number" type="number" min="1" max="999" inputmode="numeric" placeholder="43" aria-label="A number from 1 to 999"><button>Add</button><button type="button" id="grow-five">Add 5 at random</button><button type="button" id="grow-clear">Start again</button></form>
<p id="grow-says" aria-live="polite"></p>
<div id="grow-box"><svg id="grow-tree" role="img" aria-label="Your tree"></svg></div>
</section>
`;

const MOST_VALUES = 60;
/** In milliseconds: how long pages move, and how long new things keep their colour. */
const MOVE = 600, NEW_FOR = 1800;

function sentence(value: number, splits: Split[], levels: number) {
  if (!splits.length) return `${value} found a leaf with space.`;
  const one = splits.length === 1;
  if (splits.some((s) => s.root)) return `${one ? 'The page was full, so it split' : 'The pages on the way were full, so they split'}. There’s a new root on top, and now the tree has ${levels} levels.`;
  return one ? `The leaf for ${value} was full, so it split. ${splits[0].sign} went into the page above as a signpost.` : `The leaf for ${value} was full, and so was the page above. Both split.`;
}

/** Returns a function that ends it. */
export function connectGrow() {
  const $ = <E extends Element = HTMLElement>(id: string) => document.getElementById(id) as unknown as E;
  const box = $('grow-box'), svg = $<SVGSVGElement>('grow-tree'), number = $<HTMLInputElement>('grow-number'), still = matchMedia('(prefers-reduced-motion: reduce)');
  let before: Page = makeLeaf([]), tree: Page = before, splits: Split[] = [], added: number | undefined, since = -Infinity, frame = 0, timer = 0;

  function draw() {
    const room = box.clientWidth;
    if (!room) return;
    const narrow = room < 560, leaves = Math.max(leavesOf(before).length, leavesOf(tree).length), pitch = Math.max(narrow ? 35 : 42, Math.min(narrow ? 46 : 76, room / leaves)), W = Math.max(room, leaves * pitch);
    const sizes: Sizes = { narrow, W, pitch, leafW: narrow ? 40 : 66, lineH: 19, signW: narrow ? 28 : 34, y: 4, levelH: 66, center: true }, age = performance.now() - since, isNew = age < NEW_FOR;
    const places = between(placeTree(before, sizes), placeTree(tree, sizes), splits, still.matches ? 1 : ease(clamp(age / MOVE))), H = 4 + (levelsOf(tree).length - 1) * sizes.levelH + leafHeight(19) + 8;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.style.width = `${W}px`;
    svg.style.height = `${H}px`;
    svg.innerHTML = drawTree(tree, places, sizes, {
      page: (id) => (isNew && splits.some((s) => s.to === id || s.from === id || s.root === id) ? { stroke: 'var(--move)', width: 3 } : {}),
      value: (v) => (isNew && v === added ? 'var(--move)' : ''),
      isNewSign: (sign) => isNew && splits.some((s) => s.sign === sign),
    });
    cancelAnimationFrame(frame);
    if (isNew) frame = requestAnimationFrame(draw);
  }

  const say = (s: string) => { $('grow-says').textContent = s; };
  const values = () => leavesOf(tree).flatMap((leaf) => leaf.values);
  function add(value: number) {
    if (values().includes(value)) return say(`${value} is already in the tree.`);
    before = tree;
    ({ tree, splits } = insert(tree, value));
    added = value;
    since = performance.now();
    say(sentence(value, splits, levelsOf(tree).length));
    draw();
  }
  function addRandom(left: number) {
    const all = values();
    if (all.length >= MOST_VALUES) return say('That’s enough for one tree. 60 values, and still only a few steps from top to bottom.');
    let value: number;
    do value = 1 + Math.floor(Math.random() * 999); while (all.includes(value));
    add(value);
    if (left > 1) timer = window.setTimeout(addRandom, still.matches ? 0 : 750, left - 1);
  }
  function clear() {
    clearTimeout(timer);
    tree = [12, 30, 47].reduce((page, value) => insert(page, value).tree, makeLeaf([]) as Page) as Page;
    before = tree;
    splits = [];
    since = -Infinity;
    say('Three values, one page. Add two more to see the first split.');
    draw();
  }

  $<HTMLFormElement>('grow-add').onsubmit = (e) => {
    e.preventDefault();
    const value = Math.round(Number(number.value) || 43);
    if (value < 1 || value > 999) return say('Please use a number from 1 to 999.');
    if (values().length >= MOST_VALUES) return say('That’s enough for one tree. Start again, or look at how flat it still is.');
    add(value);
    number.value = '';
  };
  $('grow-five').onclick = () => {
    clearTimeout(timer);
    addRandom(5);
  };
  $('grow-clear').onclick = clear;
  clear();
  const resized = new ResizeObserver(draw);
  resized.observe(box);
  return () => {
    resized.disconnect();
    clearTimeout(timer);
    cancelAnimationFrame(frame);
  };
}
