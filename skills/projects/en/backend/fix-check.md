# Fix what `robustive check --project` reports (backend)

The backend fixes the Java code and tests in the hand-written layer (making them fit the definitions). `check --project` reports only this folder's part. Ask the coordinator for what belongs to other sides, and for what is on the side of the definitions, the diagrams, the generated files and the copies.

## Steps

1. Run `robustive check --project <backend name>` and read all of standard output and standard error. It reports only this folder's `[pending]` and the checks of what this folder holds (the neutral contract and the Java layer, the rules copy, the `CLAUDE.md` section, the skill).
2. Fix what is under "What to fix in this folder" below.
3. Ask the coordinator for what is under "What to ask the coordinator for" below, with the reported text attached.
4. If `[INFO]: check found problems outside this project; …` appears at the end, the problem is outside this folder (diagram differences, other sides' code, and so on). Ask the coordinator to run `robustive check` in the parent.
5. Run it again, and repeat from 2 until it ends with 0.

## What to fix in this folder

| What it reports | How to fix it |
| --- | --- |
| `[pending]: entry of …`, `[pending]: …` | Rewrite the marked method into a `return` to the next scene (steps 3 and 4 of [implement.md](implement.md)) |
| Unread expressions (`the scene is made without the use case and course names`, `outside the behavior class`, `inside a field (a lambda, for example) of the behavior class`, `inside the behavior class, but in a method that no scene method reaches`) | Rewrite as rules 3, 4 and 6 of `robustive-java.md` say (write the scene as `new <Usecase>.<course>.<scene>(…)`, and make it in a scene method of the behavior class, or in a method it calls) |
| `the code does not go to the next scene "…" in the definition`, `the code goes to the next scene "…", which is not in the definition` | Align the destination of the `return` with the definition. To change the scenario instead, ask the coordinator |

## What to ask the coordinator for

| What it reports | What to ask for |
| --- | --- |
| `the neutral contract differs from the current definitions`, `the Java layer owned by the tool differs from the current definitions`, `missing skeletons` | `robustive scaffold` (do not fix the layer owned by the tool by hand) |
| `the rules copy differs …`, `the skill copy differs …`, `the robustive section differs …` for this folder | `robustive rules sync` (do not fix by hand) |

## What to confirm

- `robustive check --project <backend name>` ends with 0 and no `[pending]` line remains.
- You have not rewritten the layer owned by the tool, the neutral contract or the copies by hand.
