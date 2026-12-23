import {
  BASE_FILES,
  from,
  type InitBaseOptions,
  type InitFile,
  pick,
  text,
  usecasesFiles
} from "./common.js"

/**
 * 見本のユースケース `notes.addNote`（init.md の 7 節）。定義、埋めた behavior、フロントとバックエンドの choreography、
 * 振る舞いの試験。言語ごとに、シーンの名前と題材の言葉を変える（英語は、主語の決まり。specifications/subjects.md）
 */

/** 見本のドメインとユースケース */
export const EXAMPLE_DOMAIN = "notes"
export const EXAMPLE_USECASE = "addNote"
/** 見本の Scenario のクラスの名前 */
export const EXAMPLE_SCENARIO_CLASS = "AddNoteScenario"

/** 見本のファイルの置き場（プロダクトの根から見た道。設定の code から決まる） */
export interface InitExamplePaths {
  readonly behavior: string
  readonly frontendChoreography: string
  /** バックエンドが Java なら使わない */
  readonly backendChoreography: string
  /** バックエンドが Java なら使わない */
  readonly behaviorSpec: string
}

/** 見本の定義のファイル（`<usecases>/notes/addNote.ts`） */
export const exampleDefinitionPath = (o: InitBaseOptions): string =>
  `${o.paths.usecases}/${EXAMPLE_DOMAIN}/${EXAMPLE_USECASE}.ts`

/** 言語ごとの、シーンの名前と題材の言葉 */
interface ExampleWords {
  readonly write: string
  readonly record: string
  readonly truncate: string
  readonly show: string
  readonly signIn: string
  readonly sample: string
  readonly long: string
}

const WORDS: Readonly<Record<"ja" | "en", ExampleWords>> = {
  ja: {
    write: "ユーザはメモを書く",
    record: "バックエンドはメモを記録する",
    truncate: "長すぎる場合_バックエンドはメモを切り詰める",
    show: "フロントエンドは足したメモを表示する",
    signIn: "サインインしていない場合_フロントエンドはサインインを求める",
    sample: "牛乳を買う",
    long: "あ"
  },
  en: {
    write: "userWritesNote",
    record: "backendRecordsNote",
    truncate: "tooLong_backendTruncatesNote",
    show: "frontendShowsAddedNote",
    signIn: "notSignedIn_frontendAsksToSignIn",
    sample: "Buy milk",
    long: "a"
  }
}

/** 見本の定義（`<usecases>/notes/addNote.ts`） */
export function exampleDefinitionText(o: InitBaseOptions): string {
  const l = o.language
  const w = WORDS[l]
  const self = exampleDefinitionPath(o)
  return text([
    `import {`,
    `  type Authorizations,`,
    `  empty,`,
    `  Scenario,`,
    `  type Scenes,`,
    `  withValues`,
    `} from "@robustive/robustive-ts"`,
    `import type { ActorKind } from ${from(self, BASE_FILES.actors)}`,
    `import type { ResponseDirective } from ${from(self, usecasesFiles(o.paths).directive)}`,
    ``,
    pick(
      l,
      `/** メモ（\`authorId\` は、書いた人のアカウントの id） */`,
      `/** A note (\`authorId\` is the account id of the writer) */`
    ),
    `export type Note = { readonly text: string; readonly authorId: string }`,
    ``,
    `/**`,
    pick(
      l,
      ` * usecase: メモを足す（\`notes.addNote\`）。サインインした人だけが書ける。長すぎるメモは、バックエンドが切り詰めてから記録する`,
      ` * usecase: add a note (\`notes.addNote\`). Only a signed-in user can write one. The backend truncates a note that is too`
    ),
    ...(l === "ja" ? [] : [` * long before recording it`]),
    ` */`,
    `export const AddNoteScenes = {`,
    `  basics: {`,
    `    /** @next ${w.signIn} */`,
    `    ${w.write}: withValues<{ text: string }>(),`,
    `    /**`,
    `     * @next ${w.truncate}`,
    `     * @next ${w.show}`,
    `     * @next ${w.signIn}`,
    `     */`,
    `    ${w.record}: withValues<{ text: string }>()`,
    `  },`,
    `  alternatives: {`,
    `    /** @next ${w.show} */`,
    `    ${w.truncate}: withValues<{ note: Note }>()`,
    `  },`,
    `  goals: {`,
    `    ${w.show}: withValues<{ note: Note }>(),`,
    `    ${w.signIn}: empty`,
    `  }`,
    `} satisfies Scenes`,
    `export type AddNoteScenes = typeof AddNoteScenes`,
    ``,
    `export class AddNoteScenario extends Scenario<AddNoteScenes, ResponseDirective> {`,
    `  static readonly scenes = AddNoteScenes`,
    pick(
      l,
      `  /** サインインした人だけが、画面から始め、バックエンドが受ける */`,
      `  /** Only a signed-in user starts it from the screen, and the backend accepts it */`
    ),
    `  static readonly authorizations = {`,
    `    authenticatedUser: { basics: ["${w.write}", "${w.record}"] }`,
    `  } satisfies Authorizations<AddNoteScenes, ActorKind>`,
    `}`
  ])
}

/** 見本の behavior の頭（読み込みと、入口の型と、依存の型） */
function behaviorHead(o: InitBaseOptions, paths: InitExamplePaths, java: boolean): string[] {
  const l = o.language
  const w = WORDS[l]
  const self = paths.behavior
  return [
    `import type { Actor } from ${from(self, BASE_FILES.actors)}`,
    `import { R } from ${from(self, usecasesFiles(o.paths).index)}`,
    ...(java
      ? [
          `import type { AddNoteScenario, AddNoteScenes } from ${from(self, exampleDefinitionPath(o))}`,
          `import type { Endpoints, WithEndpoints } from ${from(self, BASE_FILES.endpoints)}`
        ]
      : [
          `import { AddNoteScenario, type AddNoteScenes } from ${from(self, exampleDefinitionPath(o))}`,
          `import {`,
          `  type Endpoints,`,
          `  entrypointsOf,`,
          `  entryRefusalOf,`,
          `  InvalidEntryValues,`,
          `  type WithEndpoints`,
          `} from ${from(self, BASE_FILES.endpoints)}`
        ]),
    `import type { HandOverToBackend } from ${from(self, BASE_FILES.sharedHandOver)}`,
    `import type { Behavior, Scenario, UnauthorizedGoals } from ${from(self, BASE_FILES.scenarioDelegate)}`,
    ``,
    ...(java
      ? [
          pick(
            l,
            `/** バックエンド（Java）で動くシーン（TypeScript の側では、流れない） */`,
            `/** A scene that runs on the backend (Java); it never runs on the TypeScript side */`
          ),
          `const onBackend = (): never => {`,
          `  throw new Error("runs on the backend (Java)")`,
          `}`
        ]
      : [
          pick(
            l,
            `/** メモの長さの上限（文字） */`,
            `/** The maximum length of a note (characters) */`
          ),
          `export const MAX_NOTE_LENGTH = 140`
        ]),
    ``,
    `const { basics: EB } = R.notes.addNote.keys`,
    ``,
    ...(java
      ? []
      : [
          pick(
            l,
            `/** 始めるシーンの宣言（シーンの本体で、アクターの型を絞る） */`,
            `/** The declaration of the scenes that start (a scene narrows the actor's type with it) */`
          ),
          `const entrypoints = entrypointsOf(AddNoteScenario)`,
          ``
        ]),
    pick(
      l,
      `/** 入口: バックエンドが外から受けるシーンと、来る値の形 */`,
      `/** Endpoints: the scenes the backend accepts from outside, and the shape of the values */`
    ),
    `export type AddNoteEndpoints = Endpoints<`,
    `  AddNoteScenes,`,
    `  Pick<AddNoteScenes["basics"], typeof EB.${w.record}>`,
    `>`,
    ``,
    `export type AddNoteDependencies = {`,
    `  frontend: { handOverToBackend: HandOverToBackend<AddNoteScenes, AddNoteEndpoints> }`,
    `  backend: Record<never, never>`,
    `}`,
    ``,
    `export function createAddNoteBehavior({`,
    `  frontend`,
    `}: AddNoteDependencies): (`,
    `  actor: Actor,`,
    `  scenario: Scenario<AddNoteScenes>`,
    `) => WithEndpoints<`,
    `  Behavior<AddNoteScenes>,`,
    `  AddNoteScenes,`,
    `  AddNoteEndpoints,`,
    `  typeof AddNoteScenario.authorizations`,
    `> {`,
    `  const { basics: B, alternatives: A } = R.notes.addNote.keys`,
    ``,
    `  return (${java ? "_actor" : "actor"}: Actor, scenario: Scenario<AddNoteScenes>) => ({`
  ]
}

/** 見本の behavior の `unauthorized`（行き先の表。prototype-boilerplate の形） */
function unauthorizedLines(o: InitBaseOptions): string[] {
  const w = WORDS[o.language]
  return [
    `    unauthorized: {`,
    `      basics: {`,
    `        [B.${w.write}]: () => scenario.goals.${w.signIn}(),`,
    `        [B.${w.record}]: () => scenario.goals.${w.signIn}()`,
    `      }`,
    `    } satisfies UnauthorizedGoals<typeof AddNoteScenario.authorizations, AddNoteScenes>,`
  ]
}

/** 見本の behavior（埋めたもの。バックエンドが Java なら、バックエンドのシーンは Java で書くので、置き物） */
export function exampleBehaviorText(o: InitBaseOptions, paths: InitExamplePaths): string {
  const l = o.language
  const w = WORDS[l]
  const java = o.backend === "java"
  const handOver = [
    `    [B.${w.write}]: ({ text }) =>`,
    `      frontend.handOverToBackend(scenario.basics.${w.record}({ text }), scenario),`
  ]
  if (java) {
    return text([
      ...behaviorHead(o, paths, true),
      `    endpoints: {`,
      `      basics: {`,
      pick(
        l,
        `        // 入口と、バックエンドのシーンは、Java の振る舞い（AddNoteBehavior）に書く`,
        `        // Write the endpoint and the backend scenes in the Java behavior (AddNoteBehavior)`
      ),
      `        [EB.${w.record}]: async () => onBackend()`,
      `      }`,
      `    },`,
      ...unauthorizedLines(o),
      ...handOver,
      `    [B.${w.record}]: onBackend,`,
      `    [A.${w.truncate}]: onBackend`,
      `  })`,
      `}`
    ])
  }
  return text([
    ...behaviorHead(o, paths, false),
    `    endpoints: {`,
    `      basics: {`,
    pick(
      l,
      `        // 来た値の形だけを確かめて、同じ名前のシーンへ進む`,
      `        // Check only the shape of the values, and go on to the scene of the same name`
    ),
    `        [EB.${w.record}]: async ({ text }) => {`,
    `          if (typeof text !== "string") throw new InvalidEntryValues("text")`,
    `          return scenario.just(scenario.basics.${w.record}({ text }))`,
    `        }`,
    `      }`,
    `    },`,
    ...unauthorizedLines(o),
    ...handOver,
    `    [B.${w.record}]: ({ text }) => {`,
    pick(
      l,
      `      // 名義は、アクターから取る（宣言で型を絞る。絞れなければ断る）`,
      `      // Take the identity from the actor (narrow its type by the declaration; if it can't, refuse)`
    ),
    `      if (!entrypoints.basics[B.${w.record}].canBeInteractedBy(actor)) {`,
    `        return Promise.reject(entryRefusalOf(actor, B.${w.record}))`,
    `      }`,
    `      const note = { text, authorId: actor.account.id }`,
    `      if (text.length > MAX_NOTE_LENGTH) {`,
    `        return scenario.just(scenario.alternatives.${w.truncate}({ note }))`,
    `      }`,
    `      return scenario.just(scenario.goals.${w.show}({ note }))`,
    `    },`,
    `    [A.${w.truncate}]: ({ note }) =>`,
    `      scenario.just(`,
    `        scenario.goals.${w.show}({`,
    `          note: { ...note, text: note.text.slice(0, MAX_NOTE_LENGTH) }`,
    `        })`,
    `      )`,
    `  })`,
    `}`
  ])
}

/** 見本のフロントの choreography（口をつなぎ、goals の処理は、何もしない） */
export function exampleFrontendChoreographyText(
  o: InitBaseOptions,
  paths: InitExamplePaths
): string {
  const l = o.language
  const w = WORDS[l]
  const self = paths.frontendChoreography
  const u = usecasesFiles(o.paths)
  return text([
    `import { R } from ${from(self, u.index)}`,
    `import type { AddNoteScenes } from ${from(self, exampleDefinitionPath(o))}`,
    `import type { ResponseDirective } from ${from(self, u.directive)}`,
    `import type { FrontendChoreographyContext } from ${from(self, BASE_FILES.context)}`,
    `import {`,
    `  createAddNoteBehavior,`,
    `  type AddNoteDependencies`,
    `} from ${from(self, paths.behavior)}`,
    `import { createHandOverToBackend } from ${from(self, BASE_FILES.frontendHandOver)}`,
    `import { notImplemented } from ${from(self, BASE_FILES.sharedHandOver)}`,
    `import type { Choreography, Mutation } from ${from(self, BASE_FILES.scenarioDelegate)}`,
    ``,
    `export function createFrontendAddNoteChoreography(`,
    `  context: FrontendChoreographyContext`,
    `): () => Choreography<"notes", "addNote", AddNoteScenes, ResponseDirective> {`,
    `  const { goals: G } = R.notes.addNote.keys`,
    ``,
    `  const mutation = (): Mutation<AddNoteScenes> => ({`,
    pick(
      l,
      `    // 画面の状態を変える所（状態の置き場は、プロダクトが FrontendChoreographyContext に足す）`,
      `    // Where the screen state changes (the product adds the place for the state to FrontendChoreographyContext)`
    ),
    `    [G.${w.show}]: () => {},`,
    `    [G.${w.signIn}]: () => {}`,
    `  })`,
    ``,
    `  return () => ({`,
    `    behavior: createAddNoteBehavior({`,
    `      frontend: { handOverToBackend: createHandOverToBackend(context.backend) },`,
    `      backend: notImplemented<AddNoteDependencies["backend"]>()`,
    `    }),`,
    `    mutation`,
    `  })`,
    `}`
  ])
}

/** 見本のバックエンドの choreography（scaffold の雛形と同じ形。バックエンドが TypeScript のときだけ） */
export function exampleBackendChoreographyText(
  o: InitBaseOptions,
  paths: InitExamplePaths
): string {
  const self = paths.backendChoreography
  return text([
    `import type { AddNoteScenes } from ${from(self, exampleDefinitionPath(o))}`,
    `import type { ResponseDirective } from ${from(self, usecasesFiles(o.paths).directive)}`,
    `import {`,
    `  createAddNoteBehavior,`,
    `  type AddNoteDependencies`,
    `} from ${from(self, paths.behavior)}`,
    `import { notImplemented } from ${from(self, BASE_FILES.sharedHandOver)}`,
    `import type { Choreography } from ${from(self, BASE_FILES.scenarioDelegate)}`,
    ``,
    `export function createBackendAddNoteChoreography(`,
    `  deps: AddNoteDependencies["backend"]`,
    `): () => Choreography<"notes", "addNote", AddNoteScenes, ResponseDirective> {`,
    `  return () => ({`,
    `    behavior: createAddNoteBehavior({`,
    `      frontend: notImplemented<AddNoteDependencies["frontend"]>(),`,
    `      backend: deps`,
    `    })`,
    `  })`,
    `}`
  ])
}

/** 見本の振る舞いの試験（定義の道筋の全部。バックエンドが TypeScript のときだけ） */
export function exampleBehaviorSpecText(o: InitBaseOptions, paths: InitExamplePaths): string {
  const w = WORDS[o.language]
  const self = paths.behaviorSpec
  const run = (value: string, actor: string, options?: string): string[] => [
    `        const result = await scenario.run(`,
    `          U.basics.${w.write}({ text: ${value} }),`,
    `          ${actor}${options === undefined ? "" : `,`}`,
    ...(options === undefined ? [] : [`          ${options}`]),
    `        )`
  ]
  const user = `new AuthenticatedUser({ id: "u-1" })`
  return text([
    `import { describe, expect, it } from "vitest"`,
    `import { AuthenticatedUser, Nobody } from ${from(self, BASE_FILES.actors)}`,
    `import { R } from ${from(self, usecasesFiles(o.paths).index)}`,
    `import { useScenarioRunner } from ${from(self, o.paths.scenarioSupport)}`,
    ``,
    `describe(R.notes.keys.addNote, () => {`,
    `  const U = R.notes.addNote`,
    `  const scenario = useScenarioRunner()`,
    ``,
    `  describe("Basics", () => {`,
    `    describe(U.keys.basics.${w.write}, () => {`,
    `      it("should follow the basic course", async () => {`,
    ...run(JSON.stringify(w.sample), user),
    `        expect(result.path).toEqual([`,
    `          U.keys.basics.${w.write},`,
    `          U.keys.basics.${w.record},`,
    `          U.keys.goals.${w.show}`,
    `        ])`,
    `      })`,
    `    })`,
    `  })`,
    ``,
    `  describe("Alternatives", () => {`,
    `    describe(U.keys.basics.${w.write}, () => {`,
    `      describe(U.keys.goals.${w.signIn}, () => {`,
    `        it(\`should reach \${U.keys.goals.${w.signIn}}\`, async () => {`,
    ...run(JSON.stringify(w.sample), "new Nobody()").map((s) => `  ${s}`),
    `          expect(result.path).toEqual([`,
    `            U.keys.basics.${w.write},`,
    `            U.keys.goals.${w.signIn}`,
    `          ])`,
    `        })`,
    `      })`,
    `    })`,
    `    describe(U.keys.basics.${w.record}, () => {`,
    `      describe(U.keys.alternatives.${w.truncate}, () => {`,
    `        it(\`should reach \${U.keys.goals.${w.show}}\`, async () => {`,
    ...run(`${JSON.stringify(w.long)}.repeat(200)`, user).map((s) => `  ${s}`),
    `          expect(result.path).toEqual([`,
    `            U.keys.basics.${w.write},`,
    `            U.keys.basics.${w.record},`,
    `            U.keys.alternatives.${w.truncate},`,
    `            U.keys.goals.${w.show}`,
    `          ])`,
    `        })`,
    `      })`,
    `      describe(U.keys.goals.${w.signIn}, () => {`,
    `        it(\`should reach \${U.keys.goals.${w.signIn}}\`, async () => {`,
    ...run(JSON.stringify(w.sample), user, `{ backendActor: new Nobody() }`).map((s) => `  ${s}`),
    `          expect(result.path).toEqual([`,
    `            U.keys.basics.${w.write},`,
    `            U.keys.basics.${w.record},`,
    `            U.keys.goals.${w.signIn}`,
    `          ])`,
    `        })`,
    `      })`,
    `    })`,
    `  })`,
    `})`
  ])
}

/** 見本のファイル（定義、behavior、フロントの choreography。バックエンドが TypeScript なら、バックエンドの choreography と試験も） */
export function exampleFiles(o: InitBaseOptions, paths: InitExamplePaths): InitFile[] {
  const files: InitFile[] = [
    { path: exampleDefinitionPath(o), text: exampleDefinitionText(o) },
    { path: paths.behavior, text: exampleBehaviorText(o, paths) }
  ]
  if (o.backend === "typescript") {
    files.push({ path: paths.backendChoreography, text: exampleBackendChoreographyText(o, paths) })
  }
  files.push({ path: paths.frontendChoreography, text: exampleFrontendChoreographyText(o, paths) })
  if (o.backend === "typescript") {
    files.push({ path: paths.behaviorSpec, text: exampleBehaviorSpecText(o, paths) })
  }
  return files
}
