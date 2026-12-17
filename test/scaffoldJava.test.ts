import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync
} from "node:fs"
import { tmpdir } from "node:os"
import { join, relative, resolve } from "node:path"
import { pathToFileURL } from "node:url"
import { afterAll, describe, expect, it } from "vitest"
import { run, type Io } from "../src/command.js"
import {
  ContractFormatError,
  FORMAT_VERSION,
  parseContract,
  serializeContract,
  validateContract,
  type SceneContract
} from "../src/core/contract/format.js"
import { javaNotImplementedMarks } from "../src/core/contract/javaMarks.js"
import { readJavaBehaviors } from "../src/core/javaBehavior.js"
import { readScenesFile } from "../src/read/scenes.js"
import { writeJava } from "../src/core/contract/javaWrite.js"
import { packageNameProblem } from "../src/core/contract/names.js"
import { ROOT } from "./helpers.js"

/** 見本のアプリ（フロントが TypeScript、バックエンドが Java） */
const EXAMPLE = join(ROOT, "examples", "app-java")

const dir = mkdtempSync(join(tmpdir(), "robustive-scaffold-java-"))
afterAll(() => rmSync(dir, { recursive: true, force: true }))

let count = 0

/** 見本のアプリの定義と TypeScript を、作業用のフォルダに写す（中立の形、Java、図は写さない） */
function setup(): string {
  const d = join(dir, `case${++count}`)
  cpSync(EXAMPLE, d, {
    recursive: true,
    filter: (src) => {
      const rel = relative(EXAMPLE, src)
      return !["contract", "java", "diagrams"].some((x) => rel === x || rel.startsWith(`${x}/`))
    }
  })
  return d
}

function write(path: string, text: string): string {
  mkdirSync(join(path, ".."), { recursive: true })
  writeFileSync(path, text)
  return path
}

function edit(path: string, from: string | RegExp, to: string): void {
  const text = readFileSync(path, "utf8")
  const next = text.replace(from, to)
  if (next === text) throw new Error(`置き換える所が無い: ${String(from)}`)
  writeFileSync(path, next)
}

function ioOf(cwd: string) {
  const stdout: string[] = []
  const stderr: string[] = []
  const io: Io = {
    stdout: (t) => stdout.push(t),
    stderr: (t) => stderr.push(t),
    now: () => "2026-12-15 00:00 +09:00",
    git: () => null,
    cwd: () => cwd
  }
  return { io, out: () => stdout.join(""), err: () => stderr.join("") }
}

/** フォルダの中の、全部のファイル（道の順）と、中身 */
function filesOf(root: string): Map<string, string> {
  const out = new Map<string, string>()
  const walk = (d: string): void => {
    for (const e of readdirSync(d, { withFileTypes: true }).sort((a, b) =>
      a.name < b.name ? -1 : 1
    )) {
      const p = join(d, e.name)
      if (e.isDirectory()) walk(p)
      else out.set(relative(root, p), readFileSync(p, "utf8"))
    }
  }
  if (existsSync(root)) walk(root)
  return out
}

/** 中立の形と、Java の全部（道 → 中身） */
const outputsOf = (d: string): Map<string, string> =>
  new Map([
    ...[...filesOf(join(d, "contract"))].map(([p, t]) => [`contract/${p}`, t] as const),
    ...[...filesOf(join(d, "java"))].map(([p, t]) => [`java/${p}`, t] as const)
  ])

const shown = (d: string, p: string): string => relative(process.cwd(), join(d, p))

/**
 * 見本で、骨組みから書き入れた振る舞いと、その試験（図の見本。SPEC 4.11 節。Java のコンパイルも通る）。scaffold は、ある
 * ものを書き換えないので、空から作った骨組みとは違う。比べるときは除き、骨組みがあることだけを見る（道 → 骨組みの印）
 */
const WRITTEN: readonly (readonly [string, string])[] = [
  [
    "java/application/src/main/java/example/library/application/behaviors/lending/BorrowBookBehavior.java",
    "throw new NotImplementedYet("
  ],
  [
    "java/application/src/main/java/example/library/application/behaviors/lending/RemindOverdueLoansBehavior.java",
    "throw new NotImplementedYet("
  ],
  [
    "java/application/src/test/java/example/library/application/behaviors/lending/BorrowBookBehaviorTest.java",
    "void まだ書いていない()"
  ],
  [
    "java/application/src/test/java/example/library/application/behaviors/lending/RemindOverdueLoansBehaviorTest.java",
    "void まだ書いていない()"
  ]
]

/** 書き入れた振る舞いと試験を除いた、中立の形と Java。除いたものは、骨組み（印を持つ）であることを確かめる */
function outputsBesidesWritten(d: string, fresh: boolean): Map<string, string> {
  const all = outputsOf(d)
  for (const [path, mark] of WRITTEN) {
    const text = all.get(path)
    expect(text, path).toBeDefined()
    expect(text?.includes(mark), path).toBe(fresh)
    all.delete(path)
  }
  return all
}

const BEHAVIORS = "src/implementation/shared/behaviors"
const USECASES = "src/domain/usecases"
const GEN_APP = "java/application/src/generated/java/example/library/application/behaviors"
const GEN_DOMAIN = "java/domain/src/generated/java/example/library/domain"
const MAIN = "java/application/src/main/java/example/library/application/behaviors"

/**
 * ユースケースの一覧を、手で書いたファイル（src/domain/usecases/index.ts。生成の表の前の形）にする（設定の
 * code.definitions.requirements を書く。SPEC 8.8 節: 書けば、そのファイルを読む）
 */
function useHandRequirements(d: string): void {
  write(
    join(d, USECASES, "index.ts"),
    `import { robustive } from "@lib/robustive"
import { SearchBooksScenario } from "./catalog/searchBooks"
import { BorrowBookScenario } from "./lending/borrowBook"
import { RemindOverdueLoansScenario } from "./lending/remindOverdueLoans"
import { ReturnBookScenario } from "./lending/returnBook"

/** ドメインごとのユースケースの一覧（項目の値は、Scenario を継ぐクラス） */
export const requirements = {
  catalog: {
    searchBooks: SearchBooksScenario
  },
  lending: {
    borrowBook: BorrowBookScenario,
    returnBook: ReturnBookScenario,
    remindOverdueLoans: RemindOverdueLoansScenario
  }
}

export const R = robustive(requirements)
`
  )
  edit(
    join(d, "robustive.config.ts"),
    `backend: "java",`,
    `backend: "java",\n    definitions: { requirements: "src/domain/usecases/index.ts" },`
  )
}

/** scaffold を流す（終わりの符号と、出力） */
function scaffold(d: string, args: readonly string[] = []) {
  const r = ioOf(d)
  const code = run(["scaffold", ...args], r.io)
  return { code, out: r.out(), err: r.err() }
}

describe("robustive scaffold（バックエンドが Java。SPEC 8.7 節）", () => {
  it("見本（examples/app-java）の中立の形と Java を、空から作ると、コミットしたものと 1 バイトも違わない", () => {
    const d = setup()
    const r = scaffold(d)
    expect(r.err).toBe("")
    expect(r.code).toBe(0)
    const fresh = outputsBesidesWritten(d, true)
    const committed = outputsBesidesWritten(EXAMPLE, false)
    expect([...fresh.keys()]).toEqual([...committed.keys()])
    for (const [path, text] of committed) expect(fresh.get(path), path).toBe(text)
    // 環境で変わる値（絶対の道）を入れない
    for (const text of fresh.values()) expect(text).not.toContain(d)
  })

  it("同じ入力からは、別のフォルダでも、1 バイトも違わない。2 度目は、何も書き換えない", () => {
    const a = setup()
    const b = setup()
    expect(scaffold(a).code).toBe(0)
    expect(scaffold(b).code).toBe(0)
    expect(outputsOf(a)).toEqual(outputsOf(b))
    const again = scaffold(a)
    expect(again.code).toBe(0)
    expect(again.out).toContain(`\n[exists]: ${shown(a, "contract/scenes.json")}\n`)
    // 変わらなかったファイルも、[exists] で全部出す（何も書かない）
    expect(again.out).toContain("\n\n# backend: Java\n\n(shared)\n")
    expect(again.out).not.toContain("(deleted)")
    expect(again.out).toMatch(/\n\n\[gen\] 0、\[exists\] \d+、\[delete\] 0、\[scaffold\] 0\n$/)
    expect(again.out.match(/^ +(│ +)?\[exists\]: .*\.java$/gm)?.length).toBe(
      Number(/\[exists\] (\d+)、\[delete\]/.exec(again.out)?.[1])
    )
  })

  it("TypeScript の側は、behavior、フロントの choreography、フロントの試験だけ（バックエンドの分は作らない）", () => {
    const d = setup()
    rmSync(join(d, "src/implementation"), { recursive: true })
    mkdirSync(join(d, "src/implementation/shared"), { recursive: true })
    cpSync(
      join(EXAMPLE, "src/implementation/shared/endpoints.ts"),
      join(d, "src/implementation/shared/endpoints.ts")
    )
    const r = scaffold(d)
    expect(r.code).toBe(0)
    expect(
      [...filesOf(join(d, "src/implementation")).keys()].filter((p) => p.endsWith(".ts"))
    ).toEqual([
      "frontend-shared/choreographies/catalog/searchBooks.choreography.ts",
      "frontend-shared/choreographies/lending/borrowBook.choreography.ts",
      "frontend-shared/choreographies/lending/remindOverdueLoans.choreography.ts",
      "frontend-shared/choreographies/lending/returnBook.choreography.ts",
      // 登録の表（フロントの choreography の表だけ。バックエンドの表は、TypeScript のときだけ）
      "frontend-shared/choreographies.generated.ts",
      "shared/behaviors/catalog/searchBooks.behavior.ts",
      "shared/behaviors/lending/borrowBook.behavior.ts",
      "shared/behaviors/lending/remindOverdueLoans.behavior.ts",
      "shared/behaviors/lending/returnBook.behavior.ts",
      "shared/endpoints.ts",
      // remindOverdueLoans は、フロントが関わらない（サービスとバックエンドだけ）ので、フロントの試験の骨組みは無い
      "test/frontend-shared/borrowBook.spec.ts",
      "test/frontend-shared/returnBook.spec.ts",
      "test/frontend-shared/searchBooks.spec.ts"
    ])
    expect(r.out).not.toContain("createBackend")
    // バックエンドが Java なら、振る舞いの試験の骨組みは作らない（上の一覧に無い）。支えの行も言わない（SPEC 8.9 節）
    expect(r.out).not.toContain("behavior.spec.ts")
    expect(r.out).not.toContain("振る舞いの試験の支え")
    // 雛形を流した直後は、入口がまだ無い（誤りにせず、知らせる）
    expect(r.out.startsWith("# frontend: TypeScript\n\n")).toBe(true)
    expect(r.out).toContain(
      "\n  ├─ borrowBook\n  │     [INFO]: Endpoint Not Defined: behaviorにエンドポイント定義（BorrowBookEndpoints）"
    )
    expect(r.out).toContain(
      "\n  └─ returnBook\n        [INFO]: Endpoint Not Defined: behaviorにエンドポイント定義（ReturnBookEndpoints）"
    )
  })

  it("tests の frontend が false なら、TypeScript の側のフロントの試験の骨組みも作らない", () => {
    const d = setup()
    rmSync(join(d, "src/implementation"), { recursive: true })
    mkdirSync(join(d, "src/implementation/shared"), { recursive: true })
    cpSync(
      join(EXAMPLE, "src/implementation/shared/endpoints.ts"),
      join(d, "src/implementation/shared/endpoints.ts")
    )
    edit(
      join(d, "robustive.config.ts"),
      `backend: "java",`,
      `backend: "java",\n    tests: { frontend: false },`
    )
    const r = scaffold(d)
    expect(r.code).toBe(0)
    expect(existsSync(join(d, "src/implementation/test"))).toBe(false)
    expect(r.out).not.toContain(".spec.ts")
    expect(r.out).toContain("[gen] 8、[exists] 0、")
  })

  it("Scenes のファイルを名指ししても、Java は、全部のユースケースで作る（その旨を 1 行で言う）", () => {
    const d = setup()
    const r = scaffold(d, [join(d, USECASES, "catalog/searchBooks.ts")])
    expect(r.code).toBe(0)
    expect(r.out).toContain(
      "\n\n# Usecase API Contract\n\n[INFO]: Java は、全部のユースケースで作る（中立の形は 1 つなので、名指ししたユースケースに絞らない）\n[gen]: "
    )
    // TypeScript の側は、名指ししたユースケースだけ（Java の側の木には、全部が出る）
    const typescript = r.out.slice(0, r.out.indexOf("# Usecase API Contract"))
    expect(typescript).not.toMatch(/[├└]─ borrowBook\n/)
    expect(r.out.slice(r.out.indexOf("# backend: Java"))).toMatch(/[├└]─ borrowBook\n/)
    expect(outputsBesidesWritten(d, true)).toEqual(outputsBesidesWritten(EXAMPLE, false))
  })
})

describe("骨組みに、次のシーンを、注釈で書いておく（scaffold-java.md の 6 節）", () => {
  const fresh = (): { d: string; borrow: string; remind: string } => {
    const d = setup()
    expect(scaffold(d).code).toBe(0)
    return {
      d,
      borrow: readFileSync(join(d, MAIN, "lending/BorrowBookBehavior.java"), "utf8"),
      remind: readFileSync(join(d, MAIN, "lending/RemindOverdueLoansBehavior.java"), "utf8")
    }
  }

  it("入口は入口のシーンへ 1 行。シーンは、定義の線の順（basics の次、@next）。行き先がフロントのシーンでも、同じ形", () => {
    const { borrow, remind } = fresh()
    expect(borrow).toContain(
      [
        "      入口の値_バックエンドは貸し出しを記録する raw, Actor actor) throws Exception {",
        "    // 次のシーン:",
        "    //   return just(new BorrowBook.バックエンドは貸し出しを記録する(…));",
        '    throw new NotImplementedYet("lending.borrowBook.endpoints.basics.バックエンドは貸し出しを記録する");'
      ].join("\n")
    )
    expect(borrow).toContain(
      [
        "      BorrowBook.バックエンドは貸し出しを記録する scene, Actor actor) throws Exception {",
        "    // 次のシーン（条件を書いて、どれかへ進む）:",
        "    //   return just(new BorrowBook.貸し出し中の場合_バックエンドは予約を受け付ける(…));",
        "    //   return just(new BorrowBook.フロントエンドは貸し出しを表示する(…));",
        '    throw new NotImplementedYet("lending.borrowBook.basics.バックエンドは貸し出しを記録する");'
      ].join("\n")
    )
    // アクターのシーン（入口がある）から出る、basics の並びの線も書く
    expect(remind).toContain(
      [
        "      RemindOverdueLoans.サービスは延滞を確かめる scene, Actor actor) throws Exception {",
        "    // 次のシーン（条件を書いて、どれかへ進む）:",
        "    //   return just(new RemindOverdueLoans.バックエンドは督促を送る(…));",
        "    //   return just(new RemindOverdueLoans.延滞が無い場合_バックエンドは確かめた日を記録する(…));",
        '    throw new NotImplementedYet("lending.remindOverdueLoans.basics.サービスは延滞を確かめる");'
      ].join("\n")
    )
  })

  it("進む先の無いシーンは、今までの骨組み", () => {
    const { d } = fresh()
    const text = readFileSync(join(d, MAIN, "lending/ReturnBookBehavior.java"), "utf8")
    expect(text).not.toContain("次のシーン")
    expect(text).toBe(readFileSync(join(EXAMPLE, MAIN, "lending/ReturnBookBehavior.java"), "utf8"))
  })

  it("注釈の中の return は、線として読まない。印の数も変わらない", () => {
    const { d, borrow, remind } = fresh()
    // 印: 入口とシーンのメソッドの数だけ（注釈の中の文字は、数えない）
    expect(javaNotImplementedMarks("b.java", borrow)).toHaveLength(3)
    expect(javaNotImplementedMarks("r.java", remind)).toHaveLength(4)
    const usecases = ["borrowBook", "remindOverdueLoans"].flatMap(
      (name) => readScenesFile(join(d, "src/domain/usecases/lending", `${name}.ts`)).usecases
    )
    const read = readJavaBehaviors(
      [
        { file: "BorrowBookBehavior.java", text: borrow },
        { file: "RemindOverdueLoansBehavior.java", text: remind }
      ],
      usecases
    )
    expect(read.transitions.size).toBe(0)
    expect(read.unread).toEqual([])
  })

  it("check は、骨組みの注釈で変わらない（0）", () => {
    const { d } = fresh()
    const r = ioOf(d)
    expect(run(["check"], r.io), r.err()).toBe(0)
  })
})

describe("シーンが動く側（名前の主語。SPEC 8.7 節）", () => {
  it("言語をまたぐユースケースは、バックエンドのシーンがあるもの。フロントの中だけのものは、Java に出さない", () => {
    const contract = parseContract(readFileSync(join(EXAMPLE, "contract/scenes.json"), "utf8"))
    const flags = contract.domains.flatMap((d) =>
      d.usecases.map((u) => [`${d.name}.${u.name}`, u.frontendOnly])
    )
    expect(flags).toEqual([
      ["catalog.searchBooks", true],
      // 並びは、名前の順（ユースケースの表は、道具が作る。SPEC 8.8 節）
      ["lending.borrowBook", false],
      ["lending.remindOverdueLoans", false],
      ["lending.returnBook", false]
    ])
    const borrow = contract.domains[1]!.usecases[0]!
    if (borrow.frontendOnly) throw new Error("言語をまたぐはず")
    expect(borrow.courses.basics.map((s) => [s.name, s.side])).toEqual([
      ["ユーザは本を借りる", "frontend"],
      ["バックエンドは貸し出しを記録する", "backend"]
    ])
    expect(existsSync(join(EXAMPLE, GEN_DOMAIN, "usecases/catalog"))).toBe(false)
  })

  it("主語が システム のシーンは、誤り（1。何も書かない）", () => {
    const d = setup()
    edit(
      join(d, USECASES, "lending/returnBook.ts"),
      "バックエンドは返却を記録する",
      "システムは返却を記録する"
    )
    edit(
      join(d, BEHAVIORS, "lending/returnBook.behavior.ts"),
      /バックエンドは返却を記録する/g,
      "システムは返却を記録する"
    )
    const r = scaffold(d)
    expect(r.code).toBe(1)
    expect(r.err).toContain("誤り: Java に直せない型か、名前の問題がある（1 件）:\n")
    expect(r.err).toContain(
      `  src/domain/usecases/lending/returnBook.ts:9: 主語が「システム」（動く側を言わない、システム）。`
    )
    expect(r.err).toContain("— lending.returnBook.basics.システムは返却を記録する")
    expect(existsSync(join(d, "contract"))).toBe(false)
    expect(existsSync(join(d, "java"))).toBe(false)
  })

  it("一覧に無い主語は、誤り。設定の subjects に足せば、読める", () => {
    const d = setup()
    edit(join(d, USECASES, "catalog/searchBooks.ts"), "ユーザは本を探す", "司書は本を探す")
    edit(
      join(d, BEHAVIORS, "catalog/searchBooks.behavior.ts"),
      /ユーザは本を探す/g,
      "司書は本を探す"
    )
    const r = scaffold(d)
    expect(r.code).toBe(1)
    expect(r.err).toContain("主語「司書」が、主語の一覧に無い（")
    edit(
      join(d, "robustive.config.ts"),
      `project: "tsconfig.json",`,
      `project: "tsconfig.json",\n  subjects: { actors: ["司書"] },`
    )
    expect(scaffold(d).code).toBe(0)
  })

  it("アクター（ユーザ のほか）のシーンに入口があれば、バックエンドで動く（抽象メソッドと、入口の値の読み手が出る）", () => {
    const contract = parseContract(readFileSync(join(EXAMPLE, "contract/scenes.json"), "utf8"))
    const remind = contract.domains[1]!.usecases[1]!
    if (remind.frontendOnly) throw new Error("言語をまたぐはず")
    expect(remind.courses.basics.map((s) => [s.name, s.side])).toEqual([
      ["サービスは延滞を確かめる", "backend"],
      ["バックエンドは督促を送る", "backend"]
    ])
    expect(remind.endpoints?.entries.map((e) => e.scene)).toEqual(["サービスは延滞を確かめる"])
    const base = readFileSync(
      join(EXAMPLE, GEN_APP, "lending/RemindOverdueLoansBehaviorBase.java"),
      "utf8"
    )
    expect(base).toContain(
      "protected abstract Context<RemindOverdueLoans, ResponseDirective> サービスは延滞を確かめる("
    )
    expect(base).toContain("public static final class 入口の値_サービスは延滞を確かめる {")
    expect(base).toContain(
      "case RemindOverdueLoans.サービスは延滞を確かめる s -> サービスは延滞を確かめる(s, actor);"
    )
  })

  it("入口の無いアクターのシーンは、フロントで動く", () => {
    const d = setup()
    edit(join(d, USECASES, "lending/returnBook.ts"), "ユーザは本を返す", "サービスは本を返す")
    edit(
      join(d, BEHAVIORS, "lending/returnBook.behavior.ts"),
      /ユーザは本を返す/g,
      "サービスは本を返す"
    )
    expect(scaffold(d).code).toBe(0)
    const contract = parseContract(readFileSync(join(d, "contract/scenes.json"), "utf8"))
    const returnBook = contract.domains[1]!.usecases[2]!
    if (returnBook.frontendOnly) throw new Error("言語をまたぐはず")
    expect(returnBook.courses.basics.map((s) => [s.name, s.side])).toEqual([
      ["サービスは本を返す", "frontend"],
      ["バックエンドは返却を記録する", "backend"]
    ])
    const base = readFileSync(join(d, GEN_APP, "lending/ReturnBookBehaviorBase.java"), "utf8")
    expect(base).not.toContain(
      "protected abstract Context<ReturnBook, ResponseDirective> サービスは本を返す("
    )
  })

  it("入口が、ユーザ のシーンにあれば、誤り", () => {
    const d = setup()
    edit(
      join(d, BEHAVIORS, "lending/borrowBook.behavior.ts"),
      "[EB.バックエンドは貸し出しを記録する]: {\n      bookId",
      "[EB.ユーザは本を借りる]: { bookId: string }\n    [EB.バックエンドは貸し出しを記録する]: {\n      bookId"
    )
    const r = scaffold(d)
    expect(r.code).toBe(1)
    expect(r.err).toContain(
      "入口が、画面から操作するアクターのシーンにある（主語「ユーザ」。フロントで動くシーン）。入口は、主語がバックエンド（「バックエンドは」）のシーンか、「ユーザ」／「user」のほかのアクターのシーンに書く（"
    )
    expect(r.err).toContain("— lending.borrowBook.endpoints.ユーザは本を借りる")
    expect(existsSync(join(d, "contract"))).toBe(false)
  })

  it("入口が、フロントエンドのシーンにあれば、誤り", () => {
    const d = setup()
    edit(
      join(d, USECASES, "lending/borrowBook.ts"),
      "    バックエンドは貸し出しを記録する:",
      "    フロントエンドは貸し出しを頼む: { bookId: BookId }\n    バックエンドは貸し出しを記録する:"
    )
    edit(
      join(d, BEHAVIORS, "lending/borrowBook.behavior.ts"),
      "[EB.バックエンドは貸し出しを記録する]: {\n      bookId",
      "[EB.フロントエンドは貸し出しを頼む]: { bookId: string }\n    [EB.バックエンドは貸し出しを記録する]: {\n      bookId"
    )
    const r = scaffold(d)
    expect(r.code).toBe(1)
    expect(r.err).toContain(
      "入口が、フロントエンドのシーンにある（主語「フロントエンド」。フロントで動くシーン）。"
    )
    expect(r.err).toContain("主語を「バックエンドは」に直す。SPEC 8.7 節）")
    expect(r.err).toContain("— lending.borrowBook.endpoints.フロントエンドは貸し出しを頼む")
  })

  it("goals の システム も、誤り（フロントの中だけのユースケースも）", () => {
    const d = setup()
    edit(
      join(d, USECASES, "lending/borrowBook.ts"),
      /フロントエンドは貸し出しを表示する/g,
      "システムは貸し出しを表示する"
    )
    edit(
      join(
        d,
        "src/implementation/frontend-shared/choreographies/lending/borrowBook.choreography.ts"
      ),
      /フロントエンドは貸し出しを表示する/g,
      "システムは貸し出しを表示する"
    )
    edit(
      join(d, USECASES, "catalog/searchBooks.ts"),
      /フロントエンドは見つかった本を並べる/g,
      "システムは見つかった本を並べる"
    )
    edit(
      join(d, BEHAVIORS, "catalog/searchBooks.behavior.ts"),
      "フロントエンドは見つかった本を並べる",
      "システムは見つかった本を並べる"
    )
    edit(
      join(
        d,
        "src/implementation/frontend-shared/choreographies/catalog/searchBooks.choreography.ts"
      ),
      /フロントエンドは見つかった本を並べる/g,
      "システムは見つかった本を並べる"
    )
    const r = scaffold(d)
    expect(r.code).toBe(1)
    expect(r.err).toContain("誤り: Java に直せない型か、名前の問題がある（2 件）:\n")
    expect(r.err).toContain("主語が「システム」（動く側を言わない、システム）。")
    expect(r.err).toContain("— lending.borrowBook.goals.システムは貸し出しを表示する")
    expect(r.err).toContain("— catalog.searchBooks.goals.システムは見つかった本を並べる")
    expect(existsSync(join(d, "contract"))).toBe(false)
  })

  it("注記 @frontend は、読まない（主語がバックエンドなら、バックエンド）", () => {
    const d = setup()
    edit(
      join(d, USECASES, "lending/returnBook.ts"),
      "    バックエンドは返却を記録する:",
      "    /** @frontend */\n    バックエンドは返却を記録する:"
    )
    expect(scaffold(d).code).toBe(0)
    const base = readFileSync(join(d, GEN_APP, "lending/ReturnBookBehaviorBase.java"), "utf8")
    expect(base).toContain(
      "protected abstract Context<ReturnBook, ResponseDirective> バックエンドは返却を記録する("
    )
  })

  it("入口がまだ無いユースケース: 抽象メソッドと骨組みは作る。入口の値の読み手と、入口のメソッドは無い", () => {
    const base = readFileSync(join(EXAMPLE, GEN_APP, "lending/ReturnBookBehaviorBase.java"), "utf8")
    expect(base).not.toContain("入口の値_")
    expect(base).not.toContain("入口_")
    expect(base).toContain(
      "    throw new SceneNotFound(\n        Usecase.entryPathOf(scenario.domain(), scenario.usecase(), course, sceneName));\n"
    )
    // R と Delegates には、入口の有無に関わらず、言語をまたぐユースケースの全部が載る。フロントの中だけのものは、R だけ
    const r = readFileSync(join(EXAMPLE, GEN_DOMAIN, "usecases/R.java"), "utf8")
    expect(r).toContain(
      `            case "returnBook" ->\n                Optional.of(\n                    this.lending.returnBookFactory\n`
    )
    expect(r).toContain("public final ReturnBookCourses returnBook;")
    expect(r).not.toContain("SearchBooksCourses")
    expect(r).not.toContain("searchBooks()")
    const skeleton = readFileSync(join(EXAMPLE, MAIN, "lending/ReturnBookBehavior.java"), "utf8")
    expect(skeleton).toContain(
      `throw new NotImplementedYet("lending.returnBook.basics.バックエンドは返却を記録する");`
    )
    expect(skeleton).toContain("public ReturnBookBehavior(Deps deps) {")
    // 入口のあるユースケースは、読み手と登録がある
    const borrow = readFileSync(
      join(EXAMPLE, GEN_APP, "lending/BorrowBookBehaviorBase.java"),
      "utf8"
    )
    expect(borrow).toContain(
      "public static final class 入口の値_バックエンドは貸し出しを記録する {"
    )
  })
})

describe("R の型の付いた usecaseFrom（SPEC 8.7 節）", () => {
  const r = (): string => readFileSync(join(EXAMPLE, GEN_DOMAIN, "usecases/R.java"), "utf8")

  it("名前で振り分け、見つかったユースケースの Supplier だけを呼んで set する。終わりは case null, default で空", () => {
    const text = r()
    expect(text).toContain(
      [
        "  public Optional<Usecase<?, ResponseDirective>> usecaseFrom(",
        "      String domain,",
        "      String usecase,",
        "      String course,",
        "      String sceneName,",
        "      RawValues raw,",
        "      Delegates delegates) {",
        '    Objects.requireNonNull(delegates, "delegates");',
        "    return switch (domain) {",
        '      case "catalog" ->',
        "          switch (usecase) {",
        '            case "searchBooks" ->',
        "                Optional.of(",
        "                    this.catalog.searchBooksFactory",
        "                        .usecaseFrom(course, sceneName, raw)",
        "                        .set(new FrontendOnlyDelegate()));",
        "            case null, default -> Optional.empty();",
        "          };",
        '      case "lending" ->',
        "          switch (usecase) {",
        '            case "borrowBook" ->',
        "                Optional.of(",
        "                    this.lending.borrowBookFactory",
        "                        .usecaseFrom(course, sceneName, raw)",
        "                        .set(delegates.lending().borrowBook().get()));"
      ].join("\n")
    )
    expect(text).toContain(
      [
        "            case null, default -> Optional.empty();",
        "          };",
        "      case null, default -> Optional.empty();",
        "    };",
        "  }"
      ].join("\n")
    )
    // 未検査のキャストと @SuppressWarnings は、書かない
    expect(text).not.toContain("@SuppressWarnings")
    expect(text).not.toContain("(Usecase<")
  })

  it("R.Delegates は、部品を持つ record だけ（何も実装しない。delegateFor が無い）", () => {
    const text = r()
    expect(text).toContain("  public record Delegates(Lending lending) {\n")
    expect(text).not.toContain("DelegateProvider")
    expect(text).not.toContain("delegateFor")
    expect(text).not.toContain("@Override")
    expect(text).not.toContain("IllegalStateException")
    expect(text).toContain("import io.github.robustive.RawValues;\n")
    expect(text).toContain("import io.github.robustive.Usecase;\n")
    expect(text).toContain("import java.util.Optional;\n")
    // UsecaseFactory は、Robustive から継ぐ入れ子の型（読み込まない）
    expect(text).not.toContain("import io.github.robustive.UsecaseFactory;")
  })

  it("ドメインのクラスは、register の結果を private final のフィールドに持ち、コースの型にも同じものを渡す", () => {
    const text = r()
    expect(text).toContain(
      "    private final UsecaseFactory<BorrowBook, ResponseDirective> borrowBookFactory;\n"
    )
    expect(text).toContain(
      [
        '      this.borrowBookFactory = register("lending", "borrowBook", requirements.borrowBook());',
        "      this.borrowBook = new BorrowBookCourses(this.borrowBookFactory);"
      ].join("\n")
    )
    expect(text).toContain(
      [
        "      this.remindOverdueLoansFactory =",
        '          register("lending", "remindOverdueLoans", requirements.remindOverdueLoans());',
        "      this.remindOverdueLoans = new RemindOverdueLoansCourses(this.remindOverdueLoansFactory);"
      ].join("\n")
    )
  })
})

describe("フロントの中だけのユースケースも、R に載せる（SPEC 8.7 節）", () => {
  const r = (): string => readFileSync(join(EXAMPLE, GEN_DOMAIN, "usecases/R.java"), "utf8")

  it("ドメインのクラスに、register の結果だけを持つ（素の Scenario、シーンの型は Scene）。コースの型のフィールドは無い", () => {
    const text = r()
    expect(text).toContain("import io.github.robustive.Scene;\n")
    expect(text).toContain(
      [
        "  /** ドメイン catalog */",
        "  public final class Catalog {",
        "",
        "    /** catalog.searchBooks の {@code register} の結果（フロントの中だけ。{@code usecaseFrom} が使う） */",
        "    private final UsecaseFactory<Scene, ResponseDirective> searchBooksFactory;",
        "",
        "    private Catalog() {",
        '      this.searchBooksFactory = register("catalog", "searchBooks", Scenario::new);',
        "    }",
        "  }"
      ].join("\n")
    )
    // ドメインのフィールドは、定義の順（catalog が先）
    expect(text).toContain(
      "  /** ドメイン catalog */\n  public final Catalog catalog;\n\n  /** ドメイン lending */\n  public final Lending lending;\n"
    )
    expect(text).toContain(
      "    this.catalog = new Catalog();\n    this.lending = new Lending(requirements.lending());\n"
    )
  })

  it("R.Requirements と R.Delegates に、欄は置かない（フロントの中だけしか無いドメインは、部品を持たない）", () => {
    const text = r()
    expect(text).toContain("  public record Requirements(Lending lending) {\n")
    expect(text).toContain("  public record Delegates(Lending lending) {\n")
    expect(text).not.toContain("record Catalog")
    expect(text).not.toContain("withCatalog")
    expect(text).not.toContain("withSearchBooks")
    expect(text).not.toContain("delegates.catalog()")
  })

  it("FrontendOnlyDelegate は、権限の表だけを確かめ、next は IllegalStateException。entry は書かない", () => {
    const text = readFileSync(
      join(EXAMPLE, GEN_DOMAIN, "usecases/FrontendOnlyDelegate.java"),
      "utf8"
    )
    expect(text).toContain("package example.library.domain.usecases;\n")
    expect(text).toContain(
      "public final class FrontendOnlyDelegate implements ScenarioDelegate<Scene, ResponseDirective> {\n"
    )
    expect(text).toContain(
      [
        "  @Override",
        "  public boolean authorize(Actor actor, String domain, String usecase) {",
        "    return actor.isAuthorizedTo(domain, usecase);",
        "  }"
      ].join("\n")
    )
    expect(text).toContain(
      [
        "  @Override",
        "  public Context<Scene, ResponseDirective> next(",
        "      Context<Scene, ResponseDirective> to,",
        "      Actor actor,",
        "      Scenario<Scene, ResponseDirective> scenario) {",
        "    throw new IllegalStateException(",
        '        "フロントの中だけのユースケースは、流さない: "',
        "            + Usecase.pathOf(scenario.domain(), scenario.usecase(), to.scene()));",
        "  }"
      ].join("\n")
    )
    expect(text).not.toContain(" entry(")
    expect(text).not.toContain("complete(")
  })

  it("フロントの中だけのユースケースが無ければ、FrontendOnlyDelegate を作らない（生成のフォルダに残っていれば、消す）", () => {
    const d = setup()
    expect(scaffold(d).code).toBe(0)
    const delegate = join(d, GEN_DOMAIN, "usecases/FrontendOnlyDelegate.java")
    expect(existsSync(delegate)).toBe(true)
    // searchBooks に、バックエンドのシーンを置く（言語をまたぐユースケースになる）
    edit(
      join(d, USECASES, "catalog/searchBooks.ts"),
      "フロントエンドは手元の目録を絞り込む",
      "バックエンドは手元の目録を絞り込む"
    )
    edit(
      join(d, BEHAVIORS, "catalog/searchBooks.behavior.ts"),
      /フロントエンドは手元の目録を絞り込む/g,
      "バックエンドは手元の目録を絞り込む"
    )
    const again = scaffold(d)
    expect(again.code).toBe(0)
    expect(again.out).toContain(
      `  [delete]: ${shown(d, `${GEN_DOMAIN}/usecases/FrontendOnlyDelegate.java`)}\n`
    )
    expect(existsSync(delegate)).toBe(false)
    const text = readFileSync(join(d, GEN_DOMAIN, "usecases/R.java"), "utf8")
    expect(text).not.toContain("FrontendOnlyDelegate")
    expect(text).not.toContain("import io.github.robustive.Scene;")
    expect(text).toContain("  public record Delegates(Catalog catalog, Lending lending) {\n")
  })
})

describe("振る舞いの枠のアクター（authorize は final。設定の code.java.actorType。SPEC 8.7 節）", () => {
  const target = (actorType?: string) => ({
    layout: {
      domainGenerated: "g/domain",
      applicationGenerated: "g/application",
      applicationMain: "main",
      applicationTest: "test"
    },
    basePackage: "example.library",
    runtimePackage: "io.github.robustive",
    contractFile: "contract/scenes.json",
    ...(actorType === undefined ? {} : { actorType })
  })
  const BEHAVIOR_DIR = "example/library/application/behaviors/lending"
  const filesWith = (actorType?: string): Map<string, string> => {
    const contract = parseContract(readFileSync(join(EXAMPLE, "contract/scenes.json"), "utf8"))
    const result = writeJava(contract, target(actorType))
    if (!result.ok) throw new Error(result.problems.join("\n"))
    return new Map(result.files.map((f) => [f.path, f.content]))
  }

  it("authorize は final（書き換えて、権限の確かめを外せない）", () => {
    for (const name of ["BorrowBook", "ReturnBook", "RemindOverdueLoans"]) {
      const base = readFileSync(join(EXAMPLE, GEN_APP, `lending/${name}BehaviorBase.java`), "utf8")
      expect(base).toContain(
        "  @Override\n  public final boolean authorize(Actor actor, String domain, String usecase) {\n    return actor.isAuthorizedTo(domain, usecase);\n"
      )
    }
  })

  it("書かなければ、アクターは実行の仕組みの Actor のまま（productActor は無い）", () => {
    const files = filesWith()
    const base = files.get(`g/application/${BEHAVIOR_DIR}/BorrowBookBehaviorBase.java`) ?? ""
    expect(base).toContain("import io.github.robustive.Actor;\n")
    expect(base).not.toContain("productActor")
    expect(base).toContain(
      "    private 入口の値_バックエンドは貸し出しを記録する(RawValues raw) {\n"
    )
    // 見本（書かない）と、1 バイトも違わない
    expect(base).toBe(
      readFileSync(join(EXAMPLE, GEN_APP, "lending/BorrowBookBehaviorBase.java"), "utf8")
    )
  })

  it("終わりの名前が Actor なら、プロダクトの型を読み込み、実行の仕組みの Actor を完全な名前で書く", () => {
    const files = filesWith("example.library.domain.actors.Actor")
    const base = files.get(`g/application/${BEHAVIOR_DIR}/BorrowBookBehaviorBase.java`) ?? ""
    expect(base).toContain("import example.library.domain.actors.Actor;\n")
    expect(base).not.toContain("import io.github.robustive.Actor;")
    expect(base).toContain(
      "  public final boolean authorize(io.github.robustive.Actor actor, String domain, String usecase) {\n"
    )
    expect(base).toContain("バックエンドは貸し出しを記録する(\n")
    expect(base).toContain(
      "入口の値_バックエンドは貸し出しを記録する raw, Actor actor) throws Exception;"
    )
    expect(base).toContain(
      "BorrowBook.バックエンドは貸し出しを記録する scene, Actor actor) throws Exception;"
    )
    expect(base).toContain("io.github.robustive.Actor actor,")
    expect(base).toContain("(s, productActor(actor));")
    expect(base).toContain("(raw), productActor(actor));")
    expect(base).toContain(
      [
        "  private static Actor productActor(io.github.robustive.Actor actor) {",
        "    if (actor instanceof Actor self) {",
        "      return self;",
        "    }",
        '    throw new IllegalStateException("このプロダクトのアクターでない: " + actor.getClass().getName());',
        "  }"
      ].join("\n")
    )
    // 試験の骨組みから、入口の値の読み手を作れる（同じパッケージ）
    expect(base).toContain("    入口の値_バックエンドは貸し出しを記録する(RawValues raw) {\n")
    const skeleton = files.get(`main/${BEHAVIOR_DIR}/BorrowBookBehavior.java`) ?? ""
    expect(skeleton).toContain("import example.library.domain.actors.Actor;\n")
    expect(skeleton).not.toContain("io.github.robustive.Actor")
    expect(skeleton).toContain("入口の値_バックエンドは貸し出しを記録する raw, Actor actor)")
    const test = files.get(`test/${BEHAVIOR_DIR}/BorrowBookBehaviorTest.java`) ?? ""
    expect(test).toContain(
      [
        "    var behavior = new BorrowBookBehavior(new BorrowBookBehavior.Deps());",
        "    var raw = new BorrowBookBehavior.入口の値_バックエンドは貸し出しを記録する(RawValues.empty());",
        "    assertThatThrownBy(() -> behavior.入口_バックエンドは貸し出しを記録する(raw, null))",
        "        .isInstanceOf(NotImplementedYet.class);"
      ].join("\n")
    )
    expect(test).not.toContain("Actor")
    expect(test).not.toContain("Scenario")
    // FrontendOnlyDelegate は、狭めない
    const frontendOnly =
      files.get("g/domain/example/library/domain/usecases/FrontendOnlyDelegate.java") ?? ""
    expect(frontendOnly).toContain("import io.github.robustive.Actor;\n")
    expect(frontendOnly).not.toContain("productActor")
  })

  it("終わりの名前が違えば、両方を読み込む", () => {
    const files = filesWith("example.library.domain.actors.LibraryActor")
    const base = files.get(`g/application/${BEHAVIOR_DIR}/ReturnBookBehaviorBase.java`) ?? ""
    expect(base).toContain("import example.library.domain.actors.LibraryActor;\n")
    expect(base).toContain("import io.github.robustive.Actor;\n")
    expect(base).toContain(
      "  public final boolean authorize(Actor actor, String domain, String usecase) {\n"
    )
    expect(base).toContain("  private static LibraryActor productActor(Actor actor) {\n")
    expect(base).toContain("ReturnBook.バックエンドは返却を記録する scene, LibraryActor actor)")
    // 入口がまだ無いユースケースの試験の骨組みは、今のまま（流せる所が無い）
    const test = files.get(`test/${BEHAVIOR_DIR}/ReturnBookBehaviorTest.java`) ?? ""
    expect(test).toContain("    // 入口が無い（流せる所が無い）\n")
    const skeleton = files.get(`main/${BEHAVIOR_DIR}/ReturnBookBehavior.java`) ?? ""
    expect(skeleton).toContain("import example.library.domain.actors.LibraryActor;\n")
    expect(skeleton).toContain("scene, LibraryActor actor)")
  })
})

describe("止まる条件（線の外の型、名前。全部を集めて言う）", () => {
  it("R の中のドメインのクラスの名前が、R の中の型や、読み込む型と重なれば、Java に書けない所として言う", () => {
    const value = JSON.parse(readFileSync(join(EXAMPLE, "contract/scenes.json"), "utf8"))
    const target = {
      layout: {
        domainGenerated: "g/domain",
        applicationGenerated: "g/application",
        applicationMain: "main",
        applicationTest: "test"
      },
      basePackage: "example.library",
      runtimePackage: "io.github.robustive",
      contractFile: "contract/scenes.json"
    }
    const renamed = (name: string): string[] => {
      const contract = structuredClone(value)
      contract.domains[1].name = name
      contract.actors.authorization.usecases = contract.actors.authorization.usecases.map(
        (row: { domain: string }) => (row.domain === "lending" ? { ...row, domain: name } : row)
      )
      const result = writeJava(parseContract(JSON.stringify(contract)), target)
      return result.ok ? [] : [...result.problems]
    }
    expect(renamed("requirements")).toContain(
      "requirements: R の中のドメインのクラスの名前 Requirements が、R の中の型 Requirements と重なる"
    )
    expect(renamed("borrowBook")).toContain(
      "borrowBook: R の中のドメインのクラスの名前 BorrowBook が、シーンの型 borrowBook.borrowBook と重なる"
    )
    expect(renamed("scenario")).toContain(
      "scenario: R の中のドメインのクラスの名前 Scenario が、R が読み込む型 Scenario と重なる"
    )
    // R が読み込む型（型の付いた usecaseFrom の分が入り、delegateFor の分が抜けた）
    expect(renamed("usecaseFactory")).toContain(
      "usecaseFactory: R の中のドメインのクラスの名前 UsecaseFactory が、R が読み込む型 UsecaseFactory と重なる"
    )
    expect(renamed("optional")).toContain(
      "optional: R の中のドメインのクラスの名前 Optional が、R が読み込む型 Optional と重なる"
    )
    expect(renamed("rawValues")).toContain(
      "rawValues: R の中のドメインのクラスの名前 RawValues が、R が読み込む型 RawValues と重なる"
    )
    expect(renamed("usecase")).toContain(
      "usecase: R の中のドメインのクラスの名前 Usecase が、R が読み込む型 Usecase と重なる"
    )
    expect(renamed("scene")).toContain(
      "scene: R の中のドメインのクラスの名前 Scene が、R が読み込む型 Scene と重なる"
    )
    expect(renamed("frontendOnlyDelegate")).toContain(
      "frontendOnlyDelegate: R の中のドメインのクラスの名前 FrontendOnlyDelegate が、R が読み込む型 FrontendOnlyDelegate と重なる"
    )
    expect(renamed("delegateProvider")).toEqual([])
    expect(renamed("override")).toEqual([])
    expect(renamed("illegalStateException")).toEqual([])
    expect(renamed("plain")).toContain(
      "plain: ドメインの名前が、R.Requirements の作り方 plain と重なる"
    )
    expect(renamed("loans")).toEqual([])
  })

  it("線の外の型は、場所と理由を、全部言って 1", () => {
    const d = setup()
    edit(
      join(d, USECASES, "lending/returnBook.ts"),
      "バックエンドは返却を記録する: withValues<{ bookId: BookId }>()",
      "バックエンドは返却を記録する: withValues<{ bookId: BookId; at: Date; pair: [string, string]; extra: unknown; late: number | undefined }>()"
    )
    const r = scaffold(d)
    expect(r.code).toBe(1)
    expect(r.err).toContain("（4 件）")
    for (const reason of [
      "Date（日時は、ISO 8601 の文字で書く）",
      "タプル",
      "unknown",
      "T | undefined"
    ]) {
      expect(r.err).toContain(reason)
    }
    expect(r.err).toContain(
      "src/domain/usecases/lending/returnBook.ts:9: タプル — lending.returnBook.basics.バックエンドは返却を記録する（項目 pair）"
    )
  })

  it("requirements の前の形（Scenario<…> を直に書く。1.2.0 まで）は、読まない。直し方を言って 1（何も書かない）", () => {
    const d = setup()
    useHandRequirements(d)
    edit(
      join(d, USECASES, "index.ts"),
      "    returnBook: ReturnBookScenario,",
      "    returnBook: Scenario<ReturnBookScenes, ResponseDirective>,"
    )
    const r = scaffold(d)
    expect(r.code).toBe(1)
    expect(r.err).toContain(
      "  src/domain/usecases/index.ts:14: ユースケースが、前の形（Scenario<…> を直に書く。Robustive-ts 1.2.0 まで）。読まない。Scenario<シーンの型, 指示の型> を継ぐクラスの名前（export class XxxScenario extends Scenario<XxxScenes, 指示の型> { static readonly scenes = XxxScenes } を定義のファイルに書き、requirements には xxx: XxxScenario と書く。Robustive-ts 1.3.0 の形）に直す — lending.returnBook"
    )
    expect(existsSync(join(d, "contract"))).toBe(false)
  })

  it("requirements の項目の値が、Scenario を継ぐクラスでなければ、1", () => {
    const d = setup()
    useHandRequirements(d)
    edit(
      join(d, USECASES, "lending/returnBook.ts"),
      "export class ReturnBookScenario extends Scenario<ReturnBookScenes, ResponseDirective> {",
      "export class ReturnBookScenario {"
    )
    const r = scaffold(d)
    expect(r.code).toBe(1)
    expect(r.err).toContain(
      "  src/domain/usecases/index.ts:14: ユースケースが、Scenario<シーンの型, 指示の型> を継ぐクラスの名前（"
    )
  })

  it("Scenario を継ぐクラスに static readonly scenes が無ければ、1", () => {
    const d = setup()
    edit(
      join(d, USECASES, "lending/returnBook.ts"),
      "  static readonly scenes = ReturnBookScenes\n",
      "  readonly scenes = ReturnBookScenes\n"
    )
    const r = scaffold(d)
    expect(r.code).toBe(1)
    expect(r.err).toMatch(
      /src\/domain\/usecases\/lending\/returnBook\.ts:\d+: Scenario を継ぐクラス ReturnBookScenario に、static readonly scenes（= シーンの定義の値）が無い — lending\.returnBook/
    )
    expect(existsSync(join(d, "contract"))).toBe(false)
  })

  it("static readonly scenes が、シーンの型と違う定義を指していれば、1", () => {
    const d = setup()
    edit(
      join(d, USECASES, "lending/returnBook.ts"),
      'import type { ResponseDirective } from "@domain/usecases/directive"\n',
      'import type { ResponseDirective } from "@domain/usecases/directive"\nimport { BorrowBookScenes } from "./borrowBook"\n'
    )
    edit(
      join(d, USECASES, "lending/returnBook.ts"),
      "  static readonly scenes = ReturnBookScenes\n",
      "  static readonly scenes = BorrowBookScenes\n"
    )
    const r = scaffold(d)
    expect(r.code).toBe(1)
    expect(r.err).toContain(
      "Scenario を継ぐクラスの static readonly scenes（BorrowBookScenes）が、シーンの型（ReturnBookScenes）の定義と違う（static readonly scenes = ReturnBookScenes にする） — lending.returnBook"
    )
    expect(existsSync(join(d, "contract"))).toBe(false)
  })

  it("Java の名前にならない名前（予約の語、record のメソッド）は、止まる", () => {
    const d = setup()
    edit(
      join(d, USECASES, "lending/returnBook.ts"),
      "バックエンドは返却を記録する: withValues<{ bookId: BookId }>()",
      "バックエンドは返却を記録する: withValues<{ bookId: BookId; hashCode: string; class: string }>()"
    )
    const r = scaffold(d)
    expect(r.code).toBe(1)
    expect(r.err).toContain(`record の持つメソッドと重なる項目の名前（"hashCode"）`)
    expect(r.err).toContain(`Java の予約の語と重なる名前（"class"）`)
  })

  it("定義のファイルが無ければ、1", () => {
    const d = setup()
    rmSync(join(d, "src/domain/actors/usecaseAuthorization.ts"))
    const r = scaffold(d)
    expect(r.code).toBe(1)
    expect(r.err).toContain(
      "権限の表（code.definitions.authorization） のファイルが無い: src/domain/actors/usecaseAuthorization.ts"
    )
  })
})

describe("上書きは持ち主で分ける（道具が持つ層は毎回、手で書く層は無いときだけ）", () => {
  it("道具が持つ層は上書き、骨組みは書き換えない。生成のフォルダの要らないファイルは消す（外は消さない）", () => {
    const d = setup()
    expect(scaffold(d).code).toBe(0)
    const generated = join(d, GEN_DOMAIN, "usecases/R.java")
    const skeleton = join(d, MAIN, "lending/BorrowBookBehavior.java")
    writeFileSync(generated, "// 手で直した\n")
    writeFileSync(skeleton, "// 手で書いた\n")
    const stale = write(join(d, GEN_DOMAIN, "usecases/old/Old.java"), "// 古い\n")
    const outside = write(join(d, "java/domain/src/main/java/Keep.java"), "// 残す\n")
    const r = scaffold(d)
    expect(r.code).toBe(0)
    expect(readFileSync(generated, "utf8")).toBe(
      readFileSync(join(EXAMPLE, GEN_DOMAIN, "usecases/R.java"), "utf8")
    )
    expect(readFileSync(skeleton, "utf8")).toBe("// 手で書いた\n")
    expect(existsSync(stale)).toBe(false)
    expect(existsSync(join(d, GEN_DOMAIN, "usecases/old"))).toBe(false)
    expect(existsSync(outside)).toBe(true)
    expect(r.out).toContain(`  [gen]: ${shown(d, `${GEN_DOMAIN}/usecases/R.java`)}\n`)
    expect(r.out).toContain(`  [delete]: ${shown(d, `${GEN_DOMAIN}/usecases/old/Old.java`)}\n`)
  })

  it("Java の側の出力: ラベル（[rewrite]、[gen]、[delete]、[scaffold]）と空行。色ありなら、ラベルに色、道にリンク", () => {
    const d = setup()
    expect(scaffold(d).code).toBe(0)
    const prepare = (): void => {
      edit(join(d, "contract/scenes.json"), /\n$/, "\n\n")
      writeFileSync(join(d, GEN_DOMAIN, "usecases/R.java"), "// 手で直した\n")
      write(join(d, GEN_DOMAIN, "usecases/old/Old.java"), "// 古い\n")
      rmSync(join(d, MAIN, "lending/ReturnBookBehavior.java"))
    }
    prepare()
    const r = scaffold(d)
    expect(r.code).toBe(0)
    // 見出しで分ける。見出しの前と後ろ、木と数の行の間に、空行を 1 つ（scaffold-java.md の 4.3）
    const head = (c: string): string => `${shown(d, `${GEN_DOMAIN}/usecases/lending/${c}.java`)}`
    const app = (dir: string, c: string): string =>
      shown(
        d,
        `java/application/src/${dir}/java/example/library/application/behaviors/lending/${c}.java`
      )
    const usecaseLines = (name: string, bar: string, skeleton = "exists"): string[] => [
      `${bar}[exists]: ${head(name)}`,
      `${bar}[exists]: ${head(`${name}Courses`)}`,
      `${bar}[exists]: ${app("generated", `${name}BehaviorBase`)}`,
      `${bar}[${skeleton}]: ${app("main", `${name}Behavior`)}`,
      `${bar}[exists]: ${app("test", `${name}BehaviorTest`)}`
    ]
    const shared = (p: string, label = "exists"): string =>
      `      [${label}]: ${shown(d, `${GEN_DOMAIN}/${p}`)}`
    const tsTail = "[gen] 0、[exists] 11、[missing] 0\n"
    expect(r.out.startsWith("# frontend: TypeScript\n\ncatalog\n")).toBe(true)
    expect(r.out.slice(r.out.indexOf(tsTail))).toBe(
      [
        tsTail,
        // 登録の表（registration-tables.md の 7 節）。バックエンドが Java なら、バックエンドの choreography の表は無い
        "# Registry",
        "",
        `[exists]: ${shown(d, `${USECASES}/requirements.generated.ts`)}`,
        `[exists]: ${shown(d, "src/implementation/frontend-shared/choreographies.generated.ts")}`,
        `[exists]: ${shown(d, "src/domain/actors/usecaseAuthorization.ts")}`,
        "",
        "# Usecase API Contract",
        "",
        `[rewrite]: ${shown(d, "contract/scenes.json")}`,
        "",
        // 知らせのあるユースケースだけの木。2 行めは、[INFO]: のあとの位置に揃える
        "lending",
        "  └─ returnBook",
        "        [INFO]: Endpoint Not Defined: behaviorにエンドポイント定義（ReturnBookEndpoints）と、create…Behaviorの返り値のWithEndpointsを書いてもう一度 `robustive scaffold` を実行してください。",
        "                それまでエントリポイントでの引数の型を確かめるクラスとエントリポイントのメソッドは作られません。",
        "",
        "# backend: Java",
        "",
        "(shared)",
        shared("usecases/R.java", "gen"),
        shared("usecases/FrontendOnlyDelegate.java"),
        shared("usecases/ResponseDirective.java"),
        shared("models/Availability.java"),
        shared("models/BookId.java"),
        shared("models/Loan.java"),
        shared("models/MemberId.java"),
        shared("actors/ActorKind.java"),
        shared("actors/UsecaseAuthorization.java"),
        shared("usecases/UsecaseCatalog.java"),
        // 振る舞いの表（道具が持つ層。registration-tables.md の 6 節）
        `      [exists]: ${shown(d, `${GEN_APP}/BehaviorDelegates.java`)}`,
        "",
        // フロントの中だけのユースケース（catalog.searchBooks）は、Java のファイルが無いので、木に出ない
        "lending",
        "  ├─ borrowBook",
        ...usecaseLines("BorrowBook", "  │     "),
        "  ├─ remindOverdueLoans",
        ...usecaseLines("RemindOverdueLoans", "  │     "),
        "  └─ returnBook",
        ...usecaseLines("ReturnBook", "        ", "scaffold"),
        "",
        "(deleted)",
        `      [delete]: ${shown(d, `${GEN_DOMAIN}/usecases/old/Old.java`)}`,
        "",
        // 数えるのは Java のファイルだけ（中立の形は数えない）。[exists] は、出した [exists] の行の数
        "[gen] 1、[exists] 24、[delete] 1、[scaffold] 1",
        // 骨組みを作ったので、出力の終わりに、空行を 1 つ置いて、整形の案内（2 行めは、[INFO]: のあとに揃える）
        "",
        "[INFO]: You may reformat the generated code with your project's formatter (e.g. Prettier). This is optional.",
        "        Do not reformat files under the generated folders or contract/scenes.json: `robustive check` compares them byte for byte.",
        ""
      ].join("\n")
    )
    expect(r.out).not.toContain("\u001b")

    // 色あり: ラベルの文字だけに色（[rewrite] と [delete] は黄色、[gen] は緑、[scaffold] はシアン、[INFO] はグレー）。
    // 道は、OSC 8 のリンク（先は file:// の絶対の道）
    prepare()
    const c = ioOf(d)
    expect(run(["scaffold"], { ...c.io, color: true })).toBe(0)
    const paint = (code: string, label: string): string => `\u001b[${code}m${label}\u001b[0m`
    const link = (p: string): string =>
      `\u001b]8;;${pathToFileURL(resolve(p)).href}\u001b\\${p}\u001b]8;;\u001b\\`
    const out = c.out()
    expect(out).toContain(
      `\n${paint("33", "[rewrite]")}: ${link(shown(d, "contract/scenes.json"))}\n`
    )
    expect(out).toContain(`\n        ${paint("90", "[INFO]")}: Endpoint Not Defined: `)
    expect(out).toContain(
      `\n      ${paint("32", "[gen]")}: ${link(shown(d, `${GEN_DOMAIN}/usecases/R.java`))}\n`
    )
    expect(out).toContain(
      `\n      ${paint("33", "[delete]")}: ${link(shown(d, `${GEN_DOMAIN}/usecases/old/Old.java`))}\n`
    )
    expect(out).toContain(
      `\n        ${paint("36", "[scaffold]")}: ${link(shown(d, `${MAIN}/lending/ReturnBookBehavior.java`))}\n`
    )
    // 数の行のラベルにも、同じ色
    expect(out).toContain(
      `\n${paint("32", "[gen]")} 1、${paint("90", "[exists]")} 24、${paint("33", "[delete]")} 1、${paint("36", "[scaffold]")} 1\n`
    )
    expect(link(shown(d, "contract/scenes.json"))).toContain(
      `file://${resolve(d, "contract/scenes.json")}`
    )
    expect(out).toContain(`\n\n${paint("90", "[INFO]")}: You may reformat the generated code`)
    // 変わっていない中立の形は [exists]（グレー）。雛形を作らなければ、整形の案内は出さない
    const again = ioOf(d)
    expect(run(["scaffold"], { ...again.io, color: true })).toBe(0)
    expect(again.out()).not.toContain("You may reformat")
    expect(again.out()).toContain(
      `\n${paint("90", "[exists]")}: ${link(shown(d, "contract/scenes.json"))}\n`
    )
  })

  it("余りの骨組みと、生成物と同じ名前の手書きのファイルは、言って 1（消さない）", () => {
    const d = setup()
    expect(scaffold(d).code).toBe(0)
    const extra = write(join(d, MAIN, "lending/LendBookBehavior.java"), "// 前の名前\n")
    const shadow = write(join(d, MAIN, "lending/BorrowBookBehaviorBase.java"), "// 手書きの枠\n")
    const r = scaffold(d)
    expect(r.code).toBe(1)
    expect(r.err).toContain(`  余り: ${shown(d, `${MAIN}/lending/LendBookBehavior.java`)}\n`)
    expect(r.err).toContain(
      `  手書き: ${shown(d, `${MAIN}/lending/BorrowBookBehaviorBase.java`)}\n`
    )
    expect(existsSync(extra)).toBe(true)
    expect(existsSync(shadow)).toBe(true)
  })
})

describe("robustive check（バックエンドが Java）", () => {
  /** 図と目次も作っておく（check の、図の違いを無くす） */
  function ready(): string {
    const d = setup()
    expect(scaffold(d).code).toBe(0)
    expect(run(["update"], ioOf(d).io)).toBe(0)
    return d
  }

  it("合っていれば 0 で、1 行で言う。Java の印は、TypeScript の印と同じ一覧に入る", () => {
    const d = ready()
    const r = ioOf(d)
    expect(run(["check"], r.io)).toBe(0)
    expect(r.out()).toContain(
      `合っている: ${shown(d, "contract/scenes.json")} と、Java の道具が持つ層と骨組み\n`
    )
    expect(r.out()).toContain(
      `unchanged  returnBook\n  まだ書いていない: basics/バックエンドは返却を記録する（${shown(d, `${MAIN}/lending/ReturnBookBehavior.java`)}）\n  まだ書いていない: goals/フロントエンドは返却を表示する（`
    )
  })

  it("Java の入口の印は、入口と言う。同じシーンなら、入口が先", () => {
    const d = ready()
    rmSync(join(d, MAIN, "lending/BorrowBookBehavior.java"))
    expect(scaffold(d).code).toBe(0)
    const r = ioOf(d)
    expect(run(["check"], r.io)).toBe(0)
    const skeleton = shown(d, `${MAIN}/lending/BorrowBookBehavior.java`)
    expect(r.out()).toContain(
      [
        `unchanged  borrowBook`,
        `  まだ書いていない: basics/バックエンドは貸し出しを記録する の入口（${skeleton}）`,
        `  まだ書いていない: basics/バックエンドは貸し出しを記録する（${skeleton}）`,
        `  まだ書いていない: alternatives/貸し出し中の場合_バックエンドは予約を受け付ける（${skeleton}）`,
        ``
      ].join("\n")
    )
  })

  it("--strict のときだけ、印が残っていれば 1", () => {
    const d = ready()
    // TypeScript の印（フロントの choreography）を消して、Java の印だけにする
    for (const f of [
      "catalog/searchBooks",
      "lending/borrowBook",
      "lending/remindOverdueLoans",
      "lending/returnBook"
    ]) {
      const path = join(
        d,
        "src/implementation/frontend-shared/choreographies",
        `${f}.choreography.ts`
      )
      writeFileSync(
        path,
        readFileSync(path, "utf8").replace(
          /throw new Error\(\s*"NotImplementedYet: [^"]*"\s*\)/g,
          "return"
        )
      )
    }
    const r = ioOf(d)
    expect(run(["check", "--strict"], r.io)).toBe(1)
    expect(r.err()).toContain(
      "誤り: --strict: まだ書いていない印（NotImplementedYet）が残っている（8）\n"
    )
    expect(run(["check"], ioOf(d).io)).toBe(0)
  })

  it("定義が変われば、中立の形の違いを言って 1（--strict でなくても）。書き換えない", () => {
    const d = ready()
    edit(
      join(d, USECASES, "lending/returnBook.ts"),
      "  alternatives: empty,",
      "  alternatives: {\n    延滞の場合_バックエンドは延滞金を記録する: withValues<{ bookId: BookId }>()\n  },"
    )
    edit(
      join(d, BEHAVIORS, "lending/returnBook.behavior.ts"),
      "    [B.バックエンドは返却を記録する]",
      '    [R.lending.returnBook.keys.alternatives.延滞の場合_バックエンドは延滞金を記録する]: () => {\n      throw new Error("x")\n    },\n    [B.バックエンドは返却を記録する]'
    )
    const before = outputsOf(d)
    const r = ioOf(d)
    expect(run(["check"], r.io)).toBe(1)
    expect(r.err()).toContain(
      `誤り: ${shown(d, "contract/scenes.json")}: 中立の形が、今の定義と違う:\n`
    )
    expect(r.err()).toContain(
      "  足された: lending.returnBook.alternatives.延滞の場合_バックエンドは延滞金を記録する\n"
    )
    expect(r.err()).toContain(
      `  違う: ${shown(d, `${GEN_APP}/lending/ReturnBookBehaviorBase.java`)}\n`
    )
    expect(r.err()).toContain("直し方: robustive scaffold を流す\n")
    expect(outputsOf(d)).toEqual(before)
  })

  it("無い骨組み、余り、同じ名前の手書き、道具が作らないファイルも、言って 1", () => {
    const d = ready()
    rmSync(join(d, MAIN, "lending/ReturnBookBehavior.java"))
    write(join(d, MAIN, "lending/LendBookBehavior.java"), "// 前の名前\n")
    write(join(d, MAIN, "lending/ReturnBookBehaviorBase.java"), "// 手書き\n")
    write(join(d, GEN_DOMAIN, "Old.java"), "// 古い\n")
    const r = ioOf(d)
    expect(run(["check"], r.io)).toBe(1)
    expect(r.err()).toContain(`  無い: ${shown(d, `${MAIN}/lending/ReturnBookBehavior.java`)}\n`)
    expect(r.err()).toContain(`  余り: ${shown(d, `${MAIN}/lending/LendBookBehavior.java`)}\n`)
    expect(r.err()).toContain(
      `  手書き: ${shown(d, `${MAIN}/lending/ReturnBookBehaviorBase.java`)}\n`
    )
    expect(r.err()).toContain(`  道具が作らないファイル: ${shown(d, `${GEN_DOMAIN}/Old.java`)}\n`)
  })

  it("バックエンドが TypeScript なら、Java を見ない", () => {
    const d = ready()
    edit(join(d, "robustive.config.ts"), `backend: "java",`, `backend: "typescript",`)
    rmSync(join(d, "contract"), { recursive: true })
    const r = ioOf(d)
    run(["check"], r.io)
    expect(r.out()).not.toContain("合っている: ")
    expect(r.err()).not.toContain("中立の形")
  })
})

describe("中立の形（書式の版 5）", () => {
  const example = (): SceneContract =>
    parseContract(readFileSync(join(EXAMPLE, "contract/scenes.json"), "utf8"))

  it("書き出して、読み直すと、同じ文字になる", () => {
    const text = readFileSync(join(EXAMPLE, "contract/scenes.json"), "utf8")
    expect(serializeContract(parseContract(text))).toBe(text)
    expect(example().formatVersion).toBe(FORMAT_VERSION)
  })

  it("読めない形は、問題の一覧を持って止まる", () => {
    const value = JSON.parse(readFileSync(join(EXAMPLE, "contract/scenes.json"), "utf8"))
    expect(validateContract({ ...value, formatVersion: 4 })).toContain(
      "formatVersion: 5 でない（この道具が読める版は 5）"
    )
    // 版 4 の形（場所に行の番号、シーンに場所）は、読まない
    const lined = structuredClone(value)
    lined.domains[1].usecases[0].definedAt.line = 6
    expect(validateContract(lined)).toContain('domains[1].usecases[0].definedAt: 知らない鍵 "line"')
    const placed = structuredClone(value)
    placed.domains[1].usecases[0].courses.basics[0].definedAt = {
      file: "src/domain/usecases/lending/borrowBook.ts"
    }
    expect(validateContract(placed)).toContain(
      'domains[1].usecases[0].courses.basics[0]: 知らない鍵 "definedAt"'
    )
    expect(validateContract({ ...value, extra: 1 })).toContain('根: 知らない鍵 "extra"')
    const kinds = structuredClone(value)
    kinds.actors.kinds[0].sceneName = "ユーザ"
    expect(validateContract(kinds)).toContain('actors.kinds[0]: 知らない鍵 "sceneName"')
    // 入口が、フロントのシーンにある
    const entry = structuredClone(value)
    entry.domains[1].usecases[0].endpoints.entries[0].scene = "ユーザは本を借りる"
    expect(validateContract(entry)).toContain(
      "domains[1].usecases[0].endpoints.entries[0].scene: 入口が、バックエンドのシーン（side が backend）でない"
    )
    // 言語をまたぐのに、バックエンドのシーンが無い
    const sides = structuredClone(value)
    for (const s of sides.domains[1].usecases[2].courses.basics) s.side = "frontend"
    expect(validateContract(sides)).toContain(
      "domains[1].usecases[2]: 言語をまたぐユースケースに、バックエンドのシーン（side が backend）が無い"
    )
    expect(() => parseContract("{")).toThrow(ContractFormatError)
  })

  it("定義のファイルの頭に、関わりの無い行（注釈と import）を足しても、1 バイトも変わらない（行の番号を持たない）", () => {
    const d = setup()
    for (const file of [
      "src/domain/usecases/lending/borrowBook.ts",
      "src/domain/usecases/directive.ts",
      "src/domain/actors/usecaseAuthorization.ts",
      "src/implementation/shared/behaviors/lending/borrowBook.behavior.ts"
    ]) {
      const path = join(d, file)
      writeFileSync(
        path,
        `// 関わりの無い注釈\nimport "node:path"\n\n${readFileSync(path, "utf8")}`
      )
    }
    const r = scaffold(d)
    expect(r.err).toBe("")
    expect(r.code).toBe(0)
    expect(readFileSync(join(d, "contract/scenes.json"), "utf8")).toBe(
      readFileSync(join(EXAMPLE, "contract/scenes.json"), "utf8")
    )
    expect(readFileSync(join(d, "contract/scenes.json"), "utf8")).not.toContain('"line"')
  })

  it("入口がまだ無いユースケースは、endpoints が null", () => {
    const returnBook = example().domains[1]!.usecases[2]!
    expect(returnBook.frontendOnly).toBe(false)
    expect(!returnBook.frontendOnly && returnBook.endpoints).toBe(null)
  })
})

describe("Java の印を数える（文字の並びとして読む）", () => {
  it('throw new NotImplementedYet("…") だけを数え、注釈と文字のリテラルの中の見かけは、数えない', () => {
    const text = [
      `class A {`,
      `  void a() { throw new NotImplementedYet("d.u.basics.シーンA"); }`,
      `  // throw new NotImplementedYet("d.u.basics.注釈");`,
      `  /* throw new NotImplementedYet("d.u.basics.塊の注釈"); */`,
      `  String s = "throw new NotImplementedYet(\\"d.u.basics.文字\\")";`,
      `  String t = """`,
      `    throw new NotImplementedYet("d.u.basics.テキストブロック");`,
      `    """;`,
      `  void b() {`,
      `    throw new io.github.robustive.NotImplementedYet(`,
      `        "d.u.endpoints.basics.シーン\\"B\\"");`,
      `  }`,
      `  void c() { throw new NotImplementedYet("d.u.basics.x", cause); }`,
      `  void e() { throw new NotWritten("d.u/古い"); }`,
      `}`
    ].join("\n")
    expect(javaNotImplementedMarks("A.java", text)).toEqual([
      { file: "A.java", line: 2, text: "NotImplementedYet: d.u.basics.シーンA" },
      { file: "A.java", line: 10, text: 'NotImplementedYet: d.u.endpoints.basics.シーン"B"' }
    ])
  })
})

describe("設定の code（バックエンドが Java。SPEC 8.7 節）", () => {
  it("知らない欄、型の違い、Java で project が無いことは、使い方の誤り（2）", () => {
    const cases: [string, string][] = [
      [`code: { backend: "kotlin" }`, `code.backend は、"typescript" か "java"`],
      [
        `code: { backend: "java" }`,
        `code.backend が "java" のときは、project（tsconfig の道）が要る`
      ],
      [
        `project: "t.json", code: { definitions: "x" }`,
        "code.definitions は、{ requirements, directive, authorization } のオブジェクト"
      ],
      [
        `project: "t.json", code: { definitions: { usecases: "x" } }`,
        "知らない欄: code.definitions.usecases"
      ],
      [
        `project: "t.json", code: { definitions: { directive: 1 } }`,
        "code.definitions.directive は、ファイル（文字）"
      ],
      [`project: "t.json", code: { java: { out: "x" } }`, "知らない欄: code.java.out"],
      [`project: "t.json", code: { java: { contract: "" } }`, "code.java.contract は、道（文字）"],
      [
        `project: "t.json", code: { java: { basePackage: "com.1x" } }`,
        "code.java.basePackage（com.1x）: Java のパッケージの名前でない"
      ],
      [
        `project: "t.json", code: { java: { runtimePackage: "a.class" } }`,
        "code.java.runtimePackage（a.class）: Java の予約の語（class）を含む"
      ],
      [
        `project: "t.json", code: { java: { actorType: "Actor" } }`,
        "code.java.actorType（Actor）: Java の、パッケージつきの型の名前でない（パッケージが無い）"
      ],
      [
        `project: "t.json", code: { java: { actorType: "a.b-c.Actor" } }`,
        "code.java.actorType（a.b-c.Actor）: Java の、パッケージつきの型の名前でない"
      ],
      [
        `project: "t.json", code: { java: { actorType: "a.new.Actor" } }`,
        "code.java.actorType（a.new.Actor）: Java の予約の語（new）を含む"
      ],
      [
        `project: "t.json", code: { java: { actorType: 1 } }`,
        "code.java.actorType は、パッケージつきの型の名前（文字）"
      ]
    ]
    for (const [field, message] of cases) {
      const d = join(dir, `config${++count}`)
      write(
        join(d, "uc", "shop", "order.ts"),
        `export const OrderScenes = { basics: { ユーザは押す: empty }, alternatives: {}, goals: {} } satisfies Scenes
export type OrderScenes = typeof OrderScenes\n`
      )
      write(
        join(d, "robustive.config.ts"),
        `export default { usecases: "uc", out: "docs", ${field} }\n`
      )
      const r = ioOf(d)
      expect(run(["scaffold"], r.io), field).toBe(2)
      expect(r.err()).toContain(message)
      expect(run(["check"], ioOf(d).io)).toBe(2)
    }
  })

  it("パッケージの名前の決まり", () => {
    expect(packageNameProblem("prototype")).toBeUndefined()
    expect(packageNameProblem("com.example.app")).toBeUndefined()
    expect(packageNameProblem("例")).toBe("Java のパッケージの名前でない")
    expect(packageNameProblem("a..b")).toBe("Java のパッケージの名前でない")
  })
})

describe("ユースケースが 0 件・1 件でも、Java の構文が欠けない", () => {
  const target = {
    layout: {
      domainGenerated: "g/domain",
      applicationGenerated: "g/application",
      applicationMain: "main",
      applicationTest: "test"
    },
    basePackage: "example.library",
    runtimePackage: "io.github.robustive",
    contractFile: "contract/scenes.json"
  }
  const example = (): SceneContract =>
    JSON.parse(readFileSync(join(EXAMPLE, "contract/scenes.json"), "utf8")) as SceneContract

  /** 見本の定義から、`keep` に挙げたユースケース（`<ドメイン>.<ユースケース>`）だけを残す */
  const only = (keep: readonly string[], change?: (c: Record<string, unknown>) => void) => {
    const value = structuredClone(example()) as unknown as {
      domains: { name: string; usecases: { name: string }[] }[]
      actors: { authorization: { usecases: { domain: string; usecase: string }[] } }
    }
    value.domains = value.domains
      .map((d) => ({
        ...d,
        usecases: d.usecases.filter((u) => keep.includes(`${d.name}.${u.name}`))
      }))
      .filter((d) => d.usecases.length > 0)
    value.actors.authorization.usecases = value.actors.authorization.usecases.filter((r) =>
      keep.includes(`${r.domain}.${r.usecase}`)
    )
    change?.(value as unknown as Record<string, unknown>)
    const result = writeJava(parseContract(JSON.stringify(value)), target)
    if (!result.ok) throw new Error(result.problems.join("\n"))
    return new Map(result.files.map((f) => [f.path, f.content]))
  }

  /** 注釈、文字と文字のリテラルを除いて、括弧の数を数える（開きより先に閉じが来れば、負にして返す） */
  const brackets = (java: string): Record<string, number> => {
    const depth: Record<string, number> = { "()": 0, "{}": 0 }
    let broken = false
    for (let i = 0; i < java.length; i++) {
      const ch = java[i]
      const next = java[i + 1]
      if (ch === "/" && next === "/") {
        while (i < java.length && java[i] !== "\n") i++
      } else if (ch === "/" && next === "*") {
        i = java.indexOf("*/", i + 2) + 1
        if (i === 0) throw new Error("閉じていない注釈")
      } else if (ch === '"' || ch === "'") {
        for (i++; java[i] !== ch; i++) {
          if (java[i] === "\\") i++
          if (i >= java.length || java[i] === "\n") throw new Error("閉じていない文字")
        }
      } else if (ch === "(" || ch === "{") {
        depth[ch === "(" ? "()" : "{}"]!++
      } else if (ch === ")" || ch === "}") {
        const key = ch === ")" ? "()" : "{}"
        if (--depth[key]! < 0) broken = true
      }
    }
    return broken ? { ...depth, broken: 1 } : depth
  }

  const balanced = (files: Map<string, string>): void => {
    expect(files.size).toBeGreaterThan(0)
    for (const [path, content] of files) {
      expect({ path, ...brackets(content) }).toEqual({ path, "()": 0, "{}": 0 })
    }
  }

  const CATALOG = "g/domain/example/library/domain/usecases/UsecaseCatalog.java"
  const AUTHORIZATION = "g/domain/example/library/domain/actors/UsecaseAuthorization.java"

  it("0 件: ユースケースの一覧と、権限の表は、空の List.of() と Map.ofEntries() で閉じる", () => {
    const files = only([])
    expect(files.get(CATALOG)).toContain(
      "  /** 全部のユースケース（定義の順） */\n  public static final List<Item> ALL = List.of();\n\n  private UsecaseCatalog() {}\n"
    )
    expect(files.get(AUTHORIZATION)).toContain(
      "  /** ユースケース → 始められる種別 */\n  private static final Map<Key, Set<ActorKind>> TABLE = Map.ofEntries();\n\n  private UsecaseAuthorization() {}\n"
    )
  })

  it("0 件（指示あり、指示なし）、1 件（言語をまたぐもの、フロントの中だけのもの）、見本: 全部の Java の括弧の数が合う", () => {
    expect(brackets('a("(", \'{\', "\\"}") // )\n/* { */ {}')).toEqual({ "()": 0, "{}": 0 })
    expect(brackets("List.of(\n\n  private X() {}")).toEqual({ "()": 1, "{}": 0 })
    balanced(only([]))
    balanced(
      only([], (c) => {
        c.directive = null
        c.$defs = {}
      })
    )
    balanced(only(["lending.borrowBook"]))
    balanced(only(["catalog.searchBooks"]))
    balanced(
      only([
        "catalog.searchBooks",
        "lending.borrowBook",
        "lending.remindOverdueLoans",
        "lending.returnBook"
      ])
    )
  })
})
