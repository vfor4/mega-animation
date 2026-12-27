---
name: lesson
description: Add a new lesson to the site, or port or change one from the owner's design file. Use when asked to build, add, port or rework a lesson.
---

# Build or change a lesson

1. **Read little.** `src/lessons/CLAUDE.md`, `src/lessons/lesson.ts`, the design file, and one lesson that works in a similar way:
   - a script with things that move: `read-replicas`
   - a simulation: `retry-storm`
   - a second row of choices: `transactions`
   - two versions side by side: `outbox`
2. **Remember the others:** `npm run keep`.
3. **Port the design exactly:** texts, numbers, colours, drawing, behaviour. If something looks wrong or could be better, write it down
   and ask. Don't change it silently.
4. **Write** `story.ts` first, then `drawing.ts`, then `index.ts`. Add the lesson to `catalog.ts` and `topics.ts`.
5. **Check:**
   - `npm run build`
   - `npm run look -- <id>`, then open the picture. Also with `--wide` and `--light`.
   - Compare the picture with the design at the same steps.
   - `npm run same`: no other lesson may differ.
   - `npm run look`
6. **Ask about the builder.** If the lesson needs a shape, move or rule that `src/build/board.ts` doesn't have, propose it.
7. **Update** `BRIEF.md` (waiting for review, and agreed differences), and the list of lessons in `README.md`.
8. **Report** every difference from the design, what wasn't tested, and stop there. The owner reviews one lesson at a time.
