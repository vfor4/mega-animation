import type { Log } from '../log/types';
import type { Live } from '../sim/simulation';
import type { Listing } from '../views/code/listing';
import type { MapPlan } from '../views/map/layout';
import type { Say } from '../views/say';
import type { TrailRow } from '../views/trail/draw';

/** What every lesson has. A lesson file fills this in, and ui/lesson-page.ts shows it. */
export interface Lesson {
  id: string;
  title: string;
  /** The idea in one sentence. */
  idea: string;
  map: MapPlan;
  mapLabel: string;
  /** The rows of the timeline. A lesson with code has no timeline. */
  rows?: TrailRow[];
  trailLabel?: string;
  /** The timeline is only in free play, where one run fits on it. */
  trailInPlay?: boolean;
  /** The code to show beside the map. */
  code?: Listing[];
  /** Another lesson where the same idea appears. */
  related?: { text: string; id: string };
  /** Pages elsewhere that say more. */
  reading?: { name: string; url: string }[];
  msPerSecond: number;
  /** What the yellow item is called, and what it is doing. */
  followed: string;
  say: Say;
  /** The longest sentence about it, if it is not in the log from the start. */
  longest?: string;
  /** What the drawings mean. An item can get another name here. */
  key: (KeyItem | [KeyItem, name: string])[];
  /** A script tells one story from start to end. Traffic goes on until the reader stops it. */
  lesson: { kind: 'script'; log: Log; steps: Step[]; play: ScriptPlay } | { kind: 'traffic'; traffic: TrafficLesson<object> };
  play: { title: string; text: string; controls: (Choice | Range)[] };
  points: { title: string; text: string }[];
  challenge: Challenge;
  /** What is simplified or invented. */
  note: string;
}

export type KeyItem = 'request' | 'read' | 'write' | 'answer' | 'failed' | 'check' | 'work' | 'waiting' | 'open' | 'safe' | 'call' | 'value' | 'uses' | 'busy' | 'message';

export interface StepText {
  /** A short name for the row of steps. */
  tab: string;
  title: string;
  text: string;
}

/** A step that plays a part of the log. */
export interface Step extends StepText {
  from: number;
  to: number;
}

/** A step that changes the running system. What it does not name stays as it was. */
export interface TrafficStep<S> extends StepText {
  set: Partial<S>;
}

export interface TrafficLesson<S extends object> {
  /** Starts the traffic with these settings. */
  simulate(settings: S): Live<S>;
  /** The system before the first step. */
  before: S;
  steps: TrafficStep<S>[];
  /** Turns the controls of free play into settings. */
  settings(values: Values): S;
}

export interface Choice {
  kind: 'choice';
  id: string;
  name: string;
  options: { value: string; name: string }[];
  start: string;
}

export interface Range {
  kind: 'range';
  id: string;
  name: string;
  min: number;
  max: number;
  step: number;
  start: string;
  show: (value: number) => string;
}

export type Values = Record<string, string>;

export interface ScriptPlay {
  action: string;
  /** Makes a new log. `axisEnd` keeps the time axis the same, so that runs can be compared. */
  run: (values: Values) => { log: Log; axisEnd: number };
  /** The settings after a run, such as a connection that is now open. */
  after?: (values: Values) => Values;
  /** What a run has changed also stays when the reader moves a control. */
  keeps?: boolean;
}

export interface Challenge {
  question: string;
  options: { text: string; right?: boolean; reply: string }[];
  /** The settings that show the answer in free play. */
  watch: Values;
}
