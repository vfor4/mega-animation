import { clamp } from '../../draw/svg';
import { CHECKED_WIDTHS, makeScript, type Remark } from '../script';
import { NEVER, pace, type PacedStory, type Said } from '../time';
import { places, spot, type Author, type Feed, type Flight, type User } from './places';

/** Posts are just numbers. A higher number is newer. */
type Posts = number[];
type Facts = Record<Author | Feed, Posts> & Record<`says:${Author | User}`, Remark> & {
  /** The server puts together a feed for this user. */
  collects: { user: number; posts: Posts; ready?: boolean } | null;
  /** Mia's ready feed, together with the posts of the star. */
  merged: Posts | null;
};
/** The star's post is copied 10 million times, from a to b. */
interface Flood { a: number; b: number }

export interface FeedStory extends PacedStory {
  /** The feeds are copied, so they stand ready. */
  copies: boolean;
  flights: Flight[];
  /** When the server reads a list. */
  lookups: number[];
  /** When a post is saved. `own`: in the author's own list. */
  writes: { t: number; own?: boolean }[];
  flood?: Flood;
  /** How many of the 10 million copies are done. */
  flooded(s: number): number;
  get<K extends keyof Facts>(key: K, s: number): Facts[K] | undefined;
}
export const MILLIONS = 10;
type Step = (from: number, s: string) => void;

const newestFirst = (posts: Posts) => posts.toSorted((a, b) => b - a);
const POSTS: Record<Author, Posts> = { author0: [7, 3], author1: [5], author2: [2], author3: [6] };
const [ANNA, STAR]: Author[] = ['author0', 'author3'];

function makeWorld(way: string) {
  const { flights, set, get, fly } = makeScript<Flight, Facts>(CHECKED_WIDTHS.map((W) => places(W)).map((G) => (f: Flight, s: number) => spot(G, f, s))), lookups: number[] = [], writes: FeedStory['writes'] = [];
  for (const [k, posts] of Object.entries(POSTS)) set(-1, k as Author, posts);
  if (way !== 'collect') for (const k of ['feed0', 'feed1', 'feed2'] as const) set(-1, k, way === 'mix' ? [7, 5, 3, 2] : [7, 6, 5, 3, 2]);

  const says = (t: number, k: Author | User, s: string, color?: string) => set(t, `says:${k}`, { s, color });
  const add = (t: number, k: Author | Feed, post: number) => set(t, k, newestFirst([post, ...get(k, t)!]));
  /** The server reads the list of one author. */
  const look = (t: number, a: 'server' | Feed, author: Author) => {
    const asked = fly(t, { a, b: author, s: '?' }, .6), posts = get(author, asked)!;
    lookups.push(asked);
    return { t: fly(asked + .08, { a: author, b: a, s: `${posts[0]}` }, .7), posts };
  };
  return {
    flights, set, get, lookups, writes, says, look,
    /** The server collects the posts of all four authors for one user. Returns when the user has them. */
    collect(t: number, user: number) {
      const k: User = `user${user}`;
      says(t, k, 'opens it');
      const asked = fly(t + .2, { a: k, b: 'server', s: 'feed?' }, .6);
      set(asked, 'collects', { user, posts: [] });
      let end = asked, posts: Posts = [];
      for (let i = 0; i < 4; i++) {
        const found = look(asked + .1 + i * .45, 'server', `author${i}`);
        posts = [...posts, ...found.posts];
        set(found.t, 'collects', { user, posts });
        end = Math.max(end, found.t);
      }
      set(end + .5, 'collects', { user, posts: newestFirst(posts), ready: true });
      const there = fly(end + 1.1, { a: 'server', b: k, s: 'feed' }, .6);
      says(there, k, `${posts.length} posts`);
      set(there, 'collects', null);
      return there;
    },
    /** An author writes a post. Returns when it's saved. */
    write(t: number, author: Author, post: number) {
      says(t, author, 'writes');
      const saved = t + .8;
      add(saved, author, post);
      says(saved, author, '');
      writes.push({ t: saved, own: true });
      return saved;
    },
    copy(t: number, author: Author, feed: number, post: number) {
      const there = fly(t, { a: author, b: `feed${feed}`, s: `${post}` });
      add(there, `feed${feed}`, post);
      writes.push({ t: there });
      return there;
    },
    /** The app asks for the ready feed. */
    ask(t: number, user: number) {
      says(t, `user${user}`, 'opens it');
      const asked = fly(t + .2, { a: `user${user}`, b: `feed${user}`, s: 'feed?' }, .6);
      lookups.push(asked);
      return asked;
    },
    deliver(t: number, user: number, remark: string) {
      const there = fly(t, { a: `feed${user}`, b: `user${user}`, s: 'feed' }, .6);
      says(there, `user${user}`, remark);
      return there;
    },
  };
}
type World = ReturnType<typeof makeWorld>;
/** When the run ends, and when the star's post is copied. */
interface Ending { length: number; flood?: Flood }

function openAndCollect({ collect }: World, step: Step): Ending {
  step(0, 'Mia opens the app. She wants the newest posts from everybody she follows. But the posts are stored author by author.');
  step(3.1, 'The simple way: the server asks for the posts of each author, puts them in order, and sends them to her.');
  const mia = collect(3.2, 0);
  step(mia + .4, 'That was one lookup for each author. Mia follows 4 people. But many people follow 500.');
  step(mia + 4.6, 'And people open the app all the time. Each time, for every user, the same work starts again.');
  return { length: collect(collect(mia + 5, 1) + .3, 2) + 2.5 };
}

function openReadyFeed({ ask, deliver }: World, step: Step): Ending {
  step(0, 'Now every user has a ready feed on the server, like a mailbox. All the posts are in there, already sorted.');
  step(3.6, 'Mia opens the app, and the server only has to read this one list. That’s fast, even if she follows 500 people.');
  let t = deliver(ask(3.8, 0) + .2, 0, '5 posts');
  t = deliver(ask(t + 1.2, 1) + .2, 1, '5 posts');
  t = deliver(ask(t + .6, 2) + .2, 2, '5 posts');
  step(t + .8, 'But somebody has to fill these lists. “Somebody posts” shows when that happens.');
  return { length: t + 6 };
}

function postAndCollect({ write, collect }: World, step: Step): Ending {
  step(0, 'Anna writes a new post. It’s saved once, in her own list, and that’s all.');
  const saved = write(1.8, ANNA, 8);
  step(saved + 2.6, 'So posting is quick and cheap. But the work isn’t gone, it only comes later, when people open the app.');
  const mia = collect(saved + 3.4, 0), tom = collect(mia + .3, 1);
  step(mia + 1.4, 'Mia looked in 4 lists, and then Tom looked in the same 4 lists. It adds up quickly.');
  return { length: tom + 3.5 };
}

function postAndCopy({ write, copy, ask, deliver }: World, step: Step): Ending {
  step(0, 'Anna writes a new post. First, it’s saved in her own list.');
  const saved = write(1.8, ANNA, 8);
  step(saved + 1.6, 'Then it’s copied into the feed of everybody who follows her. Here, that’s Mia, Tom and Lea, so three copies.');
  const copied = Math.max(...[0, 1, 2].map((user) => copy(saved + 2 + user * .9, ANNA, user, 8)));
  step(copied + .9, 'With 200 followers, that’s 200 copies for one post. But people read much more often than they write. So it’s usually worth it.');
  step(copied + 6.4, 'And when Mia opens the app, everything is ready. One lookup, and she’s got the new post too.');
  return { length: deliver(ask(copied + 6.9, 0) + .2, 0, '6 posts') + 3.5 };
}

function starCopies({ write, copy, says }: World, step: Step): Ending {
  step(0, 'The star has 10 million followers. She writes a post, and now that means 10 million copies.');
  const saved = write(1.8, STAR, 8), flood = { a: saved + 1, b: saved + 15 }, annaWrites = saved + 7;
  step(saved + .9, 'Even a fast system needs minutes for that. Mia has got the post already, but Lea is still waiting.');
  copy(saved + 1.4, STAR, 0, 8);
  says(saved + 3, 'user0', 'sees post 8');
  says(saved + 3, 'user2', 'what post?');
  step(annaWrites - .6, 'Now Anna writes something too. She only has three followers, but her post has to wait behind the 10 million copies.');
  write(annaWrites, ANNA, 9);
  says(annaWrites + 1.2, ANNA, 'in line', 'wait');
  says(copy(saved + 11, STAR, 1, 8), 'user1', 'sees post 8');
  says(copy(saved + 13.6, STAR, 2, 8), 'user2', 'sees post 8');
  let t = flood.b + .5;
  step(t - .1, 'Minutes later, it’s Anna’s turn at last. One star has slowed down everybody.');
  says(t, ANNA, '');
  for (let user = 0; user < 3; user++) t = Math.max(t, copy(t + .1 + user * .2, ANNA, user, 9));
  return { length: t + 4, flood };
}

function mixOfBoth({ write, copy, ask, look, deliver, set, get }: World, step: Step): Ending {
  step(0, 'The star’s post isn’t copied at all. It’s only saved in her own list, so she’s done right away.');
  let t = write(1.8, STAR, 8);
  step(t + 2, 'Anna’s post is copied as always. She only has three followers, so that’s quick.');
  t = write(t + 2.6, ANNA, 9);
  for (let user = 0; user < 3; user++) t = Math.max(t, copy(t + .3 + user * .1, ANNA, user, 9));
  step(t + 1, 'When Mia opens the app, the server takes her ready feed. Then it also looks into the star’s list, and puts both together.');
  const found = look(ask(t + 1.6, 0) + .3, 'feed0', STAR);
  set(found.t + .3, 'merged', newestFirst([...get('feed0', NEVER)!, ...found.posts]));
  t = deliver(found.t + 1.4, 0, '7 posts');
  set(t + .4, 'merged', null);
  step(t + .8, 'So normal posts are copied, and the posts of a few stars are collected. Twitter built it like this, too.');
  return { length: t + 6 };
}

const RUNS: Record<string, (w: World, step: Step) => Ending> = {
  'open:collect': openAndCollect, 'open:copy': openReadyFeed, 'post:collect': postAndCollect, 'post:copy': postAndCopy, 'star:copy': starCopies, 'star:mix': mixOfBoth,
};

export function plan(id: string): FeedStory {
  const way = id.split(':')[1], w = makeWorld(way), said: Said[] = [], { length, flood } = RUNS[id](w, (from, s) => said.push({ from, s }));
  return {
    ...pace(id, said, length, 1.15), copies: way !== 'collect', flights: w.flights, lookups: w.lookups, writes: w.writes, get: w.get, flood,
    flooded: (s) => (flood ? Math.round(MILLIONS * 1e6 * clamp((s - flood.a) / (flood.b - flood.a))) : 0),
  };
}
