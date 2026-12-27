import { lessons } from '../lessons/catalog';
import { clamp } from '../draw/svg';
import { READY } from './groups';
import { MOVE_TILES, PART_COUNT, RULE_TILES, SHAPE_TILES, shapePicture } from './tiles';
import './build.css';

const nameOf = (id: string) => lessons.find((l) => l.id === id)!.name;
const tile = (name: string, set: string, first: string, inside: string, i = '') => `<li><svg viewBox="0 0 110 64" role="img" aria-label="${name}"${i}>${inside}</svg><b>${name}</b><span>${set}</span><span class="new">${nameOf(first)}</span></li>`;

/** Moves the pictures of the tiles that are on screen. Returns a function that stops it. */
export function playTiles(films: { svg: SVGSVGElement; picture(p: number, n: number): string; secs: number }[]) {
  const still = matchMedia('(prefers-reduced-motion:reduce)').matches, shown = new Set<Element>();
  for (const f of films) f.svg.innerHTML = f.picture(f.svg.dataset.still ? +f.svg.dataset.still : .65, 0);
  if (still) return () => {};
  const watch = new IntersectionObserver((list) => list.forEach((e) => (e.isIntersecting ? shown.add(e.target) : shown.delete(e.target))));
  films.forEach((f) => watch.observe(f.svg));
  let last = 0, id = 0;
  const loop = (now: number) => {
    id = requestAnimationFrame(loop);
    if (now - last < 32) return;
    last = now;
    for (const f of films) {
      if (!shown.has(f.svg)) continue;
      const k = now / 1000 / f.secs;
      f.svg.innerHTML = f.picture(clamp((k % 1) * 1.35 - .1), Math.floor(k));
    }
  };
  id = requestAnimationFrame(loop);
  return () => {
    cancelAnimationFrame(id);
    watch.disconnect();
  };
}

/** The page with every tiny part of the lessons, each one alone, and where it comes from. */
export function openParts(): () => void {
  document.title = 'All lessons in their smallest parts';
  const all = [...SHAPE_TILES, ...MOVE_TILES, ...RULE_TILES];
  const main = document.createElement('main');
  main.id = 'tiny';
  main.innerHTML = `<h1>All lessons in their smallest parts</h1>
<p>All ${lessons.length} lessons are made of the same <b>${PART_COUNT} tiny parts</b>: ${SHAPE_TILES.length} shapes, ${MOVE_TILES.length} moves and ${RULE_TILES.length} rules. A part that comes back in another lesson is listed only once. Under each part, you see the lesson that needs it first.</p>
<a class="go" href="#/build">Build with them</a>
<section><h2>Shapes: what you see</h2><ul class="tiles" id="t-shapes">${SHAPE_TILES.map((s) => tile(s.name, s.set, s.first, shapePicture(s))).join('')}</ul></section>
<section><h2>Moves: one small change</h2><ul class="tiles" id="t-moves">${MOVE_TILES.map((m) => tile(m.name, m.set, m.first, '', m.id === 'disappear' ? ' data-still=".3"' : '')).join('')}</ul></section>
<section><h2>Rules: when it happens</h2><ul class="tiles" id="t-rules">${RULE_TILES.map((r) => tile(r.name, r.set, r.first, '')).join('')}</ul></section>
<section><h2>What each lesson adds</h2><p>Only what is new. The links open a ready-made group from that lesson, and you can change every part of it.</p><dl id="origins">${lessons.map((l) => {
    const fresh = all.filter((x) => x.first === l.id);
    return `<div><dt><a href="#/${l.id}">${l.name}</a></dt><dd${fresh.length ? '' : ' class="none"'}><p>${fresh.length ? `${fresh.length} new: ${fresh.map((x) => x.name).join(', ').replace(/“|”/g, '')}` : 'Nothing new. Everything in it is a repeat.'}</p>
<div class="open">${READY.filter((r) => r.lesson === l.id).map((r) => `<a href="#/build/${r.id}">${r.name}</a>`).join('')}</div></dd></div>`;
  }).join('')}</dl></section>`;
  document.body.prepend(main);

  const films = (id: string, list: { picture(p: number, n: number): string; secs?: number }[], secs: number) => [...main.querySelectorAll<SVGSVGElement>(`#${id} svg`)].map((svg, i) => ({ svg, picture: list[i].picture, secs: list[i].secs ?? secs }));
  const stop = playTiles([...films('t-moves', MOVE_TILES, 2.1), ...films('t-rules', RULE_TILES, 2.6)]);
  return () => {
    stop();
    main.remove();
  };
}
