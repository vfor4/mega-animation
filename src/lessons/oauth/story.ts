import { CHECKED_WIDTHS, makeScript, type Remark } from '../script';
import { pace, type PacedStory, type Said } from '../time';
import { places, spot, type Flight, type Party } from './places';

/** Something that somebody has: a token, a code, a password. `stolen`: in the wrong hands. */
export interface Item { label: string; state: 'ok' | 'dead' | 'stolen' }
type Facts = Record<`says:${Party}`, Remark> & Record<`${Party}/${string}`, Item | null>;
/** How long a token or a code is valid, and why it ends. */
export interface Token { name: string; a: number; b?: number; why?: string; thief?: boolean }
/** Somebody shows a token, and it's accepted or not. */
export interface Use { name: string; s: number; ok: boolean }

export interface OAuthStory extends PacedStory {
  problem: string; way: string;
  thief: boolean;
  flights: Flight[];
  tokens: Token[];
  uses: Use[];
  says(who: Party, s: number): Remark | undefined;
  /** What somebody has right now, in the order in which it came. */
  has(who: Party, s: number): Item[];
}
type Step = (from: number, s: string) => void;

function makeWorld(problem: string, thief: boolean) {
  const { flights, set, get, fly } = makeScript<Flight, Facts>(CHECKED_WIDTHS.map((W) => places(W, thief)).map((G) => (f: Flight, s: number) => spot(G, f, s)));
  const names: Partial<Record<Party, string[]>> = {}, tokens: Token[] = [], uses: Use[] = [];
  const send = (t: number, a: Party, b: Party, s: string, bad = false) => fly(t, { a, b, s, bad }, .95);
  const says = (t: number, who: Party, s: string, color?: string) => set(t, `says:${who}`, { s, color });
  const give = (t: number, who: Party, name: string, label = name, state: Item['state'] = 'ok') => {
    const all = (names[who] ??= []);
    if (!all.includes(name)) all.push(name);
    set(t, `${who}/${name}`, { label, state });
  };
  const use = (t: number, name: string, ok = true) => uses.push({ name, s: t, ok });

  /** Asks the API with a token, and gets the data or a no. `asks`: the API asks the login server first. */
  const call = (t: number, who: 'app' | 'thief', name: string, ok = true, asks = false) => {
    const isThief = who === 'thief', service = problem === 'service';
    let u = send(t, who, 'api', 'access', isThief);
    says(u, 'api', asks ? 'asks' : 'checks it');
    if (asks) u = send(send(u + .1, 'api', 'login', 'valid?') + .2, 'login', 'api', ok ? 'yes' : 'no', !ok);
    else u += .7;
    use(u, name, ok);
    says(u, 'api', ok ? 'token is fine' : 'refused: 401', ok ? undefined : 'fail');
    u = send(u + .1, 'api', who, ok ? (service ? 'orders' : isThief ? 'data' : 'calendar') : 'no', !ok || isThief);
    if (!ok) says(u, who, 'gets nothing');
    else if (isThief) says(u, who, 'reads the calendar', 'fail');
    else says(u, who, service ? 'has the orders' : 'has the calendar');
    return u;
  };
  return {
    flights, tokens, uses, send, says, give, use, call,
    drop: (t: number, who: Party, name: string) => set(t, `${who}/${name}`, null),
    /** A token or a code is valid from now on. */
    start: (t: number, name: string, isThief = false) => tokens.push({ name, a: t, thief: isThief }),
    end: (t: number, name: string, why: string) => Object.assign(tokens.find((x) => x.name === name)!, { b: t, why }),
    remark: (who: Party, s: number) => get(`says:${who}`, s),
    has: (who: Party, s: number) => (names[who] ?? []).flatMap((name) => get(`${who}/${name}`, s) ?? []),
  };
}
type World = ReturnType<typeof makeWorld>;

/** Each run returns when it ends. */
function normalLogin(w: World, step: Step) {
  const { send, says, give, drop, use, start, end, call } = w;
  give(-1, 'login', 'password');
  give(-1, 'app', 'secret');
  says(-1, 'app', 'needs calendar');
  step(0, 'Your app wants to show Mia’s calendar, which is stored at another company. But she shouldn’t give your app her password.');
  step(3, 'So your app sends her browser to the login server. She types her password there, and only there.');
  let t = send(3.2, 'app', 'browser', 'redirect');
  says(t, 'browser', 'login page');
  t = send(t + 1.6, 'browser', 'login', 'password');
  says(t, 'login', 'password is right');
  step(t + .8, 'The login server sends the browser back to your app, with a code. It only works once, and only for a short time.');
  t += 1.2;
  give(t, 'login', 'code');
  start(t, 'code');
  t = send(t + .3, 'login', 'browser', 'code');
  give(t, 'browser', 'code');
  says(t, 'browser', 'goes back');
  t = send(t + .4, 'browser', 'app', 'code');
  give(t, 'app', 'code');
  drop(t, 'browser', 'code');
  says(t, 'browser', 'waits');
  step(t + .8, 'Now your app talks to the login server directly. It shows the code and its own secret, and gets two tokens.');
  t = send(t + 1.2, 'app', 'login', 'code');
  t = send(t, 'app', 'login', 'secret');
  says(t, 'login', 'both are right');
  use(t, 'code');
  end(t, 'code', 'used');
  give(t, 'login', 'code', 'code', 'dead');
  drop(t, 'app', 'code');
  t += .4;
  start(t, 'access');
  start(t, 'refresh');
  give(t, 'login', 'refresh');
  give(send(t, 'login', 'app', 'access'), 'app', 'access');
  t = send(t + .3, 'login', 'app', 'refresh');
  give(t, 'app', 'refresh');
  step(t + .8, 'With the access token, your app asks the API for the calendar. The refresh token is for later, when the access token expires.');
  t = call(t + 1.2, 'app', 'access');
  step(t + .6, 'Your app never saw the password. And the browser never saw a token, it only has a normal session with your app.');
  t = send(t + .9, 'app', 'browser', 'session');
  give(t, 'browser', 'session');
  says(t, 'browser', 'sees calendar');
  return t + 4.5;
}

function stolenCode(w: World, step: Step, way: string) {
  const { send, says, give, drop, use, start, end, call } = w;
  give(-1, 'login', 'password');
  /** Mia logs in, and the code ends up here. */
  const login = (t: number, to: 'app' | 'thief') => {
    let u = send(t, 'browser', 'login', 'password');
    give(u + .3, 'login', 'code');
    u = send(u + .4, 'login', 'browser', 'code');
    give(u, 'browser', 'code');
    u = send(u + .4, 'browser', to, 'code', to === 'thief');
    give(u, to, 'code', 'code', to === 'thief' ? 'stolen' : 'ok');
    drop(u, 'browser', 'code');
    return u;
  };

  if (way === 'no') {
    step(0, 'A phone app can’t keep a secret, because anybody can take it apart. So whoever brings the code gets the tokens.');
    step(3, 'Mia logs in as usual. But there’s a bad app on her phone, and it catches the code on the way back.');
    says(3, 'browser', 'login page');
    let t = login(3.6, 'thief');
    start(t - 2.6, 'code');
    says(t, 'thief', 'has the code', 'fail');
    says(t, 'browser', 'lost the code');
    step(t + .8, 'The thief brings the code to the login server. The code is right, so he gets the access token.');
    t = send(t + 1.3, 'thief', 'login', 'code', true);
    use(t, 'code');
    end(t, 'code', 'used');
    give(t, 'login', 'code', 'code', 'dead');
    drop(t, 'thief', 'code');
    says(t, 'login', 'code is right');
    start(t + .4, 'access', true);
    t = send(t + .4, 'login', 'thief', 'access', true);
    give(t, 'thief', 'access', 'access', 'stolen');
    step(t + .4, 'And now he can read Mia’s calendar. The login server can’t see that anything is wrong.');
    return call(t + .8, 'thief', 'access') + 4;
  }

  give(-1, 'app', 'verifier');
  step(0, 'With PKCE, the app makes up a random text for every login, the verifier. At the start, it only sends a hash of it.');
  let t = send(send(2.4, 'app', 'browser', 'hash') + .2, 'browser', 'login', 'hash');
  give(t, 'login', 'hash');
  step(t + .8, 'Mia logs in, and the bad app catches the code again.');
  says(t + .8, 'browser', 'login page');
  t = login(t + 1.2, 'thief');
  start(t - 2.6, 'code');
  says(t, 'thief', 'has the code', 'fail');
  says(t, 'browser', 'lost the code');
  step(t + .7, 'But now the login server also wants the verifier. The thief only has the code, and he can’t work it out from the hash.');
  t = send(t + 1.2, 'thief', 'login', 'code', true);
  says(t, 'login', 'no verifier, no token', 'fail');
  use(t, 'code', false);
  end(t, 'code', 'refused');
  give(t, 'login', 'code', 'code', 'dead');
  t = send(t + .5, 'login', 'thief', 'no', true);
  says(t, 'thief', 'gets nothing');
  give(t, 'thief', 'code', 'code', 'dead');
  step(t + .9, 'Mia logs in again. This time, her app gets the code and sends it with the verifier.');
  says(t + 1, 'login', '');
  t = login(t + 1.3, 'app');
  start(t - 2.6, 'code 2');
  says(t, 'browser', 'waits');
  t = send(t + .5, 'app', 'login', 'code');
  t = send(t, 'app', 'login', 'verifier');
  use(t, 'code 2');
  end(t, 'code 2', 'used');
  give(t, 'login', 'code', 'code', 'dead');
  drop(t, 'app', 'code');
  step(t + .1, 'The login server makes the hash itself and compares. It’s the same, so this must be the app that started the login.');
  says(t + .2, 'login', 'the hashes are the same');
  t += 1;
  start(t, 'access');
  t = send(t, 'login', 'app', 'access');
  give(t, 'app', 'access');
  says(t, 'app', 'is logged in');
  return t + 4;
}

function twoServices(w: World, step: Step) {
  const { send, says, give, start, end, call } = w;
  give(-1, 'app', 'secret');
  says(-1, 'app', 'needs orders');
  step(0, 'Every night, a report service needs data from another service. There’s no user who could log in.');
  step(3, 'So the service logs in as itself. It sends its own ID and secret to the login server, and gets an access token.');
  let t = send(3.4, 'app', 'login', 'secret');
  says(t, 'login', 'secret is right');
  start(t + .4, 'access');
  t = send(t + .4, 'login', 'app', 'access');
  give(t, 'app', 'access');
  step(t + .8, 'The token says which service this is and what it may do. The API checks it, and sends the data.');
  t = call(t + 1.2, 'app', 'access');
  step(t + .6, 'The service keeps the token and uses it for the next calls too. It doesn’t need a new one every time.');
  t = call(call(t + 1, 'app', 'access') + .6, 'app', 'access');
  end(t + .8, 'access', 'expired');
  give(t + .8, 'app', 'access', 'access', 'dead');
  step(t + .8, 'When it expires, the service simply logs in again. That’s why there’s no refresh token here.');
  t = send(t + 1.6, 'app', 'login', 'secret');
  start(t + .4, 'access 2');
  t = send(t + .4, 'login', 'app', 'access');
  give(t, 'app', 'access', 'access 2');
  return t + 3.5;
}

function tokenExpires(w: World, step: Step, way: string) {
  const { send, says, give, drop, use, start, end, call } = w, ACCESS = 'access 1', REFRESH = 'refresh 1', NEW_ACCESS = 'access 2', NEW_REFRESH = 'refresh 2';
  for (const name of [ACCESS, REFRESH]) {
    give(-1, 'app', name);
    start(0, name);
  }
  give(-1, 'login', REFRESH);
  /** The login server takes the old refresh token and gives out two new tokens. */
  const renew = (t: number, to: 'app' | 'thief') => {
    const isThief = to === 'thief', state = isThief ? 'stolen' : 'ok';
    use(t, REFRESH);
    end(t, REFRESH, 'used');
    give(t, 'login', REFRESH, REFRESH, 'dead');
    if (!isThief) drop(t, 'app', ACCESS);
    drop(t, to, REFRESH);
    give(t + .3, 'login', NEW_REFRESH);
    start(t + .3, NEW_ACCESS, isThief);
    start(t + .3, NEW_REFRESH, isThief);
    give(send(t + .3, 'login', to, 'access', isThief), to, NEW_ACCESS, NEW_ACCESS, state);
    const there = send(t + .6, 'login', to, 'refresh', isThief);
    give(there, to, NEW_REFRESH, NEW_REFRESH, state);
    return there;
  };

  if (way === 'ok') {
    step(0, 'Your app has two tokens. The access token is only valid for a short time, the refresh token for much longer.');
    step(2.4, 'The app sends the access token with every call to the API. Everything works.');
    let t = call(call(2.6, 'app', ACCESS) + .8, 'app', ACCESS);
    end(t + .9, ACCESS, 'expired');
    give(t + .9, 'app', ACCESS, ACCESS, 'dead');
    step(t + .8, 'Then the access token expires, and the API refuses it.');
    t = call(t + 1.4, 'app', ACCESS, false);
    step(t + .6, 'So the app sends the refresh token to the login server, and gets two new tokens. Mia doesn’t notice anything.');
    t = renew(send(t + 1, 'app', 'login', 'refresh'), 'app');
    step(t + .7, 'The old refresh token is used up now, because each one works only once. Why? Try it with a thief.');
    return call(t + 1, 'app', NEW_ACCESS) + 3.5;
  }

  give(-1, 'thief', REFRESH, REFRESH, 'stolen');
  says(-1, 'thief', 'found it in a log', 'fail');
  step(0, 'A thief has got the refresh token, for example from a log file. Your app doesn’t know anything about it.');
  step(3.1, 'He’s faster than the app and uses it first. The login server gives him two new tokens.');
  let t = renew(send(3.4, 'thief', 'login', 'refresh', true), 'thief');
  says(t, 'thief', 'has two new tokens', 'fail');
  end(t + .8, ACCESS, 'expired');
  give(t + .8, 'app', ACCESS, ACCESS, 'dead');
  step(t + .9, 'Later, your app sends the same refresh token. But it was already used, so two people must have it.');
  t = send(t + 1.6, 'app', 'login', 'refresh');
  use(t, REFRESH, false);
  says(t, 'login', 'used twice!', 'fail');
  step(t + .6, 'The login server can’t know which one is the thief. So it stops all of these tokens, and Mia has to log in again.');
  t += 1;
  end(t, NEW_REFRESH, 'stopped');
  give(t, 'login', NEW_REFRESH, NEW_REFRESH, 'dead');
  give(t, 'thief', NEW_REFRESH, NEW_REFRESH, 'dead');
  t = send(t + .2, 'login', 'app', 'no', true);
  give(t, 'app', REFRESH, REFRESH, 'dead');
  says(t, 'app', 'log in again');
  step(t + .8, 'The thief’s refresh token is dead now. If the API doesn’t ask, his access token still works, but only until it expires.');
  t = send(t + 1.2, 'thief', 'login', 'refresh', true);
  use(t, NEW_REFRESH, false);
  t = send(t + .3, 'login', 'thief', 'no', true);
  end(t + 1.6, NEW_ACCESS, 'expired');
  give(t + 1.6, 'thief', NEW_ACCESS, NEW_ACCESS, 'dead');
  says(t + 1.6, 'thief', 'has nothing left');
  return t + 5;
}

function logout(w: World, step: Step, way: string) {
  const { send, says, give, drop, start, end, call } = w, asks = way === 'ask';
  for (const name of ['access', 'refresh']) {
    give(-1, 'app', name);
    start(0, name);
  }
  give(-1, 'login', 'refresh');
  if (asks) give(-1, 'login', 'access');
  step(0, asks
    ? 'Here the token is just a random text. It says nothing by itself, so the API has to ask the login server on every call.'
    : 'Here the access token is a JWT. It has a signature, so the API can check it alone, without asking anybody.');
  let t = call(2, 'app', 'access', true, asks);
  step(t + .6, `Somebody has stolen the access token. So Mia logs out, and the login server deletes ${asks ? 'both tokens' : 'the refresh token'}.`);
  give(t + .6, 'thief', 'access', 'access', 'stolen');
  says(t + .6, 'thief', 'has a copy', 'fail');
  t = send(t + 2.2, 'app', 'login', 'log out');
  says(t, 'login', 'logged out');
  for (const name of asks ? ['refresh', 'access'] : ['refresh']) {
    give(t, 'login', name, name, 'dead');
    end(t, name, 'deleted');
  }
  drop(t, 'app', 'access');
  drop(t, 'app', 'refresh');
  says(t, 'app', 'logged out');
  if (asks) {
    step(t + .8, 'Then the thief comes. The API asks, and the login server says no. So a stolen token stops working right away.');
    t = call(t + 1.2, 'thief', 'access', false, true);
    give(t, 'thief', 'access', 'access', 'dead');
    step(t + .8, 'The price: one more request for every call. And if the login server is down, the API can’t check anything.');
    return t + 4.5;
  }
  step(t + .8, 'But the API doesn’t know that. The signature is still right, so the thief gets Mia’s calendar.');
  t = call(t + 1.2, 'thief', 'access');
  end(t + 1.8, 'access', 'expired');
  give(t + 1.8, 'thief', 'access', 'access', 'dead');
  step(t + 1.7, 'It only stops when the token expires. That’s why an access token should only live for a few minutes.');
  return call(t + 2.4, 'thief', 'access', false) + 3;
}

const RUNS: Record<string, (w: World, step: Step, way: string) => number> = { code: normalLogin, stolen: stolenCode, service: twoServices, expire: tokenExpires, logout };

export function plan(id: string): OAuthStory {
  const [problem, way = ''] = id.split(':'), thief = problem === 'stolen' || problem === 'logout' || way === 'thief', w = makeWorld(problem, thief), said: Said[] = [];
  const length = RUNS[problem](w, (from, s) => said.push({ from, s }), way);
  return { ...pace(id, said, length, 1.15), problem, way, thief, flights: w.flights, tokens: w.tokens, uses: w.uses, says: w.remark, has: w.has };
}
