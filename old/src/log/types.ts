/**
 * The log says what was where, from when to when. It is the only thing the views read.
 * All times are in milliseconds of the story, not of the screen.
 */
export type PartId = string;
export type Carries = 'request' | 'answer' | 'failed';

interface Span {
  t0: number;
  t1: number;
  /** What the followed dot is doing, to go after the words "Yellow dot". */
  say?: string;
}

/** Travelling along a road from one part to another. */
export interface Go extends Span {
  kind: 'go';
  from: PartId;
  to: PartId;
  carries: Carries;
  /** What the exchange is about, such as "TCP". Names a round trip. */
  topic?: string;
  /** What the message says, shown next to the dot. */
  label?: string;
}

/** Being worked on inside a part, in one of its slots. */
export interface Work extends Span {
  kind: 'work';
  at: PartId;
  /** Null in a part that has no limit. */
  slot: number | null;
  carries: Carries;
  /** When it would have ended, if it was cut short. */
  planned?: number;
}

/** Standing in line in front of a part. Those who came first are served first. */
export interface Wait extends Span {
  kind: 'wait';
  at: PartId;
  carries: Carries;
}

export type Stretch = Go | Work | Wait;

/** A part that keeps a slot for a request, also while it waits for another part. */
export interface Hold {
  at: PartId;
  slot: number;
  t0: number;
  t1: number;
}

export interface Request {
  id: number;
  start: number;
  /** Infinity while it is still on its way. */
  end: number;
  stretches: Stretch[];
  holds: Hold[];
  failed?: { t: number; at: PartId; why: 'full' | 'down' | 'late' | 'error' | 'open' };
  /** It brings new data, where others only read. */
  write?: boolean;
  /** From then on its data is gone, although the user was told that it is saved. */
  lost?: number;
}

/** Something about a part or a road changed. Starting values have t = -Infinity. */
export interface Change {
  t: number;
  of: string;
  key: string;
  value: string;
}

export interface Log {
  /** The log knows everything from here to its end. */
  start: number;
  end: number;
  requests: Request[];
  /** Small questions from a load balancer: are you still there? */
  checks: Request[];
  /** Writes that one database passes on to another. */
  copies: Request[];
  /** The requests to mark yellow, one after the other. */
  follow: number[];
  changes: Change[];
}

/** The name of a road in the log, whichever way it is travelled. */
export const roadName = (a: PartId, b: PartId) => [a, b].sort().join('~');
