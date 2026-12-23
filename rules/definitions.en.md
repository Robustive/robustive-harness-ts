# Rules for writing the domain (`src/domain`): the use case definitions of robustive-driven development, and the domain types

These rules are for what you write in `src/domain` (the use case definitions, that is Robustive-ts Scenes and the class that extends `Scenario`, the actors, evidence types, entity types, and the list of screens). They are for the people and agents who write them. Read them before writing.

- **The definitions are the source of truth.** robustive-harness-ts generates code skeletons (`scaffold`) and robustness diagrams (`visualize`, `update`) from the definitions, and `check` confirms that the definitions and the code agree. Branches, and who can start a use case, are written in the definitions too.
- How to write behaviors, screens and entry data is in the implementation rules (`robustive-typescript.md`). The procedures are in the `robustive` skill.
- The tool does not run the definitions; it reads only their syntax. Anything outside these rules becomes an error or a warning. Fix warnings too, even when nothing fails.

## The rules

| # | Rule | Checked by |
| --- | --- | --- |
| 1 | Put a definition in `<usecases>/<domain>/<usecase>.ts`, with one class that extends `Scenario` per file. Write Scenes as values | The type-form error (every command stops) |
| 2 | What the courses mean: `basics` goes in written order. `alternatives` and branches use `@next`. `goals` are the ends | Scenes with no incoming edge (red in the diagram) |
| 3 | Take the subject of a scene name from the list. A condition comes before `_`. A name is unique in the whole scenario | The warning for subjects not in the list. Subjects that do not match `architecture`, and scenes with the same name (`check` fails) |
| 4 | Write branches with `@next` on the source scene. Do not give one scene two destinations without conditions | `@next` errors, next-scene mismatches (`check` fails). The warning for edges with no condition |
| 5 | Write `static scenes` and `static authorizations` directly, as object literals. List the scenes that can be started | Types. Scenarios with no `static authorizations`, and scenes nobody can start (`check` fails) |
| 6 | To add an actor, change four places: the kind, the class, `Actor`, and `subjects.actors` in the config | Types |
| 7 | After adding a definition, follow the recommended flow. Do not edit the registration tables (`*.generated.ts`) by hand | Out-of-date registration tables (`check` fails) |
| 8 | Do not write a delegate in the constructor of the `Scenario` class. Write the processing in the behavior's table | Text only |
| 9 | A backend endpoint (`endpoints`) checks only the shape of the values it receives. If the shape is wrong, it throws | Types (missing or extra endpoints, the keys of `unauthorized`). The contents are text only |
| 10 | Do not pass the scenario factories or `keys` to `await`, `JSON.stringify` or `toEqual`. Do not name a domain `keys`, `typeGuards` or `usecaseFrom` | Runtime exceptions |
| 11 | Write the types of evidence that permissions were checked as named types with the tool's `Evidence<…>`. The function that makes one takes the actor and checks | `scaffold` and `check` when the backend is Java |
| 12 | Put `@entity` on the entity types to show in diagrams | Text only |
| 13 | Keep the list of screens, `Boundaries`, in `src/domain`, with only ids and names. `Views` belongs to the screen side | Text only |

## The example

The example is the use case that adds a note, `notes.addNote` (the same text as the example that `robustive init --example` places). Only a signed-in user can write a note, and the backend truncates a note that is too long before recording it. The bad examples use the use case that deletes a note, `notes.deleteNote`.

The `<!-- example: … -->` line before an example is a mark that the robustive-harness-ts tests use to take out the example and run it through the type check and `check`. You do not need it when you copy an example. The paths of the example files are from the root of the product.

<!-- example: shared common src/domain/usecases/notes/addNote.ts -->
```ts
import {
  type Authorizations,
  empty,
  Scenario,
  type Scenes,
  withValues
} from "@robustive/robustive-ts"
import type { ActorKind } from "../../actors"
import type { ResponseDirective } from "../directive"

/** A note */
export type Note = { readonly text: string }

/**
 * usecase: add a note (`notes.addNote`). Only a signed-in user can write one. The backend truncates a note that is too
 * long before recording it
 */
export const AddNoteScenes = {
  basics: {
    /** @next notSignedIn_frontendAsksToSignIn */
    userWritesNote: withValues<{ text: string }>(),
    /**
     * @next tooLong_backendTruncatesNote
     * @next frontendShowsAddedNote
     * @next notSignedIn_frontendAsksToSignIn
     */
    backendRecordsNote: withValues<{ text: string }>()
  },
  alternatives: {
    /** @next frontendShowsAddedNote */
    tooLong_backendTruncatesNote: withValues<{ text: string }>()
  },
  goals: {
    frontendShowsAddedNote: withValues<{ note: Note }>(),
    notSignedIn_frontendAsksToSignIn: empty
  }
} satisfies Scenes
export type AddNoteScenes = typeof AddNoteScenes

export class AddNoteScenario extends Scenario<AddNoteScenes, ResponseDirective> {
  static readonly scenes = AddNoteScenes
  /** Only a signed-in user starts it from the screen, and the backend accepts it */
  static readonly authorizations = {
    authenticatedUser: { basics: ["userWritesNote", "backendRecordsNote"] }
  } satisfies Authorizations<AddNoteScenes, ActorKind>
}
```

## 1. Write a definition as values, one use case per file, in a domain folder

### Why

The tool reads the folders directly under the `usecases` folder of the config as domains, and the files in them as use cases (the file name is the use case name). Definitions outside a domain get no skeletons. It reads only the value form (`export const XxxScenes = { … } satisfies Scenes`). The old type-only form (`type XxxScenes = { basics: … }`, up to Robustive-ts 1.2.0) is not read; the tool stops.

- The definition is named `<Usecase>Scenes` (capitalized), and the class `<Usecase>Scenario`. Derive the type with `export type XxxScenes = typeof XxxScenes`.
- A scene with values is `withValues<{ … }>()`, and a scene without values is `empty`. A course with no scenes is `alternatives: empty`.
- One Scenes and one class per file. Types used in scene values (`Note`) may live in the same file.

### Good example

`src/domain/usecases/notes/addNote.ts` in the example.

### Bad example

Written only as a type. This is not the form from Robustive-ts 1.3.0, and the tool stops without reading it.

<!-- example: scenes-as-type bad src/domain/usecases/notes/deleteNote.ts -->
```ts
export type DeleteNoteScenes = {
  basics: {
    userDeletesNote: { noteId: string }
    backendDeletesNote: { noteId: string }
  }
  alternatives: Record<never, never>
  goals: {
    frontendTellsNoteDeleted: Record<never, never>
  }
}
```

### Checked by

Every command stops with an error on a file that has only the type form (and says to rewrite it as values).

## 2. What the courses mean

### Why

The diagrams and the skeletons build edges and next scenes from what the courses mean.

- `basics` (the basic course): goes in written order. The edge from one scene to the next is drawn without writing it (the green edges in the diagram). Write what comes after the end of basics (to a goal) with `@next`.
- `alternatives` (the alternative courses): do not go in written order. Write both where they are entered from and where they go with `@next` (rule 4). They may return to a basics scene (a merge).
- `goals`: the ends, where results are shown. The scenario stops when it reaches a goal. Do not write `@next` on a goal.

### Checked by

A scene entered from nowhere (no `@next`, and no return in the code) is red in the diagram (a scene with no incoming edge).

## 3. Take the subject from the list, write a condition before `_`, and keep each name unique in the scenario

### Why

The tool reads who acts (the subject) and the condition for entering the scene from the scene name.

- Names are camelCase. The subject is the first word after the condition is removed. The list has the default actors (`user`, `service`), `frontend`, `backend`, `system`, and what `subjects` in the config adds.
- In a product split into a frontend and a backend (`architecture: "client-server"` in the config), write system scenes as `frontend…` or `backend…` (this decides which side gets the skeleton). `system…` is an error. In a product that is not split (`"standalone"`, the default), write `system…`.
- A scene operated from a screen is `user…`. A scene started by a timer or the like is `service…`.
- The subject of a goal is on the system side (a result the screen receives is `frontend…`). Do not make an actor the subject of a goal.
- Write a condition at the start, followed by `_` (`tooLong_backendTruncatesNote`). It becomes the label of the edge into that scene.
- Scenes with the same name mean the same processing. Do not put the same name twice across `basics`, `alternatives` and `goals`. If the processing differs, give them different names.

### Good example

The example: `userWritesNote` (operated from a screen), `backendRecordsNote`, `tooLong_backendTruncatesNote` (with a condition), and `frontendShowsAddedNote` (a goal).

### Bad example

`system…` in a product split into a frontend and a backend. The side that gets the skeleton cannot be decided.

```ts
export const DeleteNoteScenes = {
  basics: {
    userDeletesNote: withValues<{ noteId: string }>(),
    /** @next frontendTellsNoteDeleted */
    systemDeletesNote: withValues<{ noteId: string }>()
  },
  alternatives: empty,
  goals: {
    frontendTellsNoteDeleted: empty
  }
} satisfies Scenes
```

The same scene name in two courses. Which one `@next` points to cannot be decided.

```ts
export const DeleteNoteScenes = {
  basics: {
    userDeletesNote: withValues<{ noteId: string }>(),
    /** @next frontendTellsNoteDeleted */
    backendDeletesNote: withValues<{ noteId: string }>()
  },
  alternatives: {
    /** @next frontendTellsNoteDeleted */
    backendDeletesNote: withValues<{ noteId: string }>()
  },
  goals: {
    frontendTellsNoteDeleted: withValues<{ noteId: string }>()
  }
} satisfies Scenes
```

### Checked by

A subject not in the list is a warning (it says to add it to `subjects` in the config). An actor as the subject of a goal is a warning. A subject that does not match `architecture` in the config, and scenes with the same name, are definition errors (every command reports them, and `check` fails even without `--strict`).

## 4. Write branches with `@next` on the source scene

### Why

The `@next` annotation in the definition is the source of truth for which scene comes after another. People confirm the flow in the diagram made from the definitions before any code is written. `check` fails when the destinations of the behavior's returns disagree with the definitions.

- In the JSDoc above the scene, write `/** @next <name of the next scene> */`. For two or more destinations, one line each in one JSDoc. Write only the name (not the course).
- Write the destinations that are not the next one in the basics order: branches (to alternatives and goals), the end of basics, and where an alternative scene goes. Do not write the next one in the basics order.
- Do not write `@next` on a goal. `@from` (writing the source on the destination side) cannot be used.
- Do not give one scene two destinations without conditions. If it goes to different scenes depending on the case, put a condition (`…_`) on the names of all the destinations but the main one.
- The other annotations only fill in what cannot be read automatically: `@boundary <screen>` (the screen that receives the operation, or the screen a goal moves to, when the code does not tell), and `@entity` (the mark of an entity; above a type declaration, or a field in the type argument of `withValues`). Do not use `@actor` in a definition with `static authorizations` (the diagram's actors come from its keys).

### Good example

The example: from `backendRecordsNote` to two destinations with conditions (`tooLong_…`, `notSignedIn_…`) and one without (`frontendShowsAddedNote`). The alternative course goes back to the goal. A small one looks like this (from the end of basics to a goal).

<!-- example: delete-note good src/domain/usecases/notes/deleteNote.ts -->
```ts
import { type Authorizations, empty, Scenario, type Scenes, withValues } from "@robustive/robustive-ts"
import type { ActorKind } from "../../actors"
import type { ResponseDirective } from "../directive"

/** usecase: delete a note (`notes.deleteNote`) */
export const DeleteNoteScenes = {
  basics: {
    userDeletesNote: withValues<{ noteId: string }>(),
    /** @next frontendTellsNoteDeleted */
    backendDeletesNote: withValues<{ noteId: string }>()
  },
  alternatives: empty,
  goals: {
    frontendTellsNoteDeleted: empty
  }
} satisfies Scenes
export type DeleteNoteScenes = typeof DeleteNoteScenes

export class DeleteNoteScenario extends Scenario<DeleteNoteScenes, ResponseDirective> {
  static readonly scenes = DeleteNoteScenes
  static readonly authorizations = {
    authenticatedUser: { basics: ["userDeletesNote", "backendDeletesNote"] }
  } satisfies Authorizations<DeleteNoteScenes, ActorKind>
}
```

### Bad example

`@next` points to a scene that does not exist (a typo). It draws no edge and the diagram does not change, so the diagram alone does not show it.

<!-- example: next-not-found bad src/domain/usecases/notes/deleteNote.ts -->
```ts
import { type Authorizations, empty, Scenario, type Scenes, withValues } from "@robustive/robustive-ts"
import type { ActorKind } from "../../actors"
import type { ResponseDirective } from "../directive"

/** usecase: delete a note (`notes.deleteNote`) */
export const DeleteNoteScenes = {
  basics: {
    userDeletesNote: withValues<{ noteId: string }>(),
    /** @next frontendTellsNoteRemoved */
    backendDeletesNote: withValues<{ noteId: string }>()
  },
  alternatives: empty,
  goals: {
    frontendTellsNoteDeleted: empty
  }
} satisfies Scenes
export type DeleteNoteScenes = typeof DeleteNoteScenes

export class DeleteNoteScenario extends Scenario<DeleteNoteScenes, ResponseDirective> {
  static readonly scenes = DeleteNoteScenes
  static readonly authorizations = {
    authenticatedUser: { basics: ["userDeletesNote", "backendDeletesNote"] }
  } satisfies Authorizations<DeleteNoteScenes, ActorKind>
}
```

### Checked by

`@next` errors (pointing to a missing scene, written on a goal, `@from`) are definition errors (`check` fails). `check` also fails on next-scene mismatches between the definitions and the code. Two or more edges with no condition leaving one scene are a diagram warning.

## 5. Write `static scenes` and `static authorizations` directly, as object literals

### Why

Robustive-ts 1.5.0 decides who can start a use case, and at which scenes, from `static authorizations` on the `Scenario` class (without it, both the types and the runtime refuse). The tool reads this table from the syntax, and builds the diagram's actors, the skeleton's endpoints, and where a refused start goes.

- The keys are actor kinds (`ActorKind`). The values are, per course, the names of the scenes that kind can start.
- List every scene that can be started: scenes a screen starts (`user…`), backend endpoints (scenes received from outside), and scenes started inside the server (`service…`). Do not list scenes reached only in the middle of a flow, or goals.
- Nobody can start a scene no kind lists. `nobody: {}` is the same as not writing it.
- Write the object literal as it is, with `satisfies Authorizations<XxxScenes, ActorKind>`. Do not spread it, compute it, or take it from another file (the tool cannot read it).
- Write `static readonly scenes = XxxScenes` in the same class too (without it, creating the scenario throws).

### Good example

The example: a signed-in user (`authenticatedUser`) starts `userWritesNote` from the screen, and the backend accepts `backendRecordsNote`.

### Bad example

A goal is listed. Nothing can start at a goal. The types stop it.

<!-- example: goal-in-authorizations bad src/domain/usecases/notes/deleteNote.ts -->
```ts
import { type Authorizations, empty, Scenario, type Scenes, withValues } from "@robustive/robustive-ts"
import type { ActorKind } from "../../actors"
import type { ResponseDirective } from "../directive"

/** usecase: delete a note (`notes.deleteNote`) */
export const DeleteNoteScenes = {
  basics: {
    userDeletesNote: withValues<{ noteId: string }>(),
    /** @next frontendTellsNoteDeleted */
    backendDeletesNote: withValues<{ noteId: string }>()
  },
  alternatives: empty,
  goals: {
    frontendTellsNoteDeleted: empty
  }
} satisfies Scenes
export type DeleteNoteScenes = typeof DeleteNoteScenes

export class DeleteNoteScenario extends Scenario<DeleteNoteScenes, ResponseDirective> {
  static readonly scenes = DeleteNoteScenes
  static readonly authorizations = {
    authenticatedUser: { basics: ["userDeletesNote", "frontendTellsNoteDeleted"] }
  } satisfies Authorizations<DeleteNoteScenes, ActorKind>
}
```

No `static authorizations`. The types stop it at the use case list (`new Robustive(requirements)`).

<!-- example: authorizations-missing bad src/domain/usecases/notes/deleteNote.ts -->
```ts
import { empty, Scenario, type Scenes, withValues } from "@robustive/robustive-ts"
import type { ResponseDirective } from "../directive"

/** usecase: delete a note (`notes.deleteNote`) */
export const DeleteNoteScenes = {
  basics: {
    userDeletesNote: withValues<{ noteId: string }>(),
    /** @next frontendTellsNoteDeleted */
    backendDeletesNote: withValues<{ noteId: string }>()
  },
  alternatives: empty,
  goals: {
    frontendTellsNoteDeleted: empty
  }
} satisfies Scenes
export type DeleteNoteScenes = typeof DeleteNoteScenes

export class DeleteNoteScenario extends Scenario<DeleteNoteScenes, ResponseDirective> {
  static readonly scenes = DeleteNoteScenes
}
```

### Checked by

The names and kinds in the lists: types (`satisfies Authorizations`). A Scenario with no `static authorizations`: types (the use case list) and a definition error (`check` fails). A scene operated from a screen (and the like) that no list has (nobody can start it): a definition error (a warning while nothing calls it either).

## 6. To add an actor, change four places

### Why

Actor kinds are the keys of `static authorizations`. The tool builds the diagram's actors from those keys.

1. Add the name to the kinds (`ActorKind` in `src/domain/actors/index.ts`).
2. Add the class of that kind (it extends `AbstractActor` and has `readonly kind`).
3. Add the class to `Actor` (the type of who starts a use case).
4. Add the key and the name shown in diagrams to `subjects.actors` in the config (`robustive.config.ts`) (`{ admin: "Admin" }`). Without it, the diagram shows the key.

Only the product's code creates actors (never from a request body; Robustive-ts looks only at the `kind` text).

### Good example

An admin (`admin`) is added.

<!-- example: actor-kind-added good src/domain/actors/index.ts -->
```ts
import { AbstractActor } from "@robustive/robustive-ts"

/**
 * The actor kinds (the keys of `static authorizations` on the Scenario classes). To add a kind, add it here, as a
 * class below, and to `Actor`
 */
export const ActorKind = {
  nobody: "nobody",
  authenticatedUser: "authenticatedUser",
  admin: "admin"
} as const

export type ActorKind = (typeof ActorKind)[keyof typeof ActorKind]

/** Someone who has not signed in */
export class Nobody extends AbstractActor<null, ActorKind> {
  readonly kind = ActorKind.nobody

  constructor() {
    super(null)
  }
}

/** What a signed-in user carries (the product decides what goes in it) */
export type Account = { readonly id: string }

/** A signed-in user */
export class AuthenticatedUser extends AbstractActor<Account, ActorKind> {
  readonly kind = ActorKind.authenticatedUser
  readonly account: Account

  constructor(account: Account) {
    super(account)
    this.account = account
  }
}

/** An admin */
export class Admin extends AbstractActor<Account, ActorKind> {
  readonly kind = ActorKind.admin
  readonly account: Account

  constructor(account: Account) {
    super(account)
    this.account = account
  }
}

/** Who starts a use case */
export type Actor = Nobody | AuthenticatedUser | Admin

export const isNobody = (actor: Actor): actor is Nobody => actor.kind === ActorKind.nobody

export const isAuthenticatedUser = (actor: Actor): actor is AuthenticatedUser =>
  actor.kind === ActorKind.authenticatedUser
```

```ts
subjects: { actors: { nobody: "Guest", authenticatedUser: "User", admin: "Admin" } }
```

### Checked by

Types (a key that is not a kind stops `static authorizations`).

## 7. After adding a definition, follow the recommended flow

### Why

The skeletons, the registration tables and the diagrams are generated from the definitions. If you match them by hand after adding or changing a definition, instead of running the tool, they drift from the definitions.

1. Write the definition (these rules).
2. Create the diagram with `robustive visualize`, and have a person confirm the flow in the diagram (red marks because screens do not exist yet are fine).
3. Create the skeletons and the registration tables with `robustive scaffold`.
4. Fill in what the type check points to (after adding fields to a behavior's dependencies, `dependencies.ts`).
5. Rewrite the endpoint (`endpoints`) shells and the scene shells into returns to the next scene. Start the use case from a screen with `trigger`.
6. Fill in the behavior tests.
7. Regenerate the diagram with `robustive update`, and pass `robustive check`.

- `scaffold` regenerates the registration tables (`requirements.generated.ts`, `choreographies.generated.ts`) every time. Do not edit them by hand.
- Skeletons are created only when missing. For an existing behavior, the missing shells are reported (the file is not rewritten).

### Checked by

If you add a definition and do not run `scaffold`, `check` fails because the registration tables are out of date.

## 8. Do not write a delegate in the constructor of the `Scenario` class

### Why

The Robustive-ts README example writes `this.delegate = { next: … }` in the constructor of the `Scenario` class. Robustive-driven development does not. A definition holds only the scenes and who can start them; the processing goes in the behavior's table (`[B.<scene>]: …`). The tool reads only the behavior's table; it cannot read a `switch` in a constructor (edges go missing from the diagram, and it does not match the skeletons). The base file `scenarioDelegate.ts` connects behaviors to Robustive-ts delegates.

### Bad example

```ts
export class DeleteNoteScenario extends Scenario<DeleteNoteScenes, ResponseDirective> {
  static readonly scenes = DeleteNoteScenes
  constructor(domain: string, usecase: string, id: string) {
    super(domain, usecase, id)
    this.delegate = { next: (to) => /* switch (to.scene) { … } */ this.just(to) }
  }
}
```

### Checked by

Text only.

## 9. A backend endpoint (`endpoints`) checks only the shape of the values it receives

### Why

The backend API accepts from outside only the scenes a behavior lists as endpoints (`endpoints`). A scene that is not an endpoint is not found, whoever sends it (404). The endpoint candidates are the basics or alternatives scenes whose subject is the backend and that some list in `static authorizations` has. `scaffold` creates the endpoint types and shells.

- An endpoint only checks the shape of the values (types, lengths, the form of ids: what the sent values alone decide). It reads no data, writes nothing, and does not look at the actor. If the values pass, it goes on to the scene of the same name. That scene's handler checks identity and permissions.
- If the shape is wrong, throw `InvalidEntryValues` (the API answers 400). The definition then needs no goal per endpoint. Only for an endpoint whose error the screen should show, write a goal and `@next` in the definition, and return the goal.
- Derive the endpoint type from the scene value types (`Pick<XxxScenes["basics"], typeof EB.<scene>>`).
- Where a refused start goes, `unauthorized`, is a table of functions that just return a goal (`[B.<scene>]: () => scenario.goals.<goal>()`). Its keys are exactly the scenes a signed-in user can start. It is used only when someone not signed in is refused. In the definition, write `@next` from that starting scene to that goal.

### Good example

<!-- example: add-note-behavior good src/implementation/shared/behaviors/notes/addNote.behavior.ts -->
```ts
import type { Actor } from "../../../../domain/actors"
import { R } from "../../../../domain/usecases"
import type { AddNoteScenario, AddNoteScenes } from "../../../../domain/usecases/notes/addNote"
import { type Endpoints, InvalidEntryValues, type WithEndpoints } from "../../endpoints"
import type { HandOverToBackend } from "../../handOverToBackend"
import type { Behavior, Scenario, UnauthorizedGoals } from "../../scenarioDelegate"

/** The maximum length of a note (characters) */
export const MAX_NOTE_LENGTH = 140

const { basics: EB } = R.notes.addNote.keys

/** Endpoints: the scenes the backend accepts from outside, and the shape of the values */
export type AddNoteEndpoints = Endpoints<
  AddNoteScenes,
  Pick<AddNoteScenes["basics"], typeof EB.backendRecordsNote>
>

export type AddNoteDependencies = {
  frontend: { handOverToBackend: HandOverToBackend<AddNoteScenes, AddNoteEndpoints> }
  backend: Record<never, never>
}

export function createAddNoteBehavior({
  frontend
}: AddNoteDependencies): (
  actor: Actor,
  scenario: Scenario<AddNoteScenes>
) => WithEndpoints<Behavior<AddNoteScenes>, AddNoteScenes, AddNoteEndpoints> {
  const { basics: B, alternatives: A } = R.notes.addNote.keys

  return (_actor: Actor, scenario: Scenario<AddNoteScenes>) => ({
    endpoints: {
      basics: {
        // Check only the shape of the values, and go on to the scene of the same name
        [EB.backendRecordsNote]: async ({ text }) => {
          if (typeof text !== "string") throw new InvalidEntryValues("text")
          return scenario.just(scenario.basics.backendRecordsNote({ text }))
        }
      }
    },
    unauthorized: {
      basics: {
        [B.userWritesNote]: () => scenario.goals.notSignedIn_frontendAsksToSignIn(),
        [B.backendRecordsNote]: () => scenario.goals.notSignedIn_frontendAsksToSignIn()
      }
    } satisfies UnauthorizedGoals<typeof AddNoteScenario.authorizations, AddNoteScenes>,
    [B.userWritesNote]: ({ text }) =>
      frontend.handOverToBackend(scenario.basics.backendRecordsNote({ text }), scenario),
    [B.backendRecordsNote]: ({ text }) => {
      if (text.length > MAX_NOTE_LENGTH) {
        return scenario.just(scenario.alternatives.tooLong_backendTruncatesNote({ text }))
      }
      return scenario.just(scenario.goals.frontendShowsAddedNote({ note: { text } }))
    },
    [A.tooLong_backendTruncatesNote]: ({ text }) =>
      scenario.just(
        scenario.goals.frontendShowsAddedNote({
          note: { text: text.slice(0, MAX_NOTE_LENGTH) }
        })
      )
  })
}
```

### Bad example

The endpoint reads data and looks at the actor. An endpoint is called for anyone, before permissions are checked. On a path that does not go through the endpoint, the check is skipped.

```ts
[EB.backendRecordsNote]: async ({ text }) => {
  if (!isAuthenticatedUser(actor)) throw new InvalidEntryValues("actor")
  const count = await notes.countBy(actor.account.id)
  // …
}
```

### Checked by

Missing or extra endpoints, and missing or extra keys of `unauthorized`, stop the type check. The contents of an endpoint are text only.

## 10. Pitfalls

### Why

The Robustive-ts scene factories and `keys` check names (with a Proxy), and throw (`UnknownScene`) when a name not in the definition is looked up.

- Do not pass the scenario factories (`R.<domain>.<usecase>.basics`), a scenario's `scenario.basics`, or `keys` (`R.notes.addNote.keys.basics`) to `await`, `Promise.resolve`, `JSON.stringify`, or `toEqual` in tests. They look up `then`, `toJSON` and the like, and throw. Compare the name strings taken from them (`keys.basics.userWritesNote`).
- Where a name is decided at runtime (a name from a request path), check that it is in the definition before looking it up (the backend API creates use cases with `R.usecaseFrom`).
- Do not name a domain `keys`, `typeGuards` or `usecaseFrom` (`new Robustive(…)` throws `ReservedDomainName`).

### Bad example

```ts
const basics = await R.notes.addNote.keys.basics
expect(R.notes.addNote.keys.basics).toEqual({ userWritesNote: "userWritesNote" })
```

### Checked by

Runtime exceptions (`UnknownScene`, `ReservedDomainName`).

## 11. Write the types of evidence that permissions were checked as named types with `Evidence<…>`

### Why

A type mark sets apart the values that prove a permission was checked ("may write this note") from ordinary values. A marked type cannot be made from an ordinary object literal, so nobody can call a function that asks for the evidence without checking.

- Write it with the tool's type `Evidence<name, fields>` (`import type { Evidence } from "@robustive/robustive-harness-ts"`; a type only). Make it a named type (`export type X = Evidence<…>`) and put it in a file under `src/domain`. The fields are types that can be turned into Java.
- Marks stack with intersections (`NoteWriteAccess & Evidence<"NoteDelete">` can be passed where `NoteWriteAccess` is asked for; not the other way round).
- Put the function that makes it in the same file, and make it with `as`. It does not take a raw id; it takes the actor and checks inside. If it cannot confirm, it returns `null`.
- When the backend is Java, write in TypeScript only the evidence that Scenes carry (values of backend scenes, and directives). `scaffold` creates a sealed interface per evidence type and the skeleton of a class named after the file (`noteEvidence.ts` → `NoteEvidence`). Evidence that no scene carries is written by hand in Java. When the backend is TypeScript too, write all of it with `Evidence<…>`.
- Where it cannot go (when the backend is Java): entry point values, values of scenes with an entry point, and values of frontend scenes and goals.

### Good example

<!-- example: note-evidence good src/domain/models/noteEvidence.ts -->
```ts
import type { Evidence } from "@robustive/robustive-harness-ts"
import { type Actor, isAuthenticatedUser } from "../actors"

/** Evidence that a signed-in user may write their own notes */
export type NoteWriteAccess = Evidence<"NoteWrite", { readonly accountId: string }>

/** Takes the actor and checks inside (made only for a signed-in user; otherwise null) */
export const noteWriteAccessOf = (actor: Actor): NoteWriteAccess | null =>
  isAuthenticatedUser(actor) ? ({ accountId: actor.account.id } as NoteWriteAccess) : null
```

### Bad example

The mark is written with a home-made `unique symbol` (when the backend is Java, `scaffold` stops). Writing `Evidence<…>` without a name, or putting it in goal values (`frontendShowsNote: withValues<{ access: NoteWriteAccess }>()`), stops it the same way.

```ts
declare const noteWriteMark: unique symbol
export type NoteWriteAccess = { readonly accountId: string } & { readonly [noteWriteMark]: true }
```

### Checked by

`scaffold` and `check` when the backend is Java (types that cannot be turned into Java, evidence types without a name, errors for places where it cannot go). When the backend is TypeScript, only the type check. The parameters and body of the function that makes it are text only.

## 12. Put `@entity` on the entity types to show in diagrams

### Why

The tool shows as entities only the types marked with `@entity`, and connects each to the controls that receive its values. Unmarked values (strings, numbers, ad hoc containers) are not shown.

- Write `/** @entity <name> */` in the JSDoc of the type declaration (it applies to every scene that has the type in its values).
- For an ad hoc type, write `/** @entity */` above the field in the type argument of `withValues`.
- The mark on a type declaration is read across files through `project` in the config (`tsconfig.json`).

### Good example

Put it on the type declaration. The control of a scene that has this type in its values (`backendDeletesNote: withValues<{ note: StoredNote }>()`) is connected to the entity "Note".

<!-- example: entity-type good src/domain/models/storedNote.ts -->
```ts
/** @entity Note */
export type StoredNote = { readonly id: string; readonly text: string }
```

### Checked by

Text only (without the mark, the entity just does not appear in the diagram).

## 13. Keep the list of screens (`Boundaries`) in `src/domain`, with only ids and names

### Why

So that the boundary where a screen starts a use case and the screen a goal moves to get the same name. The source of truth for the names is `Boundaries` (the domain). `Views`, which maps paths to screen files, imports the screen files, so it cannot be in the domain; the screen side (`src/presentation` and the like) owns it (how to write it is rule 8 of the implementation rules).

- `Boundaries` has, for each screen, only an id and a human-readable name (`name`; it becomes the boundary name in diagrams). It has no paths. Add `as const` (so the names can be read from the type).
- To add a screen, add it to `Boundaries`, and list it in `Views` under the same key.

### Good example

<!-- example: boundaries good src/domain/boundaries.ts -->
```ts
/** The list of screens. Only ids and human-readable names (no paths) */
export const Boundaries = {
  notes: { id: "notes", name: "Notes" },
  signIn: { id: "signIn", name: "Sign in" }
} as const
```

### Bad example

`Boundaries` holds paths and screen components (the domain imports the screen files).

```ts
export const Boundaries = {
  notes: { id: "notes", name: "Notes", path: "/notes", component: NotesPage }
} as const
```

### Checked by

Text only.
