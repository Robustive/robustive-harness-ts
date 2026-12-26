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
import { linkTool, ROOT } from "./helpers.js"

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
  linkTool(d)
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
    "java/implementation/src/main/java/example/library/implementation/behaviors/lending/BorrowBookBehavior.java",
    "throw new NotImplementedYet("
  ],
  [
    "java/implementation/src/main/java/example/library/implementation/behaviors/lending/RemindOverdueLoansBehavior.java",
    "throw new NotImplementedYet("
  ],
  [
    "java/implementation/src/test/java/example/library/implementation/behaviors/lending/BorrowBookBehaviorTest.java",
    "void まだ書いていない()"
  ],
  [
    "java/implementation/src/test/java/example/library/implementation/behaviors/lending/RemindOverdueLoansBehaviorTest.java",
    "void まだ書いていない()"
  ]
]

/**
 * 見本の、証拠の型の手書きのクラス。手で書いた子（MemberWriteAccess。シーンに出ない証拠）が、生成物の permits に入る
 * （SPEC 8.7.1 節）ので、空から作って比べるときは、先に写しておく（scaffold は、書き換えない）
 */
const HAND_EVIDENCE = "java/domain/src/main/java/example/library/domain/models/MemberEvidence.java"

function copyHandEvidence(d: string): void {
  mkdirSync(join(d, HAND_EVIDENCE, ".."), { recursive: true })
  cpSync(join(EXAMPLE, HAND_EVIDENCE), join(d, HAND_EVIDENCE))
}

/** 見本で、プロダクトだけが手で書くファイル（scaffold は、骨組みも作らない）。比べるときは除く */
const HAND_ONLY: readonly string[] = [
  "java/domain/src/main/java/example/library/domain/actors/LibraryActor.java"
]

/**
 * 書き入れた振る舞いと試験、プロダクトだけが書くファイルを除いた、中立の形と Java。除いた振る舞いと試験は、骨組み（印を
 * 持つ）であることを確かめる。プロダクトだけが書くファイルは、見本にだけあることを確かめる
 */
function outputsBesidesWritten(d: string, fresh: boolean): Map<string, string> {
  const all = outputsOf(d)
  for (const [path, mark] of WRITTEN) {
    const text = all.get(path)
    expect(text, path).toBeDefined()
    expect(text?.includes(mark), path).toBe(fresh)
    all.delete(path)
  }
  for (const path of HAND_ONLY) {
    expect(all.has(path), path).toBe(!fresh)
    all.delete(path)
  }
  return all
}

const BEHAVIORS = "src/implementation/shared/behaviors"
const USECASES = "src/domain/usecases"
const GEN_APP = "java/implementation/src/generated/java/example/library/implementation/behaviors"
const GEN_DOMAIN = "java/domain/src/generated/java/example/library/domain"
const MAIN = "java/implementation/src/main/java/example/library/implementation/behaviors"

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
    copyHandEvidence(d)
    const r = scaffold(d)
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
    expect(again.out).toMatch(/\n\n\[gen\] 0, \[exists\] \d+, \[delete\] 0, \[scaffold\] 0\n$/)
    expect(again.out.match(/^ +(│ +)?\[exists\]: .*\.java$/gm)?.length).toBe(
      Number(/\[exists\] (\d+), \[delete\]/.exec(again.out)?.[1])
    )
  })

  it("TypeScript の側は、behavior、フロントの choreography、フロントの試験だけ（バックエンドの分は作らない）", () => {
    const d = setup()
    rmSync(join(d, "src/implementation"), { recursive: true })
    mkdirSync(join(d, "src/implementation/shared"), { recursive: true })
    // 雛形の behavior が読み込む、入口の型と、behavior の型（入口の型を、Java の読み手が型で辿る）
    for (const f of ["endpoints.ts", "scenarioDelegate.ts"]) {
      cpSync(join(EXAMPLE, "src/implementation/shared", f), join(d, "src/implementation/shared", f))
    }
    const r = scaffold(d)
    expect(r.err).toBe("")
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
      "shared/scenarioDelegate.ts",
      // remindOverdueLoans は、フロントが関わらない（サービスとバックエンドだけ）ので、フロントの試験の骨組みは無い
      "test/frontend-shared/borrowBook.spec.ts",
      "test/frontend-shared/returnBook.spec.ts",
      "test/frontend-shared/searchBooks.spec.ts"
    ])
    expect(r.out).not.toContain("createBackend")
    // バックエンドが Java なら、振る舞いの試験の骨組みは作らない（上の一覧に無い）。支えの行も言わない（SPEC 8.9 節）
    expect(r.out).not.toContain("behavior.spec.ts")
    expect(r.out).not.toContain("no behavior test support")
    // 雛形の behavior は、入口の候補（主語がバックエンドで、だれかの並びにあるシーン）に、入口の型とガワを出す。
    // 候補の無いユースケース（アクターが主語の入口、バックエンドのシーンがだれの並びにも無い）は、入口がまだ無い
    // （誤りにせず、知らせる）
    expect(r.out.startsWith("# frontend: TypeScript\n\n")).toBe(true)
    expect(r.out).not.toContain("(BorrowBookEndpoints)")
    expect(r.out).toContain(
      "\n  ├─ remindOverdueLoans\n  │     [INFO]: Endpoint Not Defined: write the endpoint definitions (RemindOverdueLoansEndpoints)"
    )
    expect(r.out).toContain(
      "\n  └─ returnBook\n        [INFO]: Endpoint Not Defined: write the endpoint definitions (ReturnBookEndpoints)"
    )
    expect(
      readFileSync(
        join(d, "src/implementation/shared/behaviors/lending/borrowBook.behavior.ts"),
        "utf8"
      )
    ).toContain("export type BorrowBookEndpoints = Endpoints<")
  })

  it("tests の frontend が false なら、TypeScript の側のフロントの試験の骨組みも作らない", () => {
    const d = setup()
    rmSync(join(d, "src/implementation"), { recursive: true })
    mkdirSync(join(d, "src/implementation/shared"), { recursive: true })
    // 雛形の behavior が読み込む、入口の型と、behavior の型（入口の型を、Java の読み手が型で辿る）
    for (const f of ["endpoints.ts", "scenarioDelegate.ts"]) {
      cpSync(join(EXAMPLE, "src/implementation/shared", f), join(d, "src/implementation/shared", f))
    }
    edit(
      join(d, "robustive.config.ts"),
      `backend: "java",`,
      `backend: "java",\n    tests: { frontend: false },`
    )
    const r = scaffold(d)
    expect(r.code).toBe(0)
    expect(existsSync(join(d, "src/implementation/test"))).toBe(false)
    expect(r.out).not.toContain(".spec.ts")
    expect(r.out).toContain("[gen] 8, [exists] 0, ")
  })

  it("Scenes のファイルを名指ししても、Java は、全部のユースケースで作る（その旨を 1 行で言う）", () => {
    const d = setup()
    copyHandEvidence(d)
    const r = scaffold(d, [join(d, USECASES, "catalog/searchBooks.ts")])
    expect(r.code).toBe(0)
    expect(r.out).toContain(
      "\n\n# Usecase API Contract\n\n[INFO]: Java is generated for every use case (there is one neutral contract, so it is not narrowed to the named use cases)\n[gen]: "
    )
    // TypeScript の側は、名指ししたユースケースだけ（Java の側の木には、全部が出る）
    const typescript = r.out.slice(0, r.out.indexOf("# Usecase API Contract"))
    expect(typescript).not.toMatch(/[├└]─ borrowBook\n/)
    expect(r.out.slice(r.out.indexOf("# backend: Java"))).toMatch(/[├└]─ borrowBook\n/)
    expect(outputsBesidesWritten(d, true)).toEqual(outputsBesidesWritten(EXAMPLE, false))
  })
})

describe("骨組みに、次のシーンを、注釈で書いておく（scaffold-java.md の 6 節）", () => {
  /** 設定の表に、サインインしていない人の種別（signsInAs）を書く（specifications/authorizations.md の 7 節） */
  const signsIn = (d: string, actors: string): void =>
    edit(
      join(d, "robustive.config.ts"),
      "subjects: { actors: { ",
      `subjects: { actors: { ${actors}, `
    )

  const fresh = (actors?: string): { d: string; borrow: string; remind: string } => {
    const d = setup()
    if (actors !== undefined) signsIn(d, actors)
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
        "        public Context<BorrowBook, ResponseDirective> バックエンドは貸し出しを記録する(入口の値_バックエンドは貸し出しを記録する raw) {",
        "          // 入口は、来た値の形のチェックだけ（アクターも deps も使わない。規約の決まり 9）",
        "          // 次のシーン:",
        "          //   return just(new BorrowBook.Basics.バックエンドは貸し出しを記録する(…));",
        '          throw new NotImplementedYet("lending.borrowBook.endpoints.basics.バックエンドは貸し出しを記録する");'
      ].join("\n")
    )
    expect(borrow).toContain(
      [
        "        public Context<BorrowBook, ResponseDirective> バックエンドは貸し出しを記録する(BookId bookId) {",
        "          // 次のシーン（条件を書いて、どれかへ進む）:",
        "          //   return just(new BorrowBook.Alternatives.貸し出し中の場合_バックエンドは予約を受け付ける(…));",
        "          //   return just(new BorrowBook.Goals.フロントエンドは貸し出しを表示する(…));",
        '          throw new NotImplementedYet("lending.borrowBook.basics.バックエンドは貸し出しを記録する");'
      ].join("\n")
    )
    // アクターのシーン（入口がある）から出る、basics の並びの線も書く
    expect(remind).toContain(
      [
        "        public Context<RemindOverdueLoans, ResponseDirective> サービスは延滞を確かめる(String checkedOn) {",
        "          // 次のシーン（条件を書いて、どれかへ進む）:",
        "          //   return just(new RemindOverdueLoans.Basics.バックエンドは督促を送る(…));",
        "          //   return just(new RemindOverdueLoans.Alternatives.延滞が無い場合_バックエンドは確かめた日を記録する(…));",
        '          throw new NotImplementedYet("lending.remindOverdueLoans.basics.サービスは延滞を確かめる");'
      ].join("\n")
    )
    // 注釈の just を、static に読み込む
    expect(borrow).toContain(
      "import static example.library.implementation.behaviors.lending.BorrowBookDelegate.just;\n"
    )
  })

  it("権限で断られたときの行き先の注釈: サインインしていない人の種別が無ければ、決まり 11 を 1 行で添え、候補を返すだけの形", () => {
    const d = setup()
    edit(join(d, "src/domain/actors/index.ts"), 'nobody: "nobody"', 'guest: "guest"')
    edit(join(d, USECASES, "catalog/searchBooks.ts"), "nobody: {", "guest: {")
    expect(scaffold(d).code).toBe(0)
    const borrow = readFileSync(join(d, MAIN, "lending/BorrowBookBehavior.java"), "utf8")
    expect(borrow).toContain(
      [
        "  // 権限で断られたときの行き先（書くときは、メソッドを上書きして、ゴールを返す。書かなければ、行き先なし）:",
        "  //   @Override",
        "  //   public Context<BorrowBook, ResponseDirective> バックエンドは貸し出しを記録する() {",
        "  //     // ゴールを返すのは、だれでもない人が断られたときだけ。ほかは null（規約の決まり 11）",
        "  //     return just(new BorrowBook.Goals.フロントエンドは貸し出しを表示する(…));",
        "  //   }",
        "  public final Unauthorized unauthorized = new Unauthorized() {};"
      ].join("\n")
    )
    expect(borrow).not.toContain("ActorKind")
  })

  it("権限で断られたときの行き先の注釈: 入口のあるシーンのうち、authorizations の並びにあり、ゴールへの線があるもの", () => {
    const { borrow, remind } = fresh('nobody: { name: "だれでもない人", signsInAs: "member" }')
    expect(borrow).toContain(
      [
        "  // 権限で断られたときの行き先（書くときは、メソッドを上書きして、ゴールを返す。書かなければ、行き先なし）:",
        "  //   // import example.library.domain.actors.ActorKind; を足す",
        "  //   @Override",
        "  //   public Context<BorrowBook, ResponseDirective> バックエンドは貸し出しを記録する() {",
        "  //     if (actor.kind() instanceof ActorKind kind && kind.unauthenticated()) {",
        "  //       return just(new BorrowBook.Goals.フロントエンドは貸し出しを表示する(…));",
        "  //     }",
        "  //     return null;",
        "  //   }",
        "  public final Unauthorized unauthorized = new Unauthorized() {};"
      ].join("\n")
    )
    // ActorKind は、注釈の中だけで使う（読み込まない）
    expect(borrow).not.toContain("import example.library.domain.actors.ActorKind;\n")
    // 入口のシーンから、ゴールへ直に進まない: 注釈は書かない（欄は書く）
    expect(remind).not.toContain("権限で断られたときの行き先")
    expect(remind).toContain(
      "\n\n  public final Unauthorized unauthorized = new Unauthorized() {};\n"
    )
  })

  it("権限の行き先の注釈: サインインしていない人の種別の全部が、どの入口も始められるユースケースには、出さない（欄だけ）", () => {
    const d = setup()
    signsIn(d, 'nobody: { name: "だれでもない人", signsInAs: "member" }')
    edit(
      join(d, USECASES, "lending/borrowBook.ts"),
      "  static readonly authorizations = {\n",
      '  static readonly authorizations = {\n    nobody: { basics: ["バックエンドは貸し出しを記録する"] },\n'
    )
    expect(scaffold(d).code).toBe(0)
    const borrow = readFileSync(join(d, MAIN, "lending/BorrowBookBehavior.java"), "utf8")
    expect(borrow).not.toContain("権限で断られたときの行き先")
    expect(borrow).not.toContain("ActorKind")
    expect(borrow).toContain(
      "      };\n\n  public final Unauthorized unauthorized = new Unauthorized() {};\n"
    )
  })

  it("骨組みのクラスの javadoc に、欄の初期化の注意を書く", () => {
    const { borrow } = fresh()
    expect(borrow).toContain(
      " * <p>注意: 欄の初期化は、コンストラクタの本体より先に走る。{@code deps} と {@code actor} は、メソッドの中で使う\n * （欄の初期化の式の中で、じかに読むと null）。\n"
    )
  })

  it("権限の行き先の注釈: サインインしていない人の種別のどれかが、始められない入口があれば、出す", () => {
    const d = setup()
    signsIn(
      d,
      'nobody: { name: "だれでもない人", signsInAs: "member" }, guest: { name: "ゲスト", signsInAs: "member" }'
    )
    edit(
      join(d, USECASES, "lending/borrowBook.ts"),
      "  static readonly authorizations = {\n",
      '  static readonly authorizations = {\n    nobody: { basics: ["バックエンドは貸し出しを記録する"] },\n'
    )
    expect(scaffold(d).code).toBe(0)
    const borrow = readFileSync(join(d, MAIN, "lending/BorrowBookBehavior.java"), "utf8")
    expect(borrow).toContain(
      [
        "  //   // import example.library.domain.actors.ActorKind; を足す",
        "  //   @Override",
        "  //   public Context<BorrowBook, ResponseDirective> バックエンドは貸し出しを記録する() {",
        "  //     if (actor.kind() instanceof ActorKind kind && kind.unauthenticated()) {"
      ].join("\n")
    )
  })

  it("権限の行き先の注釈: サインインしていない人の種別が無ければ、nobody が始められる入口でも、候補を返すだけの形で出す", () => {
    const d = setup()
    edit(
      join(d, USECASES, "lending/borrowBook.ts"),
      "  static readonly authorizations = {\n",
      '  static readonly authorizations = {\n    nobody: { basics: ["バックエンドは貸し出しを記録する"] },\n'
    )
    expect(scaffold(d).code).toBe(0)
    const borrow = readFileSync(join(d, MAIN, "lending/BorrowBookBehavior.java"), "utf8")
    expect(borrow).toContain(
      "  //     // ゴールを返すのは、だれでもない人が断られたときだけ。ほかは null（規約の決まり 11）\n"
    )
    expect(borrow).not.toContain("ActorKind")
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
    expect(r.err).toContain(
      "[ERROR]: types that cannot be turned into Java, or name problems (1):\n"
    )
    expect(r.err).toContain(
      `  src/domain/usecases/lending/returnBook.ts:10: the subject is "システム" (the system, which does not say which side it runs on); `
    )
    expect(r.err).toContain("— lending.returnBook.basics.システムは返却を記録する")
    expect(existsSync(join(d, "contract"))).toBe(false)
    expect(existsSync(join(d, "java"))).toBe(false)
  })

  it("一覧に無い主語は、誤り。設定の subjects に足せば、読める", () => {
    const d = setup()
    edit(join(d, USECASES, "catalog/searchBooks.ts"), "ユーザは本を探す", "店員は本を探す")
    edit(
      join(d, BEHAVIORS, "catalog/searchBooks.behavior.ts"),
      /ユーザは本を探す/g,
      "店員は本を探す"
    )
    const r = scaffold(d)
    expect(r.code).toBe(1)
    expect(r.err).toContain('the subject "店員" is not in the subject list (')
    edit(
      join(d, "robustive.config.ts"),
      `subjects: { actors: { member: "会員", librarian: "司書", scheduler: "タイマー" } },`,
      `subjects: { actors: ["店員"] },`
    )
    expect(scaffold(d).code).toBe(0)
  })

  it("アクター（ユーザ のほか）のシーンに入口があれば、バックエンドで動く（欄のメソッドと、入口の値の読み手が出る）", () => {
    const contract = parseContract(readFileSync(join(EXAMPLE, "contract/scenes.json"), "utf8"))
    const remind = contract.domains[1]!.usecases[1]!
    if (remind.frontendOnly) throw new Error("言語をまたぐはず")
    expect(remind.courses.basics.map((s) => [s.name, s.side])).toEqual([
      ["サービスは延滞を確かめる", "backend"],
      ["バックエンドは督促を送る", "backend"]
    ])
    expect(remind.endpoints?.entries.map((e) => e.scene)).toEqual(["サービスは延滞を確かめる"])
    const delegate = readFileSync(
      join(EXAMPLE, GEN_APP, "lending/RemindOverdueLoansDelegate.java"),
      "utf8"
    )
    expect(delegate).toContain(
      "    Context<RemindOverdueLoans, ResponseDirective> サービスは延滞を確かめる(String checkedOn)"
    )
    expect(delegate).toContain("    final class 入口の値_サービスは延滞を確かめる {")
    expect(delegate).toContain(
      "      case RemindOverdueLoans.Basics.サービスは延滞を確かめる s -> of(actor).scenes.サービスは延滞を確かめる(s.checkedOn());"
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
    const delegate = readFileSync(join(d, GEN_APP, "lending/ReturnBookDelegate.java"), "utf8")
    expect(delegate).not.toContain("Context<ReturnBook, ResponseDirective> サービスは本を返す(")
    expect(delegate).toContain(
      "      case ReturnBook.Basics.サービスは本を返す s ->\n          throw new ShouldNotRunHere(Usecase.pathOf(DOMAIN, USECASE, s));\n"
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
      'an entry point on a scene of an actor who operates the screens (subject "ユーザ"; a scene that runs on the frontend); write entry points on scenes whose subject is the backend ("バックエンドは"), or on scenes of actors other than "ユーザ" / "user" ('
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
      'an entry point on a frontend scene (subject "フロントエンド"; a scene that runs on the frontend); '
    )
    expect(r.err).toContain('change the subject to "バックエンドは"; SPEC 8.7)')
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
    expect(r.err).toContain(
      "[ERROR]: types that cannot be turned into Java, or name problems (2):\n"
    )
    expect(r.err).toContain(
      'the subject is "システム" (the system, which does not say which side it runs on); '
    )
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
    const delegate = readFileSync(join(d, GEN_APP, "lending/ReturnBookDelegate.java"), "utf8")
    expect(delegate).toContain(
      "    Context<ReturnBook, ResponseDirective> バックエンドは返却を記録する(BookId bookId) throws Exception;"
    )
  })

  it("入口がまだ無いユースケース: 欄のメソッドと骨組みは作る。入口の値の読み手、入口と権限の行き先の欄は無い", () => {
    const delegate = readFileSync(join(EXAMPLE, GEN_APP, "lending/ReturnBookDelegate.java"), "utf8")
    expect(delegate).not.toContain("入口の値_")
    expect(delegate).not.toContain("interface Endpoints")
    expect(delegate).not.toContain("interface Unauthorized")
    // validateEntry と unauthorized は、書かない（実行の仕組みの既定が、無いシーン、行き先なしにする）
    expect(delegate).not.toContain("validateEntry")
    expect(delegate).not.toContain(" unauthorized(")
    // R と FACTORIES には、入口の有無に関わらず、言語をまたぐユースケースの全部が載る。フロントの中だけのものは、載らない
    const r = readFileSync(join(EXAMPLE, GEN_DOMAIN, "usecases/R.java"), "utf8")
    expect(r).toContain("Lending.ReturnBook.FACTORY")
    expect(r).not.toContain("SearchBooks")
    expect(r).not.toContain("Catalog")
    const skeleton = readFileSync(join(EXAMPLE, MAIN, "lending/ReturnBookBehavior.java"), "utf8")
    expect(skeleton).toContain(
      `throw new NotImplementedYet("lending.returnBook.basics.バックエンドは返却を記録する");`
    )
    expect(skeleton).toContain("public ReturnBookBehavior(Deps deps, Actor actor) {")
    expect(skeleton).not.toContain("public final Endpoints")
    expect(skeleton).not.toContain("public final Unauthorized")
    // 入口のあるユースケースは、読み手がある
    const borrow = readFileSync(join(EXAMPLE, GEN_APP, "lending/BorrowBookDelegate.java"), "utf8")
    expect(borrow).toContain("    final class 入口の値_バックエンドは貸し出しを記録する {")
  })
})

/** 生成物の置き場（writeJava をじかに呼ぶ試験） */
const TARGET = {
  layout: {
    domainGenerated: "g/domain",
    domainMain: "dmain",
    implementationGenerated: "g/implementation",
    implementationMain: "main",
    implementationTest: "test"
  },
  basePackage: "example.library",
  runtimePackage: "io.github.robustive",
  contractFile: "contract/scenes.json"
}
const BEHAVIOR_DIR = "example/library/implementation/behaviors/lending"

/** 見本の中立の形から、writeJava で作ったもの（道 → 中身） */
function exampleFilesWith(actorType?: string): Map<string, string> {
  const contract = parseContract(readFileSync(join(EXAMPLE, "contract/scenes.json"), "utf8"))
  const result = writeJava(contract, actorType === undefined ? TARGET : { ...TARGET, actorType })
  if (!result.ok) throw new Error(result.problems.join("\n"))
  return new Map(result.files.map((f) => [f.path, f.content]))
}

describe("シーンの型と FACTORY、R（scaffold-java.md の 6.1、6.3）", () => {
  it("入れ物 <Usecase>Usecase の中に、ユースケースの sealed interface、FACTORY、コースの interface、シーンの record と static な口", () => {
    const text = readFileSync(
      join(EXAMPLE, GEN_DOMAIN, "usecases/lending/BorrowBookUsecase.java"),
      "utf8"
    )
    expect(text).toContain("public interface BorrowBookUsecase {\n")
    expect(text).toContain("  sealed interface BorrowBook extends Scenes {\n")
    expect(text).toContain(
      [
        "    UsecaseFactory<BorrowBook, ResponseDirective> FACTORY =",
        '        UsecaseFactory.of("lending", "borrowBook", BorrowBookAuthorizer::canAuthorize);'
      ].join("\n")
    )
    expect(text).toContain("    sealed interface Basics extends BorrowBook, Scenes.Basic {\n")
    expect(text).toContain(
      "    sealed interface Alternatives extends BorrowBook, Scenes.Alternative {\n"
    )
    expect(text).toContain("    sealed interface Goals extends BorrowBook, Scenes.Goal {\n")
    expect(text).toContain(
      "      record バックエンドは貸し出しを記録する(BookId bookId) implements Basics {}\n"
    )
    // フロントのシーンにも、goals にも、口を置く
    expect(text).toContain(
      [
        "      static Usecase<BorrowBook, ResponseDirective> ユーザは本を借りる(BookId bookId) {",
        "        return FACTORY.create(new ユーザは本を借りる(bookId));",
        "      }"
      ].join("\n")
    )
    expect(text).toContain(
      "      static Usecase<BorrowBook, ResponseDirective> フロントエンドは貸し出しを表示する(Loan loan) {\n"
    )
    // 前の形（コースの型、Scene）は無い
    expect(text).not.toContain("Courses")
    expect(text).not.toContain("import io.github.robustive.Scene;")
  })

  it("R は、ドメインごとの interface（入れ物を継ぐ）と FACTORIES。インスタンスを作らない。前の形は無い", () => {
    const text = readFileSync(join(EXAMPLE, GEN_DOMAIN, "usecases/R.java"), "utf8")
    expect(text).toContain(
      [
        "public final class R {",
        "  private R() {}",
        "",
        "  /** ドメイン lending */",
        "  public interface Lending",
        "      extends BorrowBookUsecase, RemindOverdueLoansUsecase, ReturnBookUsecase {}",
        "",
        "  /** {@code FACTORY} の一覧（外から来た名前で引く） */",
        "  public static final UsecaseFactoryMap<ResponseDirective> FACTORIES =",
        "      UsecaseFactoryMap.of(",
        "          Lending.BorrowBook.FACTORY,",
        "          Lending.RemindOverdueLoans.FACTORY,",
        "          Lending.ReturnBook.FACTORY);",
        "}"
      ].join("\n")
    )
    for (const old of ["Requirements", "Delegates", "usecaseFrom", "Robustive", "register"]) {
      expect(text).not.toContain(old)
    }
  })

  it("前の形のファイル（シーンの型、コースの型、振る舞いの枠、FrontendOnlyDelegate、UsecaseAuthorization）は、作らない", () => {
    const paths = [...exampleFilesWith().keys()]
    for (const old of [
      "BorrowBook.java",
      "BorrowBookCourses.java",
      "BorrowBookBehaviorBase.java",
      "FrontendOnlyDelegate.java",
      "UsecaseAuthorization.java"
    ]) {
      expect(paths.some((p) => p.endsWith(`/${old}`))).toBe(false)
    }
  })

  it("ドメインをまたいで、同じ名前のユースケースがあっても、作れる（R.<ドメイン>.<Usecase> でたどれる）", () => {
    const contract = JSON.parse(readFileSync(join(EXAMPLE, "contract/scenes.json"), "utf8"))
    const borrow = contract.domains[1].usecases[0]
    contract.domains[0].usecases.push(structuredClone(borrow))
    const result = writeJava(parseContract(JSON.stringify(contract)), TARGET)
    if (!result.ok) throw new Error(result.problems.join("\n"))
    const r = result.files.find((f) => f.path.endsWith("/usecases/R.java"))?.content ?? ""
    expect(r).toContain("import example.library.domain.usecases.catalog.BorrowBookUsecase;\n")
    expect(r).toContain(
      "  public interface Lending\n      extends example.library.domain.usecases.lending.BorrowBookUsecase,"
    )
    expect(r).toContain("Catalog.BorrowBook.FACTORY")
    expect(r).toContain("Lending.BorrowBook.FACTORY")
  })
})

describe("始めてよいかを確かめる関数と、アクターの種別（scaffold-java.md の 6.2）", () => {
  it("種別ごとに、並びのコースとシーンの名前。並びに無い種別は false。default を書かない", () => {
    const text = readFileSync(
      join(EXAMPLE, GEN_DOMAIN, "usecases/lending/BorrowBookAuthorizer.java"),
      "utf8"
    )
    expect(text).toContain(
      [
        "  public static boolean canAuthorize(Actor actor, String course, String sceneName) {",
        "    if (!(actor.kind() instanceof ActorKind kind)) {",
        "      return false;",
        "    }",
        "    return switch (kind) {",
        "      case member ->",
        '          switch (course + "." + sceneName) {',
        '            case "basics.ユーザは本を借りる", "basics.バックエンドは貸し出しを記録する" -> true;',
        "            default -> false;",
        "          };",
        "      case librarian ->",
        '          switch (course + "." + sceneName) {',
        '            case "basics.ユーザは本を借りる", "basics.バックエンドは貸し出しを記録する" -> true;',
        "            default -> false;",
        "          };",
        "      case nobody, scheduler -> false;",
        "    };",
        "  }"
      ].join("\n")
    )
  })

  it("ActorKind は、全部のユースケースの authorizations の鍵を、定義の順に、初めて出た順で集めたもの", () => {
    const text = readFileSync(join(EXAMPLE, GEN_DOMAIN, "actors/ActorKind.java"), "utf8")
    expect(text).toContain(
      "public enum ActorKind {\n  nobody,\n  member,\n  librarian,\n  scheduler;\n"
    )
    // 設定の表に nobody と authenticatedUser が無く、signsInAs も無いので、サインインしていない人は、いない
    expect(text).toContain("  public boolean unauthenticated() {\n    return false;\n  }\n}\n")
    const contract = parseContract(readFileSync(join(EXAMPLE, "contract/scenes.json"), "utf8"))
    expect(contract.actors).toEqual({
      kinds: [{ name: "nobody" }, { name: "member" }, { name: "librarian" }, { name: "scheduler" }]
    })
    // フロントの中だけのユースケースにも、authorizations を載せる
    expect(contract.domains[0]!.usecases[0]!.authorizations).toEqual({
      nobody: { basics: ["ユーザは本を探す"] },
      member: { basics: ["ユーザは本を探す"] },
      librarian: { basics: ["ユーザは本を探す"] }
    })
  })
})

describe("振る舞いをつなぐクラス <Usecase>Delegate（scaffold-java.md の 6.4）", () => {
  it("3 つの欄の型（コースで分けない interface）、手書きの持ち方（volatile）、next・validateEntry・unauthorized の振り分け。authorize と complete は書かない", () => {
    const text = readFileSync(join(EXAMPLE, GEN_APP, "lending/BorrowBookDelegate.java"), "utf8")
    expect(text).toContain(
      "public final class BorrowBookDelegate implements ScenarioDelegate<BorrowBook, ResponseDirective> {\n"
    )
    expect(text).toContain(
      [
        "  /** バックエンドのシーン（basics と alternatives。引数は、シーンの項目） */",
        "  public interface Scenes {",
        "    /** basics: バックエンドは貸し出しを記録する */",
        "    Context<BorrowBook, ResponseDirective> バックエンドは貸し出しを記録する(BookId bookId) throws Exception;",
        "",
        "    /** alternatives: 貸し出し中の場合_バックエンドは予約を受け付ける */",
        "    Context<BorrowBook, ResponseDirective> 貸し出し中の場合_バックエンドは予約を受け付ける(",
        "        BookId bookId, MemberReadAccess member, Availability availability) throws Exception;",
        "  }"
      ].join("\n")
    )
    expect(text).toContain(
      [
        "  /**",
        "   * 入口（外から来た、まだ確かめていない値から、始めのシーンを作る）。",
        "   * 入口は、来た値の形のチェックだけ（アクターも口の束も使わない。規約の決まり 9）。",
        "   */",
        "  public interface Endpoints {"
      ].join("\n")
    )
    expect(text).toContain(
      [
        "  public interface Unauthorized {",
        "    /** 行き先: basics.バックエンドは貸し出しを記録する。既定は {@code null}（行き先なし） */",
        "    default Context<BorrowBook, ResponseDirective> バックエンドは貸し出しを記録する() throws Exception {",
        "      return null;",
        "    }",
        "  }"
      ].join("\n")
    )
    // コースごとの入れ子（前の形）は無い
    expect(text).not.toContain("interface Basics")
    expect(text).not.toContain("interface Alternatives")
    expect(text).not.toContain("static final class")
    expect(text).toContain("  private volatile Held held;\n")
    expect(text).toContain(
      [
        "  private BorrowBookBehavior of(Actor actor) {",
        "    Held current = held;",
        "    if (current == null || current.actor() != actor) {",
        '      current = new Held(actor, Objects.requireNonNull(create.apply(actor), "behavior"));',
        "      held = current;",
        "    }",
        "    return current.behavior();",
        "  }"
      ].join("\n")
    )
    expect(text).toContain(
      [
        "      case BorrowBook.Basics.ユーザは本を借りる s ->",
        "          throw new ShouldNotRunHere(Usecase.pathOf(DOMAIN, USECASE, s));",
        "      case BorrowBook.Basics.バックエンドは貸し出しを記録する s -> of(actor).scenes.バックエンドは貸し出しを記録する(s.bookId());"
      ].join("\n")
    )
    expect(text).toContain(
      [
        '      case "basics.バックエンドは貸し出しを記録する" ->',
        "          of(actor).endpoints.バックエンドは貸し出しを記録する(new Endpoints.入口の値_バックエンドは貸し出しを記録する(raw));",
        "      default -> throw new SceneNotFound(Usecase.entryPathOf(DOMAIN, USECASE, course, sceneName));"
      ].join("\n")
    )
    expect(text).toContain(
      '      case "basics.バックエンドは貸し出しを記録する" -> of(actor).unauthorized.バックエンドは貸し出しを記録する();\n      default -> null;\n'
    )
    expect(text).toContain(
      "  public static Context<BorrowBook, ResponseDirective> just(BorrowBook scene) {\n"
    )
    expect(text).toContain("  public static Context<BorrowBook, ResponseDirective> withStatus(\n")
    expect(text).not.toContain("authorize(")
    expect(text).not.toContain("complete(")
    // 入口の値の読み手は、パッケージの中から作れる
    expect(text).toContain("      入口の値_バックエンドは貸し出しを記録する(RawValues raw) {\n")
  })

  it("actorType を書かなければ、見本と 1 バイトも違わない", () => {
    const files = exampleFilesWith()
    for (const name of ["BorrowBook", "ReturnBook", "RemindOverdueLoans"]) {
      expect(files.get(`g/implementation/${BEHAVIOR_DIR}/${name}Delegate.java`)).toBe(
        readFileSync(join(EXAMPLE, GEN_APP, `lending/${name}Delegate.java`), "utf8")
      )
    }
  })

  it("actorType の終わりの名前が Actor なら、プロダクトの型を読み込み、実行の仕組みの Actor を完全な名前で書く。of が狭める", () => {
    const files = exampleFilesWith("example.library.domain.actors.Actor")
    const delegate = files.get(`g/implementation/${BEHAVIOR_DIR}/BorrowBookDelegate.java`) ?? ""
    expect(delegate).toContain("import example.library.domain.actors.Actor;\n")
    expect(delegate).not.toContain("import io.github.robustive.Actor;")
    expect(delegate).toContain(
      "  private record Held(Actor actor, BorrowBookBehavior behavior) {}\n"
    )
    expect(delegate).toContain(
      "  public BorrowBookDelegate(Function<Actor, BorrowBookBehavior> create) {\n"
    )
    expect(delegate).toContain(
      [
        "  private BorrowBookBehavior of(io.github.robustive.Actor actor) {",
        "    if (!(actor instanceof Actor self)) {",
        '      throw new IllegalStateException("このプロダクトのアクターでない: " + actor.getClass().getName());',
        "    }",
        "    Held current = held;",
        "    if (current == null || current.actor() != self) {",
        '      current = new Held(self, Objects.requireNonNull(create.apply(self), "behavior"));'
      ].join("\n")
    )
    // フロントのシーンと goals の枝は、狭めない
    expect(delegate).toContain(
      "      case BorrowBook.Basics.ユーザは本を借りる s ->\n          throw new ShouldNotRunHere("
    )
    const skeleton = files.get(`main/${BEHAVIOR_DIR}/BorrowBookBehavior.java`) ?? ""
    expect(skeleton).toContain("import example.library.domain.actors.Actor;\n")
    expect(skeleton).not.toContain("io.github.robustive.Actor")
    expect(skeleton).toContain("  public BorrowBookBehavior(Deps deps, Actor actor) {\n")
    // 試験の骨組みは、actorType を書いても同じ形（アクターは null）
    const test = files.get(`test/${BEHAVIOR_DIR}/BorrowBookBehaviorTest.java`) ?? ""
    expect(test).toContain(
      [
        "    var behavior = new BorrowBookBehavior(new BorrowBookBehavior.Deps(), null);",
        "    var raw = new Endpoints.入口の値_バックエンドは貸し出しを記録する(RawValues.empty());",
        "    assertThatThrownBy(() -> behavior.endpoints.バックエンドは貸し出しを記録する(raw))",
        "        .isInstanceOf(NotImplementedYet.class);"
      ].join("\n")
    )
    expect(test).toBe(exampleFilesWith().get(`test/${BEHAVIOR_DIR}/BorrowBookBehaviorTest.java`))
  })

  it("actorType の終わりの名前が違えば、両方を読み込む", () => {
    const files = exampleFilesWith("example.library.domain.actors.LibraryActor")
    const delegate = files.get(`g/implementation/${BEHAVIOR_DIR}/ReturnBookDelegate.java`) ?? ""
    expect(delegate).toContain("import example.library.domain.actors.LibraryActor;\n")
    expect(delegate).toContain("import io.github.robustive.Actor;\n")
    expect(delegate).toContain("  private ReturnBookBehavior of(Actor actor) {\n")
    expect(delegate).toContain("    if (!(actor instanceof LibraryActor self)) {\n")
    // 入口がまだ無いユースケースの試験の骨組みは、今のまま（流せる所が無い）
    const test = files.get(`test/${BEHAVIOR_DIR}/ReturnBookBehaviorTest.java`) ?? ""
    expect(test).toContain("    // 入口が無い（流せる所が無い）\n")
    const skeleton = files.get(`main/${BEHAVIOR_DIR}/ReturnBookBehavior.java`) ?? ""
    expect(skeleton).toContain("import example.library.domain.actors.LibraryActor;\n")
    expect(skeleton).toContain("  public ReturnBookBehavior(Deps deps, LibraryActor actor) {\n")
  })

  /**
   * 同じ名前で、同じ部品の型のシーンが、basics と alternatives にある、言語をまたぐユースケース（定義の読み手は、誤りで
   * 止めるので、中立の形を手で組む。シーンの名前は、シナリオ全体で 1 つなので、Java の書き手も止まる）
   */
  const twinContract = () => {
    const object = (props: Record<string, unknown> = {}) => ({
      type: "object",
      properties: props,
      required: Object.keys(props),
      additionalProperties: false
    })
    const id = { id: { type: "string" } }
    const at = { file: "src/twin.ts" }
    return parseContract(
      JSON.stringify({
        formatVersion: FORMAT_VERSION,
        domains: [
          {
            name: "alpha",
            usecases: [
              {
                name: "twin",
                frontendOnly: false,
                definedAt: at,
                courses: {
                  basics: [
                    { name: "ユーザは押す", side: "frontend", params: object() },
                    { name: "バックエンドは記録する", side: "backend", params: object(id) }
                  ],
                  alternatives: [
                    { name: "バックエンドは記録する", side: "backend", params: object(id) }
                  ],
                  goals: [{ name: "フロントエンドは表示する", params: object() }]
                },
                authorizations: {
                  member: {
                    basics: ["バックエンドは記録する"],
                    alternatives: ["バックエンドは記録する"]
                  }
                },
                endpoints: {
                  typeName: "TwinEndpoints",
                  definedAt: at,
                  entries: ["basics", "alternatives"].map((course) => ({
                    scene: "バックエンドは記録する",
                    course,
                    definedAt: at,
                    request: object(id)
                  }))
                }
              }
            ]
          }
        ],
        directive: {
          name: "ResponseDirective",
          definedAt: at,
          schema: object({ message: { type: "string" } })
        },
        actors: { kinds: [{ name: "member" }] },
        evidences: {},
        $defs: {}
      })
    )
  }

  it("同じ名前のシーンが 2 つのコースにある中立の形（手で組んだもの）からは、Java を書かずに、問題として言う（シーンの名前は、シナリオ全体で 1 つ）", () => {
    const result = writeJava(twinContract(), TARGET, () => ["フロントエンドは表示する"])
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.problems).toEqual([
      "alpha.twin.alternatives.バックエンドは記録する: scenes with the same name are in the courses basics and alternatives (a scene name is unique in the whole scenario; if the processing differs, give them different names)"
    ])
  })
})

describe("項目の無いバックエンドのシーン（record <シーン>()）", () => {
  /** 項目の無いバックエンドのシーンに、入口がある、言語をまたぐユースケース（中立の形を手で組む） */
  const pingContract = () => {
    const object = (props: Record<string, unknown> = {}) => ({
      type: "object",
      properties: props,
      required: Object.keys(props),
      additionalProperties: false
    })
    const at = { file: "src/ping.ts" }
    return parseContract(
      JSON.stringify({
        formatVersion: FORMAT_VERSION,
        domains: [
          {
            name: "alpha",
            usecases: [
              {
                name: "ping",
                frontendOnly: false,
                definedAt: at,
                courses: {
                  basics: [
                    { name: "ユーザは押す", side: "frontend", params: object() },
                    { name: "バックエンドは数える", side: "backend", params: object() }
                  ],
                  alternatives: [],
                  goals: [{ name: "フロントエンドは表示する", params: object() }]
                },
                authorizations: { member: { basics: ["バックエンドは数える"] } },
                endpoints: {
                  typeName: "PingEndpoints",
                  definedAt: at,
                  entries: [
                    {
                      scene: "バックエンドは数える",
                      course: "basics",
                      definedAt: at,
                      request: object()
                    }
                  ]
                }
              }
            ]
          }
        ],
        directive: {
          name: "ResponseDirective",
          definedAt: at,
          schema: object({ message: { type: "string" } })
        },
        actors: { kinds: [{ name: "member" }] },
        evidences: {},
        $defs: {}
      })
    )
  }

  it("欄のメソッドは引数なし、next の枝は引数なしで呼ぶ。骨組みも引数なし。注釈の行き先は (…) を付けない", () => {
    const result = writeJava(pingContract(), TARGET, () => ["フロントエンドは表示する"])
    if (!result.ok) throw new Error(result.problems.join("\n"))
    const files = new Map(result.files.map((f) => [f.path, f.content]))
    const delegate =
      files.get(
        "g/implementation/example/library/implementation/behaviors/alpha/PingDelegate.java"
      ) ?? ""
    expect(delegate).toContain(
      "    Context<Ping, ResponseDirective> バックエンドは数える() throws Exception;\n"
    )
    expect(delegate).toContain(
      "      case Ping.Basics.バックエンドは数える s -> of(actor).scenes.バックエンドは数える();\n"
    )
    const skeleton =
      files.get("main/example/library/implementation/behaviors/alpha/PingBehavior.java") ?? ""
    expect(skeleton).toContain(
      [
        "  public final Scenes scenes =",
        "      new Scenes() {",
        "        @Override",
        "        public Context<Ping, ResponseDirective> バックエンドは数える() {",
        "          // 次のシーン:",
        "          //   return just(new Ping.Goals.フロントエンドは表示する());",
        '          throw new NotImplementedYet("alpha.ping.basics.バックエンドは数える");',
        "        }",
        "      };"
      ].join("\n")
    )
    expect(skeleton).toContain("//   return just(new Ping.Basics.バックエンドは数える());")
  })
})

describe("フロントの中だけのユースケースは、Java に載せない（SPEC 8.7 節）", () => {
  it("R と FACTORIES と振る舞いの表に載らない。ユースケースの一覧には載る", () => {
    const files = exampleFilesWith()
    const all = [...files.entries()]
    for (const [path, text] of all) {
      if (path.endsWith("/UsecaseCatalog.java")) {
        expect(text).toContain('"searchBooks"')
        continue
      }
      expect(text, path).not.toContain("SearchBooks")
    }
    expect(all.some(([path]) => path.includes("/catalog/"))).toBe(false)
  })
})

describe("止まる条件（線の外の型、名前。全部を集めて言う）", () => {
  it("名前のぶつかり（R のドメインの interface、シーンの型のファイル、Object のメソッド）は、Java に書けない所として言う", () => {
    const value = JSON.parse(readFileSync(join(EXAMPLE, "contract/scenes.json"), "utf8"))
    const problemsOf = (change: (contract: typeof value) => void): string[] => {
      const contract = structuredClone(value)
      change(contract)
      const result = writeJava(parseContract(JSON.stringify(contract)), TARGET)
      return result.ok ? [] : [...result.problems]
    }
    const renamed = (name: string): string[] =>
      problemsOf((contract) => {
        contract.domains[1].name = name
      })
    // R のドメインの interface
    expect(renamed("r")).toContain(
      "r: the name R of the domain interface in R clashes with R itself"
    )
    expect(renamed("FACTORIES")).toContain(
      "FACTORIES: the name FACTORIES of the domain interface in R clashes with FACTORIES of R"
    )
    expect(renamed("usecaseFactoryMap")).toContain(
      "usecaseFactoryMap: the name UsecaseFactoryMap of the domain interface in R clashes with the type UsecaseFactoryMap imported by R"
    )
    expect(renamed("responseDirective")).toContain(
      "responseDirective: the name ResponseDirective of the domain interface in R clashes with the directive type ResponseDirective"
    )
    expect(renamed("borrowBookUsecase")).toContain(
      "borrowBookUsecase: the name BorrowBookUsecase of the domain interface in R clashes with the type BorrowBookUsecase imported by R"
    )
    expect(renamed("borrowBook")).toContain(
      "borrowBook: the name BorrowBook of the domain interface in R clashes with the use case type borrowBook.borrowBook"
    )
    // 意味の無くなった名前（前の形の R の中の型、読み込んでいた型）は、言わない
    for (const name of ["requirements", "delegates", "plain", "scenario", "optional", "loans"]) {
      expect(renamed(name), name).toEqual([])
    }
    // シーンの名前が、シーンの型のファイルの名前と重なる
    const sceneNamed = (name: string): string[] =>
      problemsOf((contract) => {
        contract.domains[1].usecases[1].courses.goals[0].name = name
      })
    for (const name of [
      "FACTORY",
      "Basics",
      "Goals",
      "Usecase",
      "UsecaseFactory",
      "Scenes",
      "BookId"
    ]) {
      expect(sceneNamed(name).join("\n"), name).toContain(
        `lending.remindOverdueLoans.goals.${name}: the scene name clashes with a name in the scenes type file (FACTORY, a course type, the use case type, or an imported type)`
      )
    }
    expect(sceneNamed("RemindOverdueLoans").join("\n")).toContain(
      "goals.RemindOverdueLoans: the scene name clashes"
    )
    // バックエンドのシーンの名前が、Object のメソッドの名前と重なる
    const backendNamed = problemsOf((contract) => {
      contract.domains[1].usecases[2].courses.basics[1].name = "toString"
    })
    expect(backendNamed).toContain(
      "lending.returnBook.basics.toString: the scene name clashes with a method name of Object (it cannot be a method in a field of the behavior)"
    )
    // フロントのシーンなら、欄のメソッドにならないので、言わない
    expect(
      problemsOf((contract) => {
        contract.domains[1].usecases[2].courses.basics[0].name = "toString"
        contract.domains[1].usecases[2].authorizations = {}
      })
    ).toEqual([])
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
    expect(r.err).toContain("or name problems (4):")
    for (const reason of [
      "Date (write dates and times as ISO 8601 strings)",
      "a tuple",
      "unknown",
      "T | undefined"
    ]) {
      expect(r.err).toContain(reason)
    }
    expect(r.err).toContain(
      "src/domain/usecases/lending/returnBook.ts:10: a tuple — lending.returnBook.basics.バックエンドは返却を記録する (field pair)"
    )
  })

  it("同じ名前のシーンが 2 つのコースにあれば、定義の誤りとして言い、中立の形の読み手も止まる（1。何も書かない）", () => {
    const d = setup()
    edit(
      join(d, USECASES, "lending/borrowBook.ts"),
      "  alternatives: {\n",
      "  alternatives: {\n    バックエンドは貸し出しを記録する: withValues<{ bookId: BookId }>(),\n"
    )
    const r = scaffold(d)
    expect(r.code).toBe(1)
    const rule =
      " (a scene name is unique in the whole scenario; if the processing differs, give them different names)"
    expect(r.err).toContain(
      "BorrowBookScenes: alternatives/バックエンドは貸し出しを記録する: a scene with the same name is also in basics (a scene name is unique across the scenario; if the processing differs, give them different names)\n"
    )
    expect(r.err).toContain(
      `scenes with the same name are in the courses basics and alternatives${rule} — lending.borrowBook.alternatives.バックエンドは貸し出しを記録する`
    )
    expect(existsSync(join(d, "contract"))).toBe(false)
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
      "  src/domain/usecases/index.ts:14: the use case is in the old form (Scenario<…> written directly; up to Robustive-ts 1.2.0) and is not read; change it to the name of a class that extends Scenario<scenes type, directive type> (write export class XxxScenario extends Scenario<XxxScenes, DirectiveType> { static readonly scenes = XxxScenes } in the definition file, and xxx: XxxScenario in requirements; the Robustive-ts 1.3.0 form) — lending.returnBook"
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
      "  src/domain/usecases/index.ts:14: the use case is not the name of a class that extends Scenario<scenes type, directive type> ("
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
      /src\/domain\/usecases\/lending\/returnBook\.ts:\d+: the class ReturnBookScenario that extends Scenario has no static readonly scenes \(= the value of the scene definitions\) — lending\.returnBook/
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
      "static readonly scenes (BorrowBookScenes) of the class that extends Scenario differs from the definition of the scenes type (ReturnBookScenes) (make it static readonly scenes = ReturnBookScenes) — lending.returnBook"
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
    expect(r.err).toContain(`a field name that clashes with a record method ("hashCode")`)
    expect(r.err).toContain(`a name that is a Java reserved word ("class")`)
  })

  it("定義のファイルが無ければ、1", () => {
    const d = setup()
    rmSync(join(d, "src/domain/usecases/directive.ts"))
    const r = scaffold(d)
    expect(r.code).toBe(1)
    expect(r.err).toContain(
      "the file of the directive type (code.definitions.directive) does not exist: src/domain/usecases/directive.ts"
    )
  })

  it("static authorizations が無いか、読めない Scenario があれば、クラスの名前で全部言って 1（中立の形も Java も書かない）", () => {
    const d = setup()
    edit(
      join(d, USECASES, "lending/returnBook.ts"),
      / {2}static readonly authorizations = \{(?:[^}]*\}){3} satisfies[^\n]*\n/,
      ""
    )
    edit(
      join(d, USECASES, "lending/borrowBook.ts"),
      "static readonly authorizations = {",
      "static readonly authorizations = {\n    ...{},"
    )
    const r = scaffold(d)
    expect(r.code).toBe(1)
    expect(r.err).toContain(
      "src/domain/usecases/lending/returnBook.ts:19: ReturnBookScenario: no static authorizations (write who can start it on the Scenario class; Robustive-ts 1.5.0) — lending.returnBook\n"
    )
    expect(r.err).toContain(
      "BorrowBookScenario: cannot read static authorizations (write them directly as an object literal) — lending.borrowBook\n"
    )
    expect(existsSync(join(d, "contract"))).toBe(false)
    expect(existsSync(join(d, "java"))).toBe(false)
  })

  it("設定に code.definitions.authorization があれば、読まなくなったと 1 行で知らせて、続ける", () => {
    const d = setup()
    edit(
      join(d, "robustive.config.ts"),
      `backend: "java",`,
      `backend: "java",\n    definitions: { authorization: "src/domain/actors/usecaseAuthorization.ts" },`
    )
    const r = scaffold(d)
    expect(r.code).toBe(0)
    expect(r.err).toBe(
      "[WARN]: code.definitions.authorization in the config (the authorization table file) is no longer read (who can start a scene is read from static authorizations on the Scenario class; remove the field)\n"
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
        `java/implementation/src/${dir}/java/example/library/implementation/behaviors/lending/${c}.java`
      )
    const usecaseLines = (name: string, bar: string, skeleton = "exists"): string[] => [
      `${bar}[exists]: ${head(`${name}Usecase`)}`,
      `${bar}[exists]: ${head(`${name}Authorizer`)}`,
      `${bar}[exists]: ${app("generated", `${name}Delegate`)}`,
      `${bar}[${skeleton}]: ${app("main", `${name}Behavior`)}`,
      `${bar}[exists]: ${app("test", `${name}BehaviorTest`)}`
    ]
    const shared = (p: string, label = "exists"): string =>
      `      [${label}]: ${shown(d, `${GEN_DOMAIN}/${p}`)}`
    const tsTail = "[gen] 0, [exists] 11, [missing] 0\n"
    expect(r.out.startsWith("# frontend: TypeScript\n\ncatalog\n")).toBe(true)
    expect(r.out.slice(r.out.indexOf(tsTail))).toBe(
      [
        tsTail,
        // 登録の表（registration-tables.md の 7 節）。バックエンドが Java なら、バックエンドの choreography の表は無い
        "# Registry",
        "",
        `[exists]: ${shown(d, `${USECASES}/requirements.generated.ts`)}`,
        `[exists]: ${shown(d, `${USECASES}/signIn.generated.ts`)}`,
        `[exists]: ${shown(d, "src/implementation/frontend-shared/choreographies.generated.ts")}`,
        "",
        "# Usecase API Contract",
        "",
        `[rewrite]: ${shown(d, "contract/scenes.json")}`,
        "",
        // 知らせのあるユースケースだけの木。2 行めは、[INFO]: のあとの位置に揃える
        "lending",
        "  └─ returnBook",
        "        [INFO]: Endpoint Not Defined: write the endpoint definitions (ReturnBookEndpoints) in the behavior, and WithEndpoints in the return type of create…Behavior, then run `robustive scaffold` again.",
        "                Until then, the classes that check the argument types at the entry points and the entry point methods are not generated.",
        "",
        "# backend: Java",
        "",
        "(shared)",
        shared("usecases/R.java", "gen"),
        shared("usecases/ResponseDirective.java"),
        shared("models/Availability.java"),
        shared("models/BookId.java"),
        shared("models/Loan.java"),
        shared("models/MemberId.java"),
        // 証拠の型の interface（道具が持つ層）と、手書きのクラス（骨組み。SPEC 8.7.1 節）
        shared("models/MemberReadAccess.java"),
        `      [exists]: ${shown(d, "java/domain/src/main/java/example/library/domain/models/MemberEvidence.java")}`,
        shared("actors/ActorKind.java"),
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
        "[gen] 1, [exists] 24, [delete] 1, [scaffold] 1",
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
      `\n${paint("32", "[gen]")} 1, ${paint("90", "[exists]")} 24, ${paint("33", "[delete]")} 1, ${paint("36", "[scaffold]")} 1\n`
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
    const shadow = write(join(d, MAIN, "lending/BorrowBookDelegate.java"), "// 手書きの枠\n")
    const r = scaffold(d)
    expect(r.code).toBe(1)
    expect(r.err).toContain(`  extra: ${shown(d, `${MAIN}/lending/LendBookBehavior.java`)}\n`)
    expect(r.err).toContain(
      `  hand-written: ${shown(d, `${MAIN}/lending/BorrowBookDelegate.java`)}\n`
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
      `[ok]: ${shown(d, "contract/scenes.json")}, the Java layer owned by the tool, and the skeletons\n`
    )
    expect(r.out()).toContain(
      `  └─ returnBook\n        [unchanged]\n        [pending]: basics/バックエンドは返却を記録する (${shown(d, `${MAIN}/lending/ReturnBookBehavior.java`)})\n        [pending]: goals/フロントエンドは返却を表示する (`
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
        `  ├─ borrowBook`,
        `  │     [unchanged]`,
        `  │     [pending]: entry of basics/バックエンドは貸し出しを記録する (${skeleton})`,
        `  │     [pending]: basics/バックエンドは貸し出しを記録する (${skeleton})`,
        `  │     [pending]: alternatives/貸し出し中の場合_バックエンドは予約を受け付ける (${skeleton})`,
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
      '[ERROR]: --strict: "not written yet" marks (NotImplementedYet) remain (8)\n'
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
      `[ERROR]: ${shown(d, "contract/scenes.json")}: the neutral contract differs from the current definitions:\n`
    )
    expect(r.err()).toContain(
      "  added: lending.returnBook.alternatives.延滞の場合_バックエンドは延滞金を記録する\n"
    )
    expect(r.err()).toContain(
      `  differs: ${shown(d, `${GEN_APP}/lending/ReturnBookDelegate.java`)}\n`
    )
    expect(r.err()).toContain("[HINT]: run robustive scaffold\n")
    expect(outputsOf(d)).toEqual(before)
  })

  it("無い骨組み、余り、同じ名前の手書き、道具が作らないファイルも、言って 1", () => {
    const d = ready()
    rmSync(join(d, MAIN, "lending/ReturnBookBehavior.java"))
    write(join(d, MAIN, "lending/LendBookBehavior.java"), "// 前の名前\n")
    write(join(d, MAIN, "lending/ReturnBookDelegate.java"), "// 手書き\n")
    write(join(d, GEN_DOMAIN, "Old.java"), "// 古い\n")
    const r = ioOf(d)
    expect(run(["check"], r.io)).toBe(1)
    expect(r.err()).toContain(`  missing: ${shown(d, `${MAIN}/lending/ReturnBookBehavior.java`)}\n`)
    expect(r.err()).toContain(`  extra: ${shown(d, `${MAIN}/lending/LendBookBehavior.java`)}\n`)
    expect(r.err()).toContain(
      `  hand-written: ${shown(d, `${MAIN}/lending/ReturnBookDelegate.java`)}\n`
    )
    expect(r.err()).toContain(
      `  not generated by the tool: ${shown(d, `${GEN_DOMAIN}/Old.java`)}\n`
    )
  })

  it("バックエンドが TypeScript なら、Java を見ない", () => {
    const d = ready()
    edit(join(d, "robustive.config.ts"), `backend: "java",`, `backend: "typescript",`)
    rmSync(join(d, "contract"), { recursive: true })
    const r = ioOf(d)
    run(["check"], r.io)
    expect(r.out()).not.toContain("[ok]: ")
    expect(r.err()).not.toContain("neutral contract")
  })
})

describe("中立の形（書式の版 1）", () => {
  const example = (): SceneContract =>
    parseContract(readFileSync(join(EXAMPLE, "contract/scenes.json"), "utf8"))

  it("書き出して、読み直すと、同じ文字になる", () => {
    const text = readFileSync(join(EXAMPLE, "contract/scenes.json"), "utf8")
    expect(serializeContract(parseContract(text))).toBe(text)
    expect(example().formatVersion).toBe(FORMAT_VERSION)
  })

  it("読めない形は、問題の一覧を持って止まる", () => {
    const value = JSON.parse(readFileSync(join(EXAMPLE, "contract/scenes.json"), "utf8"))
    expect(validateContract({ ...value, formatVersion: 7 })).toContain(
      `formatVersion: not ${FORMAT_VERSION} (this tool reads version ${FORMAT_VERSION})`
    )
    // 前の形（場所に行の番号、シーンに場所）は、読まない
    const lined = structuredClone(value)
    lined.domains[1].usecases[0].definedAt.line = 6
    expect(validateContract(lined)).toContain(
      'domains[1].usecases[0].definedAt: unknown key "line"'
    )
    const placed = structuredClone(value)
    placed.domains[1].usecases[0].courses.basics[0].definedAt = {
      file: "src/domain/usecases/lending/borrowBook.ts"
    }
    expect(validateContract(placed)).toContain(
      'domains[1].usecases[0].courses.basics[0]: unknown key "definedAt"'
    )
    expect(validateContract({ ...value, extra: 1 })).toContain('the root: unknown key "extra"')
    const kinds = structuredClone(value)
    kinds.actors.kinds[0].description = "だれでもない"
    expect(validateContract(kinds)).toContain('actors.kinds[0]: unknown key "description"')
    // 前の権限の表（真偽）は、読まない
    const table = structuredClone(value)
    table.actors.authorization = { usecases: [] }
    expect(validateContract(table)).toContain('actors: unknown key "authorization"')
    // ユースケースの authorizations: 種別は actors.kinds に、シーンはそのコースに、ある
    const grants = structuredClone(value)
    grants.domains[1].usecases[0].authorizations = {
      guest: { basics: ["ユーザは本を借りる"] },
      member: { basics: ["フロントエンドは貸し出しを表示する"], goals: [] }
    }
    const problems = validateContract(grants)
    expect(problems).toContain(
      "domains[1].usecases[0].authorizations.guest: a kind not in actors.kinds"
    )
    expect(problems).toContain(
      "domains[1].usecases[0].authorizations.member.basics[0]: a scene not in basics (フロントエンドは貸し出しを表示する)"
    )
    expect(problems).toContain('domains[1].usecases[0].authorizations.member: unknown key "goals"')
    const missing = structuredClone(value)
    delete missing.domains[0].usecases[0].authorizations
    expect(validateContract(missing)).toContain('domains[0].usecases[0]: no key "authorizations"')
    // 入口が、フロントのシーンにある
    const entry = structuredClone(value)
    entry.domains[1].usecases[0].endpoints.entries[0].scene = "ユーザは本を借りる"
    expect(validateContract(entry)).toContain(
      "domains[1].usecases[0].endpoints.entries[0].scene: the entry point is not on a backend scene (side is backend)"
    )
    // 言語をまたぐのに、バックエンドのシーンが無い
    const sides = structuredClone(value)
    for (const s of sides.domains[1].usecases[2].courses.basics) s.side = "frontend"
    expect(validateContract(sides)).toContain(
      "domains[1].usecases[2]: a use case that crosses languages has no backend scene (side is backend)"
    )
    // サインインしたあとの種別（signsInAs）は、空でない、種別の名前の並び（specifications/authorizations.md の 7.3 節）
    const signIn = structuredClone(value)
    signIn.actors.kinds[0].signsInAs = ["stranger"]
    signIn.actors.kinds[1].signsInAs = []
    expect(validateContract(signIn)).toEqual(
      expect.arrayContaining([
        "actors.kinds[0].signsInAs: a kind not in actors.kinds",
        "actors.kinds[1].signsInAs: not a non-empty array"
      ])
    )
    expect(() => parseContract("{")).toThrow(ContractFormatError)
  })

  it("定義のファイルの頭に、関わりの無い行（注釈と import）を足しても、1 バイトも変わらない（行の番号を持たない）", () => {
    const d = setup()
    for (const file of [
      "src/domain/usecases/lending/borrowBook.ts",
      "src/domain/usecases/directive.ts",
      "src/domain/actors/index.ts",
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
      [`code: { backend: "kotlin" }`, `code.backend must be "typescript" or "java"`],
      [`code: { backend: "java" }`, `code.backend "java" needs project (the path of a tsconfig)`],
      [
        `project: "t.json", code: { definitions: "x" }`,
        "code.definitions must be an object { requirements, directive, authorization }"
      ],
      [
        `project: "t.json", code: { definitions: { usecases: "x" } }`,
        "unknown field: code.definitions.usecases"
      ],
      [
        `project: "t.json", code: { definitions: { directive: 1 } }`,
        "code.definitions.directive must be a file (string)"
      ],
      [`project: "t.json", code: { java: { out: "x" } }`, "unknown field: code.java.out"],
      // 前の名前（Application の層を application と呼んでいた頃）の欄は、新しい名前を言って、誤り
      [
        `project: "t.json", code: { java: { applicationGenerated: "x" } }`,
        "code.java.applicationGenerated has been renamed to implementationGenerated"
      ],
      [
        `project: "t.json", code: { java: { applicationMain: "x" } }`,
        "code.java.applicationMain has been renamed to implementationMain"
      ],
      [
        `project: "t.json", code: { java: { applicationTest: "x" } }`,
        "code.java.applicationTest has been renamed to implementationTest"
      ],
      [
        `project: "t.json", code: { java: { contract: "" } }`,
        "code.java.contract must be a path (string)"
      ],
      [
        `project: "t.json", code: { java: { basePackage: "com.1x" } }`,
        "code.java.basePackage (com.1x): not a Java package name"
      ],
      [
        `project: "t.json", code: { java: { runtimePackage: "a.class" } }`,
        "code.java.runtimePackage (a.class): contains a Java reserved word (class)"
      ],
      [
        `project: "t.json", code: { java: { actorType: "Actor" } }`,
        "code.java.actorType (Actor): not a Java type name with its package (no package)"
      ],
      [
        `project: "t.json", code: { java: { actorType: "a.b-c.Actor" } }`,
        "code.java.actorType (a.b-c.Actor): not a Java type name with its package"
      ],
      [
        `project: "t.json", code: { java: { actorType: "a.new.Actor" } }`,
        "code.java.actorType (a.new.Actor): contains a Java reserved word (new)"
      ],
      [
        `project: "t.json", code: { java: { actorType: 1 } }`,
        "code.java.actorType must be a type name with its package (string)"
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
    expect(packageNameProblem("例")).toBe("not a Java package name")
    expect(packageNameProblem("a..b")).toBe("not a Java package name")
  })
})

describe("ユースケースが 0 件・1 件でも、Java の構文が欠けない", () => {
  const target = {
    layout: {
      domainGenerated: "g/domain",
      domainMain: "dmain",
      implementationGenerated: "g/implementation",
      implementationMain: "main",
      implementationTest: "test"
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
    }
    value.domains = value.domains
      .map((d) => ({
        ...d,
        usecases: d.usecases.filter((u) => keep.includes(`${d.name}.${u.name}`))
      }))
      .filter((d) => d.usecases.length > 0)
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
  const R_JAVA = "g/domain/example/library/domain/usecases/R.java"
  const ACTOR_KIND = "g/domain/example/library/domain/actors/ActorKind.java"

  it("0 件: ユースケースの一覧と、FACTORIES は、空の List.of() と UsecaseFactoryMap.of() で閉じる", () => {
    const files = only([])
    expect(files.get(CATALOG)).toContain(
      "  /** 全部のユースケース（定義の順） */\n  public static final List<Item> ALL = List.of();\n\n  private UsecaseCatalog() {}\n"
    )
    expect(files.get(R_JAVA)).toContain(
      "  public static final UsecaseFactoryMap<ResponseDirective> FACTORIES = UsecaseFactoryMap.of();\n"
    )
  })

  it("ActorKind の unauthenticated() は、signsInAs を持つ種別なら true（specifications/authorizations.md の 7.3 節）", () => {
    const files = only(["lending.returnBook"], (c) => {
      c.actors = {
        kinds: [
          { name: "nobody", signsInAs: ["member"] },
          { name: "member" },
          { name: "librarian" },
          { name: "scheduler", signsInAs: ["librarian", "member"] }
        ]
      }
    })
    expect(files.get(ACTOR_KIND)).toContain(
      "public enum ActorKind {\n  nobody,\n  member,\n  librarian,\n  scheduler;\n\n" +
        "  /** サインインしていない人の種別か（設定の {@code subjects.actors} で {@code signsInAs} を持つ種別。断られたら 401） */\n" +
        "  public boolean unauthenticated() {\n    return this == nobody || this == scheduler;\n  }\n}\n"
    )
    expect(brackets(files.get(ACTOR_KIND) ?? "")).toEqual({ "()": 0, "{}": 0 })
  })

  it("種別が 1 つも無ければ、ActorKind は定数の無い enum、始めてよいかを確かめる関数は、いつも断る", () => {
    const files = only(["lending.returnBook"], (c) => {
      c.actors = { kinds: [] }
      for (const d of c.domains as { usecases: { authorizations: unknown }[] }[]) {
        for (const u of d.usecases) u.authorizations = {}
      }
    })
    expect(files.get(ACTOR_KIND)).toContain(
      "public enum ActorKind {\n  ;\n\n" +
        "  /** サインインしていない人の種別か（設定の {@code subjects.actors} で {@code signsInAs} を持つ種別。断られたら 401） */\n" +
        "  public boolean unauthenticated() {\n    return false;\n  }\n}\n"
    )
    const authorizer =
      files.get("g/domain/example/library/domain/usecases/lending/ReturnBookAuthorizer.java") ?? ""
    expect(authorizer).toContain(
      "  public static boolean canAuthorize(Actor actor, String course, String sceneName) {\n    return false;\n  }\n"
    )
    expect(authorizer).not.toContain("import example.library.domain.actors.ActorKind;")
    balanced(files)
  })

  it("0 件（指示あり、指示なし）、1 件（言語をまたぐもの、フロントの中だけのもの）、見本: 全部の Java の括弧の数が合う", () => {
    expect(brackets('a("(", \'{\', "\\"}") // )\n/* { */ {}')).toEqual({ "()": 0, "{}": 0 })
    expect(brackets("List.of(\n\n  private X() {}")).toEqual({ "()": 1, "{}": 0 })
    balanced(only([]))
    balanced(
      only([], (c) => {
        c.directive = null
        c.evidences = {}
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
