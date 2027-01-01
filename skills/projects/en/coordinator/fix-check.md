# Fix what `robustive check` reports (coordinator)

Always make the code fit the definitions. Do not bend the definitions or the diagrams to fit code that cannot be read. Fix warnings too, even if they do not fail the run. The coordinator fixes the side of the definitions and the diagrams, and the staleness of what the tool generates. Hand what is on the side of the frontend's or the backend's code to that side (when alone, move into that side's folder and fix it with the procedures of the skill there).

## Steps

1. Run `robustive check` in the parent and read all of standard output (the tree per heading and the count line) and standard error (`[ERROR]:`, `[WARN]:`, `[HINT]:`).
2. Fix errors in the definitions first (see "Errors in the definitions" below). Changing a definition changes the other results.
3. Regenerate the generated files and the copies reported as stale with commands (see "Stale generated files and copies" below). Do not fix them by hand.
4. Read the diagram differences (`regressed`, `deviated`, `resolved`) and fix them (see "Diagram differences" below).
5. Hand what is on the side of the code (see "What to hand to a side" below) to that side.
6. Run `robustive check` again, and repeat from 2 until it ends with 0.

## Errors in the definitions

All of these fail the run, even without `--strict`.

| What it reports | How to fix it |
| --- | --- |
| `the @next scene "…" is not found`, `@next cannot be written on a goals scene`, `@from is no longer supported` | Write `@next` on the source scene, with the name of the destination scene |
| `a scene with the same name is also in …` | If the processing differs, give the scenes different names. If it is the same, make it one scene and connect it with `@next` |
| `no static authorizations` | Write `static authorizations` on the `Scenario` class |
| `… (nobody can start it)` | Add the scene to the list of a kind that can start it |
| `the subject "…" cannot be used in a product whose architecture is …` | Fix the subject in the scene name (`frontend…` or `backend…`) |
| `the actor kind … is in no static authorizations of the definitions` | Fix the kinds in `projects.frontend` in the config, or `static authorizations` in the definitions |
| `a file of entry point types that matches no use case` | Align the name of the endpoint type file with `<domain>/<usecase>.endpoints.ts` |

## Stale generated files and copies

| What it reports | How to fix it |
| --- | --- |
| `no rules copy`, `the rules copy differs from the current rules text`, `no skill copy`, `the skill copy differs from the current skill text` | `robustive rules sync` |
| `the robustive section differs from what rules sync would write` | `robustive rules sync` (do not edit between the markers by hand, in the `CLAUDE.md` of any folder) |
| `a rules copy from before projects remains` | Delete the implementation rules copy of the earlier layout (`robustive-typescript.md`, `robustive-java.md`) left in the parent's `.claude/rules/` (the tool does not delete it; keep `robustive-definitions.md`, whose place is the parent) |
| `the registry table is out of date`, `the neutral contract differs from the current definitions`, `the Java layer owned by the tool differs from the current definitions`, `missing skeletons` | `robustive scaffold` |
| `the project "…" is not found` | Lay out the project folders under the parent as the config says (the tool does not create them) |

## Diagram differences

| What it reports | How to fix it |
| --- | --- |
| `[regressed]: scene with no incoming edge: …` | Enter the scene with `@next` in the definition. If a `return` in the code is missing, hand it to that side |
| `[deviated]: …` | If it is what you changed, regenerate the diagrams with `robustive update`. If not, fix the definition or hand it to the side of the code |
| `[resolved]: …` | Regenerate the diagrams with `robustive update` |
| `overlaps (…): …` | Run `robustive update`. If overlaps remain, fix them with [diagram.md](diagram.md) |

If you add errors (reds), fix them or explain why in the PR description (the screen comes in a later stage, and so on). Use `robustive update --accept-regressed` only when `regressed` is a red kept knowingly (a "no call site" for a screen not built yet, and so on) and a person has approved it. Do not use it to keep unread expressions.

## What to hand to a side

The file path in the line tells which side it belongs to.

| What it reports | Who to hand it to |
| --- | --- |
| `[pending]: …` | The side that holds the file in the line (that side sees only its own part with `robustive check --project <name>`) |
| `[regressed]: operation with no call site: …` | The frontend that starts the use case (start it from a screen) |
| `the code does not go to the next scene "…" in the definition`, `the code goes to the next scene "…", which is not in the definition` | The side that holds the file in the line. To change the scenario instead, first fix `@next` in the definition and have a person confirm the diagram |
| The list of `unread scene expressions`, `[regressed]: unread scene expression: …` | The side that holds the file in the line |
| `the entry point types disagree`, `the entry point type … is declared in the behavior` | The frontend that holds the file in the line |

## What to confirm

- `robustive check` run in the parent ends with 0.
- You have not rewritten the copies, the generated files or the diagram files by hand.
- When you changed a definition, a person confirmed the diagram.
