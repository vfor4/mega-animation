import type { PartId } from '../log/types';
import type { Journey, Script } from '../script/script';

const LINE = 9; // How long a line of code stays marked, in ms.
const HOP = 9; // How long a call takes to reach another object.

/**
 * Writes down what a small program does while it really runs: which line, and where the call is.
 * The program is a TypeScript twin of the Java on screen, and names the Java line for each step.
 */
export class Trace {
  private call: Journey | null = null;

  constructor(private readonly script: Script) {}

  /** A new call starts at this object. */
  start(at: PartId, say: string) {
    this.call = this.script.send(at);
    this.call.work(LINE / 2, say);
  }

  /** The program is at this line. */
  line(file: string, mark: string, say: string, pace = 1) {
    this.at(file, mark);
    this.call!.work(LINE * pace, say);
  }

  /** The same line as before the call, now that the answer is back. */
  at(file: string, mark = '') {
    this.script.change('code', 'line', `${file}#${mark}`);
  }

  ask(to: PartId, label: string, say: string, pace = 1) {
    this.call!.ask(to, HOP * pace, { label, say });
  }

  answer(to: PartId, label: string, say: string, pace = 1) {
    this.call!.answer(to, HOP * pace, { label, say });
  }

  /** Stays where it is. */
  rest(say: string, pace = 1) {
    this.call!.work(LINE * pace, say);
  }

  /** How many requests a server works on. */
  busy(of: PartId, n: number) {
    this.script.change(of, 'busy', `${n}`);
  }

  /** The value of a field or a variable, written on the object. */
  field(of: PartId, text: string) {
    this.script.change(of, 'field', text);
  }
}
