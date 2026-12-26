import { roadName, type Log, type PartId } from '../log/types';
import { Script } from '../script/script';
import type { Step } from './lesson';

const APPEAR = 14; // Time for new parts to appear, in ms.
const LOOK = 8; // Time to see the result of a step.

/** A script in steps. Each step has its words next to what happens in it. */
export class Story extends Script {
  private readonly steps: Step[] = [];

  /** Parts and roads that are not on the map at first. */
  hidden(...names: string[]) {
    for (const name of names) this.initially(name, 'shown', 'no');
  }

  /** Brings new parts and roads onto the map, and waits until they are there. */
  show(...names: string[]) {
    for (const name of names) this.change(name, 'shown', 'yes');
    this.pause(APPEAR);
  }

  hide(...names: string[]) {
    for (const name of names) this.change(name, 'shown', 'no');
  }

  health(of: PartId, value: 'ok' | 'slow' | 'down') {
    this.change(of, 'health', value);
  }

  field(of: PartId, text: string) {
    this.change(of, 'field', text);
  }

  step(tab: string, title: string, text: string, play: () => void) {
    const from = this.steps.at(-1)?.to ?? this.now;
    play();
    this.settle();
    this.pause(LOOK);
    this.steps.push({ tab, title, text, from, to: this.now });
    this.pause(1); // The next step starts after this one, so that the last picture is still its own.
  }

  told() {
    const log = this.log();
    this.steps.at(-1)!.to = log.end;
    return { log, steps: this.steps };
  }

  /** One run for free play. */
  run() {
    this.settle();
    this.pause(LOOK);
    return this.log();
  }
}

/** Several roads that start at the same part. */
export const roadsFrom = (a: PartId, ...to: PartId[]) => to.map((b) => roadName(a, b));

/** A page about a pattern, by the author of the book "Microservices Patterns". */
export const pattern = (name: string, page: string) => ({ name, url: `https://microservices.io/patterns/${page}.html` });

/** A run for free play that nobody compares with another one on a timeline. */
export const alone = (log: Log) => ({ log, axisEnd: log.end });
