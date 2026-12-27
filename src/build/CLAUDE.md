# The builder

`#/build` is the page where readers make their own animation, and `#/parts` shows all parts. They load only when
somebody opens them. The lessons don't use anything from here.

A board is plain data: shapes, steps and groups (`board.ts`). A step is one move of one shape, plus one rule that says when it
happens.

| File | What it does |
|---|---|
| `board.ts` | the data, and the lists of all shapes, moves and rules |
| `shapes.ts`, `moves.ts`, `rules.ts` | one entry per part |
| `engine.ts` | turns the steps into a film, and gives the board at a time `t` |
| `tiles.ts` | the tiles in the tray, and which lesson needs a part first |
| `groups.ts` | the ready-made groups. Big: search for `id: ` and read only one |
| `page.ts` | the page. Big: `grep -n "// ----" src/build/page.ts` shows its sections |
| `settings.ts` | the form for a shape or a step |
| `store.ts` | saves in the browser, copies as text |
| `parts-page.ts` | the page with all parts |

- A new part goes into the list in `board.ts`, into its own file and into `tiles.ts`.
- A part does one thing. If a lesson needs something that exists already, don't add it twice.
- In `page.ts`, every change to the board goes through `change()`, so it can be undone.
- Boards that readers saved must still open after a change.
- Check with `npm run look:builder`.
