---
name: robustive-frontend
description: Procedures for the work a frontend (TypeScript) folder owns in robustive-driven development split into projects. Use it when filling in the frontend scenes of a handed-over use case's behavior, its choreographies, screens and tests, or fixing what robustive check --project reports.
---

# Procedures for robustive-driven development (frontend)

This folder is one of the frontends of the product. The coordinator in the parent folder (the agent working in the parent, or a person) owns the overall flow (definitions, diagrams, `scaffold`). This skill holds the procedures for what the frontend owns.

- What it owns: the frontend scenes of behaviors, the frontend choreographies, screens and tests. Inside a behavior, the Java side writes the contents of the backend scenes and the entry points.
- To change scenes, branches, the kinds that can start a scene, or the entry points, do not work around it in code; ask the coordinator (say what to change and why). When the definitions change, what `robustive check --project` reports as yours changes too.
- You learn what to write, and when you are done, with `robustive check --project <this frontend's name>`. The form for running it from this folder (one command), what not to edit and the commands not to run are in the robustive section of this folder's `CLAUDE.md`.

## Which file to read for which task

| Task | File to read |
| --- | --- |
| Fill in a handed-over use case | [implement.md](implement.md) |
| Fix what `robustive check --project` reports | [fix-check.md](fix-check.md) |

## Writing rules

How to write things is not in this skill but in the rules copy (`.claude/rules/robustive-typescript.md` in this folder; it is read when you touch a matching file).
