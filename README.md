# robustive-harness-ts

[日本語](README.ja.md)

A CLI that draws robustness diagrams from Robustive-ts Scenes definitions (`const XxxScenes = { basics: …, alternatives: …, goals: … } satisfies Scenes`).

> **Requires Robustive-ts 1.3.0 or later.** Only definitions written as values are read (`export const XxxScenes = { … } satisfies Scenes` and `export type XxxScenes = typeof XxxScenes`; each scene's value is `withValues<{ … }>()` or `empty`). Definitions written as types (`type XxxScenes = { basics: … }`, up to 1.2.0) are not read; the tool stops and tells you how to rewrite them.

- Diagrams are SVG. You can view them as plain images on GitHub, in your editor's preview, or in a browser.
- Each diagram file also stores the symbol positions as data, one element per line. When you move a symbol, the git diff shows only that line.
- You can fix positions by hand. Your fixes survive when the diagram is regenerated.
- The source of truth for what a diagram contains (what exists and what connects to what) is the Scenes definitions and the behavior. A diagram file stores only positions. `check` compares the committed diagrams (the baseline) with the current definitions and code, and sorts what changed into kinds (`resolved`, `deviated`, `regressed`).

> **Note:** Scene names can be written in Japanese (`ユーザはサインインボタンを押す`) or in English camelCase (`userClicksSignInButton`) ([Scene names](#scene-names)). The tool's own messages (errors, warnings, logs) and the index are in Japanese. Most examples below use Japanese scene names, as Robustive-ts scene names usually are; they appear verbatim, with an English gloss in parentheses where it helps.

A sample diagram (`signIn` from the English sample app, generated from the code in `examples/app-en/`):

![Robustness diagram for signIn](examples/app-en/diagrams/signIn.robustive.svg)

More samples are in [examples/diagrams/](examples/diagrams/), [examples/app/diagrams/](examples/app/diagrams/), and [examples/app-en/diagrams/](examples/app-en/diagrams/).

The specification and design decisions are in [docs/SPEC.md](docs/SPEC.md) (Japanese). Detailed explanations of how things work are in [docs/specifications/](docs/specifications/README.md) (Japanese).

## Installation

Install the package `@robustive/robustive-harness-ts` into your product as a dev dependency, and start with `robustive init`. The command is `robustive`. You need Node 20 or later. `typescript` comes with the package (it reads your definitions with it).

```bash
npm install --save-dev @robustive/robustive-harness-ts   # with yarn: yarn add -D …
npx robustive init      # In a terminal, it asks for the language, the backend language, and whether to add an example
npm install             # Installs the dependencies init added to package.json
```

`init` writes the dependencies into `package.json`, and places the base, the config, and the texts for agents (details in [init](#init-start-robustive-driven-development)).

To start with the frontend, the backend (Java), and the contract in separate folders, run `npx robustive init --projects --base-package <Java package>` in the parent folder instead ([Start split projects](#start-split-projects-with-init---projects)).

| What it places | Owner |
| --- | --- |
| Dependencies in `package.json` (`@robustive/robustive-ts`, and `typescript` and `vitest` when missing) and `scripts.test` | The product (added only when missing) |
| `tsconfig.json` (only when missing), `robustive.config.ts` | The product |
| The base files (`src/domain/`, `src/implementation/`) and empty registration tables | The product (`scaffold` regenerates the registration tables) |
| The example use case `notes.addNote` (with `--example`) | The product |
| The rules copies (`.claude/rules/robustive-*.md`), the skill (`.claude/skills/robustive/`), the marked section of `CLAUDE.md` | The tool (`rules sync` regenerates them, `check` looks for stale ones) |

Your first use case:

- **Try the example**: `npx robustive init --example` → `npm install` → `npm test` (the example's behavior tests pass) → `npx robustive visualize` (creates the diagram) → `npx robustive check` (0).
- **Add your own**: ask an agent for a feature; it follows the skill's procedure (`.claude/skills/robustive/add-usecase.md`): write the definition → `visualize` → `scaffold` → fill in the shells → fill in the tests → `update` → `check` ([Recommended workflow](#recommended-workflow)).

With a config file ([below](#config-file-robustiveconfigts)), you can put the commands in the `scripts` of your `package.json`:

```json
{
  "scripts": {
    "gen:code": "robustive scaffold",
    "gen:diagram": "robustive update",
    "check": "robustive check"
  }
}
```

To build from source, clone the repository and run `yarn install && yarn build` (yarn 4). This produces `dist/cli.js`; at the root of this repository, run `node dist/cli.js` in place of `robustive`. The examples below use the form `robustive <command>`.

## Usage

The commands that create and compare diagrams are split by role. This keeps an agent from regenerating diagrams without comparing them first.

| Command     | Role                                                                     | Writes files?                          |
| ----------- | ------------------------------------------------------------------------ | -------------------------------------- |
| `visualize` | Creates the first diagram for a scenario (one Scenes file) that has none | Only creates diagrams that don't exist |
| `update`    | Compares with the existing diagrams, then regenerates them               | Writes after comparing                 |
| `check`     | Only compares                                                            | Never                                  |

If you put a config file (`robustive.config.ts`, [below](#config-file-robustiveconfigts)) at the root of your product, you can run every command without arguments.

### Recommended workflow

The intended use is to start from a boilerplate and build the product by adding one feature (roughly, one use case) at a time. To add a feature, go in this order:

1. A person says what feature they want.
2. An agent writes the scenario (the basic course and the alternative courses).
3. The agent turns the scenario into Scenes. It fills in the branches (which scene comes after which) with the `@next` annotation in the definitions ([Annotations](#annotations)). This annotation is the source of truth for branches.
4. The agent runs `visualize`. The diagrams (SVG) are created. Red marks caused by screens that don't exist yet (`呼び出し箇所なし`, "no call site") are allowed (they aren't implemented yet).
5. The agent writes a draft PR (with the robustness diagrams pasted in, so a person can check them). A person checks the robustness diagrams (there is not a single line of code yet).
6. The agent runs `scaffold`. The behaviors, choreographies, and tests (specs) are created.
7. The agent implements the behaviors. The scene each `return` leads to follows `@next` in the definitions.
8. The agent writes the tests.
9. The agent opens the PR (takes it out of draft). Before that, it runs `check` to compare the definitions, the diagrams, and the implementation. The goal is no warnings. Unusual entry points are resolved in the config file, with a person involved.
10. A person reviews the robustness diagrams and the code in the PR.
11. A person merges it.

### init: start robustive-driven development

**Robustive-driven development** is the name for developing along the features of Robustive-ts and robustive-harness-ts. The definitions (Scenes) are the source of truth: skeletons and diagrams are generated from them, and `check` confirms that the definitions and the code agree. `robustive init` sets up a product that has only installed the tool (a folder with only `npm init`/`yarn init`, or a fresh Vite skeleton) so it can start this way of working.

```bash
robustive init [--lang ja|en] [--backend typescript|java] [--base-package <Java package>] [--example|--no-example]
```

- The folder you run it in is the product root. It needs `package.json` (without one, it writes nothing and exits 2).
- It runs no outside commands (npm, yarn, pnpm) and uses no network. It only writes the dependencies into `package.json` and tells you the command to install them.
- Only when both standard input and standard output are terminals does it ask for what the arguments don't give. Otherwise (agents, CI) it uses the defaults.

| Question | Prompt | Default | Not asked when |
| --- | --- | --- | --- |
| Language | `Language? [ja/en] (ja)` | `ja` | `--lang` is given. The config file already exists (its `language` is used) |
| Backend language | `Backend language? [typescript/java] (typescript)` | `typescript` | `--backend` is given. The config file already exists (its `code.backend` is used) |
| Java base package | `Java base package? (e.g. com.example.app)` | None (outside a terminal with no argument: 2) | TypeScript backend. `--base-package` is given. The config file already exists |
| Example use case | `Add an example use case? [y/N]` | Not added | `--example`/`--no-example` is given |

The language you pick (`language` in the config) applies to the actor names in diagrams, the scene names of the example, the comments in the base, the `CLAUDE.md` section, the skill, the domain rules, and the comments and placeholders in what `scaffold` writes. The implementation rules (`robustive-typescript.md`, `robustive-java.md`) are copied in Japanese for now even if you pick English (it says so).

What it places (default locations; only what is missing is created):

| Path | Role |
| --- | --- |
| `package.json` | Dependencies (`@robustive/robustive-ts` in `dependencies`; `typescript` and `vitest` in `devDependencies` when missing). `scripts.test` becomes `vitest run --passWithNoTests` when it is missing or is the `npm init` placeholder |
| `tsconfig.json` | Only when missing, a small one (`strict`, `moduleResolution: "Bundler"`, no path aliases) |
| `robustive.config.ts` | The config (`usecases`, `source: ["src"]`, `out: "diagrams"`, `architecture: "client-server"`, the actor names, `rules.paths`) |
| `src/domain/actors/index.ts` | The actor kinds (`nobody`, `authenticatedUser`) and their classes, and `isUnauthenticated`, which tells someone not signed in ([Before and after signing in](#before-and-after-signing-in-signsinas)) |
| `src/domain/usecases/index.ts`, `directive.ts` | The use case list `R` and its types, and the directive type (`responseWith`) |
| `*.generated.ts` (4 files; 3 with a Java backend) | Empty registration tables and the sign-in table `signIn.generated.ts` (`scaffold` regenerates them afterwards) |
| `src/implementation/shared/` | The bridge from behaviors to Robustive-ts, the type of the port to the backend (`BackendPort`), and the endpoint types (`endpoints`) |
| `src/implementation/frontend-shared/` | What frontend choreographies receive, the port implementation, and the frontend service (`trigger`). With a Java backend, also the delivery port over HTTP (`httpBackendPort.ts`) |
| `src/implementation/backend/` | The API that runs requests (`usecaseApi.ts`) and the dependency wiring (`dependencies.ts`). TypeScript backend only |
| `src/implementation/test/support/scenario.ts` | The behavior test support. TypeScript backend only |
| `.claude/rules/` | The rules copies (`robustive-typescript.md`, `robustive-definitions.md`; also `robustive-java.md` with a Java backend) |
| `.claude/skills/robustive/` | The skill (`SKILL.md` and four procedures) |
| `CLAUDE.md` | The section between the markers `<!-- robustive:begin -->` and `<!-- robustive:end -->` |

- **Two owners.** What the tool owns (the rules copies, the skill, the marked section of `CLAUDE.md`) is regenerated by `rules sync`, and `rules check` and `check` look for stale copies. What the product owns (the config, `tsconfig.json`, the base, the example) is created only when missing and never touched afterwards. `scaffold` regenerates the registration tables every time.
- **Three texts reach the agent** (each is read at a different time): the `CLAUDE.md` section (always read: that this is robustive-driven development, the commands to run, the files not to edit, the folder layout, the language to write in), the rules copies (read when a matching file is touched: how to write things; the domain (`src/domain`) rules match `rules.paths.definitions`, the implementation rules match `rules.paths.typescript`), and the skill (invoked when work starts: what to do, in which order, and what to confirm).
- **Running it again gives the same result.** The second run lists everything as `[exists]`.
- **In an existing product**: dependencies already in `package.json` are not touched, versions included. `scripts.test` with other contents is not touched (when it adds to `scripts`, it sorts the `scripts` keys by name, so the order of a Vite skeleton's `dev`, `build`, `preview` changes). It doesn't touch `tsconfig.json` (including Vite's references-only form), `vite.config.ts`, or your screens. If the config file exists, the language and the backend come from it, and `--lang`, `--backend`, and `--base-package` are not used. In `CLAUDE.md` it replaces only what is between the markers (or appends the section when there are none), and doesn't change a byte outside them. With broken markers it writes nothing and exits 1.
- Right after it, the type check and the tests pass (with no example, there are 0 tests and the result is 0). With the example, `check` is 0 too.

Example output (in a folder with only `npm init -y`, `robustive init --lang en --no-example`):

```text
# init

[rewrite]: package.json (added @robustive/robustive-ts ^1.5.0, typescript ^5.9.0, vitest ^5.1.0; set scripts.test to "vitest run --passWithNoTests")
[gen]: tsconfig.json
[gen]: robustive.config.ts
[gen]: src/domain/usecases/
[gen]: src/domain/actors/index.ts
…
[gen]: src/implementation/test/support/scenario.ts
[gen]: .claude/rules/robustive-typescript.md
[gen]: .claude/rules/robustive-definitions.md
[gen]: .claude/skills/robustive/SKILL.md
…
[gen]: CLAUDE.md

[gen] 26, [rewrite] 1, [exists] 0
[INFO]: Run "npm install" to install the added dependencies
[INFO]: the implementation rules (robustive-typescript.md) are available in Japanese only for now
```

The labels are `[gen]` (created), `[rewrite]` (added to an existing file, or replaced the section), and `[exists]` (already there; not touched). The install command (`npm install`/`yarn install`/`pnpm install`) is chosen from `packageManager` in `package.json`, or from the lock file.

| Exit code | Meaning |
| --- | --- |
| 0 | Placed (or already there) |
| 1 | A file can't be written. The `CLAUDE.md` markers are broken |
| 2 | Usage error (`package.json` missing or unreadable, an unknown argument, `--backend java` without `--base-package`, and so on) |

**With a Java backend** (`robustive init --backend java --base-package com.example.app`): the config gets `code: { backend: "java", java: { basePackage: "com.example.app" } }` and `rules.paths.java`, and `robustive-java.md` is copied too. The TypeScript backend base (`backend/`, the test support) is not placed. Instead, `init` places a Java version of the Usecase API (the counterpart of `usecaseApi.ts`, served with Spring Boot), the actor classes, and the Gradle setup under the Java root (`java/`; the backend root with [projects](#split-projects-frontend-backend-and-contract-side-by-side)). Like the TypeScript base, they are created only when missing and belong to the product afterwards. The example stops at the definition, the behavior (with the endpoint types), and the frontend choreography; then `robustive scaffold` creates the neutral contract and the Java code for it.

| Path (under the Java root; `<base>` is `code.java.basePackage` as folders) | Role | TypeScript counterpart |
| --- | --- | --- |
| `settings.gradle.kts`, `build.gradle.kts`, `domain/build.gradle.kts`, `implementation/build.gradle.kts` | Gradle (Kotlin DSL). The versions live in the root `build.gradle.kts` only: Java 25, Spring Boot 4.2.0, `io.github.robustive:robustive-java:0.1.0`. `src/generated/java` is added to the main sources | `package.json`, `tsconfig.json` |
| `.gitignore` | `.gradle/` and `build/` | — |
| `domain/src/main/java/<base>/domain/actors/AppActor.java` | The product's actors: one record per key of the `subjects.actors` table (`Nobody()`, the others `(String id)`); `kind()` returns `ActorKind` | `src/domain/actors/index.ts` |
| `implementation/src/main/java/<base>/implementation/shared/` | `InvalidEntryValues` (400), `EntryRefused` and `ActorRefusal` (401/403) | the same names in `shared/endpoints.ts` |
| `implementation/src/main/java/<base>/implementation/backend/UsecaseApi.java`, `GoalBody.java` | Runs a request with a resolved actor and turns the result into a status and a body. No Spring | `backend/usecaseApi.ts` |
| same folder, `BackendDependencies.java` | The `@Bean` of `BehaviorDelegates.Deps`. **Add each use case you add** (the compiler stops until you do; unlike `dependencies.ts`, use cases without dependencies too). The `UsecaseApiTest` that `init` places calls `new BackendDependencies().behaviorDeps()` with no arguments, so when you add parameters (other `@Bean`s) to `behaviorDeps`, fix the test too | `backend/dependencies.ts` |
| same folder, `UsecaseApiController.java`, `ActorResolver.java`, `Application.java`; `implementation/src/main/resources/application.properties` | The Spring Boot entry | (the product writes it) |
| `src/implementation/frontend-shared/httpBackendPort.ts` (under the product root, or each frontend root with projects; not under the Java root) | The frontend delivery port: a `BackendPort` that `fetch`es the Spring Boot entry | (the product writes it) |
| `implementation/src/test/java/<base>/implementation/backend/UsecaseApiTest.java` | One test that calls the API directly (a name not in the definitions is 404) | — |

- With no use case definitions yet, `init` also creates the zero-use-case neutral contract (`contract/scenes.json`) and the tool-owned Java layer (`R`, `ResponseDirective`, `UsecaseCatalog`, `ActorKind`, `BehaviorDelegates`), byte for byte what `scaffold` would write. So right after `init` (and installing), `check` is 0 and `gradle build` passes. If definitions already exist, it doesn't create them and tells you to run `scaffold`.
- `ActorKind` (and `actors.kinds` in the neutral contract) lists the keys of every `static authorizations` first, then the keys of the `subjects.actors` table that aren't there yet, in the order of the config (none when `subjects.actors` is not a table). In an existing product whose table keys all appear in the definitions, nothing changes.
- Only `UsecaseApiController`, `ActorResolver`, `Application` and `BackendDependencies` read Spring. The behaviors (`<Usecase>Behavior`), `UsecaseApi`, `GoalBody` and `shared` don't (you can test them without starting Spring).
- No Gradle wrapper is placed (it contains a binary); run `gradle wrapper` in the Java root to add one. If the Java root already has `gradlew`, the `[INFO]` line says `./gradlew build` and `./gradlew :implementation:bootRun` instead.

**Java Usecase API in an existing Gradle project** (for example, one made with Spring Initializr first): if any of the four Gradle files (`settings.gradle.kts`, `build.gradle.kts`, `domain/build.gradle.kts`, `implementation/build.gradle.kts`) already exists in the Java root and differs from what `init` would write, `init` leaves it alone and names the differing files in an `[INFO]` line right after the build line (a file `init` placed and you haven't changed is not named). For each module whose `build.gradle.kts` already exists and differs (`domain`, `implementation`), `init` places a tool-owned Gradle script next to it, `robustive.gradle.kts`, with what the placed code needs from the tool: the source folder `src/generated/java`, `io.github.robustive:robustive-java:0.1.0` (as `implementation`, so a module with only the `java` plugin works too), and UTF-8 sources. `robustive scaffold` rewrites the scripts that exist (so a new robustive-java version reaches them) and never creates one; `check` doesn't look at them. Add one line at the end of each of those `build.gradle.kts` files, and the rest yourself: Spring Boot 4.2.0 with `spring-boot-starter-webmvc` in `implementation` (which depends on `domain`), and Java 25. For example (Kotlin DSL):

```kotlin
// domain/build.gradle.kts and implementation/build.gradle.kts: at the end
apply(from = "robustive.gradle.kts")

// implementation/build.gradle.kts (with the Spring Boot 4.2.0 plugin and its BOM)
dependencies {
  implementation(project(":domain"))
  implementation("org.springframework.boot:spring-boot-starter-webmvc")
  testImplementation("org.springframework.boot:spring-boot-starter-test")
}

// every module
java { toolchain { languageVersion = JavaLanguageVersion.of(25) } }
```

If only the root files (`settings.gradle.kts`, `build.gradle.kts`) differ, no script is placed (the modules' `build.gradle.kts` are `init`'s own), and the `[INFO]` line lists everything to add by hand instead: the source folder, robustive-java (`api`, in `domain`), Spring Boot, Java 25, and UTF-8 sources.

**URL and body**: `POST /api/domain/{domain}/usecase/{usecase}/course/{course}/scene/{scene}`. The body is the values object, optionally with `meta: { "id": "<scenario id>" }` (used only when it is a string). The response status and body come from `UsecaseApi.Response`. A body that isn't readable JSON (or no body) is 400 `{"error":"invalid"}`; other methods get Spring's default 405.

| Order | Case | Response |
| --- | --- | --- |
| 1 | A name is missing, the course is not `basics`/`alternatives`, or the domain and use case are not in `R.FACTORIES` | 404 `{"error":"notFound"}` |
| 2 | The values are not an object, or (after dropping `meta`, `scene`, `course`, `directive`, `__proto__`, `constructor`, `prototype`) are not JSON values | 400 `{"error":"invalid"}` |
| 3 | The scene is not an entry (`NoSuchScene`) | 404 |
| 4 | The entry threw `InvalidEntryValues` | 400 |
| 5 | Refused by kind: by the declaration (`NotAuthorized`), or the scene body threw `EntryRefused` | 401 `{"error":"unauthorized"}` for someone not signed in (a kind with `signsInAs` in the config: `unauthenticated()` of `ActorKind`), 403 `{"error":"forbidden"}` for other kinds |
| 6 | Any other failure, or a `RuntimeException` while running | 500 `{"error":"internal"}` (one WARNING log line with the error class name only) |
| 7 | Success that ended at the goal of an unauthorized destination | 401, the body is the goal |
| 8 | Success with the directive `responseWith` | That status (outside 200–599: 500) |
| 9 | Other success | 200, the body is the goal (the scene's values, then `scene` and `course`) |

Where it differs from TypeScript (the tool cannot align these): when someone not signed in sends malformed values, TypeScript answers 401 and Java 400 (robustive-java calls the entry check before the authorization, for everyone); the error names in the records (`EndpointNotFound` in TypeScript is `SceneNotFound` in Java; Java records authorization refusals too); the key order of the body (Java: the values, `scene`, `course`; the same as JSON); TypeScript doesn't check the range of `responseWith`.

**Replacing the actor resolver**: `Application` holds a placeholder `ActorResolver` that always returns `new AppActor.Nobody()`, used only when there is no other `ActorResolver` bean (`@ConditionalOnMissingBean`). Add your own as a bean, and it takes over:

```java
@Component
class SessionActorResolver implements ActorResolver {
  @Override
  public Actor resolve(HttpServletRequest request) {
    String accountId = (String) request.getSession().getAttribute("accountId");
    return accountId == null ? new AppActor.Nobody() : new AppActor.AuthenticatedUser(accountId);
  }
}
```

If the `subjects.actors` table has no `nobody` (or is not a table), `AppActor.java` and the placeholder are not placed; `init` says so in an `[INFO]` line, and you write the actor classes and an `ActorResolver` bean.

**Build and run** (in the Java root): `gradle build` (compiles and runs the tests), `gradle :implementation:bootRun` (starts the server; port 8080 by default).

**The frontend delivery port is placed too**: `src/implementation/frontend-shared/httpBackendPort.ts` (under each frontend root with projects; only when missing, and it belongs to the product afterwards) is a `BackendPort` that sends each request with `fetch` to the URL and body above. Pass how to carry authentication (`credentials`, an `Authorization` header, and so on) as the second argument; `method` and `body` in it are not used. A response body that isn't JSON gives `body: undefined` (the hand-over then fails with `UsecaseApiError`), and an error thrown by `fetch` (no connection) is thrown as is. Use it where the screen creates the frontend service:

```ts
import { httpBackendPort } from "./implementation/frontend-shared/httpBackendPort"
import { createFrontendService } from "./implementation/frontend-shared/service"

const service = createFrontendService({
  backend: httpBackendPort("http://localhost:8080", { credentials: "include" })
})
```

With a TypeScript backend it is not placed (the tool doesn't decide the URL there).

The `init` output ends with `[INFO]` lines for Java: how to build (`gradle build`, `gradle wrapper`; `./gradlew` when the wrapper is already there), the Gradle files that already existed and were not written (see above), and the file to add dependencies to when you add a use case (`BackendDependencies.java`).

**Not there yet**: authentication (the actor resolver and how the frontend carries the session or token are the product's); screens (`trigger` calls, `Boundaries` and `Views`); English implementation rules.

### visualize: create diagrams for scenarios that have none

```bash
# Build from the Scenes definitions only
robustive visualize examples/scenes/placeOrder.ts --out diagrams

# Also read the code (connections, the screens that receive operations, where goals lead, @entity on type declarations)
robustive visualize \
  examples/app/src/domain/usecases/account/signIn.ts \
  examples/app/src/domain/usecases/shop/placeOrder.ts \
  examples/app/src/domain/usecases/shop/restock.ts \
  --source examples/app/src \
  --project examples/app/tsconfig.json \
  --entry "MCP=エージェント:examples/app/src/agent/tools.ts" \
  --entry "Timer=サービス:examples/app/src/jobs" \
  --out diagrams/app
```

(`エージェント` means "agent" and `サービス` means "service"; they are actor names.)

Each use case gets one diagram, `<usecase>.robustive.svg` (`signIn.robustive.svg` for `SignInScenes`). If two or more operations start from one screen, the use case is split into one diagram per operation ([When a diagram is split](#when-a-diagram-is-split)).

- `visualize` does not create a diagram for a scenario that already has one. If you name a Scenes file and its diagram already exists, it refuses and writes nothing (exit code 1). Use `update` to regenerate.
- If you don't name any files (and run everything in the config file), it creates diagrams only for scenarios that have none, and skips the rest (exit code 0).
- Standard output has the same shape as `scaffold`: a tree by domain, with one line per diagram file under each scenario. `[gen]` (green) is a diagram it created, and `[exists]` (gray) is an existing diagram of a scenario it skipped (a scenario split per operation lists every diagram). Then a blank line and the count line `[gen] <n>, [exists] <n>` (the number of files). If anything was skipped, one `[INFO]` line follows, pointing to `robustive update`. When there are no domains (you pass the files as arguments, or the config's `usecases` has no domain folders), the domain level of the tree is left out. Colors and links follow the same rules as `scaffold`. The `check`-style comparison log is not printed for the diagrams it creates. The list of red marks and the warnings for expressions it could not read come after the count line, as before.

```
account
  ├─ signIn
  │     [exists]: diagrams/account/signIn.robustive.svg
  └─ viewPublicProfile
        [gen]: diagrams/account/viewPublicProfile.robustive.svg

[gen] 1, [exists] 1
[INFO]: Scenarios that already have diagrams were left as they are (run "robustive update" to regenerate them)
```

- `--relayout` is not accepted (it is an argument error, exit code 2).

| Argument                                       | Meaning                                                                                                                                                                                                                                                                  |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `<scenes-file…>`                               | One or more TypeScript files that declare Scenes definitions                                                                                                                                                                                                             |
| `--source <folder-or-file…>`                   | Behavior, frontend choreography, and screen code (`.ts`, `.tsx`, `.vue`). For a folder, everything under it is read. Reads arguments up to the next one that starts with `-`. Test files (`*.spec.*`, `*.test.*`) and `.d.ts` files are skipped |
| `--project <tsconfig>`                         | Your project's `tsconfig.json`. Used to follow values and types across files                                                                                                                                                                                             |
| `--trigger <name>`                             | Name of the function that starts a use case (default `trigger`). Use with `--source`                                                                                                                                                                                     |
| `--navigate <name>`                            | Name of the function that moves between screens (default `navigateTo`). Use with `--source`                                                                                                                                                                              |
| `--views <name>`                               | Name of the value that lists the screens (default `Views`). Use with `--source`                                                                                                                                                                                           |
| `--out <folder>`                               | Folder to write diagrams to. Defaults to the current folder                                                                                                                                                                                                              |
| `--max-width <number>`                         | Maximum diagram width (default 1200; `0` means no limit). When the basic course reaches the limit, it wraps to the next row                                                                                                                                              |
| `--relayout`                                   | `update` only. Ignores the positions in the existing diagrams and lays everything out again                                                                                                                                                                              |
| `--root <folder>`                              | Also writes an overall index (`<folder>/README.md`). `--out` must be a direct subfolder of this folder                                                                                                                                                                   |
| `--entry "<boundary>=<actor>:<file-or-folder>"` | An entry point outside the screens (an MCP tool, a scheduled job, and so on). You can pass as many as you like ([Entry points outside the screens](#entry-points-outside-the-screens---entry))                                                                     |
| `--config <file>`                              | Location of the config file (default: `robustive.config.ts` in the folder you run from)                                                                                                                                                                                  |

What appears in the diagram depends on what you pass.

| What you pass         | What appears in the diagram                                                                                                                                                                                                                       |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Scenes files only     | The basic course, plus whatever the annotations (`@next`, `@boundary`, `@actor`, `@entity`) describe. Without `@boundary`, the boundary that receives an operation is named after the use case. Goals lead to `（元の画面）` ("(the original screen)") |
| Plus `--source`       | Everything above, plus connections read from the behavior, the boundaries that receive operations (read from screen code), and the screens that goals lead to (read from the goals handlers)                                                       |
| Plus `--project`      | Everything above, plus `@entity` on type declarations and the `name` of `Boundaries` values (used for the screens goals lead to and the boundaries that receive operations)                                                                         |
| Plus `--entry`        | Everything above, plus entry points outside the screens (the entry's actor and boundary)                                                                                                                                                           |

### update: compare, then regenerate

```bash
robustive update examples/scenes/placeOrder.ts --out examples/diagrams
```

`update` takes the same arguments as `visualize`, plus `--relayout` and `--accept-regressed`. It compares exactly like `check`, prints the same log to standard output, and then rewrites the diagrams and the index.

- Positions carry over ([Fixing positions by hand](#fixing-positions-by-hand)). With `--relayout`, everything is laid out again.
- A diagram that would still have overlaps after regeneration (what `check` reports as an error) is not written. `update` prints the error and how to fix it, and exits with 1 (the other diagrams are written).
- It also creates diagrams for scenarios that have none (and reports them as `[deviated]: no diagram yet`).
- **It does not rewrite `regressed` scenarios.** It holds back only those scenarios and rewrites the rest. If it holds back any scenario, the exit code is 1. To let a regression through on purpose (for example, when you changed a scenario and want to send the diagram, red marks for unimplemented parts included, to human review), add `--accept-regressed`.
- **In a terminal, it asks before writing** (`Regenerate the diagrams? [Y/n]`). If you answer `n`, it exits with 0 without writing anything. When it is not running in a terminal (an agent, CI, a pipe), it writes without asking.
- It prints `[gen]: <file>` for each file it writes and `[delete]: <file>` for each file it deletes. For a regenerated scenario, it deletes diagrams it no longer produces (split diagrams left over after the split changed). It does not delete diagrams of use cases whose definitions are gone (`check` reports them as `deviated`, so a person or an agent deletes them).

Details are in [docs/specifications/visualize-update-check.md](docs/specifications/visualize-update-check.md) (Japanese).

### check: compare with the baseline and report what changed

```bash
robustive check examples/scenes/placeOrder.ts --out examples/diagrams
```

`check` takes the same arguments as `visualize`. The baseline is the diagram files and the index in the output folder (committed, and approved by a person in review). `check` builds the diagram contents from the current definitions and code, compares them with the baseline use case by use case, sorts the differences into kinds, and prints them to standard output. Differences that only affect the drawing, such as positions or wrapping, don't count.

| Label       | Color | Covers                                                                                                                                                                                                                                      |
| ----------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `regressed` | Red   | Things got worse. A red mark appeared that is not in the baseline (an operation with no call site, a scene with no incoming edge). An unread scene expression appeared that is not in the baseline index                                      |
| `resolved`  | Green | Gaps were filled. A red mark or an unread scene expression from the baseline is gone. A placeholder boundary (`呼び出し箇所なし` ("no call site"), `（元の画面）` ("(the original screen)")) was replaced by a named screen                     |
| `deviated`  | Yellow | The flow moved away from the baseline. Symbols or edges were added, removed, or renamed. A use case has no diagram. A diagram remains for a use case whose definition is gone                                                                |
| `unchanged` | Cyan  | No differences                                                                                                                                                                                                                              |

```text
  ├─ placeOrder
  │     [unchanged]
  ├─ restock
  │     [deviated]: edge added: システムは数え直した在庫を保存する → システムは入荷を記録する
  └─ signIn
        [unchanged]

[resolved] 0, [deviated] 1, [regressed] 0, [unchanged] 2
[INFO]: Run "robustive update" with the same arguments to regenerate the diagrams
```

- The output has the same shape as `scaffold`: a tree by domain (left out when there are no domains, as in the example above), with the use cases under it. Under each use case comes one line per difference (`[<label>]: <text>`), or `[unchanged]` alone when nothing differs. Then a blank line and the count line, once (the number of use cases per label; a use case counts under the most severe label among its differences). With `environments`, each environment gets its own tree and count line. If anything is `resolved` or `deviated`, an `[INFO]` line points to `robustive update`.
- Names that come from the definitions and the code (use cases, scenes, symbols) are printed as written.

| Difference line                                                     | Label                     | Meaning                                                    |
| ------------------------------------------------------------------- | ------------------------- | ---------------------------------------------------------- |
| `no diagram yet`                                                    | `deviated`                | The use case has no diagram in the baseline                |
| `diagram remains for a use case with no definition: <file>, …`      | `deviated`                | The definition is gone but its diagram is still there      |
| `operation with no call site: <course>/<scene>`                     | `regressed` / `resolved`  | That red mark appeared / is gone                           |
| `scene with no incoming edge: <course>/<scene>`                     | `regressed` / `resolved`  | That red mark appeared / is gone                           |
| `unread scene expression: <course>/<scene> — <file> (<reason>)`     | `regressed` / `resolved`  | An unread scene expression appeared / is gone. The index keeps the reason in Japanese and `check` compares against that text; only the console line shows the English reason |
| `placeholder boundary replaced by a screen: <placeholder> → <screen>` | `resolved`              | `（元の画面）` was replaced by a named screen (the reverse is `screen replaced by a placeholder boundary`, `deviated`) |
| `symbol added` / `symbol removed: <kind> <name>`                    | `deviated`                | A symbol (`actor`, `boundary`, `control`, `entity`) was added / removed |
| `renamed: <kind> <old> → <new>`                                     | `deviated`                | A symbol was renamed                                       |
| `edge added` / `edge removed: <from> → <to>`                        | `deviated`                | An edge was added / removed                                |
| `edge changed: <from> → <to> (…)`                                   | `deviated`                | An edge's label changed, or it moved onto / off the basic course |
| `entity edge added` / `entity edge removed: <control> → <entity>`   | `deviated`                | An entity link was added / removed                         |

- Colors are used only when standard output is a terminal (and not when the `NO_COLOR` environment variable is set). The label text always carries the meaning.
- The list of red marks, the list of unread scene expressions (with line numbers), and warnings about how the diagrams look go to standard error.

| Exit code | Meaning                                                                                                                                                                                                                                                           |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0         | No `regressed` (only `resolved` and `deviated` still give 0, so it passes even when the committed diagrams are out of date)                                                                                                                                       |
| 1         | Something is `regressed`. Symbols, names, or edge labels overlap. Diagram data can't be read, or the diagram format version differs. The copy of the coding rules is missing or out of date ([rules sync, rules check](#rules-sync-rules-check-copy-the-coding-rules-into-your-product)). A registration table is stale ([Registration tables](#registration-tables)). In the split layout, a frontend that lists actor kinds has no frontend choreography file for a use case it may start ([Split projects](#split-projects-frontend-backend-and-contract-side-by-side)). The definitions have a `@next` error ([Annotations](#annotations); even when the diagrams don't differ). A `Scenario` class has no `static authorizations` ([Who may start a use case](#who-may-start-a-use-case-static-authorizations)). A scene that no one may start ([Who may start a use case](#who-may-start-a-use-case-static-authorizations)). The definitions and the code disagree on the next scene ([Annotations](#annotations)). A scene's subject doesn't match `architecture` in the config ([Scene names](#scene-names); only when a config file is used) |
| 2         | Argument error                                                                                                                                                                                                                                                    |

Extra diagrams, a missing or outdated index, and warnings about appearance such as crossing edges don't cause a failure. `check` never writes files and never asks questions.

With **`--strict`**, `check` exits with 1 if anything is not `unchanged` (`resolved`, `deviated`, or `regressed`). It also exits with 1 when only the index differs or is missing. This is for CI, to stop PRs that were opened without regenerating the diagrams.

**Not-yet-written markers**: `check` counts the `throw new Error("NotImplementedYet: <domain>.<usecase>.<course>.<scene>")` statements in the `--source` code (the marker that [scaffold](#scaffold-create-code-skeletons) writes into each scene's shell; `<course>` is `basics`, `alternatives`, or `goals`) whose domain, use case, course, and scene match the definitions (the course has that scene). The older form `<domain>.<usecase>/<scene>` is not counted. It lists them under the use case as `[pending]: <course>/<scene> (<file>)` and adds `, [pending] <count>` to the count line. Labels don't change. Only `--strict` fails on them (exit 1 if any remain). Other forms (such as `Not implemented`) aren't counted. The domain is the name of the folder that contains the definition file. When there are no markers, the output is the same as before.

```text
account
  └─ viewPublicProfile
        [unchanged]
        [pending]: basics/ユーザは公開のプロフィールを開く (src/implementation/shared/behaviors/account/viewPublicProfile.behavior.ts)

[resolved] 0, [deviated] 0, [regressed] 0, [unchanged] 1, [pending] 1
```

How the comparison works and how results are printed is covered in [docs/specifications/check.md](docs/specifications/check.md) (Japanese).

### Index: the list of diagrams

Besides the diagrams, `visualize` and `update` write an index (`README.md`) to the output folder. GitHub and similar sites show it when you open the folder. Samples: [examples/diagrams/README.md](examples/diagrams/README.md), [examples/app/diagrams/README.md](examples/app/diagrams/README.md)

- The first line is a marker (`<!-- robustive: この目次は、visualize と update が作る。手で直さない -->`, "this index is written by visualize and update; do not edit by hand"). If a `README.md` without the marker already exists, the tool treats it as a person's document, leaves it alone, and warns.
- The index starts with a summary of errors (red marks), then a section `警告（N）` ("warnings (N)") for unread scene expressions, then a table per use case (`| 図 | 誤り | 作成 | ブランチ | コミット |`: diagram, errors, created, branch, commit). Created, branch, and commit are when the diagram was made and the branch and hash it was made from (only rows for diagrams whose contents changed are rewritten).
- `check` uses the index's warnings section as the baseline for unread scene expressions.
- In the index, the file paths of the warnings are relative to the index's folder (`../../src/…`), so the text is the same on every machine, and each is a Markdown link to the file (`[../../src/…](../../src/…)`; if the path has a space or a parenthesis, the target is wrapped in `<…>`). An older index without the links is read as the same baseline (`check` only says the index is outdated and doesn't fail; `update` rewrites it in the new form). The difference lines that `check`, `visualize`, and `update` print show the paths relative to the folder you ran the command from (`src/…`).
- When you have many diagrams, run the tool per folder (such as per domain) with `--out <root>/<folder>`, and add `--root <root>` to also write an overall index at the root (`robustive visualize <scenes-file…> --source src --out docs/robustness-diagrams/arrangement --root docs/robustness-diagrams`).

The detailed rules are in [docs/specifications/toc.md](docs/specifications/toc.md) (Japanese).

### Config file: robustive.config.ts

Put `robustive.config.ts` at the root of your product to keep all the arguments, and the entry points outside the screens, in a file. Then you can run `robustive visualize`, `robustive update`, and `robustive check` without arguments (your product's `package.json` only needs `"gen:diagram": "robustive visualize"` and `"check": "robustive check"`). Sample: [examples/app/robustive.config.ts](examples/app/robustive.config.ts)

```ts
import { defineConfig } from "@robustive/robustive-harness-ts"

export default defineConfig({
  usecases: "src/domain/usecases",
  source: ["src/implementation", "src/presentation"],
  project: "tsconfig.json",
  out: "docs/robustness-diagrams",
  entries: [
    { boundary: "MCP", actor: "エージェント", files: ["src/implementation/agent-frontend/mcp/tools.ts"] },
    // Only the Google OAuth callback starts scenes here, without going through robustiveHandler
    {
      boundary: "OAuthコールバック",
      actor: "Google",
      files: ["src/implementation/backend/middlewares/signInHandler.ts"]
    }
  ]
})
```

| Field                                  | Contents                                                                                                                  | Matching argument                       |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| `language`                             | `"ja"` (default) or `"en"`. `init` writes it; it picks the language of the actor names, the example, and the base comments that `init` writes, of the robustive section of `CLAUDE.md`, of the domain rules, of the skill, and of the comments and placeholders in what `scaffold` writes (skeletons, behavior tests, the registration tables, and the Java layers). The `NotImplementedYet: …` markers, scene names, and type names stay as they are | (no argument)                           |
| `usecases`                             | Where the definitions are (required unless `projects` is written). A folder, or a list of files                           | Scenes files                            |
| `out`                                  | Folder to write diagrams to (required unless `projects` is written)                                                       | `--out` (`--root` when there are domains) |
| `source`                               | Folders or files with behavior, choreography, and screen code (list of strings)                                           | `--source`                              |
| `project`                              | Your project's `tsconfig.json`                                                                                            | `--project`                             |
| `entries`                              | Entry points outside the screens. A list of `{ boundary, actor, files }`                                                  | `--entry`                               |
| `maxWidth`, `trigger`, `navigate`, `views` | Same as the arguments with the same names                                                                             | `--max-width` and so on                 |
| `rules`                                | Where to copy the coding rules, and the `paths:` setting (the keys of `paths` are `typescript`, `java`, and `definitions`; [rules sync, rules check](#rules-sync-rules-check-copy-the-coding-rules-into-your-product)) | (no argument)                           |
| `architecture`                         | How the product is built ([Scene names](#scene-names)). `"client-server"` or `"standalone"`. Optional (`"standalone"`). Decides how system scenes name their subject. Write `"client-server"` when `code.backend` is `"java"` | (no argument)                           |
| `subjects`                             | Subjects to add to the subject list ([Scene names](#scene-names)). `{ actors, frontend, backend, system }`, each a list of strings and optional. `actors` may also be a table from `static authorizations` keys to names (`{ member: "会員" }`; [Who may start a use case](#who-may-start-a-use-case-static-authorizations)), and a value in the table may be an object (`{ name, signsInAs }`; [Before and after signing in](#before-and-after-signing-in-signsinas)) | (no argument)                           |
| `code`                                 | Where the code skeletons go, and the backend language ([scaffold](#scaffold-create-code-skeletons), [Java backend](#scaffold-with-a-java-backend)). `{ backend, behaviors, backendChoreographies, frontendChoreographies, tests, definitions, java, imports, backendApi, actorResolver }`, all optional (defaults are used when omitted; the backend defaults to TypeScript). `imports` is how the skeletons import other files: `"relative"` (default) or `"alias"` (below). `backendApi` and `actorResolver` are for the folder layout table of the `CLAUDE.md` section only (below) | (no argument)                           |
| `environments`                         | How to read the diagrams for each group of screens (web, mobile, and so on). Optional ([below](#environments-diagrams-for-each-group-of-screens)) | `--env` (run only one)                  |
| `projects`                             | The three project roots when the frontend, the backend, and the contract are separate projects side by side: `{ frontend, backend, contract }` (with two or more frontends, `frontend` is a table from roots to lists of actor kinds). Optional; only with `code.backend: "java"` ([below](#split-projects-frontend-backend-and-contract-side-by-side)) | (no argument)                           |

- Paths are relative to the folder that contains the config file.
- When `usecases` is a folder, every `.ts` file directly inside it that contains a definition (a `<Name>Scenes` type) is written to `out`. Each folder directly inside it (one level only) is treated as a domain and written to `out/<domain>`, and an overall index is written to `out`.
- Exception for entry points: inside the files listed in `entries`, you may create scenes outside a handler (`R.<domain>.<usecase>.<course>.<scene>(…)` is read as a scene entered from that entry point). You can leave a comment explaining why.
- When a config file is present and you pass Scenes files, only those use cases run. The other arguments you may pass are: for `visualize`, Scenes files and `--config`; for `update`, those plus `--relayout` and `--accept-regressed`; for `check`, Scenes files, `--config`, and `--strict`. With `environments`, `--env <name>` too. Any other argument is an argument error (2).
- Unknown fields, values of the wrong type, missing required fields, and a config file that can't be read are also argument errors (2). The message names the field. So is a subject written under two kinds in `subjects` (including the defaults), a key in the `subjects.actors` table that isn't an identifier, an empty name, the same name for two keys, an error in `signsInAs` (a target that isn't a key of the table, a kind pointing to itself, a target that has `signsInAs` too, an empty list), any other value in `architecture`, and `code.backend: "java"` without `architecture: "client-server"`.
- `code.imports`: with `"relative"` (the default), the skeletons import other files by paths relative to where each skeleton is placed (`../../../../domain/usecases`), so no path aliases are needed in `tsconfig.json`, vitest, or Vite. The definition files are found from `usecases`, the behaviors from `code.behaviors`; the other targets are at fixed default places (`@domain/*` → `src/domain/*`, `@shared/*` → `src/implementation/shared/*`, `@frontend-shared/*` → `src/implementation/frontend-shared/*`). With `"alias"`, they use the aliases of the prototype-boilerplate layout (`@domain/usecases`, `@shared/scenarioDelegate`, and so on), as before. Any other value is an argument error (2), and so is any value of `language` other than `"ja"` and `"en"`.
- `code.backendApi` (the backend API, a file or a folder) and `code.actorResolver` (the file that decides the actor from a request) are shown in the folder layout table of the `CLAUDE.md` section ([init](#init-start-robustive-driven-development)); the skeletons don't use them. Without `code.backendApi`, the table shows the default backend API file only when it exists (so do the rows for the actors, the endpoint types, the frontend delivery port, and the behavior test support). Without `code.actorResolver`, there is no such row. Both apply only with a TypeScript backend. An empty string or a non-string value is an argument error (2). Whether the path exists is not checked.
- In the config file, import only from `@robustive/robustive-harness-ts`.
- The diagrams and the index are byte-for-byte identical to what you get by running with the equivalent arguments.

Details are in [docs/specifications/config-file.md](docs/specifications/config-file.md) (Japanese).

#### Environments: diagrams for each group of screens

When your screen code is split into groups (web and mobile, say) and each group has its own list of screens (`Views`), write one environment per group in the config file. The definitions, skeletons, and coding rules stay shared; only the diagrams are made per environment.

```ts
export default defineConfig({
  usecases: "src/domain/usecases",
  source: ["src/implementation"], // The shared layer, read in every environment
  project: "tsconfig.json",
  out: "diagrams",
  environments: {
    web: {
      source: ["src/presentation/web-frontend"], // Read in addition to the top-level source
      exclude: ["authentication/signInWithGoogleOnMobile"] // Use cases this environment doesn't use
    },
    mobile: { source: ["src/presentation/mobile-frontend"], exclude: ["account"] }
  }
})
```

- The keys are the environment names: a lowercase letter, then lowercase letters, digits, and `-` (they become folder names). At least one; an empty `environments: {}` is an argument error (2).
- An environment may only have the fields for reading the diagrams: `source` and `entries` (added after the top-level ones), `views`, `trigger`, and `navigate` (used instead of the top-level ones when present), and `exclude`. Any other field is an argument error (2). `usecases`, `project`, `out`, `maxWidth`, `rules`, `architecture`, `subjects`, and `code` are top-level only.
- `exclude`: what this environment's diagrams leave out. `"<domain>"` leaves out the whole domain, `"<domain>/<use case>"` one use case (a use case without a domain is just `"<use case>"`; the use case name is the definition file's name without the extension). Without `exclude`, every use case appears (a use case you add shows up in every environment). A name that isn't in the definitions, the same entry twice, and leaving out every use case are argument errors (2).
- Output: each environment goes under `<out>/<name>`, in the same shape as without environments (`diagrams/web/messaging/…`, with the overall index at `diagrams/web/README.md`). `<out>/README.md` becomes a summary index that only links to each environment's index, in the order written in the config. `visualize` and `update` write it (even with `--env`, it lists every environment); `check` reports when it is missing or different (it doesn't fail; `--strict` exits with 1).
- `visualize`, `update`, and `check` run every environment in the order written in the config, printing a heading line `# environment: <name>` before each environment's usual output (the same shape as the `scaffold` headings: a blank line after it, and a blank line before every heading after the first). The exit code is the largest one. When one environment stops on an error, the rest still run. In a terminal, `update` asks before writing once per environment. `--env <name>` runs only that one (a name not in the config, or `--env` without `environments`, is an argument error, 2). When you pass Scenes files, those use cases run in every environment that doesn't exclude them.
- `check` looks at the coding rules copy, and (with a Java backend) the neutral contract and the generated Java, only once, not per environment.
- `scaffold`, `rules sync`, and `rules check` ignore environments (`--env` is an argument error, 2).
- Without `environments`, everything behaves exactly as before.
- When you add `environments`, the tool doesn't delete the diagrams and indexes that were directly under `<out>`. Delete them yourself (`<out>/README.md` is replaced by the summary index).

#### Split projects: frontend, backend, and contract side by side

When the frontend (TypeScript, including a BFF) and the backend (Java) are separate projects, each with its own build, put the config file in a parent folder and list the three project roots in `projects`. The definitions (`src/domain`), the neutral contract, and the diagrams live in the contract project, so the agreement between the two sides sits in one place. The frontends and the backend are their own git repositories, held by the parent as submodules; the contract folder is in the parent's repository ([below](#repositories-the-parent-and-its-submodules)).

```
parent/                 # git: robustive.config.ts, package.json and its lock file
  frontend/             # its own git, a submodule of the parent. TypeScript (frontend and BFF)
  backend/              # its own git, a submodule of the parent. Java (Gradle; domain/ and implementation/ at the root)
  usecase-contract/     # in the parent's git. definitions (src/domain), the neutral contract (scenes.json), and the diagrams (diagrams/)
```

```ts
export default defineConfig({
  projects: { frontend: "frontend", backend: "backend", contract: "usecase-contract" },
  architecture: "client-server",
  subjects: { actors: { nobody: { name: "Guest", signsInAs: "authenticatedUser" }, authenticatedUser: "User" } },
  code: { backend: "java", java: { basePackage: "app" } }
})
```

- Each root is a relative path from the folder of the config file. All three are required; an unknown key, a value that isn't a non-empty string, an absolute path, a path that goes outside the config folder with `..`, and two roots that are the same folder or one inside the other are argument errors (2). `projects` needs `code.backend: "java"`.
- Fields you leave out default from the roots (`<f>`, `<b>`, `<c>` are `projects.frontend`, `projects.backend`, `projects.contract`). Fields you write are used as they are, relative to the config folder (the root is not prepended).

| Field | Default with `projects` |
| --- | --- |
| `usecases` | `<c>/src/domain/usecases` |
| `code.definitions` (`directive`; `requirements` follows `usecases`) | the usual default under `<c>/` |
| `source` | `["<f>/src"]` |
| `project` | `<f>/tsconfig.json` (it must reach the definitions in the contract project, for example through `paths` and `include`) |
| `out` | `<c>/diagrams` |
| `code.behaviors`, `code.frontendChoreographies`, `code.tests` | the usual default under `<f>/` |
| `code.java.contract` | `<c>/scenes.json` |
| `code.java.domainGenerated`, `domainMain` | `<b>/domain/src/generated/java`, `<b>/domain/src/main/java` |
| `code.java.implementationGenerated`, `implementationMain`, `implementationTest` | `<b>/implementation/src/generated/java`, `…/main/java`, `…/test/java` |

- With `environments`, the top-level `source` default (`<f>/src`) is still added in front of each environment's `source`. Write `source: []` to read only the environments' folders.
- Paths written inside the generated files are relative to the root of the project that holds the file they point to: the definitions from the contract root (`src/domain/usecases/…`), behaviors from the frontend root, and the `Definitions: …` line at the head of the Java files (`定義: …` in Japanese) from the contract root (`scenes.json`). So renaming the folders doesn't change a byte. With `code.imports: "alias"`, the skeletons are the same as in one folder (`@domain/…` comes from the contract root; your tsconfig points the alias there). With `"relative"`, they import the definitions by the real relative path (it includes the folder names).
- Paths in the messages are relative to the folder you run in, as before.
- If any of the three roots is missing, `visualize`, `update`, `scaffold`, `check`, `rules sync`, and `rules check` write nothing and exit with 1, naming every missing root in the order frontend, backend, contract: `[ERROR]: the project "backend" is not found (backend); robustive runs with all three projects side by side`. The tool doesn't create the roots.
- Write the endpoint types (`<Usecase>Endpoints`) in the file beside the definition, `<usecases>/<domain>/<usecase>.endpoints.ts`, not in the behavior (the agreement sits in one place in the contract, and the neutral contract needs no frontend code). The behavior imports the type from there. Declaring `<Usecase>Endpoints` in a behavior is an error (the message names the file to move it to). If the behavior's return type is `WithEndpoints<B, Z, E, …>`, the tool checks that E is the same type as the one in this file. `scaffold` creates this file, only when it is missing, for a use case with endpoint candidates.

  ```ts
  // usecase-contract/src/domain/usecases/lending/borrowBook.endpoints.ts
  import type { Endpoints } from "../endpoints"
  import { R } from ".."
  import type { BorrowBookScenes } from "./borrowBook"

  const { basics: EB } = R.lending.borrowBook.keys

  export type BorrowBookEndpoints = Endpoints<
    BorrowBookScenes,
    Pick<BorrowBookScenes["basics"], typeof EB.バックエンドは貸し出しを記録する>
  >
  ```

- The `Endpoints` type, which checks the shape of an endpoint table, goes in the contract's base file `<usecases>/endpoints.ts` (a file of your product; `init --projects` creates it when missing, [below](#start-split-projects-with-init---projects). When you split an existing product, move only this type there from the frontend's `shared/endpoints.ts`). The frontend's `shared/endpoints.ts` imports it and uses it for `WithEndpoints` and the rest. Contract files don't import frontend files.
- The behavior skeleton that `scaffold` writes puts no "not written yet" mark in the shells of the scenes that run in Java (the scenes that get a shell in the Java skeleton) and of the entry points. Instead, each has one comment line and `throw new Error("RunsInBackend: <domain>.<usecase>.<course>.<scene>")` (`….endpoints.<course>.<scene>` for an entry point). `check` doesn't count this mark, so the `[pending]` lines of `check --project` for a frontend list only what the frontend writes (the keys stay, because the `Behavior` type needs the keys of every scene). Existing behaviors are not rewritten.

  ```ts
  [B.バックエンドは延長を記録する]: () => {
    // Runs in the backend (Java). Do not write it here
    throw new Error("RunsInBackend: lending.renewLoan.basics.バックエンドは延長を記録する")
  }
  ```

- `check` writes nothing, so you can also run it from a child project: `npx robustive check --config ../robustive.config.ts`. Paths are decided from the config folder, whatever folder you run in.
- Without `projects`, everything behaves exactly as before.

##### Two or more frontends (for example, a user app and an admin app)

Instead of a single string, write `projects.frontend` as **a table from each frontend root to the actor kinds of that frontend**. The kinds are the keys of `static authorizations` in the definitions (`ActorKind`).

```ts
projects: {
  frontend: { "user-frontend": ["userGuest", "user"], "admin-frontend": ["adminGuest", "admin"] },
  backend: "backend",
  contract: "usecase-contract"
}
```

- The definitions decide which frontend starts which use case: a use case belongs to a frontend when any kind of that frontend can start one or more scenes in `static authorizations` of its Scenario class (you don't list use cases in the config). An empty list (`nobody: {}`, `nobody: { basics: [] }`) is the same as not writing it. The same kind may be listed for two frontends (list `nobody` for both, and the use cases `nobody` starts belong to both); a kind listed for no frontend (a timer, an agent) is an actor without a frontend.
- **Per frontend**: the code read (`<f>/src`) and `tsconfig.json`, the scaffolds (behavior, frontend choreography, its registry table, test skeletons; only the use cases of that frontend), and the diagrams (`<out>/<last folder name of the root>/…`; the actors are the kinds of that frontend and the kinds listed for no frontend). `check`, `visualize`, and `update` print a heading `# frontend: <name>` before the usual output for each frontend, and `--env <name>` runs only one. A summary table of contents (`<out>/README.md`) is written too.
- **Use cases no frontend starts** (for example, only a timer starts them): no TypeScript scaffolds. Their diagrams go to `<out>/<last folder name of the backend root>/…` (heading `# backend: <name>`).
- **Only one of each**: the definitions, the endpoint types, the use case registry table, the neutral contract, and Java. The endpoint types are checked against the behaviors of every frontend.
- With two or more frontends, `source`, `project`, `code.behaviors`, `code.frontendChoreographies`, `code.tests`, and `environments` cannot be written (each is the default path under the frontend root). The last folder names of the roots must not collide with each other or with the backend's, and must start with a lowercase letter and contain only lowercase letters, digits, and `-`. An empty table, an empty list, and a kind that isn't a string are argument errors (2) too. A listed kind is fine if it is a key of the `subjects.actors` table in the config or a key of `authorizations` in any definition (a frontend that has no use case of its own yet can be listed too). A kind that is in neither makes `check` and `scaffold` name it and exit with 1.
- A missing frontend root is named, and the command exits with 1: `[ERROR]: the project "frontend: admin-frontend" is not found (admin-frontend); robustive runs with all the projects side by side`.
- A table with one frontend (`{ "frontend": ["member"] }`) is the same as a single string, except that it narrows by kinds (no scaffolds for use cases no frontend starts); the diagram folder is not split.

##### What agents read (rules copies, the `CLAUDE.md` sections, skills), and `check --project`

With `projects`, `rules sync` does not gather what agents read in the parent; it places each item **in the root of the project whose role it serves** (nothing is placed twice).

| Location | `CLAUDE.md` section (only where the markers are) | Rules copy (`.claude/rules/`) | Skill (`.claude/skills/`) |
| --- | --- | --- | --- |
| Parent (the config folder) | The overall guide and the coordinator's role | `robustive-definitions.md` (the coordinator, who writes the definitions, works in the parent) | `robustive/` (the overall flow) |
| Contract root | None | None | None |
| Frontend root (each frontend) | The frontend's role | `robustive-typescript.md` | `robustive-frontend/` |
| Backend root | The backend's role | `robustive-java.md` | `robustive-backend/` |

- The `paths:` of a copy are relative to the root it is in (by default `src/implementation/**/*.ts` and the like for the implementation rules, `**/*.java` for the Java rules, and, for the domain rules in the parent, the contract root's `src/domain` seen from the parent, such as `usecase-contract/src/domain/**/*.ts`; `rules.paths`, if written, is copied as is, as paths relative to that root). `rules.out` cannot be written (argument error 2). If implementation rules copies of the earlier layout (`robustive-typescript.md`, `robustive-java.md`) remain in the parent's `.claude/rules/`, a line tells you to remove them (the tool does not delete them).
- The `CLAUDE.md` sections are regenerated only in a `CLAUDE.md` that has the markers (`<!-- robustive:begin -->` and `<!-- robustive:end -->`): the parent, the frontend roots, and the backend root. `rules check` and `check` check the copies, skills, and sections of every root, naming the stale ones.
- **Each side learns what it has to write with `check --project <name>`** (the name is the last folder name of a frontend or backend root; an argument of `check` only). The tool writes no hand-over files. Because each side reads the current state, the list never goes stale.
  - A frontend's name: runs only that frontend's flow, and the `[pending]` lines (and their count) are only those for files under that frontend's root. The comparison and the warnings are the same as a usual `check`.
  - The backend's name: prints only the heading `# backend: <name>`, a tree with only the `[pending]` lines under the backend root, the count line, and the checks of the Java layer and the skeletons (whether they match what is generated from `scenes.json` in the contract root), the Java rules copy, the section, and the skill.
  - **The exit code comes only from that side's checks** (so that a child's pull request does not fail because the other side is behind). It counts: anything that cannot be read (definitions, config, `tsconfig`, sources), errors in the definitions, next-scene mismatches whose source scene runs on that side, the registry tables, rules copies, skills, and sections under that side's root, new unread scene expressions in files under that side's root, and, with `--strict`, the `[pending]` marks under that side's root. The backend's view also counts whether the Java layer and skeletons match what is generated from `scenes.json`; a frontend's view also counts problems that reading the neutral contract finds in that frontend's files. The lines for what counts are printed with the same text as a usual `check`.
  - Problems on other sides (`scenes.json` and the tables in the contract root, diagram differences and overlaps, other frontends, the backend, the parent's copies and section) do not count and are not printed. If there are any, one final line says so: `[INFO]: problems outside this project do not fail it (<the ones that apply, of the contract, the diagrams, the backend, the frontend <name>, the parent>); run \`robustive check\` in the folder of robustive.config.ts`.
  - **A green result here does not mean everything agrees** (the other side being behind does not fail it). To check the whole, run `check` without arguments in the parent (it still looks at everything and sets its exit code from all of it, as before).
  - `check` does not notice a frontend with a behavior or choreography missing entirely, or a choreography with keys missing or extra (the frontend's type check, `tsc`, stops those). A child's CI runs both `check --project` and `tsc`.
  - One exception: for a frontend that lists actor kinds, a use case it may start with no frontend choreography file is `[ERROR]: <path>: the frontend choreography of <domain>.<usecase> is missing (robustive scaffold generates it)` and exit 1 (counted only in that frontend's view; another frontend's view prints `the frontend <name>` in `[INFO]`, and the backend's view does not count it). The frontend's base types follow its registry table, which lists only the files that exist, so `tsc` does not stop this. The coordinator runs `scaffold` in the parent.
  - It can be run from a child folder with one command (the tool is installed in the parent): with npm, `npx --prefix .. robustive check --config ../robustive.config.ts --project <name>` (paths relative to the folder you run in); with yarn, `yarn --cwd .. robustive check --project <name>`; with pnpm, `pnpm --dir .. robustive check --project <name>` (these move to the parent to run, so paths are relative to the parent). The child's `CLAUDE.md` section shows this form.
- **The layout is the same with one agent or three.** A single agent opened in the parent follows the parent's skill, and hands the frontend and backend parts to other agents or moves into each root itself and continues (following the section, rules, and skill there). Only the parent (the coordinator) writes the definitions and the endpoint types, and runs the commands that write files (`scaffold`, `visualize`, `update`, `rules sync`).
- With `environments`, the default of the top-level `source` (`<f>/src`) is not added. A `<name>.endpoints.ts` beside the definitions that matches no use case stops the reading of the neutral contract as an error.

##### Start split projects with `init --projects`

In a parent folder that has only `package.json`, `init --projects` sets up the split layout in one go.

```bash
npm init -y
npx robustive init --projects --base-package com.example.app   # --frontend user-frontend,admin-frontend for two frontends
npm install             # Install the dependencies once, in the parent only
```

```
robustive init --projects [--frontend <name>[,<name>…]] [--backend-dir <name>] [--contract <name>] [--lang ja|en] --base-package <Java package>
```

- Folder names default to `frontend`, `backend`, and `usecase-contract`. Each is one folder directly under the parent (`/`, `..`, an empty name, and the same name twice are argument errors 2; with two or more frontends, each frontend name starts with a lowercase letter and has only lowercase letters, digits, and `-`). In a terminal, `init` asks whether to split (after the language), then the names and the Java package that the arguments don't give. The backend is Java (`--backend typescript` cannot go with it), and `--example` cannot go with `--projects` yet.
- **Parent**: the dependencies in `package.json` (no `scripts.test`), `robustive.config.ts` with `projects` and no paths (the defaults above apply), the domain rules copy, the coordinator's `CLAUDE.md` section, and the skill `robustive/`. **Contract**: `src/domain/actors/index.ts`, and `index.ts`, `directive.ts`, `requirements.generated.ts`, and `endpoints.ts` (the `Endpoints` type) in `src/domain/usecases/`. **Each frontend**: `tsconfig.json` (its `include` has its own `src` and the contract's `src`), the `src/implementation` base of `init` (its `shared/endpoints.ts` imports `Endpoints` from the contract and keeps `WithEndpoints` and the rest), the implementation rules copy, the section, and the skill `robustive-frontend/`. **Contract**, also: the zero-use-case neutral contract `scenes.json`. **Backend**: the folder, the Java Usecase API, the actor classes, and the Gradle setup ([with a Java backend](#init-start-robustive-driven-development); `rootProject.name` is the backend folder name), the zero-use-case tool-owned Java layer, the Java rules copy, the section, and the skill `robustive-backend/`. The behavior skeletons are created by `scaffold` once there is a definition.
- Contract files never import frontend files; frontend files import the contract by real relative paths (with the folder names).
- **Install the dependencies only in the parent.** The contract and the frontends find `@robustive/robustive-ts` in the parent's `node_modules` by walking up. A second copy in a child folder makes the types disagree. `init` creates no `package.json` in a child folder.
- `init` runs no git (it creates no submodules). Run `git init` in the parent, and make the frontends and the backend separate repositories added to it as submodules ([below](#repositories-the-parent-and-its-submodules)); the final `[INFO]` says so.
- With two or more frontends, the config lists every base actor kind (`nobody`, `authenticatedUser`) for each frontend; change them to the kinds each frontend serves (a final `[INFO]` says so). A listed kind that is neither in the `subjects.actors` table of the config nor in any `static authorizations` makes `check` and `scaffold` exit with 1. If a frontend root already has a `tsconfig.json` (the Vite skeleton, for example), `init` leaves it alone and a final `[INFO]` asks you to make sure its `include` (or that of a tsconfig it references) covers the contract's `src`.
- If a config file with `projects` already exists, `init` reads the names, the language, and the package from it (`--projects` may be left out). `--projects` with a config file that has no `projects` is an argument error (2): splitting an existing product is done by hand.
- Right after `init` (and installing), `check` is 0 and `gradle build` passes in the backend folder: `init` also creates the zero-use-case neutral contract and Java generated files (the same as `init --backend java` in one folder). Running `init` again reports everything as `[exists]`, and `rules check` is 0.

##### Repositories: the parent and its submodules

The tool runs no git. Keep the repositories like this:

- **The parent** is one repository: `robustive.config.ts`, the contract folder (definitions, the neutral contract, the diagrams), what agents read in the parent, `package.json`, and the lock file of the dependencies.
- **Each frontend and the backend** is its own repository, and the parent holds it as a **git submodule** at its folder.

Why submodules: a parent commit records which versions of the frontends and the backend go with which version of the definitions. An agent opened in the parent finds the children's files when it searches (if the parent's `.gitignore` excludes the child folders instead, the search Claude Code uses does not find the children's files). And one `git clone --recurse-submodules` puts every folder in place. The cost: each time a child moves on, the parent needs a commit that moves its pointer.

**Put the folders into git** (after `init --projects`, `npm install`, and the first `scaffold`). `init` creates a `.gitignore` only in the backend (`build/` and `.gradle/`); write the others first (for example `node_modules/` in the parent; `node_modules/` and `dist/` in each frontend). Make each child a repository and push it first, then add it as a submodule at the folder where it already is:

```bash
# each child first (the same for admin-frontend and backend)
cd user-frontend
git init
git add .
git commit -m "Start user-frontend"
git remote add origin <URL of user-frontend>
git push -u origin main
cd ..

# then the parent
git init
git submodule add <URL of user-frontend> user-frontend   # "Adding existing repo at 'user-frontend' to the index"
git submodule add <URL of admin-frontend> admin-frontend
git submodule add <URL of backend> backend
git submodule absorbgitdirs   # optional: moves each child's .git into the parent's .git/modules, as a clone has it
git add .
git commit -m "Start"
git remote add origin <URL of parent>
git push -u origin main
```

- `git submodule add` on a folder that is not a repository yet stops with `fatal: 'user-frontend' already exists and is not a valid git repo`. If the parent already tracks the folder's files (`git add .` in the parent first), it stops with `fatal: 'user-frontend' already exists in the index`; run `git rm -r --cached user-frontend`, make the folder a repository, and add it again.

**A new member**:

```bash
git clone --recurse-submodules <URL of parent>
cd parent
npm install                          # the dependencies, in the parent only
(cd user-frontend && npm install)    # only the frontend's own tools (for example vite)
```

The children are checked out at a detached HEAD. Before committing in a child, switch to its branch (`git -C user-frontend switch main`).

**Dependencies**: do not add `@robustive/robustive-ts` to a frontend's `package.json`. A second copy makes the classes differ only in the build and the tests, while the type check still passes. If you must add it, write `resolve: { dedupe: ["@robustive/robustive-ts"] }` in the Vite config.

**A change across the repositories** (for example, a scene added to a definition) ships **the definitions first**:

1. The coordinator changes the definition in the parent and runs `scaffold` and `update`. They write the parent (the definition, `scenes.json`, the tables and endpoint types in the contract root, the diagrams) and the children (the backend's Java generated files and skeletons, the frontends' missing skeletons). Existing frontend files are not rewritten (`scaffold` lists the missing parts).
2. Commit what was written in the parent to a parent branch and push it (do not merge yet). Put what `scaffold` wrote in each child on a **branch with the same name** in that child.
3. The frontends and the backend fill in their parts on their branches and open pull requests, in either order (the exit code of `check --project` comes only from that side's checks, so neither waits for the other).
4. Each child's CI checks out the parent's branch with the pull request's name (or `main` if there is none), moves only its own folder to the pull request's commit, and runs `check --project <name>` and its own build and tests (see **CI for each repository** below).
5. When both children are merged, move the submodule pointers on the parent's branch, run `check --strict` without `--project`, and merge the parent.

```bash
git switch -c add-renewal && git add -A && git commit -m "…" && git push -u origin add-renewal   # 2. the parent (definition, scenes.json, tables, endpoint types, diagrams)
git -C backend switch -c add-renewal && git -C backend commit -am "…" && git -C backend push -u origin add-renewal   # 2. each child, on a branch with the same name
# 5. when the children are merged, on the parent's branch
git -C backend fetch && git -C backend checkout origin/main   # for each child
npx robustive check --strict
git add -A && git commit -m "…"   # the submodule pointers
git push --recurse-submodules=check   # refuses if a child commit is not pushed yet (=on-demand pushes it first)
```

The others update with `git pull --recurse-submodules`.

**CI for each repository** (checked by hand with local remotes, not on a CI service): implementation, pull requests, and merges happen in the child repositories (the frontends and the backend), so run `robustive check` in the children's CI too.

- **`check` (in any child's CI)**: check out the parent's branch with the pull request's name, with its submodules (or `main` if there is none). Move your own folder to the pull request's commit. Run `npm ci` in the parent, then `robustive check --project user-frontend` (`--project backend` for the backend). Its exit code comes only from that side's checks (`check --project` above). A frontend's CI then also runs the frontend's type check (`tsc`; `check` does not notice keys missing or extra, or a missing behavior. A choreography file missing entirely is reported by `check` for a frontend that lists its actor kinds).

  ```bash
  git clone --recurse-submodules --branch "$BRANCH" <URL of parent> parent \
    || git clone --recurse-submodules <URL of parent> parent   # main if the parent has no branch with that name
  cd parent
  git -C user-frontend fetch origin "$BRANCH" && git -C user-frontend checkout "$COMMIT"   # only your own folder, to the pull request's commit
  npm ci && npx robustive check --project user-frontend
  (cd user-frontend && npm ci && npx tsc --noEmit)   # in a frontend's CI
  ```
  - `check` needs every project side by side, so the child's CI needs read access to the parent and to the other children (a token, if they are private). Without the other submodules it stops (`[ERROR]: the project "backend" is not found (backend); robustive runs with all the projects side by side`; a clone without submodules leaves empty folders, and then `check` reports missing rules copies and cannot read the other frontend's `tsconfig.json`).
  - It compares against the commits of the other children that the parent (branch) points at. If the other side is behind, your pull request does not fail (one `[INFO]` line says so). Whether everything agrees is checked in the parent with `check` without arguments, before the parent is merged.
  - The backend (Java) CI needs Node too (for `check`; it does not need Java). The frontend sequence was run against local remotes; for the backend, only `check --project backend` in folders already side by side was run.
- **Backend build and tests**: the backend repository alone builds and tests (no parent and no contract needed; the generated Java is in the repository). `init` places the Gradle setup (`settings.gradle.kts` includes `domain` and `implementation`; each module's main source folders are `src/generated/java` and `src/main/java`, and both depend on `io.github.robustive:robustive-java`; `implementation` also depends on `project(":domain")`, Spring Boot and JUnit). Then `gradle build`.
- **Frontend build and tests**: check out the parent, and put the frontend commit under test at its folder (`user-frontend/`). Run `npm ci` in the parent, then `npm ci` in the frontend, then the type check (`tsc`), `vite build`, and `vitest` in the frontend. These need only the parent and the frontend (with the checkout for `check` above, they run right after it).
- **The parent**: needs no CI (what lands in the parent is the definitions and the moved submodule pointers; run `check` locally, from the parent folder). To check a commit that moves the pointers anyway: `git clone --recurse-submodules`, `npm ci` in the parent, then `robustive check --strict` (1 while "not written yet" marks remain).

**Deploying separately**: when the frontends and the backend are deployed separately, they run on different versions of the definitions for a while. robustive does not look at what is deployed; the order of deployment is what prevents trouble.

- Deploy the backend first, then the frontends.
- Only add to the definitions (scenes, courses, use cases). An older frontend does not call what was added.
- To remove or rename something, do it in two deployments: first a frontend that no longer uses it, then the backend without it.

### rules sync, rules check: copy the coding rules into your product

These commands copy the coding rules ([rules/typescript.md](rules/typescript.md), Japanese), which describe the cues robustive-harness-ts uses to read your code, into your product. The copy is a generated file; don't edit it by hand.

```bash
robustive rules sync    # Copy (default: .claude/rules/robustive-typescript.md). Writes nothing if the contents are the same
robustive rules check   # Check that the copy matches what rules sync would write (writes nothing)
```

Because the tool was renamed from `robustive-d`, the copy's file name changed too. The old copy (`robustive-d-typescript.md`) is neither read nor deleted. Delete it in your product and run `rules sync` again.

The only argument is `--config <config-file>`. Set the copy's destination and the `paths:` at the top of the copy in the `rules` field of the config file (both are optional).

```ts
rules: {
  out: ".claude/rules", // Destination folder (relative to the folder that contains the config file)
  paths: { typescript: ["src/**/*.ts", "src/**/*.tsx", "src/**/*.vue"] } // Copied exactly as written
}
```

If there is no config file, or it has no `rules` field, the rules are copied without `paths:` to `.claude/rules` in the folder you run from (or in the config file's folder, if there is one).

When `code.backend` in the config file is `"java"`, the Java coding rules ([rules/java.md](rules/java.md), Japanese) are also copied to `robustive-java.md` in the same folder, and checked the same way. Their `paths:` comes from `rules.paths.java`. The keys of `rules.paths` are `typescript`, `java` and `definitions`; any other key is a usage error (2). With a TypeScript backend (the default), the Java rules are neither copied nor checked.

```ts
rules: {
  paths: {
    typescript: [
      "src/implementation/**/*.ts",
      "src/presentation/**/*.ts",
      "src/**/*.tsx",
      "src/**/*.vue"
    ],
    java: ["java/**/*.java"] // Used only when code.backend is "java"
  }
}
```

The domain (`src/domain`) rules ([rules/definitions.md](rules/definitions.md); the English version is [rules/definitions.en.md](rules/definitions.en.md)) are always copied to `robustive-definitions.md` in the same folder. They say how to write what goes in `src/domain` (the use case definitions' Scenes, `@next`, `static authorizations`, actors, endpoints, evidence types, `@entity` on entity types, and the list of screens `Boundaries`). When `language` in the config is `"en"`, the English version is copied (the two sets of implementation rules are copied in Japanese even then). Their `paths:` comes from `rules.paths.definitions`. Without it, it is every `.ts` under `usecases` in the config when that is a folder (`src/domain/usecases/**/*.ts`), or the list itself when it is a list of files.

`init` writes the form above (the implementation rules match `.ts` under `src/implementation` and under the screens' `src/presentation`, and `.tsx` and `.vue` anywhere; the domain rules also match the repository implementations in `src/dependencies`, since the rules for evidence, Policies, and repositories are there. `init` does not create that folder). Only one set of rules is loaded for each layer you touch. Screen-side `.ts` files (`src/main.ts`, the router and the like) match neither, so the `CLAUDE.md` section points to the implementation rules copy for them. An existing config is not rewritten.

```ts
rules: {
  paths: {
    typescript: [
      "src/implementation/**/*.ts",
      "src/presentation/**/*.ts",
      "src/**/*.tsx",
      "src/**/*.vue"
    ],
    definitions: ["src/domain/**/*.ts", "src/dependencies/**/*.ts"] // The domain rules
  }
}
```

The skill (the procedures for the work, which Claude Code invokes when it starts a task) is copied too, to `.claude/skills/robustive/` in the config file's folder (`SKILL.md` and one file per procedure; the location is fixed and does not follow `rules.out`). The version for `language` in the config is copied. Files in that folder that the tool doesn't know are not deleted.

`rules check` exits with 1 if a copy (of the rules or the skill) is missing or differs, and prints `[HINT]: run robustive rules sync`. It also exits with 1 when an upgrade of robustive-harness-ts changed the rules or the skill.

`check` looks at the copies too. If the config has a `rules` field, or a copy exists at the default destination (for the skill, its folder), it runs the same check as `rules check` and exits with 1 if they differ. If neither is true, it doesn't look. `visualize` and `update` neither look at nor write the copy.

### scaffold: create code skeletons

Creates TypeScript code skeletons from the scenarios (the Scenes definitions), for products whose frontend and backend are both TypeScript. In your product's `package.json`, write `"gen:code": "robustive scaffold"`.

```bash
robustive scaffold [<scenes-file…>] [--config <config-file>]
```

- A config file is required (without one, it's an argument error, 2). Pass Scenes files to run only those use cases; otherwise every use case in the config's `usecases` runs.
- Only use cases that have a domain are covered (definitions inside a folder directly under `usecases`, when `usecases` is a folder). Definitions without a domain are skipped with a one-line note. Naming one of them is an argument error (2).
- Each use case gets four files (`<d>` is the domain, `<u>` the use case). You can change where they go with the `code` field of the config file.

| File                      | Location (`code` field, and default)                                                                       | Contents                                                       |
| ------------------------- | ---------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| behavior                  | `behaviors` (`src/implementation/shared/behaviors`)`/<d>/<u>.behavior.ts`                                  | A shell per basics and alternatives scene. Dependency types (empty, or the hand-over port when there are endpoints) |
| Backend choreography      | `backendChoreographies` (`src/implementation/backend/choreographies`)`/<d>/<u>.choreography.ts`            | A fixed form that only creates the behavior                    |
| Frontend choreography     | `frontendChoreographies` (`src/implementation/frontend-shared/choreographies`)`/<d>/<u>.choreography.ts`   | The behavior, and a `mutation` shell per goal                  |
| Behavior test             | `tests.behavior` (`src/implementation/test/behavior`)`/<d>/<u>.behavior.spec.ts`                           | A scenario test of the basic course (see [Behavior tests](#behavior-tests)) |

```ts
code: {
  behaviors: "src/implementation/shared/behaviors",
  backendChoreographies: "src/implementation/backend/choreographies",
  frontendChoreographies: "src/implementation/frontend-shared/choreographies",
  tests: {
    behavior: "src/implementation/test/behavior", // false: no behavior tests
    scenarioSupport: "src/implementation/test/support/scenario.ts"
  } // or "beside"
}
```

- The behavior tests replace the old test skeletons (`<u>.spec.ts` with only `it.todo`, for the backend and the frontend): with a TypeScript backend those are no longer created or listed. `tests.backend` and `tests.frontend` are used only for the frontend test skeletons when the backend is Java.
- With `tests: "beside"`, the behavior test goes next to the behavior (`<behaviors>/<d>/<u>.behavior.spec.ts`), and the support file stays at its default place. (With a Java backend, the frontend tests go next to the frontend choreography as `<u>.choreography.spec.ts`.)
- Set `behavior` (or, with a Java backend, `frontend`) to `false` to skip those test skeletons. A skipped kind is not listed or counted, and existing files there are not looked at. `true`, or any value other than a string or `false`, is a configuration error (2).
- Paths are relative to the folder that contains the config file. The type names in the skeletons assume the base that `init` places (the same layout as prototype-boilerplate). Imports are relative paths by default (`code.imports` in the config; `"alias"` gives the prototype-boilerplate aliases).
- Each scene's shell throws `throw new Error("NotImplementedYet: <d>.<u>.<course>.<scene>")` (the same place format as the paths the Java runtime builds). It is a plain `Error`, so your product does not depend on this tool at run time. `check` counts the markers that remain.
- **Each shell lists where the scene goes next**, as comments in the form of code, before the marker: the next one in the basic-course order and the `@next` targets, taken from the definitions only (in the order of those edges: the next in the basic course first, then in the order the targets are defined). The heading is `// 次のシーン:` ("next scene") for one target and `// 次のシーン（条件を書いて、どれかへ進む）:` ("write the conditions and go to one of them") for two or more. A target that takes values gets `{ … }`; one that doesn't gets no argument. The next one in the basic-course order is left out when it is a scene whose subject is an actor (`ユーザは…`; the screen starts that operation), the same as the next-scene check. A shell with nowhere to go (a goal, a scene with no next scene yet) is written as before. Comments are not wrapped at 100 columns. When implementing, uncomment the line(s), write the conditions and values, and delete the marker line; the marker stays until then, so `check` keeps counting the scene as not written. The shells printed for an existing behavior carry the same comments.

  ```ts
      [B.システムはActorを確認する]: () => {
        // 次のシーン（条件を書いて、どれかへ進む）:
        //   return scenario.just(scenario.basics.AuthenticatedUserの場合_システムはトランザクションを開始する())
        //   return scenario.just(scenario.goals.Nobodyの場合_システムは返事をする({ … }))
        throw new Error("NotImplementedYet: application.hello.basics.システムはActorを確認する")
      },
  ```
- **After the last shell in the object the behavior returns, the skeleton lists where a refused start goes, as comments** (Robustive-ts 1.5.0's `unauthorized`; the `unauthorized:` line is a comment too, because there may be two or more candidate goals and a goal that takes values gets `{ … }`, so a real field would keep the skeleton from compiling). It lists the scenes some actor kind may start (in some list of the `Scenario` class's `static authorizations`) that go on to a goal along the same edges as the next-scene comments (courses in the order basics, alternatives; scenes in the order they are defined). The candidates are all the goals that scene goes to (in the order they are defined). The tool can't tell which goal is meant for a refusal, so two or more are listed after `// 行き先のゴール（どれか）:` ("goal to go to (one of these)"). Nothing is written when no scene qualifies, there is no `Scenario` class, or its `static authorizations` is missing or can't be read. Nothing is said about an existing behavior. When implementing, uncomment it, pick one goal, and add the imports in the comment (the `Scenario` class and `UnauthorizedGoals`; a use case with endpoint shells already imports the class, so only `UnauthorizedGoals`; the closing `satisfies UnauthorizedGoals<…>` stops missing or extra keys in the type check; `UnauthorizedGoals` is a type in the base that `init` places).

  ```ts
      [B.バックエンドは貸し出しを記録する]: () => {
        // 次のシーン（条件を書いて、どれかへ進む）:
        //   return scenario.just(scenario.goals.フロントエンドは貸し出しを表示する({ … }))
        //   return scenario.just(scenario.goals.サインインしていない場合_フロントエンドはサインインを求める())
        throw new Error("NotImplementedYet: lending.borrowBook.basics.バックエンドは貸し出しを記録する")
      }
      // 権限で断られたときの行き先（書くときは、注釈を外し、ゴールを 1 つ選び、次を読み込む）:
      //   import type { UnauthorizedGoals } from "../../scenarioDelegate"
      // unauthorized: {
      //   basics: {
      //     [B.バックエンドは貸し出しを記録する]: () =>
      //       // 行き先のゴール（どれか）:
      //       scenario.goals.フロントエンドは貸し出しを表示する({ … })
      //       scenario.goals.サインインしていない場合_フロントエンドはサインインを求める()
      //   }
      // } satisfies UnauthorizedGoals<typeof BorrowBookScenario.authorizations, BorrowBookScenes>
  ```
- **The skeleton has shells for the backend endpoints (`endpoints`).** The candidates are the basics and alternatives scenes whose subject is the backend (`バックエンド`/`backend`, and backend subjects added in the config) and that are in some list of the `Scenario` class's `static authorizations`. If there are any, the behavior gets the endpoint type `<Usecase>Endpoints` (the value shapes are derived with `Pick` from the values of the scenes of the same names), an `endpoints` table at the head of the returned object (split by course), and the return type `WithEndpoints<Behavior<Z>, Z, <Usecase>Endpoints, typeof <Class>.authorizations>` (the import of the definition gets the `Scenario` class too). An endpoint function takes the unchecked values and the actor (`(raw, actor) => …`; the fourth type argument, the declaration, narrows `actor` to the kinds that may start that scene). Its only job is still to check the shape of the values (it checks no permission; if the shape is wrong, it throws `InvalidEntryValues`). The shell is `async () =>` with no parameters (unused parameters trip eslint's defaults; write `async (raw, actor) =>` when filling it in, and the types follow). The marker is `NotImplementedYet: <d>.<u>.endpoints.<course>.<scene>`, which `check` counts as `[pending]: entry of …`. Scenes whose subject is an actor (`サービスは…`) are left out, because the subject doesn't tell which side runs them. To make a scene whose subject is an actor that runs inside the backend (an agent or the like) an endpoint, add its endpoint type and function by hand (rule 9 of the domain rules). With no candidates, neither the type nor the shells are written.

  ```ts
  const { basics: EB } = R.lending.borrowBook.keys

  /** 入口（バックエンドが外から受けるシーンと、来る値の形） */
  export type BorrowBookEndpoints = Endpoints<
    BorrowBookScenes,
    Pick<BorrowBookScenes["basics"], typeof EB.バックエンドは貸し出しを記録する>
  >
  …
  ) => WithEndpoints<
    Behavior<BorrowBookScenes>,
    BorrowBookScenes,
    BorrowBookEndpoints,
    typeof BorrowBookScenario.authorizations
  > {
  …
    return (_actor: Actor, _scenario: Scenario<BorrowBookScenes>) => ({
      endpoints: {
        basics: {
          [EB.バックエンドは貸し出しを記録する]: async () => {
            // 入口は (raw, actor) を受け、来た値の形のチェックだけ（形が悪ければ throw new InvalidEntryValues("<項目>")）
            // 次のシーン:
            //   return scenario.just(scenario.basics.バックエンドは貸し出しを記録する())
            throw new Error("NotImplementedYet: lending.borrowBook.endpoints.basics.バックエンドは貸し出しを記録する")
          }
        }
      },
  ```
- **With endpoints, the skeleton also wires the port that hands a scene from the frontend to the backend** (the form of the base that `init` places, and of the example `notes.addNote`). The behavior's dependency type becomes `frontend: { handOverToBackend: HandOverToBackend<<Usecase>Scenes, <Usecase>Endpoints> }`, the frontend choreography creates the port and passes it (`frontend: { handOverToBackend: createHandOverToBackend(context.backend) }`), and the next-scene comment of a non-backend scene that goes on to an endpoint scene shows the hand-over form. The example's behavior and frontend choreography are this skeleton, filled in. A use case the frontend doesn't take part in gets no port.

  ```ts
  export type BorrowBookDependencies = {
    frontend: { handOverToBackend: HandOverToBackend<BorrowBookScenes, BorrowBookEndpoints> }
    backend: Record<never, never>
  }
  …
      [B.ユーザは本を借りる]: () => {
        // 次のシーン:
        //   return frontend.handOverToBackend(scenario.basics.バックエンドは貸し出しを記録する(), scenario)
        throw new Error("NotImplementedYet: lending.borrowBook.basics.ユーザは本を借りる")
      },
  ```
- Read-only entry points (GET) and screen calls (`trigger(…)`) are not generated.
- **The tool writes the registries** (see [Registration tables](#registration-tables) below): the use case table and the choreography tables are regenerated every time. The permission table (`USECASE_AUTHORIZATION`) is not touched (since Robustive-ts 1.5.0, who may start a use case is written in the `Scenario` class: see [Who may start a use case](#who-may-start-a-use-case-static-authorizations)).
- **A use case the frontend doesn't take part in** (only scenes whose subject is `バックエンド`/backend or an actor other than `ユーザ`/user, such as `サービス` or actors added in `subjects`) gets a frontend choreography that only returns the behavior (no `mutation`, no `keys`), and no frontend test skeleton. An existing frontend choreography for it is only reported as existing. If any scene says `システムは…`, the tool can't tell, so it uses the usual form.
- **Existing files are never rewritten.** If the behavior already exists, the tool prints the shells for scenes that have no key (`[B.X]`, `[A.X]`) in it; if the frontend choreography exists, it prints the `mutation` shells for goals that have no key (`[G.X]`). For a file whose keys it can't read, it says so in one line.
- **The comments and placeholders follow `language` in the config.** With `"en"`, the skeletons, the behavior tests, the registration tables, and the Java layers are written with English comments (`// Next scene:`, `// Next scenes (write the conditions, and go on to one of them):`, `todo("values of the first scene")`, and so on); the default `"ja"` gives the Japanese shown here. The `NotImplementedYet: …` markers, scene names, and type names don't change. If you switch the language in the middle, `check` says the registration tables (and, with a Java backend, the generated Java) are out of date, and `scaffold` rewrites them; skeletons that already exist are not rewritten.
- The `describe` and `it.todo` text in the Java backend's frontend test skeletons is English when `language` is `"en"` or every scene name in the scenario is English.
- Skeletons are written in one fixed form (the same definitions always give byte-for-byte identical output). The tool doesn't imitate your formatter's rules; you may run your product's formatter (Prettier and so on) afterwards (optional; don't reformat the generated Java folders or the contract).

```text
# TypeScript

account
  └─ viewPublicProfile
        [gen]: src/implementation/shared/behaviors/account/viewPublicProfile.behavior.ts
        [gen]: src/implementation/backend/choreographies/account/viewPublicProfile.choreography.ts
        [exists]: src/implementation/frontend-shared/choreographies/account/viewPublicProfile.choreography.ts
              [missing]: missing goals (add to mutation):
                [G.アカウントが無い場合_システムはアカウントが無いことを伝える]: () => {
                  throw new Error("NotImplementedYet: account.viewPublicProfile.goals.アカウントが無い場合_システムはアカウントが無いことを伝える")
                }
        [gen]: src/implementation/test/behavior/account/viewPublicProfile.behavior.spec.ts

[required]: no behavior test support: src/implementation/test/support/scenario.ts (export useScenarioRunner and todo; see the README for the form)
[gen] 3, [exists] 1, [missing] 1

# Registry

[rewrite]: src/domain/usecases/requirements.generated.ts
[exists]: src/implementation/frontend-shared/choreographies.generated.ts
[rewrite]: src/implementation/backend/choreographies.generated.ts

[INFO]: You may reformat the generated code with your project's formatter (e.g. Prettier). This is optional.
```

Standard output is a heading (`# TypeScript`, or `# frontend: TypeScript` when the backend is Java) followed by a tree per domain (domains and use cases in name order; files in the order of the table above). Existing files are listed too. The label at the head of each line is `[gen]` (created; green), `[exists]` (already there; gray), `[missing]` (missing shells; red), `[required]` (something you must provide: the missing behavior test support file; red), or `[INFO]` (a notice, such as keys that can't be read; gray). Colors are used only when standard output is a terminal and `NO_COLOR` is not set (the same rule as `check`); then the file path after each label is also a terminal hyperlink (OSC 8) to its absolute `file://` path. Written to a file or a pipe, the output is plain text with no colors or links. The summary line counts created files (`[gen]`), files already there (`[exists]`), and missing shells and untested paths (`[missing]`), with the same colors. When any skeleton was created (a TypeScript file or a Java skeleton), the very end of the output has a blank line and an `[INFO]: You may reformat the generated code …` line (formatting is optional). With a Java backend, a second line follows: don't reformat files under the generated folders or `contract/scenes.json`, because `check` compares them byte for byte.

| Exit code | Meaning                                                                                                        |
| --------- | -------------------------------------------------------------------------------------------------------------- |
| 0         | Created (or already there)                                                                                     |
| 1         | A definition can't be read, or a file can't be written. A registration table can't be made (below)           |
| 2         | Argument error (no config file, a definition without a domain was named, a config error, and so on)           |

The skeleton text and the cases are covered in [docs/specifications/scaffold-typescript.md](docs/specifications/scaffold-typescript.md) (Japanese).

#### Behavior tests

For a TypeScript backend, `scaffold` creates `<u>.behavior.spec.ts` for every use case that has a domain (only when it doesn't exist yet). The test runs the use case from the first scene of the basic course, through the frontend and the backend as one run, and checks the sequence of scenes it passed (`result.path`). Scene and use case names are never written as strings: they come from Robustive-ts `keys`, so a rename shows up in the type check. Right after it is created the test is red: `todo(…)` placeholders (the actor, the first scene's values, and the basic course goal when the definition doesn't settle it) throw, and so do the behavior shells. The actor placeholder names who may start the first scene of the basic course: the first `static authorizations` key, in definition order, whose list has that scene (`todo("アクター（member）")`; the examples below assume `member` may start the first scene). On a path where the authorizations refuse the actor, it names who is refused instead: `todo("アクター（nobody）")` when the first scene refuses, or `todo("アクター（authenticatedUser。<scene> では nobody として断られる）")` ("refused as nobody at <scene>") when a later scene refuses someone who may start the first. The tool tells such a path from the definitions alone: it ends with a goal that every scene in the `static authorizations` lists (two or more of them, each refusing some known kind) can go on to; the known kinds are the keys of `subjects.actors` in the config and of `static authorizations`. The number of paths doesn't change. The name is the key itself, not its display name from `subjects.actors`. If nobody may start it (no readable `authorizations`, or the scene is in no list), it stays `todo("アクター")`. Fill them in and implement, and it passes. Functional tests (permissions, limits, response shapes) are yours to write in other files.

```ts
import { describe, expect, it } from "vitest"
import { R } from "@domain/usecases"
import { todo, useScenarioRunner } from "../../support/scenario"

describe(R.lending.keys.returnBook, () => {
  const U = R.lending.returnBook
  const scenario = useScenarioRunner()

  describe("Basics", () => {
    describe(U.keys.basics.ユーザは返却する, () => {
      it("should follow the basic course", async () => {
        const result = await scenario.run(
          U.basics.ユーザは返却する(todo("初めのシーンの値")),
          todo("アクター（member）")
        )
        expect(result.path).toEqual([
          U.keys.basics.ユーザは返却する,
          U.keys.basics.システムは貸出を確かめる,
          U.keys.basics.システムは返却を記録する,
          todo("基本コースのゴール")
        ])
      })
    })
  })
})
```

**Every path from the definition's `@next`.** When it creates the file, `scaffold` counts the paths from the definition alone (the order of basics and `@next`; the behavior is not read), the same way as for untested paths below. If there is a basic course (a path through all the basics in order to a goal), the expected sequence ends with that goal (not a placeholder). Otherwise, it ends with the goal if the definition has exactly one, and with the placeholder `todo("基本コースのゴール")` otherwise. If there are other paths, `describe("Alternatives")` follows `describe("Basics")`, in the same shape as the untested paths below. A definition with no `@next` at all gets the skeleton above (no `Alternatives`). For example, with this definition (6 basics, 2 goals, 3 `@next`s):

```ts
export const HelloScenes = {
  basics: {
    ユーザはHelloを送る: withValues<{ text: string }>(),
    /** @next Nobodyの場合_システムは返事をする */
    システムはActorを確認する: empty,
    AuthenticatedUserの場合_システムはトランザクションを開始する: empty,
    /** @next Nobodyの場合_システムは返事をする */
    システムはユーザ情報を取得する: empty,
    システムは挨拶を作る: empty,
    /** @next システムは返事をする */
    システムはトランザクションを終える: empty
  },
  alternatives: empty,
  goals: {
    システムは返事をする: empty,
    Nobodyの場合_システムは返事をする: empty
  }
} satisfies Scenes
```

`describe("Basics")` ends its expected sequence with `U.keys.goals.システムは返事をする`, and is followed by:

```ts
  // describe("Basics", …) has the shape above (its expected sequence ends with U.keys.goals.システムは返事をする)

  describe("Alternatives", () => {
    describe(U.keys.basics.システムはActorを確認する, () => {
      describe(U.keys.goals.Nobodyの場合_システムは返事をする, () => {
        it(`should reach ${U.keys.goals.Nobodyの場合_システムは返事をする}`, async () => {
          const result = await scenario.run(
            U.basics.ユーザはHelloを送る(todo("初めのシーンの値")),
            todo("アクター（member）")
          )
          expect(result.path).toEqual([
            U.keys.basics.ユーザはHelloを送る,
            U.keys.basics.システムはActorを確認する,
            U.keys.goals.Nobodyの場合_システムは返事をする
          ])
        })
      })
    })
    describe(U.keys.basics.システムはユーザ情報を取得する, () => {
      describe(U.keys.goals.Nobodyの場合_システムは返事をする, () => {
        it(`should reach ${U.keys.goals.Nobodyの場合_システムは返事をする}`, async () => {
          const result = await scenario.run(
            U.basics.ユーザはHelloを送る(todo("初めのシーンの値")),
            todo("アクター（member）")
          )
          expect(result.path).toEqual([
            U.keys.basics.ユーザはHelloを送る,
            U.keys.basics.システムはActorを確認する,
            U.keys.basics.AuthenticatedUserの場合_システムはトランザクションを開始する,
            U.keys.basics.システムはユーザ情報を取得する,
            U.keys.goals.Nobodyの場合_システムは返事をする
          ])
        })
      })
    })
  })
```

Running `scaffold` again right after does not report these paths as untested (it recognizes the sequences it wrote).

**The support is yours.** How the frontend and the backend are connected differs per product, so the product provides the support file (`code.tests.scenarioSupport`, default `src/implementation/test/support/scenario.ts`); the tool only fixes its shape. If the file is missing, `scaffold` still creates the tests and prints a `[required]` line before the summary line.

```ts
/** Start once per file (call at the top of describe; set up and tear down in beforeAll/afterAll) */
export function useScenarioRunner(): {
  run(
    usecase: /* what R.<domain>.<usecase>.<course>.<scene>(…) returns */,
    actor: /* your product's actor */,
    options?: /* up to your product (preparation and so on) */
  ): Promise<{
    /** Scenes passed through the whole scenario (frontend and backend joined, in order). Elements are scene names (the keys values) */
    readonly path: readonly string[]
    /** Scenes passed on the frontend */
    readonly frontend: readonly string[]
    /** Scenes passed on the backend (per request) */
    readonly backend: readonly (readonly string[])[]
  }>
}

/** Placeholder for a value not written yet. Throws Error("NotImplementedYet: <what>") */
export function todo(what: string): never
```

A minimal support file (types only; replace `run` with your product's wiring):

```ts
import type { Actor } from "@domain/actors"

type Path = { readonly path: readonly string[]; readonly frontend: readonly string[]; readonly backend: readonly (readonly string[])[] }

export function useScenarioRunner(): {
  run(usecase: unknown, actor: Actor, options?: { readonly before?: () => Promise<void> }): Promise<Path>
} {
  return {
    run: async () => {
      throw new Error("NotImplementedYet: connect the choreographies here")
    }
  }
}

export function todo(what: string): never {
  throw new Error(`NotImplementedYet: ${what}`)
}
```

**Untested paths.** When the test file already exists, `scaffold` does not rewrite it. It counts the paths through the use case from the same lines as the diagram (the order of basics, the definition's `@next`, and the behavior's `return`s to the next scene, merged; duplicates count once), from the first basic scene until it reaches a goal, never visiting a scene twice. A branch that stops at a scene that is not a goal (a scene that is still a shell, or past an expression the reader can't read) is not a path, so a half-written behavior does not produce tests for partial runs. A path counts as tested if the file contains an array with the same elements in the same order (`keys` lookups ending in `.keys.<course>.<scene>`, or scene-name strings; arrays containing anything else, such as `todo(…)`, don't count). Each untested path is printed under the file's `[exists]` line as an `it` to add, and counted in `[missing]`. The basic course goes in `describe("Basics")`, inside `describe(<first scene>)`, as `it("should follow the basic course")`. Other paths go in `describe("Alternatives")`, inside two levels of `describe`: the outer one is named after the scene before the branch (the scene on the basic course right before the path leaves it), the inner one after the branching scene (the first scene off the basic course), and the test is `` it(`should reach ${<goal>}`) ``. Paths that leave from the same scene share one outer `describe`, and within it, paths with the same branching scene share one inner `describe`. Outer `describe`s follow the scenario (the one that leaves the basic course earliest comes first); inner `describe`s and `it`s keep the order in which the paths were counted. When two `it` names collide within the same inner `describe`, the second one on gets ` (2)`, ` (3)`. Collisions are decided over all the paths read, not just the ones without tests. Every path is run from the first scene of the basic course, and the whole path is checked; setting things up so the run takes that branch is up to you. Only the untested `it`s are printed inside each `describe`; if that `describe` is already in the file, add just the `it`s. If the basic course is still the skeleton (only its last element, the goal, is a `todo(…)` placeholder, and the elements before it match the path), the tool does not suggest a second `it` with the same name; it prints `the basics goal is still a placeholder (replace todo("基本コースのゴール") with the line below):` followed by the `U.keys.goals.<name>` to write. While there is no `@next` and the behavior is still only shells, nothing is printed.

```text
        [exists]: src/implementation/test/behavior/application/hello.behavior.spec.ts
              [missing]: untested paths (add to describe("Alternatives")):
                describe(U.keys.basics.システムはユーザ情報を取得する, () => {
                  describe(U.keys.goals.Nobodyの場合_システムは返事をする, () => {
                    it(`should reach ${U.keys.goals.Nobodyの場合_システムは返事をする}`, async () => {
                      const result = await scenario.run(
                        U.basics.ユーザはHelloを送る(todo("初めのシーンの値")),
                        todo("アクター（member）")
                      )
                      expect(result.path).toEqual([
                        U.keys.basics.ユーザはHelloを送る,
                        U.keys.basics.システムはActorを確認する,
                        U.keys.basics.AuthenticatedUserの場合_システムはトランザクションを開始する,
                        U.keys.basics.システムはユーザ情報を取得する,
                        U.keys.goals.Nobodyの場合_システムは返事をする
                      ])
                    })
                  })
                })
```

Behavior tests are not created when the backend is Java. Details are in [docs/specifications/behavior-spec.md](docs/specifications/behavior-spec.md) (Japanese).

#### Registration tables

After the skeletons, `scaffold` writes the registration tables, so nobody copies rows by hand. They list **every** use case that has a domain (even when you name Scenes files), domains and use cases in name order. The places and names are fixed (no config fields). With no definitions at all, `scaffold` says `[INFO]: no use case definitions yet (<usecases>)`, still writes empty tables, and exits 0 (so a product whose sample use cases were all deleted still compiles; `visualize` and `update` say the same line and exit 0 without making diagrams, while `check` goes on, says it too, and compares with the empty tables). With a Java backend and no use cases, the directive type is taken from the type that `code.definitions.directive` exports (if it exports exactly one), so an empty `R` and an empty `BehaviorDelegates` are still generated; otherwise they are not, and an `[INFO]` line says so. If `code.frontendChoreographies` and `code.backendChoreographies` share a parent folder (TypeScript backend), both tables would be the same file: `scaffold` and `check` write nothing and exit 2.

| Table | File | Handling |
| --- | --- | --- |
| Use case table (`requirements`) | `requirements.generated.ts` directly under the `usecases` folder | Regenerated every time |
| Sign-in table (`signIn`; [Before and after signing in](#before-and-after-signing-in-signsinas)) | `signIn.generated.ts` directly under the `usecases` folder | Regenerated every time (from `subjects.actors` in the config) |
| Frontend choreography table (`createFrontendChoreographies`) | `choreographies.generated.ts` in the parent folder of `code.frontendChoreographies` | Regenerated every time |
| Backend choreography table (`createBackendChoreographies`; TypeScript backend only) | `choreographies.generated.ts` in the parent folder of `code.backendChoreographies` | Regenerated every time |
| Behavior table (`BehaviorDelegates`; Java backend only) | The generated folder (see [Java backend](#scaffold-with-a-java-backend)) | Regenerated every time |

- The use case table imports, for each definition file, the one exported class that extends `Scenario` (none or two or more is an error: that use case is left out and the exit code is 1). Your `index.ts` imports it: `import { requirements } from "./requirements.generated"`.
- The choreography tables list use cases whose choreography file exists. The tool reads each exported creator function (`export function`, or an arrow function or function expression in `export const`) and counts its parameters: with none it is called with no argument; with one, the frontend passes `context` and the backend passes `deps.<domain>.<usecase>`. If the function is missing or takes two or more parameters, that use case is left out (exit 1). If you remove or add the parameter later, run `scaffold` again.
- The permission table (`USECASE_AUTHORIZATION`) is no longer written or checked. Since Robustive-ts 1.5.0, who may start a use case is the `static authorizations` of the `Scenario` class ([Who may start a use case](#who-may-start-a-use-case-static-authorizations)). With a Java backend too, this table is no longer read (the contract reader reads the `static authorizations`); if `code.definitions.authorization` is still in your config, a one-line warning says it is ignored.
- Generated files have a fixed form (two-space indent, double quotes, no semicolons, no trailing commas, long lines not wrapped). Exclude `*.generated.ts` from your formatter's check (for example in `.prettierignore`).
- Standard output has a `# Registry` section after the TypeScript section: `[gen]` created, `[rewrite]` changed, `[exists]` unchanged.
- **`check`** compares each generated table with a regenerated one **only when the file exists** (products that don't use `scaffold` aren't failed): a difference is `[ERROR]: <path>: the registry table is out of date (robustive scaffold regenerates it)` and exit 1.

The details are in [docs/specifications/registration-tables.md](docs/specifications/registration-tables.md) (Japanese).

### scaffold with a Java backend

For products whose frontend is TypeScript and whose backend is Java, set `code.backend` to `"java"` in the config file (`project` is then required, because argument types are followed with the type checker; so is `architecture: "client-server"`). `robustive scaffold` then:

1. Creates the TypeScript side as above, but only the behavior, the frontend choreography, and the frontend test (no backend choreography or backend test). In the behavior skeleton, the shells of the scenes that run in Java (the scenes that get a shell in the Java skeleton) and of the entry points get one comment line and `throw new Error("RunsInBackend: …")` instead of the "not written yet" mark (`check` doesn't count it; the same as in the [split form](#split-projects-frontend-backend-and-contract-side-by-side)). The missing-shell notices use the same form. Existing behaviors are not rewritten.
2. Reads the definitions and writes a **neutral contract** (JSON, default `contract/scenes.json`). Keep it in your repository: changes to the definitions show up as diffs in pull requests.
3. Reads the contract back **from the file** and writes Java from it alone. The **tool-owned layer** (scene types with their `FACTORY` in `<Usecase>Usecase`, the authorizer `<Usecase>Authorizer`, `R`, the directive, named types, actor kinds `ActorKind`, the use case catalog, the delegates `<Usecase>Delegate`, and the behavior table `BehaviorDelegates`) is overwritten every time, and files in the generated folders that are no longer produced are deleted (nothing outside those folders is deleted). The **hand-written layer** (`<Usecase>Behavior` and `<Usecase>BehaviorTest`) is created only when missing.

- **Which side a scene runs on comes from its name.** The subject is looked up in the subject list ([Scene names](#scene-names)): a backend subject (`バックエンドは…`, `backend…`) runs on the backend (Java); a frontend subject, or the actor who operates from screens (`ユーザは…`, `user…`), runs on the frontend. A scene of any other actor (`サービスは…` and so on) runs on the backend if it has an entry point (it starts from a timer or the like, and the scene itself is the entry point), and on the frontend otherwise. A `システムは…` (`system…`) scene, or a subject that isn't in the list, is an error in every course, goals included. The `@frontend` annotation is not read.
- A use case with at least one backend scene crosses languages; one without stays inside the frontend (nothing is generated for it in Java, and `R` doesn't list it; only the use case catalog and the contract do). Entry points may only be on backend scenes and on scenes of actors other than `ユーザ` / `user` (an entry point on a frontend scene or a `ユーザは…` scene is an error).
- A crossing use case with **no entry point yet** is not an error: the tool prints a two-line `[INFO]: Endpoint Not Defined: …` notice under `# Usecase API Contract` and still writes the scene methods and skeletons for the backend scenes (without the entry-value reader, the entry methods, and the unauthorized destinations). This is the normal state right after scaffolding; write the entry points and run `scaffold` again.
- Each skeleton scene method throws `throw new NotImplementedYet("<domain>.<usecase>.<course>.<scene>")`, and each entry method throws `throw new NotImplementedYet("<domain>.<usecase>.endpoints.<course>.<scene>")` (the same strings as the runtime's `Usecase.pathOf` / `entryPathOf`). The Java runtime (robustive-java: the engine, `NotImplementedYet`, the JSON annotations) is distributed by a separate repository; its package name is `code.java.runtimePackage` (default `io.github.robustive`).
- Before the marker, the skeleton lists where the method goes next as comments, by the same rules as the TypeScript shells: `//   return just(new <Usecase>.<course>.<scene>(…));` (no argument when the scene's record has no fields). A frontend scene (one that doesn't run in Java, such as a goal) is written the same way, as the hand-written behaviors in `examples/app-java` do. An entry method goes to its own entry scene, so it gets one line, after a one-line comment on what an entry method is for: `// 入口は、来た値の形のチェックだけ（アクターも deps も使わない。規約の決まり 9）` ("an entry only checks the shape of the incoming values (it uses neither the actor nor deps; rule 9)"). The comments come from the definitions only; the contract (`scenes.json`) is unchanged.

  ```java
    public final Scenes scenes =
        new Scenes() {
          @Override
          public Context<BorrowBook, ResponseDirective> バックエンドは貸し出しを記録する(BookId bookId) {
            // 次のシーン（条件を書いて、どれかへ進む）:
            //   return just(new BorrowBook.Alternatives.貸し出し中の場合_バックエンドは予約を受け付ける(…));
            //   return just(new BorrowBook.Goals.フロントエンドは貸し出しを表示する(…));
            throw new NotImplementedYet("lending.borrowBook.basics.バックエンドは貸し出しを記録する");
          }
        };
  ```

  Above the `unauthorized` field, the skeleton also shows, as comments, how to write where a refused actor goes (for each entry scene that appears in `static authorizations` and has an edge to a goal in the definitions; the candidates are those goals). The comment already follows rule 11 of `rules/java.md`: it returns the goal only when the refused actor is someone not signed in (a kind with `signsInAs` in `subjects.actors` of the config, whose `unauthenticated()` in `ActorKind` is true), and `null` otherwise. `ActorKind` is used only in the comment, so add the `import` line the comment names when you uncomment it. If there are kinds of someone not signed in, the comment is written only for a use case with at least one entry scene that one of those kinds may not start (not in that kind's list of `static authorizations`). A use case where all of those kinds may start every entry scene (such as signing in) gets only `new Unauthorized() {}`, since they are never refused there. If there is no kind of someone not signed in, the comment only returns the candidates, with one line about rule 11. Comments in skeletons written by an earlier version of the tool (`actor.kind() == ActorKind.nobody`) are not rewritten.

  ```java
    // 権限で断られたときの行き先（書くときは、メソッドを上書きして、ゴールを返す。書かなければ、行き先なし）:
    //   // import example.library.domain.actors.ActorKind; を足す
    //   @Override
    //   public Context<BorrowBook, ResponseDirective> バックエンドは貸し出しを記録する() {
    //     if (actor.kind() instanceof ActorKind kind && kind.unauthenticated()) {
    //       return just(new BorrowBook.Goals.フロントエンドは貸し出しを表示する(…));
    //     }
    //     return null;
    //   }
    public final Unauthorized unauthorized = new Unauthorized() {};
  ```
- The generated code follows the runtime's shape (robustive-java's restructured version). Each crossing use case gets a holder interface `<Usecase>Usecase` containing the sealed scene type `<Usecase>`, its course interfaces (`<Usecase>.Basics` / `Alternatives` / `Goals`) with one record per scene, a static method per scene that builds a runnable `Usecase`, and the constant `FACTORY` (the names and the authorizer). `R` is a name holder (never instantiated): one interface per domain that extends the holders, so `R.<Domain>.<Usecase>.<Course>.<scene>(values)` builds a runnable use case (`new …` gives the scene value), and `R.FACTORIES` (the runtime's `UsecaseFactoryMap`) looks a use case up by names from outside: `R.FACTORIES.usecaseFrom(domain, usecase, course, sceneName, raw)`.
- **Who may start a use case** comes from each `Scenario` class's `static authorizations`. `ActorKind` (an enum) lists the keys of all of them, in definition order, first appearance first. `<Usecase>Authorizer.canAuthorize(actor, course, sceneName)` answers whether `actor.kind()` (refused unless it is an `ActorKind`) lists that course and scene; `FACTORY` holds it. A `Scenario` class without `static authorizations`, or with one the tool can't read, is reported by class name, and the run exits with 1 (nothing is written). `code.definitions.authorization` (the old permission table) is no longer read; if it is set, a one-line warning says so.
- The delegate `<Usecase>Delegate` (generated) implements the runtime's `ScenarioDelegate`. It holds the types of the three fields the hand-written class fills in, none of them split by course (interface `Scenes` for the backend scenes of basics and alternatives, whose methods take the scene's fields, or nothing when the scene has none; interfaces `Endpoints` and `Unauthorized` for entry scenes), the entry-value readers (inside `Endpoints`), and `just` / `withDirective` / `withStatus`. `next`, `validateEntry`, and `unauthorized` dispatch to the hand-written fields by name; `authorize` and `complete` are left to the runtime's defaults. It takes how to make the hand-written class (`Function<Actor, <Usecase>Behavior>`) and keeps one per actor (made again when another actor instance comes).
- The hand-written `<Usecase>Behavior` extends nothing. Its constructor takes `(Deps deps, Actor actor)`, and its `public final` fields `endpoints`, `unauthorized` (only when the use case has entry points), and `scenes` (only when it has backend scenes) are anonymous classes (`new Scenes() {…}` and so on; the scene methods of basics and alternatives sit side by side in `scenes`, because a scene name is unique within a scenario), so they can use `deps`, `actor`, and helper methods directly. Field initializers run before the constructor body, so read `deps` and `actor` inside the methods. An entry method (in `endpoints`) only checks the shape of the incoming values and makes the scene of the same name (it uses neither `deps` nor `actor`; taking the actor's identity, reading data, and checking permissions belong to that scene's own method; rule 9 of `rules/java.md`). An unauthorized destination method returns a goal, or null (no destination) if not written. It returns a goal only when the refused actor is someone not signed in (a kind whose `unauthenticated()` in `ActorKind` is true; for example, a goal that asks them to sign in), and null for any other actor kind (the run ends as a permission failure, HTTP 403, and nothing is drawn for it; rule 11 of `rules/java.md`).
- The tool also writes `BehaviorDelegates` (in `<basePackage>.implementation.behaviors`): `BehaviorDelegates.of(new BehaviorDelegates.Deps(…))` returns the runtime's `DelegateMap` built from each use case's `<Usecase>Behavior.Deps`, so a hand-written behavior must keep a nested `Deps` type and a public constructor that takes `(Deps, actor)` (the skeleton's shape). Use it as `delegateMap.requireAll(R.FACTORIES)` and `usecase.set(delegateMap.get(usecase)).interactedBy(actor)`. You may still build a `DelegateMap` by hand with `DelegateMap.builder()`.
- If you set `code.java.actorType` (the fully qualified name of your product's actor type; no default), the hand-written class receives that type: the delegate narrows the runtime's `Actor` to it before making the hand-written class (an actor of another type throws `IllegalStateException`). The test skeleton calls the first entry method directly, with a null actor. A value that isn't a qualified Java type name is a configuration error (2). Existing skeletons are not rewritten when you add the setting, so fix their types by hand (the Java compiler will point them out).
- **Evidence types** (`Evidence<…>`, values that prove a permission was checked): each one becomes a sealed interface in the tool-owned layer and an implementation in a hand-written class whose skeleton is created only when missing ([Evidence types](#evidence-types-evidence)).
- Types outside the supported range (such as `Date`, tuples, `unknown`, `T | undefined`) and names that can't be Java names are all collected and reported with file and line, and the run exits with 1 (nothing is written for Java).
- Leftover skeletons for use cases that no longer exist, and hand-written files with the same path as a generated file, are reported with exit 1 (never deleted).
- Even when you name Scenes files, the Java side is generated for every use case (there is one contract); a line says so.
- Standard output is split by headings: `# frontend: TypeScript` (the TypeScript side, in the form above), `# Usecase API Contract` (when you named Scenes files, an `[INFO]: Java is generated for every use case …` line; the contract line, `[gen]` created for the first time, `[rewrite]` rewritten, or `[exists]` unchanged; then a tree of only the use cases with no entry point yet, each with a two-line notice), and `# backend: Java` (`(shared)` for files that belong to no use case, a tree of domains and use cases, `(deleted)` for deleted files, and a summary line). The Java side also lists every unchanged file (generated files and existing skeletons) as `[exists]`. The labels are `[gen]` written, `[exists]` unchanged, `[delete]` deleted, and `[scaffold]` skeleton created; the summary line `[gen] <n>, [exists] <n>, [delete] <n>, [scaffold] <n>` matches the lines printed (the contract is not counted). When an existing hand-written evidence class lacks an implementation, a `[missing]` block under that file shows what to add, and the summary line ends with `, [missing] <n>`. Colors (`[rewrite]` and `[delete]` yellow, `[scaffold]` cyan, also in the summary line) and links follow the same rule as the TypeScript side.

```text
# frontend: TypeScript

… (the TypeScript side, in the form above)

# Usecase API Contract

[gen]: contract/scenes.json

lending
  └─ returnBook
        [INFO]: Endpoint Not Defined: write the endpoint definitions (ReturnBookEndpoints) in the behavior, and WithEndpoints in the return type of create…Behavior, then run `robustive scaffold` again.
                Until then, the classes that check the argument types at the entry points and the entry point methods are not generated.

# backend: Java

(shared)
      [gen]: java/domain/src/generated/java/…/R.java
      [exists]: java/domain/src/generated/java/…/UsecaseCatalog.java

lending
  ├─ borrowBook
  │     [exists]: java/domain/src/generated/java/…/BorrowBookUsecase.java
  │     [exists]: java/domain/src/generated/java/…/BorrowBookAuthorizer.java
  │     [exists]: java/implementation/src/generated/java/…/BorrowBookDelegate.java
  │     [exists]: java/implementation/src/main/java/…/BorrowBookBehavior.java
  └─ returnBook
        [gen]: java/implementation/src/generated/java/…/ReturnBookDelegate.java
        [scaffold]: java/implementation/src/main/java/…/ReturnBookBehavior.java

(deleted)
      [delete]: java/domain/src/generated/java/…/Old.java

[gen] 2, [exists] 5, [delete] 1, [scaffold] 1

[INFO]: You may reformat the generated code with your project's formatter (e.g. Prettier). This is optional.
        Do not reformat files under the generated folders or contract/scenes.json: `robustive check` compares them byte for byte.
```

```ts
architecture: "client-server", // required when the backend is Java
code: {
  backend: "java",
  definitions: {
    requirements: "src/domain/usecases/requirements.generated.ts", // the use case list (requirements). Default: the table the tool writes, under the usecases folder
    directive: "src/domain/usecases/directive.ts" // the directive type
  },
  java: {
    contract: "contract/scenes.json",
    basePackage: "prototype", // the product's root package
    runtimePackage: "io.github.robustive", // the Java runtime's package
    domainGenerated: "java/domain/src/generated/java",
    domainMain: "java/domain/src/main/java", // hand-written evidence classes (Evidence<…>)
    implementationGenerated: "java/implementation/src/generated/java",
    implementationMain: "java/implementation/src/main/java",
    implementationTest: "java/implementation/src/test/java",
    actorType: "prototype.domain.actors.Actor" // your product's actor type (no default; if set, the delegate narrows the actor to it)
  }
}
```

All fields are optional (the values above are the defaults, except `actorType`, which has no default; without it, the runtime's `Actor` is passed as is). Unknown fields and values of the wrong type are argument errors (2).

With a Java backend, the contract is read from the use case table that `scaffold` has just written, unless you set `code.definitions.requirements`. If you didn't set it and the table doesn't exist, `check` fails with `[ERROR]: <path>: no use case table (robustive scaffold creates it)`. **`check`** also regenerates the contract and the tool-owned layer from the current definitions and compares them with the files: any difference (it names what changed), a missing skeleton, a leftover skeleton, or a same-named hand-written file fails with 1, even without `--strict`. It also counts `throw new NotImplementedYet("…")` in the hand-written Java folder and lists them together with the TypeScript markers; entry-method markers are listed as `[pending]: entry of <course>/<scene> (<file>)`. Only `--strict` fails on them.

With a Java backend, **`visualize`, `update`, and `check` also read the Java behaviors** under `code.java.implementationMain` and add their edges to the ones read from TypeScript ([Java behaviors](#java-behaviors-how-backend-scenes-connect)).

A small example is in [examples/app-java](examples/app-java/) (its contract, Java, and diagrams are regenerated and compared byte for byte by the tests; two of its hand-written behaviors and their tests are filled in, compile against robustive-java, and run through the runtime (`R.FACTORIES.usecaseFrom`, a `DelegateMap`); `ReturnBookBehavior` is left as a skeleton). Details are in [docs/specifications/scaffold-java.md](docs/specifications/scaffold-java.md) (Japanese).

### Evidence types (`Evidence<…>`)

A value that proves a permission was checked ("this member was verified", "this account may be written") can be typed so that only the code that checked it can make one. Write it with the tool's type `Evidence<name, fields>`, as a named type:

```ts
import type { Evidence } from "@robustive/robustive-harness-ts"

export type AccountReadAccess = Evidence<"AccountRead", { readonly accountId: AccountId }>
export type AccountWriteAccess = AccountReadAccess & Evidence<"AccountWrite"> // a write access is also a read access
```

- It is a type only (nothing is left at run time). A plain object literal can't become one; the function that makes it uses `as`. Marks stack with `&`: `AccountWriteAccess` can be passed where `AccountReadAccess` is required, but not the other way around.
- **With a Java backend**, `scaffold` writes, for each evidence type, a `sealed interface` in the tool-owned layer (`<basePackage>.domain.models`, rewritten every time; one method per field, `extends` the direct parents, `permits` the direct children and `<Holder>.<Type>Value`), and a skeleton of the hand-written class named after the TypeScript file (`accountEvidence.ts` → `AccountEvidence`, under `code.java.domainMain`, created only when missing): a private constructor, `static final class <Type>Value implements <Type>` with a private constructor, and a factory shell `public static <Type> <type>Of()` that throws `NotImplementedYet`. `<Type>Value` also has `equals`, `hashCode`, and `toString`, as a record would (equal when of the same class and every field is `Objects.equals`; `toString` gives `<Type>[<field>=<value>, …]`; an evidence type with no fields is equal to any instance of the same class). When you add a field, update these three by hand. Write the factory's parameters and body yourself; only that file can make the evidence. Rules are in [rules/java.md](rules/java.md) (rule 12) and [rules/typescript.md](rules/typescript.md) (rule 14), both in Japanese.
- When you add a field, the interface changes and an outdated hand-written class stops compiling. When you add an evidence type, `scaffold` says which `<Type>Value` is missing, with the code to add (including `equals`, `hashCode`, and `toString`, and a line saying `import java.util.Objects;` is needed when it is) (`[missing]`). `check` fails when the hand-written class file doesn't exist.
- **Write in TypeScript only the evidence that Scenes carry** (in the values of backend scenes and in the directive). Evidence that no scene carries (taken only by repository functions) is written by hand in Java, interface and all, when the backend is Java (in a file under `<basePackage>/domain/models` below `code.java.domainMain`, at the top of the file or directly inside a class). If it includes an evidence type the tool generates, name that type in `extends` (`public sealed interface MemberWriteAccess extends MemberReadAccess permits MemberWriteAccessValue {}`) and `scaffold` adds it to the generated `permits` (a nested one as `<OuterClass>.<Name>`, in name order, before `<Type>Value`). Until you run `scaffold` after adding it, `check` fails. With a TypeScript backend, write all evidence with `Evidence<…>`.
- **Where it may not go**: entry values (`<Usecase>Endpoints`), the values of scenes with an entry point (an entry point only checks the shape of incoming values, so it can't make evidence), and the values of frontend scenes and goals (they go to the frontend). The tool stops with `evidence types cannot be placed where values cross the language boundary`, naming the scene and the field. Evidence may go in the values of backend scenes without an entry point, and in the directive.
- Only types written with `Evidence<…>` are evidence types. A mark made with your own `unique symbol` stops `scaffold` ([Troubleshooting](#scaffold-stops-on-a-mark-made-with-your-own-unique-symbol)).

### show, move, label, name, split, merge: inspect and fix diagrams

These commands read only the diagram files (no definitions or code needed). They let an agent find problems in a diagram from the shell and fix them. The fixing commands go through the same functions as the [editor](editor/README.md), so the result is byte-for-byte identical to doing the same thing in the editor. Positions you fix this way carry over when you run `update`.

```bash
robustive show <diagram-file…> [--json] [--max-width <number>]   # Size, symbols, edges, warnings, and hints on how to fix them
robustive move <diagram> <symbol-id> <column>,<row>             # Move a symbol to a cell (its top-left; counted from 0)
robustive label <diagram> <edge-id> <t>                         # Move an edge label along its edge (0.2 to 0.8, in steps of 0.05)
robustive name <diagram> <symbol-id> below|above|left|right     # Which side of the symbol the name goes on
robustive split <diagram> <symbol-id>                           # Split an actor or an ending scene
robustive merge <diagram> <symbol-id>                           # Merge split symbols: all symbols with the same name into the first one
```

- The fixing commands rewrite the diagram file and print `[rewrite]: <diagram>` and the warning count before and after (`[INFO]: warnings: 4 → 0 (4 fewer)`).
- If the change can't be made (it would overlap something, it falls outside the left or top edge of the diagram, the id doesn't exist, or the symbol can't be split), the command writes nothing, prints the reason after `[ERROR]:` (followed by `(file not changed)`), and exits with 1. Usage errors exit with 2.
- After `merge`, the remaining first symbol stays in its current cell. To put it somewhere else, run `move` afterward.
- The edge id for `label` is the edge id shown by `show` (it also works with a `label:` prefix).
- `--max-width` is used for the width warning in `show` and for re-layout after a fix (default 1200).

`show` wraps ids in single quotes so you can paste its output straight into a shell. Ids can contain `->` (`>` is a redirect in the shell), Japanese text, `#`, and spaces, so wrap them in single quotes when you pass them to a command too (write a `'` inside an id as `'\''`).

```console
$ robustive show diagrams/schedule.robustive.svg
diagram: diagrams/schedule.robustive.svg
  use case: schedule (start: alternatives/ユーザは定期の回を元に戻す)
  size: 13 columns × 18 rows (a cell is 64×60 px; cells count from 0, and a symbol takes 2×2 cells from its top-left cell)
  symbols (13): id, kind, cell (column,row), name side, name
    'actor:ユーザ'  actor  0,0  below  "ユーザ"
    'boundary:TaskSchedules'  boundary  1,16  below  "定期タスク"
    …
  edges (12): id, label position t, label
    'actor:ユーザ->boundary:TaskSchedules'  t=0.25  "ユーザは定期の回を元に戻す"
    …
  warnings (4):
    - symbols far from what they connect to (2): … — hint: robustive move 'diagrams/schedule.robustive.svg' 'boundary:TaskSchedules' 3,0 (free cells near what they connect to); to lay everything out again, update --relayout
    …
$ robustive move diagrams/schedule.robustive.svg 'boundary:TaskSchedules' 3,0
[rewrite]: diagrams/schedule.robustive.svg
[INFO]: warnings: 4 → 0 (4 fewer)
$ robustive label diagrams/schedule.robustive.svg 'actor:ユーザ->boundary:TaskSchedules' 0.4
```

(The `show` output lists the diagram, its use case and starting scene, its size in cells (one cell is 64×60 px; cells count from 0, and a symbol occupies 2×2 cells from its top-left cell), the symbols (id, kind, cell, name side, name), the edges (id, label position `t`, label), and the warnings with a suggested fix.)

`--json` prints an array with one entry per diagram.

```json
[
  {
    "file": "diagrams/schedule.robustive.svg",
    "usecase": "schedule",
    "start": "alternatives/ユーザは定期の回を元に戻す",
    "size": [13, 18],
    "cell": [64, 60],
    "nodes": [{ "id": "actor:ユーザ", "kind": "actor", "label": "ユーザ", "at": [0, 0], "name": "below" }],
    "edges": [
      {
        "id": "actor:ユーザ->boundary:TaskSchedules",
        "from": "actor:ユーザ",
        "to": "boundary:TaskSchedules",
        "labels": ["ユーザは定期の回を元に戻す"],
        "basics": false,
        "label": { "id": "label:actor:ユーザ->boundary:TaskSchedules", "t": 0.25 }
      }
    ],
    "warnings": [
      {
        "kind": "far",
        "count": 2,
        "items": ["actor:ユーザ", "boundary:TaskSchedules"],
        "text": "symbols far from what they connect to (2): …",
        "hint": "hint: robustive move 'diagrams/schedule.robustive.svg' 'boundary:TaskSchedules' 3,0 (…)",
        "moves": [{ "id": "boundary:TaskSchedules", "at": [3, 0] }]
      }
    ]
  }
]
```

Only red symbols have `error` (red). Edges to entities have `"entity": true` and can't be moved. The warning `kind` is one of `covered-end` (an edge label hides an arrowhead), `crossing` (edges cross), `name-crossing` (an edge runs through a name), `over-width` (too wide), `far` (a symbol is far from its neighbors; `moves` lists suggested destinations, to be applied in order), and `empty-rows` (rows with no symbols).

### Using it in CI

Keep the diagrams and the index in your repository (the baseline) and run `check` in CI. It fails only on things that got worse (`regressed`). Filled gaps (`resolved`) and changes in the flow (`deviated`) pass and are recorded in the log. You can paste the log into a PR as is.

```bash
robustive check                 # With a config file
robustive check <scenes-file…> --source <folder> --project <tsconfig> --out <diagram-folder>
```

- CI is not a terminal, so there are no colors (`check` never asks questions, even in a terminal).
- To stop PRs that were opened without regenerating the diagrams, run `check --strict` (it fails on anything that is not `unchanged`, or on index differences). Locally, run it without `--strict` (it fails only on `regressed`).
- When `deviated` shows up, commit the diagrams regenerated by `update` in the PR, and paste the difference log that `update` printed to standard output into the PR description (after regenerating, `check` reports `unchanged`, so take the log from `update`'s output).
- To regenerate the diagrams and make the differences the new baseline, run `update` and commit the diagrams and the index (a person reviews them in the PR diff). Red marks and unread scene expressions you keep on purpose don't fail once they are in the baseline (only new ones do). `update` doesn't rewrite `regressed` scenarios, so either fix the implementation or, to let them through on purpose, run `update --accept-regressed`.

## Upgrading from 0.1.0

Existing behaviors, choreographies and tests are never rewritten by `scaffold`, so use cases you already have keep working. What changes is what the tool generates and checks from now on.

- **Run `robustive rules sync` once.** It now also copies the domain rules (`robustive-definitions.md`) and the skill (`.claude/skills/robustive/`), and writes the robustive section of `CLAUDE.md` if the file has the markers. Until then, `check` exits 1 when your config has `rules` (the copies are missing). To scope the domain rules, add `rules.paths.definitions` to the config (for example `["src/domain/**/*.ts", "src/dependencies/**/*.ts"]`).
- **Skeleton imports are relative by default.** If your product imports through path aliases (`@domain/*` and the like), add `code: { imports: "alias" }` to the config to keep the old form.
- **Skeletons assume the base that `init` places.** New skeletons include endpoint shells, the port to the backend, and these shapes:
  - An endpoint function takes `(raw, actor)`, and `WithEndpoints` takes a fourth type argument, `typeof XxxScenario.authorizations`.
  - `handOverToBackend` takes `(entry, scenario)`, and the frontend choreography creates it with `createHandOverToBackend(context.backend)`.
  - A malformed value is refused by throwing `InvalidEntryValues` (returning a goal is also fine).

  If your base differs (for example a `handOverToBackend` that also takes the actor), the type check points at the lines to adjust in a new skeleton, or align your base with the one `init` places.
- **`visualize`, `update` and `scaffold` no longer stop when there are no definitions yet.** They print `[INFO]: no use case definitions yet` and exit 0.
- **Product rules.** The tool's rules now cover what applies to any product (identity and authorization, values from outside, evidence, how diagrams travel in PRs). Keep only what is specific to your product in your own rules file.

## Reading a diagram

| Symbol                               | What it is                                                                                                                                                                                                                                                                                                                                                |
| ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Actor (stick figure)                 | The person who operates the system: the subject of `ユーザは` ("the user …") scenes. Without the `@actor` annotation, it is named `ユーザ` ("user"). The actor of an entry point outside the screens (`<actor>` in `--entry`), the subject of `サービスは` ("the service …") scenes, subjects listed as actors in the config file ([Scene names](#scene-names)), and subjects that aren't in the list (PMO in "PMOは…", "PMO …") are actors too. When the definitions have readable `static authorizations`, the actor is instead the group of actor kinds that may start that scene (`nobody / 会員 / 司書`; [Who may start a use case](#who-may-start-a-use-case-static-authorizations)) |
| Boundary (circle with a vertical line) | A screen: one that receives an actor's operation, or one that shows the result of a goal. Entry points outside the screens (`MCP`, `Timer`, and so on) are boundaries too                                                                                                                                                                              |
| Control (circle with an arrow)       | Scenes whose subject is a frontend, backend, or system subject (`システムは` "the system …", `フロントエンドは`, `バックエンドは`, `backendStartsSession`; [Scene names](#scene-names)), and goal scenes                                                                                                                                                                                                                                                       |
| Entity (circle with a line underneath) | A type marked with `@entity`. It is connected by an edge to the controls that use it                                                                                                                                                                                                                                                                  |

- **Diagrams usually flow from left to right** (the basic course runs horizontally). A diagram with a short basic course and many rows of alternative courses may flow from top to bottom.
- **Green edges are the basic course** (the `basics` sequence). Other edges are black. The edge from the end of the basic course into an unconditional goal is green too.
- No edge is drawn into a `ユーザは` scene following the order of basics. A user's operation always starts from the actor.
- **Red marks errors in the scenario** (scenes that nothing connects to).
  - **A red `呼び出し箇所なし` ("no call site") boundary** is an operation that no screen calls. The code was read with `--source`, but there is no call that starts that `ユーザは` scene and no `@boundary`. The error is that no screen calls it. Without `--source`, this is not an error.
  - **A red symbol and name** is an alternative-course or goal scene with no incoming edge (neither the code nor `@next` says where it comes from).
- **Edge labels**: an edge from an actor to a boundary is labeled with the operation (the name of the `ユーザは…` scene). If a scene is named `◯◯の場合_…` ("in case ◯◯_…"), the edge into that scene is labeled with the condition (`◯◯の場合`, "in case ◯◯"). An edge with a condition label is a branch.
- A goal's control leads to the screen that shows the result. A goal that doesn't change screens leads to `（元の画面）` ("(the original screen)").
- Where edges cross, one of them (the one that is not on the basic course) hops over the other with a small semicircle. Two edges that connect the same two symbols in opposite directions are drawn in parallel, slightly apart.
- Names usually go below their symbols. When an edge would run over a name, the name may go above the symbol or beside it (right or left).

### Layout

- When the basic course has two or more actor operations (`ユーザは…`), **each operation gets its own row** (sample: [examples/diagrams/registerMember.robustive.svg](examples/diagrams/registerMember.robustive.svg)). When the same actor performs operations on two or more rows, there is normally still one actor (sample: [examples/diagrams/reserveSeat.robustive.svg](examples/diagrams/reserveSeat.robustive.svg)). Only when the diagram gets crowded does each row get its own actor (id `actor:<name>#<n>`), so two actors with the same name appear. They are the same person.
- An **ending scene** (a goal, or an alternative-course scene that doesn't go on to another scene) entered from two or more scenes gets **one symbol per incoming scene** (so long edges don't cut across the diagram). Two or more controls with the same name appear, but they are the same scene. Sample: `システムはエラーを通知する` ("the system reports an error") in [examples/diagrams/placeOrder.robustive.svg](examples/diagrams/placeOrder.robustive.svg)
- Which form a symbol takes (merged or split) is stored in the diagram file and kept when the diagram is regenerated. You can switch it in the editor or with `split`/`merge`. `check` accepts either form.
- When edges cross or run over names, the tool also tries a layered layout.

Layout details are in [docs/specifications/layout.md](docs/specifications/layout.md) (Japanese).

### When a diagram is split

When two or more edges without condition labels leave one boundary (when two or more operations start from one screen), you can no longer tell which edge the flow continues along. Such a use case is split into **one diagram per starting operation**.

- The file name is `<usecase>.<starting-scene-name>.robustive.svg`. Samples: `placeOrder.*.robustive.svg` in [examples/app/diagrams/](examples/app/diagrams/)
- When two or more screens start the same operation, they are merged into one boundary (its name lists them separated by ` / `, as in `カート / 品物` ("cart / item")).
- Scenes that no starting operation reaches are collected into `<usecase>.つながりの無いシーン.robustive.svg` ("unconnected scenes"), with a warning.
- When two or more unconditional edges leave a control, the diagram is not split; you get a warning instead.

The detailed rules are in [docs/specifications/split-diagrams.md](docs/specifications/split-diagrams.md) (Japanese).

## Scene names

The tool looks up the subject of each scene name (who does it) in a **subject list** and picks the symbol from it.

| Kind     | Default subjects           | Config field         | In the diagram                                                                                                                                                                                           |
| -------- | -------------------------- | -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Actor    | `ユーザ`, `user`, `サービス`, `service` | `subjects.actors`    | An actor's operation. `ユーザ` and `user` operate from screens. The other subjects (`サービス` and the ones you add) go actor → entry → scene when the entry data covers it; otherwise an edge goes straight from the actor to the scene's control |
| Frontend | `フロントエンド`, `frontend` | `subjects.frontend`  | Control                                                                                                                                                                                                  |
| Backend  | `バックエンド`, `backend`    | `subjects.backend`   | Control                                                                                                                                                                                                  |
| System   | `システム`, `system`       | `subjects.system`    | Control                                                                                                                                                                                                  |

- **A scene name is unique within a scenario** (one Scenes definition), across basics, alternatives, and goals. Scenes with the same name are the same processing, so if the processing differs, give them different names (not a shared "the backend saves the data", but "the backend saves the sales data" and "the backend saves the purchase data"). An alternative scene that rejoins the basic course does so with `@next`, not with a second scene of the same name. A name used in two courses is a definition error: `visualize`, `update`, `check`, and `scaffold` all warn on standard error (`[WARN]: <file>: <definition>: <later course>/<scene>: a scene with the same name is also in <earlier course> (…)`), and `check` exits with 1 even without `--strict`. The diagram is drawn as before, with the scene of the earlier course. With a Java backend, `scaffold` also stops (nothing is written for Java).
- Japanese names start with `<subject>は`; the condition comes before `〜場合_`.
- English names use only ASCII letters, digits, and `_`, in camelCase. The first word is the subject (case-insensitive), and the part before the first `_` is the condition (`userClicksSignInButton`, `credentialsAreValid_backendStartsSession`). The diagram shows them split into words (`User clicks sign in button`, `Credentials are valid`). All-caps words (`ID`, `MCP`) are kept as they are. The actor's name is the subject with its first letter capitalized (`User`), or `@actor` when present.
- When every scene name in a scenario is English, the text the tool writes into the diagram is English too: `No call site` (for `呼び出し箇所なし`) and `(same screen)` (for `（元の画面）`). Symbol ids don't change. The index stays in Japanese.
- A subject that isn't in the list gets a warning, and the diagram is drawn as before (a subject covered by entry data is an actor; otherwise the subject becomes an actor with an edge straight to the control). Add your product's actors (agents and so on) to `subjects` in the config file. `サービス` ("service", such as a scheduled job) is already in the default list.
- `subjects.actors` may also be a table from `static authorizations` keys to names (`actors: { member: "会員", librarian: "司書" }`). The names become the actors' names in the diagram ([Who may start a use case](#who-may-start-a-use-case-static-authorizations)) and are added to the actor subjects, just like a list (you can write `会員は…`). The default subjects (`ユーザ`, `サービス`) aren't tied to any key; a name may be the same as a default subject (`authenticatedUser: "ユーザ"`).
- The subject of a goal scene is on the system side (`フロントエンドは` / `バックエンドは` / `システムは`; in English, `frontend…` / `backend…` / `system…`). A goal scene whose subject is an actor (`サービスは…`, `ユーザは…`, an actor you added, `serviceCancelsOrder`) gets a warning, once per scene. The diagram is the same as before (a control), and `check` doesn't fail on it. `サービス` (service) is an actor that starts things, for example from a timer; work done inside the system is written as `バックエンドは…` (backend).
- **`architecture` in the config decides how system scenes name their subject.** In a `"client-server"` product, system scenes say which side runs them: `フロントエンドは…` / `バックエンドは…` (`frontend…` / `backend…` in English); `システムは…` and subjects added in `subjects.system` are errors. In a `"standalone"` product (the default), they say `システムは…` (`system…`; you can add others such as `アプリ` in `subjects.system`); `フロントエンドは…` / `バックエンドは…` and subjects added in `subjects.frontend` / `backend` are errors. Actor subjects are fine in both. `visualize`, `update`, `check`, and `scaffold` all warn about a scene that doesn't match on standard error whenever they read the definitions (each warning is printed once). If there is even one, `check` exits with 1, even without `--strict` (it isn't counted among the differences; at the end it says `[ERROR]: some scenes have a subject that does not match the architecture in the config (<count>; see the warnings above)` and how to fix it). The diagrams and the skeletons are made as before. Without a config file (arguments only), this isn't checked. With a Java backend, write `architecture: "client-server"` (missing or `"standalone"` is a config error (2)).
- English sample: [examples/app-en/](examples/app-en/) (diagram in [examples/app-en/diagrams/](examples/app-en/diagrams/)).

## What it reads from your code

The tool only reads your code; it never runs it. How to write code so the tool can read it (the coding rules) is in [rules/typescript.md](rules/typescript.md) (Japanese). Details on how code is read are in [docs/specifications/reading-code.md](docs/specifications/reading-code.md) (Japanese).

- **Behavior: how scenes connect**: in the table of handlers keyed by scene name (`[B.X]: () => …`), the tool picks up `scenario.(basics|alternatives|goals).Y(…)` inside each handler and draws an edge "from X to Y". It also follows functions in the same file. For connections it can't pick up (such as inside a function in another file), rewrite the code into a readable form (create the scene inside that behavior's handler). These edges are added to the ones from the `@next` annotation. `@next` doesn't clear the warning about unread scene expressions.

  ```ts
  const { basics: B } = R.account.signIn.keys
  export const behavior = {
    [B.ユーザはサインインボタンを押す]: () => scenario.just(scenario.basics.システムは資格を確かめる())
  }
  ```

  (`ユーザはサインインボタンを押す`: "the user presses the sign-in button"; `システムは資格を確かめる`: "the system verifies the credentials".)

- **Screen code: the boundary that receives an operation**: a file that calls `trigger(R.<domain>.<usecase>.<course>.<scene>(…))` is the boundary that receives that operation (in `.ts` and `.tsx` files, and inside `<script>` in `.vue` files). With `--project`, the tool reads the screen list (default `Views`) and uses the names from `Boundaries`.

  ```ts
  export const Boundaries = {
    signIn: { name: "サインイン", path: "/sign-in" },
    cart: { name: "カート", path: "/cart" }
  } as const

  export const Views = defineViews(Boundaries, {
    signIn: { component: SignIn },
    cart: { component: () => import("./CartPage") }
  })
  ```

- **Goals handlers: the screen a goal leads to**: the tool reads `navigateTo(…)` inside the handler for each goal key (`[G.X]`).

  | Goals handler                                                         | Boundary placed after the goal                         |
  | --------------------------------------------------------------------- | ------------------------------------------------------ |
  | The argument of `navigateTo(…)` is a value with `name` (a `Boundaries` entry) | That `name` (the value is followed with `--project`) |
  | The argument of `navigateTo(…)` is anything else (a path string, a constant)  | The argument's text, used as the name as is          |
  | `navigateTo` is not called                                             | `（元の画面）` ("(the original screen)")                 |
  | The goal has the annotation `@boundary <name>`                         | That name, which takes priority over all of the above |

Only calls where `<usecase>` in `R.<domain>.<usecase>` matches the name of the Scenes definition (`signIn` for `SignInScenes`) are used.

### Java behaviors: how backend scenes connect

When `code.backend` is `"java"`, the tool also reads the `.java` files under `code.java.implementationMain` (the hand-written layer) and **adds** the edges it finds to the edges read from TypeScript (the same edge appears once). Frontend scenes, screens, and where goals lead are still read from TypeScript. With a TypeScript backend (the default), no Java is read and the output doesn't change. The reader is a small lexical reader written for this tool (no extra dependency): it never compiles or runs Java, and it skips comments and string literals. How to write Java so the tool can read it is in [rules/java.md](rules/java.md) (Japanese); the details are in [docs/specifications/reading-java.md](docs/specifications/reading-java.md) (Japanese).

| What the tool reads | In Java |
| --- | --- |
| The use case | `class <Usecase>Behavior` (it extends nothing; the parent class, if any, is not a clue) |
| The handler key (`[B.X]`) | A method named after a scene of basics or alternatives, inside the inline class of one of the three fields: `scenes` (`new Scenes() {…}`), `endpoints` (`new Endpoints() {…}`), `unauthorized` (`new Unauthorized() {…}`). The fields are not split by course; the course is looked up by the scene name in the definition. Methods in `endpoints` (entry points) and `unauthorized` (where a refused actor goes) are read as handlers of that scene too, as in TypeScript. The old shape (fields `basics` / `alternatives`, `new Endpoints(new Endpoints.Basics() {…})`) is not read: each such field gets a warning to rewrite it into `scenes` |
| The next scene | `new <Usecase>.<course>.<scene>(` inside it (course: `Basics`, `Alternatives`, or `Goals`; a prefix such as `R.Lending.` or a package is fine) |
| Functions in the same file | Methods of the behavior class and other methods of the same inline class, followed when their name appears (calls, `this::name`, `<Usecase>Behavior::name`) |

```java
public final Scenes scenes =
    new Scenes() {
      @Override
      public Context<BorrowBook, ResponseDirective> バックエンドは貸し出しを記録する(BookId bookId) {
        MemberReadAccess member = MemberEvidence.memberReadAccessOf(actor).orElseThrow();
        Availability availability = deps.shelf().availabilityOf(bookId);
        if (availability instanceof Availability.onShelf) {
          Loan loan = deps.loans().lend(bookId, member.memberId());
          return just(new BorrowBook.Goals.フロントエンドは貸し出しを表示する(loan));
        }
        return just(
            new BorrowBook.Alternatives.貸し出し中の場合_バックエンドは予約を受け付ける(
                bookId, member, availability));
      }
    };
```

(`バックエンドは貸し出しを記録する`: "the backend records the loan". Both returns become edges; the tool doesn't follow the flow.)

Java code it can't read is reported in the same list of unread scene expressions as TypeScript, and goes into the index's warning baseline that `check` compares against: a scene created without the use case and course names (`new <scene>(`, `new Goals.<scene>(`, or the old `new <Usecase>.<scene>(`: an imported nested record or course type), a scene created outside the behavior class (a helper class, or a hand-written parent class), a scene created in a field other than a scene handler (another field, or a lambda in one of the three fields outside the inline classes, or anything inside the old per-course fields), and a scene created somewhere in the behavior class that no scene handler reaches (such as the constructor or an unused method).

### Entry points outside the screens (--entry)

Use cases can also start from places other than screens (an agent calls an MCP tool, a scheduled job runs). That code has no `trigger(…)`, so you tell the tool which code is which entry point with `--entry "<boundary>=<actor>:<file-or-folder>"` (or `entries` in the config file).

```bash
--entry "MCP=エージェント:src/agent/tools.ts" --entry "Timer=サービス:src/jobs"
```

The entry point's code holds the scene it enters as data. The tool reads objects that have `usecase` and `scene` properties (`course` and `domain` are optional).

```ts
const FIX_STOCK = { domain: "shop", usecase: "restock", course: "alternatives", scene: "エージェントは在庫の数を直す" }
```

(`エージェントは在庫の数を直す`: "the agent corrects the stock count".)

- In the diagram, this becomes **actor → entry boundary → entered scene**. A scene with an entry point is not marked `呼び出し箇所なし` ("no call site") and is not treated as a scene with no incoming edge (red).
- For a scene whose subject is an actor other than `ユーザ` (`サービス`, or a subject added in the config file) or a subject that isn't in the list (such as `PMOは会話に返事をする`, "the PMO replies to the conversation"), if the entry data doesn't cover it, the subject becomes an actor, and an edge goes straight from that actor to the control.
- Calls that come in over HTTP (a screen calls them with `fetch`) are not read. Write `@boundary` in the definition.
- Samples: `restock.*.robustive.svg` in [examples/app/diagrams/](examples/app/diagrams/) (the code is in [examples/app/src/agent/tools.ts](examples/app/src/agent/tools.ts) and [examples/app/src/jobs/restockJob.ts](examples/app/src/jobs/restockJob.ts))

## Annotations

Write these in the JSDoc of the Scenes definition (above the scene's entry; `@entity` goes on a type declaration or on a field inside the type argument of `withValues`). Apart from `@next`, each one fills in something the tool can't read automatically. `@next` is the source of truth for branches (which scene comes after which): the definitions alone are enough to draw the whole diagram, before any code is written.

| Tag               | Where                                         | Meaning                                                                                                                                        |
| ----------------- | --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `@actor <name>`   | `ユーザは` scenes, and scenes whose subject is an actor added in `subjects` | The actor who performs this operation. Not used in definitions with `static authorizations` (the actor comes from its keys; writing it gives a warning) |
| `@boundary <name>` | `ユーザは` scenes, goal scenes                 | The boundary that receives this operation. On a goal, the screen it leads to. Takes priority over names read from the code                      |
| `@next <scene>`   | Basic-course and alternative-course scenes    | The scene that comes after this one (write as many as you need, in order). Within the basic course, scenes follow one another in the order written, without it. Use `@next` for the extra destinations (branches) and for scenes with no fixed next scene (the end of the basic course, alternative courses) |
| `@entity [name]`  | Type declarations, scene parameters           | Marks an entity. Without a name, the type name is used (on a parameter, the parameter name)                                                    |

```ts
export const PlaceOrderScenes = {
  basics: {
    /** @boundary カートの画面 */
    ユーザは注文ボタンを押す: withValues<{ cartId: string }>(),
    /** @next 在庫がない場合_システムは入荷待ちを案内する */
    システムは在庫を確かめる: withValues<{
      /** @entity 在庫 */
      stock: { itemId: string; count: number }[]
    }>()
  },
  alternatives: {
    在庫がない場合_システムは入荷待ちを案内する: empty
  },
  goals: { … }
} satisfies Scenes
export type PlaceOrderScenes = typeof PlaceOrderScenes
```

(`カートの画面`: "cart screen"; `ユーザは注文ボタンを押す`: "the user presses the order button"; `システムは在庫を確かめる`: "the system checks the stock"; `在庫`: "stock"; `在庫がない場合_システムは入荷待ちを案内する`: "if out of stock_the system tells the user to wait for restocking".)

- Scene names in `@next` are looked up by name across courses. Writing the same destination twice counts once. The condition label on the edge comes from the destination scene's name (`〜の場合_`), as before.
- The edges in the diagram are the basic-course order, `@next`, and the edges read from the behaviors, added together (overlapping edges become one).
- `@next` can't be written on goal scenes (the tool warns and ignores it).
- `@from` (the annotation that named the source on the destination scene) has been retired. If you write it, the tool warns and draws no edge. Write `@next` on the source scene instead.
- Three things are errors in the definitions: `@next` pointing to a scene that doesn't exist, `@next` on a goal scene, and `@from`. `visualize`, `update`, `check`, and `scaffold` all warn about them on standard error whenever they read the definitions (even when the diagrams don't change or aren't regenerated; each warning is printed once). If there is even one, `check` exits with 1, even without `--strict` (it isn't counted as `regressed`; a separate line says `[ERROR]: the definitions have @next errors (<count>; see the warnings above)`). The exit codes of the other commands don't change. A scene name used in two courses is a definition error too, reported the same way ([Scene names](#scene-names)); `check` says it on its own line, `[ERROR]: the definitions have scenes with the same name (<count>; see the warnings above)`, with how to fix it (give the scenes different names).
- The definitions are the source of truth for branches. For each scene, `check` compares the next scenes in the definitions (the next one in the basic-course order, and `@next`, leaving out erroneous `@next`) with the next scenes in the code (read from the `return`s of that scene's handler; if the backend is Java, the Java behavior's edges are added in; with two or more environments, the code of all environments is added together). It reports each disagreement on standard error, by use case and then by scene: `[ERROR]: <use case>: <course>/<scene>: the code does not go to the next scene "<name>" in the definition` (in the definitions but not in the code) and `[ERROR]: <use case>: <course>/<scene>: the code goes to the next scene "<name>", which is not in the definition (write @next in the definition, or fix the code)` (in the code but not in the definitions). If there is even one, `check` exits with 1, even without `--strict` (it isn't counted as `regressed`; at the end it says `[ERROR]: the definitions and the code disagree on next scenes (<count>)` and how to fix it). Nothing is reported for a use case with no behavior, a scene with no handler (no edge read from its `return`s), a scene that is still a stub (it has at least one `NotImplementedYet` mark), the "code doesn't go" kind in a use case with unread expressions, or the next one in the basic-course order when it is a `ユーザは` scene (a scene whose subject is an actor). `visualize`, `update`, and `scaffold` don't report it. The diagram's edges are still drawn as the sum, as before.

To read `@entity` on a type declaration (`/** @entity アカウント */ export type AccountRecord = { … }`), you need `--project`. If a parameter's type is an array, `| null`, or a nested container, the mark on the inner type is still picked up.


### Who may start a use case (static authorizations)

Since Robustive-ts 1.5.0, who may start a use case, and from which scene, is written in the `static authorizations` of the class that extends `Scenario` (keys are actor kinds; values list, by course, the scenes that kind may start from — the scenes a screen starts as well as the scenes the backend receives from outside; a kind can't start from a scene it doesn't list). Every `Scenario` needs it (without it, the library refuses at both type-check time and run time). Write it as an object literal, directly in the class.

```ts
export class BorrowBookScenario extends Scenario<BorrowBookScenes, ResponseDirective> {
  static readonly scenes = BorrowBookScenes
  static readonly authorizations = {
    member: { basics: ["ユーザは本を借りる", "バックエンドは貸し出しを記録する"] }
  } satisfies Authorizations<BorrowBookScenes, ActorKind>
}
```

(`ユーザは本を借りる`: "the user borrows a book"; `バックエンドは貸し出しを記録する`: "the backend records the loan".)

- The tool looks at each class in a definition file that has `static scenes = <that Scenes name>` (with or without `readonly`). If that class has no `static authorizations`, it is an error in the definitions. Definitions without such a class (a file with only the Scenes table) are not checked.
- The tool also reads the contents. When the value is an object literal (`as const`, `satisfies …`, and parentheses are stripped), it reads, for each actor-kind key (an identifier or a string), the scene names in the `basics` and `alternatives` lists (string literals, `<identifier>.<name>`, `<identifier>["<name>"]`). Names that aren't in that Scenes are skipped silently (the type check catches them). For a form it can't read (spread `...`, computed keys, a value passed by identifier, a function call, a getter, and so on), it warns `[WARN]: <definition file>: <class name>: cannot read static authorizations (write them directly as an object literal)` (each warning is printed once) and treats the contents as empty. `check` doesn't fail on this warning. The contents are used for the actors in the diagram (below) and for the comments on where a refused start goes in the `scaffold` behavior skeleton ([scaffold](#scaffold-create-code-skeletons)).
- **The actors in the diagram come from the keys.** Where the diagram shows an actor (a scene operated from a screen, a scene with an entry point, a scene whose subject is an actor), the actor is the group of keys whose list has that scene (in the order written): one symbol named with the keys' names joined by ` / ` (`nobody / 会員 / 司書`), with the id `actor:<key>+<key>…` (`actor:nobody+member+librarian`; from the keys, so renaming keeps positions). The same group is one symbol, and the split form per row (`#<n>`) works as before. The name of each key comes from the `subjects.actors` table in the config; a key not in the table is shown as it is (`nobody`). The subject (`ユーザは`), `@actor`, and the actor name of an entry point are not used for the actor; the subject still tells a screen operation from system processing, and nothing is said when it doesn't match the keys. Scenes in a list that don't show an actor (scenes the backend receives) get nothing extra. Definitions without `static authorizations`, or whose contents can't be read, are drawn as before.
- **A scene that no one may start is an error in the definitions**: a scene that shows an actor but is in no key's list. Every command warns `[WARN]: <file>: <definition>: <course>/<scene>: an actor starts this scene, but it is in no list of static authorizations (nobody can start it)`, and `check` exits with 1 even without `--strict`, saying `[ERROR]: the definitions have scenes nobody can start (<count>; see the warnings above)`. The diagram shows that scene with the actor as before (subject, entry point name).
  - **But a scene with no call site either is only a warning** (a scene whose definition is written before its screen is made). This is a scene operated from a screen where no call that starts it is read (the diagram shows its boundary as the red “呼び出し箇所なし”, “no call site”) and that has no entry point. The tool warns `[WARN]: <file>: <definition>: <course>/<scene>: in no list of static authorizations (nothing calls it either; add it to a list when you build the screen)`, and `check` doesn't fail on it (not even with `--strict`; it isn't counted in the closing `[ERROR]:` line). The diagram stays as before, with the red “no call site”. Runs that don't read the code (without `--source`, including `scaffold`) show no “no call site” in the diagram, so the scene stays an error there. A scene that has a call site but is in no list, a scene with an entry point, and a scene whose subject is an actor (`サービスは…`) are errors.
- `@actor` in definitions with `static authorizations` gives `[WARN]: …: <course>/<scene>: @actor is not used in a definition with static authorizations (actors come from the authorizations keys)`. `check` doesn't fail on it.
- When an existing diagram is remade, the new actor takes the position of the actor it would have had before (from the subject, `@actor`, or the entry point name, including the `#<n>` split form), and the positions of the labels on its edges. When two new actors point to the same old one, only the first takes it. `check` reports the change of the actor and its edges as differences; run `update` once.
- It is handled like the `@next` errors: `visualize`, `update`, `check`, and `scaffold` all warn on standard error whenever they read the definitions, one line per class (each warning is printed once): `[WARN]: <definition file>: <class name>: no static authorizations (write who can start it on the Scenario class; Robustive-ts 1.5.0)`. If there is even one, `check` exits with 1, even without `--strict`, and says `[ERROR]: some Scenario classes have no static authorizations (<count>; see the warnings above)` on its own line, separate from the `@next` errors. The exit codes of the other commands (including `scaffold`) don't change.
- The tool never edits the definitions to add it.

#### Before and after signing in (`signsInAs`)

Who is "not signed in", and which kind they become on signing in, is written in the `subjects.actors` table of the config. A value in the table may be an object (`{ name, signsInAs }`) as well as a name (a string).

```ts
subjects: {
  actors: {
    nobody: { name: "Guest", signsInAs: "authenticatedUser" },
    authenticatedUser: "User",
    signedOutUser: { name: "B guest", signsInAs: ["signedInUser"] },
    signedInUser: "B user"
  }
}
```

- `name` means the same as a string value (the diagram name, a subject). `signsInAs` is one key of the table or a list of keys (optional). Any other field is an error.
- **A kind with `signsInAs` is someone not signed in.** The value is the kind that person becomes on signing in.
- **If no value in the table has `signsInAs`**, and the table has both `nobody` and `authenticatedUser`, `nobody` is read as becoming `authenticatedUser` (the behavior so far; existing configs need no change). If either is missing, or `subjects.actors` is not a table, no one is "not signed in".
- Errors (config errors, 2): a target of `signsInAs` that is not a key of the table, a kind pointing to itself, a target that has `signsInAs` too, and an empty list.
- The config that `init` writes uses `nobody: { name: "Guest", signsInAs: "authenticatedUser" }`.

**401 and 403**: when someone not signed in is refused by kind, the answer is 401. If the refused scene has a goal to go to (the behavior's `unauthorized`), it ends with that goal (the Java Usecase API answers 401 with the goal as the body). Refusing any other kind is 403. The keys of the goal table (`unauthorized`) are exactly the scenes that some kind after signing in (every target of `signsInAs`) may start.

**What the tool hands out**:

- TypeScript: the generated file `signIn.generated.ts` (in the same folder as the use case table `requirements.generated.ts`; in the split layout, the contract). `scaffold` regenerates it every time, `init` places it too, and `check` looks at whether it is out of date only when the file exists (the same as the [registration tables](#registration-tables)).

  ```ts
  /** The kinds of people not signed in → the kinds they become on signing in (signsInAs in subjects.actors of the config) */
  export const signIn = {
    nobody: ["authenticatedUser"],
    signedOutUser: ["signedInUser"]
  } as const
  ```

  With no one not signed in, it is `export const signIn = {} as const`.
- Java: `public boolean unauthenticated()` on the generated `ActorKind` (`true` for a kind with `signsInAs`).

The base that `init` newly places (`isUnauthenticated` in the actors file, `unauthorized` in `scenarioDelegate.ts`, `actorRefusalOf` in `endpoints.ts`, the type `UnauthorizedGoals`, and Java's `ActorRefusal`) reads them.

**Moving a base that is already placed to the new form**: the base is the product's own files, so the tool doesn't rewrite them. The old base keeps working as before, with `nobody` and `authenticatedUser` fixed by name (running `scaffold` creates `signIn.generated.ts` and adds `unauthenticated()` to `ActorKind`, but nothing changes while nobody reads them). If you have a kind not signed in other than `nobody`, change these four places by hand (five with Java).

1. In the actors file (`src/domain/actors/index.ts`), add `isUnauthenticated` (you may keep `isNobody`).

   ```ts
   // After (add)
   import { signIn } from "../usecases/signIn.generated"

   export const isUnauthenticated = (actor: Actor): boolean =>
     Object.prototype.hasOwnProperty.call(signIn, actor.kind)
   ```

2. `unauthorized` in `src/implementation/shared/scenarioDelegate.ts`:

   ```ts
   // Before
   if (!isNobody(actor as unknown as Actor)) return undefined
   // After (the import too: isNobody → isUnauthenticated)
   if (!isUnauthenticated(actor as unknown as Actor)) return undefined
   ```

3. `actorRefusalOf` in `src/implementation/shared/endpoints.ts`:

   ```ts
   // Before
   return isNobody(actor)
   // After
   return isUnauthenticated(actor)
   ```

4. Make the keys of the type `UnauthorizedGoals` (in `scenarioDelegate.ts`) the scenes the targets of `signIn` may start:

   ```ts
   // Before
   type AuthenticatedEntries<T, C extends "basics" | "alternatives"> = T extends {
     readonly authenticatedUser: { readonly [P in C]: readonly (infer N)[] }
   }
     ? N
     : never
   // After
   import type { signIn } from "../../domain/usecases/signIn.generated"

   type SignedInKind = (typeof signIn)[keyof typeof signIn][number]

   type AuthenticatedEntries<T, C extends "basics" | "alternatives"> = {
     [K in keyof T]: K extends SignedInKind
       ? T[K] extends { readonly [P in C]: readonly (infer N)[] }
         ? N
         : never
       : never
   }[keyof T]
   ```

5. Java (with a Java backend): `of` in `implementation/src/main/java/<base>/implementation/shared/ActorRefusal.java`:

   ```java
   // Before
   return actor.kind().name().equals("nobody") ? unauthorized : forbidden;
   // After (add import <base>.domain.actors.ActorKind;)
   return actor.kind() instanceof ActorKind kind && kind.unauthenticated()
       ? unauthorized
       : forbidden;
   ```

   If the `unauthorized` field of a hand-written behavior (or the comment in a skeleton written by an earlier version of the tool) branches on `actor.kind() == ActorKind.nobody`, change it to `actor.kind() instanceof ActorKind kind && kind.unauthenticated()` (`ActorKind` has `unauthenticated()` once you run `scaffold`; `actor.kind()` is the runtime's `Enum<?>`, so take it with `instanceof`).

The details are in section 7 of [docs/specifications/authorizations.md](docs/specifications/authorizations.md).

## Fixing positions by hand

In `<metadata id="robustive-d">` at the top of the diagram file, the data is stored one element per line, ordered by id.

```text
{"format":1,"usecase":"saveNote","cell":[64,60],"size":[11,4]}
{"id":"actor:ユーザ","kind":"actor","at":[0,2],"label":"ユーザ"}
{"id":"actor:ユーザ-&gt;boundary:メモの画面","kind":"edge","from":"actor:ユーザ","to":"boundary:メモの画面","basics":true,"labels":["ユーザは保存ボタンを押す"]}
{"id":"boundary:メモの画面","kind":"boundary","at":[3,2],"label":"メモの画面"}
{"id":"entity:メモ@basics/システムはメモを保存する","kind":"entity","at":[5,0],"label":"メモ","for":["control:basics/システムはメモを保存する"],"name":"above"}
{"id":"label:actor:ユーザ-&gt;boundary:メモの画面","kind":"label","t":0.5}
```

A symbol line has a cell (`at`) and a name (`label`). Error symbols drawn in red have `"error":true`. The id of the boundary for an operation that no screen calls is `boundary:呼び出し箇所なし@<course>/<scene-key>`. An edge line (`"kind":"edge"`) has its source and target, whether it is on the basic course (`basics`), and its edge labels (`labels`). Edges to entities have no line of their own, because they can be derived from the entity's `for`. `size` on the first line is the diagram size (number of cell columns and rows). Names and edges come from the definitions; they are stored so the editor can redraw the diagram from the diagram file alone (if you change them, `update` rewrites them from the definitions).

In the [editor](editor/README.md) (a VS Code extension), you can drag symbols, edge labels, and names (symbols from cell to cell, edge labels along their edge, names to above, below, left, or right of the symbol). You can also use the [commands to inspect and fix diagrams](#show-move-label-name-split-merge-inspect-and-fix-diagrams), or edit the text directly. These are the values you can change by hand. After changing them, run `update` with the same arguments; the drawing is redrawn to match the data.

| Value  | Meaning                                                                                                                                                                                   |
| ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `at`   | The symbol's cell (column, row). A symbol occupies 2 × 2 cells                                                                                                                            |
| `name` | `"above"` to put the name above the symbol, `"right"` or `"left"` to put it to the side. Omitted when the name is below                                                                    |
| `t`    | Position of the edge label, as a fraction of the way from the source symbol to the target symbol (0 to 1; the editor uses the CLI's range of 0.2 to 0.8, in steps of 0.05). The label moves along the edge |

- When regenerating, positions (`at`, `name`, `t`, and the entity grouping `for`) carry over for anything with the same id. They are never moved, even if they score badly.
- Only scenes and edges newly added to the definitions are placed, in free space near the symbols they connect to, without moving existing symbols. A renamed symbol (for example, when a red `呼び出し箇所なし` boundary turns into a screen boundary) takes over the position of the old one.
- This also works when you rename several scenes at once (for example, neighbors that are both renamed). Starting from the symbols already matched, the tool follows the edges and matches an old symbol to a new one only when exactly one pair fits (same kind, same course, same matched neighbors with the same edge direction and the same basic-course flag). The name side, the label positions, and the entity grouping carry over too. When the starting scene of a split diagram is renamed, the file name changes; if exactly one diagram of the use case disappears and exactly one is new, the new one takes over the positions of the old one. `update` reports each match on standard error, one line each: `[INFO]: treated as a rename: <diagram file>: <old id> → <new id>`, and `[INFO]: treated as a rename: <old diagram file> → <new diagram file>` for a renamed file. `check` does not report them. If the new diagram is not written (for example, overlaps remain, or you answer no at the prompt), the old diagram file is not deleted either, so your fixed positions are kept.
- The one exception: when placing a new symbol leaves an edge with a label too short for the label to fit anywhere along it, the two ends of that edge are moved apart by one column (or row) at a time. Every symbol from that point to the right (or below) shifts together, existing ones included. Their order relative to each other, the name sides, and the label positions are kept, and nothing shifts left or up. You get the notice `線の文字の置き場が無いので、間をあけた: label:<edge id>` ("no room for the edge label, so the gap was widened").
- If overlaps (what `check` reports as an error) still remain, `update` does not write that diagram; it reports an error and exits with 1. Run `update` with `--relayout`, or move symbols with `robustive move`.
- If nothing changed, the output doesn't change by a single byte.
- If a position you fixed overlaps something else, only that item is laid out again, with a warning.
- To lay everything out again, run `update` with `--relayout`.
- A file with a different data format version (`format`) is laid out again without carrying positions over, and you get a one-line notice.

Details on carrying positions over (how replaced symbols are matched, where new symbols go, and how to switch between the merged and split forms by editing the text) are in [docs/specifications/layout.md](docs/specifications/layout.md) (Japanese).

## Reading warnings

Messages go to standard error, sorted by the word at the start of each line.

| Prefix    | Meaning                                                                                                                                               |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `[ERROR]:` | A diagram can't be made, or the reason `check` fails (overlaps, an unreadable diagram, a `@next` error in the definitions, a `Scenario` class without `static authorizations`, a scene no one may start, the definitions and the code disagreeing on the next scene, a subject that doesn't match `architecture`). The exit code is 1 (2 for argument errors)              |
| `[WARN]:` | The diagram was made, but something needs your attention                                                                                     |
| `[INFO]:` | Something was laid out again. The index is missing or differs from the current diagrams (`check`)                                           |
| `[HINT]:` | How to fix things when `check` fails (`check` also prints how to regenerate the diagrams at the end of its standard output)              |

Lines about files use the same labels as `scaffold`: `[gen]` written, `[delete]` deleted, `[rewrite]` rewritten by a fixing command (`move` and the others), `[exists]` unchanged (`rules sync`), `[ok]` matches (`rules check`, and the Java check in `check`), and `[skip]` skipped (`scaffold`, a Scenes file with no domain).

Common warnings:

| Warning | What is happening | What to do |
| --- | --- | --- |
| `no incoming edge (neither in the code nor by @next), so it is placed without edges` | The tool can't tell where an alternative-course or goal `ユーザは` scene comes from (these are not marked red) | Write `@next` on the source scene, or write a handler in the behavior |
| `the @next scene "…" is not found` | No scene with the name written in `@next` exists in the definitions. Every command prints it, and `check` fails | Fix the name |
| `@next cannot be written on a goals scene` | `@next` was written on a goal scene (it is ignored). Every command prints it, and `check` fails | Remove it |
| `@from is no longer supported (write @next … on the source scene "…")` | The retired `@from` annotation was written (no edge is drawn). Every command prints it, and `check` fails | Write `@next` on the source scene and remove `@from` |
| `…: no static authorizations (write who can start it on the Scenario class; Robustive-ts 1.5.0)` | The `Scenario` class has no `static authorizations` (who may start the use case). Every command prints it, and `check` fails | Write `static readonly authorizations = { … }` in the class ([Who may start a use case](#who-may-start-a-use-case-static-authorizations)) |
| `…: an actor starts this scene, but it is in no list of static authorizations (nobody can start it)` | A scene that shows an actor in the diagram is in no list of `static authorizations`. Every command prints it, and `check` fails | Add the scene to the list of each actor kind that may start it ([Who may start a use case](#who-may-start-a-use-case-static-authorizations)) |
| `…: in no list of static authorizations (nothing calls it either; add it to a list when you build the screen)` | A scene operated from a screen is in no list, but no call or entry point starts it (the diagram shows the red “no call site”). `check` doesn't fail | When you make the screen, add the scene to the list of each actor kind that may start it |
| `…: @actor is not used in a definition with static authorizations (actors come from the authorizations keys)` | The definitions have `static authorizations`, so the actor comes from its keys. `check` doesn't fail | Remove `@actor`. Name the keys with the `subjects.actors` table in the config |
| `[ERROR]: …: the code does not go to the next scene "…" in the definition` | The scene's handler doesn't return the next scene in the definitions (the next one in the basic-course order, or `@next`). `check` reports it and fails | Make the code match the definitions. To change the scenario, fix `@next` in the definitions and review the diagram again |
| `[ERROR]: …: the code goes to the next scene "…", which is not in the definition (write @next in the definition, or fix the code)` | The scene's handler returns a next scene that isn't in the definitions. `check` reports it and fails | Fix the code, or write `@next` in the definitions and review the diagram again |
| `no scene "…" in … of …` | A call or handler key in the code refers to a scene that is not in the definitions | Fix the definitions or the code |
| `cannot read the use case scene from the trigger argument` | The argument of the starting call is not of the form `R.<domain>.<usecase>.<course>.<scene>(…)`, not a function in the same file that returns a scene, and not a pass-through of a function parameter | Match the form, or add `@boundary` |
| `cannot tell the use case from the trigger argument` | The argument creates a scene (`….<course>.<scene>(…)`), but the use case can't be read (`G[kind].…`, a property missing from an object alias, and so on) | Use `R.<domain>.<usecase>` or an alias of it |
| `cannot tell the use case (X.y) of the trigger argument` | In `X.y.<course>.<scene>(…)`, `X` is a variable in this file (neither a domain alias `const X = R.<domain>` nor an object alias), and `y` is not in the definitions | Use `R.<domain>.<usecase>` or an alias of it |
| `… of … has two or more destinations; using the first, "…"` | One goal handler calls `navigateTo` two or more times | If that's wrong, add `@boundary` |
| `the screen list "Views" is not found in --source; …` | `--project` is given, but the screen list can't be read. Boundaries are named after files | Include the file with the list in `--source`, or pass its name with `--views` |
| `N edges with no condition leave …` | Two or more edges that are not branches leave one control | Check the definitions (are separate operations lined up in the basic course?) or how the code is read |
| `scenes not reachable from any start (…) were put together in …` | Some scenes don't belong to any of the split diagrams | Add incoming edges with `@next` or in the code |
| `symbols far from what they connect to` | The distance from a symbol to its nearest neighbor (horizontal plus vertical, with the symbol width of 2 cells as 1) is 5 or more. This happens, for example, when positions carried over and a new symbol landed far away. Reported by `check`, `show`, and `update` when positions carry over | Run the suggested `move` (a cell near the neighbor that has been verified as free). To lay everything out again, `update --relayout` |
| `runs of rows with no symbols inside the diagram` | Three or more rows with no symbols sit between rows that have symbols | `move` the lower symbols up (moving the far symbol often clears this) |
| `diagram width (…) exceeds the limit (…)` | The symbols and edge labels didn't fit within the limit | Raise `--max-width`, or leave it |
| `@entity on the argument "…" is not shown, because the scene is not a control` | A parameter of a `ユーザは` scene (or of a scene with a subject that is entered from an entry point) has `@entity` | Connect entities only to controls |
| `no scene "…" in … (entry …)` | The data in `--entry` code points to a scene that is not in the definitions, or to the wrong course | Fix the data or the definitions |
| `cannot read the scene of the entry (…) of …` | The `scene` in the data in `--entry` code is neither a string nor a value from the key table | Use a string or `R.<domain>.<usecase>.keys.<course>.<key>` |
| `no subject (a leading "◯◯は" such as "ユーザは" or "システムは"), so it is shown as a control` | The scene name has no subject (`は`) | Put a subject in the name |
| `the subject "…" is not in the list; add it to subjects in the config` | The subject of a scene name is not in the subject list ([Scene names](#scene-names)). Shown once per subject, with the first scene that uses it | Add it to `subjects` in the config file, or fix a typo in the name |
| `the subject of a goals scene is an actor (…); change it to "バックエンドは" or "フロントエンドは"` (with `architecture: "standalone"` in the config, `…; change it to "システムは"`) | The subject of a goal scene is an actor (`サービスは…`, `ユーザは…`, an actor added in `subjects`, `serviceCancelsOrder`). Shown once per scene. The suggested subject follows `architecture` in the config (`システムは` for `"standalone"`, including when it isn't written; `バックエンドは` / `フロントエンドは` for `"client-server"` and when no config file is used). The diagram shows it as a control as before, and `check` doesn't fail | Rename the scene with a system-side subject: `バックエンドは…` (`backend…`) or `フロントエンドは…` (`frontend…`); in a standalone product, `システムは…` (`system…`) |
| `the subject "…" cannot be used in a product whose architecture is client-server (change it to "フロントエンドは…" or "バックエンドは…")` | `architecture` in the config is `"client-server"`, but the scene's subject is the system (`システムは…`, or a subject added in `subjects.system`). Every command prints it, and `check` fails (only when a config file is used) | Say which side runs it (`フロントエンドは…` / `バックエンドは…`) |
| `the subject "…" cannot be used in a product whose architecture is standalone (write architecture: "client-server" in the config, or change it to "システムは…")` | `architecture` in the config is `"standalone"` (or not written), but the scene's subject is the frontend or the backend. Every command prints it, and `check` fails (only when a config file is used) | If the product is split into frontend and backend, write `architecture: "client-server"` in the config; otherwise change it to `システムは…` |
| `a README.md without the table of contents mark exists, so the table of contents is not written` | The output folder has a `README.md` written by a person | If you need the index, rename that file or use another output folder |

The red items (errors in the diagram; see [Reading a diagram](#reading-a-diagram)) are not reported as individual warnings. `visualize`, `update`, and `check` list them all together after they have made (or checked) every diagram. For each kind, the list shows a count and one line per item (the use case, `<course>/<scene-key>`, and the name of the diagram file it appears in). Items are in the order of the input use cases, then the order of the scenes. If there are none, nothing is printed. This list doesn't change the exit code (`check` fails on red marks not in the baseline as `regressed` through the baseline differences on standard output).

```text
operations with no call site (1):
  placeOrder: alternatives/ユーザは注文を取り消す — placeOrder.ユーザは注文を取り消す.robustive.svg
scenes with no incoming edge (1):
  placeOrder: alternatives/システムは注文の控えを送り直す — placeOrder.robustive.svg
```

| List | What is happening | What to do |
| --- | --- | --- |
| `operations with no call site` | No screen in the code starts the `ユーザは` scene (only with `--source`). In the diagram, a red `呼び出し箇所なし` ("no call site") boundary | Start it from a screen with `trigger`, or add `@boundary` |
| `scenes with no incoming edge` | The tool can't tell where a non-`ユーザは` alternative-course or goal scene comes from. In the diagram, the symbol and name are red | Write `@next` on the source scene, or write a handler in the behavior |

## Troubleshooting

### Right after `init --no-example`, `visualize` makes nothing

While there are no definitions, `visualize`, `update`, `check`, and `scaffold` say `[INFO]: no use case definitions yet (src/domain/usecases)` and exit 0 (`visualize` and `update` make no diagrams). Passing a Scenes file that is not in `usecases` is still an argument error (2).

- **What to do**: write one definition, then run `scaffold` and `visualize`.

### `the screen list "Views" is not found in --source` appears every time

While there is no screen list (`Views`), the boundary that receives an operation is named after the file that calls `trigger` (`App` and so on); this line says so. You can ignore it while there are no screens.

- **How to fix it**: once you have screens, write the screen list in the `Boundaries` and `Views` form (rule 8 of the rules copy `robustive-typescript.md`).

### In the Vue skeleton, `tsc -p tsconfig.app.json` can't read `.vue`

`tsc` doesn't read `.vue` files, so it stops with `Cannot find module './App.vue'` (this is not caused by the tool's base).

- **How to fix it**: check with the skeleton's `npm run build` (`vue-tsc -b`) or `npx vue-tsc --noEmit -p tsconfig.app.json`. The tool reads each project referenced by a references-only `tsconfig.json` (`files: []` and `references`).
- **Watch out**: Vite's `tsconfig.json` only references others (`files: []`), so `npx tsc --noEmit` (without `-p`) reads nothing and exits with 0 even when there are type errors. Check the types with `vue-tsc -b`.

### After adding a definition, `check` exits 1 because the registration tables are out of date

`init` places the registration tables, so adding a definition without running `scaffold` leaves them stale.

- **How to fix it**: run `scaffold` after adding a definition ([Recommended workflow](#recommended-workflow)).

### With two or more frontends, the type check of one stops with `Property '<domain>' is missing`

The `service.ts` (`src/implementation/frontend-shared/service.ts`) placed by an earlier `init` makes the choreography table type (`FrontendChoreographies`) require every use case in the contract root. A use case only another frontend starts is not in this frontend's generated table (`choreographies.generated.ts`), so the type check stops. The `service.ts` the current `init` places requires only the use cases in the generated table, and `trigger` takes only those. A `service.ts` already placed is not rewritten.

- **How to fix it**: change `FrontendChoreographies` and `trigger` in `service.ts` as follows.

  ```ts
  // Before
  export type FrontendChoreographies = {
    [D in DomainKeys]: {
      [U in UsecaseKeys<D>]: () => Choreography<D, U, Scenes<D, U>, Directive<D, U>>
    }
  }
  //   trigger<D extends DomainKeys, U extends UsecaseKeys<D>>(

  // After
  type Table = ReturnType<typeof createFrontendChoreographies>
  type InTable<D> = D extends keyof Table ? keyof Table[D] : never
  type Whole = [{ [D in DomainKeys]: Exclude<UsecaseKeys<D>, InTable<D>> }[DomainKeys]] extends [never]
    ? true
    : false
  export type FrontendDomainKeys = Whole extends true ? DomainKeys : DomainKeys & keyof Table
  export type FrontendUsecaseKeys<D extends FrontendDomainKeys> = Whole extends true
    ? UsecaseKeys<D>
    : UsecaseKeys<D> & InTable<D>
  export type FrontendChoreographies = {
    [D in FrontendDomainKeys]: {
      [U in FrontendUsecaseKeys<D>]: () => Choreography<D, U, Scenes<D, U>, Directive<D, U>>
    }
  }
  //   trigger<D extends FrontendDomainKeys, U extends FrontendUsecaseKeys<D>>(
  ```

  When every use case is in the table (the single-folder form), the types are the same as before (`Whole`; the generic `trigger` call in the behavior-test support `scenario.ts` still type-checks).

### After adding behavior dependencies, the type check stops in the frontend choreography and `dependencies.ts`

The skeleton's frontend choreography passes `frontend: {}` (or, for a use case with endpoints, the hand-over port `frontend: { handOverToBackend: createHandOverToBackend(context.backend) }`), and the backend dependencies come from `backendDependencies` in `dependencies.ts`. When you add fields to a behavior's `<Usecase>Dependencies`, the type check stops where they are passed (so none is forgotten).

- **How to fix it**: pass the new frontend fields in the frontend choreography (next to `handOverToBackend`, if it is there). For backend dependencies, add `<domain>: { <usecase>: { … } }` to `backendDependencies`.

### In behavior tests, you want a different actor or backend state per path

The actor placeholder in the test skeleton names who can run the path: someone who may start the first scene (`todo("アクター（authenticatedUser）")`), or, on a path the authorizations refuse, who is refused (`todo("アクター（nobody）")`, or `todo("アクター（authenticatedUser。<scene> では nobody として断られる）")` for a path refused only at a later scene). The dependencies in `dependencies.ts` are shared by the tests in the same file.

- **How to fix it**: use the third argument of the test support (`ScenarioOptions`). For a path where someone not signed in is refused, make the actor `new Nobody()`; for a path refused only by the backend, pass `{ backendActor: new Nobody() }`; for a path that needs other state, pass `{ backend: createBackendChoreographies({ <domain>: { <usecase>: { … } } }) }` (from `backend/choreographies.generated.ts`).

### After switching `language`, old skeletons keep their Japanese comments

`scaffold` writes comments in the language of `language` in the config, but never rewrites a skeleton that already exists, so skeletons written before the switch keep their comments (the registration tables and the generated Java are rewritten; `check` says they are out of date until you run `scaffold`). The comments go away as you fill the skeletons in, so you can go on as they are.

### A Java entry point stops with an exception when the incoming values are malformed

The skeleton's and the example's entry points take the incoming values out like `raw.bookId().orElseThrow()`. When the value is missing, this throws (`NoSuchElementException`).

- **What happens**: the runtime (robustive-java) does not rethrow what a behavior throws; it turns it into a failed result. The same goes for an exception inside the entry point (`validateEntry`): `interactedBy` returns `InteractResult.Failure` with the reason `FailureReason.BehaviorThrew` (holding the original exception). Permissions are not checked, and the performed scenes are empty. This reason is usually treated as 500 (the status code is chosen by your product's entry side). The user is not told what was wrong.
- **How to fix it**: if you want a malformed input to become a response the user sees:
  1. Add an input-error goal to the definitions (for example `入力が正しくない場合_フロントエンドは入力の誤りを伝える`, "if the input is not valid, the frontend tells the user what is wrong") and an `@next` from the entry scene to that goal.

  ```ts
  basics: {
    /**
     * @next 入力が正しくない場合_フロントエンドは入力の誤りを伝える
     * @next 貸し出し中の場合_バックエンドは予約を受け付ける
     * @next フロントエンドは貸し出しを表示する
     */
    バックエンドは貸し出しを記録する: withValues<{ bookId: BookId }>()
  },
  // …
  goals: {
    入力が正しくない場合_フロントエンドは入力の誤りを伝える: empty,
    // …
  }
  ```

  2. Run `scaffold` to regenerate the generated code (an existing behavior is not rewritten).
  3. In the entry point, return that goal when the values are malformed. An entry point may return a goal only when the shape of the incoming values is wrong (rule 9 of `rules/java.md`). When the entry point returns a goal, the run ends at that goal without checking permissions (a successful result).

  ```java
  import static example.library.implementation.behaviors.lending.BorrowBookDelegate.just;
  import static example.library.implementation.behaviors.lending.BorrowBookDelegate.withStatus;

  import java.util.Optional;

  // …

  public final Endpoints endpoints =
      new Endpoints() {
        @Override
        public Context<BorrowBook, ResponseDirective> バックエンドは貸し出しを記録する(
            入口の値_バックエンドは貸し出しを記録する raw) {
          Optional<String> bookId = raw.bookId();
          if (bookId.isEmpty()) {
            // malformed: return the input-error goal with a response status code (rule 9)
            return withStatus(
                new BorrowBook.Goals.入力が正しくない場合_フロントエンドは入力の誤りを伝える(), 400);
          }
          return just(new BorrowBook.Basics.バックエンドは貸し出しを記録する(new BookId(bookId.get())));
        }
      };
  ```

### scaffold stops on a mark made with your own unique symbol

With a Java backend, a type like `{ readonly accountId: AccountId } & { readonly [accountReadMark]: true }` (with `declare const accountReadMark: unique symbol`) stops `scaffold` with `the field [accountReadMark] has a symbol key, which cannot be turned into Java; write evidence types with Evidence<…> from @robustive/robustive-harness-ts (…)`.

- **How to fix it**: rewrite the type with `Evidence<…>` (`import type { Evidence } from "@robustive/robustive-harness-ts"`; add the tool as a dependency), and remove the `declare const …: unique symbol` lines. A type that adds marks to another one (`AccountReadAccess & { readonly [accountWriteMark]: true }`) becomes `AccountReadAccess & Evidence<"AccountWrite">`. Then run `scaffold` again ([Evidence types](#evidence-types-evidence)).

## Open questions

Questions not yet decided (how the editor is distributed, the details of `gen:code`, whether to show connections across use cases, and so on) are in section 10 of [docs/SPEC.md](docs/SPEC.md) (Japanese).

## License

Apache License 2.0. See [LICENSE.txt](LICENSE.txt).
