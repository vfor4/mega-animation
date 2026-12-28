# System design in motion

A static site with 25 animated system design lessons and a builder for own animations.
Vite + TypeScript, no UI framework, SVG drawings.

## Where things are

| To change | Look in |
|---|---|
| One lesson | `src/lessons/<folder>/`: `index.ts` texts, `story.ts` what happens, `drawing.ts` pictures |
| All lessons: buttons, clock, keys | `src/page/player.ts` |
| Home page, menu, search, theme button | `src/page/home.ts`, `menu.ts`, `search.ts`, `theme.ts` |
| Colours | `src/page/themes.css`, nowhere else |
| Boxes, labels, arrows, timelines | `src/draw/` |
| The builder | `src/build/` |
| The agent viewer: shows requests and responses of the Claude API as a picture | `public/agent-viewer/index.html`, one file that also works alone. It has its own colours. The home page links to it |

`src/lessons/` and `src/build/` have their own `CLAUDE.md`.
`BRIEF.md` has the owner's decisions, the agreed differences from the designs and the open reviews.
Read it before you change how a lesson looks or works.

Don't open these, they are big and rarely help: `reference.html`, the `.docx` file (both belong to the owner,
leave them alone), `package-lock.json`, `dist/`, `.look/before.json`.
Search in `src/build/page.ts` and `src/build/groups.ts` first, and read only the part you need.

## Commands

| Command | What it does |
|---|---|
| `npm run check` | types only |
| `npm run build` | types, then the site into `dist/` |
| `npm run look` | the whole site in Chrome: every lesson and choice at three widths, home, menu, themes. About 20 s |
| `npm run look -- cache saga` | only these lessons, and one picture per lesson with all its steps. `--wide` and `--light` change the picture |
| `npm run keep`, then `npm run same` | before and after a change: which drawings and texts are different now. About 10 s each |
| `npm run look:builder` | uses the builder like a reader. A little over a minute. `-- phone` runs one part |
| `node tools/viewer.mjs` | uses the agent viewer like a reader, alone and from the home page. About 10 s |

They print only what fails. `--all` prints everything. They start their own server, so the owner's one
(often on port 5173) is not needed. Never stop the owner's server. Pictures go to `.look/`.
Use these instead of writing new test scripts. If a check is missing, add it to `tools/`.

## Working with the owner

- The owner's design files are the source for text, colours, drawings and behaviour. Propose improvements and
  wait for a yes. Never change anything silently, and name every difference in the report.
- One thing at a time, then wait for the OK.
- The owner handles git. Don't run git commands or commit.
- Don't write or run unit tests. The checks above run in Chrome, and those are wanted.
- Change only this project. Don't update the claude.ai artifacts unless asked.
- Write short, simple English, on the site and in reports. Pictures and tables help.

## Rules for the code

- Colours: use the names. `--bg --ink --sub --rule --soft` for the page, `--move --safe --wait --fail` for what is
  happening, `--on` for text on those four.
- Shape and position say what a thing is. Colour says only what is happening to it.
- The site must also work when the browser can't save anything (`localStorage`).

## Before you say it's done

1. `npm run build`, and `npm run look`. After a change in `src/build/`, or in something it uses, also `npm run look:builder`.
2. If you changed something that lessons share: `npm run same`. Only what you meant to change may differ.
3. Look at the picture of what you changed. The checks don't see ugly or overlapping things.
4. Update `BRIEF.md` for a decision, a `CLAUDE.md` for how something works, and `README.md` when it affects visitors.
5. In the report, say what wasn't tested: real phones, Firefox and Safari never are.
