import { newId, type Board, type Color, type MoveId, type Place, type RuleId, type Shape, type Sign, type Step } from './board';

/** Ready-made groups. Each one is a small piece of a lesson, made of nothing but tiny parts.
    They are drawn on a board that is 360 wide, so two of them fit next to each other. */
export interface Ready { id: string; name: string; lesson: string; about: string; shapes: Record<string, Part>; steps: Row[] }
type Part = Omit<Shape, 'id'>;
type More = Partial<Shape>;
/** A rule (with its settings), a shape, a move, how long it takes, and the settings of the move. A loop has only a rule. */
type Row = [rule: RuleId | [RuleId, RowRule], shape: string, move: MoveId, secs?: number, more?: Partial<Step>] | [loop: [RuleId, RowRule]];
/** `back` counts the rows from 1. */
type RowRule = Omit<Partial<Step>, 'back'> & { back?: number };

const part = (kind: Shape['kind'], x: number, y: number, w: number, h: number, color: Color, more: More = {}): Part => ({ kind, x, y, w, h, color, ...more });
const box = (x: number, y: number, w: number, h: number, words: string, more: More = {}) => part('box', x, y, w, h, 'ink', { words, round: true, ...more });
const strip = (x: number, y: number, w: number, h: number, words: string, more: More = {}) => part('strip', x, y, w, h, 'soft', { words, ...more });
const tag = (x: number, y: number, words: string, more: More = {}) => part('tag', x, y, 40, 26, 'move', { words, ...more });
const says = (x: number, y: number, words: string, more: More = {}) => part('words', x, y, 40, 20, 'ink', { words, ...more });
const note = (x: number, y: number, words: string, more: More = {}) => says(x, y, words, { size: 14, color: 'sub', ...more });
const line = (from: Place, to: Place, more: More = {}) => part('line', 0, 0, 10, 10, 'move', { from, to, thick: 1.8, ...more });
const square = (x: number, y: number, color: Color, sign?: Sign, more: More = {}) => part('square', x, y, 22, 22, color, { ...(sign ? { sign } : {}), ...more });
const sign = (x: number, y: number, which: Sign, color: Color = 'ink', more: More = {}) => part('sign', x, y, 22, 22, color, { sign: which, ...more });
const dot = (x: number, y: number, more: More = {}) => part('dot', x, y, 14, 14, 'move', more);
const bar = (x: number, y: number, w: number, more: More = {}) => part('bar', x, y, w, 5, 'ink', { fill: 0, ...more });
const frame = (x: number, y: number, w: number, h: number, more: More = {}) => part('box', x, y, w, h, 'safe', { look: 'hollow', round: true, thick: 3, hidden: true, ...more });
const P = (x: number, y: number): Place => ({ x, y });
const H = { hidden: true }, MID = { align: 'middle' } as const;

/** One service: a message comes in, it works, and an answer goes out. Service, Failure and Undo differ only in the middle. */
function service(o: { name: string; foot: string; now: string; ask: string; reply: string; mark?: Part; sign?: Part; middle: Row[] }): Pick<Ready, 'shapes' | 'steps'> {
  return {
    shapes: {
      order: box(180, 30, 340, 44, 'Order'), broker: strip(180, 94, 340, 24, 'message broker'), service: box(180, 196, 340, 100, o.name),
      db: sign(33, 198, 'database'), now: says(50, 198, o.now), foot: note(25, 231, o.foot), bar: bar(180, 216, 310, H),
      square: o.mark ?? square(326, 168, 'safe', undefined, H), sign: o.sign ?? sign(326, 168, 'tick', 'on', H), flash: frame(180, 196, 350, 110),
      down: line(P(160, 52), P(160, 144), H), up: line(P(200, 146), P(200, 54), { look: 'dashed', ...H }), ask: tag(160, 68, o.ask, H), reply: tag(200, 130, o.reply, H),
    },
    steps: [
      ['then', 'ask', 'appear', .35], ['then', 'ask', 'go', 1.2, { to: P(160, 128) }], ['with', 'down', 'grow', 1.2], ['arrive', 'ask', 'disappear'], ['with', 'down', 'disappear'],
      ['with', 'service', 'thick', 0, { amount: 3 }], ['with', 'bar', 'fill', 1.2], ['full', 'bar', 'disappear'],
      ...o.middle,
      [['pause', { wait: .5 }], 'reply', 'appear', .35], ['then', 'reply', 'go', 1.2, { to: P(200, 70) }], ['with', 'up', 'grow', 1.2], ['arrive', 'reply', 'disappear'], ['with', 'up', 'disappear'],
    ],
  };
}
const SAVED: Row[] = [['with', 'service', 'thick', 0, { amount: 2 }], ['with', 'flash', 'fadeout', .9]];

/** Three messages in a line, and one worker. After each message, the others move up. */
function lineUp(): Row[] {
  return ['m1', 'm2', 'm3'].flatMap((m, i, all): Row[] => [
    ['then', m, 'color', 0, { color: 'move' }], ['with', m, 'go', .7, { to: P(240, 196) }], ...all.slice(i + 1).map((x): Row => ['with', x, 'shift', .5, { to: P(-44, 0) }]),
    ['arrive', 'bar', 'fill', .9], ['full', 'bar', 'disappear'], ['with', m, 'color', 0, { color: 'safe' }], [['pause', { wait: .2 }], m, 'disappear'], ['with', 'waiting', 'count', 0, { amount: -1 }],
  ]);
}

export const READY: Ready[] = [
  {
    id: 'service', name: 'Service', lesson: 'saga', about: 'A message comes in, the service works, and an answer goes back.',
    ...service({ name: 'Stock', foot: 'can be undone', now: '5 in stock', ask: 'reserve', reply: 'reserved', middle: [['with', 'now', 'words', 0, { words: '4 left, 1 held' }], ['with', 'square', 'appear', 0], ['with', 'sign', 'appear', 0], ...SAVED] }),
  },
  {
    id: 'failure', name: 'Failure', lesson: 'saga', about: 'The same service, but it says no. Nothing is saved.',
    ...service({
      name: 'Payment', foot: 'point of no return', now: 'no charge', ask: 'charge $48', reply: 'declined', mark: square(326, 168, 'fail', undefined, H), sign: sign(326, 168, 'cross', 'on', H),
      middle: [['with', 'service', 'color', 0, { color: 'fail' }], ['with', 'square', 'appear', 0], ['with', 'sign', 'appear', 0]],
    }),
  },
  {
    id: 'undo', name: 'Undo', lesson: 'saga', about: 'The service takes back what it did before.',
    ...service({
      name: 'Stock', foot: 'can be undone', now: '4 left, 1 held', ask: 'release', reply: 'released', mark: square(326, 168, 'safe'), sign: sign(326, 168, 'tick', 'on'),
      middle: [['with', 'now', 'words', 0, { words: '5 in stock' }], ['with', 'square', 'look', 0, { look: 'hollow' }], ['with', 'sign', 'sign', 0, { sign: 'undo' }], ['with', 'sign', 'color', 0, { color: 'safe' }], ...SAVED],
    }),
  },
  {
    id: 'retry', name: 'Retry', lesson: 'saga', about: 'It fails twice, waits longer each time, and works the third time.',
    shapes: {
      broker: strip(180, 32, 340, 24, 'message broker'), service: box(180, 146, 340, 100, 'Shipping'), db: sign(33, 148, 'database'), now: says(50, 148, 'no parcel'), foot: note(25, 181, 'retried until it works'),
      bar: bar(180, 166, 310, H), square: square(326, 118, 'fail', undefined, H), sign: sign(326, 118, 'cross', 'on', H), flash: frame(180, 146, 350, 110), ask: tag(180, 32, 'book parcel', H), back: tag(180, 78, 'book parcel', H),
    },
    steps: [
      ['then', 'ask', 'appear', .4], ['then', 'ask', 'go', .6, { to: P(180, 78) }], ['arrive', 'ask', 'disappear'], ['with', 'service', 'color', 0, { color: 'ink' }], ['with', 'service', 'thick', 0, { amount: 3 }],
      ['with', 'bar', 'fill', 1], ['full', 'bar', 'disappear'],
      [['fails', { n: 2 }], 'service', 'color', 0, { color: 'fail' }], ['with', 'square', 'appear', 0], ['with', 'sign', 'appear', 0], [['pause', { wait: .3 }], 'back', 'appear', .3], ['then', 'back', 'go', .6, { to: P(180, 32) }],
      ['arrive', 'back', 'color', 0, { color: 'wait' }], [['pause', { wait: 1, longer: true }], 'back', 'disappear'], [['again', { back: 1, n: 3 }]],
      ['works', 'now', 'words', 0, { words: '1 parcel booked' }], ['with', 'square', 'color', 0, { color: 'safe' }], ['with', 'sign', 'sign', 0, { sign: 'tick' }], ['with', 'square', 'appear', 0], ['with', 'square', 'color', 0, { color: 'safe' }], ['with', 'sign', 'appear', 0], ['with', 'sign', 'sign', 0, { sign: 'tick' }], ...SAVED,
    ],
  },
  {
    id: 'outbox', name: 'Save, then send', lesson: 'outbox', about: 'The order and its message are saved together. A relay sends the message later.',
    shapes: {
      order: box(95, 32, 170, 44, 'Order'), store: box(95, 146, 170, 120, 'Database', { round: false }), t1: note(54, 138, 'orders', MID), t2: note(132, 138, 'outbox', MID), relay: box(222, 170, 68, 56, 'Relay'), ship: box(309, 118, 84, 176, 'Shipping', { size: 15 }),
      state: note(309, 68, 'no orders', MID), row: tag(92, 32, '71', H), message: tag(145, 32, '71', { sign: 'envelope', ...H }), flash: frame(95, 170, 156, 38, { round: false }), copy: tag(132, 170, '71', { sign: 'envelope', ...H }), got: tag(309, 104, '71', { color: 'safe', ...H }),
    },
    steps: [
      ['then', 'row', 'appear', .4], ['with', 'message', 'appear', .4], ['then', 'row', 'go', .9, { to: P(54, 170) }], ['with', 'message', 'go', .9, { to: P(132, 170) }], ['arrive', 'row', 'color', 0, { color: 'safe' }], ['with', 'message', 'color', 0, { color: 'safe' }], ['with', 'flash', 'fadeout', 1.4],
      [['pause', { wait: 1 }], 'relay', 'thick', 0, { amount: 3 }], ['with', 'copy', 'appear', .2], ['then', 'copy', 'go', .8, { to: P(222, 180) }], ['then', 'copy', 'go', .9, { to: P(309, 104) }], ['with', 'relay', 'thick', 0, { amount: 2 }], ['arrive', 'copy', 'disappear'], ['with', 'got', 'appear', 0], ['with', 'state', 'words', 0, { words: 'has to ship' }],
      [['pause', { wait: .4 }], 'message', 'sign', 0, { sign: 'tick' }], ['with', 'message', 'look', 0, { look: 'hollow' }],
    ],
  },
  {
    id: 'same-key', name: 'Same key, one charge', lesson: 'idempotency', about: 'The answer gets lost, so the order asks again. The key shows that it’s the same request.',
    shapes: {
      order: box(180, 32, 340, 48, 'Order'), waits: bar(235, 32, 130, { color: 'wait', h: 8, ...H }), pay: box(180, 206, 340, 84, 'Payment'), now: says(25, 224, 'no charge'), key: tag(300, 206, 'a7', { sign: 'key', round: true, color: 'safe', ...H }),
      ask: tag(130, 72, 'a7', { sign: 'key', round: true, ...H }), paid: tag(230, 148, 'paid', H), lost: sign(230, 110, 'cross', 'fail', H), done: square(326, 32, 'safe', 'tick', H),
    },
    steps: [
      ['then', 'ask', 'appear', .4], ['then', 'ask', 'go', 1, { to: P(130, 148) }], ['arrive', 'ask', 'disappear'],
      [['new', { of: 'ask' }], 'now', 'words', 0, { words: '$48 charged' }], ['with', 'key', 'appear', 0], [['pause', { wait: .6 }], 'paid', 'appear', .3], ['then', 'paid', 'go', 1.2, { to: P(230, 72) }], [['half', { part: .5 }], 'paid', 'disappear'], ['with', 'lost', 'appear', 0],
      ['then', 'waits', 'empty', 1.6, { amount: 0 }], ['with', 'lost', 'fadeout', 1.4], ['timeup', 'waits', 'disappear'], [['repeat', { back: 1, n: 2 }]],
      [['seen', { of: 'ask' }], 'key', 'blink', .8, { amount: 2 }], [['pause', { wait: .8 }], 'paid', 'appear', .3], ['then', 'paid', 'go', 1.2, { to: P(230, 72) }], ['arrive', 'paid', 'disappear'], ['with', 'done', 'appear', 0],
    ],
  },
  {
    id: 'breaker', name: 'A switch that opens', lesson: 'circuit-breaker', about: 'After 3 failures the switch opens. When time is up, one test call may go through.',
    shapes: {
      order: box(62, 60, 104, 80, 'Order'), pay: box(298, 60, 104, 80, 'Payment'), l1: line(P(114, 60), P(162, 60), { color: 'sub', thick: 2 }), l2: line(P(198, 60), P(246, 60), { color: 'sub', thick: 2 }),
      arm: line(P(162, 60), P(198, 60), { color: 'ink', thick: 4 }), a: dot(162, 60, { color: 'ink', w: 9, h: 9 }), b: dot(198, 60, { color: 'ink', look: 'hollow', w: 9, h: 9 }), state: note(180, 92, 'closed', MID), failed: says(180, 142, '0 failed', { bold: true, ...MID }), timer: bar(180, 176, 180, { color: 'wait', h: 10, ...H }), call: dot(122, 60, H),
    },
    steps: [
      ['then', 'call', 'appear', .2], ['then', 'call', 'go', .6, { to: P(238, 60) }], ['arrive', 'call', 'color', 0, { color: 'fail' }], ['then', 'call', 'go', .6, { to: P(122, 60) }], ['arrive', 'call', 'disappear'], ['with', 'failed', 'count', 0, { amount: 1 }], [['repeat', { back: 1, n: 3 }]],
      [['enough', { of: 'failed', n: 3 }], 'arm', 'turn', .4, { amount: -38 }], ['with', 'arm', 'color', 0, { color: 'fail' }], ['with', 'state', 'words', 0, { words: 'open' }],
      [['pause', { wait: .3 }], 'timer', 'empty', 3, { amount: 0 }], ['with', 'call', 'appear', .2], [['half', { part: .1, of: 'timer' }], 'call', 'go', .3, { to: P(148, 60) }], ['arrive', 'call', 'color', 0, { color: 'fail' }], ['with', 'call', 'go', .3, { to: P(122, 60) }], ['arrive', 'call', 'disappear'],
      ['timeup', 'timer', 'disappear'], ['with', 'arm', 'turn', .3, { amount: -16 }], ['with', 'arm', 'color', 0, { color: 'wait' }], ['with', 'state', 'words', 0, { words: 'half-open' }],
      ['then', 'call', 'appear', .3], ['then', 'call', 'go', .7, { to: P(238, 60) }], ['arrive', 'call', 'color', 0, { color: 'safe' }], ['then', 'call', 'go', .7, { to: P(122, 60) }], ['arrive', 'call', 'disappear'], ['with', 'arm', 'turn', .3, { amount: 0 }], ['with', 'arm', 'color', 0, { color: 'ink' }], ['with', 'state', 'words', 0, { words: 'closed' }], ['with', 'failed', 'words', 0, { words: '0 failed' }],
    ],
  },
  {
    id: 'events', name: 'Add up the events', lesson: 'event-sourcing', about: 'Every change is kept as a card. The count is added up from them.',
    shapes: {
      shop: strip(180, 22, 340, 30, 'In the shop'), ...Object.fromEntries([0, 1, 2, 3].map((i) => [`s${i}`, box(52 + i * 85, 100, 74, 56, '', { color: 'sub', look: 'dashed', thick: 1.3 })])), count: box(180, 184, 340, 64, 'Count now'), sum: says(306, 184, '0', { size: 25, bold: true, ...MID }),
      ...Object.fromEntries(['+10', '−1', '−2', '+1'].map((words, i) => [`e${i}`, tag(180, 22, words, H)])),
    },
    steps: [10, -1, -2, 1].flatMap((n, i): Row[] => [[i ? ['pause', { wait: .4 }] : 'then', `e${i}`, 'appear', .3], ['then', `e${i}`, 'go', .8, { to: P(52 + i * 85, 100) }], ['arrive', `e${i}`, 'look', 0, { look: 'hollow' }], ['with', `e${i}`, 'color', 0, { color: 'ink' }], ['with', `s${i}`, 'look', 0, { look: 'full' }], ['with', 'sum', 'count', .5, { amount: n }]]),
  },
  {
    id: 'race', name: 'The first one wins', lesson: 'event-sourcing', about: 'Two sales want the same place. Change how long one of them takes, and the other one wins.',
    shapes: {
      place: box(180, 52, 130, 64, 'Place 8', { look: 'dashed' }), a: box(70, 196, 110, 60, 'Sale A'), b: box(290, 196, 110, 60, 'Sale B'), one: tag(90, 204, '−1'), two: tag(310, 204, '−1'),
    },
    steps: [
      [['pause', { wait: .4 }], 'one', 'go', 1.2, { to: P(180, 62) }], ['with', 'two', 'go', 1.7, { to: P(180, 62) }],
      [['first', { of: 'one' }], 'one', 'color', 0, { color: 'safe' }], ['with', 'place', 'look', 0, { look: 'full' }], ['with', 'two', 'color', 0, { color: 'fail' }], ['with', 'two', 'go', .8, { to: P(310, 204) }],
      [['first', { of: 'two' }], 'two', 'color', 0, { color: 'safe' }], ['with', 'place', 'look', 0, { look: 'full' }], ['with', 'one', 'color', 0, { color: 'fail' }], ['with', 'one', 'go', .8, { to: P(90, 204) }],
    ],
  },
  {
    id: 'read-list', name: 'A list for reading', lesson: 'cqrs', about: 'A change is saved first. The list for reading learns about it a moment later.',
    shapes: {
      shop: strip(180, 22, 340, 30, 'In the shop'), change: box(66, 110, 112, 96, 'Changes'), updater: box(180, 110, 80, 54, 'Updater'), list: box(294, 110, 112, 96, 'List'), l1: line({ x: 0, y: 0, on: 'change' }, { x: 0, y: 0, on: 'updater' }, { color: 'sub', tip: true }), l2: line({ x: 0, y: 0, on: 'updater' }, { x: 0, y: 0, on: 'list' }, { color: 'sub', tip: true }),
      left: says(20, 118, 'mug: 5'), right: says(249, 118, 'mug: 5'), square: square(22, 190, 'safe', 'tick'), state: says(42, 190, 'the list is up to date'), sale: tag(66, 22, '−1', H), news: tag(66, 142, '−1', H),
    },
    steps: [
      ['then', 'sale', 'appear', .3], ['then', 'sale', 'go', .8, { to: P(66, 142) }], ['arrive', 'sale', 'disappear'], ['with', 'left', 'count', 0, { amount: -1 }], ['with', 'square', 'color', 0, { color: 'wait' }], ['with', 'square', 'sign', 0, { sign: 'dots' }], ['with', 'state', 'words', 0, { words: 'the list is 1 event behind' }],
      [['pause', { wait: .9 }], 'news', 'appear', .2], ['then', 'news', 'go', .8, { to: P(180, 122) }], ['with', 'updater', 'thick', 0, { amount: 3 }], ['then', 'news', 'go', .8, { to: P(294, 142) }], ['arrive', 'news', 'disappear'], ['with', 'updater', 'thick', 0, { amount: 2 }], ['with', 'right', 'count', 0, { amount: -1 }],
      ['with', 'square', 'color', 0, { color: 'safe' }], ['with', 'square', 'sign', 0, { sign: 'tick' }], ['with', 'state', 'words', 0, { words: 'the list is up to date' }], [['pause', { wait: .5 }], 'sale', 'disappear'], [['repeat', { back: 1, n: 2 }]],
    ],
  },
  {
    id: 'trace', name: 'One click, as bars', lesson: 'tracing', about: 'The ID travels along with each call. Every bar shows how long one service took.',
    shapes: {
      shop: box(58, 92, 96, 44, 'Shop'), order: box(180, 92, 96, 44, 'Order'), pay: box(302, 92, 96, 44, 'Payment'), c1: line({ x: 0, y: 0, on: 'shop' }, { x: 0, y: 0, on: 'order' }, { bend: 'curve', color: 'sub', thick: 1.4 }), c2: line({ x: 0, y: 0, on: 'order' }, { x: 0, y: 0, on: 'pay' }, { bend: 'curve', color: 'sub', thick: 1.4 }),
      ...Object.fromEntries(['Shop', 'Order', 'Payment'].map((name, i) => [`n${i}`, note(12, 152 + i * 30, name)])),
      b0: strip(215, 152, 270, 20, '', { color: 'ink', ...H }), b1: strip(238.6, 182, 168.8, 20, '', { color: 'ink', ...H }), b2: strip(266, 212, 67.5, 20, '', { color: 'fail', ...H }), id1: tag(58, 66, 'a7', H), id2: tag(180, 66, 'a7', H),
    },
    steps: [
      ['then', 'b0', 'grow', 4], ['with', 'id1', 'appear', 0], [['half', { part: .1, of: 'b0' }], 'id1', 'follow', .7, { line: 'c1' }], ['arrive', 'id1', 'disappear'], ['with', 'b1', 'grow', 2.5], ['with', 'id2', 'appear', 0], [['half', { part: .15, of: 'b1' }], 'id2', 'follow', .7, { line: 'c2' }], ['arrive', 'id2', 'disappear'], ['with', 'b2', 'grow', 1],
    ],
  },
  {
    id: 'check-in', name: 'I’m still here', lesson: 'service-discovery', about: 'Each check-in fills the time bar again. After a crash, time runs out and the copy leaves the list.',
    shapes: {
      copy: box(180, 42, 180, 60, 'Payment, copy 1', { size: 16 }), registry: box(180, 190, 340, 96, 'Registry', { round: false }), entry: says(25, 196, '10.0.0.1'), life: bar(180, 220, 310, { color: 'safe', h: 9, fill: 1 }), beat: dot(180, 84, { color: 'safe', ...H }),
    },
    steps: [
      ['then', 'beat', 'appear', .1], ['then', 'beat', 'go', .5, { to: P(180, 134) }], ['arrive', 'beat', 'disappear'], ['with', 'life', 'fill', .15], ['then', 'life', 'empty', 1.1, { amount: .55 }], [['repeat', { back: 1, n: 3 }]],
      ['then', 'copy', 'color', 0, { color: 'fail' }], ['with', 'copy', 'thick', 0, { amount: 3 }], ['with', 'copy', 'words', 0, { words: 'Payment: crashed' }], ['with', 'life', 'empty', 1.8, { amount: 0 }], [['half', { part: .4, of: 'life' }], 'life', 'color', 0, { color: 'wait' }], ['timeup', 'entry', 'words', 0, { words: 'off the list' }], ['with', 'entry', 'color', 0, { color: 'sub' }],
    ],
  },
  {
    id: 'turns', name: 'Take turns', lesson: 'service-discovery', about: 'Each call goes to the next copy, so they share the work.',
    shapes: {
      order: box(180, 34, 160, 48, 'Order'), ...Object.fromEntries([0, 1, 2].flatMap((i): [string, Part][] => [[`c${i}`, box(62 + i * 118, 186, 104, 70, `Copy ${i + 1}`)], [`n${i}`, note(20 + i * 118, 202, 'calls: 0')]])), call: dot(180, 68, H),
    },
    steps: [
      ['then', 'call', 'appear', .15], ...[0, 1, 2].flatMap((i): Row[] => [['turn', 'call', 'go', .7, { to: P(62 + i * 118, 142) }], ['arrive', `n${i}`, 'count', 0, { amount: 1 }]]), ['either', 'call', 'color', 0, { color: 'safe' }], [['pause', { wait: .2 }], 'call', 'disappear'], [['repeat', { back: 1, n: 6 }]],
    ],
  },
  {
    id: 'queue', name: 'A line that moves up', lesson: 'message-queue', about: 'Messages wait in a line. When one leaves, the others move up.',
    shapes: {
      queue: box(180, 58, 340, 84, 'Queue', { round: false }), waiting: note(306, 34, '3 waiting', MID), worker: box(180, 190, 190, 84, 'Worker'), bar: bar(180, 220, 166, { h: 7, ...H }), ...Object.fromEntries([1, 2, 3].map((n, i) => [`m${n}`, tag(42 + i * 44, 76, `${n}`, { color: 'wait' })])),
    },
    steps: lineUp(),
  },
  {
    id: 'aside', name: 'Put aside', lesson: 'message-queue', about: 'A message that keeps failing goes to a place of its own. Change how often it fails, and it may work.',
    shapes: {
      queue: box(105, 46, 190, 64, 'Queue', { round: false }), worker: box(105, 190, 190, 84, 'Worker'), bar: bar(105, 220, 166, { h: 7, ...H }), aside: box(290, 190, 120, 84, 'Put aside', { look: 'dashed', round: false }), m: tag(160, 46, '3', { color: 'wait' }),
    },
    steps: [
      [['pause', { wait: .4 }], 'm', 'color', 0, { color: 'move' }], ['with', 'worker', 'color', 0, { color: 'ink' }], ['with', 'm', 'go', .7, { to: P(160, 192) }], ['arrive', 'bar', 'fill', .8], ['full', 'bar', 'disappear'],
      [['fails', { n: 10 }], 'worker', 'color', 0, { color: 'fail' }], ['with', 'm', 'color', 0, { color: 'fail' }], [['pause', { wait: .4 }], 'm', 'go', .6, { to: P(160, 46) }], ['arrive', 'm', 'color', 0, { color: 'wait' }], [['again', { back: 1, n: 3 }]],
      ['tries', 'm', 'color', 0, { color: 'fail' }], ['with', 'worker', 'color', 0, { color: 'ink' }], ['with', 'm', 'go', .9, { to: P(290, 200) }],
      ['works', 'm', 'color', 0, { color: 'safe' }], [['pause', { wait: .6 }], 'm', 'fadeout', .5],
    ],
  },
  {
    id: 'by-key', name: 'Same key, same line', lesson: 'kafka-partitions', about: 'The letter decides which line a message goes to. Change A1 to B1, and it takes the other way.',
    shapes: {
      order: box(56, 95, 92, 160, 'Order'), l0: box(240, 50, 220, 64, '', { round: false }), l1: box(240, 140, 220, 64, '', { round: false }), n0: note(140, 50, 'A', { size: 16, bold: true }), n1: note(140, 140, 'B', { size: 16, bold: true }),
      ...Object.fromEntries(['A1', 'B1', 'A2', 'B2'].map((words, i) => [`m${i}`, tag(56, 112, words, H)])),
    },
    steps: [0, 1, 2, 3].flatMap((i): Row[] => [['either', `m${i}`, 'appear', .3], [['key', { of: `m${i}`, key: 'A' }], `m${i}`, 'go', .9, { to: P(182 + i * 44, 50) }], ['arrive', `m${i}`, 'color', 0, { color: 'wait' }], [['key', { of: `m${i}`, key: 'B' }], `m${i}`, 'go', .9, { to: P(182 + i * 44, 140) }], ['arrive', `m${i}`, 'color', 0, { color: 'wait' }]]),
  },
  {
    id: 'flag', name: 'A flag that remembers', lesson: 'kafka-partitions', about: 'The flag stands at the next message to read. When a worker dies, the next one goes on from there.',
    shapes: {
      lane: box(180, 56, 340, 80, '', { round: false }), ...Object.fromEntries([1, 2, 3, 4].map((n, i) => [`m${n}`, tag(70 + i * 70, 46, `${n}`, { color: 'wait' })])), flag: part('flag', 60, 78, 14, 20, 'ink'), look: frame(70, 46, 42, 36, { color: 'move', round: false }), worker: box(180, 184, 200, 72, 'Worker 1'), beat: dot(262, 166, { color: 'safe', w: 11, h: 11 }), state: note(94, 200, 'reading'),
    },
    steps: [
      ['then', 'look', 'appear', .7], ['with', 'beat', 'blink', 2.4, { amount: 3 }], ['then', 'm1', 'color', 0, { color: 'safe' }], ['with', 'flag', 'shift', .3, { to: P(70, 0) }], ['with', 'look', 'shift', .3, { to: P(70, 0) }], [['pause', { wait: .7 }], 'm2', 'color', 0, { color: 'safe' }], ['with', 'flag', 'shift', .3, { to: P(70, 0) }], ['with', 'look', 'disappear'],
      [['pause', { wait: .3 }], 'worker', 'color', 0, { color: 'fail' }], ['with', 'worker', 'thick', 0, { amount: 3 }], ['with', 'state', 'words', 0, { words: 'silent' }], ['with', 'beat', 'disappear'],
      [['pause', { wait: 1.4 }], 'worker', 'color', 0, { color: 'ink' }], ['with', 'worker', 'thick', 0, { amount: 2 }], ['with', 'worker', 'words', 0, { words: 'Worker 2' }], ['with', 'state', 'words', 0, { words: 'goes on at the flag' }], ['with', 'beat', 'appear', 0],
      [['pause', { wait: .6 }], 'look', 'appear', 0], ['with', 'look', 'go', .3, { to: P(210, 46) }], [['pause', { wait: .6 }], 'm3', 'color', 0, { color: 'safe' }], ['with', 'flag', 'shift', .3, { to: P(70, 0) }], ['with', 'look', 'shift', .3, { to: P(70, 0) }], [['pause', { wait: .7 }], 'm4', 'color', 0, { color: 'safe' }], ['with', 'flag', 'shift', .3, { to: P(60, 0) }], ['with', 'look', 'disappear'], ['with', 'state', 'words', 0, { words: 'free' }],
    ],
  },
  {
    id: 'cache', name: 'Ask the cache first', lesson: 'cache', about: 'The first question goes on to the database. After that, the cache has a copy.',
    shapes: {
      shop: box(52, 116, 84, 200, 'Shop'), cache: box(272, 58, 156, 84, 'Cache'), db: box(272, 172, 156, 88, 'Database', { round: false }), copy: tag(272, 74, 'mug $12', { color: 'safe', look: 'hollow', ...H }), asked: note(208, 190, 'questions: 0'), hits: note(18, 80, '0 fast'), slow: note(18, 104, '0 slow'), ask: tag(122, 58, 'mug', H),
    },
    steps: [
      ['then', 'ask', 'appear', .3], ['then', 'ask', 'go', .5, { to: P(166, 58) }],
      [['new', { of: 'ask' }], 'ask', 'go', .6, { to: P(166, 172) }], ['arrive', 'db', 'thick', .8, { amount: 3 }], ['with', 'asked', 'count', 0, { amount: 1 }], ['then', 'ask', 'color', 0, { color: 'safe' }], ['with', 'db', 'thick', 0, { amount: 2 }], ['with', 'copy', 'appear', 0], ['with', 'ask', 'go', .9, { to: P(122, 104) }], ['arrive', 'slow', 'count', 0, { amount: 1 }],
      [['seen', { of: 'ask' }], 'copy', 'blink', .5, { amount: 1 }], ['with', 'ask', 'color', 0, { color: 'safe' }], [['pause', { wait: .2 }], 'ask', 'go', .5, { to: P(122, 80) }], ['arrive', 'hits', 'count', 0, { amount: 1 }],
      ['either', 'ask', 'disappear'], [['repeat', { back: 1, n: 3 }]],
    ],
  },
  {
    id: 'make-room', name: 'Make room', lesson: 'cache', about: 'The cache is full. The one that nobody asked for the longest has to leave.',
    shapes: {
      cache: box(230, 122, 230, 200, 'Cache, 3 places', { size: 16 }), ...Object.fromEntries([0, 1, 2].map((i) => [`p${i}`, box(230, 88 + i * 46, 150, 34, '', { color: 'sub', look: 'dashed', thick: 1.3 })])), a: tag(230, 88, 'mug $12', { color: 'safe' }), b: tag(230, 134, 'lamp $30', { color: 'safe' }), c: tag(230, 180, 'pen $2', { color: 'safe' }), fresh: tag(56, 134, 'cup $9', H),
    },
    steps: [
      [['pause', { wait: .4 }], 'a', 'blink', .7, { amount: 2 }], [['pause', { wait: .8 }], 'c', 'blink', .7, { amount: 2 }], [['pause', { wait: 1 }], 'fresh', 'appear', .5],
      ...(['a', 'b', 'c'] as const).flatMap((m, i): Row[] => [[['oldest', { of: m }], m, 'color', 0, { color: 'fail' }], [['pause', { wait: .5 }], m, 'fadeout', .5], [['pause', { wait: .4 }], 'fresh', 'go', .8, { to: P(230, 88 + i * 46) }], ['arrive', 'fresh', 'color', 0, { color: 'safe' }]]),
    ],
  },
  {
    id: 'bucket', name: 'A bucket of tokens', lesson: 'rate-limiter', about: 'Every request takes one token. When the bucket is empty, requests are turned away.',
    shapes: {
      customer: box(54, 116, 88, 200, 'Shop'), limiter: box(182, 116, 100, 200, 'Limiter', { size: 15 }), bucket: part('bucket', 182, 140, 38, 124, 'ink', { words: '3' }), api: box(306, 116, 88, 200, 'API'), through: says(306, 116, '0', { size: 30, bold: true, ...MID }), t2: note(306, 144, 'let in', MID), no: note(20, 190, '0 refused'), ask: dot(108, 70, H), token: dot(182, 70, { color: 'ink', w: 20, h: 20, ...H }),
    },
    steps: [
      ['then', 'ask', 'appear', .1], ['then', 'ask', 'go', .3, { to: P(126, 70) }],
      [['enough', { of: 'bucket', n: 1 }], 'bucket', 'count', 0, { amount: -1 }], ['with', 'ask', 'go', .7, { to: P(256, 70) }], ['arrive', 'through', 'count', 0, { amount: 1 }],
      [['room', { of: 'bucket', n: 1 }], 'ask', 'color', 0, { color: 'fail' }], ['with', 'ask', 'go', .4, { to: P(108, 84) }], ['arrive', 'no', 'count', 0, { amount: 1 }],
      ['either', 'ask', 'disappear'], [['repeat', { back: 1, n: 5 }]],
      [['pause', { wait: .5 }], 'token', 'appear', 0], ['with', 'token', 'go', .7, { to: P(182, 186) }], ['arrive', 'token', 'disappear'], ['with', 'bucket', 'count', 0, { amount: 1 }], [['repeat', { back: 1, n: 2 }]],
    ],
  },
  {
    id: 'split-work', name: 'Split the work', lesson: 'mapreduce', about: 'Three workers do one part each. The last step waits for all of them.',
    shapes: {
      master: box(180, 30, 340, 44, 'Master'), ...Object.fromEntries([0, 1, 2].flatMap((i): [string, Part][] => [[`w${i}`, box(62 + i * 118, 124, 104, 64, `W${i + 1}`)], [`b${i}`, bar(62 + i * 118, 140, 84, { color: 'move', h: 7, ...H })], [`m${i}`, tag(150 + i * 60, 30, `${i}`, H)], [`r${i}`, tag(62 + i * 118, 124, `${i}`, { color: 'safe', ...H })]])),
      reduce: box(180, 230, 220, 60, 'Reduce'), sum: bar(180, 248, 196, { h: 7, ...H }), done: square(268, 222, 'safe', 'tick', H),
    },
    steps: [
      ...[0, 1, 2].map((i): Row => [i ? 'with' : 'then', `m${i}`, 'appear', .3]), ...[0, 1, 2].map((i): Row => [i ? 'with' : 'then', `m${i}`, 'go', .7, { to: P(62 + i * 118, 124) }]), ...[0, 1, 2].map((i): Row => [i ? 'with' : 'then', `m${i}`, 'disappear']),
      ...[0, 1, 2].map((i): Row => ['with', `b${i}`, 'fill', [1, 2.2, 1.5][i]]), ...[0, 1, 2].flatMap((i): Row[] => [[['full', { of: `b${i}` }], `b${i}`, 'disappear'], ['with', `r${i}`, 'appear', 0]]),
      ...[0, 1, 2].map((i): Row => [i ? 'with' : ['pause', { wait: .3 }], `r${i}`, 'go', .8, { to: P(140 + i * 40, 222) }]), [['pause', { wait: .2 }], 'sum', 'fill', 1], [['full', { of: 'sum' }], 'sum', 'disappear'], ['with', 'done', 'appear', 0],
    ],
  },
  {
    id: 'three-copies', name: 'Three copies', lesson: 'gfs', about: 'The data goes from server to server and waits in memory. Then one word saves it everywhere.',
    shapes: {
      client: box(180, 32, 340, 48, 'Client'), ...Object.fromEntries([0, 1, 2].flatMap((i): [string, Part][] => [[`s${i}`, box(62 + i * 118, 186, 104, 84, `Server ${i + 1}`, { size: 15 })], [`c${i}`, square(38 + i * 118, 204, 'wait', undefined, { w: 26, h: 24, ...H })]])),
      data: tag(62, 74, 'data', H), write: tag(62, 74, 'write', { look: 'hollow', ...H }), t1: tag(62, 128, 'write', { look: 'hollow', ...H }), t2: tag(62, 128, 'write', { look: 'hollow', ...H }), ok: tag(62, 128, 'done', { look: 'hollow', color: 'safe', ...H }), done: square(326, 32, 'safe', 'tick', H),
    },
    steps: [
      ['then', 'data', 'appear', .3], ['then', 'data', 'go', .8, { to: P(62, 128) }], ['arrive', 'c0', 'appear', 0], ['then', 'data', 'go', .7, { to: P(180, 128) }], ['arrive', 'c1', 'appear', 0], ['then', 'data', 'go', .7, { to: P(298, 128) }], ['arrive', 'c2', 'appear', 0], ['with', 'data', 'disappear'],
      [['pause', { wait: .6 }], 'write', 'appear', .2], ['then', 'write', 'go', .7, { to: P(62, 128) }], ['arrive', 'c0', 'color', 0, { color: 'safe' }], ['with', 'write', 'disappear'], ['with', 't1', 'appear', 0], ['with', 't2', 'appear', 0], ['with', 't1', 'go', .7, { to: P(180, 128) }], ['with', 't2', 'go', 1.1, { to: P(298, 128) }],
      [['arrive', { of: 't1' }], 'c1', 'color', 0, { color: 'safe' }], ['with', 't1', 'disappear'], [['arrive', { of: 't2' }], 'c2', 'color', 0, { color: 'safe' }], ['with', 't2', 'disappear'], [['pause', { wait: .4 }], 'ok', 'appear', .2], ['then', 'ok', 'go', .7, { to: P(62, 74) }], ['arrive', 'ok', 'disappear'], ['with', 'done', 'appear', 0],
    ],
  },
  {
    id: 'lock', name: 'Wait for the lock', lesson: 'transactions', about: 'A holds the lock, so B has to wait until A is finished.',
    shapes: {
      table: box(180, 50, 340, 84, 'Table'), row: tag(56, 68, 'mug 5', { color: 'safe' }), lock: note(98, 68, 'locked by A', { color: 'ink', bold: true, ...H }), lock2: note(98, 68, 'locked by B', { color: 'ink', bold: true, ...H }), a: box(92, 204, 164, 72, 'A'), b: box(268, 204, 164, 72, 'B'), as: note(24, 220, 'running'), bs: note(200, 220, 'running'),
      ask1: tag(92, 148, 'lock', H), ask2: tag(268, 148, 'lock', H), ok: square(150, 204, 'safe', 'tick', H), ok2: square(326, 204, 'safe', 'tick', H),
    },
    steps: [
      ['then', 'ask1', 'appear', .3], ['then', 'ask1', 'go', .6, { to: P(92, 108) }], ['arrive', 'ask1', 'disappear'], ['with', 'lock', 'appear', 0], ['then', 'ask2', 'appear', .3], ['then', 'ask2', 'go', .6, { to: P(268, 108) }], ['arrive', 'ask2', 'color', 0, { color: 'wait' }], ['with', 'bs', 'words', 0, { words: 'waits' }], ['with', 'bs', 'color', 0, { color: 'wait' }],
      [['pause', { wait: .8 }], 'row', 'words', 0, { words: 'mug 4' }], ['with', 'row', 'color', 0, { color: 'wait' }], [['pause', { wait: 1 }], 'as', 'words', 0, { words: 'committed' }], ['with', 'ok', 'appear', 0], ['with', 'row', 'color', 0, { color: 'safe' }], ['with', 'lock', 'disappear'],
      [['pause', { wait: .4 }], 'ask2', 'color', 0, { color: 'move' }], ['with', 'ask2', 'disappear'], ['with', 'lock2', 'appear', 0], ['with', 'bs', 'words', 0, { words: 'running' }], ['with', 'bs', 'color', 0, { color: 'sub' }],
      [['pause', { wait: .8 }], 'row', 'words', 0, { words: 'mug 3' }], ['with', 'row', 'color', 0, { color: 'wait' }], [['pause', { wait: .8 }], 'bs', 'words', 0, { words: 'committed' }], ['with', 'ok2', 'appear', 0], ['with', 'row', 'color', 0, { color: 'safe' }], ['with', 'lock2', 'disappear'],
    ],
  },
  {
    id: 'circle', name: 'Both wait forever', lesson: 'transactions', about: 'A and B wait for each other. The database stops one of them, and the other one goes on.',
    shapes: {
      table: box(180, 54, 340, 92, 'Table'), mug: tag(92, 70, 'mug', { color: 'safe' }), pen: tag(268, 70, 'pen', { color: 'safe' }), a: box(92, 206, 164, 72, 'A'), b: box(268, 206, 164, 72, 'B'), as: note(24, 222, 'running'), bs: note(200, 222, 'running'),
      holdA: line({ x: 0, y: 0, on: 'a' }, { x: 0, y: 0, on: 'mug' }, { color: 'safe', ...H }), holdB: line({ x: 0, y: 0, on: 'b' }, { x: 0, y: 0, on: 'pen' }, { color: 'safe', ...H }), wantA: line(P(110, 168), P(248, 86), { color: 'wait', look: 'dashed', tip: true, ...H }), wantB: line(P(250, 168), P(112, 86), { color: 'wait', look: 'dashed', tip: true, ...H }), ok: square(150, 206, 'safe', 'tick', H), no: square(326, 206, 'fail', 'cross', H),
    },
    steps: [
      ['then', 'holdA', 'grow', .6], ['then', 'holdB', 'grow', .6], [['pause', { wait: .4 }], 'wantA', 'grow', .7], ['with', 'as', 'words', 0, { words: 'waits for B' }], ['with', 'as', 'color', 0, { color: 'wait' }], [['pause', { wait: .4 }], 'wantB', 'grow', .7], ['with', 'bs', 'words', 0, { words: 'waits for A' }], ['with', 'bs', 'color', 0, { color: 'wait' }],
      [['pause', { wait: 1.5 }], 'b', 'color', 0, { color: 'fail' }], ['with', 'no', 'appear', 0], ['with', 'bs', 'words', 0, { words: 'stopped' }], ['with', 'bs', 'color', 0, { color: 'fail' }], ['with', 'wantB', 'disappear'], ['with', 'holdB', 'disappear'],
      [['pause', { wait: .6 }], 'wantA', 'look', 0, { look: 'full' }], ['with', 'wantA', 'color', 0, { color: 'safe' }], ['with', 'as', 'words', 0, { words: 'running' }], ['with', 'as', 'color', 0, { color: 'sub' }], [['pause', { wait: 1 }], 'as', 'words', 0, { words: 'committed' }], ['with', 'ok', 'appear', 0], ['with', 'holdA', 'disappear'], ['with', 'wantA', 'disappear'],
    ],
  },
  {
    id: 'page-splits', name: 'A full page splits', lesson: 'database-index', about: 'There’s no room for one more value. So the page becomes two, and the page above gets a sign for the new one.',
    shapes: {
      root: box(180, 34, 150, 44, '', { round: false }), s1: tag(140, 34, '20'), l1: line({ x: 0, y: 0, on: 'root' }, { x: 0, y: 0, on: 'left' }, { color: 'sub' }), l2: line({ x: 0, y: 0, on: 'root' }, { x: 0, y: 0, on: 'right' }, { color: 'sub', ...H }),
      left: box(180, 138, 200, 48, '', { round: false }), right: box(262, 138, 136, 48, '', { round: false, ...H }), ...Object.fromEntries([22, 31, 40, 47].map((n, i) => [`v${n}`, tag(108 + i * 48, 138, `${n}`, { color: 'soft' })])), fresh: tag(180, 218, '35', H), sign: tag(238, 138, '40', H),
    },
    steps: [
      ['then', 'fresh', 'appear', .4], ['then', 'fresh', 'go', .7, { to: P(180, 180) }], ['arrive', 'left', 'color', 0, { color: 'wait' }], ['with', 'left', 'thick', 0, { amount: 3 }],
      [['pause', { wait: .8 }], 'left', 'size', .8, { w: 136, h: 48 }], ['with', 'left', 'shift', .8, { to: P(-82, 0) }], ['with', 'right', 'fadein', .8], ['with', 'l2', 'fadein', .8], ['with', 'v22', 'go', .8, { to: P(56, 138) }], ['with', 'v31', 'go', .8, { to: P(98, 138) }], ['with', 'v40', 'go', .8, { to: P(238, 138) }], ['with', 'v47', 'go', .8, { to: P(286, 138) }],
      ['then', 'left', 'color', 0, { color: 'ink' }], ['with', 'left', 'thick', 0, { amount: 2 }], ['with', 'fresh', 'go', .7, { to: P(140, 138) }], ['arrive', 'fresh', 'color', 0, { color: 'safe' }],
      [['pause', { wait: .4 }], 'sign', 'appear', .2], ['then', 'sign', 'go', .8, { to: P(220, 34) }], ['arrive', 'sign', 'color', 0, { color: 'safe' }],
    ],
  },
  {
    id: 'pool', name: 'Lend and give back', lesson: 'connection-pool', about: 'Two connections for three requests. The third one waits until somebody gives one back.',
    shapes: {
      app: box(66, 122, 112, 220, 'Requests', { size: 15 }), pool: box(206, 122, 132, 220, 'Pool'), db: part('sign', 326, 122, 40, 40, 'ink', { sign: 'database' }), free: note(152, 60, '2 free'), c1: strip(206, 110, 112, 40, '', { color: 'safe', look: 'hollow' }), c2: strip(206, 170, 112, 40, '', { color: 'safe', look: 'hollow' }),
      l1: line(P(264, 110), P(306, 118), { ...H }), l2: line(P(264, 170), P(306, 130), { ...H }), a: tag(66, 84, 'A'), b: tag(66, 134, 'B'), c: tag(66, 184, 'C'),
    },
    steps: [
      [['pause', { wait: .3 }], 'a', 'go', .7, { to: P(206, 110) }], ['arrive', 'free', 'count', 0, { amount: -1 }], ['with', 'c1', 'color', 0, { color: 'move' }], ['with', 'l1', 'grow', .3],
      ['then', 'b', 'go', .7, { to: P(206, 170) }], ['arrive', 'free', 'count', 0, { amount: -1 }], ['with', 'c2', 'color', 0, { color: 'move' }], ['with', 'l2', 'grow', .3],
      [['room', { of: 'free', n: 1 }], 'c', 'color', 0, { color: 'wait' }], ['either', 'l1', 'blink', 1.2, { amount: 3 }],
      [['pause', { wait: 1.5 }], 'a', 'color', 0, { color: 'safe' }], ['with', 'a', 'go', .7, { to: P(66, 84) }], ['with', 'l1', 'disappear'], ['with', 'c1', 'color', 0, { color: 'safe' }], ['with', 'free', 'count', 0, { amount: 1 }],
      [['pause', { wait: .3 }], 'c', 'color', 0, { color: 'move' }], ['with', 'c', 'go', .7, { to: P(206, 110) }], ['arrive', 'free', 'count', 0, { amount: -1 }], ['with', 'c1', 'color', 0, { color: 'move' }], ['with', 'l1', 'grow', .3],
    ],
  },
  {
    id: 'behind', name: 'The copy is behind', lesson: 'read-replicas', about: 'A change is saved on the primary. Until it reaches the replica, a reader still sees the old version.',
    shapes: {
      primary: box(92, 126, 164, 76, 'Primary'), replica: box(268, 126, 164, 76, 'Replica'), p: note(24, 142, '4 comments'), r: note(200, 142, '4 comments'), write: tag(92, 24, 'comment 5', H), way: line(P(92, 188), P(268, 188), { color: 'sub', look: 'dashed', tip: true }), copy: tag(112, 188, '5', H), read: tag(268, 24, 'show me', H), answer: tag(268, 60, '4 comments', { color: 'wait', ...H }),
    },
    steps: [
      ['then', 'write', 'appear', .3], ['then', 'write', 'go', .6, { to: P(92, 74) }], ['arrive', 'write', 'disappear'], ['with', 'p', 'count', 0, { amount: 1 }], ['with', 'p', 'color', 0, { color: 'safe' }],
      [['pause', { wait: .2 }], 'copy', 'appear', .1], ['then', 'copy', 'go', 3.4, { to: P(248, 188) }], ['with', 'read', 'appear', .2], [['half', { part: .1, of: 'copy' }], 'read', 'go', .6, { to: P(268, 74) }], ['arrive', 'read', 'disappear'], ['with', 'answer', 'appear', 0], ['with', 'answer', 'go', .7, { to: P(268, 24) }],
      [['arrive', { of: 'copy' }], 'copy', 'disappear'], ['with', 'r', 'count', 0, { amount: 1 }], ['with', 'r', 'color', 0, { color: 'safe' }], ['with', 'answer', 'disappear'], [['pause', { wait: .4 }], 'read', 'appear', .2], ['then', 'read', 'go', .5, { to: P(268, 74) }], ['arrive', 'read', 'disappear'], ['with', 'answer', 'appear', 0], ['with', 'answer', 'words', 0, { words: '5 comments' }], ['with', 'answer', 'color', 0, { color: 'safe' }], ['with', 'answer', 'go', .7, { to: P(268, 24) }],
    ],
  },
  {
    id: 'next-on-ring', name: 'Next server on the ring', lesson: 'splitting-data', about: 'Each user belongs to the next server, clockwise. When server B dies, its users just go on to the next one.',
    shapes: {
      ring: part('ring', 180, 124, 180, 180, 'sub', { thick: 3 }), a: square(180, 34, 'ink'), b: square(258, 169, 'ink'), c: square(102, 169, 'ink'), an: says(180, 60, 'A', { bold: true, ...MID }), bn: says(232, 156, 'B', { bold: true, ...MID }), cn: says(128, 156, 'C', { bold: true, ...MID }),
      u1: dot(225, 46, { w: 16, h: 16, ...H }), u2: dot(180, 214, { w: 16, h: 16, ...H }), u3: dot(269, 111, { w: 16, h: 16, ...H }), state: note(180, 124, '3 servers', MID),
    },
    steps: [
      ['then', 'u1', 'appear', .3], ['then', 'u1', 'round', .9, { line: 'ring' }], ['arrive', 'u1', 'color', 0, { color: 'safe' }], ['then', 'u2', 'appear', .3], ['then', 'u2', 'round', .9, { line: 'ring' }], ['arrive', 'u2', 'color', 0, { color: 'safe' }],
      [['pause', { wait: .7 }], 'b', 'color', 0, { color: 'fail' }], ['with', 'state', 'words', 0, { words: 'B is dead' }], ['with', 'state', 'color', 0, { color: 'fail' }], ['with', 'bn', 'color', 0, { color: 'fail' }], [['pause', { wait: .6 }], 'b', 'disappear'], ['with', 'u1', 'color', 0, { color: 'wait' }],
      [['pause', { wait: .4 }], 'u1', 'round', 1.2, { line: 'ring' }], ['arrive', 'u1', 'color', 0, { color: 'safe' }], [['pause', { wait: .4 }], 'u3', 'appear', .3], ['then', 'u3', 'round', 1.4, { line: 'ring' }], ['arrive', 'u3', 'color', 0, { color: 'safe' }], ['with', 'state', 'words', 0, { words: 'C has all 3 users' }],
    ],
  },
  {
    id: 'cut', name: 'The network breaks', lesson: 'cap', about: 'Two servers can’t talk to each other. One gets a change, and the other one doesn’t know it.',
    shapes: {
      a: box(76, 124, 132, 84, 'Berlin'), b: box(284, 124, 132, 84, 'Tokyo'), av: note(24, 140, 'price $12'), bv: note(232, 140, 'price $12'), net: line({ x: 0, y: 0, on: 'a' }, { x: 0, y: 0, on: 'b' }, { color: 'sub' }), write: tag(76, 26, 'price $15', H), copy: tag(118, 124, '$15', H), lost: sign(180, 124, 'cross', 'fail', H), square: square(24, 214, 'safe', 'tick'), state: says(44, 214, 'both say the same'),
    },
    steps: [
      [['pause', { wait: .4 }], 'net', 'color', 0, { color: 'fail' }], ['with', 'net', 'look', 0, { look: 'dashed' }], [['pause', { wait: .4 }], 'write', 'appear', .3], ['then', 'write', 'go', .6, { to: P(76, 68) }], ['arrive', 'write', 'disappear'], ['with', 'av', 'words', 0, { words: 'price $15' }],
      ['with', 'square', 'color', 0, { color: 'wait' }], ['with', 'square', 'sign', 0, { sign: 'dots' }], ['with', 'state', 'words', 0, { words: 'Tokyo still has the old price' }], [['pause', { wait: .3 }], 'copy', 'appear', 0], ['with', 'copy', 'go', 1.4, { to: P(242, 124) }], [['half', { part: .5 }], 'copy', 'disappear'], ['with', 'lost', 'appear', 0], ['then', 'lost', 'fadeout', 1],
      [['pause', { wait: 1.4 }], 'net', 'color', 0, { color: 'sub' }], ['with', 'net', 'look', 0, { look: 'full' }], [['pause', { wait: .4 }], 'copy', 'appear', 0], ['with', 'copy', 'go', 1.2, { to: P(242, 124) }], ['arrive', 'copy', 'disappear'], ['with', 'bv', 'words', 0, { words: 'price $15' }], ['with', 'square', 'color', 0, { color: 'safe' }], ['with', 'square', 'sign', 0, { sign: 'tick' }], ['with', 'state', 'words', 0, { words: 'both say the same again' }],
    ],
  },
  {
    id: 'to-everybody', name: 'Copy to everybody', lesson: 'news-feed', about: 'One post is copied into the list of each follower. So opening the app is fast later.',
    shapes: {
      post: box(180, 34, 200, 48, 'Mia writes a post', { size: 15 }), written: note(180, 78, '0 copies written', MID), ...Object.fromEntries(['Tom', 'Eva', 'Ben'].flatMap((name, i): [string, Part][] => [[`f${i}`, box(62 + i * 118, 180, 104, 116, name, { size: 15 })], [`o${i}`, strip(62 + i * 118, 214, 88, 20, '')], [`c${i}`, strip(180, 34, 88, 20, 'Mia', { color: 'move', bold: true, ...H })]])),
    },
    steps: [
      ...[0, 1, 2].map((i): Row => [i ? 'with' : 'then', `c${i}`, 'appear', .3]), ...[0, 1, 2].map((i): Row => [i ? 'with' : 'then', `c${i}`, 'go', [.8, 1.1, 1.4][i], { to: P(62 + i * 118, 186) }]),
      ...[0, 1, 2].flatMap((i): Row[] => [[['arrive', { of: `c${i}` }], `c${i}`, 'color', 0, { color: 'safe' }], ['with', 'written', 'count', 0, { amount: 1 }]]),
    ],
  },
  {
    id: 'open-line', name: 'A line that stays open', lesson: 'live-updates', about: 'The browser opens the line once. After that, the server can send whenever something is new.',
    shapes: {
      browser: box(70, 110, 120, 170, 'Browser'), server: box(290, 110, 120, 170, 'Server'), line: line(P(134, 84), P(226, 84), { color: 'safe', thick: 4, ...H }), hello: tag(96, 84, 'open', H), ...Object.fromEntries([1, 2, 3].flatMap((n): [string, Part][] => [[`m${n}`, tag(276, 84, `${n}`, H)]])), state: note(180, 218, 'no connection', MID),
    },
    steps: [
      ['then', 'hello', 'appear', .3], ['then', 'hello', 'go', .7, { to: P(264, 84) }], ['with', 'line', 'grow', .7], ['arrive', 'hello', 'fadeout', .4], ['with', 'state', 'words', 0, { words: 'the line stays open' }], ['with', 'state', 'color', 0, { color: 'safe' }],
      ...[1, 2, 3].flatMap((n): Row[] => [[['pause', { wait: [.7, .3, 1.1][n - 1] }], `m${n}`, 'appear', .2], ['then', `m${n}`, 'go', .7, { to: P(96, 84) }], ['then', `m${n}`, 'go', .4, { to: P(36 + (n - 1) * 34, 150) }], ['arrive', `m${n}`, 'color', 0, { color: 'safe' }]]),
    ],
  },
  {
    id: 'random-wait', name: 'Everybody waits differently', lesson: 'retry-storm', about: 'Four users get no answer at the same moment. Each one waits for a random time, so they don’t come back all at once.',
    shapes: {
      server: box(292, 124, 116, 208, 'Server'), state: note(244, 60, 'down', { color: 'fail', bold: true }), ...Object.fromEntries([0, 1, 2, 3].flatMap((i): [string, Part][] => [[`w${i}`, line(P(36, 52 + i * 48), P(232, 52 + i * 48), { color: 'soft' })], [`u${i}`, dot(26, 52 + i * 48, { w: 18, h: 18 })]])),
    },
    steps: [
      ...[0, 1, 2, 3].map((i): Row => [i ? 'with' : ['pause', { wait: .3 }], `u${i}`, 'go', .7, { to: P(222, 52 + i * 48) }]), ...[0, 1, 2, 3].map((i): Row => [i ? 'with' : 'then', `u${i}`, 'color', 0, { color: 'fail' }]), ...[0, 1, 2, 3].map((i): Row => ['with', `u${i}`, 'go', .7, { to: P(26, 52 + i * 48) }]),
      ...[0, 1, 2, 3].map((i): Row => [i ? 'with' : 'then', `u${i}`, 'color', 0, { color: 'wait' }]), ['with', 'state', 'words', 0, { words: 'works again' }], ['with', 'state', 'color', 0, { color: 'safe' }],
      ...[0, 1, 2, 3].flatMap((i): Row[] => [[['random', { wait: 3 }], `u${i}`, 'go', .7, { to: P(292, 100 + i * 34) }], ['with', `u${i}`, 'color', 0, { color: 'move' }], [['arrive', { of: `u${i}` }], `u${i}`, 'color', 0, { color: 'safe' }]]),
    ],
  },
  {
    id: 'canary', name: 'A few try it first', lesson: 'releases', about: 'Only one in four requests goes to the new version. If it has a bug, most people never see it.',
    shapes: {
      balancer: box(64, 116, 108, 200, 'Load balancer', { size: 14 }), old: box(270, 62, 160, 92, 'Version 1'), next: box(270, 170, 160, 92, 'Version 2', { color: 'move' }), n1: note(202, 80, 'requests: 0'), n2: note(202, 188, 'requests: 0'), r: dot(64, 116, H),
    },
    steps: [
      ['then', 'r', 'appear', .1], [['share', { n: 4 }], 'r', 'go', .5, { to: P(180, 170) }], ['arrive', 'n2', 'count', 0, { amount: 1 }], ['rest', 'r', 'go', .5, { to: P(180, 62) }], ['arrive', 'n1', 'count', 0, { amount: 1 }], ['either', 'r', 'disappear'], [['repeat', { back: 1, n: 12 }]],
    ],
  },
  {
    id: 'code-for-token', name: 'Swap a code for a token', lesson: 'oauth', about: 'The app first gets a code that works only once. It swaps it for a token, and the token opens the calendar.',
    shapes: {
      app: box(180, 44, 340, 68, 'App'), login: box(92, 196, 164, 72, 'Login server', { size: 15 }), api: box(268, 196, 164, 72, 'Calendar', { size: 15 }), code: tag(60, 212, 'code', H), token: tag(124, 212, 'token', { sign: 'key', color: 'safe', ...H }), data: tag(268, 212, 'calendar', { color: 'safe', ...H }), done: square(326, 32, 'safe', 'tick', H),
    },
    steps: [
      ['then', 'code', 'appear', .3], ['then', 'code', 'go', .8, { to: P(60, 58) }], [['pause', { wait: .6 }], 'code', 'go', .8, { to: P(60, 146) }], ['arrive', 'code', 'disappear'], [['pause', { wait: .4 }], 'token', 'appear', .3], ['then', 'token', 'go', .9, { to: P(140, 58) }],
      [['pause', { wait: .7 }], 'token', 'go', .9, { to: P(268, 146) }], ['arrive', 'api', 'thick', 0, { amount: 3 }], ['with', 'api', 'color', 0, { color: 'safe' }], [['pause', { wait: .4 }], 'data', 'appear', .3], ['with', 'token', 'fadeout', .3], ['then', 'data', 'go', .9, { to: P(268, 58) }], ['with', 'api', 'thick', 0, { amount: 2 }], ['with', 'api', 'color', 0, { color: 'ink' }], ['arrive', 'done', 'appear', 0],
    ],
  },
];

/** Makes the shapes and steps of a group, with names of their own, moved to a free place on the board. */
export function unpack(r: Ready, dx = 0, dy = 0): Pick<Board, 'shapes' | 'steps' | 'groups'> {
  const group = newId(), ids = Object.fromEntries(Object.keys(r.shapes).map((k) => [k, newId()])), rows = r.steps.map(() => newId());
  const id = (k: string) => {
    if (!ids[k]) throw new Error(`${r.id}: no shape “${k}”`);
    return ids[k];
  };
  const move = (p: Place): Place => (p.on ? { ...p, on: id(p.on) } : { x: p.x + dx, y: p.y + dy });
  return {
    groups: { [group]: r.name },
    shapes: Object.entries(r.shapes).map(([k, s]) => ({ ...s, id: id(k), group, x: s.x + dx, y: s.y + dy, ...(s.from ? { from: move(s.from) } : {}), ...(s.to ? { to: move(s.to) } : {}) })),
    steps: r.steps.map((row, i): Step => {
      const [name, set] = typeof row[0] === 'string' ? [row[0], {} as RowRule] : row[0], { back, of, ...rule } = set;
      const base = { id: rows[i], rule: name, group, ...rule, ...(of ? { of: id(of) } : {}) };
      if (row.length === 1) return { ...base, shape: '', move: 'appear', secs: 0, back: rows[back! - 1] };
      const [, shape, moveId, secs = 0, more = {}] = row;
      return { ...base, shape: id(shape), move: moveId, secs, ...more, ...(more.to && moveId !== 'shift' ? { to: move(more.to) } : {}), ...(more.line ? { line: id(more.line) } : {}) };
    }),
  };
}
