# System design in motion

Short animated lessons about system design. Each one shows a real problem, like a payment that
fails halfway, and lets you play it, stop it, and choose what goes wrong.

There are 25 lessons in six topics, a builder for making your own animations, and a viewer that shows what an AI agent did.

## Start

You need [Node.js](https://nodejs.org) 22.12 or newer.

```sh
npm install
npm run dev
```

Then open the address that it prints, usually http://localhost:5173.

| Command | What it does |
|---|---|
| `npm run dev` | Starts the site on your computer and updates it while you edit |
| `npm run check` | Checks the types |
| `npm run build` | Checks the types and builds the site into `dist/` |
| `npm run preview` | Shows the built site |
| `node tools/viewer.mjs` | Checks the agent viewer in Chrome |
| `npm run look` | Checks the whole site in Chrome. `npm run look -- cache` checks one lesson and makes a picture of it |

The result in `dist/` is a static site without a backend. You can put it in any folder of any static host.

## The lessons

| Topic | Lessons |
|---|---|
| Services that work together | Saga pattern, Transactional outbox, Idempotency key, Event sourcing, CQRS |
| When something fails | Circuit breaker, Retry storm, Rate limiter |
| Databases | Transactions, Database index, Connection pool, Read replicas, Splitting data, CAP |
| Messages and live data | Message queue, Kafka partitions, Live updates |
| Big systems | Cache, News feed, Service discovery, MapReduce, GFS |
| Run it every day | Distributed tracing, Releases without downtime, OAuth |

In a lesson:

- Choose what goes wrong, then press play.
- Drag the timeline to move through time, forward and back.
- With the keyboard: the space bar plays and pauses. When the timeline is selected, the arrow keys go from step to step.

## Build your own animation

Open `#/build`. You put shapes on a board, give them moves, and say when each move happens.
Every lesson has ready-made groups to start from. Your animations are saved in your browser, and "Copy as text" lets
you keep one or give it to somebody else. `#/parts` shows every part that you can use.

## See what your AI agent did

Open the viewer from the home page, or `agent-viewer/index.html`. Give it the request and response files of the
[Messages API](https://platform.claude.com/docs/en/api/overview), all files of one run together. It draws every call, tool, agent
and summary, and counts tokens and dollars. A response can be one message or a list of stream events.
Names such as `request-001.json` and `response-001.json` work best.

Your files stay on your computer. The page cannot send anything. `public/agent-viewer/index.html` is one file and also works alone.

## How it works

Vite and TypeScript, without a UI framework. The drawings are SVG.

A lesson first works out its whole story: a list of everything that happens, and when. Each picture is then
drawn from that list and one time `t`. That's why you can drag the timeline to any moment, also backwards.

```
src/
  main.ts      opens the right page for the address
  page/        everything the lessons share: player, home page, menu, themes
  draw/        the drawing kit: boxes, labels, arrows, timelines
  lessons/     one folder per lesson, and topics.ts with their order
  build/       the page for building your own animation
public/        the agent viewer, one file that the build copies
tools/         the checks in Chrome
```

## Add a lesson

1. Make a folder in `src/lessons/` with three files:
   - `story.ts` works out what happens and when.
   - `drawing.ts` draws the picture and the timeline for a time `t`.
   - `index.ts` holds the texts and choices. `src/lessons/lesson.ts` says what a lesson must have.
2. Add it to `src/lessons/catalog.ts`.
3. Add it to a topic in `src/lessons/topics.ts`. This is also the order of Previous and Next.

Colors have names, like `var(--safe)`, and are only written in `src/page/themes.css`. Use the names, and a lesson works in the
dark and the light theme.

[BRIEF.md](BRIEF.md) has the decisions behind the site and what still waits for review.
