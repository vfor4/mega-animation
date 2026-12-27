import type { Executed, Plan, Run, Statement, Value, Version, Who } from './database';

/** What the last row of the timeline shows. */
export interface Track { label: string; value(run: Run, s: number): Value; bad?(v: Value): boolean; plain?: boolean }
type Step = (from: number, s: string) => void;
/** What a case needs to tell its story: the statements of A and B, and which variant it is. */
interface Told { a: Executed[]; b: Executed[]; fixed: boolean; way: string }

export interface Case {
  /** The table. A row without a value comes later. */
  table: string;
  rows: { name: string; v: Value | null }[];
  names: Record<Who, string>;
  track: Track;
  transactions(way: string): Plan[];
  tell(step: Step, told: Told): void;
}

const read = (column: string, at: number, more: Partial<Statement> = {}): Statement => ({ kind: 'read', at, row: 0, long: `SELECT ${column}`, short: `SELECT ${column}`, ...more });
const commit = (at: number): Statement => ({ kind: 'commit', at, long: 'COMMIT', short: 'COMMIT' });
const sum = (values: Value[]) => (values as number[]).reduce((a, b) => a + b, 0);
const committed = (row: Version[], s: number) => row.findLast((v) => v.c <= s)!.v;
const valid = (row: Version[], s: number) => row.findLast((v) => v.c <= s && v.dead > s)!.v;

const together: Track = { label: 'Together', value: (run, s) => sum(run.rows.map((r) => valid(r, s))) };

const basic: Case = {
  table: 'accounts',
  rows: [{ name: 'Ann', v: 100 }, { name: 'Bob', v: 50 }],
  names: { A: 'sends $20', B: 'looks at both' },
  track: together,
  transactions: (way) => [
    {
      who: 'A',
      statements: [
        { kind: 'write', at: 3.6, row: 0, set: () => 80, long: 'UPDATE Ann = 80', short: 'Ann = 80' },
        ...(way === 'ok'
          ? [{ kind: 'write', at: 9.6, row: 1, set: () => 70, long: 'UPDATE Bob = 70', short: 'Bob = 70' } as const, commit(12)]
          : [{ kind: 'crash', at: 9.6, long: 'program crashes', short: 'crashes' } as const]),
      ],
    },
    { who: 'B', statements: [{ kind: 'count', at: 6.8, sum, long: 'SELECT Ann + Bob', short: 'Ann + Bob' }, commit(8.2)] },
  ],
  tell(step, { a, b, way }) {
    step(0, 'Ann sends Bob $20. That’s two changes: Ann has $20 less, and Bob has $20 more. Both must happen, or neither of them.');
    step(a[0].t0 - .3, 'Transaction A changes Ann’s row. The database doesn’t overwrite the old version. It puts a new one next to it.');
    step(b[0].t0 - .3, 'B looks at the accounts just now. It still sees the old versions, because A hasn’t committed yet. So no money is missing.');
    step(a[1].t0 - .3, way === 'ok'
      ? 'Then Bob’s row changes too. With COMMIT, both new versions become valid at the same moment, and everyone sees them.'
      : 'Now the program crashes before the second change. Without a COMMIT, the new version is thrown away. Ann still has her $100.');
  },
};

const price: Track = { label: 'Price', value: (run, s) => committed(run.rows[0], s) };

const dirty: Case = {
  table: 'products',
  rows: [{ name: 'mug', v: 8 }],
  names: { A: 'owner', B: 'customer' },
  track: price,
  transactions: () => [
    { who: 'A', statements: [{ kind: 'write', at: 3, row: 0, set: () => 2, long: 'UPDATE price = 2', short: 'price = 2' }, { kind: 'rollback', at: 9.6, long: 'ROLLBACK', short: 'ROLLBACK' }] },
    { who: 'B', statements: [read('price', 6), commit(12.4)] },
  ],
  tell(step, { a, b, way }) {
    if (way === 'ru') {
      step(0, 'This can’t happen in PostgreSQL, even if you ask for this level. But other databases, like MySQL, do allow it.');
      step(a[0].t0 - .3, 'The owner, A, wants to change the price to $12, but types $2. It isn’t committed yet, but B can already see it.');
      step(b[0].t0 - .3, 'B, a customer, reads the price and gets $2.');
      step(a[1].t0 - .3, 'A sees the mistake and rolls back. The $2 was never valid, but B has already used it. That’s a dirty read.');
      return;
    }
    step(0, 'A mug costs $8. The owner, A, wants to change it to $12, but makes a mistake and types $2.');
    step(a[0].t0 + .7, 'The new version is there, but not committed. A sees it, and B doesn’t.');
    step(b[0].t0 - .3, 'B, a customer, reads the price and gets $8. What isn’t committed is invisible to everyone else.');
    step(a[1].t0 - .3, `A sees the mistake and rolls back. The $2 is thrown away, and nobody ever saw it. ${way === 'rc' ? 'In PostgreSQL, that’s true at every level.' : 'The default level already protects you here.'}`);
  },
};

const row: Case = {
  table: 'products',
  rows: [{ name: 'mug', v: 8 }],
  names: { A: 'owner', B: 'invoice' },
  track: price,
  transactions: () => [
    { who: 'A', statements: [{ kind: 'write', at: 5, row: 0, set: () => 10, long: 'UPDATE price = 10', short: 'price = 10' }, commit(7)] },
    { who: 'B', statements: [read('price', 2), read('price', 10), commit(13.4)] },
  ],
  tell(step, { a, b, fixed, way }) {
    if (fixed) {
      step(0, 'B makes an invoice, and reads the price: $8. With this first query it gets a snapshot, a fixed picture of the whole database.');
      step(a[0].t0 - .3, 'A changes the price to $10 and commits. Everyone who starts now sees $10. The old version stays, because B still needs it.');
      step(b[1].t0 - .3, 'B reads the price again, for the total, and still gets $8. Its snapshot hasn’t changed.');
      step(b[2].t0 - .9, `One invoice, one price. ${way === 's' ? 'In this case, Serializable does the same as Repeatable Read.' : 'Only B’s next transaction will see the $10.'}`);
      return;
    }
    step(0, 'B makes an invoice. First it reads the price of the mug, to print it: $8.');
    step(a[0].t0 - .3, 'Now A changes the price to $10 and commits. B’s transaction is still running.');
    step(b[1].t0 - .3, 'B reads the price again, for the total. At this level, every statement sees what’s committed right now. So it gets $10.');
    step(b[2].t0 - .9, 'One invoice, two prices. The same question got two answers in one transaction. That’s a non-repeatable read.');
  },
};

const phantom: Case = {
  table: 'orders today',
  rows: [{ name: 'order 71', v: 20 }, { name: 'order 72', v: 35 }, { name: 'order 73', v: null }],
  names: { A: 'new order', B: 'report' },
  track: { label: 'Orders', value: (run, s) => run.rows.filter((r) => r.some((v) => v.c <= s)).length, plain: true },
  transactions: () => [
    { who: 'A', statements: [{ kind: 'insert', at: 5, row: 2, value: 12, long: 'INSERT order 73', short: 'INSERT 73' }, commit(7)] },
    {
      who: 'B',
      statements: [
        { kind: 'count', at: 2, sum: (values) => values.length, plain: true, long: 'SELECT count(*)', short: 'count(*)' },
        { kind: 'count', at: 10, sum, long: 'SELECT sum(total)', short: 'sum(total)' },
        commit(13.4),
      ],
    },
  ],
  tell(step, { a, b, fixed, way }) {
    step(0, `B makes a report about today’s orders. First it counts them: 2.${fixed ? ' With this query, it also gets its snapshot.' : ''}`);
    step(a[0].t0 - .3, 'Now a customer orders something. A adds a new row and commits.');
    if (!fixed) {
      step(b[1].t0 - .3, 'Then B adds up the money. This statement looks at the table again, and now there are 3 orders. It gets $67.');
      step(b[2].t0 - .9, 'The report says 2 orders, but the money is from 3. No row has changed, but a new one turned up. That’s a phantom.');
      return;
    }
    step(b[1].t0 - .3, 'B adds up the money, and gets $55. That’s exactly the 2 orders it counted. The new one isn’t in its snapshot.');
    step(b[2].t0 - .9, `The report is right for the moment B started. ${way === 's' ? 'Serializable and Repeatable Read do the same here.' : 'The SQL standard would allow a phantom here, but PostgreSQL doesn’t.'}`);
  },
};

/** The program does the sum, and writes the new balance. */
const update = (at: number, amount: number): Statement => ({ kind: 'write', at, row: 0, set: (memory) => (memory.values[0] as number) + amount, long: (v) => `UPDATE balance = ${v}`, short: (v) => `balance = ${v}` });

/** Two programs add money to the same account, in one of these ways. */
const WAYS: Record<string, () => Plan[]> = {
  plain: () => [
    { who: 'A', statements: [read('balance', 3), update(7, 20), commit(11.4)] },
    { who: 'B', statements: [read('balance', 4.6), update(8.8, 30), commit(14.8)] },
    { who: 'B', after: 1, statements: [read('balance', 0), update(1.6, 30), commit(3)] },
  ],
  atomic() {
    const add = (at: number, plus: number): Statement => ({ kind: 'write', at, row: 0, plus, long: `UPDATE balance + ${plus}`, short: `balance + ${plus}` });
    return [{ who: 'A', statements: [add(4.6, 20), commit(9)] }, { who: 'B', statements: [add(6.4, 30), commit(12)] }];
  },
  lock() {
    const lock = (at: number): Statement => ({ kind: 'lock', at, row: 0, long: 'SELECT … FOR UPDATE', short: '… FOR UPDATE' });
    return [{ who: 'A', statements: [lock(3.6), update(8.6, 20), commit(10)] }, { who: 'B', statements: [lock(6), update(13, 30), commit(15)] }];
  },
  ver() {
    const look = (at: number) => read('balance', at, { numbered: true, short: 'SELECT' });
    const checked = (at: number, amount: number, num: number): Statement => ({ ...update(at, amount), check: true, long: (v) => `UPDATE … = ${v} WHERE v = ${num}`, short: (v) => `${v} if v = ${num}` });
    return [
      { who: 'A', statements: [look(3), checked(7, 20, 1), commit(8.8)] },
      { who: 'B', statements: [look(4.6), checked(11.4, 30, 1)] },
      { who: 'B', after: 1, statements: [look(0), checked(1.6, 30, 2), commit(3)] },
    ];
  },
};

const lost: Case = {
  table: 'accounts',
  rows: [{ name: 'balance', v: 100 }],
  names: { A: 'adds $20', B: 'adds $30' },
  track: { label: 'Balance', value: (run, s) => committed(run.rows[0], s), bad: (v) => v === 130 },
  transactions: (way) => (WAYS[way] ?? WAYS.plain)(),
  tell(step, { a, b, way }) {
    step(0, 'There’s $100 in an account. A wants to add $20, and B wants to add $30. In the end, it should be $150.');
    if (way === 'atomic') {
      step(a[0].t0 - .5, 'Nobody reads first. Both let the database do the sum, with “balance = balance + 20” and “+ 30”. A is first and gets a lock on the row.');
      step(b[0].t0 - .2, 'B has to wait until A is finished.');
      step(a[1].t0 - .2, 'A commits. Now B looks at the row again, finds $120, and adds its $30 to that. The result is right: $150.');
      step(b[1].t0 + 1.2, 'No error and no retry. This is the simplest fix, if the database can do the whole calculation in one UPDATE.');
    } else if (way === 'lock') {
      step(a[0].t0 - .4, 'Both read with SELECT … FOR UPDATE. That means: I’m going to change this row. A is first and gets the lock.');
      step(b[0].t0 - .3, 'B wants the same row, so it already has to wait here. It can’t read an old value by mistake.');
      step(a[1].t0 - .3, 'A writes $120 and commits. Now B gets the lock, and it reads the newest version: $120.');
      step(b[1].t0 - .3, 'B writes $150. This is called pessimistic locking. It’s safe, but everyone who wants to change this row has to stand in line.');
    } else if (way === 'ver') {
      step(a[0].t0 - .4, 'The row has an extra number that goes up with every change. Both read the balance, $100, and the number, 1.');
      step(a[1].t0 - .3, 'A writes $120, but only “where version = 1”. That’s still true, so it works, and the number becomes 2.');
      step(b[1].t0 - .3, 'B tries the same. But the number isn’t 1 any more, so no row is changed. Now the program knows: somebody was faster.');
      step(b[2].t0 - .5, 'B reads again, gets $120 and 2, and this time it works. That’s optimistic locking. In JPA, it’s the @Version field.');
    } else {
      step(a[0].t0 - .4, 'Both read the balance first, and both get $100. Then each program does the sum by itself.');
      step(a[1].t0 - .3, 'A writes $120. B wants to write $130, but it has to wait. A has a lock on this row until it’s finished.');
      if (way === 'rc') {
        step(a[2].t0 - .2, 'A commits, and B can go on. It writes $130, because its sum still started from the old $100.');
        step(b[2].t0 + .9, 'A’s $20 are gone, and nobody got an error. That’s a lost update. It can happen at PostgreSQL’s default level.');
      } else {
        step(a[2].t0 - .2, 'A commits. B gets an error instead: “could not serialize access”. The row has changed since B’s snapshot.');
        step(b[2].t0 - .6, 'So B starts again from the beginning. It gets a new snapshot, reads $120 and writes $150. Your program has to do this retry.');
      }
    }
  },
};

const onCall = (values: Value[]) => values.filter((v) => v === 'on call').length;

const skew: Case = {
  table: 'doctors',
  rows: [{ name: 'Ann', v: 'on call' }, { name: 'Bob', v: 'on call' }],
  names: { A: 'for Ann', B: 'for Bob' },
  track: { label: 'On call', value: (run, s) => onCall(run.rows.map((r) => valid(r, s))), bad: (v) => v === 0, plain: true },
  transactions() {
    const count = (at: number): Statement => ({ kind: 'count', at, plain: true, sum: onCall, long: 'SELECT count on call', short: 'count on call' });
    const off = (at: number, row: number, name: string): Statement => ({ kind: 'write', at, row, set: () => 'off', long: `UPDATE ${name} = off`, short: `${name} = off` });
    return [
      { who: 'A', statements: [count(4), off(8.2, 0, 'Ann'), commit(11.6)] },
      { who: 'B', statements: [count(5.6), off(9.6, 1, 'Bob'), commit(13.6)] },
      { who: 'B', after: 1, statements: [count(0), { kind: 'note', at: 1.8, long: 'only 1, so Bob stays', short: '1: Bob stays' }, commit(3.2)] },
    ];
  },
  tell(step, { a, b, way }) {
    step(0, 'Two doctors are on call, Ann and Bob. The rule is: at least one must stay. But both want to go home now.');
    step(a[0].t0 - .4, 'Each program checks first: how many doctors are on call? Both get 2, so both think it’s fine.');
    step(a[1].t0 - .3, `A takes Ann off, and B takes Bob off. ${way === 's' ? 'Nobody has to wait. But PostgreSQL remembers what each of them has read.' : 'They change different rows, so nobody has to wait.'}`);
    if (way === 's') {
      step(a[2].t0 - .2, 'A commits. But each of them changed what the other had counted. One after the other, this couldn’t happen. So B gets an error.');
      step(b[3].t0 - .6, 'B tries again. Now it counts only 1 doctor, so Bob has to stay. Serializable is the only level that stops this.');
    } else {
      step(a[2].t0 - .2, way === 'rr'
        ? 'Both commit, and nobody is on call. The snapshots didn’t help: in each of them, there were still 2. That’s write skew.'
        : 'Both commit, and nobody is on call any more. Each was right by itself, but not together. That’s write skew.');
    }
  },
};

/** Two transfers that need the same two rows. */
const dead: Case = {
  table: 'accounts',
  rows: [{ name: 'Ann', v: 100 }, { name: 'Bob', v: 50 }],
  names: { A: 'Ann to Bob', B: 'Bob to Ann' },
  track: together,
  transactions(way) {
    const add = (at: number, row: number, plus: number): Statement => {
      const says = `${['Ann', 'Bob'][row]} ${plus < 0 ? '−' : '+'} ${Math.abs(plus)}`;
      return { kind: 'write', at, row, plus, long: `UPDATE ${says}`, short: says };
    };
    if (way === 'order') return [
      { who: 'A', statements: [add(4.6, 0, -20), add(8.6, 1, 20), commit(10.4)] },
      { who: 'B', statements: [add(6.4, 0, 30), add(12.8, 1, -30), commit(14.4)] },
    ];
    return [
      { who: 'A', statements: [add(4, 0, -20), add(8.6, 1, 20), commit(0)] },
      { who: 'B', statements: [add(5.8, 1, -30), add(11, 0, 30), commit(0)] },
      { who: 'B', after: 1, statements: [add(1.6, 1, -30), add(3.2, 0, 30), commit(4.8)] },
    ];
  },
  tell(step, { a, b, way }) {
    step(0, 'Ann sends Bob $20, and at the same time, Bob sends Ann $30. Each transfer changes two rows, and locks every row it changes.');
    if (way === 'order') {
      step(a[0].t0 - .4, 'The fix: everybody changes the rows in the same order, here by name. So both start with Ann’s row. A is first.');
      step(b[0].t0 - .2, 'B has to wait. But it hasn’t locked anything that A needs, so A can finish.');
      step(a[2].t0 + .2, 'A commits, and B goes on. Nobody was stopped, and no work was thrown away.');
      return;
    }
    step(a[0].t0 - .4, 'A starts with Ann’s row and locks it. B starts with Bob’s row and locks that one. So far, nobody is in the way.');
    step(a[1].t0 - .3, 'Now A needs Bob’s row, but B has it. And B needs Ann’s row, but A has it. Each waits for the other. That’s a deadlock.');
    step(b[1].waits! + .5, 'Waiting longer can’t help. PostgreSQL notices the circle and stops one of the two. Here it’s B, but you can’t rely on that.');
    step(b[2].t0 - .7, 'What B did was thrown away, so A could finish. Now B tries again from the beginning, and this time it works.');
  },
};

export const CASES: Record<string, Case> = { basic, dirty, row, phantom, lost, skew, dead };
