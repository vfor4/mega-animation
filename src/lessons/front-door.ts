import { World, type Proc, type Req } from '../engine/world';
import type { Lesson } from './lesson';
import { ink } from './parts';

const LONG = 34; // The mobile network.
const SHORT = 9; // Inside the data centre.
const BEAT = 34;
const PATIENCE = 140;

function build(start: Record<string, string>): World {
  const w = new World({ hop: SHORT, stations: { gw: { slots: 6, line: 8 }, o1: { slots: 3 }, o2: { slots: 3 }, cust: { slots: 3 }, stock: { slots: 3 } }, start: { ...start, list: 'listed', beat: 0 } });
  let turn = 0;
  const alive = () => w.get('two') === 'ok';
  const NAME: Record<string, string> = { o1: 'Orders', o2: 'Orders, copy 2', cust: 'Customers', stock: 'Stock' };

  function* beat(c: Req): Proc {
    yield* c.go('reg', undefined, 12);
    if (c.kind !== 'o2') return;
    w.put('beat', w.now);
    if (w.get('list') === 'gone') { w.move(1); w.put('list', 'listed'); }
    else { if (w.get('list') === 'listed') w.move(2); w.put('list', 'listed'); }
  }
  w.run((function* (): Proc {
    for (;;) {
      yield* w.wait(BEAT);
      w.spawn('o1', 'o1', beat, { shape: 'check' });
      if (alive()) w.spawn('o2', 'o2', beat, { shape: 'check' });
      const quiet = w.now - w.get('beat');
      if (w.get('list') === 'listed' && quiet > BEAT + 16) { w.move(4); w.put('list', 'silent'); }
      else if (w.get('list') === 'silent' && quiet > PATIENCE) { w.move(6); w.put('list', 'gone'); }
    }
  })());
  w.on('two', (v) => { if (v === 'stopped' && w.get('list') !== 'gone') { w.move(7); w.put('list', 'gone'); } if (v === 'crashed') w.put('beat', w.now); });

  /** The gateway asks the registry for its list. It keeps that list, so there is no trip for each request. */
  const orders = () => (w.get('list') !== 'gone' && turn++ % 2 ? 'o2' : 'o1');
  function* ask(r: Req, at: string, back: string, ms: number): Proc {
    const s = at === 'orders' ? orders() : at;
    yield* r.go(s, `asks ${NAME[s]}`, ms);
    if (s === 'o2') w.move(alive() ? 3 : 5);
    if (s === 'o2' && !alive()) r.fail();
    else { yield* r.in(s, () => r.work(12 + 6 * w.rnd(), `is being answered by ${NAME[s]}`)); r.answer(); }
    yield* r.go(back, r.look === 'fail' ? 'failed, because this copy of Orders is gone' : `brings the answer of ${NAME[s]}`, ms);
  }
  w.traffic(() => (w.get('door') === 'on' ? 0.036 : 0.02), function* (r) {
    const stranger = r.kind === 'stranger' && w.get('login') === 'some';
    if (w.get('door') === 'none') {
      for (const at of ['orders', 'cust', 'stock']) { r.again(); yield* ask(r, at, 'u', LONG); if (r.look === 'fail') { r.done = 'could not show the page'; return; } }
      r.done = `has the whole page after ${Math.round(w.now - r.t0)} ms and three long trips`;
      return;
    }
    yield* r.go('gw', 'is going to the front door', LONG);
    yield* r.in('gw', function* () {
      yield* r.work(4, 'shows its token at the front door');
      if (stranger) { r.quick('was sent away at the front door'); return; }
      const parts = ['orders', 'cust', 'stock'].map((at) => r.send('part', (c) => ask(c, at, 'gw', SHORT)));
      yield* r.idle(w.all(parts), 'waits at the front door for three answers at the same time');
      if (parts.some((p) => p.look === 'fail')) r.fail('could not show the page'); else r.answer();
      yield* r.work(4, 'is put together into one answer');
    }, { say: 'is waiting in line at the front door' });
    yield* r.go('u', stranger ? 'has no token, so it goes back at once' : r.look === 'fail' ? 'is on its way back with an error' : 'is on its way back with everything', LONG);
    if (r.look === 'full') r.done = `has the whole page after ${Math.round(w.now - r.t0)} ms and one long trip`;
  }, { from: 'u', kind: (n) => (n % 3 === 2 ? 'stranger' : 'visitor') });
  return w;
}

export const frontDoor: Lesson = {
  id: 'front-door',
  title: 'The front door',
  heading: 'How an API gateway works',
  idea: 'A phone should not have to know every service. A gateway is one front door for all of them. It checks who you are, finds a healthy copy of each service, and puts the answers together.',
  follow: 'Yellow request',
  start: { door: 'none', login: 'all', two: 'ok' },
  build,
  map: {
    label: 'Animated map. A phone app reaches several services, first directly and then through an API gateway that uses a registry.',
    height: [440, 620],
    nodes: [
      { id: 'u', kind: 'people', name: 'Phones', wide: [0.04, 215], tall: [0.5, 30] },
      { id: 'gw', kind: 'panel', name: 'API gateway', slots: 6, wide: [0.46, 215], tall: [0.5, 210], label: ['below', 'left'], when: ['door', 'on'] },
      { id: 'reg', kind: 'panel', name: 'Registry', wide: [0.5, 45], tall: [0.13, 370], hw: 56, rows: 2, text: (s) => ['Orders', s.v('list') === 'gone' ? 'copy 1' : 'copy 1, copy 2'], label: ['left', 'below'], note: (s) => (s.v('list') === 'silent' ? 'copy 2 is silent' : undefined) },
      { id: 'o1', kind: 'panel', name: 'Orders', slots: 3, wide: [1, 40], tall: [0.13, 540] },
      { id: 'o2', kind: 'panel', name: 'Orders, copy 2', slots: 3, wide: [1, 145], tall: [0.13, 465], label: ['below', 'below'], bad: (s) => ({ crashed: '=Copy 2 crashed', stopped: '=Copy 2 stopped' })[s.v<string>('two') as 'crashed'] },
      { id: 'cust', kind: 'panel', name: 'Customers', slots: 3, wide: [1, 250], tall: [0.52, 540] },
      { id: 'stock', kind: 'panel', name: 'Stock', slots: 3, wide: [1, 355], tall: [0.88, 540] },
    ],
    roads: [
      { a: 'u', b: 'gw' },
      ...(['o1', 'o2', 'cust', 'stock'] as const).map((b, i) => ({ a: 'gw', b, out: [i * 14 - 21, i * 14 - 21] as [number, number], stub: 60 })),
      ...(['o1', 'o2', 'cust', 'stock'] as const).map((b, i) => ({ a: 'u', b, out: [i * 8 - 12, i * 8 - 12] as [number, number], stub: 200, when: ['door', 'none'] as [string, string] })),
      { a: 'reg', b: 'o1', thin: true }, { a: 'reg', b: 'o2', thin: true, out: [12, 12] },
    ],
  },
  trail: {
    label: 'Time trail of the same requests. One row for phones, the gateway, the registry and each service.',
    rows: [{ id: 'u', name: 'Phones', h: 10 }, { id: 'gw', name: 'API gateway', short: 'Gateway', slots: 6 }, { id: 'reg', name: 'Registry: copy 2', short: 'Registry', h: 22, band: { key: 'list', show: (v) => ({ listed: { word: 'on the list', tone: 'pale' as const }, silent: { word: 'silent', tone: 'bad' as const }, gone: null })[v as 'gone'] } }, { id: 'o1', name: 'Orders', slots: 3 }, { id: 'o2', name: 'Orders, copy 2', short: 'Copy 2', slots: 3, band: { key: 'two', show: (v) => (v === 'ok' ? null : { word: v, tone: 'bad' }) } }, { id: 'cust', name: 'Customers', slots: 3 }, { id: 'stock', name: 'Stock', slots: 3 }],
    done: (r) => (r.result === 'fail' ? 'failed' : r.result === 'quick' ? 'sent away' : `${Math.round(r.end! - r.t0)} ms`),
  },
  figures: [
    { name: 'Time for one page', value: (s) => { const all = s.ended(null, 400).filter((r) => r.result === 'full'); return all.length ? `${Math.round(all.reduce((n, r) => n + r.end! - r.t0, 0) / all.length)} ms` : '–'; } },
    { name: 'Long trips for one page', value: (s) => (s.v('door') === 'on' ? '1' : '3') },
    { name: 'Pages shown to visitors', value: (s) => s.good('visitor', 400) },
  ],
  steps: [
    { tab: 'No door', title: 'The phone asks every service itself', text: 'One page needs three answers. The mobile network is slow, so three long trips take a long time. The app also has to know every service, and every service has to check who is asking.', set: { door: 'none', login: 'all', two: 'ok' } },
    { tab: 'One front door', title: 'One front door for all services', text: 'The phone makes one long trip to the gateway. The gateway asks the three services at the same time, over a fast network, and sends back one answer.', set: { door: 'on' } },
    { tab: 'Who are you?', title: 'Check the token at the door', text: 'Every third request now has no valid login. The gateway sends it away at once, and the services never hear about it.', set: { login: 'some' } },
    { tab: 'A copy crashes', title: 'A copy of Orders crashes', text: 'Each copy sends small signs of life to the registry. When copy 2 is silent for too long, it is taken off the list. Until then, some pages fail.', set: { login: 'all', two: 'crashed' } },
    { tab: 'It is back', title: 'Copy 2 starts again', text: 'It tells the registry where it is, and the gateway finds it there. Nobody has to write a new address anywhere.', set: { two: 'ok' } },
  ],
  controls: [
    { key: 'door', name: 'Gateway', options: [['none', 'None'], ['on', 'Installed']] },
    { key: 'login', name: 'Valid login', options: [['all', 'Everybody'], ['some', 'Not all']] },
    { key: 'two', name: 'Orders, copy 2', options: [['ok', 'Runs'], ['crashed', 'Crashed'], ['stopped', 'Stopped']] },
  ],
  key: [['ring', 'request'], ['full', 'answer'], ['quick', 'sent away without a login'], ['fail', 'failed'], ['check', 'sign of life']],
  states: {
    title: 'What the front door does',
    text: 'The gateway takes over work that is the same for all services. <strong>It should know nothing about the business</strong>, or it becomes the next big program.',
    cards: [
      { title: 'Check who is there', drawing: ink.box(30, 6, 90, 52) + ink.node(54, 26, 8) + ink.path('M42 46c2-8 22-8 24 0M80 24h26M80 38h26'), text: 'It checks the token once, at the border. Inside, the services get the name of the user along with the request.' },
      { title: 'Find the service', drawing: ink.node(14) + ink.path('M14 32h44M58 32l60-20M58 32h60M58 32l60 20') + ink.ring(124, 12) + ink.ring(124, 32) + ink.ring(124, 52), text: 'Copies come and go. The registry knows which ones are alive, so the gateway never uses a fixed address.' },
      { title: 'Put it together', drawing: ink.path('M8 12h48M8 32h48M8 52h48M56 12l30 20M56 32h30M56 52l30-20M86 32h54M132 24l8 8-8 8'), text: 'It asks several services at the same time and sends back one answer. For a phone, that saves most of the waiting.' },
    ],
  },
  flow: {
    title: 'How the registry sees copy 2',
    text: 'Finding a healthy copy is called service discovery. The yellow box shows what the registry thinks about copy 2 of Orders right now.',
    label: 'Live state diagram with the states not listed, listed and silent, and seven numbered moves.',
    height: 490,
    boxes: {
      gone: { name: 'Not listed', at: [0, 155], sub: () => ({ text: 'gets nothing' }) },
      listed: { name: 'Listed', at: [1, 155], sub: () => ({ text: 'gets requests' }) },
      silent: { name: 'Silent', at: [0.5, 390], sub: () => ({ text: 'still listed' }) },
    },
    arrows: [
      { from: ['gone', 'r', -0.45], to: ['listed', 'l', -0.45], label: 'here I am' },
      { from: ['listed', 't', -0.68], to: ['listed', 't', -0.36], label: 'still here' },
      { from: ['listed', 't', 0.36], to: ['listed', 't', 0.68], label: 'request' },
      { from: ['listed', 'b', 0.3], to: ['silent', 'r', 0.2], label: 'no sign of life', words: [-18, -8] },
      { from: ['silent', 'b', -0.25], to: ['silent', 'b', 0.25], label: 'request fails', words: [18, -2], reach: 40 },
      { from: ['silent', 'l', 0.2], to: ['gone', 'b', 0], label: 'taken off the list', words: [18, -8] },
      { from: ['listed', 'l', 0.5], to: ['gone', 'r', 0.5], label: 'goodbye', words: [0, 24, 'center'] },
    ],
    state: (s) => s.v('list'),
    live: (s) => ({ listed: s.v('two') === 'ok' ? 'Copy 2 is on the list and gets every second request for Orders.' : 'Copy 2 has crashed, but the registry does not know it yet.', silent: 'Copy 2 has not said anything for a while. It is still on the list, so requests to it fail.', gone: 'Copy 2 is not on the list. Copy 1 gets all requests for Orders.' })[s.v<string>('list')]!,
    controls: ['two'],
    needs: { door: 'on' },
    moves: [
      { title: 'Here I am', text: 'When a copy starts, it sends its address to the registry. It should do that only when it is really ready to work.', set: 'Spring Cloud: <code>spring-cloud-starter-netflix-eureka-client</code>', watch: [{ door: 'on', two: 'stopped' }, '60 ms', { two: 'ok' }] },
      { title: 'Still here', text: 'Each copy sends a sign of life again and again. This is called a heartbeat.', set: 'Eureka: every 30 seconds by default', watch: [{ door: 'on' }] },
      { title: 'It gets a request', text: 'The gateway knows the list and takes turns between the copies. It fetches the list from time to time, not for each request.', watch: [{ door: 'on' }] },
      { title: 'No sign of life', text: 'A heartbeat is missing. It can be a crash, or only a slow network. The registry waits a little before it decides.', watch: [{ door: 'on', two: 'crashed' }] },
      { title: 'A request fails', text: 'The copy is gone, but it is still on the list. A second try with another copy would have helped here.', watch: [{ door: 'on', two: 'crashed' }, 4] },
      { title: 'Taken off the list', text: 'Too many heartbeats are missing. From now on, all requests go to the other copy.', set: 'Eureka: after 90 seconds by default', watch: [{ door: 'on', two: 'crashed' }] },
      { title: 'Goodbye', text: 'A copy that stops on purpose signs off first. Then nobody sends it anything, and no request fails. Compare this with a crash.', watch: [{ door: 'on' }, 3, { two: 'stopped' }] },
    ],
  },
  more: {
    title: 'What the diagram doesn’t show',
    items: [
      ['The door must not break', 'Everything goes through the gateway, so run several copies of it, with a <a href="#/more-servers">load balancer</a> in front.'],
      ['Kubernetes has this built in', 'There, a <code>Service</code> has a fixed name, and Kubernetes keeps the list of healthy copies behind it. You usually don’t need a registry of your own.'],
      ['The token is not the whole story', 'The gateway knows who you are. If you may see <em>this</em> order is a question that only the Orders service can answer.'],
      ['A door for each kind of client', 'A phone needs small answers and a website needs big ones. Some teams build one gateway for each. This is called backend for frontend.'],
      ['Protect against too much', 'The door is a good place to limit how many requests one user may send. The answer is then <code>429 Too Many Requests</code>.'],
      ['What if one of three fails?', 'If Stock doesn’t answer, the gateway can still send the page and leave out that part. Decide which parts are necessary.'],
    ],
  },
  code: {
    title: 'The same front door in Java',
    java: `
@Configuration
class Routes {
    @Bean
    RouteLocator shop(RouteLocatorBuilder builder) {
        return builder.routes()
            .route("orders", r -> r.path("/orders/**").uri("lb://orders"))
            .route("customers", r -> r.path("/customers/**").uri("lb://customers"))
            .route("stock", r -> r.path("/stock/**").uri("lb://stock"))
            .build();
    }

    @Bean
    SecurityWebFilterChain security(ServerHttpSecurity http) {
        return http
            .authorizeExchange(e -> e.anyExchange().authenticated())   // no token, no entry
            .oauth2ResourceServer(o -> o.jwt(Customizer.withDefaults()))
            .build();
    }
}

@RestController
class HomePage {
    private final WebClient web;
    HomePage(@LoadBalanced WebClient.Builder builder) { web = builder.build(); }

    @GetMapping("/home")
    Mono<Home> home() {                                    // three calls at the same time
        return Mono.zip(get("orders"), get("customers"), get("stock"))
            .map(all -> new Home(all.getT1(), all.getT2(), all.getT3()));
    }

    private Mono<String> get(String service) {
        return web.get().uri("http://" + service + "/summary").retrieve()
            .bodyToMono(String.class).timeout(Duration.ofSeconds(2));
    }
}`,
    notes: [
      { text: 'This uses <a href="https://docs.spring.io/spring-cloud-gateway/reference/">Spring Cloud Gateway</a>. The three routes only pass requests on, and <code>/home</code> puts three answers together.' },
      { title: 'What does lb:// mean?', text: 'The name after it is looked up in the registry. Spring then picks one of the healthy copies.' },
      { title: 'Always at the same time', text: 'With <code>Mono.zip</code> you wait for the slowest answer, not for the sum of all three.' },
      { title: 'You can also buy it', text: 'Kong, Envoy, Traefik and all cloud providers have a gateway that needs only configuration.' },
    ],
  },
  points: [
    ['One long trip is enough', 'Let the gateway talk to the services, over the fast network. The phone asks once.'],
    ['Never write down addresses', 'Copies come and go all day. Ask a registry, or let your platform do it.'],
    ['Keep the door thin', 'Login, limits, routes. The rules of the business stay in the services.'],
  ],
  challenge: {
    question: 'Install the gateway. First set copy 2 to Crashed and look at “Pages shown”. Let it run again, and then set it to Stopped. Why is there such a difference?',
    answer: 'A copy that is stopped on purpose says goodbye, so it is off the list at once. A crash says nothing. The registry has to wait for missing signs of life, and in that time every second page fails.',
  },
  sources: [
    ['API gateway', 'https://microservices.io/patterns/apigateway.html', 'Chris Richardson'],
    ['Service registry', 'https://microservices.io/patterns/service-registry.html', 'Chris Richardson'],
    ['Spring Cloud Gateway', 'https://docs.spring.io/spring-cloud-gateway/reference/', 'Spring'],
  ],
};
