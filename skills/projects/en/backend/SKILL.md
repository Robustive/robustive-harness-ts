---
name: robustive-backend
description: Procedures for the work the backend (Java) folder owns in robustive-driven development split into projects. Use it when filling in a handed-over use case's Java behavior skeleton (scene methods, entry point methods) and tests, or fixing what robustive check --project reports.
---

# Procedures for robustive-driven development (backend)

This folder is the backend (Java) of the product. Writing the definitions, the diagrams and `scaffold` are the work of the coordinator working in the parent (an agent or a person). This skill holds only the procedures for the places written in Java.

- What it owns: the behaviors `<Usecase>Behavior` in the hand-written layer (default `implementation/src/main/java`), their tests (default `implementation/src/test/java`), and the evidence implementations (default `domain/src/main/java`). The locations are in the table of the robustive section of this folder's `CLAUDE.md`.
- The Usecase API (the HTTP entry: `UsecaseApi`, `UsecaseApiController`, `ActorResolver`, `Application` and `BackendDependencies` in the `backend` package of `implementation`) and the Gradle setup were placed by `robustive init` and belong to the product (edit them as needed). When a use case is added, add its `Deps` to `BackendDependencies.java`.
- Do not edit the layer owned by the tool (`domain/src/generated/java`, `implementation/src/generated/java`) or the neutral contract (`scenes.json` in the contract folder). `robustive scaffold` regenerates them.
- The shapes of the incoming values are decided by the endpoint types beside the definitions (in the contract folder). The Java readers of the entry values are generated from them. To change a shape, do not adjust it in Java; ask the coordinator (say what to change and why).
- You learn what to write, and when you are done, with `robustive check --project <backend name>`. For how to run it, and the list of what not to touch, see the robustive section of `CLAUDE.md` (in this folder).

## Which file to read for which task

| Task | File to read |
| --- | --- |
| Fill in a handed-over use case | [implement.md](implement.md) |
| Fix what `robustive check --project` reports | [fix-check.md](fix-check.md) |

## Writing rules

How to write things is not in this skill but in the rules copy (`.claude/rules/robustive-java.md` in this folder; rules 1 to 12; it is read when you touch a `.java` file).
