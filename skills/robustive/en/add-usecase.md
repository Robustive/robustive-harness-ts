# Add a new use case

Follow the rules copies (`robustive-definitions.md`, `robustive-typescript.md`) for how to write things. This file gives only the order and what to confirm.

## Steps

1. Turn the feature the person asks for into a scenario (the basic course and the alternative courses). Write down who starts it (the actor kinds), where it branches, and where it ends (the goals).
2. Write the definition: in `<usecases>/<domain>/<usecase>.ts`, the Scenes and the class that extends `Scenario` (`static scenes`, `static authorizations`). Branches use `@next`. If a new actor kind is needed, add it first.
3. Create the diagram with `robustive visualize <definition file>`. Have a person confirm the flow in the diagram (`.robustive.svg`), for example by attaching it to a draft PR. Red marks because screens do not exist yet (no call site) are fine at this point.
4. Create the skeletons (behavior, choreographies, the behavior test skeleton) and the registration tables with `robustive scaffold`.
5. Run the product's type check (`tsc --noEmit` or the like) and fill in where it stops. If you add fields to a behavior's dependencies (`<Usecase>Dependencies["backend"]`), pass them in `dependencies.ts`.
6. Write the endpoint (`endpoints`) shells: check only the shape of the values and go on to the scene of the same name. If the shape is wrong, throw `InvalidEntryValues`.
7. Rewrite each scene shell (`throw new Error("NotImplementedYet: …")`) into the `return` to the next scene given in its comment. Match the destinations to `@next` in the definition.
8. Start the use case from a screen with `trigger(R.<domain>.<usecase>.basics.<scene>(…))`.
9. Fill in the placeholders of the behavior test skeleton (`<usecase>.behavior.spec.ts`) and run it. Run `robustive scaffold` again: it reports the paths with no test, so add them.
10. Regenerate the diagram with `robustive update`, and run `robustive check`. Fix what it reports with the steps in [fix-check.md](fix-check.md).
11. Put the definition, code, tests, diagrams and table of contents in the PR. Paste the differences `update` reported into the PR description.

## What to confirm

- `robustive check` exits with 0. Fix warnings (unread expressions and the like) too, when they appear.
- No `[pending]` (not-written-yet marks) remains for the use case.
- The registration tables (`*.generated.ts`), the rules copies and this skill were not edited by hand.
- The behavior tests pass.
