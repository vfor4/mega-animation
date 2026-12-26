import { followedAt, roundTrips, stateAt, stretchAt } from '../log/query';
import type { Log, PartId, Request } from '../log/types';

/** One short sentence about the yellow item at time t, to go after its name. */
export type Say = (log: Log, t: number) => string;

/** For a script, which brings its own sentences. */
export const sayScript: Say = (log, t) => {
  const r = followedAt(log, t);
  if (!r) return 'is about to start';
  if (t < r.end) return stretchAt(r, t)?.say ?? 'is on its way';
  const trips = roundTrips(r).length;
  return `is done. It took ${Math.round(r.end - r.start)} ms and ${trips} round trip${trips === 1 ? '' : 's'}`;
};

/** For a call that moves through a program. At the end it keeps the last sentence. */
export const sayCall: Say = (log, t) => {
  const r = followedAt(log, t);
  return (r && (stretchAt(r, t) ?? r.stretches.at(-1))?.say) ?? 'is about to start';
};

function times(r: Request) {
  const sum = (kind: string) => r.stretches.filter((s) => s.kind === kind).reduce((ms, s) => ms + s.t1 - s.t0, 0);
  const work = Math.round(sum('work'));
  const wait = Math.round(sum('wait'));
  const total = Math.round(r.end - r.start);
  return `took ${total} ms: ${total - work - wait} travelling, ${work} in work, ${wait} waiting in line`;
}

/** For traffic. It needs to know what the parts are called. */
export function sayTraffic(names: Record<PartId, string>): Say {
  return (log, t) => {
    const r = followedAt(log, t);
    if (!r) return 'is about to start';
    if (r.failed && t >= r.failed.t) {
      const server = names[r.failed.at];
      return r.failed.why === 'full' ? `was turned away, because the line at ${server} is full` : `failed, because ${server} is down`;
    }
    if (t >= r.end) {
      return times(r);
    }
    const s = stretchAt(r, t)!;
    const back = s.carries === 'answer';
    if (s.kind === 'wait') return `is waiting in line at ${names[s.at]}`;
    if (s.kind === 'work') {
      if (s.at === 'db') return 'is being looked up in the database';
      if (s.at === 'cache') return back ? 'finds its answer in the cache' : 'is not in the cache';
      return back ? `has its data, and ${names[s.at]} prepares the answer` : `is being handled by ${names[s.at]}`;
    }
    if (s.to === 'users' || (s.to === 'lb' && back)) return 'is on its way back with the answer';
    if (back) return s.to === 'cache' ? 'brings its data to the cache, which remembers it' : `brings its data back to ${names[s.to]}`;
    if (s.to === 'lb') return 'is going to the load balancer';
    if (s.to === 'db') return s.from === 'cache' ? 'goes on to the database' : `makes ${names[s.from]} ask the database`;
    if (s.to === 'cache') return `makes ${names[s.from]} ask the cache first`;
    return s.from === 'lb' ? `was sent to ${names[s.to]}` : `is going to ${names[s.to]}`;
  };
}

/** For traffic that brings its own sentences along. It only needs words for failures and for the end. */
export function sayOnTheWay(names: Record<PartId, string>, why: Partial<Record<NonNullable<Request['failed']>['why'], string>> = {}, done?: (r: Request) => string): Say {
  return (log, t) => {
    const r = followedAt(log, t);
    if (!r) return 'is about to start';
    const s = t < r.end ? stretchAt(r, t) : null;
    if (s?.say) return s.say;
    if (r.failed && t >= r.failed.t) return why[r.failed.why] ?? 'has failed';
    if (!s) return done ? done(r) : times(r);
    return s.kind === 'wait' ? `is waiting in line at ${names[s.at]}` : 'is on its way';
  };
}

/** For reads and writes that go to databases. */
export function sayDatabase(names: Record<PartId, string>): Say {
  return (log, t) => {
    const r = followedAt(log, t);
    if (!r) return 'is about to start';
    if (r.failed && t >= r.failed.t) {
      const db = names[r.failed.at];
      return r.failed.why === 'full' ? `was turned away, because the line at ${db} is full` : `failed, because ${db} is down`;
    }
    if (r.lost && t >= r.lost) return 'is lost: the user was told "saved", but it was never copied';
    if (t >= r.end) return times(r);
    const s = stretchAt(r, t)!;
    if (s.say) return s.say;
    const role = (id: PartId) => stateAt(log, id, 'role', s.t0)?.value ?? '';
    if (s.kind === 'wait') return `is waiting in line at ${names[s.at]}`;
    if (s.kind === 'work') {
      if (s.at === 'app') return r.write ? 'has new data to save' : 'wants to read some data';
      if (r.write) return `is being saved in ${names[s.at]}`;
      return role(s.at) === 'read replica' ? `is read in ${names[s.at]}, ${missing(log, s.at, s.t0)}` : `is being read in ${names[s.at]}`;
    }
    if (s.carries === 'answer') return r.write ? 'is saved, and the answer goes back to the user' : 'is on its way back with the data';
    if (s.to === 'app') return r.write ? 'brings new data to the servers' : 'asks the servers for some data';
    if (role(s.to).includes(' to ')) return `is for a customer from ${role(s.to)}, so it goes to ${names[s.to]}`;
    return `${r.write ? 'takes its data to' : 'asks'} ${names[s.to]}${role(s.to) ? `, the ${role(s.to)}` : ''}`;
  };
}

/** How far a replica was behind the master. */
function missing(log: Log, replica: PartId, t: number) {
  const stored = (id: PartId) => Number(stateAt(log, id, 'stored', t)?.value ?? 0);
  const master = ['db1', 'db2'].find((id) => stateAt(log, id, 'role', t)?.value === 'master');
  const n = master ? stored(master) - stored(replica) : 0;
  return n > 0 ? `which does not have the newest ${n === 1 ? 'write' : `${n} writes`} yet` : 'which has every write';
}
