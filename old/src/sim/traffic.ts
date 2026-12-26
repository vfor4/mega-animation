import { roadName, type Carries, type Go, type Hold, type PartId } from '../log/types';
import { Simulation, type Job as AnyJob } from './simulation';

export type Health = 'ok' | 'slow' | 'down';

/** What the reader or a step can change while the traffic runs. */
export interface Settings {
  /** Requests a second. */
  rate: number;
  database: boolean;
  balancer: boolean;
  servers: PartId[];
  checks: boolean;
  cache: boolean;
  health: Record<PartId, Health>;
}

/** How big and fast the parts are. All times are in ms, and all of them are examples. */
export const SYSTEM = {
  hop: 14,
  toDatabase: 22,
  work: 18,
  slowdown: 5,
  serverSlots: 4,
  serverLine: 6,
  databaseWork: 24,
  databaseSlots: 2,
  cacheWork: 4,
  cacheHits: 0.9,
  checkEvery: 40,
  missesAllowed: 2,
};

const SERVERS_APPEAR = 11;

interface Job extends AnyJob {
  server: Server;
  slot: number;
  hold: Hold | null;
  /** The life of the server that took the job. A server that broke has forgotten it. */
  life: number;
  viaBalancer: boolean;
  viaCache: boolean;
}

interface Station {
  id: PartId;
  slots: (Job | null)[];
  line: Job[];
}

interface Server extends Station {
  health: Health;
  life: number;
  /** What the load balancer believes. */
  trusted: boolean;
  misses: number;
}

/** Users, a load balancer, servers, a cache and a database. */
export class Traffic extends Simulation<Settings> {
  private readonly servers = new Map<PartId, Server>();
  private readonly database: Station = { id: 'db', slots: Array(SYSTEM.databaseSlots).fill(null), line: [] };
  private turn = -1;
  private checking = 0;

  /** `everyServer` lists all servers that may ever appear. */
  constructor(settings: Settings, everyServer: PartId[], seed = 5) {
    super(settings, seed);
    for (const id of everyServer) {
      const health = settings.health[id] ?? 'ok';
      this.servers.set(id, { id, slots: Array(SYSTEM.serverSlots).fill(null), line: [], health, life: 0, trusted: true, misses: 0 });
      this.initially(id, 'health', health);
      this.initially(roadName('lb', id), 'link', 'known');
    }
    this.begin();
    if (settings.checks) this.startChecks();
  }

  protected atOnce(settings: Settings) {
    for (const [id, server] of this.servers) this.setHealth(server, settings.health[id] ?? 'ok');
  }

  protected changed(before: Settings) {
    if (this.set.checks && !before.checks) this.startChecks();
    if (!this.set.checks) this.checking++;
  }

  protected appearsAfter(name: string) {
    return this.servers.has(name) ? SERVERS_APPEAR : 0;
  }

  protected visible(s: Settings): Map<string, boolean> {
    const all: [string, boolean][] = [
      ['db', s.database],
      ['lb', s.balancer],
      ['cache', s.cache],
      [roadName('users', 's1'), !s.balancer],
    ];
    for (const id of this.servers.keys()) all.push([id, s.servers.includes(id)], [roadName(id, 'db'), !s.cache]);
    return new Map(all);
  }

  /* ---------- the life of a request ---------- */

  protected arrive() {
    const request = this.newRequest();
    const job: Job = { request, server: this.servers.get('s1')!, slot: -1, hold: null, life: 0, viaBalancer: this.set.balancer, viaCache: false, turn: 0 };
    if (!job.viaBalancer) return this.go(job, 'users', 's1', SYSTEM.hop * 1.6, 'request', () => this.reachServer(job));
    this.go(job, 'users', 'lb', SYSTEM.hop, 'request', () => {
      job.server = this.pick();
      this.go(job, 'lb', job.server.id, SYSTEM.hop, 'request', () => this.reachServer(job));
    });
  }

  /** Each server that seems healthy gets a turn. */
  private pick(): Server {
    const all = this.set.servers.map((id) => this.servers.get(id)!);
    for (let i = 0; i < all.length; i++) {
      this.turn = (this.turn + 1) % all.length;
      if (all[this.turn].trusted) break;
    }
    const server = all[this.turn % all.length];
    this.change('lb', 'picks', server.id);
    return server;
  }

  private reachServer(job: Job) {
    const { server } = job;
    if (server.health === 'down') return this.fail(job, 'down');
    const slot = server.slots.indexOf(null);
    if (slot >= 0 && !server.line.length) return this.serve(job, slot);
    if (server.line.length >= SYSTEM.serverLine) return this.fail(job, 'full');
    this.wait(job, server);
  }

  private serve(job: Job, slot: number) {
    const { server } = job;
    server.slots[slot] = job;
    job.slot = slot;
    job.life = server.life;
    job.hold = { at: server.id, slot, t0: this.now, t1: Infinity };
    job.request.holds.push(job.hold);
    this.work(job, server.id, slot, this.effort(server), 'request', () => this.askForData(job));
  }

  private askForData(job: Job) {
    const { id } = job.server;
    if (!this.set.database) return this.finish(job);
    job.viaCache = this.set.cache;
    if (!job.viaCache) return this.go(job, id, 'db', SYSTEM.toDatabase, 'request', () => this.reachDatabase(job));
    this.go(job, id, 'cache', SYSTEM.hop, 'request', () => {
      const hit = this.random() < SYSTEM.cacheHits;
      this.work(job, 'cache', null, SYSTEM.cacheWork, hit ? 'answer' : 'request', () => {
        if (hit) this.go(job, 'cache', id, SYSTEM.hop, 'answer', () => this.dataIsBack(job));
        else this.go(job, 'cache', 'db', SYSTEM.hop, 'request', () => this.reachDatabase(job));
      });
    });
  }

  private reachDatabase(job: Job) {
    const slot = this.database.slots.indexOf(null);
    if (slot >= 0 && !this.database.line.length) this.read(job, slot);
    else this.wait(job, this.database);
  }

  private read(job: Job, slot: number) {
    const { database } = this;
    database.slots[slot] = job;
    this.work(job, 'db', slot, SYSTEM.databaseWork * (0.85 + 0.3 * this.random()), 'request', () => {
      database.slots[slot] = null;
      const next = database.line.shift();
      if (next) this.read(next, slot);
      const { id } = job.server;
      if (!job.viaCache) return this.go(job, 'db', id, SYSTEM.toDatabase, 'answer', () => this.dataIsBack(job));
      this.go(job, 'db', 'cache', SYSTEM.hop, 'answer', () => this.go(job, 'cache', id, SYSTEM.hop, 'answer', () => this.dataIsBack(job)));
    });
  }

  private dataIsBack(job: Job) {
    if (job.server.health === 'down' || job.server.life !== job.life) return this.fail(job, 'down');
    this.work(job, job.server.id, job.slot, this.effort(job.server), 'answer', () => this.finish(job));
  }

  private finish(job: Job) {
    const { server, slot } = job;
    server.slots[slot] = null;
    job.hold!.t1 = this.now;
    this.goHome(job, 'answer');
    const next = server.line.shift();
    if (next) this.serve(next, slot);
  }

  private fail(job: Job, why: 'full' | 'down') {
    job.request.failed = { t: this.now, at: job.server.id, why };
    this.goHome(job, 'failed');
  }

  private goHome(job: Job, carries: Carries) {
    const end = () => {
      job.request.end = this.now;
    };
    const { id } = job.server;
    if (!job.viaBalancer) return this.go(job, id, 'users', SYSTEM.hop * 1.6, carries, end);
    this.go(job, id, 'lb', SYSTEM.hop, carries, () => this.go(job, 'lb', 'users', SYSTEM.hop, carries, end));
  }

  private effort(server: Server) {
    return SYSTEM.work * (server.health === 'slow' ? SYSTEM.slowdown : 1) * (0.8 + 0.4 * this.random());
  }

  /* ---------- breaking and checking ---------- */

  private setHealth(server: Server, health: Health) {
    if (server.health === health) return;
    server.health = health;
    this.change(server.id, 'health', health);
    if (health !== 'down') return;
    // Everything inside is lost. Requests that are at the database find out when they come back.
    const { slots, line } = server;
    server.life++;
    server.slots = slots.map(() => null);
    server.line = [];
    for (const job of slots) {
      if (!job) continue;
      job.hold!.t1 = this.now;
      const last = job.request.stretches.at(-1)!;
      if (last.kind !== 'work' || last.at !== server.id) continue;
      job.turn++;
      this.fail(job, 'down');
    }
    for (const job of line) this.fail(job, 'down');
  }

  private startChecks() {
    const checking = ++this.checking;
    const round = () => {
      if (checking !== this.checking) return;
      for (const id of this.set.servers) this.check(this.servers.get(id)!);
      this.events.after(SYSTEM.checkEvery, round);
    };
    round();
  }

  private check(server: Server) {
    const { hop } = SYSTEM;
    const road = roadName('lb', server.id);
    const request = this.message();
    const go = (from: PartId, to: PartId, carries: Carries) => {
      const stretch: Go = { kind: 'go', from, to, carries, t0: this.now, t1: this.now + hop };
      request.stretches.push(stretch);
    };
    this.log.checks.push(request);
    go('lb', server.id, 'request');
    this.events.after(hop, () => {
      const answers = server.health !== 'down';
      if (answers) go(server.id, 'lb', 'answer');
      else request.end = this.now;
      this.events.after(hop, () => {
        if (answers) request.end = this.now;
        server.misses = answers ? 0 : server.misses + 1;
        const trusted = server.misses < SYSTEM.missesAllowed && (answers || server.trusted);
        if (trusted === server.trusted) return;
        server.trusted = trusted;
        this.change(road, 'link', trusted ? 'known' : 'none');
      });
    });
  }
}
