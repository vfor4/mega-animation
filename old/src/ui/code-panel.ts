import type { Log } from '../log/types';
import { pieces, type Listing } from '../views/code/listing';
import { codeAt } from '../views/code/state';
import { el } from './dom';

/** The code beside the map. Like the canvases, it shows what the log says about time t. */
export class CodePanel {
  readonly node: HTMLElement;
  visible = false;
  private readonly files: { listing: Listing; node: HTMLElement; lines: HTMLElement[] }[];
  private readonly groups = new Map<string, HTMLElement>();
  private readonly view: IntersectionObserver;

  constructor(listings: Listing[], changed: () => void) {
    this.files = listings.map((listing) => {
      const lines = listing.lines.map(({ text }) =>
        el('span', { class: 'line' }, ...pieces(text).map((p) => (p.kind === 'plain' ? p.text : el('span', { class: p.kind }, p.text))), '\n'),
      );
      const node = el('figure', { class: 'file' }, el('figcaption', {}, listing.name), el('pre', {}, el('code', {}, ...lines)));
      return { listing, node, lines };
    });
    for (const { listing, node } of this.files) {
      const group = this.groups.get(listing.group) ?? el('div', { class: 'group' });
      this.groups.set(listing.group, group);
      group.append(node);
    }
    this.node = el('div', { class: 'code' }, ...this.groups.values());
    this.view = new IntersectionObserver((seen) => {
      this.visible = seen[seen.length - 1].isIntersecting;
      changed();
    });
    this.view.observe(this.node);
  }

  draw(log: Log, t: number) {
    const { files, file, mark } = codeAt(log, t);
    for (const { listing, node, lines } of this.files) {
      node.hidden = !files.includes(listing.id);
      lines.forEach((line, i) => line.classList.toggle('runs', listing.id === file && !!mark && listing.lines[i].mark === mark));
    }
    const running = this.files.find((f) => f.listing.id === file)?.listing.group;
    for (const [name, group] of this.groups) group.classList.toggle('active', name === running);
  }

  stop() {
    this.view.disconnect();
  }
}
