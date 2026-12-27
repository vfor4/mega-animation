import { chipWidth, walk, type Point } from '../../draw/parts';
import { ease } from '../../draw/svg';
import { progress, type Spot, type Timed } from '../script';

export type Party = 'login' | 'browser' | 'app' | 'api' | 'thief';
export const PARTIES: Party[] = ['login', 'browser', 'app', 'api', 'thief'];
/** Something on its way. `bad`: in the wrong hands, or a no. */
export interface Flight extends Timed { a: Party; b: Party; s: string; bad?: boolean }
export interface Area { x: number; y: number; w: number; h: number }

const middle = (r: Area) => r.x + r.w / 2, bottom = (r: Area) => r.y + r.h;

/** Where everybody stands: the login server on top, below it the browser, the app and the API, and the thief at the bottom. */
export function places(W: number, thief: boolean) {
  const narrow = W < 560, loginH = 62, h = 128, y = loginH + (narrow ? 50 : 64), w = narrow ? 106 : Math.round(W * .257), gap = narrow ? W - 2 * w : Math.round(W * .145), appX = w + gap;
  const login = { x: 0, y: 0, w: W, h: loginH }, browser = { x: 0, y, w, h }, app = { x: appX, y, w, h }, low = y + h + 44;
  const api = narrow ? { x: appX, y: low, w, h: 76 } : { x: appX + w + gap, y, w: W - appX - w - gap, h };
  const thiefArea = narrow ? { x: 0, y: low, w: 156, h: 76 } : { x: 0, y: y + h + 50, w: W, h: 58 };
  return { narrow, y, gap, areas: { login, browser, app, api, thief: thiefArea } satisfies Record<Party, Area>, H: narrow ? low + 76 : thief ? y + h + 108 : y + h };
}
export type Places = ReturnType<typeof places>;

function route(G: Places, f: Flight, w: number): Point[] {
  const { narrow, y, gap, areas: { login, browser, app, api, thief } } = G;
  const down = (x: number, top: Area, low: Area): Point[] => [[x, bottom(top) + 13], [x, low.y - 13]], across = (left: Area, right: Area, cy: number): Point[] => [[left.x + left.w + w / 2 + 4, cy], [right.x - w / 2 - 4, cy]];
  /** One way for each pair, from the first to the second. */
  const ways: [Party, Party, () => Point[]][] = [
    ['login', 'browser', () => down(middle(browser), login, browser)],
    ['login', 'app', () => down(middle(app), login, app)],
    ['browser', 'app', () => across(browser, app, y + 66)],
    ['login', 'api', () => (narrow ? [[app.x - w / 2 - 4, bottom(login) + 13], [app.x - w / 2 - 4, api.y + 20]] : down(middle(api), login, api))],
    ['login', 'thief', () => down(narrow ? 140 : browser.w + gap / 2, login, thief)],
    ['browser', 'thief', () => down(middle(browser), browser, thief)],
    ['app', 'api', () => (narrow ? down(middle(api), app, api) : across(app, api, y + 66))],
    narrow ? ['thief', 'api', () => across(thief, api, api.y + 54)] : ['api', 'thief', () => down(middle(api), api, thief)],
  ];
  const [first, , points] = ways.find(([a, b]) => (a === f.a && b === f.b) || (a === f.b && b === f.a))!;
  return first === f.a ? points() : points().reverse();
}

export function spot(G: Places, f: Flight, s: number): Spot {
  const w = chipWidth(f.s, G.narrow), [x, y] = walk(route(G, f, w), ease(progress(f, s)));
  return { x, y, w, h: 19 };
}
