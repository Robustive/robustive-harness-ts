# Add a new use case

These are the steps for a TypeScript backend (for Java, the "recommended flow" in `robustive-java.md`). Follow the rules copies (the domain's `robustive-definitions.md`, the implementation's `robustive-typescript.md`) for how to write things. This file gives only the order and what to confirm.

## Steps

1. Turn the feature the person asks for into a scenario (the basic course and the alternative courses). Write down who starts it (the actor kinds), where it branches, and where it ends (the goals).
2. Write the definition: in `<usecases>/<domain>/<usecase>.ts`, the Scenes and the class that extends `Scenario` (`static scenes`, `static authorizations`). Branches use `@next`. If a new actor kind is needed, add it first.
3. Create the diagram with `robustive visualize <definition file>`. Have a person confirm the flow in the diagram (`.robustive.svg`), for example by attaching it to a draft PR. Red marks because screens do not exist yet (no call site) are fine at this point.
4. Create the skeletons (behavior, choreographies, the behavior test skeleton) and the registration tables with `robustive scaffold`.
5. Run the product's type check (`tsc --noEmit` or the like) and fill in where it stops. Run it again after writing steps 6 and 7 (added dependencies stop it where they are passed). If you add fields to a behavior's dependencies (`<Usecase>Dependencies["backend"]`), pass them in `dependencies.ts`.
6. Write the endpoint (`endpoints`) shells (`async () =>`): the parameters are `(raw, actor)` (write only the ones you use; the declaration narrows `actor` to the kinds that may start that scene). Check only the shape of the values and go on to the scene of the same name. If the shape is wrong, throw `InvalidEntryValues`. Checks of permissions and of data belong to the scene's handler.
7. Rewrite each scene shell (`throw new Error("NotImplementedYet: …")`) into the `return` to the next scene given in its comment. Match the destinations to `@next` in the definition. When a screen scene hands an endpoint scene over to the backend, hand it to the endpoint in the form the skeleton's comment shows (`frontend.handOverToBackend(…)`). The skeleton already wires the handover (the `handOverToBackend` dependency, and `createHandOverToBackend(context.backend)` in the frontend choreography; the example of rule 9 in the domain rules). Rename the parameters `_dependencies`, `_actor` and `_scenario` to the forms you use (`{ frontend }`, `actor`, `scenario`). For where a refused start goes (the commented `unauthorized` at the end of the behavior), uncomment it and pick one goal per scene. Rewrite the goal shells of the frontend choreography (`mutation`) into what changes the screen state (an empty function if nothing changes).
8. Start the use case from a screen with `trigger(R.<domain>.<usecase>.basics.<scene>(…))`. The base's `trigger(usecase, actor)` is on the frontend service (`createFrontendService` in `frontend-shared/service.ts`). The product writes how requests reach the backend (`BackendPort`; HTTP or the like) and how actors are made.
9. Fill in the placeholders of the behavior test skeleton (`<usecase>.behavior.spec.ts`) and run it. The actor placeholder `todo("actor (<kind>)")` names, per path, the kind that can run it. Replace it with an actor of that kind (`new Nobody()` for `nobody`). For a path that says "refused as nobody at <scene>" (refused only by the backend), start with an actor of the first kind and pass `{ backendActor: new Nobody() }` as the third argument. For a path that needs other backend dependencies (a title that is already there, say), pass `{ backend: createBackendChoreographies({ … }) }` (`ScenarioOptions` in the test support `scenario.ts`). Run `robustive scaffold` again: it reports the paths with no test, so add them.
10. Regenerate the diagram with `robustive update`, and run `robustive check`. Fix what it reports with the steps in [fix-check.md](fix-check.md).
11. Put the definition, code, tests, diagrams and table of contents in the PR. Paste the differences `update` reported into the PR description. To show a diagram in the PR description, point to it by the URL with the commit hash after you commit and push it (not the branch name, so that it still shows after the branch is deleted). Percent-encode non-ASCII characters in file names. With many diagrams, show only the main ones and link the rest through the table of contents.

## What to confirm

- `robustive check` exits with 0. Fix warnings (unread expressions and the like) too, when they appear.
- No `[pending]` (not-written-yet marks) remains for the use case.
- The registration tables (`*.generated.ts`), the rules copies and this skill were not edited by hand.
- The behavior tests pass.
