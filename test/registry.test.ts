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
  AUTHORIZATION_TODO,
  backendChoreographiesText,
  frontendChoreographiesText,
  insertAuthorizationRows,
  missingAuthorizationRows,
  requirementsTableText
} from "../src/core/registry.js"
import {
  readAuthorizationTable,
  readExportedArity,
  readScenarioClasses
} from "../src/read/registry.js"
import { ROOT } from "./helpers.js"

/**
 * 登録の表（SPEC 8.8 節。docs/specifications/registration-tables.md）。生成の表の文、権限の表への差し込み、scaffold と
 * check の流れ（ゼロから作るときと、途中から機能を足すとき）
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

// ---- 仕様の文書の例（registration-tables.md の 2、3、5 節） ----

const SPEC_BLOCKS = [
  ...read(join(ROOT, "docs", "specifications", "registration-tables.md")).matchAll(
    /```ts\n([\s\S]*?)```/g
  )
].map((m) => m[1] ?? "")

describe("生成の表の文（registration-tables.md の 2〜4 節）", () => {
  it("仕様の文書の例と、空白・改行まで同じ", () => {
    expect(SPEC_BLOCKS).toHaveLength(4)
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

describe("権限の表への差し込み（registration-tables.md の 5 節）", () => {
  const KINDS = `export const ActorKind = { nobody: "nobody", member: "member", librarian: "librarian" } as const\n\n`
  const tableOf = (text: string) => readAuthorizationTable(write(join(freshDir(), "a.ts"), text))
  const insert = (text: string, missing: { domain: string; usecase: string }[]) =>
    insertAuthorizationRows(tableOf(text), missing)

  it("仕様の文書の例: 前の行のあとにカンマを足し、注釈と行を足す（注釈には割り込まない）", () => {
    const after = SPEC_BLOCKS[3] ?? ""
    const before = after.replace(/,\n {4}\/\/ TODO: [^\n]*\n {4}returnBook: [^\n]*/, "")
    expect(before).not.toContain("returnBook")
    expect(insert(KINDS + before, [{ domain: "lending", usecase: "returnBook" }])).toBe(
      KINDS + after
    )
  })

  it("足す所のほかは、1 バイトも変えない（注釈、true、行の終わりの注釈、末尾のカンマ、as const）", () => {
    const before = `${KINDS}/** 表 */
export const USECASE_AUTHORIZATION = {
  shop: {
    /** 注文 */
    order: { nobody: false, member: true, librarian: true }, // 会員と司書
  },
  // 在庫
  stock: {
    count: { nobody: false, member: false, librarian: true } /* 司書だけ */
  }
} as const satisfies Record<string, unknown>
`
    const after = insert(before, [
      { domain: "stock", usecase: "audit" },
      { domain: "shop", usecase: "cart" },
      { domain: "shop", usecase: "bag" }
    ])
    expect(after).toBe(`${KINDS}/** 表 */
export const USECASE_AUTHORIZATION = {
  shop: {
    /** 注文 */
    order: { nobody: false, member: true, librarian: true }, // 会員と司書
    ${AUTHORIZATION_TODO}
    bag: { nobody: false, member: false, librarian: false },
    ${AUTHORIZATION_TODO}
    cart: { nobody: false, member: false, librarian: false }
  },
  // 在庫
  stock: {
    count: { nobody: false, member: false, librarian: true }, /* 司書だけ */
    ${AUTHORIZATION_TODO}
    audit: { nobody: false, member: false, librarian: false }
  }
} as const satisfies Record<string, unknown>
`)
  })

  it("ドメインが表に無ければ、表の終わりに足す。空の表 {} にも足す。100 桁を超える行は、種別ごとに折る", () => {
    const empty = `${KINDS}export const USECASE_AUTHORIZATION: Record<string, unknown> = {}\n`
    expect(insert(empty, [{ domain: "shop", usecase: "order" }]))
      .toBe(`${KINDS}export const USECASE_AUTHORIZATION: Record<string, unknown> = {
  shop: {
    ${AUTHORIZATION_TODO}
    order: { nobody: false, member: false, librarian: false }
  }
}
`)
    const wide = `export const ActorKind = { aaaaaaaaaaaa: "a", bbbbbbbbbbbb: "b", cccccccccccc: "c", dddddddddddd: "d" }
export const USECASE_AUTHORIZATION = {
  shop: {
    order: { aaaaaaaaaaaa: true, bbbbbbbbbbbb: true, cccccccccccc: true, dddddddddddd: true }
  }
}
`
    expect(insert(wide, [{ domain: "shop", usecase: "returnTheBorrowedBook" }])).toBe(
      wide.replace(
        "dddddddddddd: true }\n",
        `dddddddddddd: true },
    ${AUTHORIZATION_TODO}
    returnTheBorrowedBook: {
      aaaaaaaaaaaa: false,
      bbbbbbbbbbbb: false,
      cccccccccccc: false,
      dddddddddddd: false
    }
`
      )
    )
  })

  it("差し込めない書き方（広げる書き方、計算した鍵、物の書き方で無い）は、null（書き換えない）", () => {
    const rows = `{\n  shop: {\n    order: { nobody: true, member: true, librarian: true }\n  }\n}`
    for (const [text, reason] of [
      [
        `${KINDS}const base = {}\nexport const USECASE_AUTHORIZATION = { ...base, shop: {} }\n`,
        "USECASE_AUTHORIZATION に、広げる書き方（...）がある"
      ],
      [
        `${KINDS}const k = "shop"\nexport const USECASE_AUTHORIZATION = { [k]: {} }\n`,
        "USECASE_AUTHORIZATION に、計算した鍵がある"
      ],
      [
        `${KINDS}export const USECASE_AUTHORIZATION = make()\n`,
        "USECASE_AUTHORIZATION が、物の書き方で無い"
      ],
      [
        `export const ActorKind = kinds\nexport const USECASE_AUTHORIZATION = ${rows}\n`,
        "ActorKind が、物の書き方で無い"
      ],
      [
        `${KINDS}const s = {}\nexport const USECASE_AUTHORIZATION = { shop: s }\n`,
        "ドメイン shop の値が、物の書き方で無い"
      ]
    ] as const) {
      const table = tableOf(text)
      expect(table.problem, text).toBe(reason)
      expect(insertAuthorizationRows(table, [{ domain: "shop", usecase: "cart" }]), text).toBe(null)
    }
    // 足りない行が無ければ、そのまま
    const table = tableOf(
      `${KINDS}const base = {}\nexport const USECASE_AUTHORIZATION = { ...base }\n`
    )
    expect(insertAuthorizationRows(table, [])).toBe(table.text)
  })

  it("行の足りなさは、表の鍵で見る（名前の順）", () => {
    const table = tableOf(`${KINDS}export const USECASE_AUTHORIZATION = { shop: { order: {} } }\n`)
    expect(
      missingAuthorizationRows(table, [
        { domain: "shop", usecase: "order" },
        { domain: "shop", usecase: "cart" },
        { domain: "account", usecase: "signIn" }
      ])
    ).toEqual([
      { domain: "account", usecase: "signIn" },
      { domain: "shop", usecase: "cart" }
    ])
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
    "src/implementation/shared/handOverToBackend.ts",
    "src/implementation/shared/scenarioDelegate.ts",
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
    `import { Scenario, empty, type Scenes } from "@lib/robustive"
import type { ResponseDirective } from "@domain/usecases/directive"

export const ${type}Scenes = {
  basics: { ユーザは押す: empty, バックエンドは確かめる: empty },
  alternatives: {},
  goals: { フロントエンドは出す: empty }
} satisfies Scenes
export type ${type}Scenes = typeof ${type}Scenes

export class ${type}Scenario extends Scenario<${type}Scenes, ResponseDirective> {
  static readonly scenes = ${type}Scenes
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
  it("定義が 1 つも無ければ、空の表を作って 0。TypeScript の節は、見出しと数の行だけ。型の検査を通る。ほかの命令は、今までどおり 2", () => {
    const d = app()
    const before = read(join(d, AUTHORIZATION))
    const r = scaffold(d)
    expect(r.err).toBe("")
    expect(r.code).toBe(0)
    expect(r.out).toBe(
      [
        "# TypeScript",
        "",
        "[gen] 0、[exists] 0、[missing] 0",
        "",
        "# Registry",
        "",
        `[gen]: ${shown(d, REQUIREMENTS)}`,
        `[gen]: ${shown(d, FRONT_TABLE)}`,
        `[gen]: ${shown(d, BACK_TABLE)}`,
        `[exists]: ${shown(d, AUTHORIZATION)}`,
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
    // visualize、update、check の、定義が無いときの誤りは、変えない
    for (const command of ["visualize", "update", "check"]) {
      const c = ioOf()
      expect(run([command, "--config", join(d, "robustive.config.ts")], c.io), command).toBe(2)
      expect(c.err()).toContain("定義のあるファイルが無い")
    }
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
    // 権限の表の行は残り、知らせる
    expect(registryOf(r.out)).toContain(
      "      [INFO]: 定義に無いユースケースの行がある: shop.order\n"
    )
  })

  it("ドメインのフォルダが無い（直下の定義だけ）なら、空の表を作る。空の権限の表には、何も足さない。型の検査を通る", () => {
    const d = app()
    define(d, ".", "lonely")
    const before = read(join(d, AUTHORIZATION))
    const r = scaffold(d)
    expect(r.code).toBe(0)
    expect(r.out).toContain("飛ばした: ")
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
        `[gen]: ${shown(d, FRONT_TABLE)}`,
        `[gen]: ${shown(d, BACK_TABLE)}`,
        `[exists]: ${shown(d, AUTHORIZATION)}`,
        ""
      ].join("\n")
    )
    expect(typeErrors(d)).toEqual([])
  })

  it("初めの 1 つ: 1 度流すだけで、雛形、生成の表 3 つ、権限の表の行（空の表への、初めのドメイン）が揃う。型の検査を通る", () => {
    const d = app()
    define(d, "shop", "order")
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
    expect(read(join(d, AUTHORIZATION))).toContain(`export const USECASE_AUTHORIZATION = {
  shop: {
    ${AUTHORIZATION_TODO}
    order: { nobody: false, member: false }
  }
}
`)
    expect(read(join(d, BACK_TABLE))).toContain(
      "      order: createBackendOrderChoreography(deps.shop.order)\n"
    )
    expect(registryOf(r.out)).toBe(
      [
        "# Registry",
        "",
        `[gen]: ${shown(d, REQUIREMENTS)}`,
        `[gen]: ${shown(d, FRONT_TABLE)}`,
        `[gen]: ${shown(d, BACK_TABLE)}`,
        `[rewrite]: ${shown(d, AUTHORIZATION)}`,
        "      [config required]: shop.order: 全部 false で足した。だれが始められるかを決めること",
        ""
      ].join("\n")
    )
    expect(typeErrors(d)).toEqual([])
    // 作ったあとの check は、登録の表について、何も言わない
    expect(check(d).err).not.toMatch(/登録の表|権限の表/)
  })

  it("権限の表のファイルが無いときは、作らずに言う", () => {
    const d = app({ authorization: null })
    define(d, "shop", "order")
    const r = scaffold(d)
    expect(r.code).toBe(0)
    expect(existsSync(join(d, AUTHORIZATION))).toBe(false)
    expect(r.out).toContain(
      `\n[config required]: 権限の表のファイルが無い: ${shown(d, AUTHORIZATION)}\n`
    )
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

  it("同じドメインにユースケースを足す: 人が書いた行、注釈、true は 1 バイトも変わらず、足した行だけが増える。型の検査を通る", () => {
    const d = built()
    define(d, "shop", "cart")
    const r = scaffold(d)
    expect(r.code).toBe(0)
    expect(read(join(d, AUTHORIZATION))).toBe(
      HAND.replace(
        "    order: { nobody: false, member: true }\n",
        `    order: { nobody: false, member: true },\n    ${AUTHORIZATION_TODO}\n    cart: { nobody: false, member: false }\n`
      )
    )
    expect(read(join(d, REQUIREMENTS))).toContain(
      "  shop: {\n    cart: CartScenario,\n    order: OrderScenario\n  }\n"
    )
    expect(registryOf(r.out)).toContain(
      `[rewrite]: ${shown(d, AUTHORIZATION)}\n      [config required]: shop.cart: 全部 false で足した。だれが始められるかを決めること\n`
    )
    expect(typeErrors(d)).toEqual([])
  })

  it("新しいドメインを足す: 表の終わりに、ドメインの項目を足す。型の検査を通る", () => {
    const d = built()
    define(d, "account", "signIn")
    expect(scaffold(d).code).toBe(0)
    expect(read(join(d, AUTHORIZATION))).toBe(
      HAND.replace(
        "    order: { nobody: false, member: true }\n  }\n",
        `    order: { nobody: false, member: true }\n  },\n  account: {\n    ${AUTHORIZATION_TODO}\n    signIn: { nobody: false, member: false }\n  }\n`
      )
    )
    expect(read(join(d, FRONT_TABLE))).toContain(
      "    account: {\n      signIn: createFrontendSignInChoreography(context)\n    },\n    shop: {\n"
    )
    expect(typeErrors(d)).toEqual([])
  })

  it("ユースケースを消す: 生成の表から消える。権限の表の行は残り、知らせる", () => {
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
    expect(registryOf(r.out)).toContain(
      `[rewrite]: ${shown(d, REQUIREMENTS)}\n[rewrite]: ${shown(d, FRONT_TABLE)}\n[rewrite]: ${shown(d, BACK_TABLE)}\n[exists]: ${shown(d, AUTHORIZATION)}\n      [INFO]: 定義に無いユースケースの行がある: shop.cart\n`
    )
  })

  it("作り手の引数を人が消した／足した: 流す前は check が古いと言い、流し直すと表が合う。引数が 2 つなら、載せずに 1", () => {
    const d = built()
    expect(run(["visualize", "--config", join(d, "robustive.config.ts")], ioOf().io)).toBe(0)
    expect(check(d).code).toBe(0)
    const front = join(d, FRONT, "shop/order.choreography.ts")
    const back = join(d, BACK, "shop/order.choreography.ts")
    writeFileSync(front, read(front).replace("  _context: FrontendChoreographyContext\n", ""))
    writeFileSync(
      back,
      read(back)
        .replace(/\(\n {2}deps: [^\n]*\n\)/, "()")
        .replace("backend: deps", "backend: {}")
    )
    const stale = check(d)
    expect(stale.code).toBe(1)
    expect(stale.err).toContain(
      `誤り: ${shown(d, FRONT_TABLE)}: 登録の表が古い（robustive scaffold で作り直す）\n`
    )
    expect(stale.err).toContain(
      `誤り: ${shown(d, BACK_TABLE)}: 登録の表が古い（robustive scaffold で作り直す）\n`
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
      `誤り: ${shown(d, `${FRONT}/shop/order.choreography.ts`)}: createFrontendOrderChoreography が読めない（書き出した関数で、引数は 0 か 1）\n`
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
        `[exists]: ${shown(d, FRONT_TABLE)}`,
        `[exists]: ${shown(d, BACK_TABLE)}`,
        `[exists]: ${shown(d, AUTHORIZATION)}`,
        ""
      ].join("\n")
    )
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
    // 権限の表は、全部のユースケースの行を足す
    expect(read(join(d, AUTHORIZATION))).toContain("    cart: { nobody: false, member: false }\n")
    expect(read(join(d, AUTHORIZATION))).toContain("    signIn: { nobody: false, member: false }\n")
  })

  it("Scenario を継ぐクラスが 1 つでない定義は、表に載せず、1", () => {
    const d = built()
    const cart = define(d, "shop", "cart")
    writeFileSync(cart, read(cart).replace("export class CartScenario", "class CartScenario"))
    const r = scaffold(d)
    expect(r.code).toBe(1)
    expect(r.err).toContain(
      `誤り: ${shown(d, "src/domain/usecases/shop/cart.ts")}: Scenario を継ぐクラスが 1 つでない\n`
    )
    expect(read(join(d, REQUIREMENTS))).not.toContain("Cart")
  })

  it("権限の表に差し込めない書き方なら、書き換えず、足りない行を言って 1", () => {
    const hand = HAND.replace(
      "export const USECASE_AUTHORIZATION = {\n",
      "const base = {}\nexport const USECASE_AUTHORIZATION = {\n  ...base,\n"
    )
    const d = app({ authorization: hand })
    define(d, "shop", "order")
    define(d, "shop", "cart")
    const r = scaffold(d)
    expect(r.code).toBe(1)
    expect(read(join(d, AUTHORIZATION))).toBe(hand)
    expect(r.err).toContain(
      `誤り: ${shown(d, AUTHORIZATION)}: 権限の表に差し込めない（USECASE_AUTHORIZATION に、広げる書き方（...）がある）。足りない行: shop.cart\n`
    )
  })

  it("check: ユースケースの表があれば、権限の表の足りない行を言って 1。生成の表が無いプロダクトは、見ない", () => {
    const d = built()
    expect(run(["visualize", "--config", join(d, "robustive.config.ts")], ioOf().io)).toBe(0)
    define(d, "shop", "cart")
    expect(run(["update", "--config", join(d, "robustive.config.ts")], ioOf().io)).toBe(0)
    const r = check(d)
    expect(r.code).toBe(1)
    expect(r.err).toContain(
      `誤り: ${shown(d, AUTHORIZATION)}: 権限の表に行が無い: shop.cart（robustive scaffold が足す）\n`
    )
    expect(r.err).toContain(
      `誤り: ${shown(d, REQUIREMENTS)}: 登録の表が古い（robustive scaffold で作り直す）\n`
    )
    // 生成の表を消すと（scaffold を使わないプロダクト）、登録の表について、何も言わない
    for (const p of [REQUIREMENTS, FRONT_TABLE, BACK_TABLE]) rmSync(join(d, p))
    expect(check(d).err).not.toMatch(/登録の表|権限の表/)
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
    `誤り: フロントとバックエンドの choreography の表が、同じファイルになる（${shown(d, "app/choreographies.generated.ts")}）。code.frontendChoreographies と code.backendChoreographies を、別の親のフォルダに置く\n`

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
    expect(scaffold(d).err).not.toContain("同じファイルになる")
  })
})

describe("バックエンドが Java（registration-tables.md の 6、8 節）", () => {
  /** 見本のアプリから、ユースケースと、その名残（behavior、choreography、試験、権限の表の行）を全部消したもの */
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
    const auth = join(d, AUTHORIZATION)
    write(
      auth,
      `${read(auth).slice(0, read(auth).indexOf("/** ユースケースごとに"))}export const USECASE_AUTHORIZATION = {}\n`
    )
    return d
  }
  const GEN = "java/domain/src/generated/java/example/library/domain"
  const BEHAVIOR_DELEGATES =
    "java/application/src/generated/java/example/library/application/behaviors/BehaviorDelegates.java"

  it("定義が 1 つも無くても、Java の側も、ユースケースが 0 のまま流す。指示の型は、指示の型のファイルが書き出す型から読む", () => {
    const d = emptyJavaApp()
    const r = scaffold(d)
    expect(r.err).toBe("")
    expect(r.code).toBe(0)
    expect(r.out).not.toContain("指示の型が決まらない")
    expect(read(join(d, REQUIREMENTS))).toContain("export const requirements = {}\n")
    expect(read(join(d, FRONT_TABLE))).toContain(
      "export function createFrontendChoreographies() {\n"
    )
    expect(existsSync(join(d, BACK_TABLE))).toBe(false)
    expect(existsSync(join(d, "contract/scenes.json"))).toBe(true)
    expect(existsSync(join(d, GEN, "usecases/UsecaseCatalog.java"))).toBe(true)
    expect(existsSync(join(d, GEN, "usecases/ResponseDirective.java"))).toBe(true)
    // ユースケースの無い R（record は部品なし。usecaseFrom は、どの名前でも空）
    const rJava = read(join(d, GEN, "usecases/R.java"))
    expect(rJava).toContain("  public record Requirements() {\n")
    expect(rJava).toContain("  public record Delegates() {\n  }\n")
    expect(rJava).toContain(
      "    return switch (domain) {\n      case null, default -> Optional.empty();\n    };\n"
    )
    expect(rJava).toContain("Optional<Usecase<?, ResponseDirective>> usecaseFrom(")
    // 空の振る舞いの表
    expect(read(join(d, BEHAVIOR_DELEGATES))).toContain(
      "  public record Deps() {}\n\n  public static R.Delegates of(Deps deps) {\n    return new R.Delegates();\n  }\n"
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
    // check は、定義が無いときの誤り（2）のまま
    expect(check(d).code).toBe(2)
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
        `\n[INFO]: 指示の型が決まらないので、R を作らない（${shown(d, "src/domain/usecases/directive.ts")} が書き出す型が、1 つでない）\n`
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
    rmSync(join(d, "src/domain/usecases/requirements.generated.ts"))
    const r = check(d)
    expect(r.code).toBe(1)
    expect(r.err).toContain(
      `誤り: ${shown(d, "src/domain/usecases/requirements.generated.ts")}: ユースケースの表が無い（robustive scaffold で作る）\n`
    )
  })

  it("振る舞いの表（BehaviorDelegates）は、R.Delegates のユースケースを並べる（仕様の形）", () => {
    const text = read(
      join(
        EXAMPLE,
        "java/application/src/generated/java/example/library/application/behaviors/BehaviorDelegates.java"
      )
    )
    expect(text).toContain(
      "public final class BehaviorDelegates {\n  private BehaviorDelegates() {}\n"
    )
    expect(text).toContain("  public record Deps(Lending lending) {\n")
    expect(text).toContain(`  public static R.Delegates of(Deps deps) {
    return new R.Delegates(
        new R.Delegates.Lending(
            () -> new BorrowBookBehavior(deps.lending().borrowBook()),
            () -> new RemindOverdueLoansBehavior(deps.lending().remindOverdueLoans()),
            () -> new ReturnBookBehavior(deps.lending().returnBook())));
  }
`)
    // フロントの中だけのユースケース（catalog.searchBooks）は、載らない
    expect(text).not.toContain("SearchBooks")
  })
})
