# Brief

Build a website that teaches system design with animated explainers.

## The design comes first

The owner made 25 design pages on claude.ai: saga, outbox, idempotency key, circuit breaker,
event sourcing, CQRS, tracing, service discovery, message queue, Kafka partitions, cache,
rate limiter, MapReduce, GFS, transactions, database index, connection pool, read replicas,
splitting data, CAP, news feed, live updates, retry storm, releases and OAuth. Stick to them: text, colours, drawings and behaviour.

Improvements are welcome, but the owner decides. Propose them, wait for a yes, and never change
anything silently. Every difference from the design is named in the report.

## Where we are

- All 25 lessons are built. Approved: Saga, Transactional outbox, Idempotency key, Circuit breaker,
  Event sourcing and CQRS.
- Waiting for the owner's review: Distributed tracing, Service discovery, Message queue,
  Kafka partitions, Cache, Rate limiter, MapReduce, GFS and Transactions (now with the Deadlock case).
  Also the 10 newest: Database index, Connection pool, Read replicas, Splitting data, CAP, News feed,
  Live updates, Retry storm, Releases without downtime and OAuth.
- Agreed changes from the designs, for all lessons: the arrow of the timeline marker is at the
  bottom and points up, so it covers no label. Links to the lessons before and after stand at the
  bottom of each page.
- Agreed change in the Circuit breaker lesson: a request that is turned away leaves in a lower row, so
  it doesn't cover the next one that arrives.
- Agreed change in the CQRS lesson: the words "event sourcing page" in the small text are a link.
- Agreed: labels under a timeline (Kafka, Cache, Rate limiter, MapReduce, Transactions and the 10 newest) stand 10 to
  15 px lower than in the design, because the arrow is there now.
- Agreed change in the Kafka lesson: the sentence "It comes back with the Raft page." is left out,
  because the site has no Raft page.
- Agreed change in the Database index lesson: with "Insert", the full page gets its yellow outline for 46
  too, not only for 52.
- Agreed change in the OAuth lesson: on a phone it says "has calendar", so the words fit in the box.
- In Service discovery, "idempotency key page" is a link too. The owner was told and didn't object.
- "Build your own animation" (`#/build`) and "All lessons in their smallest parts" (`#/parts`) are
  built and wait for the owner's review. The owner approved the idea with the Saga lesson: tiny parts
  that each do one thing (shapes, moves, rules), and a part that comes back is not listed twice.
  Each lesson has one new link at the bottom, "Build your own animation".
- The home page starts with a big panel that leads to the builder. Below it are all lessons in six topics, with a search field. Every other page has a line on top
  with "All lessons", which opens a list. The owner approved both with a demo. The topics in
  `src/lessons/topics.ts` are also the order of Previous and Next.
- Not decided yet: whether Raft belongs on the site.

## How it is built

- Vite + TypeScript, no UI framework, drawings in SVG. A static site without a backend.
- `src/page/` is the same for all lessons: `player.ts` (page, buttons, clock, timeline),
  `style.css`, and `themes.css` with every colour. `home.ts` is the home page, `menu.ts` the line on top
  and its list, `search.ts` the search in both, and `memory.ts` remembers in the browser which lessons were opened.
- `src/draw/svg.ts` is the shared drawing kit, and `src/draw/parts.ts` has parts that several lessons
  share: boxes, labels, legends and timelines. `src/draw/slim-timeline.ts` is the thin timeline for
  lessons whose picture already shows the time.
- `src/lessons/<name>/` is one lesson: `story.ts` lists every event of a run, `drawing.ts` draws
  the picture and the timeline from that list and the time t, `index.ts` holds the texts.
  A lesson can bring its own control, like "Look back" in event sourcing.
  A lesson can also bring a section below the timeline (`extra`), like the live bucket of the
  rate limiter, and a second row of choices (`variants`), like the levels in transactions.
  Helpers for all lessons: `time.ts` (how fast each step plays), `script.ts` (runs written as a script) and `events.ts` (the queue of a simulation).
  `src/lessons/lesson.ts` says what a lesson must have, `catalog.ts` lists them all, and
  `topics.ts` puts them into topics. A new lesson must be added to both.
- `src/build/` is the page where readers build their own animation. It loads only when it's opened.
  A board is plain data: shapes, steps and groups (`board.ts`). A step is one move of one shape plus
  one rule that says when it happens. `shapes.ts`, `moves.ts` and `rules.ts` hold one entry per part,
  `engine.ts` turns the steps into a film and gives the board at a time t, and `groups.ts` holds the
  ready-made groups from the lessons. `tiles.ts` draws the tiles and says which lesson needs a part
  first. `page.ts` is the page, `settings.ts` its form, `store.ts` saves in the browser, and
  `parts-page.ts` is the page with all parts. The lessons themselves don't use any of this.
  To add a part, add it to the list in `board.ts`, to its file and to `tiles.ts`.
- There is a dark and a light theme, with the colours of the design files. Only the
  light green and yellow are a little darker, for easier reading (the owner's choice). The site starts with the
  setting of the device, and the sun/moon button (`src/page/theme.ts`) switches it and remembers the choice.
  A small script in `index.html` sets the theme before anything is drawn. All colours are in
  `themes.css`. Drawings use the same colour names, so they follow by themselves. Never write a
  colour anywhere else.

## How to work

- One lesson at a time, then wait for the owner's OK.
- Compare each finished lesson with its design file: same picture at many moments, on a computer
  and on a phone.
- The owner handles git.
- Browser checks happen in Chrome only. No unit tests.
