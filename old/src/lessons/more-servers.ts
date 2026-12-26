import type { Health, Settings } from '../sim/traffic';
import { SYSTEM, Traffic } from '../sim/traffic';
import { sayTraffic } from '../views/say';
import type { Lesson, TrafficLesson } from './lesson';

const NAMES = { users: 'Users', lb: 'Load balancer', s1: 'Server 1', s2: 'Server 2', s3: 'Server 3', cache: 'Cache', db: 'Database' };
const SERVERS = ['s2', 's1', 's3']; // From top to bottom. Server 1 was there first and stays in the middle.
const LINE = SYSTEM.serverLine * 12 + 10; // The road needs room for everybody in line.

const FULL: Settings = { rate: 70, database: true, balancer: true, servers: SERVERS, checks: true, cache: false, health: {} };

const traffic: TrafficLesson<Settings> = {
  simulate: (settings) => new Traffic(settings, SERVERS),
  before: { rate: 25, database: false, balancer: false, servers: ['s1'], checks: false, cache: false, health: {} },
  steps: [
    {
      tab: 'One server',
      title: 'One server and its database',
      text: 'Here are the browser and the web server from the last lesson. From now on, one dot is a whole request. The server can work on four at a time, and it asks a database for the data it needs.',
      set: { database: true },
    },
    {
      tab: 'Too many users',
      title: 'More users than one server can handle',
      text: 'All four places fill up, so new requests wait in line. When the line is full too, the server turns requests away.',
      set: { rate: 70 },
    },
    {
      tab: 'Load balancer',
      title: 'Add servers and a load balancer',
      text: 'The load balancer gives each server a turn. The line clears and nobody is turned away. But what happens when a server breaks?',
      set: { balancer: true, servers: SERVERS },
    },
    {
      tab: 'A server breaks',
      title: 'Server 2 breaks, and nobody notices',
      text: 'The load balancer does not know that Server 2 is down. It keeps sending every third request there, and all of them fail.',
      set: { health: { s2: 'down' } },
    },
    {
      tab: 'Health checks',
      title: 'Ask every server: are you OK?',
      text: 'The small squares are health checks. When Server 2 misses two of them, the load balancer stops using it, and requests stop failing. The other two servers do all the work.',
      set: { checks: true },
    },
    {
      tab: 'Busy database',
      title: 'Now the database is too busy',
      text: 'Server 2 is repaired, and many more requests arrive. All three servers now wait for the same database, so lines build up everywhere. More servers would not help.',
      set: { health: {}, rate: 120 },
    },
    {
      tab: 'Cache',
      title: 'Remember the answers in a cache',
      text: 'A cache keeps answers that were needed before. In this example it knows nine out of ten, so most requests turn back early and the database can keep up again.',
      set: { cache: true },
    },
  ],
  settings: ({ rate, s2, cache }) => ({ ...FULL, rate: Number(rate), health: { s2: s2 as Health }, cache: cache === 'on' }),
};

export const moreServers: Lesson = {
  id: 'more-servers',
  title: 'More servers',
  idea: 'When one server cannot keep up, add more servers and share the requests between them.',
  map: {
    parts: [
      { id: 'users', kind: 'users', name: NAMES.users, along: 0, across: 0.5 },
      { id: 'lb', kind: 'balancer', name: NAMES.lb, along: 0.2, across: 0.5 },
      { id: 's2', kind: 'server', name: NAMES.s2, along: 0.52, across: 0.17 },
      { id: 's1', kind: 'server', name: NAMES.s1, along: 0.52, across: 0.5 },
      { id: 's3', kind: 'server', name: NAMES.s3, along: 0.52, across: 0.83 },
      { id: 'cache', kind: 'cache', name: NAMES.cache, along: 0.77, across: 0.5 },
      { id: 'db', kind: 'database', name: NAMES.db, along: 1, across: 0.5, slots: SYSTEM.databaseSlots },
    ],
    roads: [
      { a: 'users', b: 's1', stub: LINE },
      { a: 'users', b: 'lb', stub: 10 },
      ...SERVERS.flatMap((id, i) => [
        { a: 'lb', b: id, stub: LINE, out: (i - 1) * 13 },
        { a: id, b: 'db', stub: 84, out: 0 },
        { a: id, b: 'cache', stub: 18, out: 0 },
      ]),
      { a: 'cache', b: 'db', stub: 60 },
    ],
    height: { wide: 372, tall: 640 },
    wideFrom: 860,
    clock: true,
  },
  mapLabel: 'Animated map. Requests travel from users to the servers, then to a cache or a database, and the answers travel back.',
  rows: [
    { id: 'users', name: 'Users', h: 10, gap: 28 },
    { id: 'lb', name: 'Load balancer', h: 10, gap: 26 },
    ...SERVERS.map((id, i) => ({ id, name: NAMES[id as 's1'], slots: SYSTEM.serverSlots, line: SYSTEM.serverLine, gap: i < 2 ? 10 : 24 })),
    { id: 'cache', name: 'Cache', h: 14, gap: 24 },
    { id: 'db', name: 'Database', slots: SYSTEM.databaseSlots, line: 10, gap: 8 },
  ],
  trailLabel: 'Timeline of the same requests. Each part has a row, and every request draws a line across the rows, with bars where it is worked on.',
  msPerSecond: 25,
  followed: 'Yellow request',
  say: sayTraffic(NAMES),
  key: ['request', 'answer', 'failed', 'check', 'work', 'waiting'],
  lesson: {
    kind: 'traffic',
    traffic,
  },
  play: {
    title: 'Try it yourself',
    text: 'Send more traffic, slow down or break Server 2, or add the cache. Tap any dot to follow that request. Show the timeline to see where each request spent its time.',
    controls: [
      { kind: 'range', id: 'rate', name: 'Traffic', min: 20, max: 220, step: 10, start: '70', show: (rate) => `${rate} requests a second` },
      {
        kind: 'choice',
        id: 's2',
        name: 'Server 2',
        options: [
          { value: 'ok', name: 'Normal' },
          { value: 'slow', name: 'Slow' },
          { value: 'down', name: 'Down' },
        ],
        start: 'ok',
      },
      {
        kind: 'choice',
        id: 'cache',
        name: 'Cache',
        options: [
          { value: 'off', name: 'Off' },
          { value: 'on', name: 'On' },
        ],
        start: 'off',
      },
    ],
  },
  points: [
    { title: 'Share the work', text: 'A load balancer sends each request to one of many servers, so no single server has to do everything.' },
    { title: 'Check the servers', text: 'Health checks find a broken server. Until they do, some requests still fail.' },
    { title: 'Find the slowest part', text: 'Adding servers does not help when they all wait for one database. A cache takes work away from it, but a remembered answer can be a little old.' },
  ],
  challenge: {
    question: '150 requests arrive every second, but the database can answer only about 80. All three servers are waiting for it. What helps most?',
    options: [
      { text: 'Three more servers', reply: 'Not here. They would all wait for the same database.' },
      { text: 'A cache', right: true, reply: 'Yes. The cache answers most requests, so only a few still need the database.' },
      { text: 'A second load balancer', reply: 'Not here. The load balancer is not the slow part. The database is.' },
    ],
    watch: { rate: '150', s2: 'ok', cache: 'on' },
  },
  note: 'All times and limits are examples, and the animation runs about 40 times slower than real life. Real servers work on far more than four requests at a time.',
};
