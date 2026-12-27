import { pace, type PacedStory, type Said } from '../time';
import { PARTITIONS, SILENT, simulate, valueAt, type Message, type Team } from './simulation';

export interface KafkaStory extends PacedStory {
  /** The messages of each partition. */
  messages: Message[][];
  teams: Team[];
  /** A worker that joins but gets no partition. */
  extra: { t: number; w: number } | null;
  /** The places in a partition. */
  slots: number;
}

/** A message of a customer at a time. The customer is the key, unless a partition is given. */
type Order = [t: number, customer: string, p?: number];
const partitionOf = (customer: string) => (customer.charCodeAt(0) - 65) % PARTITIONS;

function write(orders: Order[]): Message[][] {
  const count: Record<string, number> = {}, partitions: Message[][] = Array.from({ length: PARTITIONS }, () => []);
  for (const [t, customer, key] of orders) {
    const n = count[customer] = (count[customer] ?? 0) + 1, p = key ?? partitionOf(customer);
    partitions[p].push({ id: customer + n, t0: t, t1: t + .8, p, i: partitions[p].length });
  }
  return partitions;
}
const series = (customers: string, t: number, d: number) => [...customers].map((c, i): Order => [t + i * d, c]);

export function plan(bad: string): KafkaStory {
  const said: Said[] = [], step = (from: number, s: string) => said.push({ from, s });
  let messages: Message[][] = [], teams: Team[] = [], length = 0, extra: KafkaStory['extra'] = null;

  if (bad === 'split') {
    messages = write(series('ABACDABEDCAB', 1.2, 1.05));
    teams = [simulate({ name: 'Email', messages, D: 1.3, owners: [1, 1, 2, 2], start: 12.6 })];
    step(0, 'Orders arrive from many customers. Kafka doesn’t put them in one long log, but in 4 smaller ones: the partitions.');
    step(3.2, 'Each message has a key. Here it’s the customer: A, B, C and so on. The same customer always goes to the same partition.');
    step(8.4, 'So everything about customer A stays in order: A1, A2, A3. Between two different partitions, there’s no fixed order.');
    step(12.2, 'Two workers share the reading. Each partition belongs to exactly one of them, so nobody does the same work twice.');
    step(19, 'The flags show how far each partition has been read. Kafka saves them, so after a break a worker knows where to go on.');
    length = 26;
  }

  if (bad === 'more') {
    messages = write(series('ABCDABCDABCDEFGHABCDABCDABCD', .4, .75));
    extra = { t: 22, w: 5 };
    teams = [simulate({ name: 'Email', messages, D: 1.5, owners: [1, 1, 1, 1], joins: [{ t: 8, owners: [1, 1, 2, 2] }, { t: 14.6, owners: [1, 2, 3, 4] }] })];
    step(0, 'One worker reads all 4 partitions. It can’t keep up, and unread messages pile up.');
    step(7.8, 'A second worker joins the team. Kafka shares the partitions out again, two each. This is called rebalancing.');
    step(14.4, 'Two more join. Now there are 4 workers, with one partition each, and they catch up fast.');
    step(21.6, 'A fifth worker joins, but there’s no partition left. It has nothing to do. The number of partitions is the limit.');
    length = 28;
  }

  if (bad === 'die') {
    const d = 10.2;
    messages = write(series('ABCDDCABCDABCDDCABCD', .4, .95));
    teams = [simulate({ name: 'Email', messages, D: 1.05, owners: [1, 1, 2, 2], die: { w: 2, t: d, to: 1 } })];
    step(0, 'Each worker keeps telling Kafka “I’m still here”. Every few seconds, Kafka also saves how far they’ve read.');
    step(d - .4, 'Worker 2 dies. Its partitions keep filling up, but nobody reads them. Worker 1 goes on as normal.');
    step(d + SILENT - 2, 'Worker 2 has been silent for too long. So Kafka gives its partitions to worker 1.');
    step(d + SILENT + .6, 'Worker 2 had finished C3, but the flag wasn’t saved yet. Worker 1 starts at the flag, so C3 is handled a second time.');
    step(d + SILENT + 4.5, 'It’s the same lesson as with a queue: a worker has to be ready for repeats.');
    length = d + SILENT + 11.6;
  }

  if (bad === 'hot') {
    const h = 14;
    messages = write([...series('AABAAACAADA', .5, .8), [h, 'A', 1], [h + .9, 'A', 2], [h + 1.8, 'A', 3], [h + 2.7, 'A', 1], [h + 3.6, 'A', 2], [h + 4.5, 'A', 3]]);
    teams = [simulate({ name: 'Email', messages, D: 1.7, owners: [1, 2, 3, 4] })];
    step(0, 'Customer A is a big company and sends most of the messages. They all have the same key, so they all go to one partition.');
    step(6, 'Worker 1 is buried in work, while the other three have almost nothing to do. More workers wouldn’t help.');
    step(13.2, 'One fix is a different key, like the order number. Now A’s messages spread out over the partitions.');
    step(19.5, 'The price: they aren’t in one line any more, so their order isn’t guaranteed. Choose the key by what must stay in order.');
    length = 25;
  }

  if (bad === 'groups') {
    messages = write(series('ABCDABCDEFGHABCD', .5, .9));
    teams = [simulate({ name: 'Email', messages, D: 1.2, owners: [1, 1, 2, 2] }), simulate({ name: 'Reports', messages, D: 1.25, owners: [1, 1, 1, 1], start: 3 })];
    step(0, 'Two services want every message: Email and Reports. In Kafka, each of them is a team of its own.');
    step(6, 'Each team has its own flags, E and R. Reports has just one worker and is slower, but Email doesn’t notice.');
    step(13, 'Inside a team, each message goes to one worker, like in a queue. Between teams, everyone gets everything, like with a topic.');
    step(20, 'And nothing is deleted after reading. A third team could start today, and still read from the very first message.');
    length = 26;
  }

  return { ...pace(bad, said, length, 1.1), messages, teams, extra, slots: Math.max(5, ...messages.map((m) => m.length)) };
}

/** How many messages of partition k a team still has to read. */
export const unread = (p: KafkaStory, team: Team, k: number, s: number) =>
  Math.max(0, p.messages[k].filter((m) => m.t1 <= s).length - valueAt(team.partitions[k].read, s));
