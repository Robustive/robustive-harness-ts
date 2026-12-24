import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync
} from "node:fs"
import { tmpdir } from "node:os"
import { join, relative, resolve } from "node:path"
import ts from "typescript"
import { afterAll, describe, expect, it } from "vitest"
import { run, type Io } from "../src/command.js"
import { serializeContract } from "../src/core/contract/format.js"
import { subjectListOf } from "../src/core/sceneName.js"
import { ConfigError, expandProjects, validateConfig } from "../src/read/config.js"
import { readContract } from "../src/read/contract/read.js"
import { linkTool, ROOT } from "./helpers.js"

/**
 * プロジェクトを分けた形（設定の projects。SPEC 8.11 節、docs/specifications/projects.md）。見本のアプリ（examples/app-java）を、
 * 作業用のフォルダに、1 つのフォルダの形と、親に設定を置いて 3 つのプロジェクトを並べる形の、2 通りに写して流す
 */

const EXAMPLE = join(ROOT, "examples", "app-java")

const dir = realpathSync(mkdtempSync(join(tmpdir(), "robustive-projects-")))
afterAll(() => rmSync(dir, { recursive: true, force: true }))
let count = 0

/** 写すときに除くもの（道具が作るもの。scaffold と visualize が、空から作り直す） */
const GENERATED: readonly string[] = [
  "contract",
  "diagrams",
  "java/domain/src/generated",
  "java/implementation/src/generated",
  "java/implementation/src/test",
  "src/domain/usecases/requirements.generated.ts",
  "src/implementation/frontend-shared/choreographies.generated.ts",
  "src/implementation/test",
  "src/implementation/frontend-shared/choreographies/lending/remindOverdueLoans.choreography.ts",
  "robustive.config.ts"
]

const skip = (rel: string): boolean => GENERATED.some((g) => rel === g || rel.startsWith(`${g}/`))

interface Variant {
  readonly imports: "alias" | "relative"
  readonly language: "ja" | "en"
}

/** 設定の、ほかの欄（2 つの形で同じ） */
const commonFields = (v: Variant): string => `  architecture: "client-server",
  language: "${v.language}",
  subjects: { actors: { member: "会員", librarian: "司書", scheduler: "タイマー" } },`

/** 1 つのフォルダの形（projects を書かない。Java は既定の java/…） */
function setupMono(v: Variant): string {
  const d = join(dir, `mono${++count}`)
  cpSync(EXAMPLE, d, { recursive: true, filter: (src) => !skip(relative(EXAMPLE, src)) })
  linkTool(d)
  writeFileSync(
    join(d, "robustive.config.ts"),
    `import { defineConfig } from "@robustive/robustive-harness-ts"

export default defineConfig({
  usecases: "src/domain/usecases",
  source: ["src"],
  project: "tsconfig.json",
  out: "diagrams",
${commonFields(v)}
  code: { backend: "java", java: { basePackage: "example.library" }, imports: "${v.imports}" }
})
`
  )
  return d
}

interface Names {
  readonly frontend: string
  readonly backend: string
  readonly contract: string
}

const NAMES: Names = { frontend: "frontend", backend: "backend", contract: "usecase-contract" }

/**
 * 約束の根の土台 `<usecases>/endpoints.ts`（入口の表の形を確かめる型 `Endpoints`。プロダクトのファイル。projects.md の 7 節）。
 * 中身は、init の土台 `shared/endpoints.ts` の `Endpoints` の型と同じ。約束の根の中のファイルだけを読み込む
 */
const ENDPOINTS_BASE = `import type { Scenes } from "@lib/robustive"

/** 入口になれるコース */
export type EntryCourse = "basics" | "alternatives"

/** コース C のシーンの名前（シーンの無いコース \`empty\` には、名前が無い） */
type SceneNamesIn<Z extends Scenes, C extends EntryCourse> = string extends keyof Z[C]
  ? never
  : Extract<keyof Z[C], string>

/** 入口になれる名前（basics と alternatives のシーンの名前） */
export type EntryNames<Z extends Scenes> =
  | SceneNamesIn<Z, "basics">
  | SceneNamesIn<Z, "alternatives">

/** 入口の型（入口のシーンの名前 → 外から来る値の形） */
export type Endpoints<
  Z extends Scenes,
  E extends { [K in keyof E]: K extends EntryNames<Z> ? object : never }
> = E
`

/** 見本の、入口の型を behavior に書いた behavior（定義の隣へ移すもの。道は、フロントの根から） */
const MOVED_BEHAVIORS: readonly string[] = [
  "src/implementation/shared/behaviors/lending/borrowBook.behavior.ts",
  "src/implementation/shared/behaviors/lending/remindOverdueLoans.behavior.ts"
]

/** 移すときに、書き換える・足すファイル（比べる所の道。2 つの形で、中身が違ってよいもの） */
const MOVED_FILES: readonly string[] = [
  ...MOVED_BEHAVIORS,
  "src/implementation/shared/endpoints.ts",
  "src/domain/usecases/endpoints.ts",
  "src/domain/usecases/lending/borrowBook.endpoints.ts",
  "src/domain/usecases/lending/remindOverdueLoans.endpoints.ts"
]

/**
 * behavior の文から、入口の型（`export type <Usecase>Endpoints = …`。頭の注釈ごと）を切り出し、定義の隣のファイルの文を作る
 * （projects.md の 7 節。今あるプロダクトを分けるときの手順の形）。behavior は、入口の型を、そのファイルから読み込む
 */
function moveEndpointsOut(
  behavior: string,
  domain: string,
  usecase: string
): { behavior: string; endpoints: string } {
  const stem = usecase.charAt(0).toUpperCase() + usecase.slice(1)
  const lines = behavior.split("\n")
  const start = lines.findIndex((l) => l.startsWith(`export type ${stem}Endpoints = `))
  if (start < 0) throw new Error(`no ${stem}Endpoints`)
  let head = start
  if (lines[head - 1]?.endsWith("*/")) {
    while (head > 0 && !(lines[head]?.startsWith("/**") ?? false)) head--
  }
  let end = start
  while (lines[end] !== ">") end++
  const block = lines.slice(head, end + 1)
  const keys = lines.find((l) => l.startsWith("const { ") && l.includes(`.${usecase}.keys`)) ?? ""
  const rest = [...lines.slice(0, head), ...lines.slice(end + 2)]
  const moved = rest
    .join("\n")
    .replace(
      'import type { Endpoints, WithEndpoints } from "@shared/endpoints"',
      `import type { ${stem}Endpoints } from "@domain/usecases/${domain}/${usecase}.endpoints"\nimport type { WithEndpoints } from "@shared/endpoints"`
    )
  return {
    behavior: moved,
    endpoints: [
      'import type { Endpoints } from "../endpoints"',
      'import { R } from ".."',
      `import type { ${stem}Scenes } from "./${usecase}"`,
      "",
      keys,
      "",
      ...block,
      ""
    ].join("\n")
  }
}

/**
 * 入口の型を、behavior から、定義の隣のファイルへ移す。`Endpoints` の型を、フロントの `shared/endpoints.ts` から、約束の根の
 * 土台へ移す（フロントは、それを読み込んで、書き出す）。定義が読む土台の型（src/lib）も、約束の根へ移す（約束の根が、フロントの
 * ファイルを読み込まないように）
 */
function moveToContract(front: string, contract: string): void {
  const usecases = join(contract, "src", "domain", "usecases")
  for (const rel of MOVED_BEHAVIORS) {
    const path = join(front, rel)
    const [domain = "", file = ""] = rel.split("/").slice(-2)
    const usecase = file.replace(/\.behavior\.ts$/, "")
    const moved = moveEndpointsOut(readFileSync(path, "utf8"), domain, usecase)
    writeFileSync(path, moved.behavior)
    writeFileSync(join(usecases, domain, `${usecase}.endpoints.ts`), moved.endpoints)
  }
  writeFileSync(join(usecases, "endpoints.ts"), ENDPOINTS_BASE)
  const shared = join(front, "src", "implementation", "shared", "endpoints.ts")
  const text = readFileSync(shared, "utf8")
  const from = text.indexOf("/** 入口の名前")
  const to = text.indexOf("> = E\n") + "> = E\n".length
  writeFileSync(
    shared,
    text
      .slice(0, from)
      .replace(
        'import type { Scenes } from "@lib/robustive"\n',
        'import type { Endpoints } from "@domain/usecases/endpoints"\nimport type { Scenes } from "@lib/robustive"\n'
      ) +
      "/** 入口の型（約束の根の土台。projects.md の 7 節） */\nexport type { Endpoints }\n" +
      text.slice(to)
  )
  cpSync(join(front, "src", "lib"), join(contract, "src", "lib"), { recursive: true })
  rmSync(join(front, "src", "lib"), { recursive: true })
}

/** 親に設定を置き、3 つのプロジェクトを並べる形（設定は projects と、最小の欄だけ） */
function setupSplit(v: Variant, names: Names = NAMES): string {
  const d = join(dir, `split${++count}`)
  const front = join(d, names.frontend)
  cpSync(EXAMPLE, front, {
    recursive: true,
    filter: (src) => {
      const rel = relative(EXAMPLE, src)
      return !skip(rel) && rel !== "java" && !rel.startsWith("java/")
    }
  })
  linkTool(front)
  // 定義（src/domain）は、中立の形の根に置く。フロントの tsconfig の別名と include が、そこを指す
  cpSync(join(front, "src", "domain"), join(d, names.contract, "src", "domain"), {
    recursive: true
  })
  rmSync(join(front, "src", "domain"), { recursive: true })
  const tsconfig = join(front, "tsconfig.json")
  writeFileSync(
    tsconfig,
    readFileSync(tsconfig, "utf8")
      .replace(
        '"@domain/*": ["src/domain/*"]',
        `"@domain/*": ["../${names.contract}/src/domain/*"]`
      )
      .replace(
        '"include": ["src/**/*.ts"',
        `"include": ["src/**/*.ts", "../${names.contract}/src/**/*.ts"`
      )
      .replace('"@lib/*": ["src/lib/*"]', `"@lib/*": ["../${names.contract}/src/lib/*"]`)
  )
  // 入口の型は、定義の隣に置く（projects.md の 7 節）
  moveToContract(front, join(d, names.contract))
  cpSync(join(EXAMPLE, "java"), join(d, names.backend), {
    recursive: true,
    filter: (src) => !skip(`java/${relative(join(EXAMPLE, "java"), src)}`)
  })
  writeFileSync(
    join(d, "robustive.config.ts"),
    `import { defineConfig } from "@robustive/robustive-harness-ts"

export default defineConfig({
  projects: { frontend: "${names.frontend}", backend: "${names.backend}", contract: "${names.contract}" },
${commonFields(v)}
  code: { backend: "java", java: { basePackage: "example.library" }, imports: "${v.imports}" }
})
`
  )
  return d
}

function ioOf(cwd: string) {
  const stdout: string[] = []
  const stderr: string[] = []
  const io: Io = {
    stdout: (t) => stdout.push(t),
    stderr: (t) => stderr.push(t),
    now: () => "2026-12-24 00:00 +09:00",
    git: () => null,
    cwd: () => cwd
  }
  return { io, out: () => stdout.join(""), err: () => stderr.join("") }
}

/** 流したフォルダを cwd にして、命令を流す（道は、流したフォルダから見て言う） */
function runAt(cwd: string, argv: readonly string[]) {
  const before = process.cwd()
  process.chdir(cwd)
  try {
    const r = ioOf(cwd)
    const code = run(argv, r.io)
    return { code, out: r.out(), err: r.err() }
  } finally {
    process.chdir(before)
  }
}

/** フォルダの下の、全部のファイル（道 → 中身）。無ければ空 */
function filesOf(root: string, sub = ""): Map<string, string> {
  const out = new Map<string, string>()
  if (!existsSync(join(root, sub))) return out
  for (const e of readdirSync(join(root, sub), { withFileTypes: true }).sort((a, b) =>
    a.name < b.name ? -1 : 1
  )) {
    const rel = sub === "" ? e.name : `${sub}/${e.name}`
    if (e.isDirectory()) for (const [k, val] of filesOf(root, rel)) out.set(k, val)
    else out.set(rel, readFileSync(join(root, rel), "utf8"))
  }
  return out
}

/** 生成物を作る（scaffold、visualize）。どちらも 0 */
function generate(d: string): void {
  const s = runAt(d, ["scaffold"])
  expect(s.err).toBe("")
  expect(s.code).toBe(0)
  // 見本は、画面の一覧が無いことと、呼び出し箇所の無い操作を言う（どちらの形でも同じ）
  const v = runAt(d, ["visualize"])
  expect(v.code).toBe(0)
}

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

  /** フロントの tsconfig で、型の検査（誤りの文。無ければ空） */
  const typeErrors = (d: string): string[] => {
    const tsconfig = join(d, "frontend", "tsconfig.json")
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

  interface MultiNames {
    readonly member: string
    readonly staff: string
    readonly backend: string
    readonly contract: string
  }

  const MULTI: MultiNames = {
    member: "member-frontend",
    staff: "staff-frontend",
    backend: "backend",
    contract: "usecase-contract"
  }

  const BEHAVIORS = "src/implementation/shared/behaviors"
  const CHOREOGRAPHIES = "src/implementation/frontend-shared/choreographies"
  const TABLE = "src/implementation/frontend-shared/choreographies.generated.ts"

  /**
   * 返す（returnBook）を、会員だけのユースケースにする（片方のフロントだけのユースケース）。借りる、探すは両方、延滞を
   * 知らせる（タイマーだけ）は、どのフロントも始めない
   */
  function memberOnlyReturn(contract: string): void {
    const path = join(contract, "src", "domain", "usecases", "lending", "returnBook.ts")
    writeFileSync(
      path,
      readFileSync(path, "utf8").replace('    librarian: { basics: ["ユーザは本を返す"] }\n', "")
    )
    const text = readFileSync(path, "utf8")
    writeFileSync(
      path,
      text.replace(
        'member: { basics: ["ユーザは本を返す"] },',
        'member: { basics: ["ユーザは本を返す"] }'
      )
    )
  }

  /** フロントの設定の欄（frontend の値の文） */
  const multiFrontend = (names: MultiNames): string =>
    `{ "${names.member}": ["member"], "${names.staff}": ["librarian"] }`

  /**
   * 分けた形（setupSplit）のフロントを、会員のフロントと司書のフロントの 2 つにする。フロントの土台（shared、tsconfig）は、
   * 2 つに写す。今ある behavior と choreography は、authorizations を見て振り分ける（延滞を知らせるは、どちらにも置かない）
   */
  function setupMulti(names: MultiNames = MULTI, frontend = multiFrontend(names)): string {
    const d = setupSplit(v, {
      frontend: names.member,
      backend: names.backend,
      contract: names.contract
    })
    memberOnlyReturn(join(d, names.contract))
    const member = join(d, names.member)
    const staff = join(d, names.staff)
    cpSync(member, staff, { recursive: true })
    for (const front of [member, staff]) {
      rmSync(join(front, BEHAVIORS, "lending", "remindOverdueLoans.behavior.ts"), { force: true })
    }
    rmSync(join(staff, BEHAVIORS, "lending", "returnBook.behavior.ts"))
    rmSync(join(staff, CHOREOGRAPHIES, "lending", "returnBook.choreography.ts"), { force: true })
    const config = join(d, "robustive.config.ts")
    writeFileSync(
      config,
      readFileSync(config, "utf8").replace(`frontend: "${names.member}"`, `frontend: ${frontend}`)
    )
    return d
  }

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

    it("どの定義の authorizations にも無い種別を書いたら、scaffold と check が、名指しで言って 1", () => {
      const d = setupMulti(
        MULTI,
        `{ "${MULTI.member}": ["member", "memberGuest"], "${MULTI.staff}": ["librarian"] }`
      )
      const line =
        '[ERROR]: robustive.config.ts: projects.frontend["member-frontend"]: the actor kind memberGuest is in no static authorizations of the definitions\n'
      const s = runAt(d, ["scaffold"])
      expect(s.code).toBe(1)
      expect(s.err).toBe(line)
      runAt(d, ["visualize"])
      const c = runAt(d, ["check"])
      expect(c.code).toBe(1)
      expect(c.err).toContain(line)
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
