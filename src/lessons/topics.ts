import { lessons } from './catalog';
import type { Lesson } from './lesson';

/** One lesson in a topic. `part` and `run` choose its picture on the home page: which run, and how far it is, from 0 to 1. */
export interface Entry { id: string; about: string; part?: number; run?: string }
export interface Topic { name: string; about: string; list: Entry[] }

/** All lessons by topic. This is also the order of Previous and Next. */
export const TOPICS: Topic[] = [
  { name: 'Services that work together', about: 'One order, many services, and no big transaction around them.', list: [
    { id: 'saga', about: 'One step fails, so the others are undone.' },
    { id: 'outbox', about: 'Save the order and its message together.' },
    { id: 'idempotency', about: 'Ask twice, pay only once.' },
    { id: 'event-sourcing', about: 'Keep every change, not only the result.' },
    { id: 'cqrs', about: 'One side for changes, one for reading.' },
  ] },
  { name: 'When something fails', about: 'How a small problem stays small.', list: [
    { id: 'circuit-breaker', about: 'Stop calling a service that is down.' },
    { id: 'retry-storm', about: 'When trying again makes it worse.' },
    { id: 'rate-limiter', about: 'How many requests may come in?' },
  ] },
  { name: 'Databases', about: 'From one table to servers all over the world.', list: [
    { id: 'transactions', about: 'Two people change the same row.' },
    { id: 'database-index', about: 'A shortcut to your rows.', part: .5, run: 'one' },
    { id: 'connection-pool', about: 'A few connections for many requests.' },
    { id: 'read-replicas', about: 'Copies that are always a little behind.' },
    { id: 'splitting-data', about: 'When one server isn’t enough.', part: .6, run: 'add:ring' },
    { id: 'cap', about: 'The network breaks. Answer or say no?' },
  ] },
  { name: 'Messages and live data', about: 'Send it now, and somebody handles it later.', list: [
    { id: 'message-queue', about: 'Work waits in a line.' },
    { id: 'kafka-partitions', about: 'Many lines, and each keeps its order.' },
    { id: 'live-updates', about: 'New messages without pressing reload.', part: .5, run: 'ways:ws' },
  ] },
  { name: 'Big systems', about: 'Many servers that look like one.', list: [
    { id: 'cache', about: 'Remember the answer for next time.' },
    { id: 'news-feed', about: 'Collect on read, or copy on post?', part: .4, run: 'post:copy' },
    { id: 'service-discovery', about: 'Which copy is alive, and where?' },
    { id: 'mapreduce', about: 'Split the work, then add it up.' },
    { id: 'gfs', about: 'Huge files in three copies.' },
  ] },
  { name: 'Run it every day', about: 'Find problems, bring out new versions, and let the right people in.', list: [
    { id: 'tracing', about: 'Find the slow service in one click.' },
    { id: 'releases', about: 'A new version while people use the old one.' },
    { id: 'oauth', about: 'Log in without giving your password away.' },
  ] },
];

const byId = new Map(lessons.map((l) => [l.id, l]));
export const lessonOf = (id: string) => byId.get(id);
export const topicOf = (id: string) => TOPICS.find((t) => t.list.some((x) => x.id === id));
/** Every lesson once, in the order of the topics. */
export const inOrder: Lesson<any>[] = TOPICS.flatMap((t) => t.list.map((x) => byId.get(x.id)!));
if (inOrder.includes(undefined!) || new Set(inOrder).size !== lessons.length) throw new Error('Each lesson must stand in exactly one topic');
