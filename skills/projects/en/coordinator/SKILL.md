---
name: robustive
description: Procedures for the work the parent folder (the coordinator) owns in robustive-driven development split into projects (the contract, the frontends and the backend laid out under one parent folder). Use it when adding or changing a use case, viewing or fixing a diagram, or fixing what robustive check reports on the side of the definitions, the diagrams and the generated files.
---

# Procedures for robustive-driven development (coordinator)

This product lays out projects under the parent folder: the contract (definitions, endpoint types, the neutral contract, diagrams), the frontend (TypeScript; one, or two or more) and the backend (Java). Which folder is which is in the table of the robustive section of the parent's `CLAUDE.md`.

The use case definitions (Robustive-ts Scenes and the classes that extend `Scenario`) are the source of truth. The definitions are the contract between the frontend and the backend. Only the coordinator (the agent working in the parent, or a person) writes and changes the definitions and the endpoint types. The commands that write files (`robustive scaffold`, `robustive visualize`, `robustive update`, `robustive rules sync`) also run only in the parent. People confirm the flow in the diagrams. Make the code fit the definitions (do not bend the definitions or the diagrams to fit the code).

The procedures are the same whether there is one agent or three. Hand the frontend's and the backend's parts to other agents, or move into each folder yourself and continue. Each side learns what it has to write from the current state with `robustive check --project <name>` (the tool writes no hand-over files).

## Which file to read for which task

Read only the procedure you need.

| Task | File to read |
| --- | --- |
| Add a new use case | [add-usecase.md](add-usecase.md) |
| Change an existing use case (add or remove scenes, rename, change branches, change the kinds that start it) | [change-usecase.md](change-usecase.md) |
| Fix what `robustive check` reports | [fix-check.md](fix-check.md) |
| View a diagram, or fix positions in it | [diagram.md](diagram.md) |

## Commands to run

Commands are written here as `robustive <command>`. Prefix them with `npx`, `yarn` or `pnpm` as the robustive section of the parent's `CLAUDE.md` does.

| Command | What it does | Where to run it |
| --- | --- | --- |
| `robustive visualize` | Creates diagrams for use cases that have none | Parent |
| `robustive scaffold` | Creates the neutral contract, the Java generated files and skeletons, the frontend skeletons, the registration tables and the endpoint type files (leaves existing files as they are and reports missing shells) | Parent |
| `robustive update` | Compares with the current diagrams, reports the differences, then regenerates them (keeps positions) | Parent |
| `robustive check` | Confirms, for every side, that the definitions, the diagrams, the code, the generated files and the copies agree (writes nothing) | Anywhere |
| `robustive check --project <name>` | Reports what that side (a frontend or the backend) has to write (`[pending]`). Its exit code comes only from that side's checks (other sides get one `[INFO]` line; a green result does not mean everything agrees) | Anywhere (the form for running it from that side's folder is in that side's `CLAUDE.md` section) |
| `robustive show` | Prints a diagram's contents and layout warnings | Anywhere |
| `robustive rules sync` | Regenerates the rules copies, the skills and the `CLAUDE.md` sections in the folder of each role, for the installed version of the tool | Parent |

## When there are two or more frontends

Which frontend starts which use case is decided by the kinds in the definitions' `static authorizations` (`projects.frontend` in the config lists the kinds of each frontend). A use case whose authorizations list at least one kind of a frontend belongs to that frontend. Skeletons and diagrams (under `<frontend name>/` in the diagrams folder) are made per frontend. A use case that lists no frontend's kind (a timer and the like, started inside the backend) gets no TypeScript skeletons, and its diagrams go under `<backend name>/` in the diagrams folder. `robustive check` prints a heading (`# frontend: <name>`) per frontend.

## Writing rules

How to write things is not in this skill but in the rules copies (they are read when you touch a matching file). If you are unsure how to write something during a procedure, read the copy.

- The definitions (the domain `src/domain`: Scenes, `@next`, `static authorizations`, actors, endpoint types, evidence types, `@entity`, and the list of screens `Boundaries`): `.claude/rules/robustive-definitions.md` in this folder (the parent)
- The frontend implementation: `.claude/rules/robustive-typescript.md` in the frontend folder. Java: `.claude/rules/robustive-java.md` in the backend folder
