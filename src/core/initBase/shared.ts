import { baseFilesOf, from, type InitBaseOptions, pick, text, usecasesFiles } from "./common.js"
import type { InitLanguage } from "../init.js"

/**
 * 土台: behavior を Robustive-ts の delegate につなぐ所（`shared/scenarioDelegate.ts`。init.md の 6 節）。
 * `unauthorized` の表の型（`UnauthorizedGoals`）は、prototype-boilerplate の形（鍵は、サインインしたあとの種別（サインインの
 * 対の表 `signIn` の先）のどれかが始められるシーン。specifications/authorizations.md の 7.3 節）
 */
export function scenarioDelegateText(o: InitBaseOptions): string {
  const { language: l, paths } = o
  const B = baseFilesOf(o)
  const self = B.scenarioDelegate
  const u = usecasesFiles(paths)
  return text([
    `import { type Actor, isUnauthenticated } from ${from(self, B.actors)}`,
    `import type {`,
    `  Directive as DirectiveOf,`,
    `  DomainKeys,`,
    `  Scenes as ScenesOf,`,
    `  UsecaseKeys`,
    `} from ${from(self, u.index)}`,
    `import type { ResponseDirective } from ${from(self, u.directive)}`,
    `import type { signIn } from ${from(self, u.signIn)}`,
    `import {`,
    `  type Context as ContextOrg,`,
    `  type Courses,`,
    `  type DomainRequirements,`,
    `  type IActor,`,
    `  type InteractResult,`,
    `  type IScenarioDelegate,`,
    `  InteractResultType,`,
    `  type NOCARE,`,
    `  type Scenario as ScenarioOrg,`,
    `  type Scenes`,
    `} from "@robustive/robustive-ts"`,
    ``,
    `/*`,
    pick(
      l,
      ` * シナリオを流す所（フロントとバックエンドで共通）。behavior（シーンごとの処理の表）を、Robustive-ts の delegate につなぐ`,
      ` * Runs scenarios (shared by the frontend and the backend). Connects a behavior (the handlers per scene) to a Robustive-ts`
    ),
    ...(l === "ja" ? [] : [` * delegate`]),
    ` */`,
    ``,
    `export type Context<Z extends Scenes> = ContextOrg<Z, ResponseDirective>`,
    `export type Scenario<Z extends Scenes> = ScenarioOrg<Z, ResponseDirective>`,
    ``,
    `type IsEmpty<T> = keyof T extends never ? true : false`,
    ``,
    pick(
      l,
      `/** コースが空（\`empty\`）のときの、文字の添字を落とす */`,
      `/** Drops the string index of an empty course (\`empty\`) */`
    ),
    `type SceneName<S> = string extends S ? never : S`,
    ``,
    `type SceneAction<Z extends Scenes, V, Directive> =`,
    `  IsEmpty<V> extends true`,
    `    ? () => Promise<ContextOrg<Z, Directive>>`,
    `    : (values: V) => Promise<ContextOrg<Z, Directive>>`,
    ``,
    pick(
      l,
      `/** 委譲が引く、権限で断られたときの行き先の表の形（コースごと。鍵はシーンの名前。値は、ゴールを返す関数） */`,
      `/** The table of where a refused start goes, as the delegate reads it (per course; keys are scene names; values return a goal) */`
    ),
    `export type UnauthorizedTable<Z extends Scenes, Directive = ResponseDirective> = {`,
    `  readonly basics?: Readonly<Partial<Record<string, () => ContextOrg<Z, Directive>>>>`,
    `  readonly alternatives?: Readonly<Partial<Record<string, () => ContextOrg<Z, Directive>>>>`,
    `}`,
    ``,
    pick(
      l,
      `/** サインインしたあとの種別（サインインの対の表 \`signIn\` の先の全部。表が空なら never） */`,
      `/** The kinds after signing in (every target in the sign-in table \`signIn\`; never if the table is empty) */`
    ),
    `type SignedInKind = (typeof signIn)[keyof typeof signIn][number]`,
    ``,
    pick(
      l,
      `/** \`static authorizations\` の型 T で、サインインしたあとの種別のどれかが、コース C で始められるシーンの名前 */`,
      `/** In the \`static authorizations\` type T, the scenes some kind after signing in may start in course C */`
    ),
    `type AuthenticatedEntries<T, C extends "basics" | "alternatives"> = {`,
    `  [K in keyof T]: K extends SignedInKind`,
    `    ? T[K] extends { readonly [P in C]: readonly (infer N)[] }`,
    `      ? N`,
    `      : never`,
    `    : never`,
    `}[keyof T]`,
    ``,
    `/**`,
    pick(
      l,
      ` * behavior が書く、行き先の表の形。鍵は、サインインしたあとの種別が始められるシーンの、ちょうど全部（多くても、少なくても、型の`,
      ` * The form of the table a behavior writes. The keys are exactly the scenes a kind after signing in may start (more or fewer is a`
    ),
    pick(
      l,
      ` * 誤り）。\`unauthorized: { … } satisfies UnauthorizedGoals<typeof XxxScenario.authorizations, XxxScenes>\` で書く。`,
      ` * type error). Write \`unauthorized: { … } satisfies UnauthorizedGoals<typeof XxxScenario.authorizations, XxxScenes>\`.`
    ),
    pick(
      l,
      ` * 値は、ゴールを返すだけの関数（\`() => scenario.goals.<ゴール>()\`）。使うのは、サインインしていない人が断られたときだけ。応答の`,
      ` * Each value just returns a goal (\`() => scenario.goals.<goal>()\`). It is used only when someone not signed in is refused.`
    ),
    pick(
      l,
      ` * 番号（401）は、バックエンドの口が決める`,
      ` * The backend API decides the status code (401)`
    ),
    ` */`,
    `export type UnauthorizedGoals<T, Z extends Scenes, Directive = ResponseDirective> = {`,
    `  readonly [C in "basics" | "alternatives" as [AuthenticatedEntries<T, C>] extends [never]`,
    `    ? never`,
    `    : C]: {`,
    `    readonly [S in AuthenticatedEntries<T, C> & string]: () => ContextOrg<Z, Directive>`,
    `  }`,
    `} & {`,
    pick(
      l,
      `  // サインインしたあとの種別が始めるシーンの無いコースは、書けない（鍵の無い物には、余る項目の誤りが出ないので、never で塞ぐ）`,
      `  // A course with no scene a kind after signing in starts can't be written (an object with no keys reports no excess property)`
    ),
    `  readonly [C in "basics" | "alternatives" as [AuthenticatedEntries<T, C>] extends [never]`,
    `    ? C`,
    `    : never]?: never`,
    `}`,
    ``,
    pick(
      l,
      `/** basics と alternatives の、全部のシーンの処理（書き漏れは、型の検査で止まる） */`,
      `/** The handlers of every basics and alternatives scene (a missing one stops the type check) */`
    ),
    `export type Behavior<Z extends Scenes, Directive = ResponseDirective> = {`,
    `  [S in keyof Z["basics"] as SceneName<S>]: SceneAction<Z, Z["basics"][S], Directive>`,
    `} & {`,
    `  [S in keyof Z["alternatives"] as SceneName<S>]: SceneAction<Z, Z["alternatives"][S], Directive>`,
    `} & {`,
    `  readonly unauthorized?: UnauthorizedTable<Z, Directive>`,
    `}`,
    ``,
    `type Mutator<V> = IsEmpty<V> extends true ? () => void : (values: V) => void`,
    ``,
    pick(
      l,
      `/** goals のシーンごとの、状態を変える処理（フロント） */`,
      `/** The handlers that change the state, per goals scene (frontend) */`
    ),
    `export type Mutation<Z extends Scenes> = {`,
    `  [S in keyof Z["goals"] as SceneName<S>]: Mutator<Z["goals"][S]>`,
    `}`,
    ``,
    pick(
      l,
      `/** ユースケース 1 つの、behavior と、goals の処理の組 */`,
      `/** One use case's behavior and goals handlers */`
    ),
    `export type Choreography<`,
    `  D extends DomainKeys,`,
    `  U extends UsecaseKeys<D>,`,
    `  Z extends ScenesOf<D, U>,`,
    `  V extends DirectiveOf<D, U>`,
    `> = {`,
    `  behavior: (actor: Actor, scenario: ScenarioOrg<Z, V>) => Behavior<Z, V>`,
    `  mutation?: (actor: Actor) => Mutation<Z>`,
    `  rewind?: (error: Error) => void`,
    `}`,
    ``,
    pick(
      l,
      `/** 項目が、その物そのものにあるか（\`constructor\` などを、プロトタイプから拾わない） */`,
      `/** Whether the object itself has the key (\`constructor\` and the like are not picked up from the prototype) */`
    ),
    `const hasOwn = (target: object, key: string): boolean =>`,
    `  Object.prototype.hasOwnProperty.call(target, key)`,
    ``,
    `export class ScenarioDelegate<`,
    `  D extends DomainKeys,`,
    `  U extends UsecaseKeys<D>,`,
    `  Z extends ScenesOf<D, U>,`,
    `  V extends DirectiveOf<D, U>`,
    `> implements IScenarioDelegate<Z, V> {`,
    `  protected readonly choreography: Choreography<D, U, Z, V>`,
    ``,
    `  constructor(choreography: Choreography<D, U, Z, V>) {`,
    `    this.choreography = choreography`,
    `  }`,
    ``,
    `  next<A extends IActor<NOCARE>>(`,
    `    to: ContextOrg<Z, V>,`,
    `    actor: A,`,
    `    scenario: ScenarioOrg<Z, V>`,
    `  ): Promise<ContextOrg<Z, V>> {`,
    `    const { scene, course: _course, directive: _directive, ...values } = to`,
    `    const behavior = this.choreography.behavior(actor as unknown as Actor, scenario) as Record<`,
    `      string,`,
    `      unknown`,
    `    >`,
    `    const action = hasOwn(behavior, String(scene)) ? behavior[String(scene)] : undefined`,
    `    if (typeof action !== "function") {`,
    `      return Promise.reject(`,
    `        new Error(\`no behavior for \${scenario.domain}.\${scenario.usecase}.\${String(scene)}\`)`,
    `      )`,
    `    }`,
    `    return (action as (values: NOCARE) => Promise<ContextOrg<Z, V>>)(values)`,
    `  }`,
    ``,
    `  unauthorized<A extends IActor<NOCARE>, S extends ScenarioOrg<Z, V>>(`,
    `    actor: A,`,
    `    course: Courses,`,
    `    scene: string,`,
    `    scenario: S`,
    `  ): Promise<ContextOrg<Z, V>> | undefined {`,
    pick(
      l,
      `    // ゴールで終えるのは、サインインしていない人が断られたときだけ（ほかの種別は undefined。ライブラリが断りで reject する）`,
      `    // End with a goal only when someone not signed in is refused (other kinds: undefined, and the library rejects)`
    ),
    `    if (!isUnauthenticated(actor as unknown as Actor)) return undefined`,
    `    const table = this.choreography.behavior(actor as unknown as Actor, scenario).unauthorized`,
    `    const byCourse = course === "basics" || course === "alternatives" ? table?.[course] : undefined`,
    `    const goal = byCourse !== undefined && hasOwn(byCourse, scene) ? byCourse[scene] : undefined`,
    `    return typeof goal === "function" ? scenario.just(goal()) : undefined`,
    `  }`,
    ``,
    `  complete<`,
    `    A extends IActor<NOCARE>,`,
    `    R extends DomainRequirements,`,
    `    RD extends keyof R,`,
    `    RU extends keyof R[RD]`,
    `  >(withResult: InteractResult<R, RD, RU, A, Z, V>): void {`,
    `    if (withResult.type === InteractResultType.success) {`,
    `      const { scene, course: _course, directive: _directive, ...values } =`,
    `        withResult.lastSceneContext`,
    `      const mutation = this.choreography.mutation?.(withResult.actor as unknown as Actor) as`,
    `        | Record<string, ((values: NOCARE) => void) | undefined>`,
    `        | undefined`,
    `      mutation?.[String(scene)]?.(values)`,
    `    } else {`,
    `      this.choreography.rewind?.(withResult.error)`,
    `    }`,
    `  }`,
    `}`
  ])
}

/** 土台: フロントからバックエンドへの口の型と、`notImplemented`（`shared/handOverToBackend.ts`。init.md の 6 節） */
export function sharedHandOverText(o: InitBaseOptions): string {
  const { language: l } = o
  const B = baseFilesOf(o)
  const self = B.sharedHandOver
  return text([
    `import type { Scenes } from "@robustive/robustive-ts"`,
    `import type { Context, Scenario } from ${from(self, B.scenarioDelegate)}`,
    ``,
    pick(
      l,
      `/** フロントからバックエンドへ渡す要求（入口のシーンと、その値） */`,
      `/** A request from the frontend to the backend (the endpoint scene and its values) */`
    ),
    `export type UsecaseRequest = {`,
    `  readonly domain: string`,
    `  readonly usecase: string`,
    `  readonly course: string`,
    `  readonly scene: string`,
    `  readonly values: Readonly<Record<string, unknown>>`,
    pick(
      l,
      `  /** シナリオの id（フロントとバックエンドの記録を結ぶ） */`,
      `  /** The scenario id (ties the frontend and backend records together) */`
    ),
    `  readonly id: string`,
    `}`,
    ``,
    pick(
      l,
      `/** バックエンドの応答（本文は、ゴールのコンテキストか、誤りの形） */`,
      `/** A backend response (the body is a goal context, or an error) */`
    ),
    `export type UsecaseResponse = { readonly status: number; readonly body: unknown }`,
    ``,
    `/**`,
    ...(l === "ja"
      ? [
          ` * 外から来た値から捨てる鍵。\`scene\`、\`course\`、\`directive\` は、Robustive-ts がコンテキストの印として読む（とくに`,
          ` * \`directive\` があると、どのシーンも動かさずに、その値が結果になる）。\`meta\` は、要求の控えの置き場として取っておく。`,
          ` * \`__proto__\`、\`constructor\`、\`prototype\` は、値を写す所（\`Object.assign\` など）で、プロトタイプを変えうる`
        ]
      : [
          ` * The keys dropped from values that come from outside. Robustive-ts reads \`scene\`, \`course\`, and \`directive\` as the`,
          ` * marks of a context (with \`directive\`, the values become the result without running any scene). \`meta\` is kept free`,
          ` * for the request's own record. \`__proto__\`, \`constructor\`, and \`prototype\` may change a prototype where values are`,
          ` * copied (\`Object.assign\` and the like)`
        ]),
    ` */`,
    `const DROPPED_KEYS: ReadonlySet<string> = new Set([`,
    `  "meta",`,
    `  "scene",`,
    `  "course",`,
    `  "directive",`,
    `  "__proto__",`,
    `  "constructor",`,
    `  "prototype"`,
    `])`,
    ``,
    pick(
      l,
      `/** 外から来た値（物）の、捨てる鍵を除いた写し。物でない（\`null\`、配列、文字など）なら undefined */`,
      `/** A copy of values from outside (an object) without the dropped keys. undefined if it is not an object (\`null\`, an array, a string, …) */`
    ),
    `export function withoutDroppedKeys(values: unknown): Record<string, unknown> | undefined {`,
    `  if (typeof values !== "object" || values === null || Array.isArray(values)) return undefined`,
    `  const kept: Record<string, unknown> = {}`,
    `  for (const [key, value] of Object.entries(values)) {`,
    `    if (!DROPPED_KEYS.has(key)) kept[key] = value`,
    `  }`,
    `  return kept`,
    `}`,
    ``,
    `/**`,
    pick(
      l,
      ` * フロントからバックエンドへ届ける口。届け方（HTTP、試験の中の直のつなぎ）は、プロダクトが決める。`,
      ` * The port from the frontend to the backend. The product decides how it is delivered (HTTP, a direct call in tests).`
    ),
    pick(
      l,
      ` * アクターは渡さない（バックエンドが、要求から決める）`,
      ` * The actor is not sent (the backend decides it from the request)`
    ),
    ` */`,
    `export type BackendPort = (request: UsecaseRequest) => Promise<UsecaseResponse>`,
    ``,
    `/**`,
    pick(
      l,
      ` * behavior が、入口のシーンを、バックエンドへ渡す口の型（\`frontend.handOverToBackend(scenario.basics.<シーン>({ … }), scenario)\`）。`,
      ` * The port a behavior uses to hand an endpoint scene to the backend (\`frontend.handOverToBackend(scenario.basics.<scene>({ … }), scenario)\`).`
    ),
    pick(
      l,
      ` * 受けるのは、入口の型 E の名前のシーンだけ（入口でないシーンとゴールは、型の検査で止まる）。`,
      ` * It takes only the scenes named in the endpoint type E (other scenes and goals stop the type check).`
    ),
    pick(
      l,
      ` * バックエンドが返したゴールで、フロントのシナリオを続ける`,
      ` * The frontend scenario goes on with the goal the backend returns`
    ),
    ` */`,
    `export type HandOverToBackend<Z extends Scenes, E> = (`,
    `  entry: Extract<Context<Z>, { readonly scene: keyof E }>,`,
    `  scenario: Scenario<Z>`,
    `) => Promise<Context<Z>>`,
    ``,
    pick(
      l,
      `/** 本文がゴールでない応答（\`status\` は、応答の状態の番号） */`,
      `/** A response whose body is not a goal (\`status\` is the response status code) */`
    ),
    `export class UsecaseApiError extends Error {`,
    `  override readonly name = "UsecaseApiError"`,
    `  readonly status: number`,
    ``,
    `  constructor(status: number) {`,
    `    super(\`the backend answered without a goal (status \${status})\`)`,
    `    this.status = status`,
    `  }`,
    `}`,
    ``,
    `/**`,
    pick(
      l,
      ` * この側では使わない依存（バックエンドでの \`frontend\`、フロントでの \`backend\`）。触ると、何でも返し、呼ぶと投げる`,
      ` * Dependencies not used on this side (\`frontend\` on the backend, \`backend\` on the frontend). Reading returns anything;`
    ),
    ...(l === "ja" ? [] : [` * calling throws`]),
    ` */`,
    `export function notImplemented<T extends object>(): T {`,
    `  const proxy = (path: string): T =>`,
    `    new Proxy(() => {}, {`,
    `      get(_target, prop) {`,
    `        if (prop === "then") return undefined`,
    `        return proxy(path === "" ? String(prop) : \`\${path}.\${String(prop)}\`)`,
    `      },`,
    `      apply() {`,
    `        throw new Error(\`not available on this side: \${path}\`)`,
    `      }`,
    `    }) as T`,
    `  return proxy("")`,
    `}`
  ])
}

/**
 * 入口の表の形を確かめる型（`EntryCourse`、`EntryNames`、`Endpoints`）の行。1 つのフォルダの形は `shared/endpoints.ts` に、
 * プロジェクトを分けた形は、約束の根の `<usecases>/endpoints.ts` に置く（projects.md の 7 節）。nameLines は、型の名前の決まりの行
 */
function endpointTypeLines(l: InitLanguage, nameLines: readonly string[]): string[] {
  return [
    pick(l, `/** 入口になれるコース */`, `/** The courses an endpoint can be in */`),
    `export type EntryCourse = "basics" | "alternatives"`,
    ``,
    pick(
      l,
      `/** コース C のシーンの名前（シーンの無いコース \`empty\` には、名前が無い） */`,
      `/** The scene names of course C (an empty course has none) */`
    ),
    `type SceneNamesIn<Z extends Scenes, C extends EntryCourse> = string extends keyof Z[C]`,
    `  ? never`,
    `  : Extract<keyof Z[C], string>`,
    ``,
    pick(
      l,
      `/** 入口になれる名前（basics と alternatives のシーンの名前） */`,
      `/** The names that can be endpoints (the basics and alternatives scenes) */`
    ),
    `export type EntryNames<Z extends Scenes> =`,
    `  | SceneNamesIn<Z, "basics">`,
    `  | SceneNamesIn<Z, "alternatives">`,
    ``,
    `/**`,
    pick(
      l,
      ` * 入口の型（入口のシーンの名前 → 外から来る値の形）。値の形は、同じ名前のシーンの値の型から導く`,
      ` * The endpoint type (endpoint scene name → the shape of the values from outside). Derive the shapes from the values of`
    ),
    pick(
      l,
      ` * （\`Pick<XxxScenes["basics"], typeof EB.<シーン>>\`）。シーンに無い名前は、値が \`never\` になり、書けない。`,
      ` * the scenes of the same names (\`Pick<XxxScenes["basics"], typeof EB.<scene>>\`). A name that is not a scene can't be written.`
    ),
    ...nameLines,
    ` */`,
    `export type Endpoints<`,
    `  Z extends Scenes,`,
    `  E extends { [K in keyof E]: K extends EntryNames<Z> ? object : never }`,
    `> = E`,
    ``
  ]
}

/** 土台: 入口の型（`shared/endpoints.ts`。init.md の 6 節。SPEC 8.6 節の、入口の形） */
export function endpointsText(o: InitBaseOptions): string {
  const { language: l } = o
  const B = baseFilesOf(o)
  const self = B.endpoints
  // プロジェクトを分けた形: 入口の表の形を確かめる型は、約束の根から読み込む（向きは、フロント → 約束の根だけ。projects.md の 7 節）
  const split = o.roots !== undefined
  const contract = usecasesFiles(o.paths).endpoints
  return text([
    `import type { AuthorizedKinds, EntriesOf, Scenes } from "@robustive/robustive-ts"`,
    ...(split ? [`import type { EntryCourse } from ${from(self, contract)}`] : []),
    `import { type Actor, isUnauthenticated } from ${from(self, B.actors)}`,
    `import type { Context } from ${from(self, B.scenarioDelegate)}`,
    ``,
    `/*`,
    ...(l === "ja"
      ? [
          ` * 入口（\`endpoints\`）。バックエンドの口が、外から受けるシーンを、behavior が書いた入口だけに絞る。`,
          ` * 口は、最初の 1 歩だけ、シーンの処理ではなく、\`endpoints\` の、同じコースの表の、同じ名前の関数を、確かめる前の値と`,
          ` * アクターで呼ぶ（アクターの型は、宣言 \`static authorizations\` で、そのシーンを始められる種別に絞ってある。断られた`,
          ` * アクターは、入口まで来ない）。入口は、来た値の形だけを確かめて、同じ名前のシーンへ進む（データを読まない、書かない、`,
          ` * 権限を確かめない）。形が悪ければ、\`InvalidEntryValues\` を投げる（口は 400）。名義と権限は、同じ名前のシーンの処理が`,
          ` * 確かめる。入口に無いシーンは、だれが送っても、無いシーン（口は 404）`
        ]
      : [
          ` * Endpoints (\`endpoints\`). The backend API accepts from outside only the scenes a behavior lists as endpoints.`,
          ` * For the first step only, the API calls the function of the same name in the same course of \`endpoints\`, with the`,
          ` * unchecked values and the actor, instead of the scene handler (the actor's type is narrowed, by the declaration`,
          ` * \`static authorizations\`, to the kinds that may start that scene; a refused actor never reaches an endpoint). An`,
          ` * endpoint only checks the shape of the values and goes on to the scene of the same name (it reads no data, writes`,
          ` * nothing, and checks no permission). If the shape is wrong, it throws \`InvalidEntryValues\` (the API answers 400).`,
          ` * The handler of that scene checks identity and permissions. A scene that is not an endpoint is not found, whoever`,
          ` * sends it (the API answers 404)`
        ]),
    ` */`,
    ``,
    ...(split
      ? [
          pick(
            l,
            `/** 入口の表の形を確かめる型（約束の根の \`endpoints.ts\` にある。ここからも読み込めるよう、出し直す） */`,
            `/** The types that check the shape of an endpoint table (in \`endpoints.ts\` of the contract; re-exported from here) */`
          ),
          `export type { Endpoints, EntryCourse, EntryNames } from ${from(self, contract)}`,
          ``
        ]
      : endpointTypeLines(l, [
          pick(
            l,
            ` * 名前は \`<ユースケース（頭を大文字）>Endpoints\`（robustive-harness-ts が、この名前と、\`WithEndpoints\` の 3 つめの型引数で読む）`,
            ` * Name it \`<UseCase>Endpoints\` (robustive-harness-ts reads this name and the third type argument of \`WithEndpoints\`)`
          )
        ])),
    pick(
      l,
      `/** 確かめる前の値（項目の名前は、入口の型のとおり。値は、まだ信頼しない） */`,
      `/** The unchecked values (the field names follow the endpoint type; the values are not trusted yet) */`
    ),
    `export type RawOf<V> = { readonly [K in keyof V]?: unknown }`,
    ``,
    pick(
      l,
      `/** 入口の型 E の名前のうち、コース C にあるもの */`,
      `/** The names in the endpoint type E that are in course C */`
    ),
    `type EntryNamesIn<Z extends Scenes, E, C extends EntryCourse> = string extends keyof Z[C]`,
    `  ? never`,
    `  : Extract<keyof E, keyof Z[C]>`,
    ``,
    pick(
      l,
      `/** 宣言 T（\`static authorizations\` の型）で、コース C のシーン S を始められる種別（どの種別も並べていなければ never） */`,
      `/** The kinds that may start scene S of course C in the declaration T (the type of \`static authorizations\`; never if none) */`
    ),
    `type EntryKinds<T, C extends EntryCourse, S> =`,
    `  S extends EntriesOf<T, C> ? AuthorizedKinds<T, C, S> : never`,
    ``,
    pick(
      l,
      `/** 宣言 T で、コース C のシーン S を始められるアクター（種別で絞った型） */`,
      `/** The actors that may start scene S of course C in the declaration T (narrowed by kind) */`
    ),
    `export type EntryActor<T, C extends EntryCourse, S> = Extract<`,
    `  Actor,`,
    `  { readonly kind: EntryKinds<T, C, S> }`,
    `>`,
    ``,
    pick(
      l,
      `/** 1 つのコースの、入口の関数の表（確かめる前の値と、そのシーンを始められるアクターを受ける） */`,
      `/** The endpoint functions of one course (they take the unchecked values and an actor that may start the scene) */`
    ),
    `type CourseHandlers<Z extends Scenes, E, T, C extends EntryCourse> = {`,
    `  readonly [K in EntryNamesIn<Z, E, C>]: (`,
    `    raw: RawOf<E[K]>,`,
    `    actor: EntryActor<T, C, K>`,
    `  ) => Promise<Context<Z>>`,
    `}`,
    ``,
    pick(
      l,
      `/** 入口の関数の表（コースごと。入口の無いコースは、書かない） */`,
      `/** The endpoint functions per course (a course with no endpoint is not written) */`
    ),
    `export type EndpointHandlers<Z extends Scenes, E, T> = {`,
    `  readonly [C in EntryCourse as [EntryNamesIn<Z, E, C>] extends [never]`,
    `    ? never`,
    `    : C]: CourseHandlers<Z, E, T, C>`,
    `}`,
    ``,
    `/**`,
    pick(
      l,
      ` * \`endpoints\` を持つ behavior（\`create…Behavior\` の返り値の型。書き漏れと、余りは、型の検査で止まる）。`,
      ` * A behavior with \`endpoints\` (the return type of \`create…Behavior\`; a missing or extra one stops the type check).`
    ),
    pick(
      l,
      ` * T は、Scenario のクラスの宣言の型（\`typeof XxxScenario.authorizations\`）。入口の関数の \`actor\` の型を、そこから絞る`,
      ` * T is the type of the Scenario class's declaration (\`typeof XxxScenario.authorizations\`); it narrows each \`actor\``
    ),
    ` */`,
    `export type WithEndpoints<B, Z extends Scenes, E, T> = B & {`,
    `  readonly endpoints: EndpointHandlers<Z, E, T>`,
    `}`,
    ``,
    pick(
      l,
      `/** 入力の無い入口: 値を読まずに進む（\`[EB.<シーン>]: noInput(() => scenario.just(scenario.basics.<シーン>()))\`） */`,
      `/** An endpoint with no input: goes on without reading values (\`[EB.<scene>]: noInput(() => scenario.just(scenario.basics.<scene>()))\`) */`
    ),
    `export function noInput<C>(next: () => Promise<C>): (raw: unknown) => Promise<C> {`,
    `  return () => next()`,
    `}`,
    ``,
    pick(
      l,
      `/** 入口が、来た値の形を断った（口は 400。\`what\` は、どの項目か） */`,
      `/** An endpoint refused the shape of the values (the API answers 400; \`what\` names the field) */`
    ),
    `export class InvalidEntryValues extends Error {`,
    `  override readonly name = "InvalidEntryValues"`,
    `  readonly what: string`,
    ``,
    `  constructor(what: string) {`,
    `    super(\`invalid entry values: \${what}\`)`,
    `    this.what = what`,
    `  }`,
    `}`,
    ``,
    pick(
      l,
      `/** 入口に無いシーンを、外から始めようとした（口は 404） */`,
      `/** Someone tried to start, from outside, a scene that is not an endpoint (the API answers 404) */`
    ),
    `export class EndpointNotFound extends Error {`,
    `  override readonly name = "EndpointNotFound"`,
    `  readonly path: string`,
    ``,
    pick(
      l,
      `  /** path は \`<ドメイン>.<ユースケース>.endpoints.<コース>.<シーン>\` */`,
      `  /** path is \`<domain>.<usecase>.endpoints.<course>.<scene>\` */`
    ),
    `  constructor(path: string) {`,
    `    super(\`no endpoint: \${path}\`)`,
    `    this.path = path`,
    `  }`,
    `}`,
    ``,
    `const hasOwn = (target: object, key: string): boolean =>`,
    `  Object.prototype.hasOwnProperty.call(target, key)`,
    ``,
    pick(
      l,
      `/** 種別で断ったときの応答（サインインしていない人は 401。サインインすれば解ける。ほかの種別は 403） */`,
      `/** The answer to a refusal by kind (401 for someone not signed in: signing in solves it; 403 for any other kind) */`
    ),
    `export type ActorRefusal =`,
    `  | { readonly status: 401; readonly code: "unauthorized" }`,
    `  | { readonly status: 403; readonly code: "forbidden" }`,
    ``,
    `/**`,
    pick(
      l,
      ` * アクターの種別で断ったときの応答（宣言でライブラリが断るときと、シーンの本体が断るときで、同じ答え）。サインインして`,
      ` * The answer when an actor is refused by kind (the same whether the library refuses by the declaration or a scene does).`
    ),
    pick(
      l,
      ` * いない人（\`isUnauthenticated\`。設定の \`subjects.actors\` の \`signsInAs\`）は 401`,
      ` * Someone not signed in (\`isUnauthenticated\`: \`signsInAs\` in \`subjects.actors\` of the config) gets 401`
    ),
    ` */`,
    `export function actorRefusalOf(actor: Actor): ActorRefusal {`,
    `  return isUnauthenticated(actor)`,
    `    ? { status: 401, code: "unauthorized" }`,
    `    : { status: 403, code: "forbidden" }`,
    `}`,
    ``,
    pick(
      l,
      `/** シーンの本体が、宣言の確かめ（\`canBeInteractedBy\`）で、アクターを断った（口は、\`refusal\` の番号） */`,
      `/** A scene refused the actor by the declaration (\`canBeInteractedBy\`; the API answers with the status of \`refusal\`) */`
    ),
    `export class EntryRefused extends Error {`,
    `  override readonly name = "EntryRefused"`,
    `  readonly scene: string`,
    `  readonly refusal: ActorRefusal`,
    ``,
    `  constructor(scene: string, refusal: ActorRefusal) {`,
    `    super(\`refused at \${scene} (status \${refusal.status})\`)`,
    `    this.scene = scene`,
    `    this.refusal = refusal`,
    `  }`,
    `}`,
    ``,
    pick(
      l,
      `/** 宣言の確かめで断るときの誤り（\`return Promise.reject(entryRefusalOf(actor, B.<シーン>))\`） */`,
      `/** The error for a refusal by the declaration (\`return Promise.reject(entryRefusalOf(actor, B.<scene>))\`) */`
    ),
    `export function entryRefusalOf(actor: Actor, scene: string): EntryRefused {`,
    `  return new EntryRefused(scene, actorRefusalOf(actor))`,
    `}`,
    ``,
    pick(
      l,
      `/** 始めるシーン 1 つの宣言。\`canBeInteractedBy\` は、型の述語で、アクターを、そのシーンを並べた種別（A）に絞る */`,
      `/** One scene's declaration. \`canBeInteractedBy\` is a type predicate: it narrows the actor to the kinds that list the scene (A) */`
    ),
    `export type Entrypoint<A extends Actor = Actor> = {`,
    `  readonly canBeInteractedBy: (actor: Actor) => actor is A`,
    `}`,
    ``,
    pick(
      l,
      `/** 宣言 T の、始めるシーンの表（コースごと。並べていない名前は、型の誤り） */`,
      `/** The scenes the declaration T lets start, per course (a name it does not list is a type error) */`
    ),
    `export type Entrypoints<T> = {`,
    `  readonly [C in EntryCourse]: {`,
    `    readonly [S in EntriesOf<T, C> & string]: Entrypoint<EntryActor<T, C, S>>`,
    `  }`,
    `}`,
    ``,
    pick(
      l,
      `/** 宣言の、1 つのコースの表（どれかの種別が並べているシーンごとに、1 つの \`Entrypoint\`） */`,
      `/** One course of the declaration (one \`Entrypoint\` per scene that some kind lists) */`
    ),
    `function entrypointsIn(authorizations: object, course: EntryCourse): Record<string, Entrypoint> {`,
    `  const listed = (kind: string, scene: string): boolean => {`,
    `    if (!hasOwn(authorizations, kind)) return false`,
    `    const courses: unknown = Reflect.get(authorizations, kind)`,
    `    if (typeof courses !== "object" || courses === null || !hasOwn(courses, course)) return false`,
    `    const names: unknown = Reflect.get(courses, course)`,
    `    return Array.isArray(names) && names.includes(scene)`,
    `  }`,
    `  const table: Record<string, Entrypoint> = {}`,
    `  for (const kind of Object.keys(authorizations)) {`,
    `    const courses: unknown = Reflect.get(authorizations, kind)`,
    `    if (typeof courses !== "object" || courses === null || !hasOwn(courses, course)) continue`,
    `    const scenes: unknown = Reflect.get(courses, course)`,
    `    if (!Array.isArray(scenes)) continue`,
    `    for (const scene of scenes) {`,
    `      if (typeof scene !== "string" || hasOwn(table, scene)) continue`,
    `      table[scene] = {`,
    `        canBeInteractedBy: (actor: Actor): actor is Actor => listed(actor.kind, scene)`,
    `      }`,
    `    }`,
    `  }`,
    `  return table`,
    `}`,
    ``,
    `/**`,
    pick(
      l,
      ` * Scenario のクラスの宣言（\`static authorizations\`）を読む: \`const entrypoints = entrypointsOf(XxxScenario)\`。シーンの本体は、`,
      ` * Reads a Scenario class's declaration (\`static authorizations\`): \`const entrypoints = entrypointsOf(XxxScenario)\`. A scene`
    ),
    pick(
      l,
      ` * \`entrypoints.<コース>[B.<シーン>].canBeInteractedBy(actor)\` でアクターの型を絞ってから、名義を取る。絞れなければ、`,
      ` * narrows the actor with \`entrypoints.<course>[B.<scene>].canBeInteractedBy(actor)\` before it takes the identity. If it`
    ),
    pick(
      l,
      ` * \`entryRefusalOf\` で断る（behavior に、種別の名前を書かない。実行時も、宣言を読んで判定する）`,
      ` * can't, it refuses with \`entryRefusalOf\` (no kind names in a behavior; at run time too, it reads the declaration)`
    ),
    ` */`,
    `export function entrypointsOf<T extends object>(scenario: {`,
    `  readonly authorizations: T`,
    `}): Entrypoints<T>`,
    `export function entrypointsOf(scenario: { readonly authorizations: object }): {`,
    `  readonly basics: Record<string, Entrypoint>`,
    `  readonly alternatives: Record<string, Entrypoint>`,
    `} {`,
    `  return {`,
    `    basics: entrypointsIn(scenario.authorizations, "basics"),`,
    `    alternatives: entrypointsIn(scenario.authorizations, "alternatives")`,
    `  }`,
    `}`,
    ``,
    pick(
      l,
      `/** behavior の \`endpoints\` から、コースと名前で、入口の関数を引く（無ければ undefined） */`,
      `/** Looks up an endpoint function in a behavior's \`endpoints\` by course and name (undefined if there is none) */`
    ),
    `export function endpointOf(`,
    `  behavior: object,`,
    `  course: string,`,
    `  scene: string`,
    `): ((raw: Readonly<Record<string, unknown>>, actor: Actor) => Promise<unknown>) | undefined {`,
    `  if (!hasOwn(behavior, "endpoints")) return undefined`,
    `  const endpoints: unknown = Reflect.get(behavior, "endpoints")`,
    `  if (typeof endpoints !== "object" || endpoints === null || !hasOwn(endpoints, course)) {`,
    `    return undefined`,
    `  }`,
    `  const table: unknown = Reflect.get(endpoints, course)`,
    `  if (typeof table !== "object" || table === null || !hasOwn(table, scene)) return undefined`,
    `  const endpoint: unknown = Reflect.get(table, scene)`,
    `  return typeof endpoint === "function"`,
    `    ? (endpoint as (raw: Readonly<Record<string, unknown>>, actor: Actor) => Promise<unknown>)`,
    `    : undefined`,
    `}`
  ])
}

/**
 * 土台: 約束の根の、入口の表の形を確かめる型（`<usecases>/endpoints.ts`。projects.md の 7 節、13.2 節。プロジェクトを分けた形
 * だけ）。`<ユースケース>.endpoints.ts` が読み込む。約束の根の外のファイルを、読み込まない
 */
export function contractEndpointsText({ language: l }: InitBaseOptions): string {
  return text([
    `import type { Scenes } from "@robustive/robustive-ts"`,
    ``,
    `/*`,
    ...(l === "ja"
      ? [
          ` * 入口の表の形を確かめる型。入口の型（\`<ドメイン>/<ユースケース>.endpoints.ts\` の \`<Usecase>Endpoints\`）が読み込む。`,
          ` * 入口の関数の表の型（\`WithEndpoints\` など）は、フロントの \`shared/endpoints.ts\` にある。このフォルダ（約束）のファイルは、`,
          ` * フロントのファイルを読み込まない`
        ]
      : [
          ` * The types that check the shape of an endpoint table. The endpoint types (\`<Usecase>Endpoints\` in`,
          ` * \`<domain>/<usecase>.endpoints.ts\`) import them. The types of the endpoint functions (\`WithEndpoints\` and others) are in`,
          ` * \`shared/endpoints.ts\` of each frontend. The files of this folder (the contract) import no frontend file`
        ]),
    ` */`,
    ``,
    ...endpointTypeLines(l, [
      pick(
        l,
        ` * 名前は \`<ユースケース（頭を大文字）>Endpoints\` で、\`<ユースケース>.endpoints.ts\` に書く（robustive-harness-ts が、この名前で読む）`,
        ` * Name it \`<UseCase>Endpoints\` and write it in \`<usecase>.endpoints.ts\` (robustive-harness-ts reads this name)`
      )
    ]).slice(0, -1)
  ])
}

/** 土台のうち、フロントとバックエンドで共通のファイル */
export const sharedFiles = (o: InitBaseOptions) => {
  const B = baseFilesOf(o)
  return [
    { path: B.scenarioDelegate, text: scenarioDelegateText(o) },
    { path: B.sharedHandOver, text: sharedHandOverText(o) },
    { path: B.endpoints, text: endpointsText(o) }
  ]
}
