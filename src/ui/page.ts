import { Snap, tell } from '../engine/snap';
import type { World } from '../engine/world';
import type { Control, Lesson, Mark, Settings } from '../lessons/lesson';
import { drawFlow, hotMoves, layoutFlow } from '../views/flow';
import { drawMap, layoutMap } from '../views/map';
import type { Surface } from '../views/paint';
import { drawTrail, layoutTrail } from '../views/trail';
import { calm, el, keep, kept, setText } from './dom';
import { findMove } from './find';
import { colors, onThemeChange } from './theme';

const PER_SECOND = 30; // One second on screen shows 30 ms.
const WARM_UP = 620; // The system has been running for a while when the reader comes.
const REWIND = 400;

const MARKS: Record<Mark, string> = {
  ring: '<circle cx="7" cy="7" r="5" fill="none" stroke="currentColor" stroke-width="2"/>',
  full: '<circle cx="7" cy="7" r="6" fill="currentColor"/>',
  quick: '<rect x="2" y="2" width="10" height="10" fill="currentColor"/>',
  fail: '<path d="M7 0l7 7-7 7-7-7z" fill="var(--stop)"/>',
  page: '<path d="M2.500 1.500h6l3 3v8h-9z" fill="none" stroke="currentColor" stroke-width="2"/>',
  pagefull: '<path d="M2 1h7l3 3v9h-10z" fill="currentColor"/>',
  check: '<rect x="4" y="4" width="6" height="6" fill="none" stroke="currentColor" stroke-width="1.500"/>',
  arc: '<circle cx="7" cy="7" r="5" fill="none" stroke="var(--line)" stroke-width="2.500"/><path d="M7 2a5 5 0 0 1 0 10" fill="none" stroke="currentColor" stroke-width="2.500"/>',
  lock: '<path d="M4 6V4.500a3 3 0 0 1 6 0V6" fill="none" stroke="currentColor" stroke-width="1.800"/><rect x="2" y="6" width="10" height="7" rx="1.500" fill="currentColor"/>',
};

let trailHidden = kept('trail') === 'hidden'; // The same in all lessons.

interface Stage { draw: (s: Snap) => void; seen: boolean; stop: () => void }

/** Shows a lesson. Returns a function that stops it. */
export function lessonPage(lesson: Lesson, links: Node, root: HTMLElement): () => void {
  let w: World = lesson.build(lesson.start);
  w.advance(WARM_UP);
  let t = w.now;
  let playing = !calm.matches;
  let speed = 1;
  let step = 0;
  let dirty = true;
  let picked = 0;
  let dots: ReturnType<typeof drawMap> = [];
  const stages: Stage[] = [];
  const stale = () => { dirty = true; };

  /* ---------- drawings ---------- */
  function stage<L extends { h: number }>(label: string, plan: (w: number) => L, draw: (o: Surface, map: L, s: Snap) => void) {
    const cv = el('canvas', { role: 'img', 'aria-label': label });
    const x = cv.getContext('2d')!;
    let map: L | null = null;
    let width = 0;
    const fit = () => {
      const now = Math.round(cv.clientWidth);
      if (!now || now === width) return;
      width = now;
      map = plan(width);
      const d = Math.min(3, devicePixelRatio || 1);
      cv.style.height = `${map.h}px`;
      cv.width = Math.round(width * d);
      cv.height = Math.round(map.h * d);
      x.setTransform(d, 0, 0, d, 0, 0);
      stale();
    };
    const size = new ResizeObserver(() => requestAnimationFrame(fit));
    size.observe(cv);
    const o: Stage = { seen: true, draw: (s) => map && draw({ x, w: width, h: map.h, c: colors() }, map, s), stop: () => { size.disconnect(); view.disconnect(); } };
    const view = new IntersectionObserver((a) => { o.seen = a[a.length - 1].isIntersecting; stale(); }, { rootMargin: '80px' });
    view.observe(cv);
    stages.push(o);
    return cv;
  }
  const map = stage(lesson.map.label, (n) => layoutMap(lesson.map, n), (o, m, s) => { dots = drawMap(o, m, s); });
  const trail = stage(lesson.trail.label, (n) => layoutTrail(lesson.trail, n), drawTrail);
  const flow = stage(lesson.flow.label, (n) => layoutFlow(lesson.flow, n), (o, m, s) => drawFlow(o, m, s, picked));
  const showTrail = () => { trail.hidden = trailHidden; setText(trailButton, trailHidden ? 'Show time trail' : 'Hide time trail'); };
  const trailButton = el('button', { class: 'plain', type: 'button', onclick: () => { trailHidden = !trailHidden; keep('trail', trailHidden ? 'hidden' : 'shown'); showTrail(); } });
  showTrail();
  map.className = 'tap';
  map.addEventListener('pointerdown', (e) => {
    const b = map.getBoundingClientRect();
    const near = dots.map((d) => ({ d, far: Math.hypot(d.x - e.clientX + b.left, d.y - e.clientY + b.top) })).filter((a) => a.far < 30).sort((a, c) => a.far - c.far)[0];
    if (near) { w.mark(near.d.r); stale(); }
  });

  /* ---------- controls ---------- */
  const groups: { key: string; inputs: HTMLInputElement[] }[] = [];
  let ids = 0;
  const choice = (name: string, options: Control['options'], start: string, change: (v: string) => void) => {
    const group = `c${++ids}`;
    const inputs = options.map(([value]) => el('input', { type: 'radio', name: group, value, checked: value === start, onchange: () => change(value) }));
    return { inputs, node: el('fieldset', {}, el('legend', {}, name), el('div', { class: 'seg' }, ...options.map(([, text], i) => el('label', {}, inputs[i], text)))) };
  };
  const setting = (c: Control, set: (v: string) => void) => {
    const { inputs, node } = choice(c.name, c.options, lesson.start[c.key], set);
    groups.push({ key: c.key, inputs });
    return node;
  };
  const plays = [0, 1].map(() => el('button', { class: 'go', type: 'button', onclick: () => { playing = !playing; if (playing && t > w.now) t = w.now; sync(); } }));
  const rewound = el('output');
  const rewind = el('input', { type: 'range', id: 'rewind', min: `${-REWIND}`, max: '0', value: '0', oninput: () => { playing = false; t = w.now + Number(rewind.value); stale(); sync(); } });

  function sync() {
    const back = Math.round(t - w.now);
    if (Number(rewind.value) !== back) rewind.value = `${back}`;
    setText(rewound, back > -2 ? 'now' : `${-back} ms ago`);
    for (const b of plays) setText(b, playing ? 'Pause' : 'Play');
    for (const { key, inputs } of groups) for (const i of inputs) if (i.value === w.get(key) && !i.checked) i.checked = true;
  }
  /** Changes happen now, so the reader leaves the past. */
  function change(set: Settings) {
    t = w.now;
    for (const [key, v] of Object.entries(set)) w.put(key, v);
    if (calm.matches) { w.advance(w.now + 200); t = w.now; } else playing = true;
    stale();
    sync();
  }

  /* ---------- steps ---------- */
  const { steps } = lesson;
  const after = (i: number): Settings => Object.assign({}, lesson.start, ...steps.slice(0, i + 1).map((s) => s.set));
  const title = el('h2');
  const text = el('p');
  const room = steps.map((s) => el('div', { class: 'room', 'aria-hidden': 'true' }, el('p', { class: 'h' }, s.title), el('p', {}, s.text)));
  const back = el('button', { class: 'go alt', type: 'button', onclick: () => go(step - 1) }, 'Back');
  const next = el('button', { class: 'go', type: 'button', onclick: () => go((step + 1) % steps.length) });
  const tabs = steps.map((s, i) => el('button', { type: 'button', 'aria-label': `Step ${i + 1}: ${s.title}`, onclick: () => go(i) }, `${i + 1} `, el('span', {}, s.tab)));
  const items = tabs.map((b) => el('li', {}, b));
  const go = (i: number) => { change(after(i)); show(i); };
  function show(i: number) {
    step = i;
    setText(title, steps[i].title);
    setText(text, steps[i].text);
    back.disabled = !i;
    setText(next, i === steps.length - 1 ? 'Start again' : 'Next step');
    items.forEach((li, j) => { li.className = j < i ? 'done' : ''; if (j === i) tabs[j].setAttribute('aria-current', 'step'); else tabs[j].removeAttribute('aria-current'); });
  }
  /** Shows the words of the step that has these settings, if there is one. */
  const match = () => { for (let i = steps.length - 1; i >= 0; i--) if (Object.entries(after(i)).every(([k, v]) => w.get(k) === v)) return show(i); };

  /* ---------- the diagram ---------- */
  const live = el('p', { class: 'live' });
  function watch(n: number) {
    const found = findMove(lesson, n);
    if (!found) return;
    w = found.w;
    t = calm.matches ? found.t + 5 : found.t - 30;
    playing = !calm.matches;
    match();
    stale();
    sync();
    if (innerWidth < 940) live.scrollIntoView({ block: 'start', behavior: calm.matches ? 'auto' : 'smooth' });
  }
  const moves = lesson.flow.moves.map((m, i) => {
    const details = el('details', { name: 'move', ontoggle: () => { if (details.open) picked = i + 1; else if (picked === i + 1) picked = 0; stale(); } },
      el('summary', {}, el('b', {}, `${i + 1}`), m.title),
      el('p', { html: m.text }),
      m.set ? el('p', { class: 'set', html: m.set }) : null,
      el('button', { class: 'go alt', type: 'button', 'aria-label': `Watch move ${i + 1}: ${m.title}`, onclick: () => watch(i + 1) }, 'Watch it happen'));
    return el('li', {}, details);
  });
  const again = lesson.flow.controls.map((key) => setting(lesson.controls.find((c) => c.key === key)!, (v) => { change({ ...lesson.flow.needs, [key]: v }); match(); }));

  /* ---------- the page ---------- */
  const say = el('span');
  const facts = lesson.figures.map((f) => ({ f, dd: el('dd') }));
  const section = (name: string, cls: string, ...children: (Node | null)[]) => el('section', { class: `in block ${cls}` }, el('h2', {}, name), ...children);
  const lines = lesson.code.java.trim().split('\n').map((l) => { const [code, mark] = l.split('//@'); return { mark: mark?.trim(), node: el('span', { class: 'ln' }, `${code.trimEnd()}\n`) }; });
  const pre = el('pre', { tabindex: '0', 'aria-label': 'Java example' }, el('code', {}, ...lines.map((l) => l.node)));
  const copy = el('button', { class: 'go alt', type: 'button', onclick: () => navigator.clipboard.writeText(pre.textContent ?? '').then(() => setText(copy, 'Copied'), () => setText(copy, 'Select the code to copy')) }, 'Copy');

  const list = el('ol', { class: 'steps' }, ...items);
  list.style.setProperty('--n', `${steps.length}`);
  root.replaceChildren(
    el('div', { class: 'in head' }, el('h1', { tabindex: '-1' }, lesson.heading), el('p', {}, lesson.idea)),
    el('div', { class: 'stage' }, el('div', { class: 'in' },
      list,
      el('div', { class: 'tale' }, el('div', { class: 'words' }, el('div', { 'aria-live': 'polite' }, title, text), ...room), el('div', { class: 'move' }, back, next)),
      el('p', { class: 'say' }, el('b', {}, lesson.follow), ' ', say),
      map,
      trailButton,
      trail,
      el('dl', { class: 'facts' }, ...facts.map(({ f, dd }) => el('div', {}, el('dt', {}, f.name), dd))),
      el('div', { class: 'ctl' },
        plays[0],
        ...lesson.controls.map((c) => setting(c, (v) => change({ [c.key]: v }))),
        choice('Speed', [['0.5', 'Half'], ['1', 'Normal'], ['2', 'Double']], '1', (v) => { speed = Number(v); }).node,
        el('div', { class: 'slide' }, el('label', { class: 'lab', for: 'rewind' }, el('span', {}, 'Rewind'), rewound), rewind)),
      el('p', { class: 'key' }, ...lesson.key.map(([m, words]) => el('span', { html: `<svg width="14" height="14" aria-hidden="true">${MARKS[m]}</svg>${words}` })), el('span', {}, 'Tap any dot to follow it.')))),
    section(lesson.states.title, '',
      el('p', { class: 'name', html: lesson.states.text }),
      el('div', { class: 'three' }, ...lesson.states.cards.map((c) => el('div', {}, el('div', { html: `<svg viewBox="0 0 150 64" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${c.drawing}</svg>` }), el('h3', {}, c.title), el('p', { html: c.text }))))),
    el('section', { class: 'flow' }, el('div', { class: 'in' },
      el('h2', {}, lesson.flow.title),
      el('p', { class: 'name', html: lesson.flow.text }),
      el('div', { class: 'pairs' },
        el('div', {}, live, flow, el('div', { class: 'ctl' }, plays[1], ...again)),
        el('ol', { class: 'moves' }, ...moves)))),
    section(lesson.more.title, '', el('div', { class: 'deep' }, ...lesson.more.items.map(([h, p]) => el('div', {}, el('h3', {}, h), el('p', { html: p }))))),
    section(lesson.code.title, '', el('div', { class: 'code' },
      el('div', { class: 'box' }, el('div', { class: 'copy' }, copy), pre),
      el('div', { class: 'notes' }, ...lesson.code.notes.map((n) => el('div', {}, n.title ? el('h3', {}, n.title) : null, el('p', { html: n.text })))))),
    section('Remember three things', '', el('div', { class: 'three' }, ...lesson.points.map(([h, p]) => el('div', {}, el('h3', {}, h), el('p', { html: p }))))),
    el('section', { class: 'try' }, el('div', { class: 'in' }, el('h2', {}, 'Try this'), el('p', { html: lesson.challenge.question }), el('details', {}, el('summary', {}, 'Show the answer'), el('p', { html: lesson.challenge.answer })))),
    section('Sources', 'end', el('ul', { class: 'sources' }, ...lesson.sources.map(([name, href, by]) => el('li', {}, el('a', { href }, name), `, ${by}`)))),
    links,
  );
  show(0);

  /* ---------- the one clock ---------- */
  let last = performance.now();
  let handle = 0;
  const frame = (now: number) => {
    const dt = Math.min(60, now - last);
    last = now;
    const seen = stages.filter((o) => o.seen);
    if (seen.length && playing) {
      t += (dt / 1000) * PER_SECOND * speed;
      if (t > w.now) w.advance(t);
      dirty = true;
      sync();
    }
    if (dirty) {
      dirty = false;
      const s = new Snap(w, t);
      for (const o of seen) o.draw(s);
      setText(say, tell(s));
      for (const { f, dd } of facts) setText(dd, f.value(s));
      setText(live, lesson.flow.live(s));
      const hot = hotMoves(lesson.flow, s);
      moves.forEach((li, i) => li.classList.toggle('hot', hot.has(i + 1)));
      const run = lesson.code.runs?.(s);
      for (const l of lines) if (l.mark) l.node.classList.toggle('runs', l.mark === run);
    }
    handle = requestAnimationFrame(frame);
  };
  sync();
  handle = requestAnimationFrame(frame);
  const theme = onThemeChange(stale);
  return () => { cancelAnimationFrame(handle); theme(); for (const o of stages) o.stop(); };
}
