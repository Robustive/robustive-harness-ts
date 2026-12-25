import {
  baseFilesOf,
  choreographiesTable,
  from,
  type InitBaseOptions,
  pick,
  text,
  usecasesFiles
} from "./common.js"

/** 土台: フロントの choreography が受けるもの（`frontend-shared/choreographies/context.ts`。init.md の 6 節） */
export function contextText(o: InitBaseOptions): string {
  const { language: l } = o
  const B = baseFilesOf(o)
  const self = B.context
  return text([
    `import type { BackendPort } from ${from(self, B.sharedHandOver)}`,
    ``,
    `/**`,
    pick(
      l,
      ` * フロントの choreography が受けるもの（画面の側の道具）。状態の置き場（Vue の reactive、React の store など）を足すときは、`,
      ` * What a frontend choreography receives (the screen side's tools). Add the place for the state (a Vue reactive, a React`
    ),
    pick(l, ` * ここに足す`, ` * store, and so on) here`),
    ` */`,
    `export type FrontendChoreographyContext = {`,
    `  readonly backend: BackendPort`,
    `}`
  ])
}

/** 土台: 口の実装（`frontend-shared/handOverToBackend.ts`。init.md の 6 節） */
export function frontendHandOverText(o: InitBaseOptions): string {
  const { language: l, paths } = o
  const B = baseFilesOf(o)
  const self = B.frontendHandOver
  return text([
    `import type { Scenes } from "@robustive/robustive-ts"`,
    `import { ResponseDirective } from ${from(self, usecasesFiles(paths).directive)}`,
    `import {`,
    `  type BackendPort,`,
    `  type HandOverToBackend,`,
    `  UsecaseApiError,`,
    `  withoutDroppedKeys`,
    `} from ${from(self, B.sharedHandOver)}`,
    `import type { Context } from ${from(self, B.scenarioDelegate)}`,
    ``,
    `/**`,
    pick(
      l,
      ` * 本文が、ゴールのコンテキストなら、その名前と値（値からは、印の鍵と \`__proto__\` などを捨てる）。\`constructor\` などの`,
      ` * If the body is a goal context, its name and values (the marks, \`__proto__\`, and the like are dropped from the values).`
    ),
    pick(
      l,
      ` * 名前は、シーンとして受け取らない`,
      ` * A name like \`constructor\` is not taken as a scene`
    ),
    ` */`,
    `function goalOf(body: unknown): { scene: string; values: Record<string, unknown> } | undefined {`,
    `  const values = withoutDroppedKeys(body)`,
    `  if (values === undefined) return undefined`,
    `  const scene: unknown = Object.getOwnPropertyDescriptor(body, "scene")?.value`,
    `  const course: unknown = Object.getOwnPropertyDescriptor(body, "course")?.value`,
    `  if (course !== "goals" || typeof scene !== "string" || scene in Object.prototype) return undefined`,
    `  return { scene, values }`,
    `}`,
    ``,
    `/**`,
    pick(
      l,
      ` * 入口のシーンを、バックエンドへ渡し、返ってきたゴールで、フロントのシナリオを続ける。ゴールでない応答は`,
      ` * Hands an endpoint scene to the backend and goes on with the goal that comes back. A response that is not a goal fails`
    ),
    pick(
      l,
      ` * \`UsecaseApiError\` で失敗にする（choreography の \`rewind\` が呼ばれる）`,
      ` * with \`UsecaseApiError\` (the choreography's \`rewind\` is called)`
    ),
    ` */`,
    `export function createHandOverToBackend<Z extends Scenes, E>(`,
    `  backend: BackendPort`,
    `): HandOverToBackend<Z, E> {`,
    `  return async (entry, scenario) => {`,
    `    const { scene, course, directive: _directive, ...values } = entry as Record<string, unknown>`,
    `    const response = await backend({`,
    `      domain: scenario.domain,`,
    `      usecase: scenario.usecase,`,
    `      course: String(course),`,
    `      scene: String(scene),`,
    `      values,`,
    `      id: scenario.id`,
    `    })`,
    `    const goal = goalOf(response.body)`,
    `    if (goal === undefined) throw new UsecaseApiError(response.status)`,
    `    const goals = scenario.goals as unknown as Record<`,
    `      string,`,
    `      ((values: Record<string, unknown>) => Context<Z>) | undefined`,
    `    >`,
    `    let context: Context<Z>`,
    `    try {`,
    pick(
      l,
      `      // 定義に無い名前なら、Robustive-ts が投げる（UnknownScene）`,
      `      // Robustive-ts throws for a name that is not in the definition (UnknownScene)`
    ),
    `      context = (goals[goal.scene] as (values: Record<string, unknown>) => Context<Z>)(goal.values)`,
    `    } catch {`,
    `      throw new UsecaseApiError(response.status)`,
    `    }`,
    `    return response.status === 200`,
    `      ? scenario.just(context)`,
    `      : scenario.withDirective(`,
    `          context,`,
    `          ResponseDirective.responseWith({ statusCode: response.status })`,
    `        )`,
    `  }`,
    `}`
  ])
}

/** 土台: フロントのサービス（`frontend-shared/service.ts`。init.md の 6 節） */
export function serviceText(o: InitBaseOptions): string {
  const { language: l, paths } = o
  const B = baseFilesOf(o)
  const self = B.service
  return text([
    `import type { InteractResult } from "@robustive/robustive-ts"`,
    `import type { Actor } from ${from(self, B.actors)}`,
    `import type {`,
    `  Directive,`,
    `  DomainKeys,`,
    `  Requirements,`,
    `  Scenes,`,
    `  Usecase,`,
    `  UsecaseKeys`,
    `} from ${from(self, usecasesFiles(paths).index)}`,
    `import { createFrontendChoreographies } from ${from(self, choreographiesTable(paths.frontendChoreographies))}`,
    `import type { FrontendChoreographyContext } from ${from(self, B.context)}`,
    `import { type Choreography, ScenarioDelegate } from ${from(self, B.scenarioDelegate)}`,
    ``,
    pick(
      l,
      `/** フロントの choreography の表の形（抜けは、型の検査で止まる） */`,
      `/** The form of the frontend choreography table (a missing one stops the type check) */`
    ),
    `export type FrontendChoreographies = {`,
    `  [D in DomainKeys]: {`,
    `    [U in UsecaseKeys<D>]: () => Choreography<D, U, Scenes<D, U>, Directive<D, U>>`,
    `  }`,
    `}`,
    ``,
    `export type UsecaseResult<D extends DomainKeys, U extends UsecaseKeys<D>> = InteractResult<`,
    `  Requirements,`,
    `  D,`,
    `  U,`,
    `  Actor,`,
    `  Scenes<D, U>,`,
    `  Directive<D, U>`,
    `>`,
    ``,
    `/**`,
    pick(
      l,
      ` * 表は、道具が作る（\`choreographies.generated.ts\`）。ユースケースが 0 個の間は、作り手が引数を取らないので、関数の型に`,
      ` * The table is generated (\`choreographies.generated.ts\`). While there are no use cases its creator takes no argument, so`
    ),
    pick(
      l,
      ` * 受けてから呼ぶ（引数の少ない関数は、多い関数の型に入る）`,
      ` * take it as this function type first (a function with fewer parameters fits a type with more)`
    ),
    ` */`,
    `const make: (context: FrontendChoreographyContext) => FrontendChoreographies =`,
    `  createFrontendChoreographies`,
    ``,
    pick(
      l,
      `/** フロントのサービス。画面は \`trigger(R.<ドメイン>.<ユースケース>.<コース>.<シーン>(…), actor)\` で始める */`,
      `/** The frontend service. A screen starts a use case with \`trigger(R.<domain>.<usecase>.<course>.<scene>(…), actor)\` */`
    ),
    `export function createFrontendService(context: FrontendChoreographyContext) {`,
    `  const choreographies = make(context)`,
    `  return {`,
    `    trigger<D extends DomainKeys, U extends UsecaseKeys<D>>(`,
    `      usecase: Usecase<D, U>,`,
    `      actor: Actor`,
    `    ): Promise<UsecaseResult<D, U>> {`,
    `      const choreography = choreographies[usecase.domain][usecase.name]()`,
    `      usecase.set(new ScenarioDelegate<D, U, Scenes<D, U>, Directive<D, U>>(choreography))`,
    `      return usecase.interactedBy(actor) as Promise<UsecaseResult<D, U>>`,
    `    }`,
    `  }`,
    `}`
  ])
}

/** 土台のうち、フロントの側のファイル */
export const frontendFiles = (o: InitBaseOptions) => {
  const B = baseFilesOf(o)
  return [
    { path: B.context, text: contextText(o) },
    { path: B.frontendHandOver, text: frontendHandOverText(o) },
    { path: B.service, text: serviceText(o) }
  ]
}
