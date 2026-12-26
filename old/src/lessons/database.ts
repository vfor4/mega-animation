import { DATABASE, DatabaseTraffic, SHARDS, type DatabaseSettings } from '../sim/database';
import { sayDatabase } from '../views/say';
import type { Lesson, TrafficLesson } from './lesson';

const NAMES = { users: 'Users', app: 'Servers', db1: 'Database 1', db2: 'Database 2', db3: 'Database 3' };
const LINE = DATABASE.line * 12 + 10; // The road needs room for everybody in line.

const FULL: DatabaseSettings = { rate: 60, writes: 0.4, standby: true, replica: true, shards: false, copying: 'later', health: 'ok', losesOne: false };

const traffic: TrafficLesson<DatabaseSettings> = {
  simulate: (settings) => new DatabaseTraffic(settings),
  before: { ...FULL, rate: 45, standby: false, replica: false },
  steps: [
    {
      tab: 'One database',
      title: 'Reads and writes',
      text: 'The servers, load balancer and cache from the last lesson are now one box. A read asks for data. A write, drawn as a small page, brings new data. The number counts the writes that the database has stored.',
      set: {},
    },
    {
      tab: 'It breaks',
      title: 'One broken database stops everything',
      text: 'Three servers do not help now: they all need Database 1. Every request fails, and if its disk is broken too, the data is gone.',
      set: { health: 'down' },
    },
    {
      tab: 'A standby',
      title: 'Keep a copy on a second database',
      text: 'Database 1 is repaired. It is now the master: it does all the work and sends a copy of every write to the standby. The standby only keeps up, and checks if the master is still there.',
      set: { health: 'ok', standby: true },
    },
    {
      tab: 'Failover',
      title: 'The standby takes over',
      text: 'Follow the yellow write. The master saves it, says so, and breaks before the copy is sent. After two missed checks the standby becomes the master. That is called failover. It works again, but the yellow write is lost.',
      set: { health: 'down', losesOne: true },
    },
    {
      tab: 'Read replica',
      title: 'Send the reads to another copy',
      text: 'Database 1 is repaired and leads again. More people come, and most of them only read. A read replica answers all reads. Its copies come a little later, so an answer can be slightly old. Compare the numbers.',
      set: { health: 'ok', losesOne: false, replica: true, rate: 100, writes: 0.3 },
    },
    {
      tab: 'Too many writes',
      title: 'Copies do not help with writes',
      text: 'Now most requests are writes. Only the master may take them, so a line builds up there, and soon it turns requests away. Another replica would not change that.',
      set: { rate: 160, writes: 0.8 },
    },
    {
      tab: 'Sharding',
      title: 'Split the data',
      text: 'Each database now holds a part of the customers, by the first letter of their name, and takes all their reads and writes. That is called sharding. In real life every part has its own standby too, which is not drawn here.',
      set: { shards: true },
    },
  ],
  settings: ({ rate, db1, copying, replica }) => ({
    ...FULL,
    rate: Number(rate),
    health: db1 as DatabaseSettings['health'],
    copying: copying as DatabaseSettings['copying'],
    replica: replica === 'on',
  }),
};

export const database: Lesson = {
  id: 'database',
  title: 'Database',
  idea: 'Keep the data on more than one database, so that one broken machine does not stop everything.',
  map: {
    parts: [
      { id: 'users', kind: 'users', name: NAMES.users, along: 0, across: 0.5 },
      { id: 'app', kind: 'servers', name: NAMES.app, along: 0.27, across: 0.5 },
      { id: 'db1', kind: 'database', name: NAMES.db1, along: 0.66, across: 0.5, slots: DATABASE.slots, counts: true },
      { id: 'db2', kind: 'database', name: NAMES.db2, along: 0.97, across: 0.14, slots: DATABASE.slots, counts: true },
      { id: 'db3', kind: 'database', name: NAMES.db3, along: 0.97, across: 0.86, slots: DATABASE.slots, counts: true },
    ],
    roads: [
      { a: 'users', b: 'app' },
      { a: 'app', b: 'db1', stub: LINE },
      { a: 'app', b: 'db2', straightFrom: 0.53 },
      { a: 'app', b: 'db3', straightFrom: 0.53 },
      { a: 'db1', b: 'db2' },
      { a: 'db1', b: 'db3' },
      { a: 'db2', b: 'db3' },
    ],
    height: { wide: 380, tall: 640 },
    wideFrom: 860,
    clock: true,
  },
  mapLabel: 'Animated map. Reads and writes travel from users through the servers to a database and back. Databases send copies of the writes to each other.',
  rows: [
    { id: 'users', name: NAMES.users, h: 10, gap: 28 },
    { id: 'app', name: NAMES.app, h: 14, gap: 26 },
    ...SHARDS.map(([id], i) => ({ id, name: NAMES[id], slots: DATABASE.slots, line: DATABASE.line, gap: i < 2 ? 12 : 8 })),
  ],
  trailLabel: 'Timeline of the same requests. Each part has a row, and every request draws a line across the rows, with bars where it is worked on.',
  msPerSecond: 25,
  followed: 'Yellow request',
  say: sayDatabase(NAMES),
  key: ['read', 'write', 'answer', 'failed', 'check'],
  lesson: { kind: 'traffic', traffic },
  play: {
    title: 'Try it yourself',
    text: 'Break Database 1 a few times and see how many writes are lost. Then let every write wait for its copy, and try again. Tap any dot to follow that request.',
    controls: [
      { kind: 'range', id: 'rate', name: 'Traffic', min: 20, max: 200, step: 10, start: '60', show: (rate) => `${rate} requests a second` },
      {
        kind: 'choice',
        id: 'db1',
        name: 'Database 1',
        options: [
          { value: 'ok', name: 'Working' },
          { value: 'down', name: 'Down' },
        ],
        start: 'ok',
      },
      {
        kind: 'choice',
        id: 'copying',
        name: 'Answer a write',
        options: [
          { value: 'later', name: 'Before the copy' },
          { value: 'wait', name: 'After the copy' },
        ],
        start: 'later',
      },
      {
        kind: 'choice',
        id: 'replica',
        name: 'Read replica',
        options: [
          { value: 'off', name: 'Off' },
          { value: 'on', name: 'On' },
        ],
        start: 'on',
      },
    ],
  },
  points: [
    { title: 'A standby takes over', text: 'The master sends every write to the standby. When the master breaks, the standby takes over after a short break.' },
    { title: 'Copies are a little behind', text: 'The newest writes can be lost in a failover, and a read replica can give a slightly old answer.' },
    { title: 'Copy for reads, split for writes', text: 'Read replicas help when there are too many reads. Sharding helps when there are too many writes.' },
  ],
  challenge: {
    question: 'A bank may never lose a payment after telling the user that it is saved. The master sends its copies a moment later. What should change?',
    options: [
      { text: 'Add a read replica', reply: 'Not here. The replica gets its copies late too, so the newest payment can still be missing.' },
      { text: 'Check the master more often', reply: 'Not here. The standby would take over sooner, but it still would not have the newest payment.' },
      { text: 'Answer only after the standby has the copy', right: true, reply: 'Yes. Every write takes longer, but a payment that was called saved is always in two places. Try it: break Database 1 and look for lost writes.' },
    ],
    watch: { rate: '60', db1: 'ok', copying: 'wait', replica: 'on' },
  },
  note: 'All times and limits are examples, and the animation runs about 40 times slower than real life. Real failovers often take several seconds, and a repaired master usually comes back as the new standby.',
};
