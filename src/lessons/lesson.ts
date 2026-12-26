import type { Snap } from '../engine/snap';
import type { World } from '../engine/world';
import type { FlowPlan } from '../views/flow';
import type { MapPlan } from '../views/map';
import type { TrailPlan } from '../views/trail';

/** What the reader and the steps can change while the system runs. */
export type Settings = Record<string, string>;

/**
 * A lesson is one running system and the words around it. The map, the trail, the figures and the
 * diagram all read the same system, so they always show the same moment.
 * Texts are HTML, written by us.
 */
export interface Lesson {
  id: string;
  /** Its name in the list of lessons, and at the top of its page. */
  title: string;
  heading: string;
  /** The problem and the idea, in two short sentences. */
  idea: string;
  /** What the yellow item is called. */
  follow: string;
  /** Starts a new system. Its settings are values of the system, under the same names. */
  start: Settings;
  build: (start: Settings) => World;
  map: MapPlan;
  trail: TrailPlan;
  figures: { name: string; value: (s: Snap) => string }[];
  steps: { tab: string; title: string; text: string; set: Settings }[];
  controls: Control[];
  /** What the marks mean. */
  key: [mark: Mark, text: string][];
  states: { title: string; text: string; cards: { drawing: string; title: string; text: string }[] };
  flow: FlowPlan & {
    title: string;
    text: string;
    /** One sentence about this moment. */
    live: (s: Snap) => string;
    moves: { title: string; text: string; set?: string; watch: Watch }[];
    /** Which controls are repeated here, and which settings they need to make sense. */
    controls: string[];
    needs?: Settings;
  };
  more: { title: string; items: [title: string, text: string][] };
  code: { title: string; java: string; notes: { title?: string; text: string }[]; runs?: (s: Snap) => string | null };
  points: [title: string, text: string][];
  challenge: { question: string; answer: string };
  sources: [name: string, url: string, by: string][];
}

export interface Control { key: string; name: string; options: [value: string, name: string][] }
export type Mark = 'ring' | 'full' | 'quick' | 'fail' | 'page' | 'pagefull' | 'check' | 'arc' | 'lock';

/**
 * How to show a move of the diagram: start a new system, change it as told, and wait for the move.
 * A number waits for that move first, and a text such as "80 ms" just lets time pass.
 */
export type Watch = (Settings | number | string)[];
