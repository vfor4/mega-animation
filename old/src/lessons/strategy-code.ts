import { seeded } from '../sim/random';
import type { Trace } from '../trace/trace';
import { listing } from '../views/code/listing';

/* The Java that the reader sees. The marks after //# are not shown: the twin below points at them. */

const LONG_BALANCER = listing(
  'long',
  'LoadBalancer',
  'balancer',
  `
class LoadBalancer {
  private List<Server> servers;
  private String rule = "take turns";
  private int next = 0;

  void handle(Request request) {
    Server server = null;
    if (rule.equals("take turns")) {         //#if
      server = servers.get(next);            //#get
      next = (next + 1) % servers.size();    //#next
    } else if (rule.equals("least busy")) {
      // ... many more lines
    } else if (rule.equals("random")) {
      // ... and more
    }
    server.handle(request);                  //#send
  }
}`,
);

const BALANCER = listing(
  'balancer',
  'LoadBalancer',
  'balancer',
  `
class LoadBalancer {
  private List<Server> servers;
  private Strategy strategy;

  void setStrategy(Strategy strategy) {
    this.strategy = strategy;                //#set
  }

  void handle(Request request) {
    Server server = strategy.pick(servers);  //#pick
    server.handle(request);                  //#send
  }
}`,
);

const STRATEGY = listing(
  'strategy',
  'Strategy, an interface',
  'strategy',
  `
interface Strategy {
  Server pick(List<Server> servers);
}`,
);

const ROUND_ROBIN = listing(
  'turns',
  'RoundRobin, a strategy',
  'strategy',
  `
class RoundRobin implements Strategy {
  private int next = 0;

  public Server pick(List<Server> servers) {
    Server server = servers.get(next);       //#get
    next = (next + 1) % servers.size();      //#next
    return server;                           //#return
  }
}`,
);

const LEAST_BUSY = listing(
  'busy',
  'LeastBusy, a strategy',
  'strategy',
  `
class LeastBusy implements Strategy {
  public Server pick(List<Server> servers) {
    Server best = null;
    int least = Integer.MAX_VALUE;           //#start
    for (Server server : servers) {
      int busy = server.busy();              //#ask
      if (busy < least) {                    //#if
        least = busy;
        best = server;                       //#better
      }
    }
    return best;                             //#return
  }
}`,
);

const RANDOM_PICK = listing(
  'random',
  'RandomPick, a strategy',
  'strategy',
  `
class RandomPick implements Strategy {
  private Random random = new Random();

  public Server pick(List<Server> servers) {
    int i = random.nextInt(servers.size());  //#roll
    return servers.get(i);                   //#return
  }
}`,
);

export const LISTINGS = [LONG_BALANCER, BALANCER, STRATEGY, ROUND_ROBIN, LEAST_BUSY, RANDOM_PICK];

/* The twin: the same program in TypeScript. It runs, and tells the trace what it does. */

export const PLACES = 4; // How many requests a server can work on.
const count = (n: number) => (n === 0 ? 'nothing' : n === 1 ? '1 request' : `${n} requests`);

export class Server {
  constructor(
    readonly id: string,
    readonly name: string,
    public work: number,
    private readonly trace: Trace,
  ) {}

  /** The Java method busy(). */
  busy() {
    this.trace.rest(`is at ${this.name}, which works on ${count(this.work)}`, 0.5);
    return this.work;
  }

  handle() {
    if (this.work >= PLACES) return this.trace.rest(`is at ${this.name}, which has no free place, so it has to wait`, 1.5);
    this.work++;
    this.trace.busy(this.id, this.work);
    this.trace.rest(`is done: ${this.name} works on the request`, 1.5);
  }
}

export interface Strategy {
  readonly id: 'turns' | 'busy' | 'random';
  pick(servers: Server[]): Server;
}

export class RoundRobin implements Strategy {
  readonly id = 'turns';
  constructor(
    private readonly trace: Trace,
    public next = 0,
  ) {}

  pick(servers: Server[]) {
    const { trace } = this;
    const server = servers[this.next];
    trace.line('turns', 'get', `looks up who is next: ${server.name}`);
    this.next = (this.next + 1) % servers.length;
    trace.field(this.id, `next = ${this.next}`);
    trace.line('turns', 'next', 'moves on, so that the next request goes to another server');
    trace.line('turns', 'return', `gives back the choice: ${server.name}`);
    return server;
  }
}

export class LeastBusy implements Strategy {
  readonly id = 'busy';
  constructor(private readonly trace: Trace) {}

  pick(servers: Server[]) {
    const { trace } = this;
    let best = servers[0];
    let least = Infinity;
    trace.line('busy', 'start', 'has not found a server yet');
    for (const server of servers) {
      trace.line('busy', 'ask', `is about to ask ${server.name}`, 0.5);
      trace.ask(server.id, 'busy()', `asks ${server.name}: how busy are you?`);
      const busy = server.busy();
      trace.answer(this.id, `${busy}`, `brings back the answer: ${busy}`);
      trace.line('busy', 'if', least === Infinity ? 'is the first answer, so it is the best so far' : `compares: is ${busy} less than ${least}?`);
      if (busy < least) {
        least = busy;
        best = server;
        trace.field(this.id, `best = ${server.name}`);
        trace.line('busy', 'better', `remembers ${server.name} as the best so far`, 0.8);
      }
    }
    trace.line('busy', 'return', `gives back the choice: ${best.name}`);
    return best;
  }
}

export class RandomPick implements Strategy {
  readonly id = 'random';
  private readonly random: () => number;
  constructor(
    private readonly trace: Trace,
    seed: number,
  ) {
    this.random = seeded(seed);
  }

  pick(servers: Server[]) {
    const i = Math.floor(this.random() * servers.length);
    this.trace.field(this.id, `i = ${i}`);
    this.trace.line('random', 'roll', `rolls a dice and gets ${i}`);
    this.trace.line('random', 'return', `gives back the choice: ${servers[i].name}`);
    return servers[i];
  }
}

export class LoadBalancer {
  constructor(
    private readonly trace: Trace,
    private readonly servers: Server[],
    private strategy: Strategy,
  ) {}

  /** The Java method setStrategy(). `plug` swaps the objects on the map. */
  setStrategy(strategy: Strategy, className: string, plug: () => void) {
    const { trace } = this;
    trace.start('program', 'tells the load balancer to use another strategy');
    trace.ask('lb', `setStrategy(new ${className}())`, `brings a new ${className} object to the load balancer`);
    this.strategy = strategy;
    plug();
    trace.line('balancer', 'set', `is plugged in: the load balancer now uses ${className}`, 2);
    trace.at('balancer');
  }

  /** The Java method handle(). */
  handle() {
    const { trace } = this;
    trace.start('program', 'is a new request');
    trace.ask('lb', 'handle(request)', 'asks the load balancer to handle a request');
    trace.line('balancer', 'pick', 'makes the load balancer ask its strategy for a server');
    trace.ask(this.strategy.id, 'pick(servers)', 'asks the strategy to pick a server');
    const server = this.strategy.pick(this.servers);
    trace.answer('lb', server.name, `brings the choice back: ${server.name}`);
    trace.at('balancer', 'pick');
    trace.rest(`is back: the load balancer now knows it is ${server.name}`, 0.8);
    this.send(server, 'balancer');
  }

  /** The same, for the class with all rules inside. */
  handleWithRules(next: number) {
    const { trace } = this;
    const server = this.servers[next];
    trace.start('program', 'is a new request');
    trace.ask('lb', 'handle(request)', 'asks the load balancer to handle a request');
    trace.line('long', 'if', 'checks which rule to use: take turns');
    trace.line('long', 'get', `looks up who is next: ${server.name}`);
    const after = (next + 1) % this.servers.length;
    trace.field('lb', `next = ${after}`);
    trace.line('long', 'next', 'moves on, so that the next request goes to another server');
    this.send(server, 'long');
    return after;
  }

  private send(server: Server, file: string) {
    this.trace.line(file, 'send', `makes the load balancer hand over the request to ${server.name}`);
    this.trace.ask(server.id, 'handle(request)', `goes to ${server.name}`);
    server.handle();
    this.trace.at(file);
  }
}
