# Add a new use case

The coordinator's procedure. Write things as the rules copy (`.claude/rules/robustive-definitions.md` in this folder, the parent) says. This file covers only the order and what to confirm. How to fill in the frontend and the backend is in the skill of each folder (`robustive-frontend`, `robustive-backend`).

## Steps

1. Turn the feature the person asks for into a scenario (a basic course and alternative courses). Write down who starts it (the actor kinds), where it branches, and where it ends (the goals). With two or more frontends, also decide which frontend's kinds start it.
2. Write the definition: in `<usecases>/<domain>/<usecase>.ts` in the contract folder, the Scenes and a class that extends `Scenario` (`static scenes`, `static authorizations`). Branches are `@next`. If a new actor kind is needed, add it first.
3. Create the diagram with `robustive visualize <definition file>`. Have a person confirm the flow in the diagram (`.robustive.svg`), for example by attaching it to a draft PR. Reds caused by screens that do not exist yet (no call site) are fine at this point.
4. Run `robustive scaffold`. It creates the neutral contract (`scenes.json`), the Java generated files and skeletons, the frontend skeletons (behavior, choreographies, test skeletons) and the registration tables. If there are endpoint candidates (scenes whose subject is the backend and that are listed in `static authorizations`), it also creates the endpoint type file beside the definition (`<usecase>.endpoints.ts`; left as it is if it exists).
5. Confirm the endpoint type (`<Usecase>Endpoints`). The skeleton lists the endpoint candidates with the shapes of the scene values. Keep only the scenes received from outside, and fix the shapes of the incoming values. If you changed the endpoint type, or `robustive scaffold` reported `Endpoint Not Defined`, write the endpoint type, then run `robustive scaffold` again (the neutral contract and the Java entry points are regenerated).
6. Hand over to each side. To hand over to other agents, tell them the use case name and that side's `check --project` command (the "Handing over" table in the section of the parent's `CLAUDE.md`). Add words if there is context. When you build it alone, move into each folder yourself and continue with the procedures of the skill there.
7. When both sides are done (each `robustive check --project <name>` ends with 0 and no `[pending]` remains), run `robustive update` in the parent to regenerate the diagrams, and run `robustive check`. Fix what it reports with [fix-check.md](fix-check.md).
8. Put the changes into the PR of each project: the contract, the frontend and the backend (the diagrams and the table of contents go with the contract). Paste the differences `update` reported into the PR description. To show a diagram in the PR description, point to it with a URL by commit hash after committing and pushing it (not by branch name, so it still shows after the branch is deleted). Percent-encode Japanese file names. When there are many diagrams, show only the main ones and link the rest through the table of contents.

## What to confirm

- `robustive check` run in the parent ends with 0. Fix warnings too (unread expressions and the like) when they appear.
- No `[pending]` (not written yet) marks remain for the use case.
- Nobody but the coordinator changed the definitions and the endpoint types.
- You have not edited the generated files (`*.generated.ts`, the neutral contract, the Java layer owned by the tool), the rules copies, the skills or the `CLAUDE.md` sections by hand.
