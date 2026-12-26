import { roadName, type Carries, type PartId, type Request } from '../log/types';
import { Simulation, type Job as AnyJob } from './simulation';

/** What the reader or a step can change while the traffic runs. */
export interface DatabaseSettings {
  /** Requests a second. */
  rate: number;
  /** The share of requests that bring new data, from 0 to 1. */
  writes: number;
  standby: boolean;
  replica: boolean;
  /** Every database is a master for a part of the customers. */
  shards: boolean;
  /** Answer the user first and copy later, or wait until the standby has the copy. */
  copying: 'later' | 'wait';
  /** Database 1. The others never break. */
  health: 'ok' | 'down';
  /** It breaks right after it has saved a write, before that is copied. */
  losesOne: boolean;
}

/** How big and fast the parts are. All times are in ms, and all of them are examples. */
export const DATABASE = {
  hop: 16,
  serverWork: 6,
  toDatabase: 22,
  work: 22,
  slots: 2,
  line: 8,
  /** A copy leaves this long after the user got the answer. */
  standbyLag: 16,
  replicaLag: 40,
  copy: 20,
  checkEvery: 30,
  missesAllowed: 2,
};

/** The databases from top to bottom, and the customers that each one gets when the data is split. */
export const SHARDS = [
  ['db2', 'A to H'],
  ['db1', 'I to P'],
  ['db3', 'Q to Z'],
] as const;

const REST_LOST = 130; // A lost write stays yellow for longer, so that the reader can see why.

interface Job extends AnyJob {
  db: Database;
  slot: number;
  /** Database 1 breaks when this write is saved. */
  isLast: boolean;
}

interface Database {
  id: PartId;
  slots: (Job | null)[];
  line: Job[];
  health: 'ok' | 'down';
  /** How many writes it has stored. */
  stored: number;
}

/** Users, their servers in one box, and up to three databases. */
export class DatabaseTraffic extends Simulation<DatabaseSettings> {
  private readonly db1 = database('db1');
  private readonly db2 = database('db2');
  private readonly db3 = database('db3');
  private master = this.db1;
  /** The databases that get copies. */
  private readonly copying = new Set<Database>();
  /** Saved writes that were not sent to the standby yet. */
  private readonly unsent = new Set<Request>();
  /** The next write is the last one of Database 1. */
  private ending = false;
  private watching = false;
  private misses = 0;
  private readonly told = new Map<string, string>();
  private begun = false;

  constructor(settings: DatabaseSettings, seed = 5) {
    super(settings, seed);
    if (settings.standby) this.copying.add(this.db2);
    if (settings.replica) this.copying.add(this.db3);
    if (settings.health === 'down') {
      this.db1.health = 'down';
      if (settings.standby) this.lead(this.db2);
    }
    for (const db of [this.db1, this.db2, this.db3]) {
      this.tell(db.id, 'health', db.health);
      this.tell(db.id, 'stored', '0');
    }
    this.tellRoles();
    this.begin();
    this.begun = true;
    this.startChecks();
  }

  /* ---------- what is on the map ---------- */

  protected visible(s: DatabaseSettings) {
    const copies = !s.shards;
    return new Map([
      ['db2', s.standby || s.shards],
      ['db3', s.replica || s.shards],
      [roadName('db1', 'db2'), s.standby && copies],
      [roadName('db1', 'db3'), s.replica && copies && this.master === this.db1],
      [roadName('db2', 'db3'), s.replica && copies && this.master === this.db2],
    ]);
  }

  /** A new database starts with a full copy, and gets every write from then on. */
  protected onShow(name: string, on: boolean) {
    const db = name === 'db2' ? this.db2 : name === 'db3' ? this.db3 : null;
    if (!db || this.set.shards) return;
    if (on) {
      this.store(db, this.master.stored);
      this.copying.add(db);
    } else this.copying.delete(db);
    this.tellRoles();
  }

  /** Writes down a value if it is new. */
  private tell(of: string, key: string, value: string) {
    if (this.told.get(`${of} ${key}`) === value) return;
    this.told.set(`${of} ${key}`, value);
    if (this.begun) this.change(of, key, value);
    else this.initially(of, key, value);
  }

  private tellRoles() {
    const { shards } = this.set;
    const one = this.copying.size ? 'master' : '';
    const roles: Record<PartId, string> = { db1: this.master === this.db1 ? one : '', db2: this.master === this.db2 ? 'master' : 'standby', db3: 'read replica' };
    for (const [id, customers] of SHARDS) this.tell(id, 'role', shards ? customers : roles[id]);
    // The servers know the way to the databases that they use.
    this.tell(roadName('app', 'db1'), 'link', shards || this.master === this.db1 ? 'known' : 'none');
    this.tell(roadName('app', 'db2'), 'link', shards || this.master === this.db2 ? 'known' : 'none');
  }

  private store(db: Database, stored: number) {
    db.stored = stored;
    this.tell(db.id, 'stored', `${stored}`);
  }

  /* ---------- changes ---------- */

  protected atOnce({ health, losesOne }: DatabaseSettings) {
    this.ending = false;
    if (health === this.db1.health) return;
    if (health === 'ok') this.repair();
    else if (losesOne) this.ending = true;
    else this.break();
  }

  protected changed(before: DatabaseSettings) {
    if (this.set.shards && !before.shards) {
      const third = Math.floor(this.master.stored / 3);
      this.copying.clear();
      this.unsent.clear();
      this.master = this.db1;
      for (const db of [this.db1, this.db2, this.db3]) this.store(db, third);
    }
    this.tellRoles();
    this.startChecks();
  }

  private break() {
    const { db1 } = this;
    db1.health = 'down';
    this.tell('db1', 'health', 'down');
    const inside = db1.slots.filter((job) => job !== null);
    const { line } = db1;
    db1.slots = db1.slots.map(() => null);
    db1.line = [];
    for (const job of [...inside, ...line]) {
      job.turn++;
      this.fail(job, 'down');
    }
  }

  /** Its disk still has the data. If another database leads by now, it first gets what it missed. */
  private repair() {
    const { db1 } = this;
    db1.health = 'ok';
    this.misses = 0;
    this.tell('db1', 'health', 'ok');
    this.tell('db1', 'lost', '');
    if (this.master !== db1) {
      this.store(db1, this.master.stored);
      this.lead(db1);
    }
    this.unsent.clear();
    this.catchUp();
  }

  /** The standby becomes the master. What it never got is lost. */
  private takeOver() {
    for (const request of this.unsent) request.lost = this.now;
    this.tell('db1', 'lost', `${this.unsent.size}`);
    this.unsent.clear();
    this.lead(this.db2);
    this.showRoads();
    this.catchUp();
  }

  private lead(db: Database) {
    if (this.copying.delete(db)) this.copying.add(this.master);
    this.master = db;
    if (this.begun) this.tellRoles();
  }

  /* ---------- the life of a request ---------- */

  protected arrive() {
    const isLast = this.ending;
    this.ending = false;
    const write = this.random() < this.set.writes || isLast;
    const job: Job = { request: this.newRequest(write, isLast), db: this.db1, slot: -1, turn: 0, isLast };
    this.go(job, 'users', 'app', DATABASE.hop, 'request', () =>
      this.work(job, 'app', null, DATABASE.serverWork, 'request', () => {
        job.db = this.pick(write);
        this.go(job, 'app', job.db.id, DATABASE.toDatabase, 'request', () => this.reach(job));
      }),
    );
  }

  private pick(write: boolean) {
    if (this.set.shards) return [this.db2, this.db1, this.db3][Math.floor(this.random() * 3)];
    return !write && this.set.replica && this.copying.has(this.db3) ? this.db3 : this.master;
  }

  private reach(job: Job) {
    const { db } = job;
    if (db.health === 'down') return this.fail(job, 'down');
    const slot = db.slots.indexOf(null);
    if (slot >= 0 && !db.line.length) return this.serve(job, slot);
    if (db.line.length >= DATABASE.line) return this.fail(job, 'full');
    this.wait(job, db);
  }

  private serve(job: Job, slot: number) {
    const { db } = job;
    db.slots[slot] = job;
    job.slot = slot;
    this.work(job, db.id, slot, DATABASE.work * (0.85 + 0.3 * this.random()), 'request', () => (job.request.write ? this.save(job) : this.answer(job)));
  }

  private answer(job: Job) {
    const { db, slot } = job;
    db.slots[slot] = null;
    this.goHome(job, 'answer');
    const next = db.line.shift();
    if (next) this.serve(next, slot);
  }

  private save(job: Job) {
    const { set, master, db2 } = this;
    const at = set.shards ? job.db : master;
    this.store(at, at.stored + 1);
    const waits = set.copying === 'wait' && master !== db2 && this.copying.has(db2);
    if (waits) {
      // The answer has to wait until the copy has arrived and the standby has said so.
      this.work(job, job.db.id, job.slot, DATABASE.copy * 2, 'answer', () => this.answer(job), 'is saved, and waits until Database 2 has it too');
      this.copy(db2, 0);
    } else this.answer(job);
    for (const to of this.copying) if (!(waits && to === db2)) this.copy(to, to === this.db3 ? DATABASE.replicaLag : DATABASE.standbyLag, to === db2 ? job.request : undefined);
    if (job.isLast) this.events.after(4, () => this.set.health === 'down' && this.db1.health === 'ok' && this.break());
  }

  private fail(job: Job, why: 'full' | 'down') {
    job.request.failed = { t: this.now, at: job.db.id, why };
    this.goHome(job, 'failed');
  }

  private goHome(job: Job, carries: Carries) {
    this.go(job, job.db.id, 'app', DATABASE.toDatabase, carries, () =>
      this.go(job, 'app', 'users', DATABASE.hop, carries, () => {
        job.request.end = this.now;
      }),
    );
  }

  protected restOf(request: Request) {
    const undecided = this.unsent.has(request) && this.db1.health === 'down';
    return undecided ? Infinity : request.lost ? REST_LOST : super.restOf(request);
  }

  /* ---------- copies ---------- */

  /** Sends everything up to now to another database. A master that breaks before that never sends it. */
  private copy(to: Database, lag: number, request?: Request) {
    if (to.health === 'down') return;
    const { master } = this;
    const { stored } = master;
    if (request) this.unsent.add(request);
    const send = () => {
      if (master !== this.master || master.health === 'down' || !this.copying.has(to)) return;
      if (request) this.unsent.delete(request);
      const copy = { ...this.message(), write: true };
      this.log.copies.push(copy);
      this.go({ request: copy }, master.id, to.id, DATABASE.copy, 'request', () => {
        if (this.copying.has(to) && stored > to.stored) this.store(to, stored);
        if (lag) copy.end = this.now;
        else this.go({ request: copy }, to.id, master.id, DATABASE.copy, 'answer', () => (copy.end = this.now));
      });
    };
    if (lag) this.events.after(lag, send);
    else send();
  }

  /** After a change of master, the others may still miss something. */
  private catchUp() {
    for (const to of this.copying) if (to.stored < this.master.stored) this.copy(to, DATABASE.standbyLag);
  }

  /* ---------- the standby watches the master ---------- */

  private startChecks() {
    if (this.watching) return;
    const round = () => {
      this.watching = this.master === this.db1 && this.copying.has(this.db2);
      if (!this.watching) return;
      this.check();
      this.events.after(DATABASE.checkEvery, round);
    };
    round();
  }

  private check() {
    const { copy } = DATABASE;
    const request = this.message();
    this.log.checks.push(request);
    this.go({ request }, 'db2', 'db1', copy, 'request', () => {
      const answers = this.db1.health === 'ok';
      if (answers) this.go({ request }, 'db1', 'db2', copy, 'answer', () => (request.end = this.now));
      else request.end = this.now;
      this.events.after(copy, () => {
        this.misses = answers ? 0 : this.misses + 1;
        if (this.misses >= DATABASE.missesAllowed && this.db1.health === 'down' && this.master === this.db1 && this.copying.has(this.db2)) this.takeOver();
      });
    });
  }
}

const database = (id: PartId): Database => ({ id, slots: Array(DATABASE.slots).fill(null), line: [], health: 'ok', stored: 0 });
