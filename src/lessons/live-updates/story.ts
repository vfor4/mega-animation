import { makeScript, type Timed } from '../script';
import { NEVER, pace, type PacedStory, type Said } from '../time';

/** With two servers, Tom is connected to the second one. */
export type Party = 'mia' | 'server' | 'server2' | 'tom';
export type Way = 'poll' | 'long' | 'sse' | 'ws';
export const WAYS: Way[] = ['poll', 'long', 'sse', 'ws'];

/** `open`: it goes through the open connection. `row`: which of the four chats it belongs to. */
export interface Flight extends Timed { a: Party; b: Party; s: string; open?: boolean; row?: number }
/** A request from Mia, until its answer. `held`: the server keeps it waiting in this time. `extra`: it goes next to an open connection. */
export interface Request { a: number; b: number; held?: [from: number, to: number]; extra?: boolean }
/** A message from Tom, and when it's on the server. */
export interface Message { t: number; s: string }
interface Facts {
  /** The network is gone. */
  cut: boolean;
  /** Mia's answer, as soon as Tom has it. */
  reply: string;
  /** Mia's server got the message from Tom's server. */
  passedOn: boolean;
}
/** One chat. `seen`: when Mia gets each message. */
export interface Chat { way: Way; requests: Request[]; seen: (number | undefined)[]; openSince?: number }

export interface LiveStory extends PacedStory {
  problem: string; way: string;
  flights: Flight[];
  messages: Message[];
  requests: Request[];
  seen: (number | undefined)[];
  /** When a connection is open. */
  open: { a: number; b: number }[];
  /** What Tom wrote, and what Mia answered. */
  tomWrote: Message[]; miaWrote: Message[];
  get<K extends keyof Facts>(key: K, s: number): Facts[K] | undefined;
  /** The four chats next to each other. */
  chats: Chat[];
}
type Step = (from: number, s: string) => void;

/** How long a message is on its way. */
const TRAVEL = .75;
/** The server needs a moment for an answer. */
const THINK = .05;

function makeWorld() {
  const { flights, set, get, fly } = makeScript<Flight, Facts>(), requests: Request[] = [], messages: Message[] = [], tomWrote: Message[] = [], miaWrote: Message[] = [], seen: Chat['seen'] = [], open: { a: number; b: number }[] = [], chats: Chat[] = [];
  const send = (t: number, a: Party, b: Party, s: string, more: Partial<Flight> = {}) => fly(t, { a, b, s, ...more }, TRAVEL);
  return {
    flights, set, get, requests, messages, tomWrote, miaWrote, seen, open, chats, send,
    /** Tom's message is on his server at t. */
    tom(t: number, s: string, to: Party = 'server') {
      tomWrote.push({ t: t - TRAVEL, s });
      send(t - TRAVEL, 'tom', to, s);
      messages.push({ t, s });
      return t;
    },
  };
}
type World = ReturnType<typeof makeWorld>;

/** Plays one of the four ways with the messages that are on the server. */
function chat({ send, messages }: World, way: Way, start: number, end: number, row?: number): Chat {
  const requests: Request[] = [], seen: Chat['seen'] = [], left = messages.map((m, i) => ({ ...m, i }));
  let openSince: number | undefined;
  const take = (t: number) => left.splice(0, left.filter((m) => m.t <= t + 1e-9).length);
  const show = (list: typeof left, t: number) => list.forEach((m) => { seen[m.i] = t; });

  if (way === 'poll') {
    for (let t = start; t < end - 2 * TRAVEL; t += 2) {
      const asked = send(t, 'mia', 'server', 'new?', { row }), news = take(asked);
      const there = send(asked + THINK, 'server', 'mia', !news.length ? 'no' : news.length > 1 ? `${news.length} new` : news[0].s, { row });
      requests.push({ a: t, b: there });
      show(news, there);
    }
  } else if (way === 'long') {
    for (let t = start; t < end - TRAVEL;) {
      const asked = send(t, 'mia', 'server', 'new?', { row });
      let news = take(asked), answers = asked + THINK;
      if (!news.length) {
        // The server waits for a message, but not forever.
        answers = left[0] ? Math.min(left[0].t + THINK, asked + 6) : asked + 6;
        news = take(answers);
      }
      if (answers > end) {
        requests.push({ a: t, b: end, held: [asked, NEVER] });
        break;
      }
      const there = send(answers, 'server', 'mia', news.length ? news[0].s : 'nothing', { row });
      requests.push({ a: t, b: there, held: [asked, answers] });
      show(news, there);
      t = there + .25;
    }
  } else {
    const asked = send(start, 'mia', 'server', way === 'ws' ? 'switch?' : 'open', { row });
    openSince = send(asked + THINK, 'server', 'mia', 'ok', { row });
    requests.push({ a: start, b: end });
    let last = openSince;
    for (const m of left) {
      last = Math.max(m.t + THINK, last + THINK);
      show([m], send(last, 'server', 'mia', m.s, { row, open: true }));
    }
  }
  return { way, requests, seen, openSince };
}

/** Each run returns when it ends. */
function theProblem({ requests, seen, send, tom }: World, step: Step) {
  step(0, 'Mia opens the chat. Her browser asks for the page and gets it. With that, the request is finished.');
  let t = send(.6, 'mia', 'server', 'page?');
  requests.push({ a: .6, b: send(t + .1, 'server', 'mia', 'page') });
  step(3, 'Now Tom writes a message. It goes to the server and is saved there.');
  const saved = tom(4.6, 'Lunch?');
  step(saved + .7, 'But Mia’s screen stays empty. The server can’t call her browser. It can only answer when the browser asks for something.');
  step(saved + 5, 'Mia only gets the message when she reloads the page. For a chat, that’s much too late.');
  t = send(saved + 6.4, 'mia', 'server', 'page?');
  const there = seen[0] = send(t + .1, 'server', 'mia', 'Lunch?');
  requests.push({ a: saved + 6.4, b: there });
  step(there + 1.4, 'So how can the server tell her browser right away? There are four ways. Next, have a look at “Four ways”.');
  return there + 5;
}

function oneWay(w: World, step: Step, way: Way) {
  const { requests, seen, open, send, tom, set, miaWrote } = w, end = { poll: 17.5, long: 18.5, sse: 17, ws: 17 }[way], times = way === 'poll' ? [5.75, 11.3] : [5, 8.2], tomStarts = times[0] - TRAVEL - .1;
  tom(times[0], 'Lunch?');
  tom(times[1], 'At 12?');
  const played = chat(w, way, .6, end), [first, second] = played.seen as number[];
  requests.push(...played.requests);
  seen.push(first, second);
  if (played.openSince) open.push({ a: played.openSince, b: end });

  /** Mia answers. Returns when Tom has it. */
  const answer = (more: Partial<Flight> = {}) => {
    const t = second + 1.8;
    miaWrote.push({ t, s: 'Yes!' });
    const asked = send(t, 'mia', 'server', 'Yes!', more), there = send(asked + .1, 'server', 'tom', 'Yes!');
    set(there, 'reply', 'Yes!');
    if (!more.open) requests.push({ a: t, b: asked + .1, extra: true });
    return there;
  };
  switch (way) {
    case 'poll':
      step(0, 'The simplest way: the browser asks again and again, “anything new?” Most of the time, the answer is no.');
      step(tomStarts, 'Tom writes just after a question. So his message has to wait on the server until the next one.');
      step(first - .3, 'Now Mia has it. With a question every 2 seconds, a message waits about 1 second on average.');
      step(second + .6, 'With many users, that’s a lot of requests for nothing. But it’s simple, and fine for something like an order status.');
      break;
    case 'long':
      step(0, 'The browser asks, but now the server doesn’t answer right away. It holds the request until there’s something new.');
      step(tomStarts, 'Tom writes, and the server answers at once. So Mia gets the message right away.');
      step(first + .3, 'After every answer, the browser has to ask again. That works, but it’s one new request for every message.');
      step(second + 1.6, 'If nothing happens for a long time, the server answers “nothing”, and the browser asks again. It’s often used as a plan B.');
      break;
    case 'sse':
      step(0, 'The browser asks once, and the answer never ends. The connection stays open, and the server can always send more.');
      step(tomStarts, 'Every message comes right away, without a new request.');
      step(second + .7, 'But it’s only one way, from the server to the browser. If Mia answers, that’s a normal request next to it.');
      step(answer() + .7, 'Great for notifications, live scores or progress bars. And if the connection breaks, the browser reconnects by itself.');
      break;
    case 'ws':
      step(0, 'This starts as a normal request too. Then both sides switch to another protocol, and the connection stays open.');
      step(tomStarts, 'Every message comes right away, just like with server-sent events.');
      step(second + .7, 'But here, Mia’s answer goes through the same connection. Both sides can send whenever they want.');
      step(answer({ open: true }) + .7, 'Perfect for a chat or a game. The price: you have to do more yourself, for example reconnect after a break.');
  }
  return end;
}

function networkBreaks({ requests, seen, open, send, tom, set }: World, step: Step, way: string) {
  const isSocket = way === 'ws', breaks = 6.4, back = 12, through = { open: true };
  step(0, 'Mia is on a train, and the connection is open. The server saves every message and gives it a number.');
  const opened = send(send(.5, 'mia', 'server', isSocket ? 'switch?' : 'open') + THINK, 'server', 'mia', 'ok');
  tom(4, '1 Hi!');
  seen[0] = send(4 + THINK, 'server', 'mia', '1 Hi!', through);
  open.push({ a: opened, b: breaks });
  requests.push({ a: .5, b: breaks });
  set(breaks, 'cut', true);
  step(breaks - .2, 'Then the train goes into a tunnel, and the connection breaks. Tom doesn’t know that, and writes two more messages.');
  tom(8.4, '2 Lunch?');
  tom(9.9, '3 At 12?');
  set(back, 'cut', false);

  const again = back + .9;
  if (!isSocket) {
    step(back - .1, 'After the tunnel, the browser reconnects by itself. And it tells the server the last number it got: 1.');
    const asked = send(again, 'mia', 'server', 'last: 1'), t = asked + .9, end = back + 7.5;
    requests.push({ a: again, b: end });
    step(asked + .3, 'So the server knows what’s missing, and sends numbers 2 and 3. Nothing is lost.');
    open.push({ a: t - .5, b: NEVER });
    seen[1] = send(t, 'server', 'mia', '2 Lunch?', through);
    const last = seen[2] = send(t + 1, 'server', 'mia', '3 At 12?', through);
    step(last + 1, 'You only have to save the messages and give them numbers. The browser does the rest.');
    return end;
  }
  step(back - .1, 'A WebSocket doesn’t come back by itself. Your own code has to notice the break and connect again.');
  let t = send(send(again, 'mia', 'server', 'switch?') + THINK, 'server', 'mia', 'ok');
  open.push({ a: t, b: NEVER });
  step(t + .5, 'But Mia still misses two messages. So your code also has to ask for everything after number 1.');
  t = send(t + 1.6, 'mia', 'server', 'after 1?', through);
  seen[1] = send(t + .1, 'server', 'mia', '2 Lunch?', through);
  const last = seen[2] = send(t + 1.1, 'server', 'mia', '3 At 12?', through), end = last + 4.5;
  requests.push({ a: again, b: Math.min(end, back + 12) });
  step(last + .8, 'Many WebSocket libraries reconnect for you. But saving the messages and asking for the missing ones is often your job.');
  return end;
}

function twoServers({ requests, seen, open, send, tom, set }: World, step: Step, way: string) {
  step(0, 'One server can’t hold all the connections. So there are two now. Mia is connected to server A, and Tom to server B.');
  open.push({ a: -1, b: NEVER });
  step(3.4, 'Tom writes. His message comes to server B, but Mia isn’t connected there.');
  tom(4.6, 'Lunch?', 'server2');
  let end = 10.5;
  if (way === 'no') step(6.4, 'And server A doesn’t know about it. So Mia gets nothing, although every single part works.');
  else {
    step(6, 'So the servers have to tell each other. Server B passes the message on to all the others, for example with Redis.');
    const t = send(7, 'server2', 'server', 'Lunch?');
    set(t, 'passedOn', true);
    step(t + .4, 'Server A has Mia’s connection, so it can send her the message.');
    const there = seen[0] = send(t + 1.1, 'server', 'mia', 'Lunch?', { open: true });
    step(there + 1, 'One more thing: if server A restarts, all its users reconnect at once. So let each of them wait a short, random time first.');
    end = there + 5.5;
  }
  requests.push({ a: 0, b: end });
  return end;
}

function allFour(w: World, step: Step) {
  const end = 19;
  w.messages.push({ t: 4.7, s: 'Hi!' }, { t: 8.9, s: 'Lunch?' }, { t: 12.2, s: 'At 12?' });
  step(0, 'Four chats, one for each way. Soon, all four servers get the same three messages at the same time.');
  step(4.3, 'The first message. Two chats have an open connection, and long polling has a request waiting. But polling has to ask first.');
  step(8.5, 'Watch the number of requests. Polling asks all the time, and long polling asks again after every message.');
  step(14.8, 'So which one? Rare updates: polling. Only from the server to the browser: server-sent events. Both ways: WebSocket.');
  WAYS.forEach((way, row) => w.chats.push(chat(w, way, way === 'poll' ? .85 : .6, end, row)));
  return end;
}

const RUNS: Record<string, (w: World, step: Step, way: string) => number> = {
  problem: theProblem, ways: (w, step, way) => oneWay(w, step, way as Way), drop: networkBreaks, many: twoServers, all: allFour,
};

export function plan(id: string): LiveStory {
  const [problem, way = ''] = id.split(':'), w = makeWorld(), said: Said[] = [], length = RUNS[problem](w, (from, s) => said.push({ from, s }), way);
  const { flights, messages, requests, seen, open, tomWrote, miaWrote, get, chats } = w;
  return { ...pace(id, said, length, 1.15), problem, way, flights, messages, requests, seen, open, tomWrote, miaWrote, get, chats };
}
