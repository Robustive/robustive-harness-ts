import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { join, relative, resolve } from "node:path"
import ts from "typescript"
import { describe, expect, it } from "vitest"
import { serializeContract } from "../src/core/contract/format.js"
import { subjectListOf } from "../src/core/sceneName.js"
import { ConfigError, expandProjects, validateConfig } from "../src/read/config.js"
import { readContract } from "../src/read/contract/read.js"
import {
  BEHAVIORS,
  CHOREOGRAPHIES,
  filesOf,
  generate,
  memberOnlyReturn,
  MOVED_FILES,
  MULTI,
  type MultiNames,
  type Names,
  NAMES,
  runAt,
  setupMono,
  setupMulti,
  setupSplit,
  TABLE,
  type Variant
} from "./projectsFixture.js"

/**
 * プロジェクトを分けた形（設定の projects。SPEC 8.11 節、docs/specifications/projects.md）。見本のアプリ（examples/app-java）を、
 * 作業用のフォルダに、1 つのフォルダの形と、親に設定を置いて 3 つのプロジェクトを並べる形の、2 通りに写して流す
 */

/** Java の頭の注釈の「定義: …」の行（1 行め）の、中立の形の道 */
const HEAD_JA = /^(\/\/ 生成物。手で直さない（robustive scaffold で作り直す）。定義: )(\S+?)(（|$)/
const HEAD_EN = /^(\/\/ .*?[Dd]efinitions?: )(\S+?)( \(|$)/

/** 1 つのフォルダの形と、分けた形の、生成物の組（比べる所 → 中身） */
function outputsOfMono(d: string): Map<string, string> {
  const out = new Map<string, string>()
  for (const [k, val] of filesOf(join(d, "contract"))) out.set(`contract/${k}`, val)
  for (const [k, val] of filesOf(join(d, "java"))) out.set(`java/${k}`, val)
  for (const [k, val] of filesOf(join(d, "diagrams"))) out.set(`diagrams/${k}`, val)
  for (const [k, val] of filesOf(join(d, "src"))) out.set(`src/${k}`, val)
  return out
}

function outputsOfSplit(d: string, names: Names = NAMES): Map<string, string> {
  const out = new Map<string, string>()
  for (const [k, val] of filesOf(join(d, names.contract))) {
    out.set(k.startsWith("diagrams/") || k.startsWith("src/") ? k : `contract/${k}`, val)
  }
  for (const [k, val] of filesOf(join(d, names.backend))) out.set(`java/${k}`, val)
  for (const [k, val] of filesOf(join(d, names.frontend, "src"))) out.set(`src/${k}`, val)
  return out
}

/**
 * 読み込みの道の行（`import … from "…"`）を、印に置き換える。`"relative"` の雛形は、フロントから中立の形の根の定義への、
 * 本当の相対の道を書く（フォルダの名前が入る）ので、その行のほかを比べる
 */
function withoutImportPaths(files: Map<string, string>): Map<string, string> {
  const out = new Map<string, string>()
  for (const [k, text] of files) {
    out.set(
      k,
      k.endsWith(".ts") ? text.replace(/^(import .* from )"\.[^"]*"$/gm, '$1"<relative>"') : text
    )
  }
  return out
}

/** Java の頭の注釈の、中立の形の道だけを、印に置き換える（そのほかは、1 バイトも同じであること） */
function withoutContractHead(files: Map<string, string>): {
  files: Map<string, string>
  heads: Set<string>
} {
  const heads = new Set<string>()
  const out = new Map<string, string>()
  for (const [k, text] of files) {
    if (!k.endsWith(".java")) {
      out.set(k, text)
      continue
    }
    const [first = "", ...rest] = text.split("\n")
    const m = HEAD_JA.exec(first) ?? HEAD_EN.exec(first)
    if (m !== null && (m[2] ?? "").endsWith("scenes.json")) {
      heads.add(m[2] ?? "")
      out.set(k, [first.replace(m[0], `${m[1]}<contract>${m[3]}`), ...rest].join("\n"))
    } else out.set(k, text)
  }
  return { files: out, heads }
}

/**
 * 入口の型の場所（中立の形の `"file": "…"` の、behavior か、定義の隣のファイルを指す行と、Java の頭の注釈の「定義: …」の、
 * その道）を、印に置き換える。入口の型の置き場が、2 つの形で違う（projects.md の 7 節）。手で移したファイル（MOVED_FILES）は、
 * 比べない
 */
function withoutEndpointsPlace(files: Map<string, string>): Map<string, string> {
  const out = new Map<string, string>()
  const place = /[\w./-]+\.(behavior|endpoints)\.ts/g
  for (const [k, text] of files) {
    if (MOVED_FILES.includes(k)) continue
    if (k.endsWith(".json")) {
      out.set(k, text.replace(/("file": ")[^"]+\.(behavior|endpoints)\.ts"/g, '$1<endpoints>"'))
    } else if (k.endsWith(".java")) {
      const [first = "", ...rest] = text.split("\n")
      out.set(k, [first.replace(place, "<endpoints>"), ...rest].join("\n"))
    } else out.set(k, text)
  }
  return out
}

describe("projects を書いた形と、書かない形の生成物（projects.md の 4 節）", () => {
  const variants: Variant[] = [
    { imports: "alias", language: "ja" },
    { imports: "relative", language: "ja" },
    { imports: "relative", language: "en" },
    { imports: "alias", language: "en" }
  ]
  for (const v of variants) {
    it(`imports: ${v.imports}、language: ${v.language}: 頭の注釈の「定義: …」の行のほかは、1 バイトも違わない`, () => {
      const mono = setupMono(v)
      const split = setupSplit(v)
      generate(mono)
      generate(split)
      const a = withoutContractHead(withoutEndpointsPlace(outputsOfMono(mono)))
      const b = withoutContractHead(withoutEndpointsPlace(outputsOfSplit(split)))
      // 入口の型の場所のほかは、同じ（中立の形の definedAt.file と、Java の頭の注釈の「定義: …」の行）
      const contractA = outputsOfMono(mono).get("contract/scenes.json") ?? ""
      const contractB = outputsOfSplit(split).get("contract/scenes.json") ?? ""
      expect(contractA).toContain(
        '"file": "src/implementation/shared/behaviors/lending/borrowBook.behavior.ts"'
      )
      expect(contractB).toContain('"file": "src/domain/usecases/lending/borrowBook.endpoints.ts"')
      expect(contractB).not.toContain(".behavior.ts")
      if (v.imports === "relative") {
        a.files = withoutImportPaths(a.files)
        b.files = withoutImportPaths(b.files)
      }
      expect([...b.files.keys()].sort()).toEqual([...a.files.keys()].sort())
      for (const [k, text] of a.files) expect(b.files.get(k), k).toBe(text)
      // 中立の形の道: 1 つのフォルダでは、設定から見た道。分けた形では、中立の形の根から見た道
      expect([...a.heads]).toEqual(["contract/scenes.json"])
      expect([...b.heads]).toEqual(["scenes.json"])
      // 雛形・骨組み・登録の表も、比べたものに入っている
      expect(a.files.has("src/implementation/test/frontend-shared/borrowBook.spec.ts")).toBe(true)
      expect(a.files.has("src/domain/usecases/requirements.generated.ts")).toBe(true)
      expect(
        a.files.has(
          "src/implementation/frontend-shared/choreographies/lending/remindOverdueLoans.choreography.ts"
        )
      ).toBe(true)
      expect([...a.files.keys()].some((k) => k.startsWith("java/implementation/src/test/"))).toBe(
        true
      )
      // 設定のフォルダから見た道（フォルダの名前）を、生成物に書かない（relative の読み込みの道の行のほか）
      const written = outputsOfSplit(split)
      const spec =
        written.get(
          "src/implementation/frontend-shared/choreographies/lending/remindOverdueLoans.choreography.ts"
        ) ?? ""
      expect(spec).toMatch(
        v.imports === "relative"
          ? /from "(\.\.\/)+usecase-contract\/src\/domain\/usecases/
          : /from "@domain\/usecases/
      )
      for (const [k, text] of v.imports === "relative" ? withoutImportPaths(written) : written) {
        if (MOVED_FILES.includes(k)) continue
        expect(text, k).not.toContain("frontend/")
        expect(text, k).not.toContain("usecase-contract")
        expect(text, k).not.toContain(split)
      }
      // 分けた形でも、2 度めの scaffold は、何も書かない。check は 0。update は、書き換えない
      const again = runAt(split, ["scaffold"])
      expect(again.code).toBe(0)
      expect(again.out).toMatch(/\[gen\] 0, \[exists\] \d+, \[delete\] 0, \[scaffold\] 0\n$/)
      const c = runAt(split, ["check"])
      expect(c.code).toBe(0)
      expect(c.err).not.toContain("[ERROR]")
      const before = outputsOfSplit(split)
      const u = runAt(split, ["update"])
      expect(u.code).toBe(0)
      expect(outputsOfSplit(split)).toEqual(before)
    })
  }

  it("フォルダの名前を変えても（web、server、contract）、生成物のバイトが変わらない", () => {
    const v: Variant = { imports: "alias", language: "ja" }
    const renamed: Names = { frontend: "web", backend: "server", contract: "contract" }
    const a = setupSplit(v)
    const b = setupSplit(v, renamed)
    generate(a)
    generate(b)
    const x = outputsOfSplit(a)
    const y = outputsOfSplit(b, renamed)
    expect([...y.keys()]).toEqual([...x.keys()])
    for (const [k, text] of x) expect(y.get(k), k).toBe(text)
  })

  it("目次の、読めなかった式の道も、2 つの形で同じ（根を重ねた所から見た道）。check の端末の道は、流したフォルダから", () => {
    const v: Variant = { imports: "alias", language: "ja" }
    const mono = setupMono(v)
    const split = setupSplit(v)
    // どの処理からも、たどれない関数の中の、シーンを作る式
    const lost =
      "  const lost = () => scenario.goals.フロントエンドは返却を表示する()\n  void lost\n"
    const behavior = "src/implementation/shared/behaviors/lending/returnBook.behavior.ts"
    for (const file of [join(mono, behavior), join(split, "frontend", behavior)]) {
      const text = readFileSync(file, "utf8")
        .replace(
          "  return (_actor: Actor, scenario: Scenario<ReturnBookScenes>) => ({",
          "  return (_actor: Actor, scenario: Scenario<ReturnBookScenes>) => {\n" +
            lost +
            "  return {"
        )
        .replace("    }\n  })\n}", "    }\n  }}\n}")
      writeFileSync(file, text)
    }
    generate(mono)
    generate(split)
    const toc = "lending/README.md"
    const a = readFileSync(join(mono, "diagrams", toc), "utf8")
    expect(a).toContain(
      "[../../src/implementation/shared/behaviors/lending/returnBook.behavior.ts](../../src/implementation/shared/behaviors/lending/returnBook.behavior.ts)（どの処理からも、たどれない関数の中）"
    )
    expect(readFileSync(join(split, "usecase-contract", "diagrams", toc), "utf8")).toBe(a)
    // 目次の道を、端末では、流したフォルダから見た、実際の道に戻す（壊して、違いを言わせる）
    const svg = join(split, "usecase-contract", "diagrams", "lending", "returnBook.robustive.svg")
    rmSync(join(split, "usecase-contract", "diagrams", toc))
    writeFileSync(svg, readFileSync(svg, "utf8"))
    const c = runAt(split, ["check"])
    expect(c.out + c.err).not.toContain("usecase-contract/src/")
  })

  it("言う文の道は、流したフォルダから見た道", () => {
    const d = setupSplit({ imports: "alias", language: "ja" })
    const s = runAt(d, ["scaffold"])
    expect(s.code).toBe(0)
    expect(s.out).toContain("[gen]: usecase-contract/scenes.json\n")
    expect(s.out).toContain("frontend/src/implementation/test/frontend-shared/borrowBook.spec.ts")
    expect(s.out).toContain("backend/domain/src/generated/java/")
  })
})

describe("入口の型は、定義の隣（projects.md の 7 節）", () => {
  const v: Variant = { imports: "alias", language: "ja" }
  const contractOf = (d: string): string => join(d, "usecase-contract")
  const usecasesOf = (d: string): string => join(contractOf(d), "src", "domain", "usecases")
  const behaviorsOf = (d: string): string =>
    join(d, "frontend", "src", "implementation", "shared", "behaviors")

  /** 中立の形と Java の生成物（比べる所 → 中身） */
  const contractAndJava = (d: string): Map<string, string> => {
    const out = new Map<string, string>()
    out.set("scenes.json", readFileSync(join(contractOf(d), "scenes.json"), "utf8"))
    for (const [k, val] of filesOf(join(d, "backend"))) out.set(`java/${k}`, val)
    return out
  }

  /** 中立の形を、道具の読み手で、じかに読む（設定の欄は、分けた形の既定の道） */
  const readDirect = (d: string) =>
    readContract({
      root: d,
      projectRoots: [join(d, "frontend"), join(d, "backend"), contractOf(d)],
      tsconfig: join(d, "frontend", "tsconfig.json"),
      requirements: join(usecasesOf(d), "requirements.generated.ts"),
      directive: join(usecasesOf(d), "directive.ts"),
      behaviors: behaviorsOf(d),
      endpoints: usecasesOf(d),
      subjects: subjectListOf({
        actors: { member: "会員", librarian: "司書", scheduler: "タイマー" }
      })
    })

  /** フロントの tsconfig で、型の検査（誤りの文。無ければ空）。root は、tsconfig のあるフォルダ（既定は、分けた形のフロント） */
  const typeErrors = (d: string, root = join(d, "frontend")): string[] => {
    const tsconfig = join(root, "tsconfig.json")
    const parsed = ts.getParsedCommandLineOfConfigFile(tsconfig, undefined, {
      ...ts.sys,
      onUnRecoverableConfigFileDiagnostic: () => undefined
    })
    if (!parsed) throw new Error("cannot read tsconfig")
    // 試験の骨組み（vitest を読み込む）は、作業用のフォルダに vitest が無いので、見ない
    const program = ts.createProgram({
      rootNames: parsed.fileNames.filter((f) => !f.includes("/src/implementation/test/")),
      options: parsed.options
    })
    return ts
      .getPreEmitDiagnostics(program)
      .map(
        (x) => `${x.file?.fileName ?? ""}: ${ts.flattenDiagnosticMessageText(x.messageText, "\n")}`
      )
  }

  it("読み手は、定義の隣のファイルの入口の型を、名前で読む（中立の形の endpoints）", () => {
    const d = setupSplit(v)
    generate(d)
    const contract = JSON.parse(readFileSync(join(contractOf(d), "scenes.json"), "utf8")) as {
      domains: {
        name: string
        usecases: {
          name: string
          endpoints?: {
            typeName: string
            definedAt: { file: string }
            entries: { scene: string; definedAt: { file: string } }[]
          } | null
        }[]
      }[]
    }
    const lending = contract.domains.find((x) => x.name === "lending")
    const borrow = lending?.usecases.find((u) => u.name === "borrowBook")
    expect(borrow?.endpoints?.typeName).toBe("BorrowBookEndpoints")
    expect(borrow?.endpoints?.definedAt.file).toBe(
      "src/domain/usecases/lending/borrowBook.endpoints.ts"
    )
    expect(borrow?.endpoints?.entries.map((e) => [e.scene, e.definedAt.file])).toEqual([
      ["バックエンドは貸し出しを記録する", "src/domain/usecases/lending/borrowBook.endpoints.ts"]
    ])
    // 入口の型の無いユースケースは、今までどおり null
    expect(lending?.usecases.find((u) => u.name === "returnBook")?.endpoints).toBeNull()
    // 移したあとのフロントと約束の根は、型の検査を通る
    expect(typeErrors(d)).toEqual([])
  })

  it("behavior のファイルを全部消しても、中立の形と Java の生成物が、同じバイトで作れる", () => {
    const d = setupSplit(v)
    generate(d)
    const before = contractAndJava(d)
    rmSync(behaviorsOf(d), { recursive: true })
    // 読み手を、じかに: behavior の無いまま、同じ中立の形
    const direct = readDirect(d)
    expect(direct.ok).toBe(true)
    if (direct.ok) expect(serializeContract(direct.contract)).toBe(before.get("scenes.json"))
    // check は、中立の形と Java の古さを言わない（図は、behavior の線を読むので、変わってよい）
    const c = runAt(d, ["check"])
    expect(c.err).not.toContain("neutral contract")
    expect(c.err).not.toContain("the Java layer owned by the tool differs")
    expect(c.out).toContain(
      "[ok]: usecase-contract/scenes.json, the Java layer owned by the tool, and the skeletons\n"
    )
    // scaffold（behavior の雛形を作り直す。雛形は、入口の型を、定義の隣のファイルから読み込む）も、同じバイト
    const s = runAt(d, ["scaffold"])
    expect(s.err).toBe("")
    expect(s.code).toBe(0)
    expect(s.out).toContain("[exists]: usecase-contract/scenes.json\n")
    expect(s.out).toMatch(/\[gen\] 0, \[exists\] \d+, \[delete\] 0, \[scaffold\] 0\n/)
    expect(contractAndJava(d)).toEqual(before)
    expect(
      readFileSync(join(behaviorsOf(d), "lending", "borrowBook.behavior.ts"), "utf8")
    ).toContain(
      'import type { BorrowBookEndpoints } from "@domain/usecases/lending/borrowBook.endpoints"\n'
    )
    // 型の検査は、見ない（作り直した behavior の雛形の依存の形と、手で書いた choreography が、合わないことがある）
  })

  it("WithEndpoints の E が、定義の隣の型と違えば、止まる。同じなら、通る", () => {
    const d = setupSplit(v)
    const behavior = join(behaviorsOf(d), "lending", "borrowBook.behavior.ts")
    const text = readFileSync(behavior, "utf8")
    expect(text).toContain("  BorrowBookEndpoints,\n  typeof BorrowBookScenario.authorizations")
    writeFileSync(
      behavior,
      text.replace(
        "  BorrowBookEndpoints,\n  typeof BorrowBookScenario.authorizations",
        "  { [EB.バックエンドは貸し出しを記録する]: { bookId: number } },\n  typeof BorrowBookScenario.authorizations"
      )
    )
    const s = runAt(d, ["scaffold"])
    expect(s.code).toBe(1)
    expect(s.err).toContain("src/implementation/shared/behaviors/lending/borrowBook.behavior.ts:")
    expect(s.err).toContain(
      ": the entry point types disagree: BorrowBookEndpoints (usecase-contract/src/domain/usecases/lending/borrowBook.endpoints.ts) differs from the entry point type in the return type of createBorrowBookBehavior ("
    )
    expect(existsSync(join(contractOf(d), "scenes.json"))).toBe(false)
    expect(runAt(d, ["check"]).code).toBe(1)
  })

  it("behavior に WithEndpoints があり、定義の隣のファイルが無ければ、止まる", () => {
    const d = setupSplit(v)
    rmSync(join(usecasesOf(d), "lending", "remindOverdueLoans.endpoints.ts"))
    const s = runAt(d, ["scaffold"])
    expect(s.code).toBe(1)
    expect(s.err).toContain(
      ": the entry point types disagree: the return type of createRemindOverdueLoansBehavior has an entry point type, but there is no type RemindOverdueLoansEndpoints in usecase-contract/src/domain/usecases/lending/remindOverdueLoans.endpoints.ts — lending.remindOverdueLoans\n"
    )
  })

  it("behavior に <Usecase>Endpoints を宣言していたら、誤り（移す先のファイルを言う）", () => {
    const d = setupSplit(v)
    const behavior = join(behaviorsOf(d), "lending", "returnBook.behavior.ts")
    writeFileSync(
      behavior,
      readFileSync(behavior, "utf8").replace(
        "export type ReturnBookDependencies",
        "export type ReturnBookEndpoints = Record<never, never>\n\nexport type ReturnBookDependencies"
      )
    )
    const s = runAt(d, ["scaffold"])
    expect(s.code).toBe(1)
    expect(s.err).toMatch(
      /^ {2}src\/implementation\/shared\/behaviors\/lending\/returnBook\.behavior\.ts:\d+: the entry point type ReturnBookEndpoints is declared in the behavior; when the config has projects, write it in the file beside the definition \(usecase-contract\/src\/domain\/usecases\/lending\/returnBook\.endpoints\.ts\) and import it from there — lending\.returnBook$/m
    )
    // 子のフォルダから流せば、移す先の道も、流したフォルダから
    const c = runAt(join(d, "frontend"), ["check", "--config", "../robustive.config.ts"])
    expect(c.code).toBe(1)
    expect(c.err).toContain(
      "(../usecase-contract/src/domain/usecases/lending/returnBook.endpoints.ts)"
    )
  })

  for (const language of ["ja", "en"] as const) {
    it(`language: ${language}: 入口がまだ無い、の知らせは、書く先を、定義の隣のファイルに言い換える`, () => {
      const d = setupSplit({ imports: "alias", language })
      const s = runAt(d, ["scaffold"])
      expect(s.code).toBe(0)
      expect(s.out).toContain(
        "lending\n  └─ returnBook\n        [INFO]: Endpoint Not Defined: write the endpoint definitions (ReturnBookEndpoints) in usecase-contract/src/domain/usecases/lending/returnBook.endpoints.ts, and WithEndpoints in the return type of create…Behavior, then run `robustive scaffold` again.\n                Until then, the classes that check the argument types at the entry points and the entry point methods are not generated.\n"
      )
    })
  }

  /** 入口の候補（主語がバックエンドで、だれかが始められるシーン）のある、新しいユースケース */
  const RENEW = `import { type Authorizations, Scenario, type Scenes, withValues } from "@lib/robustive"
import type { BookId } from "@domain/models/book"
import type { ActorKind } from "@domain/actors"
import type { ResponseDirective } from "@domain/usecases/directive"

/** usecase: 貸し出しを延ばす */
export const RenewLoanScenes = {
  basics: {
    ユーザは貸し出しを延ばす: withValues<{ bookId: BookId }>(),
    バックエンドは延長を記録する: withValues<{ bookId: BookId; days: number }>()
  },
  alternatives: {
    予約がある場合_バックエンドは延長を断る: withValues<{ bookId: BookId }>()
  },
  goals: {
    フロントエンドは延長を表示する: withValues<{ dueOn: string }>()
  }
} satisfies Scenes
export type RenewLoanScenes = typeof RenewLoanScenes

export class RenewLoanScenario extends Scenario<RenewLoanScenes, ResponseDirective> {
  static readonly scenes = RenewLoanScenes
  static readonly authorizations = {
    member: {
      basics: ["ユーザは貸し出しを延ばす", "バックエンドは延長を記録する"],
      alternatives: ["予約がある場合_バックエンドは延長を断る"]
    }
  } satisfies Authorizations<RenewLoanScenes, ActorKind>
}
`

  for (const imports of ["alias", "relative"] as const) {
    it(`imports: ${imports}: scaffold は、入口の型を、定義の隣のファイルに出し（無いときだけ）、behavior は、そこから読み込む`, () => {
      const d = setupSplit({ imports, language: "ja" })
      generate(d)
      writeFileSync(join(usecasesOf(d), "lending", "renewLoan.ts"), RENEW)
      const s = runAt(d, ["scaffold"])
      expect(s.err).toBe("")
      expect(s.code).toBe(0)
      const endpointsFile = join(usecasesOf(d), "lending", "renewLoan.endpoints.ts")
      expect(s.out).toContain(
        "  ├─ renewLoan\n  │     [gen]: usecase-contract/src/domain/usecases/lending/renewLoan.endpoints.ts\n  │     [gen]: frontend/src/implementation/shared/behaviors/lending/renewLoan.behavior.ts\n"
      )
      // 入口の型のファイルの読み込みは、いつも相対の道（約束の根の中で閉じる）
      expect(readFileSync(endpointsFile, "utf8"))
        .toBe(`import type { Endpoints } from "../endpoints"
import { R } from ".."
import type { RenewLoanScenes } from "./renewLoan"

const { basics: EB, alternatives: EA } = R.lending.renewLoan.keys

/** 入口（バックエンドが外から受けるシーンと、来る値の形） */
export type RenewLoanEndpoints = Endpoints<
  RenewLoanScenes,
  Pick<RenewLoanScenes["basics"], typeof EB.バックエンドは延長を記録する> & Pick<RenewLoanScenes["alternatives"], typeof EA.予約がある場合_バックエンドは延長を断る>
>
`)
      const behavior = readFileSync(
        join(behaviorsOf(d), "lending", "renewLoan.behavior.ts"),
        "utf8"
      )
      expect(behavior).toContain(
        imports === "alias"
          ? 'import type { RenewLoanEndpoints } from "@domain/usecases/lending/renewLoan.endpoints"\nimport type { WithEndpoints } from "@shared/endpoints"\n'
          : 'import type { RenewLoanEndpoints } from "../../../../../../usecase-contract/src/domain/usecases/lending/renewLoan.endpoints"\nimport type { WithEndpoints } from "../../endpoints"\n'
      )
      expect(behavior).not.toContain("export type RenewLoanEndpoints")
      expect(behavior).not.toContain("= Endpoints<")
      expect(behavior).toContain(
        "const { basics: EB, alternatives: EA } = R.lending.renewLoan.keys\n\nexport type RenewLoanDependencies = {\n  frontend: { handOverToBackend: HandOverToBackend<RenewLoanScenes, RenewLoanEndpoints> }\n"
      )
      // 中立の形と Java に、入口が出る（入口がまだ無い、の知らせは、言わない）
      const contract = readFileSync(join(contractOf(d), "scenes.json"), "utf8")
      expect(contract).toContain('"typeName": "RenewLoanEndpoints"')
      expect(s.out).not.toContain("(RenewLoanEndpoints)")
      expect(
        existsSync(
          join(
            d,
            "backend/implementation/src/main/java/example/library/implementation/behaviors/lending/RenewLoanBehavior.java"
          )
        )
      ).toBe(true)
      expect(typeErrors(d)).toEqual([])
      // 2 度めは、書き換えない（手で直した入口の型のファイルも、そのまま）
      writeFileSync(endpointsFile, `${readFileSync(endpointsFile, "utf8")}// 手で直した\n`)
      const kept = readFileSync(endpointsFile, "utf8")
      const again = runAt(d, ["scaffold"])
      expect(again.code).toBe(0)
      expect(again.out).toContain(
        "  │     [exists]: usecase-contract/src/domain/usecases/lending/renewLoan.endpoints.ts\n"
      )
      expect(again.out).toMatch(/\[gen\] 0, \[exists\] \d+, \[missing\] 0\n/)
      expect(readFileSync(endpointsFile, "utf8")).toBe(kept)
      expect(runAt(d, ["check"]).code).toBe(0)
    })
  }

  it("入口の候補の無いユースケースには、入口の型のファイルを作らない", () => {
    const d = setupSplit(v)
    generate(d)
    expect(existsSync(join(usecasesOf(d), "lending", "returnBook.endpoints.ts"))).toBe(false)
    expect(existsSync(join(usecasesOf(d), "catalog", "searchBooks.endpoints.ts"))).toBe(false)
  })

  it("projects を書かない形は、入口の型の、定義の隣のファイルを読まない・作らない", () => {
    const d = setupMono(v)
    generate(d)
    expect(
      readdirSync(join(d, "src", "domain", "usecases", "lending")).filter((f) =>
        f.endsWith(".endpoints.ts")
      )
    ).toEqual([])
    // 定義の隣に置いても、読まない（入口の型は、behavior から）
    const before = readFileSync(join(d, "contract", "scenes.json"), "utf8")
    writeFileSync(
      join(d, "src", "domain", "usecases", "lending", "returnBook.endpoints.ts"),
      "export type ReturnBookEndpoints = Record<string, never>\n"
    )
    const s = runAt(d, ["scaffold"])
    expect(s.code).toBe(0)
    expect(readFileSync(join(d, "contract", "scenes.json"), "utf8")).toBe(before)
    expect(s.out).toContain("(ReturnBookEndpoints) in the behavior, and WithEndpoints")
  })

  describe("behavior の雛形の、バックエンドで動くシーン（RunsInBackend。projects.md の 12 節）", () => {
    const renewBehavior = (d: string): string =>
      join(behaviorsOf(d), "lending", "renewLoan.behavior.ts")
    /** 分けた形に、延ばす（renewLoan）を足して、scaffold を流す */
    const withRenew = (language: "ja" | "en"): string => {
      const d = setupSplit({ imports: "alias", language })
      generate(d)
      writeFileSync(join(usecasesOf(d), "lending", "renewLoan.ts"), RENEW)
      const s = runAt(d, ["scaffold"])
      expect(s.err).toBe("")
      expect(s.code).toBe(0)
      return d
    }
    const pendingLinesOf = (text: string): string[] =>
      text.split("\n").filter((l) => l.includes("[pending]: "))

    it("Java で動くシーンと入口のガワは、注釈 1 行と RunsInBackend の印。フロントのシーンは、今までどおり", () => {
      const d = withRenew("ja")
      const behavior = readFileSync(renewBehavior(d), "utf8")
      expect(behavior)
        .toContain(`  return (_actor: Actor, _scenario: Scenario<RenewLoanScenes>) => ({
    endpoints: {
      basics: {
        [EB.バックエンドは延長を記録する]: async () => {
          // バックエンド（Java）で動くシーン。ここには書かない
          throw new Error("RunsInBackend: lending.renewLoan.endpoints.basics.バックエンドは延長を記録する")
        }
      },
      alternatives: {
        [EA.予約がある場合_バックエンドは延長を断る]: async () => {
          // バックエンド（Java）で動くシーン。ここには書かない
          throw new Error("RunsInBackend: lending.renewLoan.endpoints.alternatives.予約がある場合_バックエンドは延長を断る")
        }
      }
    },
    [B.ユーザは貸し出しを延ばす]: () => {
      // 次のシーン:
      //   return frontend.handOverToBackend(scenario.basics.バックエンドは延長を記録する({ … }), scenario)
      throw new Error("NotImplementedYet: lending.renewLoan.basics.ユーザは貸し出しを延ばす")
    },
    [B.バックエンドは延長を記録する]: () => {
      // バックエンド（Java）で動くシーン。ここには書かない
      throw new Error("RunsInBackend: lending.renewLoan.basics.バックエンドは延長を記録する")
    },
    [A.予約がある場合_バックエンドは延長を断る]: () => {
      // バックエンド（Java）で動くシーン。ここには書かない
      throw new Error("RunsInBackend: lending.renewLoan.alternatives.予約がある場合_バックエンドは延長を断る")
    }
  })
}
`)
      // choreography の goals は、今までどおり
      const choreography = readFileSync(
        join(d, "frontend", CHOREOGRAPHIES, "lending", "renewLoan.choreography.ts"),
        "utf8"
      )
      expect(choreography).toContain(
        'throw new Error("NotImplementedYet: lending.renewLoan.goals.フロントエンドは延長を表示する")'
      )
      expect(choreography).not.toContain("RunsInBackend")
      expect(typeErrors(d)).toEqual([])
    })

    it("language: en: 注釈は英語。印の文字は、言葉で変えない", () => {
      const d = withRenew("en")
      const behavior = readFileSync(renewBehavior(d), "utf8")
      expect(behavior).toContain(`    [B.バックエンドは延長を記録する]: () => {
      // Runs in the backend (Java). Do not write it here
      throw new Error("RunsInBackend: lending.renewLoan.basics.バックエンドは延長を記録する")
    },`)
      expect(behavior).toContain(`        [EB.バックエンドは延長を記録する]: async () => {
          // Runs in the backend (Java). Do not write it here
          throw new Error("RunsInBackend: lending.renewLoan.endpoints.basics.バックエンドは延長を記録する")
        }`)
      expect(behavior).not.toContain("バックエンド（Java）で動くシーン")
    })

    it("check は、RunsInBackend を数えない（[pending] にも、--strict にも）。check --project <フロント> の一覧は、フロントの書く所だけ", () => {
      const d = withRenew("ja")
      expect(runAt(d, ["update"]).code).toBe(0)
      const all = runAt(d, ["check"])
      expect(all.code).toBe(0)
      expect(all.out).not.toContain("RunsInBackend")
      const front = runAt(d, ["check", "--project", "frontend"])
      expect(front.code).toBe(0)
      const renew = pendingLinesOf(front.out).filter((l) => l.includes("renewLoan"))
      expect(renew).toEqual([
        "  │     [pending]: basics/ユーザは貸し出しを延ばす (frontend/src/implementation/shared/behaviors/lending/renewLoan.behavior.ts)",
        "  │     [pending]: goals/フロントエンドは延長を表示する (frontend/src/implementation/frontend-shared/choreographies/lending/renewLoan.choreography.ts)"
      ])
      // バックエンドの一覧は、変わらない（Java の骨組みの印）
      const back = runAt(d, ["check", "--project", "backend"])
      expect(
        pendingLinesOf(back.out).filter((l) => l.includes("RenewLoanBehavior.java"))
      ).toHaveLength(4)
      // --strict の数は、[pending] と同じ数（RunsInBackend を数えない）
      const strict = runAt(d, ["check", "--strict"])
      expect(strict.code).toBe(1)
      const count = Number(/\[pending\] (\d+)\n/.exec(all.out)?.[1] ?? "-1")
      expect(strict.err).toContain(`"not written yet" marks (NotImplementedYet) remain (${count})`)
      // 前の雛形（NotImplementedYet が残る behavior のバックエンドのシーン）は、今までどおり [pending]
      const path = renewBehavior(d)
      writeFileSync(
        path,
        readFileSync(path, "utf8").replace(
          '"RunsInBackend: lending.renewLoan.basics.バックエンドは延長を記録する"',
          '"NotImplementedYet: lending.renewLoan.basics.バックエンドは延長を記録する"'
        )
      )
      expect(pendingLinesOf(runAt(d, ["check", "--project", "frontend"]).out)).toContain(
        "  │     [pending]: basics/バックエンドは延長を記録する (frontend/src/implementation/shared/behaviors/lending/renewLoan.behavior.ts)"
      )
    })

    it("フロントが 2 つ以上: check --project <フロント> の一覧に、バックエンドのシーンと入口が出ない", () => {
      const d = setupMulti()
      for (const front of [MULTI.member, MULTI.staff]) {
        rmSync(join(d, front, BEHAVIORS), { recursive: true })
      }
      generate(d)
      for (const front of [MULTI.member, MULTI.staff]) {
        const borrow = readFileSync(
          join(d, front, BEHAVIORS, "lending", "borrowBook.behavior.ts"),
          "utf8"
        )
        expect(borrow).toContain(
          'throw new Error("RunsInBackend: lending.borrowBook.endpoints.basics.バックエンドは貸し出しを記録する")'
        )
        expect(borrow).toContain(
          'throw new Error("RunsInBackend: lending.borrowBook.basics.バックエンドは貸し出しを記録する")'
        )
        const r = runAt(d, ["check", "--project", front])
        expect(r.code).toBe(0)
        const pending = pendingLinesOf(r.out)
        expect(pending.length).toBeGreaterThan(0)
        expect(pending.some((l) => l.includes("entry of"))).toBe(false)
        expect(
          pending.some((l) => /\[pending\]: (basics|alternatives)\/バックエンドは/.test(l))
        ).toBe(false)
      }
    })

    it("アクターのシーンでも、入口の型のファイルに入口を書いてあれば、Java で動く（中立の形と同じ分け方）", () => {
      const d = setupSplit(v)
      generate(d)
      const path = join(behaviorsOf(d), "lending", "remindOverdueLoans.behavior.ts")
      rmSync(path)
      expect(runAt(d, ["scaffold"]).code).toBe(0)
      const behavior = readFileSync(path, "utf8")
      expect(behavior).toContain(`    [B.サービスは延滞を確かめる]: () => {
      // バックエンド（Java）で動くシーン。ここには書かない
      throw new Error("RunsInBackend: lending.remindOverdueLoans.basics.サービスは延滞を確かめる")
    },`)
      expect(behavior).not.toContain("NotImplementedYet")
    })

    it("もうある behavior は書き換えない。足りないガワを言う文も、Java で動くシーンは RunsInBackend の形", () => {
      // 入口でないバックエンドのシーン（入口の鍵 EB の項目は、同じシーンの鍵として読まれるので、入口のシーンは使わない）
      const d = setupSplit(v)
      generate(d)
      const path = join(behaviorsOf(d), "lending", "remindOverdueLoans.behavior.ts")
      rmSync(path)
      expect(runAt(d, ["scaffold"]).code).toBe(0)
      const text = readFileSync(path, "utf8")
      const shell = `
    [B.バックエンドは督促を送る]: () => {
      // バックエンド（Java）で動くシーン。ここには書かない
      throw new Error("RunsInBackend: lending.remindOverdueLoans.basics.バックエンドは督促を送る")
    },`
      expect(text).toContain(shell)
      writeFileSync(path, text.replace(shell, ""))
      const kept = readFileSync(path, "utf8")
      const s = runAt(d, ["scaffold"])
      expect(s.out)
        .toContain(`  │     [exists]: frontend/src/implementation/shared/behaviors/lending/remindOverdueLoans.behavior.ts
  │           [missing]: missing basics (add to behavior):
  │             [B.バックエンドは督促を送る]: () => {
  │               // バックエンド（Java）で動くシーン。ここには書かない
  │               throw new Error("RunsInBackend: lending.remindOverdueLoans.basics.バックエンドは督促を送る")
  │             }
`)
      expect(readFileSync(path, "utf8")).toBe(kept)
    })

    it("projects を書かない形（1 つのフォルダ。バックエンドは Java）も、RunsInBackend。check は数えない。足りないガワの文も同じ形", () => {
      const d = setupMono(v)
      generate(d)
      writeFileSync(join(d, "src", "domain", "usecases", "lending", "renewLoan.ts"), RENEW)
      expect(runAt(d, ["scaffold"]).code).toBe(0)
      const path = join(d, BEHAVIORS, "lending", "renewLoan.behavior.ts")
      const behavior = readFileSync(path, "utf8")
      const shell = `
    [B.バックエンドは延長を記録する]: () => {
      // バックエンド（Java）で動くシーン。ここには書かない
      throw new Error("RunsInBackend: lending.renewLoan.basics.バックエンドは延長を記録する")
    },`
      expect(behavior).toContain(shell)
      expect(behavior).toContain(
        'throw new Error("RunsInBackend: lending.renewLoan.endpoints.basics.バックエンドは延長を記録する")'
      )
      // フロントのシーンは、今までどおり。入口の型は、behavior に書く（定義の隣のファイルは、projects の形だけ）
      expect(behavior).toContain(
        'throw new Error("NotImplementedYet: lending.renewLoan.basics.ユーザは貸し出しを延ばす")'
      )
      expect(behavior).not.toContain("NotImplementedYet: lending.renewLoan.basics.バックエンドは")
      expect(behavior).toContain("export type RenewLoanEndpoints = Endpoints<")
      expect(typeErrors(d, d)).toEqual([])
      // check は、RunsInBackend を数えない。TypeScript の側の [pending] に、バックエンドのシーンが出ない
      expect(runAt(d, ["update"]).code).toBe(0)
      const c = runAt(d, ["check"])
      expect(c.code).toBe(0)
      const renew = pendingLinesOf(c.out).filter((l) => l.includes("renewLoan.behavior.ts"))
      expect(renew).toEqual([
        "  │     [pending]: basics/ユーザは貸し出しを延ばす (src/implementation/shared/behaviors/lending/renewLoan.behavior.ts)"
      ])
      const strict = runAt(d, ["check", "--strict"])
      const count = Number(/\[pending\] (\d+)\n/.exec(c.out)?.[1] ?? "-1")
      expect(strict.err).toContain(`"not written yet" marks (NotImplementedYet) remain (${count})`)
      // もうある behavior は書き換えない。足りないガワの文も、RunsInBackend の形（入口でないバックエンドのシーンで見る。
      // 入口の鍵 EB の項目は、同じシーンの鍵として読まれるため）
      const remind = join(d, BEHAVIORS, "lending", "remindOverdueLoans.behavior.ts")
      rmSync(remind)
      expect(runAt(d, ["scaffold"]).code).toBe(0)
      const remindShell = `
    [B.バックエンドは督促を送る]: () => {
      // バックエンド（Java）で動くシーン。ここには書かない
      throw new Error("RunsInBackend: lending.remindOverdueLoans.basics.バックエンドは督促を送る")
    },`
      const text = readFileSync(remind, "utf8")
      expect(text).toContain(remindShell)
      writeFileSync(remind, text.replace(remindShell, ""))
      const kept = readFileSync(remind, "utf8")
      const s = runAt(d, ["scaffold"])
      expect(s.out)
        .toContain(`[exists]: src/implementation/shared/behaviors/lending/remindOverdueLoans.behavior.ts
  │           [missing]: missing basics (add to behavior):
  │             [B.バックエンドは督促を送る]: () => {
  │               // バックエンド（Java）で動くシーン。ここには書かない
  │               throw new Error("RunsInBackend: lending.remindOverdueLoans.basics.バックエンドは督促を送る")
  │             }
`)
      expect(readFileSync(remind, "utf8")).toBe(kept)
    })
  })
})

describe("子のフォルダから check を流す（projects.md の 6 節）", () => {
  /** 言う文の道（`/` を含む語）を、親から見た道に直す */
  const normalized = (text: string, cwd: string, parent: string): string =>
    text.replace(/(?<![\w./-])((?:\.\.\/)*[\w.@-]+(?:\/[\w.@-]+)+)/g, (p: string) =>
      relative(parent, resolve(cwd, p))
    )

  it("check --config ../robustive.config.ts が、親で流したときと同じ結果（言う文の道のほか）", () => {
    const d = setupSplit({ imports: "alias", language: "ja" })
    generate(d)
    // 1 つ壊す（中立の形の古さ）。親でも子でも、同じに言って 1
    const contract = join(d, "usecase-contract", "scenes.json")
    writeFileSync(contract, readFileSync(contract, "utf8").replace('"lending"', '"lendingX"'))
    const parent = runAt(d, ["check"])
    expect(parent.code).toBe(1)
    for (const child of ["frontend", "backend"]) {
      const cwd = join(d, child)
      const r = runAt(cwd, ["check", "--config", "../robustive.config.ts"])
      expect(r.code).toBe(parent.code)
      expect(normalized(r.out, cwd, d)).toBe(parent.out)
      expect(normalized(r.err, cwd, d)).toBe(parent.err)
    }
    expect(
      runAt(join(d, "frontend"), ["check", "--config", "../robustive.config.ts"]).err
    ).toContain("../usecase-contract/scenes.json")
  })
})

describe("根が無いとき（projects.md の 5 節）", () => {
  const commands: readonly (readonly string[])[] = [
    ["visualize"],
    ["update"],
    ["scaffold"],
    ["check"],
    ["rules", "sync"],
    ["rules", "check"]
  ]
  for (const argv of commands) {
    it(`${argv.join(" ")}: 何も書かずに 1。無い根の全部を、frontend、backend、contract の順に言う`, () => {
      const d = setupSplit({ imports: "alias", language: "ja" })
      rmSync(join(d, "backend"), { recursive: true })
      rmSync(join(d, "usecase-contract"), { recursive: true })
      const before = filesOf(d)
      const r = runAt(d, argv)
      expect(r.code).toBe(1)
      expect(r.out).toBe("")
      expect(r.err).toBe(
        '[ERROR]: the project "backend" is not found (backend); robustive runs with all three projects side by side\n' +
          '[ERROR]: the project "contract" is not found (usecase-contract); robustive runs with all three projects side by side\n'
      )
      expect(filesOf(d)).toEqual(before)
      expect(existsSync(join(d, "backend"))).toBe(false)
      expect(existsSync(join(d, "usecase-contract"))).toBe(false)
    })
  }

  it("道は、流したフォルダから見た道", () => {
    const d = setupSplit({ imports: "alias", language: "ja" })
    rmSync(join(d, "frontend"), { recursive: true })
    mkdirSync(join(d, "x"))
    const r = runAt(join(d, "x"), ["check", "--config", "../robustive.config.ts"])
    expect(r.code).toBe(1)
    expect(r.err).toBe(
      '[ERROR]: the project "frontend" is not found (../frontend); robustive runs with all three projects side by side\n'
    )
  })
})

describe("設定の projects の誤り（projects.md の 2 節）", () => {
  const base = {
    architecture: "client-server",
    code: { backend: "java" }
  }
  const projects = { frontend: "frontend", backend: "backend", contract: "usecase-contract" }
  const fails = (value: unknown, message: string): void => {
    expect(() => validateConfig(value, "c.ts")).toThrow(ConfigError)
    expect(() => validateConfig(value, "c.ts")).toThrow(`c.ts: ${message}`)
  }

  it("書けば、usecases、out、project は省ける", () => {
    expect(() => validateConfig({ ...base, projects }, "c.ts")).not.toThrow()
  })

  it("物でない、知らない鍵、欠け、文字でない値", () => {
    fails(
      { ...base, projects: "frontend" },
      "projects must be an object { frontend, backend, contract }"
    )
    fails({ ...base, projects: { ...projects, admin: "admin" } }, "unknown field: projects.admin")
    fails(
      { ...base, projects: { frontend: "frontend", contract: "c" } },
      "missing required field projects.backend"
    )
    fails(
      { ...base, projects: { ...projects, frontend: ["a", "b"] } },
      "projects.frontend must be a folder (a non-empty string)"
    )
    fails(
      { ...base, projects: { ...projects, contract: "" } },
      "projects.contract must be a folder (a non-empty string)"
    )
  })

  it("絶対の道、設定のフォルダの外へ出る道", () => {
    fails(
      { ...base, projects: { ...projects, backend: "/srv/backend" } },
      "projects.backend (/srv/backend) must be a relative path from the folder of the config file"
    )
    fails(
      { ...base, projects: { ...projects, backend: "../backend" } },
      "projects.backend (../backend) goes outside the folder of the config file"
    )
    fails(
      { ...base, projects: { ...projects, backend: "a/../../backend" } },
      "projects.backend (a/../../backend) goes outside the folder of the config file"
    )
    // 中で戻るだけなら、よい
    expect(() =>
      validateConfig({ ...base, projects: { ...projects, backend: "a/../server" } }, "c.ts")
    ).not.toThrow()
  })

  it("同じ道、片方がもう片方の中にある道", () => {
    fails(
      { ...base, projects: { ...projects, backend: "./frontend/" } },
      "projects.frontend (frontend) and projects.backend (./frontend/) are the same folder"
    )
    fails(
      { ...base, projects: { ...projects, contract: "frontend/contract" } },
      "projects.contract (frontend/contract) is inside projects.frontend (frontend)"
    )
    fails(
      { ...base, projects: { ...projects, frontend: "." } },
      "projects.backend (backend) is inside projects.frontend (.)"
    )
    // 名前の頭が同じだけなら、中ではない
    expect(() =>
      validateConfig({ ...base, projects: { ...projects, backend: "frontend-api" } }, "c.ts")
    ).not.toThrow()
  })

  it("code.backend が java でない", () => {
    fails({ projects, usecases: "u", out: "o" }, 'projects needs code.backend "java"')
    fails(
      { projects, usecases: "u", out: "o", code: { backend: "typescript" } },
      'projects needs code.backend "java"'
    )
  })

  it("書かなければ、usecases と out は、今までどおり必須", () => {
    fails({ out: "o" }, "missing required field usecases")
    fails({ usecases: "u" }, "missing required field out")
  })
})

describe("既定の道（projects.md の 3 節）", () => {
  const config = validateConfig(
    {
      projects: { frontend: "./web/", backend: "server", contract: "contract" },
      architecture: "client-server",
      code: { backend: "java", tests: { frontend: false }, java: { basePackage: "app" } }
    },
    "c.ts"
  )

  it("省いた欄は、それぞれの根から決まる", () => {
    const e = expandProjects(config)
    expect(e.usecases).toBe("contract/src/domain/usecases")
    expect(e.source).toEqual(["web/src"])
    expect(e.project).toBe("web/tsconfig.json")
    expect(e.out).toBe("contract/diagrams")
    expect(e.code?.behaviors).toBe("web/src/implementation/shared/behaviors")
    expect(e.code?.frontendChoreographies).toBe(
      "web/src/implementation/frontend-shared/choreographies"
    )
    expect(e.code?.tests).toEqual({
      frontend: false,
      backend: "web/src/implementation/test/backend",
      behavior: "web/src/implementation/test/behavior",
      scenarioSupport: "web/src/implementation/test/support/scenario.ts"
    })
    expect(e.code?.definitions).toEqual({ directive: "contract/src/domain/usecases/directive.ts" })
    expect(e.code?.java).toEqual({
      basePackage: "app",
      contract: "contract/scenes.json",
      domainGenerated: "server/domain/src/generated/java",
      domainMain: "server/domain/src/main/java",
      implementationGenerated: "server/implementation/src/generated/java",
      implementationMain: "server/implementation/src/main/java",
      implementationTest: "server/implementation/src/test/java"
    })
  })

  it("書いた欄は、設定のフォルダから見た道のまま（根を、頭に足さない）", () => {
    const e = expandProjects({
      ...config,
      out: "docs/diagrams",
      source: ["web/src/implementation"],
      code: { ...config.code, behaviors: "web/b", java: { contract: "contract/api/scenes.json" } }
    })
    expect(e.out).toBe("docs/diagrams")
    expect(e.source).toEqual(["web/src/implementation"])
    expect(e.code?.behaviors).toBe("web/b")
    expect(e.code?.java?.contract).toBe("contract/api/scenes.json")
  })

  it("projects を書かない設定は、そのまま", () => {
    const plain = { usecases: "u", out: "o" }
    expect(expandProjects(plain)).toBe(plain)
  })
})

describe("フロントのプロジェクトが 2 つ以上（projects.md の 8 節）", () => {
  const v: Variant = { imports: "alias", language: "ja" }

  /** 中立の形、Java、ユースケースの登録の表（フロントの数に依らず、1 つのもの） */
  const sharedOutputs = (d: string, names: { backend: string; contract: string }) => {
    const out = new Map<string, string>()
    out.set("scenes.json", readFileSync(join(d, names.contract, "scenes.json"), "utf8"))
    out.set(
      "requirements",
      readFileSync(
        join(d, names.contract, "src", "domain", "usecases", "requirements.generated.ts"),
        "utf8"
      )
    )
    for (const [k, val] of filesOf(join(d, names.backend))) out.set(`java/${k}`, val)
    return out
  }

  /** 図のフォルダの、全部のファイル */
  const diagramsOf = (d: string, contract = MULTI.contract) =>
    filesOf(join(d, contract, "diagrams"))

  describe("設定の誤り（2）", () => {
    const base = { architecture: "client-server", code: { backend: "java" } }
    const two = { "user-frontend": ["user"], "admin-frontend": ["admin"] }
    const projects = (frontend: unknown, rest: Record<string, unknown> = {}) => ({
      ...base,
      ...rest,
      projects: { frontend, backend: "backend", contract: "usecase-contract" }
    })
    const fails = (value: unknown, message: string): void => {
      expect(() => validateConfig(value, "c.ts")).toThrow(ConfigError)
      expect(() => validateConfig(value, "c.ts")).toThrow(`c.ts: ${message}`)
    }

    it("2 つの物、1 つの物は、通る", () => {
      expect(() => validateConfig(projects(two), "c.ts")).not.toThrow()
      expect(() => validateConfig(projects({ frontend: ["member"] }), "c.ts")).not.toThrow()
      // 同じ種別を、2 つのフロントに並べてよい
      expect(() =>
        validateConfig(projects({ a: ["nobody", "user"], b: ["nobody", "admin"] }), "c.ts")
      ).not.toThrow()
    })

    it("空の物、空の並び、文字でない種別", () => {
      fails(projects({}), "projects.frontend is empty (write at least one frontend)")
      fails(
        projects({ a: [] }),
        'projects.frontend["a"] must be a non-empty list of actor kinds (an array of strings)'
      )
      fails(
        projects({ a: "user" }),
        'projects.frontend["a"] must be a non-empty list of actor kinds (an array of strings)'
      )
      fails(
        projects({ a: ["user", 1] }),
        'projects.frontend["a"] must be a list of actor kinds (non-empty strings)'
      )
      fails(
        projects({ a: [""] }),
        'projects.frontend["a"] must be a list of actor kinds (non-empty strings)'
      )
    })

    it("根の道の誤り（2 節と同じ決まり）。フロントどうしも、同じ道・入れ子は、誤り", () => {
      fails(
        projects({ "/srv/a": ["user"] }),
        'projects.frontend["/srv/a"] (/srv/a) must be a relative path from the folder of the config file'
      )
      fails(
        projects({ "../a": ["user"] }),
        'projects.frontend["../a"] (../a) goes outside the folder of the config file'
      )
      fails(
        projects({ a: ["user"], "./a/": ["admin"] }),
        'projects.frontend["a"] (a) and projects.frontend["./a/"] (./a/) are the same folder'
      )
      fails(
        projects({ a: ["user"], "a/admin": ["admin"] }),
        'projects.frontend["a/admin"] (a/admin) is inside projects.frontend["a"] (a)'
      )
      fails(
        projects({ "backend/web": ["user"], b: ["admin"] }),
        'projects.frontend["backend/web"] (backend/web) is inside projects.backend (backend)'
      )
    })

    it("根の終わりのフォルダの名前: ほかのフロントと同じ、名前の決まりに合わない、バックエンドと同じ", () => {
      fails(
        projects({ "apps/web": ["user"], "admin/web": ["admin"] }),
        'projects.frontend["apps/web"] and projects.frontend["admin/web"] end with the same folder name web (the diagram folders would collide)'
      )
      fails(
        projects({ User: ["user"], admin: ["admin"] }),
        'the folder name User of projects.frontend["User"] does not match the form of a frontend name (starts with a lowercase letter; only lowercase letters, digits and -)'
      )
      fails(projects({ web_user: ["user"], admin: ["admin"] }), "the folder name web_user of")
      fails(
        projects({ "apps/backend": ["user"], admin: ["admin"] }),
        'projects.frontend["apps/backend"] and projects.backend end with the same folder name backend (the diagram folders would collide)'
      )
      // フロントが 1 つなら、図のフォルダを分けないので、名前の決まりは見ない
      expect(() => validateConfig(projects({ Web_App: ["user"] }), "c.ts")).not.toThrow()
    })

    it("フロントが 2 つ以上のとき、フロントごとの欄（source、project、code.behaviors、code.frontendChoreographies、code.tests、environments）を書いたら誤り", () => {
      const tail =
        "cannot be written when projects.frontend has two or more frontends (each frontend uses the default paths under its root)"
      fails(projects(two, { source: ["x"] }), `source ${tail}`)
      fails(projects(two, { project: "x/tsconfig.json" }), `project ${tail}`)
      fails(projects(two, { environments: { web: {} } }), `environments ${tail}`)
      for (const key of ["behaviors", "frontendChoreographies"]) {
        fails(projects(two, { code: { backend: "java", [key]: "x" } }), `code.${key} ${tail}`)
      }
      fails(projects(two, { code: { backend: "java", tests: "beside" } }), `code.tests ${tail}`)
      // フロントが 1 つなら、書ける
      expect(() =>
        validateConfig(projects({ web: ["user"] }, { source: ["web/src"] }), "c.ts")
      ).not.toThrow()
    })
  })

  describe("scaffold", () => {
    it("両方が始めるユースケースは両方に、片方だけは片方に、どのフロントも始めないものは TypeScript の雛形なし。中立の形・Java・ユースケースの登録の表は、フロントが 1 つの形と 1 バイトも違わない", () => {
      const d = setupMulti()
      const s = runAt(d, ["scaffold"])
      expect(s.err).toBe("")
      expect(s.code).toBe(0)
      const has = (front: string, rel: string): boolean => existsSync(join(d, front, rel))
      for (const front of [MULTI.member, MULTI.staff]) {
        expect(has(front, `${BEHAVIORS}/catalog/searchBooks.behavior.ts`)).toBe(true)
        expect(has(front, `${BEHAVIORS}/lending/borrowBook.behavior.ts`)).toBe(true)
        expect(has(front, `${CHOREOGRAPHIES}/lending/borrowBook.choreography.ts`)).toBe(true)
        expect(has(front, "src/implementation/test/frontend-shared/borrowBook.spec.ts")).toBe(true)
        // どのフロントも始めない（タイマーだけ）
        expect(has(front, `${BEHAVIORS}/lending/remindOverdueLoans.behavior.ts`)).toBe(false)
        expect(has(front, `${CHOREOGRAPHIES}/lending/remindOverdueLoans.choreography.ts`)).toBe(
          false
        )
        expect(
          has(front, "src/implementation/test/frontend-shared/remindOverdueLoans.spec.ts")
        ).toBe(false)
      }
      // 片方だけ（会員）
      expect(has(MULTI.member, `${CHOREOGRAPHIES}/lending/returnBook.choreography.ts`)).toBe(true)
      expect(has(MULTI.member, "src/implementation/test/frontend-shared/returnBook.spec.ts")).toBe(
        true
      )
      expect(has(MULTI.staff, `${BEHAVIORS}/lending/returnBook.behavior.ts`)).toBe(false)
      expect(has(MULTI.staff, `${CHOREOGRAPHIES}/lending/returnBook.choreography.ts`)).toBe(false)
      expect(has(MULTI.staff, "src/implementation/test/frontend-shared/returnBook.spec.ts")).toBe(
        false
      )
      // フロントの choreography の登録の表は、フロントごとに、そのフロントのユースケースだけ
      const memberTable = readFileSync(join(d, MULTI.member, TABLE), "utf8")
      const staffTable = readFileSync(join(d, MULTI.staff, TABLE), "utf8")
      expect(memberTable).toContain("returnBook: createFrontendReturnBookChoreography(context)")
      expect(memberTable).toContain("borrowBook: createFrontendBorrowBookChoreography(context)")
      expect(memberTable).not.toContain("remindOverdueLoans")
      expect(staffTable).toContain("borrowBook: createFrontendBorrowBookChoreography(context)")
      expect(staffTable).not.toContain("returnBook")
      expect(staffTable).not.toContain("remindOverdueLoans")
      // 言う文: 2 つのフロントの道が並ぶ
      expect(s.out).toContain(
        `[gen]: ${MULTI.member}/src/implementation/test/frontend-shared/borrowBook.spec.ts`
      )
      expect(s.out).toContain(
        `[gen]: ${MULTI.staff}/src/implementation/test/frontend-shared/borrowBook.spec.ts`
      )
      expect(s.out).toContain(`[gen]: ${MULTI.staff}/${TABLE}\n`)
      // Java の側と中立の形は、全部のユースケース。フロントが 1 つの形（同じ定義）と 1 バイトも違わない
      const single = setupSplit(v)
      memberOnlyReturn(join(single, "usecase-contract"))
      expect(runAt(single, ["scaffold"]).code).toBe(0)
      const a = sharedOutputs(single, NAMES)
      const b = sharedOutputs(d, MULTI)
      expect([...b.keys()]).toEqual([...a.keys()])
      for (const [k, text] of a) expect(b.get(k), k).toBe(text)
      expect(a.get("scenes.json")).toContain('"remindOverdueLoans"')
      // 2 度めは、何も作らない。もうあるファイルは、書き換えない
      const behavior = join(d, MULTI.staff, BEHAVIORS, "lending", "borrowBook.behavior.ts")
      writeFileSync(behavior, `${readFileSync(behavior, "utf8")}// 手で書いた\n`)
      const before = filesOf(d)
      const again = runAt(d, ["scaffold"])
      expect(again.code).toBe(0)
      expect(again.out).toMatch(/\[gen\] 0, \[exists\] \d+, \[missing\] 0\n/)
      expect(again.out).toMatch(/\[gen\] 0, \[exists\] \d+, \[delete\] 0, \[scaffold\] 0\n$/)
      expect(filesOf(d)).toEqual(before)
    })

    it("両方が始める新しいユースケース: 入口の型のファイルは 1 つ、behavior などは 2 つのフロントに", () => {
      const d = setupMulti()
      generate(d)
      const usecases = join(d, MULTI.contract, "src", "domain", "usecases")
      const borrow = readFileSync(join(usecases, "lending", "borrowBook.ts"), "utf8")
      writeFileSync(
        join(usecases, "lending", "lendBook.ts"),
        borrow
          .replaceAll("BorrowBook", "LendBook")
          .replace("usecase: 本を借りる", "usecase: 本を貸す")
      )
      const s = runAt(d, ["scaffold"])
      expect(s.code).toBe(0)
      const gen = s.out.split("\n").filter((l) => l.includes("[gen]: ") && l.includes("lendBook"))
      expect(gen).toEqual([
        `  │     [gen]: ${MULTI.contract}/src/domain/usecases/lending/lendBook.endpoints.ts`,
        `  │     [gen]: ${MULTI.member}/${BEHAVIORS}/lending/lendBook.behavior.ts`,
        `  │     [gen]: ${MULTI.member}/${CHOREOGRAPHIES}/lending/lendBook.choreography.ts`,
        `  │     [gen]: ${MULTI.member}/src/implementation/test/frontend-shared/lendBook.spec.ts`,
        `  │     [gen]: ${MULTI.staff}/${BEHAVIORS}/lending/lendBook.behavior.ts`,
        `  │     [gen]: ${MULTI.staff}/${CHOREOGRAPHIES}/lending/lendBook.choreography.ts`,
        `  │     [gen]: ${MULTI.staff}/src/implementation/test/frontend-shared/lendBook.spec.ts`
      ])
      expect(existsSync(join(d, MULTI.member, "src", "domain"))).toBe(false)
      expect(runAt(d, ["check"]).code).toBe(0)
    })

    it("設定の表にも、どの定義の authorizations にも無い種別を書いたら、scaffold と check が、名指しで言って 1", () => {
      const d = setupMulti(
        MULTI,
        `{ "${MULTI.member}": ["member", "memberGuest"], "${MULTI.staff}": ["librarian"] }`
      )
      const line =
        '[ERROR]: robustive.config.ts: projects.frontend["member-frontend"]: the actor kind memberGuest is neither in subjects.actors of the configuration nor in any static authorizations of the definitions\n'
      const s = runAt(d, ["scaffold"])
      expect(s.code).toBe(1)
      expect(s.err).toBe(line)
      runAt(d, ["visualize"])
      const c = runAt(d, ["check"])
      expect(c.code).toBe(1)
      expect(c.err).toContain(line)
    })

    /** 設定の subjects.actors の表に、種別を足す */
    const addActorKind = (d: string, kind: string, name: string): void => {
      const config = join(d, "robustive.config.ts")
      writeFileSync(
        config,
        readFileSync(config, "utf8").replace(
          'scheduler: "タイマー" }',
          `scheduler: "タイマー", ${kind}: "${name}" }`
        )
      )
    }

    it("設定の表にある種別は、どの定義の authorizations に無くても、よい（scaffold と check が 0）", () => {
      const d = setupMulti(
        MULTI,
        `{ "${MULTI.member}": ["member", "memberGuest"], "${MULTI.staff}": ["librarian"] }`
      )
      addActorKind(d, "memberGuest", "会員の客")
      generate(d)
      const c = runAt(d, ["check"])
      expect(c.err).not.toContain("memberGuest")
      expect(c.code).toBe(0)
    })

    for (const empty of ["librarian: {}", "librarian: { basics: [] }"]) {
      it(`空の並び（${empty}）は、書かないのと同じ: そのフロントに、雛形も図も登録の表の行も作らない`, () => {
        const d = setupMulti()
        const path = join(
          d,
          MULTI.contract,
          "src",
          "domain",
          "usecases",
          "lending",
          "returnBook.ts"
        )
        writeFileSync(
          path,
          readFileSync(path, "utf8").replace(
            'member: { basics: ["ユーザは本を返す"] }',
            `member: { basics: ["ユーザは本を返す"] },\n    ${empty}`
          )
        )
        expect(readFileSync(path, "utf8")).toContain(empty)
        generate(d)
        const has = (rel: string): boolean => existsSync(join(d, MULTI.staff, rel))
        expect(has(`${BEHAVIORS}/lending/returnBook.behavior.ts`)).toBe(false)
        expect(has(`${CHOREOGRAPHIES}/lending/returnBook.choreography.ts`)).toBe(false)
        expect(readFileSync(join(d, MULTI.staff, TABLE), "utf8")).not.toContain("returnBook")
        const files = [...diagramsOf(d).keys()].filter((k) => k.includes("returnBook"))
        expect(files).toEqual(["member-frontend/lending/returnBook.robustive.svg"])
        expect(runAt(d, ["check"]).code).toBe(0)
      })
    }

    it("自分のユースケースをまだ持たないフロント: 雛形を作らず、登録の表は空の形。check --project <フロント> --strict は 0", () => {
      const d = setupMulti(
        MULTI,
        `{ "${MULTI.member}": ["member", "librarian"], "${MULTI.staff}": ["staffGuest"] }`
      )
      addActorKind(d, "staffGuest", "司書の客")
      rmSync(join(d, MULTI.staff, BEHAVIORS), { recursive: true })
      rmSync(join(d, MULTI.staff, CHOREOGRAPHIES), { recursive: true })
      generate(d)
      expect(existsSync(join(d, MULTI.staff, BEHAVIORS))).toBe(false)
      expect(readFileSync(join(d, MULTI.staff, TABLE), "utf8")).toContain(
        "export function createFrontendChoreographies() {\n  return {}\n}\n"
      )
      expect([...diagramsOf(d).keys()].some((k) => k.startsWith(`${MULTI.staff}/`))).toBe(false)
      expect(runAt(d, ["check"]).code).toBe(0)
      const s = runAt(d, ["check", "--project", MULTI.staff, "--strict"])
      expect(s.err).toBe("")
      expect(s.out).not.toContain("[pending]")
      expect(s.code).toBe(0)
    })
  })

  describe("図と、visualize、update、check", () => {
    it("図は <out>/<フロントの名前>/… に、そのフロントのユースケースだけ。どのフロントも始めないものは <out>/<バックエンドの名前>/…。まとめの目次", () => {
      const d = setupMulti()
      generate(d)
      const files = [...diagramsOf(d).keys()].filter((k) => k.endsWith(".svg"))
      expect(files).toEqual([
        "backend/lending/remindOverdueLoans.robustive.svg",
        "member-frontend/catalog/searchBooks.robustive.svg",
        "member-frontend/lending/borrowBook.robustive.svg",
        "member-frontend/lending/returnBook.robustive.svg",
        "staff-frontend/catalog/searchBooks.robustive.svg",
        "staff-frontend/lending/borrowBook.robustive.svg"
      ])
      expect(diagramsOf(d).get("README.md")).toBe(
        "<!-- robustive: この目次は、visualize と update が作る。手で直さない -->\n# ロバストネス図\n\n" +
          "- [member-frontend](member-frontend/README.md)\n- [staff-frontend](staff-frontend/README.md)\n- [backend](backend/README.md)\n"
      )
      expect(diagramsOf(d).has("member-frontend/README.md")).toBe(true)
      expect(diagramsOf(d).has("backend/README.md")).toBe(true)
    })

    it("図のアクターは、そのフロントの種別と、どのフロントにも並ばない種別。同じユースケースの図は、アクターの所だけ違う", () => {
      const d = setupMulti()
      generate(d)
      const dia = diagramsOf(d)
      const search = (front: string) => dia.get(`${front}/catalog/searchBooks.robustive.svg`) ?? ""
      // nobody は、どのフロントにも並ばない種別（両方に出る）
      expect(search(MULTI.member)).toContain('"label":"nobody / 会員"')
      expect(search(MULTI.member)).not.toContain("司書")
      expect(search(MULTI.staff)).toContain('"label":"nobody / 司書"')
      expect(search(MULTI.staff)).not.toContain("会員")
      // アクターの所（id、名前）を入れ替えると、同じ図
      const normalized = (text: string, kind: string, name: string) =>
        text.replaceAll(kind, "<kind>").replaceAll(name, "<name>")
      for (const usecase of ["catalog/searchBooks", "lending/borrowBook"]) {
        const a = dia.get(`${MULTI.member}/${usecase}.robustive.svg`) ?? ""
        const b = dia.get(`${MULTI.staff}/${usecase}.robustive.svg`) ?? ""
        expect(a).not.toBe(b)
        expect(normalized(a, "member", "会員")).toBe(normalized(b, "librarian", "司書"))
      }
      // どのフロントも始めないユースケースの図は、タイマー
      expect(dia.get("backend/lending/remindOverdueLoans.robustive.svg")).toContain(
        '"label":"タイマー"'
      )
    })

    it("check、visualize、update は、フロントごとの見出しを出す。--env で 1 つだけ。check は 0", () => {
      const d = setupMulti()
      generate(d)
      const headings = (text: string) => text.split("\n").filter((l) => l.startsWith("# "))
      const expected = [
        "# frontend: member-frontend",
        "# frontend: staff-frontend",
        "# backend: backend"
      ]
      const c = runAt(d, ["check"])
      expect(c.code).toBe(0)
      expect(c.err).not.toContain("[ERROR]")
      expect(headings(c.out).filter((h) => !h.startsWith("# backend: Java"))).toEqual(
        expected.concat([])
      )
      const u = runAt(d, ["update"])
      expect(u.code).toBe(0)
      expect(headings(u.out)).toEqual(expected)
      const before = diagramsOf(d)
      rmSync(join(d, MULTI.contract, "diagrams", MULTI.staff), { recursive: true })
      const one = runAt(d, ["visualize", "--env", MULTI.staff])
      expect(one.code).toBe(0)
      expect(headings(one.out)).toEqual(["# frontend: staff-frontend"])
      expect(diagramsOf(d)).toEqual(before)
      const c1 = runAt(d, ["check", "--env", "backend"])
      expect(c1.code).toBe(0)
      expect(headings(c1.out)[0]).toBe("# backend: backend")
      const bad = runAt(d, ["check", "--env", "web"])
      expect(bad.code).toBe(2)
      expect(bad.err).toContain(
        "web in --env is not among the frontends and the backend in robustive.config.ts (member-frontend, staff-frontend, backend)"
      )
    })

    it("子のフォルダ（どのフロントからでも）から check --config ../robustive.config.ts", () => {
      const d = setupMulti()
      generate(d)
      for (const child of [MULTI.member, MULTI.staff, MULTI.backend]) {
        const r = runAt(join(d, child), ["check", "--config", "../robustive.config.ts"])
        expect(r.code, child).toBe(0)
        expect(r.out).toContain("# frontend: staff-frontend")
      }
    })

    it("フロントが 1 つの物は、種別で絞ることのほかは、文字 1 つと同じ出力（図のフォルダを分けない）", () => {
      const plain = setupSplit(v)
      const one = setupSplit(v)
      const config = join(one, "robustive.config.ts")
      writeFileSync(
        config,
        readFileSync(config, "utf8").replace(
          'frontend: "frontend"',
          'frontend: { frontend: ["member", "librarian"] }'
        )
      )
      generate(plain)
      generate(one)
      const a = outputsOfSplit(plain)
      const b = outputsOfSplit(one)
      // 種別で絞る: どのフロントも始めないユースケース（タイマーだけ）の TypeScript の雛形と、表の行が無い
      const timer = (k: string) =>
        k.includes("remindOverdueLoans") && (k.includes(".choreography.") || k.includes("/test/"))
      const table = `src/${TABLE.slice("src/".length)}`
      expect([...a.keys()].filter(timer)).not.toEqual([])
      expect([...b.keys()].filter(timer)).toEqual([])
      expect(a.get(table)).toContain("remindOverdueLoans")
      expect(b.get(table)).not.toContain("remindOverdueLoans")
      for (const [k, text] of a) {
        if (timer(k) || k === table) continue
        expect(b.get(k), k).toBe(text)
      }
      expect([...b.keys()].some((k) => k.startsWith("diagrams/frontend/"))).toBe(false)
      expect(runAt(one, ["check"]).out).not.toContain("# frontend:")
    })

    it("フォルダの名前を変えても、中立の形と Java は変わらない。図は、フォルダの名前のほかは同じ", () => {
      const renamed: MultiNames = {
        member: "patron",
        staff: "desk",
        backend: "server",
        contract: "contract"
      }
      const a = setupMulti()
      const b = setupMulti(renamed)
      generate(a)
      generate(b)
      const x = sharedOutputs(a, MULTI)
      const y = sharedOutputs(b, renamed)
      expect([...y.keys()]).toEqual([...x.keys()])
      for (const [k, text] of x) expect(y.get(k), k).toBe(text)
      const rename = (k: string) =>
        k
          .replace(/^patron\//, "member-frontend/")
          .replace(/^desk\//, "staff-frontend/")
          .replace(/^server\//, "backend/")
      const da = diagramsOf(a)
      const db = new Map([...diagramsOf(b, "contract")].map(([k, t]) => [rename(k), t]))
      expect([...db.keys()].sort()).toEqual([...da.keys()].sort())
      for (const [k, text] of da) {
        if (k === "README.md") continue
        expect(db.get(k), k).toBe(text)
      }
    })
  })

  describe("入口の型の確かめと、根が無いとき", () => {
    it("入口の型の確かめは、behavior のある全部のフロントで（片方の E が違えば止まる。どのフロントのファイルかが分かる）", () => {
      const d = setupMulti()
      generate(d)
      const behavior = join(d, MULTI.staff, BEHAVIORS, "lending", "borrowBook.behavior.ts")
      const text = readFileSync(behavior, "utf8")
      expect(text).toContain("  BorrowBookEndpoints,\n")
      writeFileSync(
        behavior,
        text.replace(
          "  BorrowBookEndpoints,\n",
          "  { [B.バックエンドは貸し出しを記録する]: { bookId: number } },\n"
        )
      )
      const c = runAt(d, ["check"])
      expect(c.code).toBe(1)
      expect(c.err).toMatch(
        /\n {2}staff-frontend\/src\/implementation\/shared\/behaviors\/lending\/borrowBook\.behavior\.ts:\d+: the entry point types disagree: BorrowBookEndpoints \(usecase-contract\/src\/domain\/usecases\/lending\/borrowBook\.endpoints\.ts\) differs/
      )
      expect(c.err).not.toContain("member-frontend/src/implementation/shared/behaviors")
      const before = readFileSync(join(d, MULTI.contract, "scenes.json"), "utf8")
      const s = runAt(d, ["scaffold"])
      expect(s.code).toBe(1)
      expect(readFileSync(join(d, MULTI.contract, "scenes.json"), "utf8")).toBe(before)
    })

    it("フロントの 1 つが無ければ、名指しで 1（何も書かない）", () => {
      const d = setupMulti()
      rmSync(join(d, MULTI.staff), { recursive: true })
      rmSync(join(d, MULTI.backend), { recursive: true })
      const before = filesOf(d)
      for (const argv of [["check"], ["scaffold"], ["visualize"]]) {
        const r = runAt(d, argv)
        expect(r.code).toBe(1)
        expect(r.out).toBe("")
        expect(r.err).toBe(
          '[ERROR]: the project "frontend: staff-frontend" is not found (staff-frontend); robustive runs with all the projects side by side\n' +
            '[ERROR]: the project "backend" is not found (backend); robustive runs with all the projects side by side\n'
        )
      }
      expect(filesOf(d)).toEqual(before)
    })
  })
})
