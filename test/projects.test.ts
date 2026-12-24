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
import { afterAll, describe, expect, it } from "vitest"
import { run, type Io } from "../src/command.js"
import { ConfigError, expandProjects, validateConfig } from "../src/read/config.js"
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
  )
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
      const a = withoutContractHead(outputsOfMono(mono))
      const b = withoutContractHead(outputsOfSplit(split))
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
