# Fill in a handed-over use case (frontend)

The frontend's procedure. Write things as the rules copy (`robustive-typescript.md` in this folder) says. This file covers only the order and what to confirm.

## Steps

1. Run `robustive check --project <this frontend's name>`. The `[pending]` lines under the handed-over use case are what to write (the scene and the file). `entry of …` is an entry point shell; the others are scene shells.
2. If a behavior or choreography file is missing, ask the coordinator to run `robustive scaffold` (do not run it in this folder).
3. Run this project's type check (`tsc --noEmit` and the like) and fill in where it stops. Run the type check again after you add code.
4. Rewrite the shells (`throw new Error("NotImplementedYet: …")`) of the behavior's frontend scenes (scenes whose subject is an actor or the frontend) into a `return` to the next scene given in the comment. Follow `@next` in the definition for the destination. Where it moves to an entry scene, hand it to the backend in the form of the skeleton's comment (`frontend.handOverToBackend(…)`). The skeleton already wires the hand-over (the `handOverToBackend` dependency, and `createHandOverToBackend(context.backend)` in the frontend choreography). Change parameters such as `_dependencies` to the form that uses them (`{ frontend }`).
5. The shells of the behavior's backend scenes and entry points (`endpoints`) run in Java (the backend owns them). The skeleton writes them as `throw new Error("RunsInBackend: …")` from the start, so leave them alone (`check` does not count them). In a behavior from an older skeleton where `NotImplementedYet` remains in backend scenes and entry points, change them to the `RunsInBackend: …` form (replace only the first word of the mark), and write no contents. Leave the endpoint type (the third type argument of `WithEndpoints`) as the `<Usecase>Endpoints` imported from beside the definition.
6. Rewrite the goal shells of the frontend choreography (`mutation`) into code that changes the screen state (an empty function if nothing changes).
7. Start the use case from a screen with `trigger(R.<domain>.<usecase>.basics.<scene>(…))`. Reach the backend through the delivery port that `init` placed (`src/implementation/frontend-shared/httpBackendPort.ts`), for example `createFrontendService({ backend: httpBackendPort(<backend URL>, { credentials: "include" }) })` (pass how to carry authentication as the second argument). The product writes how to make the actor.
8. Fill in the frontend test skeletons (the `it.todo` list) and run them.
9. Run `robustive check --project <this frontend's name>` again. Fix the remaining lines with the tables in [fix-check.md](fix-check.md).
10. When done, tell whoever handed it over (the coordinator, or another agent). The coordinator regenerates the diagrams.

## What to confirm

- `robustive check --project <this frontend's name>` ends with 0 and no `[pending]` line remains.
- You have not rewritten the definitions and the endpoint types, the generated files (`*.generated.ts`), the rules copy, this skill or the `CLAUDE.md` section.
- The type check and the frontend tests pass.
