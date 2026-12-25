import { baseFilesOf, from, type InitBaseOptions, pick, text, usecasesFiles } from "./common.js"

/**
 * 土台: アクター（`src/domain/actors/index.ts`。init.md の 6 節）。サインインしていない人かは、道具が作る対の表
 * （`signIn.generated.ts`。specifications/authorizations.md の 7.3 節）の鍵で決める
 */
export function actorsText(o: InitBaseOptions): string {
  const l = o.language
  const self = baseFilesOf(o).actors
  return text([
    `import { AbstractActor } from "@robustive/robustive-ts"`,
    `import { signIn } from ${from(self, usecasesFiles(o.paths).signIn)}`,
    ``,
    `/**`,
    pick(
      l,
      ` * アクターの種別（Scenario のクラスの \`static authorizations\` の鍵）。種別を足すときは、ここと、下のクラスと`,
      ` * The actor kinds (the keys of \`static authorizations\` on the Scenario classes). To add a kind, add it here, as a`
    ),
    pick(l, ` * \`Actor\` に足す`, ` * class below, and to \`Actor\``),
    ` */`,
    `export const ActorKind = {`,
    `  nobody: "nobody",`,
    `  authenticatedUser: "authenticatedUser"`,
    `} as const`,
    ``,
    `export type ActorKind = (typeof ActorKind)[keyof typeof ActorKind]`,
    ``,
    pick(l, `/** サインインしていない人 */`, `/** Someone who has not signed in */`),
    `export class Nobody extends AbstractActor<null, ActorKind> {`,
    `  readonly kind = ActorKind.nobody`,
    ``,
    `  constructor() {`,
    `    super(null)`,
    `  }`,
    `}`,
    ``,
    pick(
      l,
      `/** サインインした人が持つもの（中身は、プロダクトが決める） */`,
      `/** What a signed-in user carries (the product decides what goes in it) */`
    ),
    `export type Account = { readonly id: string }`,
    ``,
    pick(l, `/** サインインした人 */`, `/** A signed-in user */`),
    `export class AuthenticatedUser extends AbstractActor<Account, ActorKind> {`,
    `  readonly kind = ActorKind.authenticatedUser`,
    `  readonly account: Account`,
    ``,
    `  constructor(account: Account) {`,
    `    super(account)`,
    `    this.account = account`,
    `  }`,
    `}`,
    ``,
    pick(l, `/** ユースケースを始めるもの */`, `/** Who starts a use case */`),
    `export type Actor = Nobody | AuthenticatedUser`,
    ``,
    `export const isNobody = (actor: Actor): actor is Nobody => actor.kind === ActorKind.nobody`,
    ``,
    `export const isAuthenticatedUser = (actor: Actor): actor is AuthenticatedUser =>`,
    `  actor.kind === ActorKind.authenticatedUser`,
    ``,
    `/**`,
    pick(
      l,
      ` * サインインしていない人か（種別が、サインインの対の表 \`signIn\` の鍵にある。表は、設定の \`subjects.actors\` の`,
      ` * Whether someone has not signed in (the kind is a key of the sign-in table \`signIn\`, which is generated from`
    ),
    pick(
      l,
      ` * \`signsInAs\` から道具が作る）。断られたら 401 で、行き先のゴールへ`,
      ` * \`signsInAs\` in \`subjects.actors\` of the config). A refusal is 401, and goes to the goal for it`
    ),
    ` */`,
    `export const isUnauthenticated = (actor: Actor): boolean =>`,
    `  Object.prototype.hasOwnProperty.call(signIn, actor.kind)`
  ])
}

/** 土台: ユースケースの一覧（`<usecases>/index.ts`。init.md の 6 節） */
export function usecasesIndexText({ language: l }: InitBaseOptions): string {
  return text([
    `import {`,
    `  type InferDirective,`,
    `  type InferScenes,`,
    `  Robustive,`,
    `  type StringKeyof,`,
    `  type Usecase as UsecaseOf`,
    `} from "@robustive/robustive-ts"`,
    `import { requirements } from "./requirements.generated"`,
    ``,
    `/**`,
    pick(
      l,
      ` * ユースケースの一覧。表（\`requirements.generated.ts\`）は、道具が作る（ユースケースを足したら \`robustive scaffold\`）`,
      ` * The use cases. The table (\`requirements.generated.ts\`) is generated (run \`robustive scaffold\` after adding one)`
    ),
    ` */`,
    `export const R = new Robustive(requirements)`,
    ``,
    `export type Requirements = typeof requirements`,
    `export type DomainKeys = StringKeyof<Requirements>`,
    `export type UsecaseKeys<D extends DomainKeys> = StringKeyof<Requirements[D]>`,
    `export type Usecase<D extends DomainKeys, U extends UsecaseKeys<D>> = UsecaseOf<Requirements, D, U>`,
    `export type Scenes<D extends DomainKeys, U extends UsecaseKeys<D>> = InferScenes<Requirements, D, U>`,
    `export type Directive<D extends DomainKeys, U extends UsecaseKeys<D>> = InferDirective<`,
    `  Requirements,`,
    `  D,`,
    `  U`,
    `>`
  ])
}

/** 土台: 指示の型（`<usecases>/directive.ts`。init.md の 6 節） */
export function directiveText({ language: l }: InitBaseOptions): string {
  return text([
    `import { SwiftEnum, type SwiftEnumCases } from "@robustive/robustive-ts"`,
    ``,
    `/**`,
    pick(
      l,
      ` * シーンの結果に添える指示（\`scenario.withDirective(…)\`。添えると、シナリオは、そこで止まる）。`,
      ` * The directive attached to a scene's result (\`scenario.withDirective(…)\`; the scenario stops there).`
    ),
    pick(
      l,
      ` * 全部のユースケースで、1 つの型を使う（\`Scenario<XxxScenes, ResponseDirective>\`）`,
      ` * Every use case uses this one type (\`Scenario<XxxScenes, ResponseDirective>\`)`
    ),
    ` */`,
    `type ResponseDirectiveContext = {`,
    pick(
      l,
      `  /** バックエンドの応答の状態の番号を変える（既定は 200） */`,
      `  /** Changes the status code of the backend response (200 by default) */`
    ),
    `  responseWith: { statusCode: number }`,
    `}`,
    ``,
    `export const ResponseDirective = new SwiftEnum<ResponseDirectiveContext>()`,
    `export type ResponseDirective = SwiftEnumCases<ResponseDirectiveContext>`
  ])
}

/** 土台のうち、ドメインの側のファイル（アクター、一覧、指示の型） */
export const domainFiles = (o: InitBaseOptions) => {
  const B = baseFilesOf(o)
  return [
    { path: B.actors, text: actorsText(o) },
    { path: usecasesFiles(o.paths).index, text: usecasesIndexText(o) },
    { path: usecasesFiles(o.paths).directive, text: directiveText(o) }
  ]
}
