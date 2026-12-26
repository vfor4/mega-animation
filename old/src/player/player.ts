/**
 * The one clock for all lessons. It plays one section of a log, from `from` to `to`,
 * and stops at the end. It knows nothing about what is drawn.
 */
export class Player {
  t: number;
  speed = 1;
  playing = false;
  private listeners = new Set<() => void>();

  constructor(
    private from: number,
    private to: number,
    /** How much story time one second on screen shows. */
    private readonly msPerSecond: number,
  ) {
    this.t = from;
  }

  get atEnd() {
    return this.t >= this.to;
  }

  /** Chooses the part of the log to play, and goes to its start unless told otherwise. */
  section(from: number, to: number, t = from) {
    this.from = from;
    this.to = to;
    this.seek(t);
  }

  /** Plays on. At the end, it plays the section again. */
  play() {
    if (this.atEnd) this.t = this.from;
    this.playing = true;
    this.tell();
  }

  pause() {
    this.playing = false;
    this.tell();
  }

  seek(t: number) {
    this.t = Math.max(this.from, Math.min(this.to, t));
    this.tell();
  }

  /** Moves the clock by some seconds of screen time. */
  tick(seconds: number) {
    if (!this.playing) return;
    this.t = Math.min(this.to, this.t + seconds * this.msPerSecond * this.speed);
    if (this.atEnd) this.playing = false;
    this.tell();
  }

  onChange(listener: () => void) {
    this.listeners.add(listener);
  }

  private tell() {
    for (const listener of this.listeners) listener();
  }
}
