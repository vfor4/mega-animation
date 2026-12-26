import type { Lesson } from '../lessons/lesson';
import { follow } from '../log/query';
import type { Log } from '../log/types';
import { everyFrame } from '../player/loop';
import { Player } from '../player/player';
import { drawMap } from '../views/map/draw';
import { layoutMap } from '../views/map/layout';
import { drawTrail, layoutTrail, type TrailPlan } from '../views/trail/draw';
import { linesRun } from '../views/code/state';
import { Canvas } from './canvas';
import { CodePanel } from './code-panel';
import { choice, range } from './controls';
import { el, setText } from './dom';
import { onThemeChange } from './theme';

/** Where a log comes from. Live traffic can run on, and a script is complete. */
export interface Source {
  readonly log: Log;
  run?: (t: number) => void;
}

const REWIND = 400; // How far back live traffic can go, in ms.
const TAP = 30; // How close to a dot a tap has to be, in pixels.

/** A map with its time trail, drawn from one log with one player, and the buttons to play it. */
export class Stage {
  readonly player: Player;
  /** What the yellow item is doing, with room for the longest sentence, so that the map below stays in place. */
  readonly say: HTMLElement;
  /** The map, with the code beside it if there is any. */
  readonly map: HTMLElement;
  readonly trail: HTMLCanvasElement | null = null;
  readonly playButton: HTMLButtonElement;
  /** Shows and hides the timeline, which is hidden at first. */
  readonly trailButton: HTMLButtonElement | null = null;
  readonly speed: HTMLElement;
  readonly time: HTMLElement;
  /** Marks another request that is on the map now. */
  readonly followButton: HTMLButtonElement;
  /** The reader moved the time slider. */
  onSeek: (t: number) => void;
  private readonly sentence = el('span');
  /** All sentences that were on their way so far. */
  private readonly sentences: Set<string>;
  private readonly slider: ReturnType<typeof range>;
  private readonly code: CodePanel | null;
  private readonly canvases: Pick<Canvas<{ h: number }>, 'visible' | 'fit' | 'draw' | 'stop'>[];
  private readonly stops: (() => void)[];
  private drawn: ReturnType<typeof drawMap> = [];
  private dirty = true;
  /** The earliest time that the reader can go back to. */
  private floor = 0;

  constructor(
    private readonly lesson: Lesson,
    private source: Source,
    private axis: TrailPlan['axis'],
  ) {
    const { log } = source;
    this.player = new Player(log.start, log.end, lesson.msPerSecond);
    this.onSeek = (t) => this.player.seek(t);
    const stale = () => (this.dirty = true);

    const map = new Canvas(
      lesson.mapLabel,
      (w) => layoutMap(lesson.map, w),
      (s, layout) => (this.drawn = drawMap(s, this.source.log, this.player.t, layout)),
      stale,
    );
    this.canvases = [map];
    const { rows, trailLabel = '' } = lesson;
    if (rows) {
      const trail = new Canvas(
        trailLabel,
        (w) => layoutTrail({ rows, axis: this.axis, trips: !source.run && !lesson.trailInPlay }, w),
        (s, layout) => drawTrail(s, this.source.log, this.player.t, layout),
        stale,
      );
      this.canvases.push(trail);
      this.trail = trail.node;
      this.trail.hidden = true;
      this.trailButton = el('button', { class: 'go alt', type: 'button', onclick: () => this.toggleTrail() }, 'Show timeline');
    }
    this.code = lesson.code ? new CodePanel(lesson.code, stale) : null;
    this.map = this.code ? el('div', { class: 'beside' }, this.code.node, map.node) : map.node;

    this.say = el('div', { class: 'says' }, el('p', { class: 'say' }, el('b', {}, lesson.followed), ' ', this.sentence));
    this.sentences = new Set([lesson.longest ?? '']);
    this.makeRoom(log);
    this.playButton = el('button', { class: 'go alt', type: 'button', onclick: () => (this.player.playing ? this.player.pause() : this.player.play()) });
    this.followButton = el('button', { class: 'go alt', type: 'button', onclick: () => this.followNext() }, 'Follow another request');
    this.speed = choice(
      {
        name: 'Speed',
        start: '1',
        options: [
          { value: '0.5', name: 'Half' },
          { value: '1', name: 'Normal' },
          { value: '2', name: 'Double' },
        ],
      },
      (value) => (this.player.speed = Number(value)),
    ).node;
    this.slider = source.run ? this.liveSlider() : this.scriptSlider();
    this.time = this.slider.node;
    if (source.run) this.followTaps(map.node);

    this.player.onChange(stale);
    this.tell();
    this.stops = [everyFrame((seconds) => this.frame(seconds)), onThemeChange(stale), () => this.canvases.forEach((c) => c.stop()), () => this.code?.stop()];
  }

  private makeRoom(log: Log) {
    for (const r of log.requests) for (const s of r.stretches) this.sentences.add(s.say ?? '');
    // The one with the most letters does not always need the most lines, so there is room for each of the longest.
    const longest = [...this.sentences].sort((a, b) => b.length - a.length).slice(0, 8);
    const room = longest.map((text) => el('p', { class: 'say room', 'aria-hidden': 'true' }, el('b', {}, this.lesson.followed), ' ', text));
    this.say.replaceChildren(this.say.firstElementChild!, ...room);
  }

  /** Shows another complete log from its start. */
  load(log: Log, axis: TrailPlan['axis']) {
    this.source = { log };
    this.axis = axis;
    this.makeRoom(log);
    this.player.section(log.start, log.end);
    for (const c of this.canvases) c.fit(true);
  }

  /** Shows live traffic from now on. The reader can go back to `floor`, but not further. */
  live(source: Source, floor: number) {
    this.source = source;
    this.floor = floor;
    this.player.section(floor, Infinity, source.log.end);
  }

  /** Leaves the past, so that a change happens now. */
  toNow() {
    this.player.seek(this.source.log.end);
  }

  stop() {
    for (const stop of this.stops) stop();
  }

  private toggleTrail() {
    if (!this.trail || !this.trailButton) return;
    this.trail.hidden = !this.trail.hidden;
    setText(this.trailButton, this.trail.hidden ? 'Show timeline' : 'Hide timeline');
    for (const c of this.canvases) c.fit(true); // The time axis may have changed while it was hidden.
  }

  private frame(seconds: number) {
    if (!this.code?.visible && !this.canvases.some((c) => c.visible)) return;
    this.player.tick(seconds);
    if (!this.dirty) return;
    this.dirty = false;
    if (this.player.t > this.source.log.end) this.source.run?.(this.player.t);
    for (const c of this.canvases) if (c.visible) c.draw();
    this.tell();
  }

  /** Says in words what the drawings show. */
  private tell() {
    const { log } = this.source;
    const { t, playing, atEnd } = this.player;
    setText(this.sentence, this.lesson.say(log, t));
    this.code?.draw(log, t);
    setText(this.playButton, playing ? 'Pause' : atEnd ? 'Play again' : 'Play');
    this.slider.set(`${Math.round(this.source.run ? t - log.end : ((t - log.start) / (log.end - log.start)) * 1000)}`);
  }

  private scriptSlider() {
    return range(
      {
        name: 'Rewind',
        min: 0,
        max: 1000,
        step: 1,
        start: '0',
        show: () => {
          if (this.code) return `line ${linesRun(this.source.log, this.player.t).join(' of ')}`;
          return `${Math.max(0, Math.round(this.player.t))} of ${Math.round(this.source.log.end)} ms`;
        },
      },
      (value) => {
        const { start, end } = this.source.log;
        this.player.pause();
        this.onSeek(start + (Number(value) / 1000) * (end - start));
      },
    );
  }

  private liveSlider() {
    return range(
      { name: 'Rewind', min: -REWIND, max: 0, step: 5, start: '0', show: (ms) => (ms > -5 ? 'now' : `${-ms} ms ago`) },
      (value) => {
        this.player.pause();
        this.onSeek(Math.max(this.floor, this.source.log.end + Number(value)));
      },
    );
  }

  private mark(drawn: (typeof this.drawn)[number] | undefined) {
    if (!drawn) return;
    follow(this.source.log, drawn.request, this.player.t);
    this.dirty = true;
  }

  private followNext() {
    const { log } = this.source;
    const i = this.drawn.findIndex((d) => log.follow.includes(d.request.id));
    this.mark(this.drawn[(i + 1) % this.drawn.length]);
  }

  private followTaps(map: HTMLCanvasElement) {
    map.style.cursor = 'pointer';
    map.addEventListener('click', (e) => {
      const near = this.drawn
        .map((d) => ({ d, far: Math.hypot(d.spot.x - e.offsetX, d.spot.y - e.offsetY) }))
        .filter(({ far }) => far < TAP)
        .sort((a, b) => a.far - b.far);
      this.mark(near[0]?.d);
    });
  }
}
