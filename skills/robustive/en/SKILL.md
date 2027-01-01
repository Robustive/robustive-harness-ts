---
name: robustive
description: Procedures for robustive-driven development (the use case definitions are the source of truth; robustive-harness-ts generates skeletons and diagrams from them, and check confirms them). Use it when adding or changing a use case, fixing what robustive check reports, or viewing or fixing a robustness diagram.
---

# Procedures for robustive-driven development

These procedures are for a TypeScript backend. When the backend is Java (`code.backend` in the config is `"java"`), follow the "recommended flow" in the Java rules copy (`robustive-java.md`). Then the shells of the TypeScript behavior's backend scenes and entry points (`endpoints`) run in Java, so do not write them (the skeleton writes them as `throw new Error("RunsInBackend: …")` from the start; `check` does not count them). In a behavior from an older skeleton where `NotImplementedYet` remains in backend scenes and entry points, change them to the `RunsInBackend: …` form (replace only the first word of the mark), and write no contents.

In this product, the use case definitions (Robustive-ts Scenes and the classes that extend `Scenario`) are the source of truth. The tool robustive-harness-ts generates skeletons and robustness diagrams from the definitions, and `robustive check` confirms that the definitions, the diagrams and the code agree. People confirm the flow in the diagrams. Make the code fit the definitions (do not bend the definitions or the diagrams to fit the code).

## Which file to read for which task

Read only the procedure you need.

| Task | File to read |
| --- | --- |
| Add a new use case | [add-usecase.md](add-usecase.md) |
| Change an existing use case (add or remove scenes, rename, change branches) | [change-usecase.md](change-usecase.md) |
| Fix what `robustive check` reports | [fix-check.md](fix-check.md) |
| View a diagram, or fix positions in it | [diagram.md](diagram.md) |

## Commands to run

Commands are written here as `robustive <command>`. Prefix them with `npx`, `yarn` or `pnpm` as the robustive section of `CLAUDE.md` does.

| Command | What it does |
| --- | --- |
| `robustive visualize` | Creates diagrams for use cases that have none |
| `robustive scaffold` | Creates skeletons and the registration tables (leaves existing files as they are and reports missing shells) |
| `robustive update` | Compares with the current diagrams, reports the differences, then regenerates them (keeps positions) |
| `robustive check` | Confirms that the definitions, the diagrams and the code agree (writes nothing) |
| `robustive show` | Prints a diagram's contents and layout warnings |
| `robustive rules sync` | Regenerates the rules copies and this skill for the installed version of the tool |

## Writing rules

How to write things is not in this skill but in the rules copies (they are read when you touch a matching file). If you are unsure how to write something during a procedure, read the copy.

- The domain (`src/domain`: the definitions' Scenes, `@next`, `static authorizations`, actors, endpoints, evidence types, `@entity`, and the list of screens `Boundaries`): `robustive-definitions.md` in the rules copies folder (`.claude/rules/` by default)
- Implementation (behaviors, screens, `Views`, entry data): `robustive-typescript.md` in the same folder (and `robustive-java.md` if the backend is Java)
