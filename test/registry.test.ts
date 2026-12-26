import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync
} from "node:fs"
import { tmpdir } from "node:os"
import { join, relative } from "node:path"
import ts from "typescript"
import { afterAll, describe, expect, it } from "vitest"
import { run, type Io } from "../src/command.js"
import {
  backendChoreographiesText,
  frontendChoreographiesText,
  requirementsTableText
} from "../src/core/registry.js"
import { readExportedArity, readScenarioClasses } from "../src/read/registry.js"
import { linkTool, ROOT } from "./helpers.js"

/**
 * 登録の表（SPEC 8.8 節。docs/specifications/registration-tables.md）。生成の表の文、scaffold と check の流れ（ゼロから
 * 作るときと、途中から機能を足すとき）。権限の表（USECASE_AUTHORIZATION）は、書き換えないし、見ない（5 節）
 */

const dir = mkdtempSync(join(tmpdir(), "robustive-registry-"))
afterAll(() => rmSync(dir, { recursive: true, force: true }))

let count = 0
function freshDir(): string {
  const d = join(dir, `case${++count}`)
  mkdirSync(d, { recursive: true })
  return d
}

function write(path: string, text: string): string {
  mkdirSync(join(path, ".."), { recursive: true })
  writeFileSync(path, text)
  return path
}

const read = (path: string): string => readFileSync(path, "utf8")

function ioOf() {
  const stdout: string[] = []
  const stderr: string[] = []
  const io: Io = {
    stdout: (t) => stdout.push(t),
    stderr: (t) => stderr.push(t),
    now: () => "2026-12-17 00:00 +09:00",
    git: () => null
  }
  return { io, out: () => stdout.join(""), err: () => stderr.join("") }
}

/** 流したフォルダ（試験は、リポジトリの根）から見た道 */
const shown = (d: string, p: string): string => relative(process.cwd(), join(d, p))

// ---- 仕様の文書の例（registration-tables.md の 2、3 節） ----

const SPEC_BLOCKS = [
  ...read(join(ROOT, "docs", "specifications", "registration-tables.md")).matchAll(
    /```ts\n([\s\S]*?)```/g
  )
].map((m) => m[1] ?? "")

describe("生成の表の文（registration-tables.md の 2〜4 節）", () => {
  it("仕様の文書の例と、空白・改行まで同じ", () => {
    expect(SPEC_BLOCKS).toHaveLength(3)
    expect(
      requirementsTableText([
        // 並びは、渡した順に寄らず、名前の順
        {
          domain: "lending",
          usecase: "returnBook",
          module: "returnBook",
          className: "ReturnBookScenario"
        },
        {
          domain: "catalog",
          usecase: "searchBooks",
          module: "searchBooks",
          className: "SearchBooksScenario"
        },
        {
          domain: "lending",
          usecase: "borrowBook",
          module: "borrowBook",
          className: "BorrowBookScenario"
        }
      ])
    ).toBe(SPEC_BLOCKS[0])
    expect(
      frontendChoreographiesText("choreographies", [
        {
          domain: "lending",
          usecase: "remindOverdueLoans",
          fn: "createFrontendRemindOverdueLoansChoreography",
          takesArgument: false
        },
        {
          domain: "lending",
          usecase: "borrowBook",
          fn: "createFrontendBorrowBookChoreography",
          takesArgument: true
        },
        {
          domain: "catalog",
          usecase: "searchBooks",
          fn: "createFrontendSearchBooksChoreography",
          takesArgument: true
        }
      ])
    ).toBe(SPEC_BLOCKS[1])
    expect(
      backendChoreographiesText("choreographies", [
        {
          domain: "messaging",
          usecase: "receiveMessage",
          fn: "createBackendReceiveMessageChoreography",
          takesArgument: false
        },
        {
          domain: "lending",
          usecase: "borrowBook",
          fn: "createBackendBorrowBookChoreography",
          takesArgument: true
        }
      ])
    ).toBe(SPEC_BLOCKS[2])
  })

  it("ユースケースが無ければ、空の表（引数なしの作り手の表）", () => {
    const head = "// robustive scaffold が作る。手で直さない（作り直すと、消える）\n\n"
    expect(requirementsTableText([])).toBe(
      `${head}/** ドメインごとのユースケースの一覧（項目の値は、Scenario を継ぐクラス） */\nexport const requirements = {}\n`
    )
    expect(frontendChoreographiesText("choreographies", [])).toBe(
      `${head}/** ドメインごとの、ユースケースの choreography の表（呼ぶたびに、新しく作る） */\nexport function createFrontendChoreographies() {\n  return {}\n}\n`
    )
    expect(backendChoreographiesText("choreographies", [])).toBe(
      `${head}/** ドメインごとの、ユースケースの choreography の表（呼ぶたびに、新しく作る） */\nexport function createBackendChoreographies() {\n  return {}\n}\n`
    )
  })

  it("引数を取る作り手が無ければ、型を出さず、表の関数は引数なし", () => {
    const entry = { domain: "a", usecase: "b", fn: "f", takesArgument: false }
    const front = frontendChoreographiesText("c", [entry])
    expect(front).not.toContain("FrontendChoreographyContext")
    expect(front).toContain("export function createFrontendChoreographies() {\n")
    expect(front).toContain("      b: f()\n")
    const back = backendChoreographiesText("c", [entry])
    expect(back).not.toContain("BackendChoreographyDependencies")
    expect(back).toContain("export function createBackendChoreographies() {\n")
  })
})

describe("コードを読む所（src/read/registry.ts）", () => {
  it("Scenario を継ぐ、書き出したクラス。作り手の引数の数（function、矢印の関数、関数の式）", () => {
    const d = freshDir()
    const def = write(
      join(d, "def.ts"),
      `export class AScenario extends Scenario<A, D> {}\nclass Hidden extends Scenario<A, D> {}\nexport class Other extends Base {}\n`
    )
    expect(readScenarioClasses(def)).toEqual(["AScenario"])
    const c = write(
      join(d, "c.ts"),
      `export function f0() {}\nexport function f1(a: number) {}\nexport const g0 = () => 1\nexport const g2 = (a: number, b: number) => a + b\nexport const h1 = function (a: number) { return a }\nfunction hidden(a: number) {}\nexport const v = 1\n`
    )
    expect(readExportedArity(c, "f0")).toBe(0)
    expect(readExportedArity(c, "f1")).toBe(1)
    expect(readExportedArity(c, "g0")).toBe(0)
    expect(readExportedArity(c, "g2")).toBe(2)
    expect(readExportedArity(c, "h1")).toBe(1)
    expect(readExportedArity(c, "hidden")).toBe(null)
    expect(readExportedArity(c, "v")).toBe(null)
    expect(readExportedArity(c, "none")).toBe(null)
  })
})

// ---- scaffold と check の流れ（ゼロから作るときと、途中から機能を足すとき） ----

const EXAMPLE = join(ROOT, "examples", "app-java")

/** 型の検査に要る、プロダクトの側の型（見本のアプリから写す）と、設定 */
function app(options: { authorization?: string | null } = {}): string {
  const d = freshDir()
  for (const p of [
    "src/lib/robustive.d.ts",
    "src/domain/actors/index.ts",
    // アクターの型が、会員の id の型を読み込む
    "src/domain/models/book.ts",
    "src/implementation/shared/handOverToBackend.ts",
    "src/implementation/shared/scenarioDelegate.ts",
    // 雛形の behavior が、入口の型を読み込む（SPEC 8.6 節）
    "src/implementation/shared/endpoints.ts",
    // 雛形のフロントの choreography が、口を作って渡す（SPEC 8.6 節）
    "src/implementation/frontend-shared/handOverToBackend.ts",
    "src/implementation/frontend-shared/choreographies/context.ts"
  ]) {
    mkdirSync(join(d, p, ".."), { recursive: true })
    cpSync(join(EXAMPLE, p), join(d, p))
  }
  write(
    join(d, "src/domain/usecases/directive.ts"),
    `export type ResponseDirective = { case: "done" }\n`
  )
  // プロダクトは、生成の表を読み込む（registration-tables.md の 9 節）
  write(
    join(d, "src/domain/usecases/index.ts"),
    `import { robustive } from "@lib/robustive"\nimport { requirements } from "./requirements.generated"\n\nexport const R = robustive(requirements)\n`
  )
  const authorization =
    options.authorization === undefined
      ? `export const ActorKind = { nobody: "nobody", member: "member" } as const\n\nexport type ActorKind = (typeof ActorKind)[keyof typeof ActorKind]\n\nexport const USECASE_AUTHORIZATION = {}\n`
      : options.authorization
  if (authorization !== null)
    write(join(d, "src/domain/actors/usecaseAuthorization.ts"), authorization)
  write(
    join(d, "tsconfig.json"),
    JSON.stringify({
      compilerOptions: {
        target: "ES2022",
        lib: ["ES2022"],
        module: "ESNext",
        moduleResolution: "Bundler",
        strict: true,
        noEmit: true,
        skipLibCheck: true,
        types: [],
        baseUrl: ".",
        paths: {
          "@lib/*": ["src/lib/*"],
          "@domain/*": ["src/domain/*"],
          "@shared/*": ["src/implementation/shared/*"],
          "@frontend-shared/*": ["src/implementation/frontend-shared/*"]
        }
      },
      include: ["src/**/*.ts"],
      // 試験の骨組みは vitest を読み込む（ここでは、型を持たない）
      exclude: ["src/implementation/test"]
    })
  )
  write(
    join(d, "robustive.config.ts"),
    `export default { usecases: "src/domain/usecases", out: "diagrams", architecture: "client-server", source: ["src/implementation"] }\n`
  )
  return d
}

const cap = (name: string): string => name.charAt(0).toUpperCase() + name.slice(1)

/** 定義のファイル（Scenario を継ぐクラスつき）を書く */
function define(d: string, domain: string, name: string): string {
  const type = cap(name)
  return write(
    join(d, "src/domain/usecases", domain, `${name}.ts`),
    `import { Scenario, empty, type Authorizations, type Scenes } from "@lib/robustive"
import type { ResponseDirective } from "@domain/usecases/directive"

export const ${type}Scenes = {
  basics: { ユーザは押す: empty, バックエンドは確かめる: empty },
  alternatives: {},
  goals: { フロントエンドは出す: empty }
} satisfies Scenes
export type ${type}Scenes = typeof ${type}Scenes

export class ${type}Scenario extends Scenario<${type}Scenes, ResponseDirective> {
  static readonly scenes = ${type}Scenes
  static readonly authorizations = {
    member: { basics: ["ユーザは押す", "バックエンドは確かめる"] }
  } satisfies Authorizations<${type}Scenes>
}
`
  )
}

/** 型の検査の誤り（無ければ、空） */
function typeErrors(d: string): string[] {
  const parsed = ts.getParsedCommandLineOfConfigFile(join(d, "tsconfig.json"), undefined, {
    ...ts.sys,
    onUnRecoverableConfigFileDiagnostic: () => undefined
  })
  if (parsed === undefined) throw new Error("tsconfig が読めない")
  const program = ts.createProgram(parsed.fileNames, parsed.options)
  return ts
    .getPreEmitDiagnostics(program)
    .map(
      (x) =>
        `${x.file === undefined ? "" : relative(d, x.file.fileName)}: ${ts.flattenDiagnosticMessageText(x.messageText, "\n")}`
    )
}

function scaffold(d: string, args: readonly string[] = []) {
  const r = ioOf()
  const code = run(["scaffold", "--config", join(d, "robustive.config.ts"), ...args], r.io)
  return { code, out: r.out(), err: r.err() }
}

function check(d: string) {
  const r = ioOf()
  const code = run(["check", "--config", join(d, "robustive.config.ts")], r.io)
  return { code, out: r.out(), err: r.err() }
}

const REQUIREMENTS = "src/domain/usecases/requirements.generated.ts"
const SIGN_IN = "src/domain/usecases/signIn.generated.ts"
const FRONT_TABLE = "src/implementation/frontend-shared/choreographies.generated.ts"
const BACK_TABLE = "src/implementation/backend/choreographies.generated.ts"
const AUTHORIZATION = "src/domain/actors/usecaseAuthorization.ts"
const FRONT = "src/implementation/frontend-shared/choreographies"
const BACK = "src/implementation/backend/choreographies"

/** # Registry の節（標準出力から取り出す） */
const registryOf = (out: string): string => {
  const start = out.indexOf("# Registry\n")
  const end = out.indexOf("\n\n[INFO]: You may", start)
  return out.slice(start, end < 0 ? undefined : end + 1)
}

describe("ゼロから作る", () => {
  it("定義が 1 つも無ければ、空の表を作って 0。頭に 1 行言い、TypeScript の節は、見出しと数の行だけ。型の検査を通る。visualize と update も、言って 0", () => {
    const d = app()
    const before = read(join(d, AUTHORIZATION))
    const r = scaffold(d)
    expect(r.err).toBe("")
    expect(r.code).toBe(0)
    expect(r.out).toBe(
      [
        `[INFO]: no use case definitions yet (${shown(d, "src/domain/usecases")})`,
        "# TypeScript",
        "",
        "[gen] 0, [exists] 0, [missing] 0",
        "",
        "# Registry",
        "",
        `[gen]: ${shown(d, REQUIREMENTS)}`,
        `[gen]: ${shown(d, SIGN_IN)}`,
        `[gen]: ${shown(d, FRONT_TABLE)}`,
        `[gen]: ${shown(d, BACK_TABLE)}`,
        ""
      ].join("\n")
    )
    expect(read(join(d, REQUIREMENTS))).toContain("export const requirements = {}\n")
    expect(read(join(d, FRONT_TABLE))).toContain(
      "export function createFrontendChoreographies() {\n  return {}\n}\n"
    )
    expect(read(join(d, BACK_TABLE))).toContain(
      "export function createBackendChoreographies() {\n  return {}\n}\n"
    )
    expect(read(join(d, AUTHORIZATION))).toBe(before)
    expect(typeErrors(d)).toEqual([])
    // visualize と update も、check と同じ 1 行を言って 0（config-file.md の 2 節）。図は、作らない
    for (const command of ["visualize", "update"]) {
      const c = ioOf()
      expect(run([command, "--config", join(d, "robustive.config.ts")], c.io), command).toBe(0)
      expect(c.err(), command).toBe("")
      expect(c.out(), command).toBe(
        `[INFO]: no use case definitions yet (${shown(d, "src/domain/usecases")})\n`
      )
      // Scenes のファイルを渡せば、今までどおり、使い方の誤り
      const named = ioOf()
      const given = join(d, "src/domain/usecases/shop/none.ts")
      expect(
        run([command, given, "--config", join(d, "robustive.config.ts")], named.io),
        command
      ).toBe(2)
      expect(named.err()).toContain("is not in usecases in the config")
    }
    expect(existsSync(join(d, "diagrams"))).toBe(false)
    // check は、止めずに言い、定義が無くてもできる検査（ここでは、空の登録の表の古さ）を流して 0（config-file.md の 2 節）
    const c = check(d)
    expect(c.err).toBe("")
    expect(c.out).toBe(`[INFO]: no use case definitions yet (${shown(d, "src/domain/usecases")})\n`)
    expect(c.code).toBe(0)
    // 空の表が古ければ（手で変えれば）、1
    write(join(d, REQUIREMENTS), `${read(join(d, REQUIREMENTS))}// x\n`)
    const stale = check(d)
    expect(stale.code).toBe(1)
    expect(stale.err).toContain("the registry table is out of date")
  })

  it("見本のユースケースを全部消すと、前にあった表は、空の表に作り直される", () => {
    const d = app()
    const order = define(d, "shop", "order")
    expect(scaffold(d).code).toBe(0)
    expect(read(join(d, REQUIREMENTS))).toContain("OrderScenario")
    rmSync(order)
    // 雛形も消す（消したユースケースの behavior が残ると、R の鍵が無く、型の検査が落ちる）
    rmSync(join(d, "src/implementation"), { recursive: true, force: true })
    for (const p of [
      "src/implementation/shared/handOverToBackend.ts",
      "src/implementation/shared/scenarioDelegate.ts",
      "src/implementation/frontend-shared/choreographies/context.ts"
    ]) {
      mkdirSync(join(d, p, ".."), { recursive: true })
      cpSync(join(EXAMPLE, p), join(d, p))
    }
    const r = scaffold(d)
    expect(r.code).toBe(0)
    expect(read(join(d, REQUIREMENTS))).toContain("export const requirements = {}\n")
    expect(read(join(d, REQUIREMENTS))).not.toContain("Order")
    expect(registryOf(r.out)).toContain(`[rewrite]: ${shown(d, REQUIREMENTS)}\n`)
    expect(typeErrors(d)).toEqual([])
    // 権限の表は、見ない（registration-tables.md の 5 節）
    expect(r.out).not.toContain(AUTHORIZATION)
  })

  it("ドメインのフォルダが無い（直下の定義だけ）なら、空の表を作る。権限の表は、書き換えない。型の検査を通る", () => {
    const d = app()
    define(d, ".", "lonely")
    const before = read(join(d, AUTHORIZATION))
    const r = scaffold(d)
    expect(r.code).toBe(0)
    expect(r.out).toContain("[skip]: ")
    expect(read(join(d, REQUIREMENTS))).toContain("export const requirements = {}\n")
    expect(read(join(d, FRONT_TABLE))).toContain(
      "export function createFrontendChoreographies() {\n  return {}\n}\n"
    )
    expect(read(join(d, BACK_TABLE))).toContain(
      "export function createBackendChoreographies() {\n  return {}\n}\n"
    )
    expect(read(join(d, AUTHORIZATION))).toBe(before)
    expect(registryOf(r.out)).toBe(
      [
        "# Registry",
        "",
        `[gen]: ${shown(d, REQUIREMENTS)}`,
        `[gen]: ${shown(d, SIGN_IN)}`,
        `[gen]: ${shown(d, FRONT_TABLE)}`,
        `[gen]: ${shown(d, BACK_TABLE)}`,
        ""
      ].join("\n")
    )
    expect(typeErrors(d)).toEqual([])
  })

  it("初めの 1 つ: 1 度流すだけで、雛形と、生成の表 3 つが揃う。権限の表は、書き換えない。型の検査を通る", () => {
    const d = app()
    define(d, "shop", "order")
    const before = read(join(d, AUTHORIZATION))
    const r = scaffold(d)
    expect(r.err).toBe("")
    expect(r.code).toBe(0)
    for (const p of [
      "src/implementation/shared/behaviors/shop/order.behavior.ts",
      `${FRONT}/shop/order.choreography.ts`,
      `${BACK}/shop/order.choreography.ts`,
      REQUIREMENTS,
      FRONT_TABLE,
      BACK_TABLE
    ]) {
      expect(existsSync(join(d, p)), p).toBe(true)
    }
    expect(read(join(d, AUTHORIZATION))).toBe(before)
    expect(read(join(d, BACK_TABLE))).toContain(
      "      order: createBackendOrderChoreography(deps.shop.order)\n"
    )
    expect(registryOf(r.out)).toBe(
      [
        "# Registry",
        "",
        `[gen]: ${shown(d, REQUIREMENTS)}`,
        `[gen]: ${shown(d, SIGN_IN)}`,
        `[gen]: ${shown(d, FRONT_TABLE)}`,
        `[gen]: ${shown(d, BACK_TABLE)}`,
        ""
      ].join("\n")
    )
    expect(typeErrors(d)).toEqual([])
    // 作ったあとの check は、登録の表について、何も言わない
    expect(check(d).err).not.toMatch(/登録の表|権限の表/)
  })

  it("権限の表のファイルが無くても、作らず、何も言わない", () => {
    const d = app({ authorization: null })
    define(d, "shop", "order")
    const r = scaffold(d)
    expect(r.code).toBe(0)
    expect(existsSync(join(d, AUTHORIZATION))).toBe(false)
    expect(r.out).not.toContain("authorization table")
    expect(r.out).not.toContain(AUTHORIZATION)
  })
})

describe("途中から機能を足す", () => {
  /** shop.order まで作ったプロダクト（権限の表は、人が書いた中身） */
  const HAND = `/** アクターの種別 */
export const ActorKind = {
  nobody: "nobody",
  /** 会員 */
  member: "member"
} as const

export type ActorKind = (typeof ActorKind)[keyof typeof ActorKind]

/** だれが始められるか */
export const USECASE_AUTHORIZATION = {
  shop: {
    // 会員だけ
    order: { nobody: false, member: true }
  }
}
`
  const built = (): string => {
    const d = app({ authorization: HAND })
    define(d, "shop", "order")
    expect(scaffold(d).code).toBe(0)
    expect(read(join(d, AUTHORIZATION))).toBe(HAND)
    return d
  }

  it("同じドメインにユースケースを足す: 権限の表は、行が足りなくても、1 バイトも変わらない。型の検査を通る", () => {
    const d = built()
    define(d, "shop", "cart")
    const r = scaffold(d)
    expect(r.code).toBe(0)
    expect(read(join(d, AUTHORIZATION))).toBe(HAND)
    expect(read(join(d, REQUIREMENTS))).toContain(
      "  shop: {\n    cart: CartScenario,\n    order: OrderScenario\n  }\n"
    )
    expect(registryOf(r.out)).not.toContain(AUTHORIZATION)
    expect(registryOf(r.out)).not.toContain("[required]")
    expect(typeErrors(d)).toEqual([])
  })

  it("新しいドメインを足す: 生成の表に、ドメインが増える。権限の表は、変わらない。型の検査を通る", () => {
    const d = built()
    define(d, "account", "signIn")
    expect(scaffold(d).code).toBe(0)
    expect(read(join(d, AUTHORIZATION))).toBe(HAND)
    expect(read(join(d, FRONT_TABLE))).toContain(
      "    account: {\n      signIn: createFrontendSignInChoreography(context)\n    },\n    shop: {\n"
    )
    expect(typeErrors(d)).toEqual([])
  })

  it("ユースケースを消す: 生成の表から消える。権限の表は、変わらず、何も言わない", () => {
    const d = built()
    const cart = define(d, "shop", "cart")
    expect(scaffold(d).code).toBe(0)
    const authorization = read(join(d, AUTHORIZATION))
    rmSync(cart)
    const r = scaffold(d)
    expect(r.code).toBe(0)
    expect(read(join(d, REQUIREMENTS))).not.toContain("Cart")
    // choreography のファイルは残るが、定義が無いので、表に載らない
    expect(existsSync(join(d, FRONT, "shop/cart.choreography.ts"))).toBe(true)
    expect(read(join(d, FRONT_TABLE))).not.toContain("Cart")
    expect(read(join(d, AUTHORIZATION))).toBe(authorization)
    expect(registryOf(r.out)).toBe(
      `# Registry\n\n[rewrite]: ${shown(d, REQUIREMENTS)}\n[exists]: ${shown(d, SIGN_IN)}\n[rewrite]: ${shown(d, FRONT_TABLE)}\n[rewrite]: ${shown(d, BACK_TABLE)}\n`
    )
  })

  it("作り手の引数を人が消した／足した: 流す前は check が古いと言い、流し直すと表が合う。引数が 2 つなら、載せずに 1", () => {
    const d = built()
    expect(run(["visualize", "--config", join(d, "robustive.config.ts")], ioOf().io)).toBe(0)
    expect(check(d).code).toBe(0)
    const front = join(d, FRONT, "shop/order.choreography.ts")
    const back = join(d, BACK, "shop/order.choreography.ts")
    // 口を渡す行も、引数と一緒に消す（引数が無ければ、口を作れない）
    writeFileSync(
      front,
      read(front)
        .replace("  context: FrontendChoreographyContext\n", "")
        .replace(/import \{ createHandOverToBackend \}[^\n]*\n/, "")
        .replace(
          "{ handOverToBackend: createHandOverToBackend(context.backend) }",
          'notImplemented<OrderDependencies["frontend"]>()'
        )
    )
    writeFileSync(
      back,
      read(back)
        .replace(/\(\n {2}deps: [^\n]*\n\)/, "()")
        .replace("backend: deps", "backend: {}")
    )
    const stale = check(d)
    expect(stale.code).toBe(1)
    expect(stale.err).toContain(
      `[ERROR]: ${shown(d, FRONT_TABLE)}: the registry table is out of date (robustive scaffold regenerates it)\n`
    )
    expect(stale.err).toContain(
      `[ERROR]: ${shown(d, BACK_TABLE)}: the registry table is out of date (robustive scaffold regenerates it)\n`
    )
    expect(scaffold(d).code).toBe(0)
    expect(read(join(d, FRONT_TABLE))).toContain(
      "export function createFrontendChoreographies() {\n"
    )
    expect(read(join(d, FRONT_TABLE))).toContain("      order: createFrontendOrderChoreography()\n")
    expect(read(join(d, BACK_TABLE))).toContain("      order: createBackendOrderChoreography()\n")
    expect(check(d).code).toBe(0)
    expect(typeErrors(d)).toEqual([])
    // 引数を足し直すと、また引数を渡す形に戻る
    writeFileSync(
      front,
      read(front).replace(
        "Choreography(\n",
        "Choreography(\n  _context: FrontendChoreographyContext\n"
      )
    )
    expect(scaffold(d).code).toBe(0)
    expect(read(join(d, FRONT_TABLE))).toContain(
      "      order: createFrontendOrderChoreography(context)\n"
    )
    // 引数が 2 つ
    writeFileSync(
      front,
      read(front).replace(
        "  _context: FrontendChoreographyContext\n",
        "  _context: FrontendChoreographyContext,\n  _more: number\n"
      )
    )
    const two = scaffold(d)
    expect(two.code).toBe(1)
    expect(two.err).toBe(
      `[ERROR]: ${shown(d, `${FRONT}/shop/order.choreography.ts`)}: cannot read createFrontendOrderChoreography (it must be an exported function taking 0 or 1 arguments)\n`
    )
    expect(read(join(d, FRONT_TABLE))).not.toContain("Order")
  })

  it("何も変えずに、もう 1 度流す: どのファイルも変わらない（[exists]）", () => {
    const d = built()
    const files = [REQUIREMENTS, FRONT_TABLE, BACK_TABLE, AUTHORIZATION].map((p) =>
      read(join(d, p))
    )
    const r = scaffold(d)
    expect(r.code).toBe(0)
    expect(
      [REQUIREMENTS, FRONT_TABLE, BACK_TABLE, AUTHORIZATION].map((p) => read(join(d, p)))
    ).toEqual(files)
    expect(registryOf(r.out)).toBe(
      [
        "# Registry",
        "",
        `[exists]: ${shown(d, REQUIREMENTS)}`,
        `[exists]: ${shown(d, SIGN_IN)}`,
        `[exists]: ${shown(d, FRONT_TABLE)}`,
        `[exists]: ${shown(d, BACK_TABLE)}`,
        ""
      ].join("\n")
    )
  })

  it("言葉を途中で変える（日本語の注釈のファイルがあるまま、設定の language を en に）: 表は古いと言われ、scaffold で作り直る。雛形は書き換えず、足りないガワは言える", () => {
    const d = built()
    const behavior = join(d, "src/implementation/shared/behaviors/shop/order.behavior.ts")
    const before = read(behavior)
    const config = join(d, "robustive.config.ts")
    writeFileSync(
      config,
      read(config).replace("export default { ", 'export default { language: "en", ')
    )
    const stale = check(d)
    expect(stale.code).toBe(1)
    for (const table of [REQUIREMENTS, FRONT_TABLE, BACK_TABLE]) {
      expect(stale.err).toContain(
        `[ERROR]: ${shown(d, table)}: the registry table is out of date (robustive scaffold regenerates it)\n`
      )
    }
    // 足りないガワ（定義にシーンを足した）は、言葉を変えても言える。注釈は、新しい言葉
    const order = join(d, "src/domain/usecases/shop/order.ts")
    writeFileSync(
      order,
      read(order).replace(
        "ユーザは押す: empty, バックエンドは確かめる",
        "ユーザは押す: empty, バックエンドは受ける: empty, バックエンドは確かめる"
      )
    )
    const r = scaffold(d)
    expect(r.code).toBe(0)
    expect(r.out).toContain("[missing]: missing basics (add to behavior):\n")
    expect(r.out).toContain(
      "[B.バックエンドは受ける]: () => {\n                  // Next scene:\n                  //   return scenario.just(scenario.basics.バックエンドは確かめる())\n"
    )
    expect(r.out).not.toContain("次のシーン")
    expect(registryOf(r.out)).toContain(`[rewrite]: ${shown(d, REQUIREMENTS)}`)
    expect(read(behavior)).toBe(before)
    for (const table of [REQUIREMENTS, FRONT_TABLE, BACK_TABLE]) {
      expect(read(join(d, table))).toMatch(/^\/\/ Generated by robustive scaffold\./)
      expect(read(join(d, table))).not.toMatch(/[぀-ヿ一-鿿]/)
    }
  })

  it("Scenes のファイルを 1 つだけ渡す: 表は全部のユースケースで作る。雛形の無いユースケースは、choreography の表に載らない", () => {
    const d = built()
    define(d, "shop", "cart")
    const signIn = define(d, "account", "signIn")
    const r = scaffold(d, [signIn])
    expect(r.code).toBe(0)
    expect(existsSync(join(d, FRONT, "shop/cart.choreography.ts"))).toBe(false)
    expect(read(join(d, REQUIREMENTS))).toContain("cart: CartScenario")
    expect(read(join(d, REQUIREMENTS))).toContain("signIn: SignInScenario")
    expect(read(join(d, FRONT_TABLE))).not.toContain("Cart")
    expect(read(join(d, FRONT_TABLE))).toContain(
      "signIn: createFrontendSignInChoreography(context)"
    )
    // 権限の表は、書き換えない
    expect(read(join(d, AUTHORIZATION))).toBe(HAND)
  })

  it("Scenario を継ぐクラスが 1 つでない定義は、表に載せず、1", () => {
    const d = built()
    const cart = define(d, "shop", "cart")
    writeFileSync(cart, read(cart).replace("export class CartScenario", "class CartScenario"))
    const r = scaffold(d)
    expect(r.code).toBe(1)
    expect(r.err).toContain(
      `[ERROR]: ${shown(d, "src/domain/usecases/shop/cart.ts")}: not exactly one class extends Scenario\n`
    )
    expect(read(join(d, REQUIREMENTS))).not.toContain("Cart")
  })

  it("権限の表が、物の書き方で無くても（前は差し込めなかった書き方）、書き換えず、0", () => {
    const hand = HAND.replace(
      "export const USECASE_AUTHORIZATION = {\n",
      "const base = {}\nexport const USECASE_AUTHORIZATION = {\n  ...base,\n"
    )
    const d = app({ authorization: hand })
    define(d, "shop", "order")
    define(d, "shop", "cart")
    const r = scaffold(d)
    expect(r.code).toBe(0)
    expect(read(join(d, AUTHORIZATION))).toBe(hand)
    expect(r.err).not.toContain("authorization table")
  })

  it("check: 生成の表が古ければ 1。権限の表の行の足りなさは、見ない。生成の表が無いプロダクトは、見ない", () => {
    const d = built()
    expect(run(["visualize", "--config", join(d, "robustive.config.ts")], ioOf().io)).toBe(0)
    define(d, "shop", "cart")
    expect(run(["update", "--config", join(d, "robustive.config.ts")], ioOf().io)).toBe(0)
    const r = check(d)
    expect(r.code).toBe(1)
    expect(r.err).not.toContain("authorization table")
    expect(r.err).toContain(
      `[ERROR]: ${shown(d, REQUIREMENTS)}: the registry table is out of date (robustive scaffold regenerates it)\n`
    )
    // scaffold で作り直すと、通る（権限の表に、cart の行は無いまま）
    expect(scaffold(d).code).toBe(0)
    expect(read(join(d, AUTHORIZATION))).toBe(HAND)
    expect(check(d).code).toBe(0)
    // 生成の表を消すと（scaffold を使わないプロダクト）、登録の表について、何も言わない
    for (const p of [REQUIREMENTS, SIGN_IN, FRONT_TABLE, BACK_TABLE]) rmSync(join(d, p))
    expect(check(d).err).not.toMatch(/登録の表|権限の表/)
  })

  // サインインの対の表（specifications/authorizations.md の 7.3 節）
  it("サインインの対の表: scaffold が設定から毎回作り直す。古ければ check が 1。無ければ見ない", () => {
    const d = built()
    // 設定に subjects.actors の表が無ければ、空の表
    expect(read(join(d, SIGN_IN))).toBe(
      [
        "// robustive scaffold が作る。手で直さない（作り直すと、消える）",
        "",
        "/** サインインしていない人の種別 → サインインしたあとの種別（設定の subjects.actors の signsInAs） */",
        "export const signIn = {} as const",
        ""
      ].join("\n")
    )
    const config = join(d, "robustive.config.ts")
    writeFileSync(
      config,
      read(config).replace(
        "export default { ",
        'export default { subjects: { actors: { nobody: { name: "ゲスト", signsInAs: "authenticatedUser" }, authenticatedUser: "ユーザ", signedOutUser: { name: "B のゲスト", signsInAs: ["signedInUser"] }, signedInUser: "B のユーザ" } }, '
      )
    )
    const stale = check(d)
    expect(stale.code).toBe(1)
    expect(stale.err).toContain(
      `[ERROR]: ${shown(d, SIGN_IN)}: the registry table is out of date (robustive scaffold regenerates it)\n`
    )
    const r = scaffold(d)
    expect(r.code).toBe(0)
    expect(registryOf(r.out)).toContain(`[rewrite]: ${shown(d, SIGN_IN)}\n`)
    expect(read(join(d, SIGN_IN))).toBe(
      [
        "// robustive scaffold が作る。手で直さない（作り直すと、消える）",
        "",
        "/** サインインしていない人の種別 → サインインしたあとの種別（設定の subjects.actors の signsInAs） */",
        "export const signIn = {",
        '  nobody: ["authenticatedUser"],',
        '  signedOutUser: ["signedInUser"]',
        "} as const",
        ""
      ].join("\n")
    )
    expect(typeErrors(d)).toEqual([])
    expect(check(d).code).toBe(0)
    // 手で直すと、古い
    writeFileSync(join(d, SIGN_IN), read(join(d, SIGN_IN)).replace("signedOutUser", "other"))
    expect(check(d).code).toBe(1)
    // 消すと（使わないプロダクト）、見ない
    rmSync(join(d, SIGN_IN))
    const absent = check(d)
    expect(absent.err).not.toContain(shown(d, SIGN_IN))
    expect(absent.code).toBe(0)
  })
})

describe("2 つの choreography の表が、同じファイルになる設定（registration-tables.md の 1 節）", () => {
  const conflicting = (): string => {
    const d = app()
    define(d, "shop", "order")
    write(
      join(d, "robustive.config.ts"),
      `export default { usecases: "src/domain/usecases", out: "diagrams", architecture: "client-server", source: ["src/implementation"], code: { frontendChoreographies: "app/front", backendChoreographies: "app/back" } }\n`
    )
    return d
  }
  const message = (d: string): string =>
    `[ERROR]: the frontend and backend choreography tables would be the same file (${shown(d, "app/choreographies.generated.ts")}); put code.frontendChoreographies and code.backendChoreographies under different parent folders\n`

  it("scaffold は、何も書かずに 2", () => {
    const d = conflicting()
    const r = scaffold(d)
    expect(r.code).toBe(2)
    expect(r.err.startsWith(message(d))).toBe(true)
    expect(r.out).toBe("")
    expect(existsSync(join(d, "app"))).toBe(false)
    expect(existsSync(join(d, REQUIREMENTS))).toBe(false)
  })

  it("check も 2。visualize は、今までどおり", () => {
    const d = conflicting()
    const v = ioOf()
    expect(run(["visualize", "--config", join(d, "robustive.config.ts")], v.io)).toBe(0)
    const r = check(d)
    expect(r.code).toBe(2)
    expect(r.err.startsWith(message(d))).toBe(true)
  })

  it("バックエンドが Java なら、バックエンドの表は作らないので、誤りにしない", () => {
    const d = conflicting()
    write(
      join(d, "robustive.config.ts"),
      `export default { usecases: "src/domain/usecases", out: "diagrams", architecture: "client-server", code: { backend: "java", frontendChoreographies: "app/front", backendChoreographies: "app/back" } }\n`
    )
    expect(scaffold(d).err).not.toContain("would be the same file")
  })
})

describe("バックエンドが Java（registration-tables.md の 6、8 節）", () => {
  /** 見本のアプリから、ユースケースと、その名残（behavior、choreography、試験）を全部消したもの */
  const emptyJavaApp = (): string => {
    const d = freshDir()
    cpSync(EXAMPLE, d, {
      recursive: true,
      filter: (src) => {
        const rel = relative(EXAMPLE, src)
        return ![
          "contract",
          "java",
          "diagrams",
          "src/domain/usecases/catalog",
          "src/domain/usecases/lending",
          "src/implementation/shared/behaviors",
          "src/implementation/frontend-shared/choreographies/catalog",
          "src/implementation/frontend-shared/choreographies/lending",
          "src/implementation/test"
        ].some((x) => rel === x || rel.startsWith(`${x}/`))
      }
    })
    linkTool(d)
    return d
  }
  const GEN = "java/domain/src/generated/java/example/library/domain"
  const BEHAVIOR_DELEGATES =
    "java/implementation/src/generated/java/example/library/implementation/behaviors/BehaviorDelegates.java"

  it("定義が 1 つも無くても、Java の側も、ユースケースが 0 のまま流す。指示の型は、指示の型のファイルが書き出す型から読む", () => {
    const d = emptyJavaApp()
    const r = scaffold(d)
    expect(r.err).toBe("")
    expect(r.code).toBe(0)
    expect(r.out).not.toContain("directive type cannot be determined")
    expect(read(join(d, REQUIREMENTS))).toContain("export const requirements = {}\n")
    expect(read(join(d, FRONT_TABLE))).toContain(
      "export function createFrontendChoreographies() {\n"
    )
    expect(existsSync(join(d, BACK_TABLE))).toBe(false)
    expect(existsSync(join(d, "contract/scenes.json"))).toBe(true)
    expect(existsSync(join(d, GEN, "usecases/UsecaseCatalog.java"))).toBe(true)
    expect(existsSync(join(d, GEN, "usecases/ResponseDirective.java"))).toBe(true)
    // ユースケースの無い R（ドメインの interface は無く、FACTORIES は空）
    const rJava = read(join(d, GEN, "usecases/R.java"))
    expect(rJava).toContain(
      "public final class R {\n  private R() {}\n\n  /** {@code FACTORY} の一覧（外から来た名前で引く） */\n  public static final UsecaseFactoryMap<ResponseDirective> FACTORIES = UsecaseFactoryMap.of();\n}\n"
    )
    expect(rJava).not.toContain("interface")
    // 定義の無いアクターの種別は、設定の subjects.actors の表の鍵だけ（java-usecase-api.md の 3 節）
    expect(read(join(d, GEN, "actors/ActorKind.java"))).toContain(
      "public enum ActorKind {\n  member,\n  librarian,\n  scheduler;\n"
    )
    // 空の振る舞いの表
    expect(read(join(d, BEHAVIOR_DELEGATES))).toContain(
      "  public record Deps() {}\n\n  /** 振る舞いの表（ユースケースごとに、呼ばれるたびに、新しい振る舞いをつなぐクラスを作る） */\n  public static DelegateMap of(Deps deps) {\n    return DelegateMap.builder().build();\n  }\n"
    )
    // 型の検査（TypeScript の側。空の表を読み込む index.ts）
    const parsed = ts.getParsedCommandLineOfConfigFile(join(d, "tsconfig.json"), undefined, {
      ...ts.sys,
      onUnRecoverableConfigFileDiagnostic: () => undefined
    })
    if (parsed === undefined) throw new Error("tsconfig が読めない")
    const files = parsed.fileNames.filter((f) => !f.endsWith("robustive.config.ts"))
    const errors = ts.getPreEmitDiagnostics(ts.createProgram(files, parsed.options))
    expect(errors.map((x) => ts.flattenDiagnosticMessageText(x.messageText, "\n"))).toEqual([])
    // check は、止めずに言い、中立の形と Java の層の比べ（定義が 0 のまま作り直したもの）を流して 0
    const c = check(d)
    expect(c.out).toContain("[INFO]: no use case definitions yet (")
    expect(c.err).toBe("")
    expect(c.code).toBe(0)
  })

  it("指示の型のファイルが、同じ名前の値と型を書き出しても、型は 1 つ", () => {
    const d = emptyJavaApp()
    const directive = join(d, "src/domain/usecases/directive.ts")
    write(
      directive,
      `${read(directive)}\nexport const ResponseDirective = {\n  responseWith: (statusCode: number) => ({ case: "responseWith" as const, statusCode })\n}\n`
    )
    const r = scaffold(d)
    expect(r.code).toBe(0)
    expect(existsSync(join(d, GEN, "usecases/R.java"))).toBe(true)
  })

  it("指示の型のファイルが書き出す型が 1 つでなければ、R と指示と振る舞いの表を作らず、知らせる", () => {
    for (const extra of ['export type Other = { case: "other" }\n', null]) {
      const d = emptyJavaApp()
      const directive = join(d, "src/domain/usecases/directive.ts")
      write(
        directive,
        extra === null
          ? read(directive).replace("export type ResponseDirective", "type ResponseDirective")
          : `${read(directive)}${extra}`
      )
      const r = scaffold(d)
      expect(r.err).toBe("")
      expect(r.code).toBe(0)
      expect(r.out).toContain(
        `\n[INFO]: R is not generated because the directive type cannot be determined (${shown(d, "src/domain/usecases/directive.ts")} does not export exactly one type)\n`
      )
      expect(existsSync(join(d, GEN, "usecases/R.java"))).toBe(false)
      expect(existsSync(join(d, GEN, "usecases/ResponseDirective.java"))).toBe(false)
      expect(existsSync(join(d, BEHAVIOR_DELEGATES))).toBe(false)
      expect(existsSync(join(d, GEN, "usecases/UsecaseCatalog.java"))).toBe(true)
    }
  })

  it("check: code.definitions.requirements を書かず、ユースケースの表が無ければ 1", () => {
    const d = freshDir()
    cpSync(EXAMPLE, d, { recursive: true })
    linkTool(d)
    rmSync(join(d, "src/domain/usecases/requirements.generated.ts"))
    const r = check(d)
    expect(r.code).toBe(1)
    expect(r.err).toContain(
      `[ERROR]: ${shown(d, "src/domain/usecases/requirements.generated.ts")}: no use case table (robustive scaffold creates it)\n`
    )
  })

  it("振る舞いの表（BehaviorDelegates）は、R のユースケースを並べ、DelegateMap を返す（仕様の形）", () => {
    const text = read(
      join(
        EXAMPLE,
        "java/implementation/src/generated/java/example/library/implementation/behaviors/BehaviorDelegates.java"
      )
    )
    expect(text).toContain(
      "public final class BehaviorDelegates {\n  private BehaviorDelegates() {}\n"
    )
    expect(text).toContain("  public record Deps(Lending lending) {\n")
    expect(text).toContain(`  public static DelegateMap of(Deps deps) {
    return DelegateMap.builder()
        .put(
            R.Lending.BorrowBook.FACTORY,
            () ->
                new BorrowBookDelegate(
                    actor -> new BorrowBookBehavior(deps.lending().borrowBook(), actor)))
        .put(
            R.Lending.RemindOverdueLoans.FACTORY,
            () ->
                new RemindOverdueLoansDelegate(
                    actor ->
                        new RemindOverdueLoansBehavior(deps.lending().remindOverdueLoans(), actor)))
        .put(
            R.Lending.ReturnBook.FACTORY,
            () ->
                new ReturnBookDelegate(
                    actor -> new ReturnBookBehavior(deps.lending().returnBook(), actor)))
        .build();
  }
`)
    // フロントの中だけのユースケース（catalog.searchBooks）は、載らない
    expect(text).not.toContain("SearchBooks")
  })
})
