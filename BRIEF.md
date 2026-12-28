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
- The home page starts with a big panel that leads to the builder. Below it are all lessons in six
  topics, with a search field. Every other page has a line on top with "All lessons", which opens a list. The owner approved both with a demo. The topics in
  `src/lessons/topics.ts` are also the order of Previous and Next.
- The site has a dark and a light theme, with the colours of the design files. Agreed: the light green and yellow
  are a little darker than in the designs, so small text is easy to read.
- The agent viewer (`public/agent-viewer/index.html`) opens JSON files of the Claude API and shows what an agent did. It never sends
  anything. The owner wants the style of the "How the agent works" page. On 2026-12-28 the owner decided to put it on the site, so it
  is public: a second, quieter panel on the home page leads to it. It stays one file, so it can also be used without the site.
  When the files don't tell which response belongs to which request, the viewer guesses and says so. It waits for the owner's review.
- Not decided yet: whether Raft belongs on the site.

## How it is built

`CLAUDE.md` has the overview. `src/lessons/CLAUDE.md` and `src/build/CLAUDE.md` explain those two folders.
