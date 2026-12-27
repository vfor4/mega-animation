# Lessons

A lesson is a list of events plus a time `t`. `plan(run)` works out the whole run first. `drawStage` and `drawTrace`
use only that run, `t` and the width. Keep nothing between two pictures, or dragging back in time breaks.

- `lesson.ts` says what a lesson must have. A run is a choice, like `crash`, or a choice and a variant, like `help:back`.
- `catalog.ts` lists all lessons. `topics.ts` puts each one into exactly one topic, and that is also the order of
  Previous and Next. A new lesson goes into both, or the site stops with an error.
- The folder name isn't always the id in the address: `kafka` is `kafka-partitions`, `queue` is `message-queue`,
  `discovery` is `service-discovery`.

Helpers. Look here before you write your own:

- `time.ts`: how fast each step plays, for a story that is simulated first and then told at reading speed.
- `script.ts`: a story written as a script. Things that fly don't cover each other.
- `events.ts`: the queue of a simulation.
- `../draw/svg.ts`: text, lines, boxes, marks. `../draw/parts.ts`: boxes with names, legends, timelines.
  `../draw/slim-timeline.ts`: the thin timeline, for pictures that already show the time.

A lesson can also bring:

- `variants`: a second row of choices, like in `transactions`.
- `control`: something of its own between picture and timeline, like "Look back" in `event-sourcing`.
- `extra`: a section below the timeline, like the live bucket in `rate-limiter`.

Pictures must work from 328 px wide, which is a small phone. The arrow of the timeline marker is at the bottom, so labels
under a timeline need room for it.
