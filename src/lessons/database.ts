import type { Snap } from '../engine/snap';
import { World, type Proc, type Req } from '../engine/world';
import type { Lesson } from './lesson';
import { ink, userRow, users } from './parts';

const NOTICE = 90;
const TAKE_OVER = 45;
const NAME: Record<string, string> = { db1: 'database 1', db2: 'database 2', db3: 'the read replica' };

function build(start: Record<string, string>): World {
  const w = new World({ hop: 13, stations: { app: { slots: 8, line: 6 }, db1: { slots: 3 }, db2: { slots: 3 }, db3: { slots: 3 } }, start: { ...start, master: 'db1', state: 'normal', db1n: 40, db2n: 40, db3n: 40, lost: 0 } });
  let gen = 0;
  const dead = (db: string) => db === 'db1' && w.get('one') === 'down';
  const master = () => w.get<string>('master');

  /** The master breaks. If there is a standby, it notices that and takes over. */
  function broken() {
    if (master() !== 'db1') return;
    const mine = ++gen;
    w.move(3);
    w.put('state', 'down');
    // Copies that are still on their way are gone.
    for (const r of w.reqs) if (r.kind === 'copy' && r.end === null) { r.data.gone = true; r.segs.at(-1)!.t1 = w.now; }
    failover(mine);
  }
  function failover(mine: number) {
    if (w.get('standby') !== 'on' || w.get('state') !== 'down') return;
    w.at(w.now + NOTICE, () => {
      if (gen !== mine) return;
      w.move(5);
      w.put('state', 'switch');
      w.at(w.now + TAKE_OVER, () => {
        if (gen !== mine) return;
        w.put('lost', w.get('db1n') - w.get('db2n'));
        w.move(6);
        w.put('master', 'db2');
        w.put('db3n', Math.min(w.get('db3n'), w.get('db2n')));
        w.put('state', 'normal');
      });
    });
  }
  function repaired() {
    gen++;
    if (master() === 'db2') { w.move(7); w.put('db1n', w.get('db2n')); return; }
    if (w.get('state') !== 'normal') { w.move(8); w.put('state', 'normal'); }
  }
  w.on('one', (v) => (v === 'down' ? broken() : repaired()));
  w.on('standby', (v) => {
    if (v === 'on') { w.put('db2n', w.get(`${master()}n`)); failover(gen); }
    else { if (master() === 'db2') w.put('db1n', w.get('db2n')); w.put('master', 'db1'); w.put('lost', 0); w.put('state', w.get('one') === 'down' ? 'down' : 'normal'); }
  });
  w.on('replica', () => w.put('db3n', w.get(`${master()}n`)));

  /** Every write is sent on to the other databases. */
  const copy = (to: string, n: number) => function* (r: Req): Proc {
    r.look = 'full';
    yield* r.go(to, `is saved, and its copy goes to ${NAME[to]}`, w.get('copying') === 'sync' ? 24 : 55);
    if (r.data.gone || dead(to) || master() === to) return;
    w.put(`${to}n`, Math.max(w.get(`${to}n`), n));
    if (to === (master() === 'db1' ? 'db2' : 'db1')) w.move(2);
  };
  function* save(r: Req): Proc {
    const db = master();
    yield* r.go(db, `takes its data to ${NAME[db]}, the master`);
    if (dead(db)) { r.fail('came back with an error'); w.move(4); return yield* r.go('app', `failed, because ${NAME[db]} is down`); }
    yield* r.in(db, function* () {
      yield* r.work(16, `is being saved in ${NAME[db]}`);
      if (dead(db)) { r.fail('came back with an error'); return; }
      const n = w.get<number>(`${db}n`) + 1;
      w.put(`${db}n`, n);
      w.move(1);
      const other = db === 'db1' ? 'db2' : 'db1';
      const copies: Req[] = [];
      if (w.get('standby') === 'on' && !dead(other)) copies.push(r.send('copy', copy(other, n), { shape: 'page' }));
      if (w.get('replica') === 'on') r.send('copy', copy('db3', n), { shape: 'page' });
      if (w.get('copying') === 'sync' && copies.length) yield* r.idle(w.all(copies), 'waits until the standby has it too');
    }, { say: `is waiting in line at ${NAME[db]}` });
    if (r.look !== 'fail') r.answer();
    yield* r.go('app', r.look === 'fail' ? `failed, because ${NAME[db]} broke` : 'is saved, and the user will hear it');
  }
  function* read(r: Req): Proc {
    const db = w.get('replica') === 'on' ? 'db3' : master();
    yield* r.go(db, `asks ${NAME[db]}`);
    if (dead(db)) { r.fail('came back with an error'); w.move(4); return yield* r.go('app', `failed, because ${NAME[db]} is down`); }
    yield* r.in(db, () => r.work(20, `is being read in ${NAME[db]}`), { say: `is waiting in line at ${NAME[db]}` });
    r.answer();
    yield* r.go('app', 'brings the data back');
  }
  w.traffic(() => 0.075, function* (r) {
    yield* r.go('app', r.kind === 'write' ? 'brings a new order' : 'wants to see an order');
    const served = yield* r.in('app', function* () { yield* r.work(4, 'is being handled by the shop'); yield* r.kind === 'write' ? save(r) : read(r); yield* r.work(3, r.look === 'fail' ? 'has failed' : 'has its answer'); });
    if (!served) r.fail('came back with an error');
    yield* r.go('u', r.look === 'fail' ? 'is on its way back with an error' : 'has its answer and is on its way back');
  }, { from: 'u', kind: (n) => (n % 5 < 2 ? 'write' : 'read'), shape: (k) => (k === 'write' ? 'page' : 'dot'), follow: (k) => k === 'write' });
  return w;
}

const role = (id: string) => (s: Snap) => (s.v('one') === 'down' && id === 'db1' ? undefined : s.v('master') === id ? 'master' : 'standby');
const text = (id: string) => (s: Snap) => [`${s.v(`${id}n`)} orders`];

export const database: Lesson = {
  id: 'database',
  title: 'Database copies',
  heading: 'How a database survives a crash',
  idea: 'If all data is on one machine, everything stops when that machine breaks. A second database keeps a copy and takes over. A third one can answer the reads.',
  follow: 'Yellow order',
  start: { one: 'ok', standby: 'none', copying: 'async', replica: 'none' },
  build,
  map: {
    label: 'Animated map. A shop saves orders in a master database, which copies them to a standby and to a read replica.',
    height: [410, 610],
    nodes: [
      users([0.04, 195], [0.5, 30]),
      { id: 'app', kind: 'panel', name: 'Shop', slots: 8, cols: 4, wide: [0.33, 195], tall: [0.5, 165], label: ['below', 'right'] },
      { id: 'db1', kind: 'database', name: 'Database 1', slots: 3, rows: 1, hw: 46, wide: [0.68, 195], tall: [0.5, 335], text: text('db1'), note: role('db1'), bad: (s) => s.v('one') === 'down' && 'down' },
      { id: 'db2', kind: 'database', name: 'Database 2', slots: 3, rows: 1, hw: 46, wide: [1, 60], tall: [0.1, 530], when: ['standby', 'on'], text: text('db2'), note: role('db2') },
      { id: 'db3', kind: 'database', name: 'Database 3', slots: 3, rows: 1, hw: 46, wide: [1, 330], tall: [0.9, 530], when: ['replica', 'on'], text: text('db3'), note: () => 'read replica' },
    ],
    roads: [
      { a: 'u', b: 'app' }, { a: 'app', b: 'db1' },
      { a: 'app', b: 'db2', out: [-20, -26], stub: 230 }, { a: 'app', b: 'db3', out: [20, 26], stub: 230 },
      { a: 'db1', b: 'db2', thin: true, out: [-18, -18] }, { a: 'db1', b: 'db3', thin: true, out: [18, 18], cut: (s) => s.v('master') !== 'db1' }, { a: 'db2', b: 'db3', thin: true, cut: (s) => s.v('master') !== 'db2' },
    ],
  },
  trail: {
    label: 'Time trail of the same orders. One row for users, the shop and each database.',
    rows: [
      userRow(), { id: 'app', name: 'Shop', slots: 8 },
      { id: 'db1', name: 'Database 1', short: 'DB 1', slots: 3, line: true, band: { key: 'one', show: (v) => (v === 'down' ? { word: 'down', tone: 'bad' } : null) } },
      { id: 'db2', name: 'Database 2', short: 'DB 2', slots: 3, band: { key: 'master', show: (v) => (v === 'db2' ? { word: 'master', tone: 'pale' } : null) } },
      { id: 'db3', name: 'Database 3', short: 'DB 3', slots: 3 },
    ],
  },
  figures: [
    { name: 'New orders saved', value: (s) => s.good('write') },
    { name: 'Reads answered', value: (s) => s.good('read') },
    { name: 'Orders lost', value: (s) => `${s.v('lost')}` },
  ],
  steps: [
    { tab: 'One database', title: 'One database for everything', text: 'Small pages are new orders, circles only want to read. The number in the database counts its orders. All of them are on this one machine.', set: { one: 'ok', standby: 'none', copying: 'async', replica: 'none' } },
    { tab: 'It breaks', title: 'One broken machine stops the shop', text: 'The shop is healthy, but it cannot read or save anything. Somebody has to repair the machine first, and hopefully there is a backup.', set: { one: 'down' } },
    { tab: 'Keep a copy', title: 'Keep a copy on a second machine', text: 'Database 1 is the master and saves all orders. It sends each one on to database 2, the standby, which does nothing but listen.', set: { one: 'ok', standby: 'on' } },
    { tab: 'Take over', title: 'The standby takes over', text: 'The master breaks again. After a moment without a sign of life, the standby becomes the master. Orders whose copy was still on its way are lost. Look at the number below.', set: { one: 'down' } },
    { tab: 'Wait for the copy', title: 'Lose nothing, but wait longer', text: 'Database 1 is back as the standby. Now the master answers only when the standby has the order too. Nothing can be lost any more, but each new order takes longer.', set: { one: 'ok', copying: 'sync' } },
    { tab: 'Read replica', title: 'Send the reads to another copy', text: 'Most requests only read. A third copy takes this work away from the master. It can be a little behind, so its number is sometimes smaller.', set: { replica: 'on' } },
  ],
  controls: [
    { key: 'one', name: 'Database 1', options: [['ok', 'Healthy'], ['down', 'Down']] },
    { key: 'standby', name: 'Standby', options: [['none', 'None'], ['on', 'Added']] },
    { key: 'copying', name: 'The master answers', options: [['async', 'At once'], ['sync', 'After the copy']] },
    { key: 'replica', name: 'Read replica', options: [['none', 'None'], ['on', 'Added']] },
  ],
  key: [['page', 'new order'], ['pagefull', 'saved order or its copy'], ['ring', 'read'], ['full', 'answer'], ['fail', 'failed']],
  states: {
    title: 'Three jobs for a copy',
    text: 'All copies hold the same data. <strong>Only one of them may accept new data</strong>, because two masters could save two different truths.',
    cards: [
      { title: 'Master', drawing: ink.path('M50 14v36c0 5 11 9 25 9s25-4 25-9V14') + '<ellipse cx="75" cy="14" rx="25" ry="8" fill="currentColor"/>' + ink.path('M6 34h34M32 26l8 8-8 8'), text: 'Every new order goes here. It decides the order of all changes and sends them on. It is also called primary.' },
      { title: 'Standby', drawing: ink.path('M50 14v36c0 5 11 9 25 9s25-4 25-9V14') + '<ellipse cx="75" cy="14" rx="25" ry="8"/>' + ink.path('M6 34h34', ink.dash), text: 'It repeats every change and waits for the day when the master breaks. Then it takes over.' },
      { title: 'Read replica', drawing: ink.path('M50 14v36c0 5 11 9 25 9s25-4 25-9V14') + '<ellipse cx="75" cy="14" rx="25" ry="8"/>' + ink.path('M110 34h34M136 26l8 8-8 8'), text: 'It repeats the changes too, but it also answers reads. You can add several of them when many people read.' },
    ],
  },
  flow: {
    title: 'How the standby takes over',
    text: 'This is called a failover. The yellow box shows if there is a master right now. It follows the same databases as the demo above.',
    label: 'Live state diagram with the states master works, no master and taking over, and eight numbered moves.',
    height: 460,
    boxes: {
      normal: { name: 'Master works', at: [0, 155], sub: (s, on) => ({ text: on ? `database ${s.v('master') === 'db2' ? 2 : 1}` : 'orders are saved' }) },
      down: { name: 'No master', at: [1, 155], sub: (s, on) => (on && s.v('standby') === 'on' ? { bar: s.since('state') / NOTICE, text: 'nobody knows' } : { text: 'nobody knows' }) },
      switch: { name: 'Taking over', at: [0.5, 400], sub: (s, on) => ({ bar: on ? s.since('state') / TAKE_OVER : 0, text: 'standby gets ready' }) },
    },
    arrows: [
      { from: ['normal', 't', -0.68], to: ['normal', 't', -0.36], label: 'saved' },
      { from: ['normal', 't', 0.36], to: ['normal', 't', 0.68], label: 'copied' },
      { from: ['normal', 'r', -0.45], to: ['down', 'l', -0.45], label: 'the master breaks' },
      { from: ['down', 't', -0.2], to: ['down', 't', 0.2], label: 'an order fails' },
      { from: ['down', 'b', 0.3], to: ['switch', 'r', 0.2], label: 'no sign of life', words: [-18, -8] },
      { from: ['switch', 't', -0.4], to: ['normal', 'b', 0.4], label: 'new master', words: [19, -9] },
      { from: ['normal', 'b', -0.7], to: ['normal', 'b', -0.3], label: 'old one is back', words: [-4, 24, 'center'], reach: 58 },
      { from: ['down', 'l', 0.5], to: ['normal', 'r', 0.5], label: 'repaired by hand', words: [0, 24, 'center'] },
    ],
    state: (s) => s.v('state'),
    live: (s) => ({
      normal: s.v('standby') === 'on' ? `Database ${s.v('master') === 'db2' ? 2 : 1} is the master. The standby is ${Math.abs(s.v('db1n') - s.v('db2n')) || 'no'} ${Math.abs(s.v('db1n') - s.v('db2n')) === 1 ? 'order' : 'orders'} behind.` : 'Database 1 is the master, and there is no second one.',
      down: s.v('standby') === 'on' ? 'The master is down. The standby has not noticed it yet, so all new orders fail.' : 'The master is down, and there is nobody to take over. It has to be repaired.',
      switch: 'The standby applies the last changes that it has, and becomes the master.',
    })[s.v<string>('state')]!,
    controls: ['one', 'copying'],
    needs: { standby: 'on' },
    moves: [
      { title: 'An order is saved', text: 'The master writes the change into a log on its disk first. Only then is it safe to say “saved”.', set: 'PostgreSQL calls it the write-ahead log (WAL)', watch: [{ standby: 'on' }] },
      { title: 'It is copied', text: 'The master sends its log to the standby, which repeats every change in the same order. Usually it is behind by less than a second.', set: 'PostgreSQL: <code>primary_conninfo</code>, <code>pg_stat_replication</code>', watch: [{ standby: 'on' }] },
      { title: 'The master breaks', text: 'A disk dies, or the machine loses power. From outside, this looks exactly like a slow network, so nobody can be sure.', watch: [{ standby: 'on' }, 2, { one: 'down' }] },
      { title: 'An order fails', text: 'There is no master for a moment. A good client waits a little and tries again, so the user may not even notice.', watch: [{ standby: 'on' }, 2, { one: 'down' }] },
      { title: 'No sign of life', text: 'The master sends a small message all the time. When several are missing, it is declared dead. Too early means a failover for nothing, too late means a longer break.', set: 'Patroni: <code>ttl</code>, <code>loop_wait</code>', watch: [{ standby: 'on' }, 2, { one: 'down' }] },
      { title: 'A new master', text: 'The standby becomes the master. All clients must hear about it, for example through an address that moves with the master. Orders that were not copied are gone.', set: 'PostgreSQL: <code>pg_promote()</code>', watch: [{ standby: 'on' }, 2, { one: 'down' }] },
      { title: 'The old one is back', text: 'It must not go on as master. It throws away what only it has, copies everything from the new master, and becomes the standby.', set: 'PostgreSQL: <code>pg_rewind</code>', watch: [{ standby: 'on' }, 2, { one: 'down' }, 6, { one: 'ok' }] },
      { title: 'Repaired by hand', text: 'Without a standby, all you can do is to repair the machine or to load a backup. Orders from before the crash are still on its disk, if the disk is fine.', watch: [{ one: 'down' }, '60 ms', { one: 'ok' }] },
    ],
  },
  more: {
    title: 'What the diagram doesn’t show',
    items: [
      ['Two masters at once', 'If only the network between them is broken, the old master may still work. Then both accept orders. This is called <strong>split brain</strong>. To avoid it, a majority of at least three machines must agree on who is master.'],
      ['A copy is not a backup', 'If somebody deletes a table by mistake, the standby repeats it a moment later. You still need backups from yesterday.'],
      ['Reading your own order', 'A customer saves an order and does not see it, because the replica is behind. Send such reads to the master for a few seconds.'],
      ['Waiting has a price', 'If the master waits for the standby and the standby breaks, the master waits forever. That is why people use two standbys and wait for either of them.'],
      ['Copies don’t help with writes', 'Each copy has to do every write as well. When there are too many writes, you must split the data. That is <a href="#/sharding">the next lesson</a>.'],
      ['Practice it', 'A failover that nobody has ever tried will not work on the day that you need it. Many teams do one on purpose every few months.'],
    ],
  },
  code: {
    title: 'Two databases from Java',
    java: `
// The driver tries both machines and stays with the one that is the master.
static final String MASTER =
    "jdbc:postgresql://db1,db2/shop?targetServerType=primary&connectTimeout=2";

// Any copy may answer a read. Without a replica, the master does it.
static final String REPLICA =
    "jdbc:postgresql://db1,db2,db3/shop?targetServerType=preferSecondary&loadBalanceHosts=true";

void save(Order order) throws SQLException {
    for (int attempt = 1; ; attempt++) {
        try (var db = DriverManager.getConnection(MASTER);
             var insert = db.prepareStatement(
                 "insert into orders (id, total) values (?, ?) on conflict (id) do nothing")) {
            insert.setObject(1, order.id());        // made by us, so a second try is safe
            insert.setBigDecimal(2, order.total());
            insert.executeUpdate();
            return;
        } catch (SQLException e) {
            if (attempt == 5) throw e;              // a failover should be over by now
            pause(Duration.ofSeconds(attempt));
        }
    }
}`,
    notes: [
      { text: 'This is the normal <a href="https://jdbc.postgresql.org/documentation/use/">PostgreSQL driver</a>. It asks each machine if it is the master, so your program does not have to know.' },
      { title: 'Why “on conflict do nothing”?', text: 'If the master breaks just after saving, you don’t get an answer. You try again, and the order must not be saved twice.' },
      { title: 'Use a pool', text: 'Opening a connection for each order is slow. A pool such as HikariCP keeps them open, and opens new ones after a failover.' },
      { title: 'At once, or after the copy', text: 'This is a setting of the database, not of Java. In PostgreSQL it is <code>synchronous_commit</code> together with <code>synchronous_standby_names</code>.' },
    ],
  },
  points: [
    ['A copy saves the day', 'A standby turns hours of repair into seconds without a master. But there are always some seconds.'],
    ['Fast or safe', 'If the master answers at once, the newest orders can be lost. If it waits for the copy, every order takes longer.'],
    ['A replica is a little behind', 'It is great for lists and reports. Ask the master when the answer must be exact.'],
  ],
  challenge: {
    question: 'Add a standby, let the master answer at once, and set database 1 to Down. Remember the number of lost orders. Then do the same with “After the copy”. Why is it always 0 now, and what did you pay for it?',
    answer: 'The user hears “saved” only when both databases have the order. If the master breaks before that, the order counts as failed, not as lost. You pay with time: each new order waits for a trip to the standby.',
  },
  sources: [
    ['High availability, load balancing and replication', 'https://www.postgresql.org/docs/current/high-availability.html', 'PostgreSQL'],
    ['Leader and followers', 'https://martinfowler.com/articles/patterns-of-distributed-systems/leader-follower.html', 'Unmesh Joshi'],
    ['Patroni documentation', 'https://patroni.readthedocs.io/en/latest/', 'Patroni'],
  ],
};
