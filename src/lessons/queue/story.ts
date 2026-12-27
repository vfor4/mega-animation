import { pace, type PacedStory, type Said } from '../time';
import { GO, simulate, type Arrival, type Queue } from './simulation';

/** A service that reads the log. `at` says when it has read each message. */
export interface Reader { name: string; a: number; at: number[] }
/** A service with its own queue, connected from the moment a. */
export interface Service extends Queue { name: string; a: number; off?: [number, number] }
/** One message for several services. */
export interface Topic { published: [id: number, t: number][]; services: Service[] }

export interface QueueStory extends PacedStory, Queue {
  shop: { t: number; s: string }[];
  readers: Reader[];
  topic: Topic | null;
}

/** n messages, one after the other, from number `first`. */
const series = (first: number, n: number, t: number, d: number, bad?: number) => Array.from({ length: n }, (_, i): Arrival => [first + i, t + i * d, bad === first + i]);

const SETUPS: Record<string, Parameters<typeof simulate>[0]> = {
  normal: { arrivals: [[72, 3.9], [73, 13.4]], workers: [7], D: 3 },
  rush: { arrivals: series(72, 10, 1, .5), workers: [1.4, 12, 12.3], D: 2 },
  crash: { arrivals: series(73, 3, .3, .5), workers: [.5, .6], D: 1.8, crash: { w: 0, id: 73, after: 1 } },
  bad: { arrivals: series(73, 5, .3, .5, 74), workers: [.4, .5], D: 1.9 },
  many: { arrivals: [], workers: [], D: 1 },
  log: { arrivals: series(72, 5, 1, .9), workers: [1.2], D: 1.1 },
};

/** A topic copies each message into one queue per service, for every service that is connected at that moment. */
function makeTopic(join: number, off: [number, number]): Topic {
  const published: Topic['published'] = [[72, 3.6], [73, 5.2], [74, 7.6], [75, 9.2], [76, 10.8], [77, 12.2], [78, 24.6], [79, 26.2]];
  const service = (name: string, a: number, D: number, off?: [number, number]): Service => ({
    name, a, off, ...simulate({ arrivals: published.filter(([, t]) => t + GO >= a).map(([id, t]) => [id, t + GO]), workers: [a + .01], D, off }),
  });
  return { published, services: [service('Shipping', 0, 1), service('Email', 0, .8, off), service('Reports', join, 1)] };
}

export function plan(bad: string): QueueStory {
  const q = simulate(SETUPS[bad]), out = Math.max(...q.messages.map((m) => m.out));
  const said: Said[] = [], shop: QueueStory['shop'] = [];
  const step = (from: number, s: string) => said.push({ from, s });
  const say = (t: number, s: string) => shop.push({ t, s });
  let length = 0, readers: Reader[] = [], topic: Topic | null = null;

  if (bad === 'normal') {
    const m = q.messages[0];
    say(0, 'Sara buys a mug');
    say(4.8, '“Thanks for your order!”');
    say(m.out, 'Sara gets her email');
    step(0, 'Sara buys a mug. Order saves it, and Sara should also get an email. But sending emails is slow, and Sara shouldn’t have to wait for it.');
    step(3.6, 'So Order writes a message, “send the email for order 72”, puts it in the queue, and it’s done. Sara gets her answer right away.');
    step(6.8, 'A worker takes the message. But look: it stays in the queue, hidden from other workers, until the job is finished.');
    step(m.tries[0].t1 - .2, 'The email is sent, and the worker tells the queue “done”. Only now is the message really removed.');
    step(m.out + 1.7, 'Order and the worker never talk to each other. Even if the worker is off for an hour, Order can go on.');
    length = m.out + 6;
  }

  if (bad === 'rush') {
    say(0, 'a big sale: 10 orders at once');
    step(0, 'A big sale: 10 orders come in within a few seconds. One worker can’t send emails that fast.');
    step(4, 'That’s fine. The messages just line up, and nobody is turned away. Without a queue, customers would have to wait.');
    step(11.4, 'The line is long, so the shop starts two more workers. They all take from the same queue.');
    step(15, 'The line gets shorter again. That’s what queues are great at: a sudden rush becomes steady work.');
    step(out + .6, 'But a queue can’t do magic. If more keeps coming in than the workers can handle, the line only grows. So keep an eye on its length.');
    length = out + 4;
  }

  if (bad === 'crash') {
    const m = q.messages[0], y = m.tries[0];
    say(0, '3 orders come in');
    step(0, 'Worker 1 takes message 73. It stays in the queue, but hidden, and a timer starts.');
    step(y.t1 - .2, 'Worker 1 crashes before it can say “done”. Nothing is lost, because the message never left the queue.');
    step(y.t1 + 3, 'Worker 2 goes on with the other messages. It can’t see 73, because the queue still thinks worker 1 is busy with it.');
    step(y.back - .8, 'The timer runs out, so message 73 can be seen again. Worker 2 takes it and finishes the job.');
    step(m.out + .8, 'What if worker 1 had sent the email, and crashed just before “done”? Sara would get it twice. So workers must be ready for repeats.');
    length = m.out + 4.5;
  }

  if (bad === 'bad') {
    const m = q.messages[1];
    say(0, 'order 74 has a broken email address');
    step(0, 'Message 74 has a broken email address. Whoever takes it will fail.');
    step(m.tries[0].t1 - .3, 'It goes back to its place in the line, gets tried again, and fails again. Each try keeps a worker busy for nothing.');
    step(m.out - .5, 'After 3 tries, the queue moves it to a separate place, called a dead letter queue. Now the workers can do useful work again.');
    step(m.out + 3.4, 'Nothing is thrown away. Someone can look at the message, fix the address, and send it back to the queue.');
    length = Math.max(out, m.out + 7) + .5;
  }

  if (bad === 'many') {
    const join = 22, off: [number, number] = [8.6, 14.8];
    topic = makeTopic(join, off);
    const caughtUp = Math.max(...topic.services[1].messages.filter((m) => m.id < 78).map((m) => m.out));
    say(0, '“Order 72 was paid”');
    say(4.8, 'more orders are paid');
    say(join, 'a new “Reports” service starts');
    say(24.6, 'more orders are paid');
    step(0, '“Order 72 was paid.” Both Shipping and Email need to know. But in one shared queue, each message goes to only one of them.');
    step(3.2, 'So Order sends it to a “topic”. That puts a copy in each service’s own queue. In RabbitMQ, an “exchange” does this.');
    step(off[0] - .2, 'Email is off for a while. Its copies wait in its own queue, and Shipping doesn’t notice anything.');
    step(off[1] - .4, 'Email is back, and catches up. No message was lost, and nobody had to send anything again.');
    step(Math.max(caughtUp, join - .6), 'A new service, Reports, wants to know too. It just connects a queue of its own. Nothing changes in Order.');
    step(26.8, 'But Reports gets only new messages. It joined too late for 72 to 77. To read old ones, you need a log: see “Queue or log?”.');
    length = 31.5;
  }

  if (bad === 'log') {
    // Two services read the log, and each one only moves its own bookmark.
    const reader = (name: string, a: number, d: number): Reader => {
      let t = a;
      return { name, a, at: q.messages.map((m) => (t = Math.max(t, m.t1 + .2) + d)) };
    };
    readers = [reader('Email', 1, .9), reader('Reports', out + 4.3, .75)];
    const last = readers[1].at.at(-1)!;
    say(0, '5 orders come in');
    say(out + 4, 'a new “Reports” service starts');
    step(0, 'Now every message goes to two places: a queue, and a log. A log is what Kafka is, and an event store works like one too.');
    step(4, 'In the queue, a finished message is gone. That’s right for a to-do list.');
    step(out - 2, 'In the log, nothing is removed. A reader just has a bookmark that says how far it has read.');
    step(out + 3.6, 'A new service, Reports, starts later. It reads the log from the very first message. In the queue, there’s nothing left to read.');
    step(last + .4, 'So a queue is a to-do list, and a log is a diary. Event sourcing needs the diary, because it has to read the past again.');
    length = last + 4;
  }

  return { ...pace(bad, said, length, 1.15), ...q, shop, readers, topic };
}
