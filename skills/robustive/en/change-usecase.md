# Change an existing use case

These are the steps for a TypeScript backend (for Java, the "recommended flow" in `robustive-java.md`). Follow the rules copies (the domain's `robustive-definitions.md`, the implementation's `robustive-typescript.md`) for how to write things. This file gives only the order and what to confirm. The definition is the source of truth for branches, so change the definition before the code.

## Steps

1. Change the definition (add or remove scenes, rename them, change `@next`, fix `static authorizations`).
2. Regenerate the diagram with `robustive update <definition file>`, and read whether the reported differences (the `deviated` lines) are what you changed. If you changed the flow, have a person confirm the diagram.
3. Run `robustive scaffold`. The registration tables are regenerated, and for existing behaviors and choreographies the missing shells are reported as `[missing]` (the files are not rewritten).
4. Add the `[missing]` shells to the tables in those files, and write the `return` to the next scene.
5. Remove the handlers of removed scenes (the type check reports the extra ones). When you rename a scene, use the new name everywhere: behaviors, choreographies, `trigger` in screens, and test names (looking up an old name through `keys` throws `UnknownScene` at runtime).
6. Run the product's type check (`tsc --noEmit` or the like) and fix where it stops.
7. Fix the tests and run them. Add the paths with no test that `robustive scaffold` reports.
8. Regenerate the diagram with `robustive update`, and run `robustive check`. Fix what it reports with the steps in [fix-check.md](fix-check.md).

## What to confirm

- `robustive check` exits with 0. No `[pending]` remains.
- The old names of renamed scenes do not remain in the code or the tests.
- The diagrams were regenerated with `update` (positions are kept; use `--relayout`, which discards positions people fixed, only when needed).
