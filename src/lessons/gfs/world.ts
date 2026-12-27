import type { Mark } from '../../draw/svg';
import { places, SERVERS, spot, type Client, type Flight, type Machine, type Server } from './places';

export type Chunk = 'c1' | 'c2' | 'c3' | 'c4';
export const CHUNKS: Chunk[] = ['c1', 'c2', 'c3', 'c4'];
/** A copy of a chunk on a server, with its version. */
export interface Copy { c: Chunk; v: number }

/** Everything that can change over time. */
export type Facts =
  /** The copies on a server. */
  & Record<`server${Server}`, Copy[]>
  /** Chunk 2 on a server, place by place, and the data that waits in memory: how many pieces of 3 are there. */
  & Record<`places${Server}`, string[]> & Record<`memory${Server}`, Record<string, number>>
  /** What the master knows about a chunk. */
  & Record<Chunk, { servers: number[]; v: number }>
  /** What a client does, in long and in short. */
  & Record<Client, { mark: Mark; long: string; short: string }>
  & {
    /** The primary. */
    lease: Server;
    /** The client remembers where the chunk is. */
    cache: boolean;
    /** Server 4 failed to write. */
    failed: boolean;
    /** The places that differ are marked. */
    marks: boolean;
    /** Server 3 has old copies. */
    stale: boolean;
    /** The master's memory, its log on disk, and what it loads after a crash: 1 the checkpoint, 2 the log. */
    masterMemory: boolean; log: string[]; replay: number;
    /** Chunk 2 on server 3: 1 broken, 2 the server has noticed. */
    rot: number;
  };
type History = { [K in keyof Facts]?: { t: number; v: Facts[K] }[] };
export interface Outage { k: Machine; a: number; b: number }

/** How long a small message and a piece of data are on their way, and the time between two pieces. */
const MESSAGE = .9, PIECE = .9, GAP = .36;
/** Things on their way must not cover each other at these widths. */
const WIDTHS = [358, 662, 984].map(places);
/** Which server has which chunk at the start. */
const START: Record<Server, Chunk[]> = { 1: ['c1', 'c3'], 2: ['c1', 'c2'], 3: ['c2', 'c3'], 4: ['c1', 'c2', 'c3'] };
export const firstCopies = (k: Server): Copy[] => START[k].map((c) => ({ c, v: 1 }));

/** Collects what happens in a run. */
export function makeWorld() {
  const flights: Flight[] = [], history: History = {};

  const set = <K extends keyof Facts>(t: number, key: K, v: Facts[K]) => {
    const list = (history[key] ??= []) as { t: number; v: Facts[K] }[];
    list.push({ t, v });
    list.sort((a, b) => a.t - b.t);
  };
  const get = <K extends keyof Facts>(key: K, t: number) => (history[key] as { t: number; v: Facts[K] }[] | undefined)?.findLast((x) => x.t <= t + 1e-9)?.v;

  const covers = (f: Flight, G: (typeof WIDTHS)[number]) => {
    for (let u = 0; u <= 1; u += .05) {
      const s = f.t0 + (f.t1 - f.t0) * u, a = spot(G, f, s);
      for (const o of flights) {
        if (s < o.t0 || s >= o.t1) continue;
        const b = spot(G, o, s);
        if (Math.abs(a.x - b.x) < (a.w + b.w) / 2 + 1 && Math.abs(a.y - b.y) < (a.h + b.h) / 2 + 1) return true;
      }
    }
    return false;
  };
  /** Sends one thing. It starts a little later if it would run into another one. Returns when it arrives. */
  const send = (t: number, thing: Omit<Flight, 't0' | 't1'>, time: number) => {
    const f: Flight = { ...thing, t0: t, t1: t + time };
    for (let i = 0; i < 60; i++) {
      f.t0 = t + i * .06;
      f.t1 = f.t0 + time;
      if (!WIDTHS.some((G) => covers(f, G))) break;
    }
    flights.push(f);
    return f.t1;
  };

  const message = (t: number, a: Machine, b: Machine, s: string, more: { beat?: boolean; bad?: boolean } = {}) => send(t, { a, b, s, ...more }, MESSAGE);
  /** Data travels in 3 pieces, so the next server can pass it on while it is still arriving. Returns when each one has all of it. */
  const data = (t: number, chain: Machine[], s: string, onPiece?: (machine: Machine, pieces: number, t: number) => void) => {
    const ends = chain.map(() => 0);
    for (let i = 0; i < 3; i++) {
      let u = t + i * GAP;
      for (let h = 1; h < chain.length; h++) {
        u = send(u, { a: chain[h - 1], b: chain[h], s, data: true }, PIECE);
        ends[h] = u;
        onPiece?.(chain[h], i + 1, u);
      }
    }
    return ends;
  };
  const client = (t: number, who: Client, mark: Mark, long: string, short: string) => set(t, who, { mark, long, short });
  /** The master's list for a chunk. */
  const list = (t: number, c: Chunk, servers: number[], v = 1) => set(t, c, { servers, v });
  /** A server writes a record from memory to a place in chunk 2. */
  const write = (t: number, k: Server, place: number, record: string) => {
    const now = [...get(`places${k}`, t)!], memory = { ...get(`memory${k}`, t) };
    now[place] = record;
    delete memory[record[0]];
    set(t, `places${k}`, now);
    set(t, `memory${k}`, memory);
  };

  for (const k of SERVERS) set(-1, `server${k}`, firstCopies(k));
  for (const c of ['c1', 'c2', 'c3'] as const) list(-1, c, SERVERS.filter((k) => START[k].includes(c)));
  return { flights, history, set, get, message, data, client, list, write };
}
export type World = ReturnType<typeof makeWorld>;
