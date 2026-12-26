# Brief

Build a website that teaches system design with live, interactive animations.
The model for every lesson is the page "Circuit breaker, animated". The lesson
`src/lessons/circuit-breaker.ts` is that page, rebuilt inside this project.
The brief before 2026-12-26 is in `old/BRIEF.md`, and its code is in `old/src`.

## One lesson, one running system

A lesson is not a film. It is a small system that runs all the time. Everything on
the page shows the same system at the same moment. From top to bottom:

1. **Heading and idea.** The problem and the idea, in two or three short sentences.
2. **Steps.** Each step changes settings of the running system and shows the problem
   that the next step solves. Nothing starts from the beginning.
3. **Live map.** Requests move along roads. Hollow dot = request, filled dot =
   answer, red diamond = failed, small page = something to save or a message.
4. **Time trail.** The same requests, one row for each part, time from left to right.
   A button hides it. The choice is remembered and counts for all lessons.
5. **Figures and controls.** Three numbers, every setting of the steps, speed, rewind.
6. **Cards.** The three words or states that the lesson is about.
7. **State diagram.** Live, with numbered moves. Each move has a short text and
   "Watch it happen", which starts a new system and goes to that moment.
8. **What the diagram doesn't show.** Six things from practice.
9. **Java.** Real code with notes.
10. **Remember three things**, **Try this** with a hidden answer, and **Sources**.

## Architecture

- Vite + TypeScript, no UI framework, Canvas 2D. A static site without a backend.
- One log, many drawings. `engine/world.ts` runs the system and writes down what was
  where and when. Every view is a function of (world, time t), so rewind always works.
- A request is a generator that reads like a story: go there, wait for a place, work,
  come back. Each part of the story carries its own sentence.
- The engine draws nothing. It has an event queue and a seeded random generator, so
  every run is repeatable.
- `engine/` world and snapshot, `views/` map, trail and diagram, `ui/` the page and the
  one clock, `lessons/` one file for each lesson. `lessons/lesson.ts` describes a
  lesson, and `lessons/catalog.ts` puts them in order.
- To add a lesson, write one file and add it to the catalog. No view knows a lesson.

## Lessons

- **Systems:** one request, more servers, cache, database copies, sharding.
  Not built: URL shortener, chat, news feed.
- **Microservices:** splitting up, the front door, waiting for each other, timeout and
  retry, circuit breaker, messages, no lost messages, saga, when a saga goes wrong,
  reading from many services. All use the same online shop.
  Only if the owner asks: event sourcing, finding problems, safe releases.
- **Design patterns:** Strategy. Not built: Observer, Proxy, State, Decorator, Factory.

## Animation rules

- Yellow marks the one thing to follow, and nothing else. Tapping a dot follows that one.
- Red is only for trouble. Parts never bounce or glow.
- A short sentence always says what the yellow item is doing now.
- Pause, rewind and speed are always there. Nothing starts by itself when the reader
  prefers reduced motion.

## Design

- White page, light grey stage, white roads, near-black text, yellow #ffd84a.
  Light and dark mode. Manrope, and JetBrains Mono for code. Fonts ship with the site.
- Plain, short English for readers who are new to system design. Not shallow.
- On phones the map runs from top to bottom. No sideways scrolling at 360px.
- Buttons at least 44px high, full keyboard use, visible focus.
- Texts and drawings are our own. Every lesson names its sources.

## Facts the lessons must get right

- First HTTPS visit: DNS lookup, TCP handshake (1 round trip), TLS 1.3 handshake
  (1 round trip), then the HTTP request and response (1 round trip).
- A second request on the same open connection skips DNS, TCP and TLS.
- With asynchronous copying, a write that was not copied yet is lost in a failover.
- A read replica can be slightly behind the master.
- All times are invented examples.

## How to work

- The owner handles git and reviews each lesson.
- Browser checks happen in Chrome only. Firefox, Safari and real phones are not tested.
- No new unit tests, and do not run the old ones. They are in `old/tests`.
