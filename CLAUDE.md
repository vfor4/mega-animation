# System design in motion

A static site with 25 animated system design lessons and a builder for own animations.
Vite + TypeScript, no UI framework, SVG drawings.

Read `BRIEF.md` before you change anything. It has the owner's decisions, the agreed differences from
the designs, what still waits for review, and how each folder works. `README.md` is for visitors.

## Commands

- `npm run dev`: the dev server. The owner often runs it on port 5173. Use another port for your own, and never stop theirs.
- `npm run check`: types only.
- `npm run build`: types, then the site into `dist/`.

## Working with the owner

- The owner's design files are the source for text, colours, drawings and behaviour. Propose improvements and
  wait for a yes. Never change anything silently, and name every difference in the report.
- One thing at a time, then wait for the OK.
- The owner handles git. Don't run git commands or commit.
- Don't write or run unit tests. Check the types and the build, and look at the result in Chrome.
  Say in the report what wasn't tested.
- Change only this project. Don't update the claude.ai artifacts unless asked.
- Write short, simple English, on the site and in reports. Pictures and tables help.
- Leave `reference.html` and the `.docx` file in the main folder alone. They belong to the owner.

## Rules for the code

- A lesson is a list of events plus a time `t`. `plan()` works out the whole run first, and the drawings use only
  that run and `t`. Keep nothing between two pictures, or dragging back in time breaks.
- Colours live only in `src/page/themes.css`. Everywhere else, use their names: `--bg --ink --sub --rule --soft` for the
  page, `--move --safe --wait --fail` for what is happening, and `--on` for text on those four.
- Shape and position say what a thing is. Colour says only what is happening to it.
- A new lesson goes into both `src/lessons/catalog.ts` and `src/lessons/topics.ts`. The site stops with an error if it
  isn't in exactly one topic.
- A new part for the builder goes into the list in `src/build/board.ts`, into its own file (`shapes.ts`, `moves.ts` or
  `rules.ts`) and into `tiles.ts`.
- The site must also work when the browser can't save anything (`localStorage`).

## Before you say it's done

- `npm run build` passes.
- Look at the page in Chrome in both themes, at about 360, 700 and 1080 px wide. Nothing overlaps or scrolls sideways.
- For a lesson: play it, drag back and forth, and try every choice.
- If a decision or the way something works changed, update `BRIEF.md`. Update `README.md` when it affects visitors.
