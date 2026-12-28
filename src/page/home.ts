import type { Lesson } from '../lessons/lesson';
import { inOrder, lessonOf, topicOf, TOPICS } from '../lessons/topics';
import { lastOpened, wasOpened } from './memory';
import { themeButton } from './theme';
import { filter, search, TICK, wordsOf } from './search';
import './home.css';

/** The picture next to the link to the builder: a message goes from one box to the other. */
const OWN = `<svg viewBox="0 0 300 120" aria-hidden="true"><path class="edge" d="M94 60h112"/><rect class="box" x="4" y="28" width="90" height="64" rx="8"/><rect class="box" x="206" y="28" width="85" height="64" rx="8"/><rect class="frame" x="198" y="20" width="101" height="80" rx="4"/><rect class="message" x="32" y="49" width="34" height="22" rx="4"/><g class="done"><rect x="238" y="47" width="26" height="26" rx="4"/><path d="M245 60.5l4.5 4.5l8-9.5"/></g></svg>`;

/** The picture next to the link to the agent viewer: each request sends everything again, and one thing more. */
const CALLS = `<svg viewBox="0 0 300 120" aria-hidden="true">${[1, 2, 3].map((n) => {
  const y = n * 36 - 28, old = Array.from({ length: n }, (_, i) => `<rect class="box" x="${4 + i * 42}" y="${y}" width="34" height="24" rx="4"/>`).join('');
  return `${old}<rect class="message" x="${4 + n * 42}" y="${y}" width="34" height="24" rx="4"/><path class="edge" d="M186 ${y + 12}h34m-8-7l8 7l-8 7"/><rect class="box" x="232" y="${y}" width="58" height="24" rx="4"/>`;
}).join('')}</svg>`;

/** The page with every lesson. Returns a function that takes it away again. */
export function openHome(): () => void {
  document.title = 'System design in motion';
  const last = lessonOf(lastOpened()), main = document.createElement('main');
  main.id = 'home';
  main.innerHTML = `<div class="title"><h1>System design in motion</h1>${themeButton()}</div>
<p>${inOrder.length} short lessons that move. Open one, press play, and break something.</p>
<section class="own"><div><h2>Build your own animation</h2><p>Take the small parts of the lessons, and make something new with them.</p><a class="go" href="#/build">Open the builder</a></div>${OWN}</section>
<section class="own calls"><div><h2>See what your AI agent did</h2><p>Open its JSON files and watch every call.</p><a class="go" href="agent-viewer/index.html">Open viewer</a></div>${CALLS}</section>
<div id="tools">${search('find')}${last ? `<a class="go" href="#/${last.id}">Continue: ${last.name}</a>` : `<a class="go" href="#/${inOrder[0].id}">Start with ${inOrder[0].name}</a>`}</div>
${TOPICS.map((t) => {
    const n = t.list.filter((x) => wasOpened(x.id)).length;
    return `<section data-topic><div class="top"><h2>${t.name}</h2><span>${n ? `${n} of ${t.list.length} opened` : `${t.list.length} lessons`}</span></div><p>${t.about}</p><ul>${t.list.map(({ id, about }) => {
      const l = lessonOf(id)!;
      return `<li data-words="${wordsOf(l, about)}"><a href="#/${id}"><span class="picture"><svg data-id="${id}" aria-hidden="true"></svg></span><b>${l.name}${wasOpened(id) ? TICK : ''}</b><span class="about">${about}</span></a></li>`;
    }).join('')}</ul></section>`;
  }).join('')}
<p class="nothing" hidden>No lesson has these words. Try another one.</p>`;
  document.body.prepend(main);
  main.querySelector<HTMLInputElement>('#find')!.oninput = (e) => filter(main, (e.target as HTMLInputElement).value);

  // The picture of a card is the lesson itself. It moves while the pointer is on the card.
  const stories = new Map<string, { story: any; l: Lesson<any>; at: number }>(), still = matchMedia('(prefers-reduced-motion:reduce)');
  const draw = (svg: SVGSVGElement, t?: number) => {
    const id = svg.dataset.id!;
    if (!stories.has(id)) {
      const l = lessonOf(id)!, { part = .45, run = l.start } = topicOf(id)!.list.find((x) => x.id === id)!, story = l.plan(run);
      stories.set(id, { story, l, at: story.end * part });
    }
    // It never gets narrower than on a small phone, where every lesson still has room. It's only shown smaller.
    const { story, l, at } = stories.get(id)!, small = svg.parentElement!.clientWidth < 200, w = small ? 340 : Math.max(340, svg.parentElement!.clientWidth - 28), d = l.drawStage(story, t ?? at, w);
    svg.setAttribute('viewBox', `0 0 ${w} ${d.h}`);
    svg.style.aspectRatio = `${w} / ${d.h}`;
    svg.innerHTML = d.s;
  };
  const watch = new IntersectionObserver((list) => list.forEach((e) => { if (e.isIntersecting) { draw(e.target as SVGSVGElement); watch.unobserve(e.target); } }), { rootMargin: '400px' });
  const all = [...main.querySelectorAll<SVGSVGElement>('svg[data-id]')];
  all.forEach((s) => watch.observe(s));
  let live: SVGSVGElement | null = null, frame = 0;
  const end = () => { cancelAnimationFrame(frame); if (live) draw(live); live = null; };
  const start = (e: Event) => {
    const svg = (e.target as Element).closest?.('li')?.querySelector<SVGSVGElement>('svg[data-id]') ?? null;
    if (svg === live || still.matches) return;
    end();
    if (!svg) return;
    live = svg;
    draw(svg);
    const { story, at } = stories.get(svg.dataset.id!)!, begin = performance.now();
    const loop = (now: number) => { if (live !== svg) return; draw(svg, (at + Math.max(0, now - begin) / 1000) % story.end); frame = requestAnimationFrame(loop); };
    frame = requestAnimationFrame(loop);
  };
  const byMouse = (e: PointerEvent) => { if (e.pointerType === 'mouse') start(e); };
  main.addEventListener('pointerover', byMouse);
  main.addEventListener('focusin', start);
  main.addEventListener('pointerleave', end);
  let width = main.clientWidth;
  const size = new ResizeObserver(() => { if (main.clientWidth !== width) { width = main.clientWidth; all.forEach((s) => { if (s.innerHTML) draw(s); }); } });
  size.observe(main);
  return () => { end(); watch.disconnect(); size.disconnect(); main.remove(); };
}
