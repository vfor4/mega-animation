/** One run of a lesson. Everything on screen is computed from it and the time t, so moving back always works. */
export interface Story {
  /** The choice that this run belongs to. */
  bad: string;
  /** The sentences, and when each one starts. */
  steps: { t: number; s: string }[];
  end: number;
}

/** A finished picture: the inside of an svg, and how high it is. */
export interface Drawing { h: number; s: string }

/** Something of its own that a lesson puts between the picture and the timeline. */
export interface Control<S extends Story> {
  html: string;
  /** Called once. `change` stops the film, changes the story and draws again. */
  connect(change: (apply: (story: S) => void) => void): void;
  /** Called before each drawing. */
  update(story: S, t: number): void;
  /** Called when the reader plays, pauses or moves through time: this puts the control back. */
  reset(story: S): void;
}

/** A section of its own that a lesson puts below the timeline. */
export interface Extra {
  html: string;
  /** Called once. `open` plays another run of the lesson. Returns a function that ends it. */
  connect(open: (id: string) => void): () => void;
  /** Called when a run opens. */
  opened?(id: string): void;
}

export interface Choice { id: string; label: string }

export interface Lesson<S extends Story> {
  /** The address of the lesson: #/id */
  id: string;
  /** The name in links. */
  name: string;
  /** The name in the browser tab. */
  title: string;
  heading: string;
  intro: string;
  question: string;
  choices: Choice[];
  /** A second row of choices, which depends on the first one. The id of a run is then "first:second".
   * A first choice without an entry has no second row. */
  variants?: Partial<Record<string, { question: string; choices: Choice[] }>>;
  /** On a tablet: how wide a choice is at least, so that many choices make even rows. */
  choiceWidth?: string;
  /** The run that is open at first. */
  start: string;
  /** Room for the longest sentence, on a computer and on a phone. */
  captionHeight: { wide: string; phone: string };
  /** Puts the timeline above the picture. This is for the slim one. */
  timelineFirst?: boolean;
  control?: Control<S>;
  extra?: Extra;
  stageLabel: string;
  traceLabel: string;
  plan(bad: string): S;
  drawStage(story: S, t: number, width: number): Drawing;
  drawTrace(story: S, t: number, width: number): Drawing;
  /** Where the timeline starts and ends, for dragging. */
  axis(width: number): { x0: number; x1: number };
  /** `html` may hold links. */
  notes: { title: string; html: string }[];
  /** What the notes are about, for screen readers. */
  notesLabel?: string;
  small: string;
}
