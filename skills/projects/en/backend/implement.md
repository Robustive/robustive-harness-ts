# Fill in a handed-over use case (backend)

The backend's procedure. The writing rules are not repeated here (follow `robustive-java.md` in this folder).

## Steps

1. Run `robustive check --project <backend name>`. The `[pending]` lines per use case under the heading (`# backend: <name>`) are what to write (methods of `<Usecase>Behavior`). `entry of …` is an entry point method; the others are scene methods.
2. If a skeleton (`<Usecase>Behavior`, `<Usecase>BehaviorTest`) is missing, or the line for the neutral contract and the Java layer is not `[ok]`, ask the coordinator to run `robustive scaffold` (do not run it in this folder).
3. Write the entry point methods (the `endpoints` field): check only the shape of the incoming values, and rewrite the mark into the `return` to the scene of the same name given in the comment. Use neither the actor nor `deps`. If the shape is bad, throw `InvalidEntryValues` (the Usecase API answers 400).
4. Write the scene methods (the `scenes` field): rewrite the mark line (`throw new NotImplementedYet("…")`) into a `return` to the next scene given in the comment. The `return` must go where `@next` in the definition says. Taking the identity, reading data and checking permissions go here.
5. Add the ports you use (repositories and the like) to the `<Usecase>Behavior.Deps` record, and use them through `deps` inside the methods. Add the assembly of the `Deps` passed to the tool-generated `BehaviorDelegates` to `BackendDependencies.java` where the Usecase API lives (the `backend` package of `implementation`) whenever a use case is added, including use cases without dependencies (compilation stops if one is missing).
6. If a destination is needed when permission is refused, write it in the `unauthorized` field in the form of the skeleton's comment (return a goal only when someone not signed in is refused, that is, a kind with `signsInAs` in `subjects.actors` of the config, whose `unauthenticated()` in `ActorKind` is true; return `null` for other kinds. The comment's form is `if (actor.kind() instanceof ActorKind kind && kind.unauthenticated())`. If a skeleton written by an earlier version of the tool has `actor.kind() == ActorKind.nobody` in the comment, change it to this form).
7. Rewrite the test skeleton (`<Usecase>BehaviorTest`) into real tests (the skeleton fails once the behavior is written).
8. Run this project's compilation and tests (`gradle build` in this folder). To check one HTTP round trip, start it with `gradle :implementation:bootRun` and send values to `POST /api/domain/<domain>/usecase/<usecase>/course/<course>/scene/<scene>` (the actor is decided by `ActorResolver`).
9. Run `robustive check --project <backend name>` again. If anything besides `[pending]` appears, fix it following [fix-check.md](fix-check.md).
10. When the Java part is finished, say so to whoever asked (the coordinator, or another agent). Do not regenerate the diagrams from here.

## What to confirm

- `robustive check --project <backend name>` ends with 0 and no `[pending]` line remains.
- You have not rewritten the layer owned by the tool, the neutral contract, the definitions and the endpoint types, the rules copy, this skill or the `CLAUDE.md` section.
- Java compiles and the tests pass.
