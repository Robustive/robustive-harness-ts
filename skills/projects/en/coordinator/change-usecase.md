# Change an existing use case

The coordinator's procedure. The definitions are the source of truth for branches, so fix the definitions before the code. Regenerate the diagrams (6) also when, besides the definitions and behaviors, a screen's `trigger`, `Boundaries` or an entry point outside the screens (the code behind `entries` in the config) changes.

## Steps

1. Fix the definition (add or remove scenes, rename them, change `@next`, fix `static authorizations`). If the entry scenes or the shapes of the incoming values change, also fix the endpoint type (`<usecase>.endpoints.ts`).
2. Regenerate the diagram with `robustive update <definition file>`, and read whether the reported differences (the `deviated` lines) are what you changed. When you change the flow, have a person confirm the diagram.
3. Run `robustive scaffold`. It regenerates the neutral contract, the Java layer owned by the tool and the registration tables. It leaves existing behaviors, choreographies and Java skeletons as they are, and reports missing shells as `[missing]`.
4. Hand over to each side (the same as step 7 of [add-usecase.md](add-usecase.md)). When you renamed or removed scenes, say so too (the old names stay in each side's code and tests).
5. When you change the kinds in `static authorizations` with two or more frontends, which frontend owns the use case can change. Confirm in the output of `robustive scaffold` which frontends got skeletons. The tool does not delete files left in a frontend that no longer owns it. If they are not needed, ask that side to delete them.
6. When both sides are done, run `robustive update` in the parent to regenerate the diagrams, and run `robustive check`. Fix what it reports with [fix-check.md](fix-check.md).
7. Put the regenerated diagrams in the same PR (the parent's branch) as the changed definitions. For the order (the definitions first; merge the parent after the children's PRs are merged) and for how to show diagrams in a PR, follow steps 6 to 8 of [add-usecase.md](add-usecase.md). When PRs that touch the same diagram conflict, merge main and then regenerate with `robustive update` (do not merge diagram files by hand).

## What to confirm

- `robustive check` run in the parent ends with 0. No `[pending]` remains.
- The old names of renamed scenes do not remain in any side's code or tests.
- The diagrams were regenerated with `update` (positions are kept; use `--relayout`, which discards positions people fixed, only when needed).
