import type { Surface } from '../views/paint';
import { el } from './dom';
import { colors } from './theme';

/** A canvas that fits its width, sets its own height and knows if it is on screen. */
export class Canvas<Layout extends { h: number }> {
  readonly node: HTMLCanvasElement;
  visible = false;
  private layout: Layout | null = null;
  private w = 0;
  private readonly size: ResizeObserver;
  private readonly view: IntersectionObserver;

  constructor(
    label: string,
    private readonly plan: (w: number) => Layout,
    private readonly paint: (surface: Surface, layout: Layout) => void,
    private readonly changed: () => void,
  ) {
    this.node = el('canvas', { role: 'img', 'aria-label': label });
    this.size = new ResizeObserver(() => requestAnimationFrame(() => this.fit()));
    this.size.observe(this.node);
    this.view = new IntersectionObserver((seen) => {
      this.visible = seen[seen.length - 1].isIntersecting;
      changed();
    });
    this.view.observe(this.node);
  }

  /** Makes a new layout, also when the width stays the same. */
  fit(force = false) {
    const w = Math.round(this.node.clientWidth);
    if (!w || (w === this.w && !force)) return;
    this.w = w;
    this.layout = this.plan(w);
    const density = Math.min(3, devicePixelRatio || 1);
    this.node.style.height = `${this.layout.h}px`;
    this.node.width = Math.round(w * density);
    this.node.height = Math.round(this.layout.h * density);
    this.node.getContext('2d')!.setTransform(density, 0, 0, density, 0, 0);
    this.changed();
  }

  draw() {
    if (!this.layout) return;
    this.paint({ x: this.node.getContext('2d')!, w: this.w, h: this.layout.h, colors: colors() }, this.layout);
  }

  stop() {
    this.size.disconnect();
    this.view.disconnect();
  }
}
