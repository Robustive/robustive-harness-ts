# Fix what `robustive check --project` reports (frontend)

The frontend fixes the TypeScript code and tests in this folder (making them fit the definitions). Ask the coordinator for what is on the side of the definitions, the diagrams, the generated files and the copies (when alone, move into the parent folder and fix it with the procedures of the parent's skill `robustive`).

## Steps

1. Run `robustive check --project <this frontend's name>` and read all of standard output and standard error (`[ERROR]:`, `[WARN]:`, `[HINT]:`).
2. Fix the lines whose paths are under this folder, as the table below says.
3. Ask the coordinator for the rest (errors in the definitions, stale copies or generated files), with the reported text attached.
4. The exit code comes only from this frontend's checks. Problems on other sides (the contract root, the diagrams, the backend, other frontends, the parent) print no lines; one final line `[INFO]: problems outside this project do not fail it (…); …` says so (the parentheses say where). They are no reason to hold this frontend's PR. A green result here does not mean everything agrees, so leave the whole to the coordinator, who runs `robustive check` in the parent.
5. Run it again, and repeat from 2 until nothing remains for this folder. `check` does not notice a behavior or choreography missing entirely (it does report a missing choreography file of a frontend that lists actor kinds), or choreography keys missing or extra, so run the type check too (`tsc --noEmit` or the like).

## What to fix in this folder

| What it reports | How to fix it |
| --- | --- |
| `[pending]: …` | Rewrite the marked shell into a `return` to the next scene (for `NotImplementedYet` left in backend scenes and entry points, change it to the `RunsInBackend: …` form; step 5 of [implement.md](implement.md)) |
| `[regressed]: operation with no call site: …` | Start the use case at that scene from a screen (`trigger(R.<domain>.<usecase>.<course>.<scene>(…))`) |
| `the code does not go to the next scene "…" in the definition`, `the code goes to the next scene "…", which is not in the definition` | Align the destination of the behavior's `return` with the definition. To change the scenario instead, ask the coordinator |
| The list of `unread scene expressions`, `[regressed]: unread scene expression: …` | Move the expression that makes the scene into the behavior's handler, or into a function in the same file that the handler calls. Write handler keys with the `keys` aliases |
| `the entry point types disagree` | Make the third type argument of the behavior's `WithEndpoints` the `<Usecase>Endpoints` imported from the file beside the definition |
| `the entry point type … is declared in the behavior` | Delete the declaration of `<Usecase>Endpoints` in the behavior, and import it from the file beside the definition |
| `the frontend choreography of <domain>.<usecase> is missing` | Ask the coordinator to run `robustive scaffold` in the parent (it writes the skeleton and this frontend's registry table; do not write it by hand) |
| `the rules copy differs …`, `the skill copy differs …`, `the robustive section differs …` for this folder | Ask the coordinator to run `robustive rules sync` (do not fix by hand) |

## What to confirm

- `robustive check --project <this frontend's name>` ends with 0 and no `[pending]` line remains. The type check passes too.
- You have not rewritten the definitions, the diagrams, the copies or the generated files by hand.
