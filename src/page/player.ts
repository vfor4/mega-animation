import type { Choice, Lesson, Story } from '../lessons/lesson';

/** The lessons before and after this one. The links are not part of the designs. */
export interface Neighbours { previous?: Lesson<any>; next?: Lesson<any> }

const svg = (d: string) => `<svg viewBox="0 0 16 16"><path d="${d}"/></svg>`;
const PLAY = svg('M3 1l11 7-11 7z');
const ICONS = { play: `${PLAY}Play`, pause: `${svg('M3 2h4v12H3zM9 2h4v12H9z')}Pause`, again: `${PLAY}Replay` };

const link = (word: string, l?: Lesson<any>) => (l ? `<a class="${word.toLowerCase()}" href="#/${l.id}">${word}: ${l.name}</a>` : '');

const options = (name: string, prefix: string, choices: Choice[], chosen: string) =>
  choices.map((c) => `<label><input type="radio" name="${name}" id="${prefix}-${c.id}" value="${c.id}"${c.id === chosen ? ' checked' : ''}>${c.label}</label>`).join('\n');

const picture = (l: Lesson<any>) => `<svg id="stage" role="img" aria-label="${l.stageLabel}"></svg>`;
const timeline = (l: Lesson<any>) => `<svg id="trace" role="slider" tabindex="0" aria-label="${l.traceLabel}" aria-valuemin="1"></svg>`;

const page = <S extends Story>(l: Lesson<S>, near: Neighbours) => `<main style="--cap:${l.captionHeight.wide};--cap-phone:${l.captionHeight.phone}${l.choiceWidth ? `;--choice:${l.choiceWidth}` : ''}">
<h1>${l.heading}</h1>
<p>${l.intro}</p>
<fieldset id="pick">
<legend>${l.question}</legend>
${options('bad', 'bad', l.choices, l.start.split(':')[0])}
</fieldset>${l.variants ? '\n<fieldset id="with"></fieldset>' : ''}
<div id="say">
<p id="cap" aria-live="polite"></p>
<div id="btns">
<button id="back" aria-label="Back one step">${svg('M3 2h2v12H3zM14 2v12L6 8z')}</button>
<button id="play"></button>
<button id="next" aria-label="Play the next step">${svg('M11 2h2v12h-2zM2 2v12l8-6z')}</button>
<button id="again" aria-label="Start again">${svg('M8 2a6 6 0 1 0 6 6h-2a4 4 0 1 1-4-4v3l5-4-5-4z')}</button>
</div>
</div>
${(l.timelineFirst ? [timeline(l), picture(l)] : [picture(l), ...(l.control ? [l.control.html] : []), timeline(l)]).join('\n')}
${l.extra?.html ?? ''}<section id="notes" aria-label="${l.notesLabel ?? 'What real code also needs'}">
${l.notes.map((n) => `<div><h2>${n.title}</h2><p>${n.html}</p></div>`).join('\n')}
</section>
<small>${l.small}</small>
<nav aria-label="More lessons">${link('Previous', near.previous)}${link('Next', near.next)}<a class="build" href="#/build">Build your own animation</a></nav>
</main>`;

/** Shows a lesson and plays it. Returns a function that takes it away again. The texts of a lesson are our own, so they may hold html. */
export function openLesson<S extends Story>(lesson: Lesson<S>, near: Neighbours): () => void {
  document.title = lesson.title;
  document.body.insertAdjacentHTML('afterbegin', page(lesson, near));

  const $ = <E extends Element = HTMLElement>(id: string) => document.getElementById(id) as unknown as E;
  const stage = $<SVGSVGElement>('stage'), trace = $<SVGSVGElement>('trace'), caption = $('cap'), playButton = $('play');
  // Readers who ask for less motion see the end of each step instead of a film.
  const still = matchMedia('(prefers-reduced-motion:reduce)');

  let story = lesson.plan(lesson.start);
  let t = 0, playing = false, until = Infinity, last = 0, shown = '';

  const stepNow = () => Math.max(0, story.steps.findLastIndex((s) => t >= s.t - 1e-6));
  const endOf = (i: number) => (i + 1 < story.steps.length ? story.steps[i + 1].t - .03 : story.end);

  function draw() {
    const i = stepNow(), at = still.matches ? endOf(i) : t, width = Math.round(stage.clientWidth);
    if (!width) return;
    lesson.control?.update(story, at);
    for (const [node, picture] of [[stage, lesson.drawStage(story, at, width)], [trace, lesson.drawTrace(story, at, width)]] as const) {
      node.setAttribute('viewBox', `0 0 ${width} ${picture.h}`);
      node.style.height = `${picture.h}px`;
      node.innerHTML = picture.s;
    }
    const key = story.bad + i;
    if (key !== shown) {
      shown = key;
      const { length } = story.steps, sentence = story.steps[i].s;
      caption.innerHTML = `<b>Step ${i + 1} of ${length}</b>`;
      caption.append(sentence);
      trace.setAttribute('aria-valuemax', `${length}`);
      trace.setAttribute('aria-valuenow', `${i + 1}`);
      trace.setAttribute('aria-valuetext', sentence);
    }
    const icon = playing ? 'pause' : t >= story.end - .01 ? 'again' : 'play';
    if (playButton.dataset.k !== icon) {
      playButton.dataset.k = icon;
      playButton.innerHTML = ICONS[icon];
    }
  }

  function frame(now: number) {
    if (!playing) return;
    t += Math.max(0, Math.min(.1, (now - last) / 1000));
    last = now;
    const goal = Math.min(until, story.end);
    if (t >= goal) {
      t = goal;
      playing = false;
      until = Infinity;
    }
    draw();
    if (playing) requestAnimationFrame(frame);
  }

  function play(to = Infinity) {
    lesson.control?.reset(story);
    if (t >= story.end - .01) t = 0;
    until = to;
    last = performance.now();
    if (!playing) {
      playing = true;
      requestAnimationFrame(frame);
    }
    draw();
  }

  function stop() {
    playing = false;
    until = Infinity;
  }

  function pause() {
    lesson.control?.reset(story);
    stop();
    draw();
  }

  function restart() {
    t = 0;
    playing = false;
    play();
  }

  /** Plays the next step and stops. While a step is running, this goes on to the one after it. */
  function next() {
    let i = stepNow();
    if (playing || t >= endOf(i) - .08) i = i + 1 < story.steps.length ? i + 1 : 0;
    if (i === 0 && t >= story.end - .1) t = 0;
    t = Math.max(t, i ? story.steps[i].t : 0);
    if (still.matches) {
      t = endOf(i);
      pause();
    } else play(endOf(i));
  }

  /** Goes to the start of this step, or to the step before it when this one has only just started. */
  function back() {
    let i = stepNow();
    if (t - story.steps[i].t < .5 || still.matches) i = Math.max(0, i - 1);
    t = still.matches ? endOf(i) : i ? story.steps[i].t : 0;
    pause();
  }

  const toggle = () => (playing ? pause() : play());
  const jump = (to: number) => { t = to; pause(); };

  playButton.onclick = toggle;
  $('next').onclick = next;
  $('back').onclick = back;
  $('again').onclick = restart;

  /** Sets the buttons to a run. When the second choice doesn't exist here, it takes the first one. */
  function choose(first: string, second?: string) {
    let id = first;
    $<HTMLInputElement>(`bad-${first}`).checked = true;
    const variant = lesson.variants?.[first];
    if (lesson.variants) $('with').hidden = !variant;
    if (variant) {
      const { question, choices } = variant, chosen = (choices.find((c) => c.id === second) ?? choices[0]).id;
      $('with').className = choices.length > 4 ? 'six' : '';
      $('with').innerHTML = `<legend>${question}</legend>${options('with', 'with', choices, chosen)}`;
      id = `${first}:${chosen}`;
    }
    lesson.extra?.opened?.(id);
    return id;
  }
  function open(first: string, second?: string) {
    story = lesson.plan(choose(first, second));
    restart();
  }
  const parts = (id: string) => id.split(':') as [string, string?];
  const valueOf = (e: Event) => (e.target as HTMLInputElement).value;
  $('pick').onchange = (e) => open(valueOf(e), parts(story.bad)[1]);
  if (lesson.variants) $('with').onchange = (e) => open(parts(story.bad)[0], valueOf(e));

  lesson.control?.connect((apply) => {
    stop();
    apply(story);
    draw();
  });

  const endExtra = lesson.extra?.connect((id) => open(...parts(id)));
  choose(...parts(lesson.start));

  const drag = (e: PointerEvent) => {
    const box = trace.getBoundingClientRect(), { x0, x1 } = lesson.axis(Math.round(box.width));
    jump(Math.max(0, Math.min(1, (e.clientX - box.left - x0) / (x1 - x0))) * story.end);
  };
  trace.onpointerdown = (e) => { trace.setPointerCapture(e.pointerId); drag(e); };
  trace.onpointermove = (e) => { if (e.buttons) drag(e); };
  trace.onkeydown = (e) => {
    const action = { ArrowRight: next, ArrowUp: next, ArrowLeft: back, ArrowDown: back, Home: () => jump(0), End: () => jump(story.end) }[e.key];
    if (action) {
      e.preventDefault();
      action();
    }
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === ' ' && !(e.target as Element).closest('button,input,a')) {
      e.preventDefault();
      toggle();
    }
  };
  document.addEventListener('keydown', onKey);

  const size = new ResizeObserver(draw);
  size.observe(stage);
  still.onchange = draw;
  if (still.matches) jump(story.end);
  else play();

  return () => {
    playing = false;
    endExtra?.();
    size.disconnect();
    still.onchange = null;
    document.removeEventListener('keydown', onKey);
    document.querySelector('main')?.remove();
  };
}
