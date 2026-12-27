import { drawSlimTimeline, slimAxis } from '../draw/slim-timeline';
import { clamp } from '../draw/svg';
import { emptyBoard, NARROW, newId, readBoard, WIDE, type Board, type MoveId, type Place, type RuleId, type Shape, type Step } from './board';
import { boardAt, makeFilm } from './engine';
import { READY, unpack } from './groups';
import { MOVES, sentence } from './moves';
import { playTiles } from './parts-page';
import { insideChoice, isLoop, RULES, ruleWords } from './rules';
import { boardSettings, groupSettings, shapeSettings, stepSettings } from './settings';
import { atStart, bounds, canResize, drawShape, nameOf, ringWay, route, safeText, spot, wayOf, type Bounds, type Point, type State } from './shapes';
import * as store from './store';
import { MOVE_TILES, SHAPE_TILES, shapePicture, tileOf } from './tiles';
import './build.css';

const svg = (d: string) => `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="${d}"/></svg>`;
const ICONS = { play: 'M3 1l11 7-11 7z', pause: 'M3 2h4v12H3zM9 2h4v12H9z', back: 'M3 2h2v12H3zM14 2v12L6 8z', next: 'M11 2h2v12h-2zM2 2v12l8-6z', start: 'M8 2a6 6 0 1 0 6 6h-2a4 4 0 1 1-4-4v3l5-4-5-4z', undo: 'M6 2v3h4a4 4 0 0 1 0 9H5v-2h5a2 2 0 0 0 0-5H6v3L1 6z', redo: 'M10 2v3H6a4 4 0 0 0 0 9h5v-2H6a2 2 0 0 1 0-5h4v3l5-4z' };
const TABS = [['shapes', 'Shapes'], ['moves', 'Moves'], ['rules', 'Rules'], ['ready', 'Ready-made']] as const;
type Tab = (typeof TABS)[number][0];
type Picked = { kind: 'shape' | 'step' | 'group'; id: string } | null;

const HTML = `<h1>Build your own animation</h1>
<p>Put shapes on the board, give them moves, and say when each move happens.</p>
<div class="links"><a href="#/">Lessons</a><a href="#/parts">All tiny parts</a></div>
<div id="file"><input id="name" aria-label="Name of the animation" maxlength="60" autocomplete="off">
<button data-act="undo" id="undo" aria-label="Undo">${svg(ICONS.undo)}</button><button data-act="redo" id="redo" aria-label="Redo">${svg(ICONS.redo)}</button><span class="gap"></span>
<button data-act="new">New</button><button data-act="mine">My animations</button><button data-act="export">Copy as text</button><button data-act="import">Paste text</button></div>
<div id="work">
<div id="middle"><section id="screen" aria-label="Board">
<div id="board"><svg id="stage-own" tabindex="0" role="application" aria-label="The board. Arrow keys move the picked shape, Delete removes it."></svg></div>
<div id="controls"><button data-act="start" aria-label="Back to the start">${svg(ICONS.start)}</button><button data-act="back" aria-label="Back one step">${svg(ICONS.back)}</button><button id="play" data-act="play"></button><button data-act="next" aria-label="Play the next step">${svg(ICONS.next)}</button><button data-act="speed" id="speed" aria-label="Speed">1×</button></div>
<svg id="time" role="slider" tabindex="0" aria-label="Time" aria-valuemin="0"></svg>
<div id="panels" role="group" aria-label="What to show below the board"><button data-panel="parts">Parts</button><button data-panel="steps">Steps</button><button data-panel="settings">Settings</button></div>
</section><section id="settings" aria-label="Settings"></section></div>
<section id="parts" aria-label="Parts"><div role="tablist" aria-label="Kinds of parts">${TABS.map(([id, name]) => `<button role="tab" id="tab-${id}" data-tab="${id}" aria-controls="tray">${name}</button>`).join('')}</div>
<p id="hint"></p><ul class="tiles" id="tray" role="tabpanel"></ul></section>
<section id="list" aria-label="Steps"><header><h2>Steps</h2><span id="how-many"></span></header><ol id="steps"></ol></section>
</div><div id="toast" role="status"></div><dialog id="window"></dialog>`;

/** Opens the page. `start` is a ready-made group to begin with. Returns a function that closes the page. */
export function openBuilder(start = ''): () => void {
  document.title = 'Build your own animation';
  const main = document.createElement('main');
  main.id = 'build';
  main.innerHTML = HTML;
  document.body.prepend(main);
  const $ = <E extends Element = HTMLElement>(id: string) => document.getElementById(id) as unknown as E;
  const stage = $<SVGSVGElement>('stage-own'), clock = $<SVGSVGElement>('time'), steps = $('steps'), settings = $('settings'), tray = $('tray'), box = $('board'), windowBox = $<HTMLDialogElement>('window');
  const ending = new AbortController(), { signal } = ending, still = matchMedia('(prefers-reduced-motion:reduce)');

  /** On a small screen, only one panel is open below the board. */
  const isSmall = () => getComputedStyle($('panels')).display !== 'none';

  // ---- the animation that is open
  const example = (id: string, name?: string): Board => {
    const r = READY.find((r) => r.id === id)!;
    return { ...emptyBoard(isSmall() ? NARROW : WIDE, name ?? r.name), ...unpack(r) };
  };
  let board = store.load()!;
  // A ready-made group from a link is saved only when the reader changes something.
  let fresh = READY.some((r) => r.id === start);
  if (fresh) board = example(start);
  else if (!board) store.add((board = example('service', 'My first animation')));
  let film = makeFilm(board), high = 0;
  let t = 0, playing = false, until = Infinity, last = 0, speed = 1;
  let picked: Picked = null, tab: Tab = 'shapes', lost = false;
  const folded = new Set<string>();
  let past: string[] = [], future: string[] = [], lastKey = '', lastTime = 0, saving = 0;

  const shapeOf = (id: string | undefined) => board.shapes.find((s) => s.id === id);
  const stepAt = (id: string) => board.steps.findIndex((q) => q.id === id);
  const pickedStep = () => (picked?.kind === 'step' ? board.steps[stepAt(picked.id)] : undefined);
  /** The shape that a tapped move is for. */
  const target = () => (picked?.kind === 'shape' ? shapeOf(picked.id) : shapeOf(pickedStep()?.shape));
  /** Nothing plays, so the board shows the start, and also what is not there yet. */
  const atRest = () => t === 0 && !playing;

  const toast = $('toast');
  let quiet = 0;
  function say(words: string) {
    // An open window lies above everything else, so then the message goes inside it.
    (windowBox.open ? windowBox : main).append(toast);
    toast.textContent = words;
    clearTimeout(quiet);
    quiet = window.setTimeout(() => { toast.textContent = ''; }, 4200);
  }
  windowBox.addEventListener('close', () => main.append(toast));

  /** Every change goes through here, so it can be undone. Changes with the same key in a row count as one. */
  function change(edit: () => void, key = '') {
    remember(key);
    edit();
    refresh(key.startsWith('type'));
  }
  function remember(key = '') {
    const now = performance.now();
    if (!key || key !== lastKey || now - lastTime > 1200) past = [...past.slice(-99), JSON.stringify(board)];
    [future, lastKey, lastTime] = [[], key, now];
  }
  function travel(from: string[], to: string[]) {
    const before = from.pop();
    if (!before) return;
    to.push(JSON.stringify(board));
    board = JSON.parse(before);
    lastKey = '';
    stop();
    t = 0;
    refresh();
  }
  function keep() {
    clearTimeout(saving);
    saving = 0;
    if (fresh && !past.length) return;
    const saved = fresh ? store.add(board) : store.save(board);
    if (fresh) history.replaceState(null, '', '#/build');
    fresh = false;
    if (!saved && !lost) {
      lost = true;
      say('This browser can’t save. Use “Copy as text” to keep your animation.');
    }
  }
  /** Works everything out again after a change. */
  function refresh(typing = false) {
    if (picked && !(picked.kind === 'shape' ? shapeOf(picked.id) : picked.kind === 'step' ? pickedStep() : board.groups[picked.id])) picked = null;
    film = makeFilm(board);
    t = Math.min(t, film.end);
    measure();
    draw();
    drawSteps();
    if (!typing) drawSettings();
    drawFile();
    clearTimeout(saving);
    saving = window.setTimeout(keep, 300);
  }
  function measure() {
    const all = boardAt(board, film, 0), find = (id: string) => all.get(id);
    const bottoms = [...all.values()].flatMap((s) => (s.kind === 'line' ? route(s, find).map((p) => p[1]) : [bounds(s).y1]));
    high = Math.max(280, ...bottoms.map((y) => y + 34), ...film.events.flatMap((e) => (e.step.move === 'go' ? [e.goal.way[0][1] + 34] : [])));
  }
  function openBoard(next: Board) {
    board = next;
    if (fresh) history.replaceState(null, '', '#/build');
    fresh = false;
    [past, future, picked, lastKey] = [[], [], null, ''];
    stop();
    t = 0;
    folded.clear();
    refresh();
    if (!still.matches && film.events.length) play();
  }

  // ---- drawing
  const hit = (s: State, find: (id: string) => State | undefined) => {
    if (s.kind === 'line') return `<path d="${wayOf(route(s, find))}" fill="none" stroke="transparent" stroke-width="22" pointer-events="stroke"/>`;
    const { x0, y0, x1, y1 } = bounds(s), mx = Math.max(0, 28 - (x1 - x0)) / 2, my = Math.max(0, 28 - (y1 - y0)) / 2, area = `x="${x0 - mx}" y="${y0 - my}" width="${x1 - x0 + 2 * mx}" height="${y1 - y0 + 2 * my}"`;
    if (s.kind === 'ring') return `<path d="${wayOf(ringWay(s))}" fill="none" stroke="transparent" stroke-width="22" pointer-events="stroke"/>`;
    // A see-through box can only be touched at its border, so it doesn't block what is under it.
    return s.kind === 'box' && s.look === 'hollow' ? `<rect ${area} fill="none" stroke="transparent" stroke-width="16" pointer-events="stroke"/>` : `<rect ${area} fill="none" pointer-events="all"/>`;
  };
  const knob = (h: string, [x, y]: Point, label: string, inside = '') => `<g data-h="${h}"><title>${label}</title><circle cx="${x}" cy="${y}" r="20" fill="none" pointer-events="all"/><circle cx="${x}" cy="${y}" r="8" fill="var(--bg)" stroke="var(--move)" stroke-width="2.5"/>${inside}</g>`;
  const around = ({ x0, y0, x1, y1 }: Bounds, more = '') => `<rect x="${x0 - 5}" y="${y0 - 5}" width="${x1 - x0 + 10}" height="${y1 - y0 + 10}" rx="5" fill="none" stroke="var(--move)" stroke-width="1.6" stroke-dasharray="4 3" pointer-events="none" ${more}/>`;
  const joinAt = (b: Bounds): Point => [(b.x0 + b.x1) / 2, b.y1 + 22 > high - 8 ? b.y0 - 20 : b.y1 + 20];

  /** Where the picked step takes its shape. */
  function goalOf(q: Step, view: Map<string, State>): { from: Point; to: Point } | null {
    const now = view.get(q.shape), e = film.events.find((e) => e.step.id === q.id);
    if (!now || (q.move !== 'go' && q.move !== 'shift')) return null;
    const from: Point = e ? [e.from.x, e.from.y] : [now.x, now.y];
    if (q.move === 'shift') return { from, to: [from[0] + (q.to?.x ?? 0), from[1] + (q.to?.y ?? 0)] };
    return { from, to: q.to ? spot(q.to, (id) => view.get(id)) : from };
  }
  function overlay(view: Map<string, State>) {
    const find = (id: string) => view.get(id);
    let s = guides.map(([a, b]) => `<path d="M${a[0]} ${a[1]}L${b[0]} ${b[1]}" stroke="var(--move)" stroke-width="1" pointer-events="none"/>`).join('');
    if (picked?.kind === 'group') return s + board.shapes.filter((x) => x.group === picked!.id && x.kind !== 'line').map((x) => around(bounds(view.get(x.id)!), 'opacity=".5"')).join('');
    const shape = target(), now = shape && view.get(shape.id), q = pickedStep();
    if (!now) return s;
    if (q) {
      const goal = goalOf(q, view), line = (q.move === 'follow' || q.move === 'round') && q.line ? view.get(q.line) : undefined;
      if (now.kind !== 'line' && now.seen > 0) s += around(bounds(now));
      if (line) s += `<path d="${wayOf(line.kind === 'ring' ? ringWay(line) : route(line, find))}" fill="none" stroke="var(--move)" stroke-width="9" opacity=".35" pointer-events="none"/>`;
      if (!goal) return s;
      const { from, to } = goal, ghost: State = { ...now, x: to[0], y: to[1], seen: .55, grown: 1 };
      return `${s}<path d="M${from[0]} ${from[1]}L${to[0]} ${to[1]}" stroke="var(--move)" stroke-width="2" stroke-dasharray="2 5" pointer-events="none"/><g data-h="target"><title>Drag this to where it goes</title>${drawShape(ghost, find)}${around(bounds(ghost))}<circle cx="${to[0]}" cy="${to[1]}" r="22" fill="none" pointer-events="all"/><circle cx="${to[0]}" cy="${to[1]}" r="6" fill="var(--bg)" stroke="var(--move)" stroke-width="2.5"/></g>`;
    }
    if (!atRest()) return s;
    if (now.kind === 'line') {
      const way = route(now, find);
      return s + knob('from', way[0], 'Drag the start') + knob('to', way[way.length - 1], 'Drag the end');
    }
    const b = bounds(now), [jx, jy] = joinAt(b);
    return s + around(b) + knob('join', [jx, jy], 'Drag this to another shape to connect them', `<path d="M${jx - 3.5} ${jy}h7M${jx} ${jy - 3.5}l3.5 3.5l-3.5 3.5" fill="none" stroke="var(--move)" stroke-width="1.8" pointer-events="none"/>`)
      + (canResize(now.kind) ? `<g data-h="size"><title>Drag to change the size</title><circle cx="${b.x1 + 4}" cy="${b.y1 + 4}" r="17" fill="none" pointer-events="all"/><rect x="${b.x1 - 1}" y="${b.y1 - 1}" width="11" height="11" fill="var(--bg)" stroke="var(--move)" stroke-width="2.5"/></g>` : '');
  }

  function draw() {
    const rest = atRest(), view = boardAt(board, film, t), find = (id: string) => view.get(id);
    let s = '';
    for (const shape of board.shapes) {
      const now = view.get(shape.id)!, picture = drawShape(rest && shape.hidden ? { ...now, seen: .36 } : now, find);
      if (picture) s += `<g data-id="${shape.id}">${picture}${hit(now, find)}</g>`;
    }
    stage.setAttribute('viewBox', `0 0 ${board.w} ${Math.round(high)}`);
    stage.innerHTML = s + (playing ? '' : overlay(view)) + loose;

    const width = Math.round(clock.clientWidth), line = drawSlimTimeline({ bad: '', end: film.end || 1, steps: [0, ...film.marks].map((t) => ({ t, s: '' })) }, t, width);
    clock.setAttribute('viewBox', `0 0 ${width} ${line.h}`);
    clock.style.height = `${line.h}px`;
    clock.innerHTML = line.s;
    clock.setAttribute('aria-valuemax', film.end.toFixed(1));
    clock.setAttribute('aria-valuenow', t.toFixed(1));

    const icon = playing ? 'pause' : t >= film.end - .01 && film.end ? 'again' : 'play', button = $('play');
    if (button.dataset.k !== icon) {
      button.dataset.k = icon;
      button.innerHTML = icon === 'pause' ? `${svg(ICONS.pause)}Pause` : `${svg(ICONS.play)}${icon === 'again' ? 'Replay' : 'Play'}`;
    }
    const now = new Set<string>();
    if (!rest) for (const e of film.events) if (t >= e.t && t < e.t + Math.max(e.d, .45)) now.add(e.step.id).add(`g${e.step.group}`);
    for (const li of steps.children as unknown as HTMLElement[]) li.classList.toggle('now', now.has(li.dataset.step ?? `g${li.dataset.group}`));
  }

  /** A small picture of the shape of a step. */
  function stepIcon(q: Step) {
    const s = shapeOf(q.shape);
    if (!s) return `<svg viewBox="0 0 34 28" aria-hidden="true">${drawShape(atStart({ id: '', kind: 'sign', sign: 'undo', x: 17, y: 14, w: 32, h: 32, color: 'wait' }), () => undefined)}</svg>`;
    const color = q.move === 'color' && q.color ? q.color : s.color, sign = q.move === 'sign' ? q.sign : s.sign, look = q.move === 'look' ? q.look : s.look, x = 17, y = 14;
    const small: Partial<Shape> = s.kind === 'box' ? { w: 26, h: 20, words: '', thick: 2 } : s.kind === 'strip' ? { w: 30, h: 12, words: '' } : s.kind === 'words' ? { words: 'Aa', size: 16, bold: true, align: 'middle' } : s.kind === 'bar' ? { w: 30, h: 5, fill: .6 } : s.kind === 'line' ? { from: { x: 2, y: s.bend && s.bend !== 'straight' ? 22 : 14 }, to: { x: 32, y: s.bend === 'across' || s.bend === 'down' ? 6 : s.bend ? 22 : 14 }, thick: 2, tip: false, turn: 0 }
      : s.kind === 'tag' ? { words: '', sign: undefined } : s.kind === 'lines' ? { w: 28, h: 18 } : s.kind === 'marker' ? { h: 26 } : s.kind === 'bucket' ? { w: 20, h: 25, words: '1' } : { w: Math.min(24, Math.max(14, s.w)), h: Math.min(24, Math.max(14, s.h)) };
    const picture = s.kind === 'tag' ? `<rect x="4.8" y="5.8" width="24.4" height="16.4" rx="${s.round ? 8 : 4}" fill="${look && look !== 'full' ? 'none' : `var(--${color})`}" stroke="var(--${color})" stroke-width="1.6"/>` : drawShape(atStart({ ...s, ...small, x, y, color: s.kind === 'words' || s.kind === 'sign' ? (color === 'on' ? 'ink' : color) : color, sign, look, hidden: false }), () => undefined);
    return `<svg viewBox="0 0 34 28" aria-hidden="true">${picture}</svg>`;
  }
  function drawSteps() {
    const inside = insideChoice(board.steps), find = (id: string) => shapeOf(id);
    let before: string | undefined, html = '';
    board.steps.forEach((q, i) => {
      if (q.group !== before && q.group && board.groups[q.group]) {
        const n = board.steps.filter((x) => x.group === q.group).length, open = !folded.has(q.group);
        html += `<li class="head${picked?.kind === 'group' && picked.id === q.group ? ' picked' : ''}" data-group="${q.group}"><button class="fold" data-fold="${q.group}" aria-expanded="${open}">${svg('M5 2l7 6-7 6z')}<b>${safeText(board.groups[q.group])}</b><span>${n} steps</span></button><button class="out" data-group-link="${q.group}">Change</button></li>`;
      }
      before = q.group;
      if (q.group && folded.has(q.group)) return;
      const back = isLoop(q.rule) ? stepAt(q.back ?? '') : -1, words = isLoop(q.rule) ? (back < 0 || back >= i ? 'Choose where it goes back to' : `Go back to step ${back + 1}`) : sentence(q, find);
      html += `<li data-step="${q.id}" class="${[q.off && 'off', inside[i] && 'in', picked?.id === q.id && 'picked'].filter(Boolean).join(' ')}"><span class="grip" data-grip="${q.id}" title="Drag to move this step">${i + 1}</span><button class="row" data-step-link="${q.id}">${stepIcon(q)}<span><i>${safeText(ruleWords(q, i, find))}</i><b>${safeText(words)}</b></span></button><button class="out" data-out="${q.id}" aria-label="${q.off ? 'Put back' : 'Take out'} step ${i + 1}">${q.off ? 'Put back' : 'Take out'}</button></li>`;
    });
    steps.innerHTML = html || '<li style="display:block;padding:14px 0"><p class="help">No steps yet. Pick a shape on the board, then tap a move. Or start with a ready-made group.</p></li>';
    $('how-many').textContent = board.steps.length ? `${board.steps.length}, ${film.end.toFixed(1)} s${film.cut ? ', cut off because it’s too long' : ''}` : '';
  }
  function drawSettings() {
    const q = pickedStep(), s = picked?.kind === 'shape' ? shapeOf(picked.id) : undefined, focused = (document.activeElement as HTMLElement | null)?.closest('#settings') ? document.activeElement as HTMLElement : null;
    const again = focused && (focused.id ? `#${focused.id}` : focused.dataset.key ? `[data-key="${focused.dataset.key}"]${focused.dataset.v != null ? `[data-v="${focused.dataset.v}"]` : ''}${focused.dataset.by ? `[data-by="${focused.dataset.by}"]` : ''}` : focused.dataset.act ? `[data-act="${focused.dataset.act}"]` : '');
    settings.innerHTML = s ? shapeSettings(s, board) : q ? stepSettings(q, stepAt(q.id), board) : picked ? groupSettings(picked.id, board) : boardSettings(board);
    if (again) settings.querySelector<HTMLElement>(again)?.focus({ preventScroll: true });
    drawHint();
  }
  function drawFile() {
    const name = $<HTMLInputElement>('name');
    if (document.activeElement !== name) name.value = board.name;
    $<HTMLButtonElement>('undo').disabled = !past.length;
    $<HTMLButtonElement>('redo').disabled = !future.length;
    box.className = board.w === WIDE ? 'wide' : 'narrow';
  }

  // ---- the tray
  let stopTiles = () => {};
  function drawTray() {
    stopTiles();
    main.querySelectorAll<HTMLElement>('[data-tab]').forEach((b) => b.setAttribute('aria-selected', `${b.dataset.tab === tab}`));
    tray.className = `tiles${tab === 'ready' ? ' ready' : ''}`;
    tray.setAttribute('aria-labelledby', `tab-${tab}`);
    const tile = (id: string, name: string, picture: string, note = '', view = '0 0 110 64') => `<li><button class="tile" data-tile="${id}"><svg viewBox="${view}" aria-hidden="true">${picture}</svg><b>${name}</b>${note ? `<span>${note}</span>` : ''}</button></li>`;
    if (tab === 'shapes') tray.innerHTML = SHAPE_TILES.map((s) => tile(s.id, s.name, shapePicture(s))).join('');
    if (tab === 'moves') tray.innerHTML = MOVE_TILES.map((m) => tile(m.id, m.name, '')).join('');
    if (tab === 'rules') tray.innerHTML = RULE_ORDER.map((r) => tile(r, RULES[r].name, '')).join('');
    if (tab === 'ready') tray.innerHTML = READY.map((r) => tile(r.id, r.name, readyPicture(r.id), r.about, '0 0 360 270')).join('');
    const pictures = [...tray.querySelectorAll<SVGSVGElement>('svg')];
    if (tab === 'moves') {
      pictures[MOVE_TILES.findIndex((m) => m.id === 'disappear')].dataset.still = '.3';
      stopTiles = playTiles(pictures.map((svg, i) => ({ svg, picture: MOVE_TILES[i].picture, secs: 2.1 })));
    } else if (tab === 'rules') {
      stopTiles = playTiles(pictures.map((svg, i) => {
        const r = tileOf(RULE_ORDER[i]), second = r.ids[1] === RULE_ORDER[i];
        return { svg, picture: r.ids.length > 1 && r.ids[0] !== 'enough' ? (p: number) => r.picture(p, second ? 1 : 0) : r.picture, secs: r.secs ?? 2.6 };
      }));
    } else stopTiles = () => {};
    drawHint();
  }
  function drawHint() {
    const s = target(), q = pickedStep(), name = s ? `<b>${safeText(nameOf(s))}</b>` : '';
    $('hint').innerHTML = tab === 'shapes' ? 'Tap a shape, or drag it onto the board.'
      : tab === 'moves' ? (s ? `Tap a move for ${name}, or drag it onto another shape.` : 'Drag a move onto a shape. Or pick a shape first, then tap a move.')
      : tab === 'rules' ? (q ? `Tap a rule for <b>step ${stepAt(q.id) + 1}</b>${isSmall() ? '.' : ', or drag it onto another step.'}` : isSmall() ? 'First pick a step under “Steps”, then tap a rule here.' : 'Drag a rule onto a step in the list. Or pick a step first, then tap a rule.')
      : 'Tap a group, or drag it onto the board. Then you can change every part of it.';
    if (tab === 'moves') tray.querySelectorAll<HTMLElement>('[data-tile]').forEach((b) => b.setAttribute('aria-disabled', `${!!s && !MOVES[b.dataset.tile as MoveId].fits(s.kind)}`));
  }

  // ---- adding things
  function pick(next: Picked) {
    picked = next;
    if (next?.kind === 'step') {
      // The board shows the moment when this step starts.
      stop();
      const e = film.events.find((e) => e.step.id === next.id);
      t = e ? Math.max(.001, e.t) : 0;
    }
    draw();
    drawSteps();
    drawSettings();
  }
  const overlaps = (a: Bounds, b: Bounds, gap: number) => a.x0 < b.x1 + gap && a.x1 > b.x0 - gap && a.y0 < b.y1 + gap && a.y1 > b.y0 - gap;
  const taken = () => { const all = boardAt(board, film, 0); return [...all.values()].map((s) => (s.kind === 'line' ? null : bounds(s))).filter((b) => !!b); };
  function addShape(id: string, at?: Point) {
    const { make } = SHAPE_TILES.find((s) => s.id === id)!, wide = make.kind === 'line' ? make.to!.x : make.w;
    if (!at) {
      // The first free place, from the top left.
      const busy = taken(), w = wide / 2 + 4, h = (make.kind === 'line' ? make.to!.y + 20 : make.h) / 2 + 4;
      search: for (let y = 20 + h; !at; y += 16) for (let x = 14 + w; x < board.w - w; x += 20) if (!busy.some((b) => overlaps({ x0: x - w, x1: x + w, y0: y - h, y1: y + h }, b, 8))) { at = [x, y]; break search; }
    }
    const [x, y] = at!.map(Math.round), move = (p: Place) => ({ x: x - make.to!.x / 2 + p.x, y: y - make.to!.y / 2 + p.y });
    const shape: Shape = { ...make, id: newId(), x: make.kind === 'words' ? x - 35 : x, y, ...(make.from ? { from: move(make.from), to: move(make.to!) } : {}) };
    stop();
    t = 0;
    change(() => { board.shapes.push(shape); picked = { kind: 'shape', id: shape.id }; });
  }
  function addReady(id: string, at?: Point) {
    const r = READY.find((r) => r.id === id)!, all = Object.values(r.shapes).filter((s) => s.kind !== 'line').map((s) => bounds({ ...s, id: '' })), low = Math.max(...all.map((b) => b.y1));
    let [dx, dy] = at ? [Math.max(0, Math.min(board.w - NARROW, at[0] - NARROW / 2)), Math.max(0, at[1] - low / 2)] : [0, 0];
    if (!at) {
      const busy = taken(), free = (x: number, y: number) => !busy.some((b) => overlaps({ x0: x + 4, x1: x + NARROW - 4, y0: y, y1: y + low + 10 }, b, 0));
      search: for (;; dy += 10) for (dx = 0; dx <= board.w - NARROW; dx += NARROW) if (free(dx, dy)) break search;
    }
    const more = unpack(r, Math.round(dx), Math.round(dy)), group = Object.keys(more.groups)[0];
    stop();
    t = 0;
    // The other groups close, so the list stays short.
    Object.keys(board.groups).forEach((g) => folded.add(g));
    change(() => { board.shapes.push(...more.shapes); board.steps.push(...more.steps); Object.assign(board.groups, more.groups); picked = { kind: 'group', id: group }; });
    say(`“${r.name}” is on the board, with ${more.steps.length} steps.`);
  }
  function addStep(move: MoveId, shapeId: string | undefined) {
    const s = shapeOf(shapeId);
    if (!s) return say('First pick a shape on the board.');
    const info = MOVES[move], after = pickedStep();
    if (!info.fits(s.kind)) return say(`“${info.name}” doesn’t work with ${nameOf(s)}.`);
    const q: Step = { id: newId(), rule: 'then', shape: s.id, move, secs: info.secs, ...info.begin?.(s) };
    if (move === 'go') q.to = nearest(s);
    if (move === 'follow') {
      const line = board.shapes.filter((x) => x.kind === 'line').at(-1);
      if (!line) return say('First put a line on the board.');
      q.line = line.id;
    }
    if (move === 'round') {
      const ring = board.shapes.findLast((x) => x.kind === 'ring');
      if (!ring) return say('First put a ring on the board.');
      q.line = ring.id;
    }
    const at = after ? stepAt(after.id) + 1 : board.steps.length;
    if (after?.group) q.group = after.group;
    stop();
    change(() => {
      // Something that appears can't be there already.
      if (info.enters && !s.hidden && move !== 'fill' && move !== 'empty' && !board.steps.slice(0, at).some((x) => x.shape === s.id && MOVES[x.move].leaves)) s.hidden = true;
      board.steps.splice(at, 0, q);
      picked = { kind: 'step', id: q.id };
    });
    watchStep(q.id);
  }
  /** Where a new “Go” leads at first: into the nearest other box, or a little to the side. */
  function nearest(s: Shape): Place {
    const from = shapeNow(s.id), others = board.shapes.filter((x) => x.kind === 'box' && x.look !== 'hollow' && x.id !== s.id && !within(bounds(x), [from.x, from.y]));
    const far = (x: Shape) => Math.hypot(x.x - from.x, x.y - from.y), best = others.sort((a, b) => far(a) - far(b))[0];
    return best ? { x: 0, y: 0, on: best.id } : { x: Math.round(from.x + (from.x + 150 > board.w ? -120 : 120)), y: Math.round(from.y) };
  }
  const shapeNow = (id: string) => boardAt(board, film, film.end).get(id)!;
  const within = (b: Bounds, [x, y]: Point, gap = 0) => x > b.x0 - gap && x < b.x1 + gap && y > b.y0 - gap && y < b.y1 + gap;
  /** Plays just this step, so the reader sees what it does. */
  function watchStep(id: string) {
    const e = film.events.find((e) => e.step.id === id);
    if (!e || still.matches) return pick({ kind: 'step', id });
    t = Math.max(.001, e.t);
    play(Math.min(film.end, e.t + e.d + .5));
  }
  function setRule(rule: RuleId, id: string | undefined) {
    const at = id ? stepAt(id) : board.steps.length - 1, q = board.steps[at];
    if (!q) return say('First add a step.');
    if (isLoop(rule) && !isLoop(q.rule)) {
      // A loop is a step of its own, below this one.
      const first = q.group ? board.steps.findIndex((x) => x.group === q.group) : 0, loop: Step = { id: newId(), rule, shape: '', move: 'appear', secs: 0, back: board.steps[first].id, ...RULES[rule].begin, ...(q.group ? { group: q.group } : {}) };
      change(() => { board.steps.splice(at + 1, 0, loop); picked = { kind: 'step', id: loop.id }; });
      return pick(picked);
    }
    if (isLoop(q.rule) && !isLoop(rule)) return say('This step goes back in the list, so it needs a rule like “Again and again”.');
    change(() => { giveRule(q, rule); picked = { kind: 'step', id: q.id }; });
    watchStep(q.id);
  }
  const giveRule = (q: Step, rule: RuleId) => {
    for (const k of ['of', 'wait', 'longer', 'part', 'n', 'key'] as const) if (!(k === 'of' && RULES[rule].fields.includes('of') && RULES[q.rule].looksAt === RULES[rule].looksAt)) delete q[k];
    Object.assign(q, { rule }, RULES[rule].begin);
  };

  // ---- playing
  function frame(now: number) {
    if (!playing) return;
    t += Math.max(0, Math.min(.1, (now - last) / 1000)) * speed;
    last = now;
    const goal = Math.min(until, film.end);
    if (t >= goal) {
      t = goal;
      stop();
    }
    draw();
    if (playing) requestAnimationFrame(frame);
  }
  function play(to = Infinity) {
    if (!film.events.length) return say('There are no steps yet. Pick a shape, then tap a move.');
    if (t >= film.end - .01) t = 0;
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
  function jump(to: number) {
    stop();
    t = Math.max(0, Math.min(film.end, to));
    draw();
  }
  const nextMark = () => film.marks.find((m) => m > t + .02);

  // ---- what the buttons do
  function removePicked() {
    if (!picked) return;
    const { kind, id } = picked;
    stop();
    if (kind !== 'step') t = 0;
    change(() => {
      if (kind === 'step') {
        const at = stepAt(id);
        board.steps.splice(at, 1);
        // Loops that went back to this step go to the next one.
        for (const q of board.steps) if (q.back === id) q.back = board.steps[at]?.id;
        picked = null;
        return;
      }
      const gone = new Set(board.shapes.filter((s) => (kind === 'shape' ? s.id === id : s.group === id)).map((s) => s.id));
      forget(gone);
      board.steps = board.steps.filter((q) => !gone.has(q.shape) && !(kind === 'group' && q.group === id));
      if (kind === 'group') delete board.groups[id];
      picked = null;
    });
  }
  /** Takes shapes away. What was joined to them stays where it is. */
  function forget(gone: Set<string>) {
    const view = boardAt(board, film, 0), free = (p: Place | undefined): Place | undefined => {
      if (!p?.on || !gone.has(p.on)) return p;
      const [x, y] = spot(p, (id) => view.get(id));
      return { x: Math.round(x), y: Math.round(y) };
    };
    board.shapes = board.shapes.filter((s) => !gone.has(s.id));
    for (const s of board.shapes) if (s.kind === 'line') { s.from = free(s.from); s.to = free(s.to); }
    for (const q of board.steps) {
      if (q.move === 'round' && q.to?.on && gone.has(q.to.on)) delete q.to;
      q.to = free(q.to);
      if (q.of && gone.has(q.of)) delete q.of;
      if (q.line && gone.has(q.line)) delete q.line;
    }
  }
  function copyPicked() {
    if (!picked) return;
    const { kind, id } = picked;
    if (kind === 'step') return change(() => { const at = stepAt(id), q = { ...structuredClone(board.steps[at]), id: newId() }; board.steps.splice(at + 1, 0, q); picked = { kind, id: q.id }; });
    stop();
    t = 0;
    // A copied shape brings no steps, but a copied group does.
    const shapes = board.shapes.filter((s) => (kind === 'shape' ? s.id === id : s.group === id)), old = kind === 'group' ? board.steps.filter((q) => q.group === id) : [], group = kind === 'group' ? newId() : shapes[0]?.group;
    const ids = new Map([...shapes, ...old].map((x) => [x.id, newId()])), as = (x?: string) => (x ? ids.get(x) ?? x : undefined), by = kind === 'group' ? { x: 0, y: Math.max(...shapes.filter((s) => s.kind !== 'line').map((s) => bounds(s).y1)) - Math.min(...shapes.filter((s) => s.kind !== 'line').map((s) => bounds(s).y0)) + 24 } : { x: 24, y: 24 };
    const place = (p?: Place): Place | undefined => (!p ? p : p.on ? { ...p, on: as(p.on)! } : { x: p.x + by.x, y: p.y + by.y });
    const lines = (o: Shape): Partial<Shape> => (o.kind === 'line' ? { from: place(o.from), to: place(o.to) } : {});
    change(() => {
      board.shapes.push(...shapes.map((s) => ({ ...s, ...lines(s), id: ids.get(s.id)!, group, x: s.x + by.x, y: s.y + by.y })));
      board.steps.push(...old.map((q) => ({ ...q, id: ids.get(q.id)!, group, shape: as(q.shape) ?? '', of: as(q.of), line: as(q.line), back: as(q.back), to: q.move === 'shift' ? q.to : place(q.to) })));
      if (kind === 'group') board.groups[group!] = `${board.groups[id]} 2`;
      picked = { kind, id: kind === 'group' ? group! : ids.get(id)! };
    });
  }
  const order = (up: boolean) => change(() => { const s = target()!; board.shapes = board.shapes.filter((x) => x !== s); board.shapes.splice(up ? board.shapes.length : 0, 0, s); });
  /** Puts a step in another place of the list. It joins the group that is around it there. */
  function moveStep(id: string, to: number) {
    const from = stepAt(id);
    if (to === from || to < 0 || to > board.steps.length) return;
    change(() => {
      const [q] = board.steps.splice(from, 1), at = to > from ? to - 1 : to;
      const a = board.steps[at - 1]?.group, b = board.steps[at]?.group;
      if (a === b || !a || !b) q.group = a === b ? a : q.group === a || q.group === b ? q.group : undefined;
      board.steps.splice(at, 0, q);
      picked = { kind: 'step', id };
    });
  }
  const isOpen = (p: string) => { main.dataset.panel = p; main.querySelectorAll<HTMLElement>('#panels button').forEach((b) => b.setAttribute('aria-pressed', `${b.dataset.panel === p}`)); };

  const ACTS: Record<string, () => void> = {
    undo: () => travel(past, future), redo: () => travel(future, past),
    play: () => (playing ? (stop(), draw()) : play()), start: () => { jump(0); drawSteps(); }, back: () => jump(film.marks.findLast((m) => m < t - .3) ?? 0),
    next: () => { const goal = nextMark(); if (goal == null) return jump(film.end); t = goal; const after = film.marks.find((m) => m > goal + .02) ?? film.end; if (still.matches) jump(after - .02); else play(after - .02); },
    speed: () => { speed = speed === 1 ? .5 : speed === .5 ? 2 : 1; $('speed').textContent = `${speed === .5 ? '½' : speed}×`; },
    delete: removePicked, copy: copyPicked, front: () => order(true), back2: () => order(false),
    earlier: () => { const i = stepAt(picked!.id); moveStep(picked!.id, i - 1); }, later: () => { const i = stepAt(picked!.id); moveStep(picked!.id, i + 2); }, out: () => takeOut(picked!.id),
    'add-move': () => { tab = 'moves'; drawTray(); isOpen('parts'); if (!isSmall()) say('Tap a move on the left.'); },
    ungroup: () => change(() => { const { id } = picked!; for (const x of [...board.shapes, ...board.steps]) if (x.group === id) delete x.group; delete board.groups[id]; picked = null; }),
    clear: () => { stop(); t = 0; change(() => { board.shapes = []; board.steps = []; board.groups = {}; }); say('The board is empty. “Undo” brings everything back.'); },
    new: () => { keep(); const next = emptyBoard(innerWidth < 700 ? NARROW : WIDE, 'New animation'); store.add(next); openBoard(next); tab = 'shapes'; drawTray(); isOpen('parts'); },
    mine: showMine, export: copyText, import: pasteText, close: () => windowBox.close(),
  };
  function takeOut(id: string) {
    const was = playing;
    change(() => { const q = board.steps[stepAt(id)]; if (q.off) delete q.off; else q.off = true; });
    if (!still.matches && !was && film.events.length) { t = 0; play(); }
  }

  // ---- windows
  function showMine() {
    keep();
    const day = (at: number) => new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
    windowBox.innerHTML = `<h2>My animations</h2><p class="help">They are saved in this browser only.</p><ul>${store.list().map((x) => `<li><button data-open="${x.id}">${safeText(x.board.name)}<span>${x.open && !fresh ? 'open now' : day(x.at)}</span></button><button data-remove="${x.id}">Delete</button></li>`).join('')}</ul><button data-act="close">Close</button>`;
    if (!windowBox.open) windowBox.showModal();
  }
  async function copyText() {
    const words = JSON.stringify(board);
    try {
      await navigator.clipboard.writeText(words);
      say('Copied. Paste it with “Paste text” on another device, or save it in a file.');
    } catch {
      windowBox.innerHTML = '<h2>Copy this text</h2><textarea id="text" readonly aria-label="Your animation as text"></textarea><button data-act="close">Close</button>';
      $<HTMLTextAreaElement>('text').value = words;
      windowBox.showModal();
      $<HTMLTextAreaElement>('text').select();
    }
  }
  function pasteText() {
    windowBox.innerHTML = '<h2>Paste an animation</h2><p class="help">Paste the text from “Copy as text”. It opens as a new animation.</p><textarea id="text" aria-label="The text"></textarea><div class="chips"><button data-act="paste">Open it</button><button data-act="close">Close</button></div>';
    windowBox.showModal();
  }
  ACTS.paste = () => {
    let next: Board | null = null;
    try { next = readBoard(JSON.parse($<HTMLTextAreaElement>('text').value)); } catch { /* It's not a saved animation. */ }
    if (!next) return say('This text is not a saved animation.');
    windowBox.close();
    keep();
    store.add(next);
    openBoard(next);
  };

  // ---- pointer: the board
  const at = (e: { clientX: number; clientY: number }): Point => {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(stage.getScreenCTM()!.inverse());
    return [p.x, p.y];
  };
  /** Thin lines that show when two shapes are in line, and a line that is not connected yet. */
  let guides: [Point, Point][] = [], loose = '';
  interface Drag { h: string; id: string; from: Point; moved: boolean; go(p: Point, drop: boolean): void }
  let drag: Drag | null = null;

  /** What moves along with a shape: everything inside a box, and what stands right at its edge. */
  function crowd(s: Shape) {
    const view = boardAt(board, film, 0), group = picked?.kind === 'group' ? picked.id : '', b = bounds(s), size = (x: Bounds) => (x.x1 - x.x0) * (x.y1 - x.y0), holds = (s.kind === 'box' && s.look !== 'hollow') || s.kind === 'strip' || s.kind === 'ring' ? size(b) > 3500 : false;
    const near = (x: Shape) => { const c = bounds(x), mid: Point = [(c.x0 + c.x1) / 2, (c.y0 + c.y1) / 2]; return size(c) < size(b) * 1.35 && (within(b, mid, s.kind === 'ring' ? 14 : 0) || (!!s.group && x.group === s.group && size(c) < 4000 && within(b, mid, 24))); };
    const shapes = board.shapes.filter((x) => x.kind !== 'line' && (x === s || (group ? x.group === group : holds && near(x))));
    const belongs = (p: Place | undefined, g?: string) => !!p && !p.on && (group ? g === group : holds && within(b, spot(p, (id) => view.get(id)), 24));
    const places = [...board.shapes.filter((x) => x.kind === 'line').flatMap((x) => [x.from!, x.to!].filter((p) => belongs(p, x.group))), ...board.steps.filter((q) => q.move === 'go' && belongs(q.to, q.group)).map((q) => q.to!)];
    return [...shapes, ...places].map((o) => ({ o, x: o.x, y: o.y }));
  }
  /** The box or strip under a point. */
  const holderAt = (p: Point, not: string) => { const view = boardAt(board, film, atRest() ? 0 : t); return board.shapes.findLast((x) => (x.kind === 'box' || x.kind === 'strip') && x.look !== 'hollow' && x.id !== not && within(bounds(view.get(x.id)!), p)); };
  const shapeUnder = (p: Point, not: string) => board.shapes.findLast((x) => x.kind !== 'line' && x.id !== not && !(x.kind === 'box' && x.look === 'hollow') && within(bounds(x), p, 6));

  function moveShape(s: Shape): Drag['go'] {
    const all = crowd(s), mine = new Set(all.map((a) => a.o)), b = bounds(s), mid: Point = [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2], others = board.shapes.filter((x) => x.kind !== 'line' && !mine.has(x)).map((x) => { const c = bounds(x); return [(c.x0 + c.x1) / 2, (c.y0 + c.y1) / 2] as Point; });
    const from = grabbed;
    return (p, drop) => {
      let dx = Math.round(p[0] - from[0]), dy = Math.round(p[1] - from[1]);
      const x = others.find((o) => Math.abs(o[0] - mid[0] - dx) < 5), y = others.find((o) => Math.abs(o[1] - mid[1] - dy) < 5);
      if (x) dx = x[0] - mid[0];
      if (y) dy = y[1] - mid[1];
      dx = Math.max(-b.x0, Math.min(board.w - b.x1, dx));
      dy = Math.max(-b.y0, dy);
      guides = drop ? [] : [...(x ? [[x, [x[0], mid[1] + dy]] as [Point, Point]] : []), ...(y ? [[y, [mid[0] + dx, y[1]]] as [Point, Point]] : [])];
      for (const a of all) { a.o.x = a.x + dx; a.o.y = a.y + dy; }
    };
  }
  let grabbed: Point = [0, 0];
  function startDrag(h: string, id: string, p: Point): Drag['go'] | null {
    const s = shapeOf(id), q = pickedStep();
    grabbed = p;
    if (h === 'target' && q && s) {
      const view = boardAt(board, film, t), goal = goalOf(q, view);
      if (!goal) return null;
      const off: Point = [goal.to[0] - p[0], goal.to[1] - p[1]];
      return (p, drop) => {
        const x = Math.round(p[0] + off[0]), y = Math.round(p[1] + off[1]), holder = q.move === 'go' ? holderAt([x, y], s.id) : undefined;
        if (q.move === 'shift') q.to = { x: x - goal.from[0], y: y - goal.from[1] };
        else if (drop && holder) {
          // Inside a box, the goal belongs to the box, so it moves along with it.
          const c = bounds(view.get(holder.id)!), ox = Math.round(x - (c.x0 + c.x1) / 2), oy = Math.round(y - (c.y0 + c.y1) / 2);
          q.to = { on: holder.id, x: ox, y: oy };
        } else q.to = { x, y };
      };
    }
    if (!s) return null;
    if (h === 'size') {
      const b = bounds(s), same = s.kind === 'square' || s.kind === 'ring' || s.kind === 'dot' || s.kind === 'sign' || s.kind === 'tip';
      return (p) => {
        let w = Math.round(Math.max(s.kind === 'marker' ? 16 : 8, p[0] - 4 - b.x0)), h = Math.round(Math.max(4, p[1] - 4 - b.y0));
        if (same) w = h = Math.max(8, Math.round((w + h) / 2));
        if (s.kind === 'marker') w = s.w;
        Object.assign(s, { w, h, x: b.x0 + w / 2, y: b.y0 + h / 2 });
      };
    }
    if (h === 'from' || h === 'to') {
      return (p) => {
        const on = shapeUnder(p, s.id);
        s[h] = on ? { x: 0, y: 0, on: on.id } : { x: Math.round(p[0]), y: Math.round(p[1]) };
      };
    }
    if (h === 'join') {
      return (p, drop) => {
        const on = shapeUnder(p, s.id), to: Place = on ? { x: 0, y: 0, on: on.id } : { x: Math.round(p[0]), y: Math.round(p[1]) };
        const line: Shape = { id: newId(), kind: 'line', x: 0, y: 0, w: 10, h: 10, color: 'sub', thick: 2, tip: true, from: { x: 0, y: 0, on: s.id }, to };
        const view = boardAt(board, film, 0);
        loose = drop ? '' : `<g pointer-events="none">${drawShape(atStart({ ...line, color: 'move' }), (id) => view.get(id))}${on ? around(bounds(view.get(on.id)!)) : ''}</g>`;
        if (drop && (on || Math.hypot(p[0] - grabbed[0], p[1] - grabbed[1]) > 20)) {
          board.shapes.push(line);
          picked = { kind: 'shape', id: line.id };
          if (on) say(`${nameOf(s)} and ${nameOf(on)} are connected.`);
        }
      };
    }
    return s.kind === 'line' ? moveLine(s) : moveShape(s);
  }
  function moveLine(s: Shape): Drag['go'] {
    const all = [s.from!, s.to!].filter((p) => !p.on).map((o) => ({ o, x: o.x, y: o.y })), from = grabbed;
    return (p) => { for (const a of all) { a.o.x = Math.round(a.x + p[0] - from[0]); a.o.y = Math.round(a.y + p[1] - from[1]); } };
  }

  // Some colours have another name in the other theme.
  addEventListener('themechange', () => {
    drawSteps();
    drawSettings();
    drawHint();
  }, { signal });

  stage.addEventListener('pointerdown', (e) => {
    if (e.button || drag) return;
    const element = e.target as Element, h = element.closest<SVGElement>('[data-h]')?.dataset.h ?? '', id = h ? target()?.id ?? '' : element.closest<SVGElement>('[data-id]')?.dataset.id ?? '';
    if (!id) {
      if (picked && atRest()) pick(null);
      return;
    }
    stage.setPointerCapture(e.pointerId);
    if (!h) {
      const s = shapeOf(id)!, rest = atRest(), whole = picked?.kind === 'group' && s.group === picked.id;
      if (playing || !rest) {
        // While it plays, the first touch only stops it and picks the shape.
        stop();
        t = 0;
        pick(whole ? picked : { kind: 'shape', id });
        return;
      }
      if (!whole && !(picked?.kind === 'shape' && picked.id === id)) pick({ kind: 'shape', id });
    }
    const p = at(e), go = startDrag(h, id, p);
    if (go) drag = { h, id, from: [e.clientX, e.clientY], moved: false, go };
  });
  stage.addEventListener('pointermove', (e) => {
    if (!drag) return;
    if (!drag.moved) {
      if (Math.hypot(e.clientX - drag.from[0], e.clientY - drag.from[1]) < 4) return;
      drag.moved = true;
      remember();
    }
    drag.go(at(e), false);
    film = makeFilm(board);
    draw();
  });
  const endDrag = (e: PointerEvent) => {
    const d = drag;
    drag = null;
    if (!d?.moved) return;
    if (e.type === 'pointerup') d.go(at(e), true);
    [guides, loose] = [[], ''];
    refresh();
  };
  stage.addEventListener('pointerup', endDrag);
  stage.addEventListener('pointercancel', endDrag);
  stage.addEventListener('dblclick', () => { isOpen('settings'); $<HTMLInputElement>('f-words')?.select(); });

  // ---- pointer: tiles that are dragged out of the tray, and steps that change places
  interface Lift { tile: HTMLElement; x: number; y: number; id: number; touch: boolean; live: boolean; ghost?: HTMLElement; timer: number }
  let lift: Lift | null = null, quietClick = false;
  /** Near its edge, the list scrolls along while something is dragged. */
  function creep(y: number) {
    const list = $('list'), page = document.scrollingElement!, own = !isSmall(), top = own ? Math.max(0, list.getBoundingClientRect().top) : $('screen').getBoundingClientRect().bottom, bottom = own ? Math.min(innerHeight, list.getBoundingClientRect().bottom) : innerHeight;
    const by = y < top + 44 ? -9 : y > bottom - 44 ? 9 : 0;
    // It stops when the first or the last step is at the pointer.
    if (by < 0 ? steps.getBoundingClientRect().top > y - 20 : steps.getBoundingClientRect().bottom < y + 20) return false;
    // First the list itself, then the page around it.
    return !!by && (own ? [list, page] : [page]).some((e) => { const was = e.scrollTop; e.scrollTop += by; return e.scrollTop !== was; });
  }
  function raise(l: Lift) {
    l.live = true;
    l.ghost = document.createElement('div');
    l.ghost.id = 'ghost';
    // A move or a rule is held above the pointer, so it doesn't cover what it is dropped on.
    l.ghost.classList.toggle('above', tab === 'moves' || tab === 'rules');
    if (tab === 'rules') l.timer = window.setInterval(() => { if (l.x > $('list').getBoundingClientRect().left && creep(l.y)) carry(l, l.x, l.y); }, 16);
    l.ghost.append(l.tile.querySelector('svg')!.cloneNode(true));
    main.append(l.ghost);
    carry(l, l.x, l.y);
  }
  const under = (x: number, y: number) => document.elementFromPoint(x, y);
  /** The shape a dropped move is for: the top one at this point that the move works with. */
  const shapeFor = (move: MoveId, x: number, y: number) => {
    const ids = document.elementsFromPoint(x, y).flatMap((e) => e.closest<SVGElement>('#stage-own [data-id]')?.dataset.id ?? []);
    return ids.find((id) => MOVES[move].fits(shapeOf(id)!.kind)) ?? ids[0];
  };
  function carry(l: Lift, x: number, y: number) {
    [l.x, l.y] = [x, y];
    l.ghost!.style.left = `${x}px`;
    l.ghost!.style.top = `${y}px`;
    const e = under(x, y);
    box.classList.toggle('drop', (tab === 'shapes' || tab === 'ready') && !!e?.closest('#board'));
    steps.querySelectorAll('.target').forEach((li) => li.classList.remove('target'));
    if (tab === 'rules') e?.closest('[data-step]')?.classList.add('target');
    if (tab === 'moves') {
      const id = shapeFor(l.tile.dataset.tile as MoveId, x, y), view = boardAt(board, film, t), s = id ? view.get(id) : undefined;
      loose = s && s.kind !== 'line' ? around(bounds(s), 'stroke-width="3"') : '';
      draw();
    }
  }
  function put(l: Lift, x: number, y: number) {
    const e = under(x, y), id = l.tile.dataset.tile!;
    loose = '';
    box.classList.remove('drop');
    if (tab === 'shapes' && e?.closest('#board')) addShape(id, at({ clientX: x, clientY: y }));
    else if (tab === 'ready' && e?.closest('#board')) addReady(id, at({ clientX: x, clientY: y }));
    else if (tab === 'moves') {
      const s = shapeFor(id as MoveId, x, y);
      if (s) addStep(id as MoveId, s);
      else { draw(); if (e?.closest('#board')) say('Drop the move on a shape.'); }
    } else if (tab === 'rules') {
      const step = e?.closest<HTMLElement>('[data-step]')?.dataset.step;
      if (step) setRule(id as RuleId, step);
      else say('Drop the rule on a step in the list.');
    }
  }
  tray.addEventListener('pointerdown', (e) => {
    const tile = (e.target as Element).closest<HTMLElement>('[data-tile]');
    if (!tile || e.button) return;
    quietClick = false;
    const l: Lift = { tile, x: e.clientX, y: e.clientY, id: e.pointerId, touch: e.pointerType === 'touch', live: false, timer: 0 };
    // On a touch screen, a tile is picked up after a short hold, so the page can still scroll.
    if (l.touch) l.timer = window.setTimeout(() => { if (lift === l) raise(l); }, 280);
    lift = l;
  });
  document.addEventListener('pointermove', (e) => {
    const l = lift;
    if (!l || e.pointerId !== l.id) return;
    if (!l.live) {
      if (Math.hypot(e.clientX - l.x, e.clientY - l.y) < 7) return;
      if (l.touch) return dropLift();
      raise(l);
    }
    carry(l, e.clientX, e.clientY);
  }, { signal });
  const dropLift = () => {
    if (lift) { clearTimeout(lift.timer); clearInterval(lift.timer); }
    lift?.ghost?.remove();
    lift = null;
    box.classList.remove('drop');
  };
  document.addEventListener('pointerup', (e) => {
    const l = lift;
    if (!l || e.pointerId !== l.id) return;
    dropLift();
    if (!l.live) return;
    quietClick = true;
    put(l, e.clientX, e.clientY);
  }, { signal });
  document.addEventListener('pointercancel', () => { loose = ''; dropLift(); }, { signal });
  document.addEventListener('touchmove', (e) => { if (lift?.live || drag) e.preventDefault(); }, { signal, passive: false });
  tray.addEventListener('contextmenu', (e) => { if (lift?.touch) e.preventDefault(); });

  steps.addEventListener('pointerdown', (e) => {
    const grip = (e.target as Element).closest<HTMLElement>('[data-grip]');
    if (!grip || e.button) return;
    e.preventDefault();
    const id = grip.dataset.grip!;
    let to = -1, x = 0, y = 0;
    const clear = () => steps.querySelectorAll('.before, .after').forEach((li) => li.classList.remove('before', 'after'));
    const mark = () => {
      clear();
      const all = steps.querySelectorAll<HTMLElement>('[data-step]'), end = all[all.length - 1], li = y > end.getBoundingClientRect().bottom ? end : under(x, y)?.closest<HTMLElement>('#steps [data-step]');
      if (!li) { to = -1; return; }
      const { top, height } = li.getBoundingClientRect(), low = y > top + height / 2;
      li.classList.add(low ? 'after' : 'before');
      to = stepAt(li.dataset.step!) + (low ? 1 : 0);
    };
    const move = (e: PointerEvent) => { [x, y] = [e.clientX, e.clientY]; mark(); };
    const timer = setInterval(() => { if (y && creep(y)) mark(); }, 16);
    const end = (e: PointerEvent) => {
      clearInterval(timer);
      grip.removeEventListener('pointermove', move);
      clear();
      if (e.type === 'pointerup' && to >= 0 && to !== stepAt(id) && to !== stepAt(id) + 1) moveStep(id, to);
      else if (e.type === 'pointerup' && to < 0) pick({ kind: 'step', id });
    };
    grip.setPointerCapture(e.pointerId);
    grip.addEventListener('pointermove', move);
    grip.addEventListener('pointerup', end, { once: true });
    grip.addEventListener('pointercancel', end, { once: true });
  });

  // ---- settings
  function set(key: string, raw: string, typing = false) {
    const q = pickedStep(), o = (picked?.kind === 'shape' ? shapeOf(picked.id) : q) as (Record<string, unknown> & (Shape | Step)) | undefined, number = Number(raw);
    if (key === 'board-w') return change(() => { board.w = +raw; });
    if (key === 'group') return change(() => { board.groups[picked!.id] = raw; }, `type ${key}`);
    if (!o) return;
    if (key === 'rule') return setRule(raw as RuleId, o.id);
    const edit = () => {
      if (key === 'there') { if (raw === 'true') delete o.hidden; else o.hidden = true; }
      else if (key === 'move' && q) {
        const s = shapeOf(q.shape)!, info = MOVES[raw as MoveId];
        for (const k of ['to', 'line', 'backwards', 'up', 'words', 'color', 'sign', 'look', 'amount', 'w', 'h'] as const) delete q[k];
        Object.assign(q, { move: raw, secs: info.secs }, info.begin?.(s));
        if (raw === 'go') q.to = nearest(s);
        if (raw === 'follow') q.line = board.shapes.findLast((x) => x.kind === 'line')?.id;
        if (raw === 'round') q.line = board.shapes.findLast((x) => x.kind === 'ring')?.id;
      } else if (key === 'shape' && q) {
        const s = shapeOf(raw)!;
        q.shape = raw;
        if (!MOVES[q.move].fits(s.kind)) Object.assign(q, { move: 'appear', secs: MOVES.appear.secs });
      } else if (key === 'to' && q?.move === 'round') {
        if (raw) q.to = { on: raw, x: 0, y: 0 }; else delete q.to;
      } else if (key === 'to' && q) {
        const view = boardAt(board, film, 0);
        q.to = raw ? { on: raw, x: 0, y: 0 } : (([x, y]) => ({ x: Math.round(x), y: Math.round(y) }))(q.to ? spot(q.to, (id) => view.get(id)) : [shapeOf(q.shape)!.x, shapeOf(q.shape)!.y]);
      } else if (key === 'to.x' || key === 'to.y') (q!.to ??= { x: 0, y: 0 })[key.slice(3) as 'x' | 'y'] = number;
      else if (key.endsWith('%')) o[key.slice(0, -1)] = clamp(number / 100);
      else if (raw === 'true' || raw === 'false') { if (raw === 'true') o[key] = true; else delete o[key]; }
      else if (raw === '' && key !== 'words' && key !== 'key') delete o[key];
      else o[key] = NUMBERS.has(key) ? number : raw;
    };
    change(edit, `${typing ? 'type' : 'set'} ${key} ${o.id}`);
    if (q && !typing && key !== 'of' && key !== 'back') watchStep(q.id);
  }
  const NUMBERS = new Set(['secs', 'wait', 'n', 'amount', 'w', 'h', 'size', 'turn', 'thick']);
  const limited = (e: HTMLElement, v: number) => +Math.max(+e.dataset.low!, Math.min(+e.dataset.high!, v)).toFixed(2);
  settings.addEventListener('input', (e) => {
    const f = e.target as HTMLInputElement, { key } = f.dataset;
    if (!key || f.type === 'checkbox' || f.tagName === 'SELECT') return;
    if (f.dataset.number == null) return set(key, f.value, true);
    const v = parseFloat(f.value.replace(',', '.').replace('−', '-'));
    if (Number.isFinite(v)) set(key, `${limited(f, v)}`, true);
  });
  settings.addEventListener('change', (e) => {
    const f = e.target as HTMLInputElement, { key } = f.dataset;
    if (key && f.type === 'checkbox') set(key, `${f.checked}`);
    else if (key && f.tagName === 'SELECT') set(key, f.value);
    else if (key) drawSettings();
  });
  settings.addEventListener('keydown', (e) => {
    const f = e.target as HTMLInputElement, by = { ArrowUp: 1, ArrowDown: -1 }[e.key];
    if (f.dataset.number == null || !by) return;
    e.preventDefault();
    f.parentElement!.querySelector<HTMLElement>(by > 0 ? 'button:last-of-type' : 'button')!.click();
    settings.querySelector<HTMLElement>(`#${CSS.escape(f.id)}`)?.focus();
  });

  main.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLElement>('button');
    if (!b) return;
    const { act, key, v, by, tile, stepLink, shapeLink, groupLink, fold, out, panel, open, remove } = b.dataset;
    // On a small screen, a tap in the list also opens the settings.
    const further = !!b.closest('#steps') && isSmall();
    if (b.dataset.tab) { tab = b.dataset.tab as Tab; drawTray(); }
    else if (tile) {
      if (quietClick) { quietClick = false; return; }
      if (tab === 'shapes') addShape(tile);
      else if (tab === 'ready') addReady(tile);
      else if (tab === 'moves') addStep(tile as MoveId, target()?.id);
      else setRule(tile as RuleId, pickedStep()?.id);
    } else if (panel) isOpen(panel);
    else if (key && by) { const f = b.parentElement!.querySelector<HTMLInputElement>('input')!; set(key, `${limited(b, (parseFloat(f.value) || 0) + +by)}`); }
    else if (key) set(key, v!);
    else if (stepLink) { pick({ kind: 'step', id: stepLink }); if (further) isOpen('settings'); }
    else if (shapeLink) { stop(); t = 0; pick({ kind: 'shape', id: shapeLink }); }
    else if (groupLink) { stop(); t = 0; pick({ kind: 'group', id: groupLink }); if (further) isOpen('settings'); }
    else if (fold) { if (!folded.delete(fold)) folded.add(fold); drawSteps(); steps.querySelector<HTMLElement>(`[data-fold="${fold}"]`)?.focus(); }
    else if (out) { takeOut(out); steps.querySelector<HTMLElement>(`[data-out="${out}"]`)?.focus({ preventScroll: true }); }
    else if (open) { keep(); const next = store.open(open); windowBox.close(); if (next) openBoard(next); }
    else if (remove) {
      // The first tap only asks.
      if (b.dataset.sure) { const was = !fresh && store.list().find((x) => x.open)?.id === remove; const next = store.remove(remove); if (was) openBoard(next); showMine(); } else { b.dataset.sure = '1'; b.textContent = 'Really delete?'; }
    } else if (act) (act === 'back' && b.closest('#settings') ? ACTS.back2 : ACTS[act])?.();
  });
  $('name').addEventListener('input', (e) => { const v = (e.target as HTMLInputElement).value; change(() => { board.name = v.trim() || 'My animation'; }, 'type name'); });

  // ---- the timeline and the keys
  const seek = (e: PointerEvent) => { const b = clock.getBoundingClientRect(), { x0, x1 } = slimAxis(b.width); jump(clamp((e.clientX - b.left - x0) / (x1 - x0)) * film.end); };
  clock.addEventListener('pointerdown', (e) => { clock.setPointerCapture(e.pointerId); seek(e); });
  clock.addEventListener('pointermove', (e) => { if (e.buttons) seek(e); });
  clock.addEventListener('keydown', (e) => {
    const go = { ArrowRight: ACTS.next, ArrowUp: ACTS.next, ArrowLeft: ACTS.back, ArrowDown: ACTS.back, Home: () => jump(0), End: () => jump(film.end) }[e.key];
    if (go) { e.preventDefault(); e.stopPropagation(); go(); }
  });
  document.addEventListener('keydown', (e) => {
    const element = e.target as Element, writes = element.closest('input:not([type=checkbox]), textarea, select'), ctrl = e.ctrlKey || e.metaKey, key = e.key.toLowerCase();
    if (writes || windowBox.open) return;
    const does = (f: () => void) => { e.preventDefault(); f(); };
    if (ctrl && key === 'z') return does(e.shiftKey ? ACTS.redo : ACTS.undo);
    if (ctrl && key === 'y') return does(ACTS.redo);
    if (ctrl && key === 'd' && picked) return does(copyPicked);
    if (ctrl || e.altKey) return;
    if (e.key === ' ' && !element.closest('button, a, input')) return does(ACTS.play);
    if ((e.key === 'Delete' || e.key === 'Backspace') && picked) return does(removePicked);
    if (e.key === 'Escape' && picked) return does(() => pick(null));
    const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key], s = picked?.kind === 'shape' ? shapeOf(picked.id) : undefined;
    if (!way || !s || element.closest('[role=tablist], #time')) return;
    does(() => {
      stop();
      t = 0;
      const far = e.shiftKey ? 10 : 1;
      change(() => { for (const { o } of s.kind === 'line' ? [s.from!, s.to!].filter((p) => !p.on).map((o) => ({ o })) : crowd(s)) { o.x += way[0] * far; o.y += way[1] * far; } }, `nudge ${s.id}`);
    });
  }, { signal });
  // Saves right away when the page closes.
  const quick = () => { if (saving) keep(); };
  addEventListener('pagehide', quick, { signal });
  document.addEventListener('visibilitychange', quick, { signal });

  const size = new ResizeObserver(() => draw());
  size.observe(clock);
  isOpen('parts');
  drawTray();
  refresh();
  if (!still.matches && film.events.length) play();

  return () => {
    stop();
    quick();
    stopTiles();
    clearTimeout(quiet);
    size.disconnect();
    ending.abort();
    main.remove();
  };
}

/** The rules in the order of the tray: first when a step starts, then if it happens at all, then what goes back. */
const RULE_ORDER: RuleId[] = ['then', 'with', 'arrive', 'full', 'timeup', 'pause', 'random', 'half', 'fails', 'works', 'again', 'tries', 'repeat', 'enough', 'room', 'new', 'seen', 'key', 'first', 'turn', 'share', 'rest', 'oldest', 'either'];
/** A still picture of a ready-made group, somewhere in the middle of its film. */
const pictures = new Map<string, string>();
function readyPicture(id: string) {
  if (!pictures.has(id)) {
    const board = { ...emptyBoard(NARROW), ...unpack(READY.find((r) => r.id === id)!) }, film = makeFilm(board), view = boardAt(board, film, film.end * .4);
    pictures.set(id, board.shapes.map((s) => drawShape(view.get(s.id)!, (id) => view.get(id))).join(''));
  }
  return pictures.get(id)!;
}
