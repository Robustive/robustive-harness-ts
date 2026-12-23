# Fix what `robustive check` reports

Always make the code fit the definitions. Do not bend the definitions or the diagrams to fit code the tool cannot read. Fix warnings too, even when nothing fails. Follow the rules copies (the domain (`src/domain`) rules `robustive-definitions.md`, the implementation rules `robustive-typescript.md`) for how to write things.

## Steps

1. Run `robustive check`, and read all of the standard output (the tree per use case and the count line) and the standard error (`[ERROR]:`, `[WARN]:`, `[HINT]:`).
2. Fix the definition errors first ("Definition errors" below). When the definitions change, the other results change too.
3. Regenerate the copies and tables reported as out of date with the commands ("Out-of-date copies and tables" below). Do not fix them by hand.
4. Fix mismatches between the definitions and the code, and unread expressions, on the code side ("Mismatches between the definitions and the code" below).
5. Read the diagram differences (`regressed`, `deviated`, `resolved`) and fix them ("Diagram differences" below). If a difference is what you changed, regenerate the diagram with `robustive update`.
6. Run `robustive check` again, and repeat from step 2 until it exits with 0.

## Definition errors

All of these fail even without `--strict`.

| What it says | How to fix it |
| --- | --- |
| `the @next scene "…" is not found`, `@next cannot be written on a goals scene`, `@from is no longer supported` | Write `@next` on the source scene, with the name of the destination scene |
| `a scene with the same name is also in …` | If the processing differs, give the scenes different names. If it is the same, make it one scene and connect it with `@next` |
| `no static authorizations` | Write `static authorizations` on the `Scenario` class |
| `… (nobody can start it)` | Add the scene to the list of the kinds that can start it |
| `the subject "…" cannot be used in a product whose architecture is …` | Fix the subject in the scene name (`frontend…` or `backend…` for `client-server`) |
| `definitions in the type form … are not read` | Rewrite it in the value form (`export const XxxScenes = { … } satisfies Scenes`) |

## Mismatches between the definitions and the code

| What it says | How to fix it |
| --- | --- |
| `the code does not go to the next scene "…" in the definition`, `the code goes to the next scene "…", which is not in the definition` | Make the destinations of the behavior's `return`s match the definition. To change the scenario instead, fix `@next` in the definition first, and have a person confirm the diagram |
| The `unread scene expressions` list, `[regressed]: unread scene expression: …` | Move the expression that creates the scene into the behavior's handler, or into a function in the same file that the handler calls. Write handler keys with the aliases from `keys` |

## Diagram differences

| What it says | How to fix it |
| --- | --- |
| `[regressed]: operation with no call site: …` | Start it from a screen with `trigger(R.<domain>.<usecase>.<course>.<scene>(…))` |
| `[regressed]: scene with no incoming edge: …` | Enter the scene with `@next`, or with a `return` in the behavior |
| `[deviated]: …` | If it is what you changed, regenerate the diagram with `robustive update`. Otherwise, fix the code or the definition |
| `[resolved]: …` | Regenerate the diagram with `robustive update` |
| `[pending]: …` | Rewrite the shell with the `NotImplementedYet` mark into the `return` to the next scene (`--strict` fails on it) |
| `overlaps (…): …` | Run `robustive update`. If they remain, fix them with the steps in [diagram.md](diagram.md) |

If you added errors (red marks), fix them or write the reason in the PR description (the screen comes in a later step, for example). Use `robustive update --accept-regressed` only when the `regressed` items are red marks left on purpose (such as "no call site" for a screen not built yet) and a person has approved them. Never use it to keep unread expressions.

## Out-of-date copies and tables

| What it says | How to fix it |
| --- | --- |
| `no rules copy`, `the rules copy differs from the current rules text` | `robustive rules sync` |
| `no skill copy`, `the skill copy differs from the current skill text` | `robustive rules sync` |
| `the robustive section differs from what rules sync would write` | `robustive rules sync` (do not edit between the markers in `CLAUDE.md` by hand) |
| `the registry table is out of date` | `robustive scaffold` |

## What to confirm

- `robustive check` exits with 0.
- The copies, the registration tables and the diagram files were not rewritten by hand.
- If the definitions changed, a person confirmed the diagrams.
