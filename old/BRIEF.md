# Brief

Build a website that teaches system design with live, interactive animations.
`reference.html` is a working demo of the style: Live traffic, Time trail and
Grow in steps. Match its behaviour and quality, but organise the code properly.
It has no HTTP lesson and no code view, so design those two in the same look.

## Agreed changes to the brief

- Browser checks happen in Chrome only. Firefox, Safari and real phones are not
  tested, so say so with each stage.
- The owner handles git.
- Slider handles are black or white, not yellow, so yellow only means "look here".
- In scripted lessons the time axis stays fixed and a "now" line moves across it.
  Traffic lessons keep the scrolling trail.
- A browser cannot run Java. A small TypeScript twin runs instead and names the
  Java line for each step.
- Lesson 1 ends without a database, so lesson 2 adds it as its first step.
- The lesson overview at `#/` and the Lessons menu on every page were built early,
  after lesson 2. The live map at the top of the home page is skipped. Build it
  only when the owner asks for it.
- The timeline is hidden at first in every lesson. A button shows it.
- Lesson 3 covers its whole topic at once: standby, failover, read replica and
  sharding. The servers, load balancer and cache of lesson 2 become one box there.
- Writes are drawn as small pages. The number in a database counts its writes.
- Code lessons have no timeline. The slider counts highlighted lines instead.
- When there is no room for all classes, only the running class is shown, with
  the interface it keeps.
- The Java on screen must be real: a test compiles and runs it and compares the
  result with the TypeScript twin. Without Java installed, that test is skipped.
- No new unit tests, and do not run the old ones. They stay in the project.
  The owner reviews each lesson. Only confirm in Chrome that it works.
- Microservices lessons: "When a service fails" and "Messages" use live traffic.
  The other seven are told in steps. A timeline is offered only where it helps.
- The step text keeps room for its longest version, so the map never moves.
- Microservices lessons end with "Read more" links to microservices.io. The texts
  and drawings are our own.
- Pages live at `#/lesson-name`. Fonts ship with the site.

## Stack

- Vite + TypeScript, no UI framework. Canvas 2D for the animations.
- Static site, no backend. Vitest for tests.

## Architecture (most important)

- One log, many drawings. A log says what was where, from when to when.
- A log can come from three sources: a script (fixed steps), the traffic
  simulation, or a code trace.
- Every view is a function of (log, time t). This is what makes rewind work.
- One player for all lessons: clock, play, pause, rewind, speed.
- The simulation draws nothing. It uses an event queue and a seeded random
  generator, so runs are repeatable.
- Folders: player/, sim/, views/ (map, trail, code), lessons/ (one file each), ui/.
- A lesson is mostly configuration or a script: parts, steps, traffic, text.

## Four animation styles

1. **Live traffic:** the system stays still like a map. Requests move along roads.
   Hollow dot = request, filled dot = answer, red diamond = failed.
   Servers have slots that fill up, and a visible queue in front.
2. **Time trail:** one row per part, time runs left to right, and every request
   leaves a line. Dark bar = work, pale bar = waiting for another part.
   Under a map, it uses the same clock and the same requests as the map.
3. **Grow in steps:** each step adds or changes one thing and shows the problem
   that the next step fixes. The reader clicks Next.
4. **Code + objects** (design patterns only): Java code on the left, objects on
   the right. On phones, code goes on top. Each step highlights one line while the
   call moves between objects. The reader can swap a part and run it again.

## Animation rules

- Yellow marks the one thing to follow. The rest stays grey. In traffic lessons,
  tapping a dot follows that request instead.
- Parts never bounce or glow. Only requests, calls and real changes move.
- Always offer pause, rewind and speed. Traffic lessons also offer a traffic
  slider and a way to slow down or break a part.
- New parts appear one group at a time, with gentle easing.
- A short sentence always says what the yellow item is doing now.
- No 3D and no GIFs. No autoplay when the user prefers reduced motion.

## Lessons: systems track (in this order)

1. One request: DNS, TCP, TLS, HTTP request and response, reusing a connection
2. More servers: overload, load balancer, health checks, cache
3. Database: master and standby, failover, read replicas, sharding
4. System design: URL shortener, chat, news feed

## Lessons: microservices track (agreed 2026-12-26, build all 8 in one go)

Example for all lessons: an online shop with orders, customers, payments, stock.

1. Splitting up: monolith, services, one database per service, moving out piece
   by piece, when not to split
2. The front door: API gateway, service discovery, access token
3. Waiting for each other: direct calls, one failure stops everything,
   "accepted now, finished later"
4. When a service fails: timeout, retry, circuit breaker
5. Messages: queue, publish and subscribe, events
6. No lost messages: transactional outbox, handling the same message twice
7. Saga: many steps across services, undo steps when one fails
   Added on 2026-12-26, right after it: "When a saga goes wrong" (undo in reverse,
   an undo that fails, steps that are safe to repeat, a leader that crashes, two
   orders at once, the point of no return).
8. Reading from many services: API composition, CQRS, keeping a local copy

Only if the owner asks: event sourcing, finding problems, safe releases.
Source of the patterns: microservices.io. Text and drawings are our own.

## Lessons: design patterns track

- Strategy, Observer, Proxy, State, Decorator, Factory.
- Link to the system lesson where the idea appears:
  Strategy = how a load balancer picks a server, Proxy = cache in front of a
  database, Observer = publish and subscribe, State = circuit breaker.

## Every lesson

- One-sentence idea, guided steps, free play, three key points, one challenge.
- In the systems track, start from the picture the last lesson ended with.

## Facts the lessons must get right

- First HTTPS visit: DNS lookup, TCP handshake (1 round trip), TLS 1.3 handshake
  (1 round trip), then the HTTP request and response (1 round trip).
- A second request on the same open connection skips DNS, TCP and TLS.
- The master handles all writes and copies them to the standby. The standby takes
  over if the master dies. With asynchronous copying, a write that was not copied
  yet is lost. Show that moment.
- A read replica answers reads and can be slightly behind the master.
- Mark all invented times as examples.

## Home page

- A live map running at the top, then the two tracks with their lessons.

## Design

- Clean and calm: white page, light grey map, white roads, near-black text.
  Yellow #ffd84a means "look here" and nothing else. Red only for failures.
- Font: Manrope, and a readable monospace font for code.
- Support light and dark mode.
- Plain, short English for readers who are new to system design.
- On phones the map runs top to bottom. No sideways page scrolling at 360px.
- Buttons at least 44px high, full keyboard use, visible focus.

## Tests

- No gaps in a request's log, and no request in two slots at once.
- Nobody waits while a slot is free, and a dead server does no work.
- Drawing the same time t twice gives the same picture.
- The HTTP script shows the right number of round trips.

## How to work

1. Plan first, then wait for an OK. (Done.)
2. Build the player and the "One request" lesson only. Then stop.
3. After each approval, build the next one and stop again:
   a. Load balancer, with the traffic simulation
   b. Master and standby, with failover
   c. Strategy pattern, with the code view
   d. The home page, then the remaining lessons one at a time
4. Check each lesson on desktop and phone size. Say what could not be tested.
