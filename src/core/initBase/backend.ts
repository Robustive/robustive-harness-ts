import {
  BASE_FILES,
  choreographiesTable,
  from,
  type InitBaseOptions,
  pick,
  text,
  usecasesFiles
} from "./common.js"

/**
 * 土台: バックエンドの口（`backend/usecaseApi.ts`。init.md の 6 節。バックエンドが TypeScript のときだけ）。
 * 受けるのは、behavior の `endpoints` に書いた入口のシーンだけ（SPEC 8.6 節、8.10 節）
 */
export function usecaseApiText({ language: l, paths }: InitBaseOptions): string {
  const self = BASE_FILES.usecaseApi
  const u = usecasesFiles(paths)
  return text([
    `import {`,
    `  ActorNotAuthorizedToInteractIn,`,
    `  type Context as ContextOrg,`,
    `  type Courses,`,
    `  type DelegateProvider,`,
    `  type DomainRequirements,`,
    `  type IActor,`,
    `  type InteractResult,`,
    `  type IScenarioDelegate,`,
    `  InteractResultType,`,
    `  type NOCARE,`,
    `  type Scenario as ScenarioOrg,`,
    `  ScenarioDelegateWrapper,`,
    `  type Scenes as ScenesOrg`,
    `} from "@robustive/robustive-ts"`,
    `import type { Actor } from ${from(self, BASE_FILES.actors)}`,
    `import {`,
    `  type Directive,`,
    `  type DomainKeys,`,
    `  R,`,
    `  type Requirements,`,
    `  type Scenes,`,
    `  type UsecaseKeys`,
    `} from ${from(self, u.index)}`,
    `import {`,
    `  type ActorRefusal,`,
    `  actorRefusalOf,`,
    `  EndpointNotFound,`,
    `  endpointOf,`,
    `  EntryRefused,`,
    `  InvalidEntryValues`,
    `} from ${from(self, BASE_FILES.endpoints)}`,
    `import {`,
    `  type UsecaseRequest,`,
    `  type UsecaseResponse,`,
    `  withoutDroppedKeys`,
    `} from ${from(self, BASE_FILES.sharedHandOver)}`,
    `import { type Choreography, ScenarioDelegate } from ${from(self, BASE_FILES.scenarioDelegate)}`,
    ``,
    pick(
      l,
      `/** バックエンドの choreography の表の形（抜けは、型の検査で止まる） */`,
      `/** The form of the backend choreography table (a missing one stops the type check) */`
    ),
    `export type BackendChoreographies = {`,
    `  [D in DomainKeys]: {`,
    `    [U in UsecaseKeys<D>]: () => Choreography<D, U, Scenes<D, U>, Directive<D, U>>`,
    `  }`,
    `}`,
    ``,
    pick(
      l,
      `/** 1 回の実行の記録（通ったシーンの名前。値は入れない） */`,
      `/** The record of one run (the names of the scenes it passed; no values) */`
    ),
    `export type CompletionRecord = {`,
    `  readonly usecase: string`,
    `  readonly result: "success" | "failure"`,
    `  readonly scenes: readonly string[]`,
    pick(
      l,
      `  /** 失敗の誤りの名前（\`EndpointNotFound\`、\`InvalidEntryValues\` など） */`,
      `  /** The name of the error on failure (\`EndpointNotFound\`, \`InvalidEntryValues\`, and so on) */`
    ),
    `  readonly error?: string`,
    `}`,
    ``,
    `/**`,
    ...(l === "ja"
      ? [
          ` * バックエンドの委譲。外から始めた実行の、最初の 1 歩だけ、シーンの処理ではなく、behavior の \`endpoints\` の入口の関数を`,
          ` * 呼ぶ（来た値の形を確かめて、同じ名前のシーンを返す）。入口に無いシーンは、\`EndpointNotFound\` で断る（だれが送っても。`,
          ` * 権限で断られたときも、先に入口を見る）。2 歩目からは、ふつうに進む`
        ]
      : [
          ` * The backend delegate. For the first step of a run started from outside only, it calls the endpoint function in the`,
          ` * behavior's \`endpoints\` instead of the scene handler (it checks the shape of the values and returns the scene of the`,
          ` * same name). A scene that is not an endpoint is refused with \`EndpointNotFound\` (whoever sends it; also when the start`,
          ` * is refused by permissions, the endpoint is checked first). From the second step on, it runs as usual`
        ]),
    ` */`,
    `class BackendScenarioDelegate<`,
    `  D extends DomainKeys,`,
    `  U extends UsecaseKeys<D>,`,
    `  Z extends Scenes<D, U>,`,
    `  V extends Directive<D, U>`,
    `> extends ScenarioDelegate<D, U, Z, V> {`,
    `  private entryPending = true`,
    ``,
    `  private notFound(scenario: ScenarioOrg<Z, V>, course: string, scene: string): EndpointNotFound {`,
    `    return new EndpointNotFound(`,
    `      \`\${scenario.domain}.\${scenario.usecase}.endpoints.\${course}.\${scene}\``,
    `    )`,
    `  }`,
    ``,
    `  override next<A extends IActor<NOCARE>>(`,
    `    to: ContextOrg<Z, V>,`,
    `    actor: A,`,
    `    scenario: ScenarioOrg<Z, V>`,
    `  ): Promise<ContextOrg<Z, V>> {`,
    `    if (!this.entryPending) return super.next(to, actor, scenario)`,
    `    this.entryPending = false`,
    `    const { scene, course, directive: _directive, ...values } = to`,
    `    const behavior = this.choreography.behavior(actor as unknown as Actor, scenario)`,
    `    const endpoint = endpointOf(behavior, String(course), String(scene))`,
    `    if (endpoint === undefined) {`,
    `      return Promise.reject(this.notFound(scenario, String(course), String(scene)))`,
    `    }`,
    pick(
      l,
      `    // 入口には、いつも物と、アクターを渡す（値は、まだ信頼しない。形は、入口が確かめる。アクターは、宣言で通った種別）`,
      `    // Always pass an object and the actor to the endpoint (the values are not trusted yet; the endpoint checks the shape.`
    ),
    ...(l === "ja" ? [] : [`    // The actor is of a kind the declaration let through)`]),
    `    return endpoint(values, actor as unknown as Actor) as Promise<ContextOrg<Z, V>>`,
    `  }`,
    ``,
    `  override unauthorized<A extends IActor<NOCARE>, S extends ScenarioOrg<Z, V>>(`,
    `    actor: A,`,
    `    course: Courses,`,
    `    scene: string,`,
    `    scenario: S`,
    `  ): Promise<ContextOrg<Z, V>> | undefined {`,
    pick(
      l,
      `    // 入口に無いシーンは、権限の断りより先に、無いシーンにする（だれが送っても 404。在ることを漏らさない）`,
      `    // A scene that is not an endpoint is not found, before the permission refusal (404 for anyone; don't leak it exists)`
    ),
    `    const behavior = this.choreography.behavior(actor as unknown as Actor, scenario)`,
    `    if (endpointOf(behavior, course, scene) === undefined) {`,
    `      return Promise.reject(this.notFound(scenario, course, scene))`,
    `    }`,
    `    return super.unauthorized(actor, course, scene, scenario)`,
    `  }`,
    `}`,
    ``,
    pick(
      l,
      `/** 終わったときに、記録を渡す（Robustive-ts の \`ScenarioDelegateWrapper\`） */`,
      `/** Hands over the record when a run ends (Robustive-ts \`ScenarioDelegateWrapper\`) */`
    ),
    `class Recorded<Z extends ScenesOrg, V> extends ScenarioDelegateWrapper<Z, V> {`,
    `  private readonly record: (record: CompletionRecord) => void`,
    ``,
    `  constructor(inner: IScenarioDelegate<Z, V>, record: (record: CompletionRecord) => void) {`,
    `    super(inner)`,
    `    this.record = record`,
    `  }`,
    ``,
    `  override complete<`,
    `    A extends IActor<NOCARE>,`,
    `    RR extends DomainRequirements,`,
    `    D extends keyof RR,`,
    `    U extends keyof RR[D]`,
    `  >(withResult: InteractResult<RR, D, U, A, Z, V>): void {`,
    `    super.complete(withResult)`,
    `    this.record({`,
    `      usecase: \`\${String(withResult.domain)}.\${String(withResult.usecase)}\`,`,
    `      result: withResult.type === InteractResultType.success ? "success" : "failure",`,
    `      scenes: withResult.performedScenario.map((context) => String(context.scene)),`,
    `      ...(withResult.type === InteractResultType.failure`,
    `        ? { error: withResult.error?.name ?? "Error" }`,
    `        : {})`,
    `    })`,
    `  }`,
    `}`,
    ``,
    pick(
      l,
      `/** 実行の結果のうち、ここで使う形（ユースケースが 0 個でも、型が付くように） */`,
      `/** The part of a run's result used here (so that it has a type even with no use cases) */`
    ),
    `type Outcome =`,
    `  | { readonly type: "success"; readonly unauthorized?: true; readonly lastSceneContext: object }`,
    `  | { readonly type: "failure"; readonly error: Error }`,
    ``,
    `const notFound: UsecaseResponse = { status: 404, body: { error: "notFound" } }`,
    `const invalid: UsecaseResponse = { status: 400, body: { error: "invalid" } }`,
    ``,
    pick(
      l,
      `/** 外から始められるコース（\`goals\` から始めると、どのシーンも動かさずに、渡した値が結果になる） */`,
      `/** The courses a run may start in from outside (starting in \`goals\` makes the values the result without running any scene) */`
    ),
    `const ENTRY_COURSES: ReadonlySet<string> = new Set(["basics", "alternatives"])`,
    ``,
    `const refused = (refusal: ActorRefusal): UsecaseResponse => ({`,
    `  status: refusal.status,`,
    `  body: { error: refusal.code }`,
    `})`,
    ``,
    pick(
      l,
      `/** 失敗（reject を含む）を、応答にする */`,
      `/** Turns a failure (including a rejection) into a response */`
    ),
    `function refusalOf(error: unknown, actor: Actor): UsecaseResponse {`,
    pick(
      l,
      `  // 権限で断られ、行き先が無いときは、ライブラリが \`ActorNotAuthorizedToInteractIn\` で包む（理由は cause）`,
      `  // When a start is refused and there is no goal to go to, the library wraps it in \`ActorNotAuthorizedToInteractIn\` (the reason is the cause)`
    ),
    `  const cause = error instanceof ActorNotAuthorizedToInteractIn ? error.cause : error`,
    `  if (cause instanceof EndpointNotFound) return notFound`,
    `  if (cause instanceof InvalidEntryValues) return invalid`,
    pick(
      l,
      `  // 種別の断り（宣言でライブラリが断ったか、シーンの本体が entryRefusalOf で断った）: サインインしていない人は 401、ほかは 403`,
      `  // A refusal by kind (by the library from the declaration, or by a scene with entryRefusalOf): 401 for someone not`
    ),
    ...(l === "ja" ? [] : [`  // signed in, 403 for other kinds`]),
    `  if (cause instanceof EntryRefused) return refused(cause.refusal)`,
    `  if (error instanceof ActorNotAuthorizedToInteractIn) return refused(actorRefusalOf(actor))`,
    `  return { status: 500, body: { error: "internal" } }`,
    `}`,
    ``,
    `/**`,
    ...(l === "ja"
      ? [
          ` * フロントから届いた要求を流す（届け方とアクターの決め方は、プロダクトが決める。ここは、決まったアクターで流すだけ）。`,
          ` * 受けるのは、behavior の \`endpoints\` に書いた入口のシーンだけ。名前が定義に無いか、入口でなければ 404（だれが送っても）。`,
          ` * コースが goals でも 404。来た値からは、印の鍵と \`__proto__\` などを捨てる。値が物でないか、入口が値の形を断れば 400。`,
          ` * サインインしていない人の断りは 401（行き先のゴールがあれば、本文はそのゴール）。ほかの種別の断りは 403`
        ]
      : [
          ` * Runs a request from the frontend (the product decides how it arrives and who the actor is; this only runs it with`,
          ` * that actor). It accepts only the scenes listed in a behavior's \`endpoints\`. A name not in the definitions, or not an`,
          ` * endpoint, is 404 (whoever sends it); so is the course goals. The marks, \`__proto__\`, and the like are dropped from the`,
          ` * values. 400 when the values are not an object or the endpoint refuses their shape. A refusal of someone not signed`,
          ` * in is 401 (the body is the goal to go to, if there is one). A refusal of any other kind is 403`
        ]),
    ` */`,
    `export function createUsecaseApi(options: {`,
    `  readonly choreographies: BackendChoreographies`,
    `  readonly record?: (record: CompletionRecord) => void`,
    `}): (request: UsecaseRequest, actor: Actor) => Promise<UsecaseResponse> {`,
    `  const provider: DelegateProvider<Requirements> = (domain, usecase) =>`,
    `    new Recorded<Scenes<typeof domain, typeof usecase>, Directive<typeof domain, typeof usecase>>(`,
    `      new BackendScenarioDelegate(options.choreographies[domain][usecase]()),`,
    `      options.record ?? (() => undefined)`,
    `    )`,
    ``,
    `  return async (request, actor) => {`,
    `    const { domain, usecase: name, course, scene } = request as Record<keyof UsecaseRequest, unknown>`,
    pick(
      l,
      `    // 名前は文字だけ。外から始められるのは basics と alternatives だけ（ほかは、だれが送っても 404）`,
      `    // Names are strings only. A run may start from outside only in basics or alternatives (else 404, whoever sends it)`
    ),
    `    if (`,
    `      typeof domain !== "string" ||`,
    `      typeof name !== "string" ||`,
    `      typeof course !== "string" ||`,
    `      typeof scene !== "string" ||`,
    `      !ENTRY_COURSES.has(course)`,
    `    ) {`,
    `      return notFound`,
    `    }`,
    pick(
      l,
      `    // 来た値から、印の鍵（\`directive\` など）と \`__proto__\` などを捨てる（Robustive-ts は、値をそのまま初めのコンテキストに写す）`,
      `    // Drop the marks (\`directive\` and so on) and \`__proto__\` and the like (Robustive-ts copies the values into the first context as is)`
    ),
    `    const values = withoutDroppedKeys(request.values)`,
    pick(
      l,
      `    // ユースケースが 0 個の間は、R.usecaseFrom の型が never になるので、使う形に受け直す`,
      `    // While there are no use cases the type of R.usecaseFrom is never, so take it as the form used here`
    ),
    `    const usecase = R.usecaseFrom(`,
    `      domain,`,
    `      name,`,
    `      course,`,
    `      scene,`,
    `      values ?? {},`,
    `      typeof request.id === "string" ? request.id : undefined,`,
    `      provider`,
    `    ) as { interactedBy(actor: Actor): Promise<Outcome> } | undefined`,
    `    if (usecase === undefined) return notFound`,
    pick(
      l,
      `    // 値が物でない（\`null\`、配列、文字など）なら 400（名前の 404 が先）`,
      `    // 400 when the values are not an object (\`null\`, an array, a string, …; the 404 for names comes first)`
    ),
    `    if (values === undefined) return invalid`,
    `    let outcome: Outcome`,
    `    try {`,
    `      outcome = await usecase.interactedBy(actor)`,
    `    } catch (error) {`,
    `      return refusalOf(error, actor)`,
    `    }`,
    `    if (outcome.type === InteractResultType.failure) return refusalOf(outcome.error, actor)`,
    `    const { directive, ...goal } = outcome.lastSceneContext as Record<string, unknown> & {`,
    `      directive?: { case: string; statusCode?: number }`,
    `    }`,
    `    const status =`,
    `      outcome.unauthorized === true`,
    `        ? 401`,
    `        : directive?.case === "responseWith" && typeof directive.statusCode === "number"`,
    `          ? directive.statusCode`,
    `          : 200`,
    `    return { status, body: goal }`,
    `  }`,
    `}`
  ])
}

/**
 * 土台: バックエンドの依存の組み立て（`backend/dependencies.ts`。init.md の 6 節。バックエンドが TypeScript のときだけ）。
 * 依存の無い（`Record<never, never>` を受ける）ユースケースは、書かなくてよい（雛形のままで、型が通る）
 */
export function dependenciesText({ language: l, paths }: InitBaseOptions): string {
  const self = BASE_FILES.dependencies
  return text([
    `import { requirements } from ${from(self, usecasesFiles(paths).requirements)}`,
    `import { createBackendChoreographies } from ${from(self, choreographiesTable(paths.backendChoreographies))}`,
    `import type { BackendChoreographies } from ${from(self, BASE_FILES.usecaseApi)}`,
    ``,
    pick(
      l,
      `/** choreography の表の作り手が受ける依存（ユースケースが 0 個の間は、作り手が引数を取らないので、空） */`,
      `/** The dependencies the table's creator takes (empty while there are no use cases: then it takes no argument) */`
    ),
    `type Needed =`,
    `  Parameters<typeof createBackendChoreographies> extends [infer P] ? P : Record<never, never>`,
    ``,
    pick(
      l,
      `/** 依存の無い（空の物を受ける）ユースケースの名前 */`,
      `/** The names of the use cases with no dependencies (they take an empty object) */`
    ),
    `type WithoutDependencies<T> = { [K in keyof T]: keyof T[K] extends never ? K : never }[keyof T]`,
    ``,
    pick(
      l,
      `/** 書く表の形: 依存のあるユースケースだけ（書き漏れは、型の検査で止まる） */`,
      `/** The form of the table you write: only the use cases with dependencies (a missing one stops the type check) */`
    ),
    `type Written<N> = {`,
    `  [D in keyof N as [Exclude<keyof N[D], WithoutDependencies<N[D]>>] extends [never]`,
    `    ? never`,
    `    : D]: { [U in Exclude<keyof N[D], WithoutDependencies<N[D]>>]: N[D][U] }`,
    `}`,
    ``,
    `/**`,
    pick(
      l,
      ` * バックエンドの choreography に渡す依存（ドメインごと、ユースケースごと）。behavior の \`<Usecase>Dependencies["backend"]\``,
      ` * The dependencies passed to the backend choreographies (per domain, per use case). When a behavior's`
    ),
    pick(
      l,
      ` * に項目を足したら、ここに \`<ドメイン>: { <ユースケース>: { …依存 } }\` を足す（足りなければ、型の検査で止まる）。`,
      ` * \`<Usecase>Dependencies["backend"]\` gets fields, add \`<domain>: { <usecase>: { …dependencies } }\` here (the type check says so).`
    ),
    pick(
      l,
      ` * リポジトリの実装（DB を読む・書くコード）は \`src/dependencies\` に置き、ここで組み立てて渡す`,
      ` * Put the repository implementations (the code that reads and writes the DB) in \`src/dependencies\`; build them here and pass them`
    ),
    ` */`,
    `export const backendDependencies: Written<Needed> = {}`,
    ``,
    pick(
      l,
      `/** 書いた依存に、依存の無いユースケースの空の物を足す（ユースケースは、一覧 \`requirements\` から） */`,
      `/** Adds an empty object for every use case with no dependencies (the use cases come from \`requirements\`) */`
    ),
    `function filled(written: object): Needed {`,
    `  const table: Record<string, Record<string, unknown>> = {}`,
    `  for (const [domain, usecases] of Object.entries(requirements as Record<string, object>)) {`,
    `    const given: unknown = Reflect.get(written, domain)`,
    `    table[domain] = Object.fromEntries(`,
    `      Object.keys(usecases).map((usecase) => [`,
    `        usecase,`,
    `        (typeof given === "object" && given !== null ? Reflect.get(given, usecase) : undefined) ?? {}`,
    `      ])`,
    `    )`,
    `  }`,
    `  return table as unknown as Needed`,
    `}`,
    ``,
    pick(
      l,
      `/** ユースケースが 0 個の間は、作り手が引数を取らないので、関数の型に受けてから呼ぶ */`,
      `/** While there are no use cases the creator takes no argument, so take it as this function type first */`
    ),
    `const make: (deps: Needed) => BackendChoreographies = createBackendChoreographies`,
    ``,
    `export function createBackendChoreographyTable(): BackendChoreographies {`,
    `  return make(filled(backendDependencies))`,
    `}`
  ])
}

/**
 * 土台: 振る舞いの試験の支え（設定の `code.tests.scenarioSupport`。init.md の 6 節、behavior-spec.md の 2 節の約束の形。
 * バックエンドが TypeScript のときだけ）
 */
export function scenarioSupportText({ language: l, paths }: InitBaseOptions): string {
  const self = paths.scenarioSupport
  return text([
    `import { InteractResultType } from "@robustive/robustive-ts"`,
    `import type { Actor } from ${from(self, BASE_FILES.actors)}`,
    `import type { DomainKeys, Usecase, UsecaseKeys } from ${from(self, usecasesFiles(paths).index)}`,
    `import { createBackendChoreographyTable } from ${from(self, BASE_FILES.dependencies)}`,
    `import {`,
    `  type BackendChoreographies,`,
    `  type CompletionRecord,`,
    `  createUsecaseApi`,
    `} from ${from(self, BASE_FILES.usecaseApi)}`,
    `import { createFrontendService } from ${from(self, BASE_FILES.service)}`,
    ``,
    `/*`,
    pick(
      l,
      ` * 振る舞いの試験の支え（形は、robustive-harness-ts の約束）。フロントとバックエンドを、プロセスの中で、直につなぐ`,
      ` * The support for behavior tests (its form is the robustive-harness-ts contract). Connects the frontend and the backend`
    ),
    pick(
      l,
      ` * （HTTP を通さない）。アクターは、フロントにも、バックエンドにも、そのまま渡す`,
      ` * directly in the process (no HTTP). The actor is passed as is to both the frontend and the backend`
    ),
    ` */`,
    ``,
    `export type ScenarioResult = {`,
    pick(
      l,
      `  /** シナリオ全体の、通ったシーンの並び（フロントとバックエンドを、1 本につないだもの） */`,
      `  /** The scenes the whole scenario passed (the frontend and the backend joined into one) */`
    ),
    `  readonly path: readonly string[]`,
    pick(l, `  /** フロントで通ったシーンの並び */`, `  /** The scenes passed on the frontend */`),
    `  readonly frontend: readonly string[]`,
    pick(
      l,
      `  /** バックエンドで通ったシーンの並び（要求ごと） */`,
      `  /** The scenes passed on the backend (per request) */`
    ),
    `  readonly backend: readonly (readonly string[])[]`,
    `}`,
    ``,
    `export type ScenarioOptions = {`,
    pick(
      l,
      `  /** バックエンドの choreography の表（既定は、本物の組み立て \`createBackendChoreographyTable()\`） */`,
      `  /** The backend choreography table (by default the real one, \`createBackendChoreographyTable()\`) */`
    ),
    `  readonly backend?: BackendChoreographies`,
    pick(
      l,
      `  /** バックエンドが見るアクター（既定は、フロントと同じ。セッションが切れた場合などを試す） */`,
      `  /** The actor the backend sees (the same as the frontend by default; try an expired session, for example) */`
    ),
    `  readonly backendActor?: Actor`,
    `}`,
    ``,
    pick(
      l,
      `/** まだ書いていない値の置き物。呼ぶと、\`Error("NotImplementedYet: <what>")\` を投げる */`,
      `/** A placeholder for a value not written yet. Calling it throws \`Error("NotImplementedYet: <what>")\` */`
    ),
    `export function todo(what: string): never {`,
    `  throw new Error(\`NotImplementedYet: \${what}\`)`,
    `}`,
    ``,
    pick(
      l,
      `/** 隣り合う同じ名前を、1 つにする（渡した所と、戻ってきたゴール） */`,
      `/** Merges neighbors with the same name (where it was handed over, and the goal that came back) */`
    ),
    `const withoutRepeats = (names: readonly string[]): string[] =>`,
    `  names.filter((name, index) => index === 0 || names[index - 1] !== name)`,
    ``,
    `/**`,
    pick(
      l,
      ` * フロントの並びの、渡した所に、バックエンドの並びを差し込む。渡した所は、バックエンドの並びの終わり（ゴール）が、`,
      ` * Inserts the backend scenes where the frontend handed over. That place is where the end of the backend scenes (a goal)`
    ),
    pick(l, ` * フロントの並びに戻ってきた所`, ` * came back into the frontend scenes`),
    ` */`,
    `function joined(frontend: readonly string[], backend: readonly (readonly string[])[]): string[] {`,
    `  let path = [...frontend]`,
    `  let from = 0`,
    `  for (const request of backend) {`,
    `    const goal = request[request.length - 1]`,
    `    if (goal === undefined) continue`,
    `    const at = path.indexOf(goal, from + 1)`,
    `    if (at === -1) {`,
    `      path = [...path, ...request]`,
    `      from = path.length - 1`,
    `      continue`,
    `    }`,
    `    path = [...path.slice(0, at), ...request, ...path.slice(at + 1)]`,
    `    from = at + request.length - 1`,
    `  }`,
    `  return withoutRepeats(path)`,
    `}`,
    ``,
    pick(
      l,
      `/** ファイルごとに 1 度呼ぶ（describe の頭で） */`,
      `/** Call once per file (at the top of describe) */`
    ),
    `export function useScenarioRunner() {`,
    `  return {`,
    `    async run<D extends DomainKeys, U extends UsecaseKeys<D>>(`,
    `      usecase: Usecase<D, U>,`,
    `      actor: Actor,`,
    `      options: ScenarioOptions = {}`,
    `    ): Promise<ScenarioResult> {`,
    `      const records: CompletionRecord[] = []`,
    `      const api = createUsecaseApi({`,
    `        choreographies: options.backend ?? createBackendChoreographyTable(),`,
    `        record: (record) => records.push(record)`,
    `      })`,
    pick(
      l,
      `      // バックエンドが入口に無いシーンを断ったら、何を直すかを言う（behavior の \`endpoints\` に、そのシーンが無い）`,
      `      // When the backend refuses a scene that is not an endpoint, say what to fix (the behavior's \`endpoints\` lacks it)`
    ),
    `      let missing: string | undefined`,
    `      const service = createFrontendService({`,
    `        backend: async (request) => {`,
    `          const response = await api(request, options.backendActor ?? actor)`,
    `          if (response.status === 404) {`,
    `            missing = \`\${request.domain}.\${request.usecase}.endpoints.\${request.course}.\${request.scene}\``,
    `          }`,
    `          return response`,
    `        }`,
    `      })`,
    `      const result = await service.trigger(usecase, actor)`,
    `      if (result.type === InteractResultType.failure) {`,
    `        if (missing !== undefined) {`,
    `          throw new Error(`,
    `            \`the backend has no endpoint \${missing} (write it in endpoints of the behavior, and in <Usecase>Endpoints)\`,`,
    `            { cause: result.error }`,
    `          )`,
    `        }`,
    `        throw result.error`,
    `      }`,
    `      const frontend = result.performedScenario.map((context) => String(context.scene))`,
    `      const backend = records.map((record) => withoutRepeats(record.scenes))`,
    `      return { path: joined(frontend, backend), frontend, backend }`,
    `    }`,
    `  }`,
    `}`
  ])
}

/** 土台のうち、バックエンドの側のファイル（バックエンドが TypeScript のときだけ） */
export const backendFiles = (o: InitBaseOptions) => [
  { path: BASE_FILES.usecaseApi, text: usecaseApiText(o) },
  { path: BASE_FILES.dependencies, text: dependenciesText(o) },
  { path: o.paths.scenarioSupport, text: scenarioSupportText(o) }
]
