/** 24 users, four servers, and three rules that say who belongs where. */

export type Server = 'A' | 'B' | 'C' | 'D';
export const SERVERS: Server[] = ['A', 'B', 'C', 'D'];
export const USERS = Array.from({ length: 24 }, (_, i) => i + 1);
export const SLOTS = 16;

/** The places of the users on the ring, from 0 to 1, clockwise from the top. User 1 comes first. */
const USER_PLACES = [
  .5611, .9323, .8092, .7247, .8554, .3156, .482, .1897, .6899, .1083, .4364, .1497,
  .9013, .272, .6447, .2306, .7754, .9813, .5194, .0237, .6057, .0653, .353, .393,
];
export const placeOf = (user: number) => USER_PLACES[user - 1];
export const slotOf = (user: number) => Math.floor(placeOf(user) * SLOTS);

export interface RingPlace { server: Server; at: number }
const ring = (...places: [Server, number][]): RingPlace[] => places.map(([server, at]) => ({ server, at }));
export const THREE_ON_RING = ring(['A', .3343], ['B', .6673], ['C', .0025]);
export const FOUR_ON_RING = [...THREE_ON_RING, ...ring(['D', .8784])];
export const ONE_PLACE_EACH = ring(['A', .2513], ['B', .5007], ['C', .7501], ['D', .0025]);
export const MANY_PLACES_EACH = ring(
  ['D', .0229], ['B', .0808], ['D', .1573], ['C', .2304], ['A', .2793], ['B', .3384], ['C', .421], ['D', .4659],
  ['A', .5255], ['C', .5829], ['D', .6629], ['B', .7271], ['A', .7768], ['B', .8491], ['C', .908], ['A', .9726],
);

export type Rule =
  /** The remainder of the ID. */
  | { kind: 'remainder'; count: number }
  /** The next server, clockwise. */
  | { kind: 'ring'; places: RingPlace[] }
  /** A list says which server has which slot. */
  | { kind: 'slots'; owners: Server[] };

export const wrap = (x: number) => ((x % 1) + 1) % 1;
export const nextOnRing = (user: number, places: RingPlace[]) => places.map((p) => ({ ...p, distance: wrap(p.at - placeOf(user)) })).sort((a, b) => a.distance - b.distance)[0];

export function serverOf(user: number, rule: Rule): Server {
  switch (rule.kind) {
    case 'remainder': return SERVERS[user % rule.count];
    case 'ring': return nextOnRing(user, rule.places).server;
    case 'slots': return rule.owners[slotOf(user)];
  }
}
