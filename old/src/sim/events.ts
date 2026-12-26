/** Things that will happen, in the order of their time. */
export class Events {
  now = 0;
  private readonly queue: { t: number; run: () => void }[] = [];

  after(ms: number, run: () => void) {
    const t = this.now + ms;
    let i = this.queue.length;
    while (i && this.queue[i - 1].t > t) i--;
    this.queue.splice(i, 0, { t, run });
  }

  runUntil(t: number) {
    while (this.queue.length && this.queue[0].t <= t) {
      const next = this.queue.shift()!;
      this.now = next.t;
      next.run();
    }
    this.now = Math.max(this.now, t);
  }
}
