import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  utimesSync,
  writeFileSync
} from "node:fs"
import { tmpdir } from "node:os"
import { join, relative } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { run, type Io } from "../src/command.js"
import {
  RULES_FILE,
  RULES_FILE_DEFINITIONS,
  RULES_FILE_JAVA,
  rulesCopy,
  SKILL_DIR,
  SKILL_FILES,
  type RulesLanguage,
  type RulesSource
} from "../src/core/index.js"
import { packageRules } from "../src/read/rules.js"
import { linkTool, ROOT } from "./helpers.js"

const dir = mkdtempSync(join(tmpdir(), "robustive-rules-"))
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

/** 試験の規約の文（実物の rules/typescript.md は、書き換えない） */
const SOURCE: RulesSource = {
  name: "@robustive/robustive-harness-ts",
  version: "9.9.9",
  text: "# 決まり\n\n- 1 つ目\n"
}

/** cwd は、流したフォルダ。source を渡せば、規約の文を差し替える */
function runIn(cwd: string, argv: string[], source: RulesSource | null = SOURCE) {
  const stdout: string[] = []
  const stderr: string[] = []
  const io: Io = {
    stdout: (t) => stdout.push(t),
    stderr: (t) => stderr.push(t),
    now: () => "2026-12-15 00:00 +09:00",
    git: () => null,
    cwd: () => cwd,
    ...(source === null ? {} : { rulesSource: () => source })
  }
  const code = run(argv, io)
  return { code, stdout: stdout.join(""), stderr: stderr.join("") }
}

const copyIn = (d: string, out = ".claude/rules"): string => join(d, out, RULES_FILE)

const scenes = `export const OrderScenes = {
  basics: { ユーザは押す: empty, システムは確かめる: empty },
  alternatives: {},
  goals: { システムは出す: empty }
} satisfies Scenes
export type OrderScenes = typeof OrderScenes
`

describe("rules sync と rules check（SPEC 8.3 節）", () => {
  it("合格の条件 1: 空のフォルダで sync → 写しができる（パッケージの中の規約の文から）", () => {
    const d = freshDir()
    const r = runIn(d, ["rules", "sync"], null)
    expect(r.code).toBe(0)
    expect(r.stdout).toContain("[gen]: ")
    expect(r.stdout).toContain(RULES_FILE)
    const text = readFileSync(copyIn(d), "utf8")
    const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")) as {
      version: string
    }
    const rules = readFileSync(join(ROOT, "rules/typescript.md"), "utf8")
    expect(text).toBe(
      `<!-- @robustive/robustive-harness-ts ${pkg.version} の規約の写し（生成物）。手で直さない。直すときは、@robustive/robustive-harness-ts の規約の文を直し、\`robustive rules sync\` を流す -->\n\n${rules}`
    )
    expect(packageRules().text).toBe(rules)
    expect(runIn(d, ["rules", "check"], null).code).toBe(0)
  })

  it("合格の条件 2: 写しを 1 文字変える → rules check が 1（書き換えない）", () => {
    const d = freshDir()
    expect(runIn(d, ["rules", "sync"]).code).toBe(0)
    const ok = runIn(d, ["rules", "check"])
    expect(ok.code).toBe(0)
    expect(ok.stdout).toContain("[ok]: ")
    const path = copyIn(d)
    const changed = readFileSync(path, "utf8").replace("1 つ目", "1 つめ")
    writeFileSync(path, changed)
    const r = runIn(d, ["rules", "check"])
    expect(r.code).toBe(1)
    expect(r.stderr).toContain("the rules copy differs from the current rules text")
    expect(r.stderr).toContain("[HINT]: run robustive rules sync")
    expect(readFileSync(path, "utf8")).toBe(changed)
  })

  it("合格の条件 3: 規約の文が変わる → rules check が 1 → rules sync で 0", () => {
    const d = freshDir()
    expect(runIn(d, ["rules", "sync"]).code).toBe(0)
    const next: RulesSource = { ...SOURCE, text: `${SOURCE.text}- 2 つ目\n` }
    expect(runIn(d, ["rules", "check"], next).code).toBe(1)
    const synced = runIn(d, ["rules", "sync"], next)
    expect(synced.code).toBe(0)
    expect(synced.stdout).toContain("[gen]: ")
    expect(runIn(d, ["rules", "check"], next).code).toBe(0)
    expect(readFileSync(copyIn(d), "utf8")).toBe(rulesCopy(next))
  })

  it("写しが無ければ、rules check は 1", () => {
    const d = freshDir()
    const r = runIn(d, ["rules", "check"])
    expect(r.code).toBe(1)
    expect(r.stderr).toContain("no rules copy")
    expect(r.stderr).toContain("[HINT]: run robustive rules sync")
    expect(existsSync(copyIn(d))).toBe(false)
  })

  it("paths を渡さなければ、頭は、生成物のコメント 1 行だけ", () => {
    expect(rulesCopy(SOURCE)).toBe(
      "<!-- @robustive/robustive-harness-ts 9.9.9 の規約の写し（生成物）。手で直さない。直すときは、@robustive/robustive-harness-ts の規約の文を直し、`robustive rules sync` を流す -->\n\n# 決まり\n\n- 1 つ目\n"
    )
  })

  it('設定の rules の out と paths: 写し先と、YAML の前書き（" と \\ はエスケープ）', () => {
    const d = freshDir()
    write(
      join(d, "robustive.config.ts"),
      `import { defineConfig } from "@robustive/robustive-harness-ts"
export default defineConfig({
  usecases: "src",
  out: "docs",
  rules: { out: "agent/rules", paths: { typescript: ["src/**/*.ts", "a\\"b\\\\c"] } }
})
`
    )
    const r = runIn(d, ["rules", "sync"])
    expect(r.code).toBe(0)
    expect(existsSync(copyIn(d))).toBe(false)
    expect(readFileSync(copyIn(d, "agent/rules"), "utf8")).toBe(
      `---
paths:
  - "src/**/*.ts"
  - "a\\"b\\\\c"
---

<!-- @robustive/robustive-harness-ts 9.9.9 の規約の写し（生成物）。手で直さない。直すときは、@robustive/robustive-harness-ts の規約の文を直し、\`robustive rules sync\` を流す -->

# 決まり

- 1 つ目
`
    )
    expect(runIn(d, ["rules", "check"]).code).toBe(0)
  })

  it("--config で渡した設定のフォルダから見た道に写す", () => {
    const d = freshDir()
    const sub = join(d, "product")
    write(
      join(sub, "my.config.ts"),
      `export default { usecases: "src", out: "docs", rules: {} }
`
    )
    const r = runIn(d, ["rules", "sync", "--config", join(sub, "my.config.ts")])
    expect(r.code).toBe(0)
    expect(existsSync(copyIn(sub))).toBe(true)
    expect(existsSync(copyIn(d))).toBe(false)
    expect(runIn(d, ["rules", "check", `--config=${join(sub, "my.config.ts")}`]).code).toBe(0)
  })

  it("中身が同じなら、書かない", () => {
    const d = freshDir()
    expect(runIn(d, ["rules", "sync"]).code).toBe(0)
    const path = copyIn(d)
    // 書けば、更新の時刻が変わる
    const old = new Date("2020-01-01T00:00:00Z")
    utimesSync(path, old, old)
    const r = runIn(d, ["rules", "sync"])
    expect(r.code).toBe(0)
    expect(r.stdout).toContain("[exists]: ")
    expect(statSync(path).mtimeMs).toBe(old.getTime())
  })

  it("--config のほかの引数、sync と check のほかの命令は、使い方の誤り（2）", () => {
    const d = freshDir()
    for (const argv of [
      ["rules", "sync", "--out", "x"],
      ["rules", "check", "a.ts"],
      ["rules", "sync", "--relayout"],
      ["rules", "sync", "--config"],
      ["rules", "update"],
      ["rules"]
    ]) {
      const r = runIn(d, argv)
      expect(r.code, argv.join(" ")).toBe(2)
      expect(r.stderr).toContain("Usage")
    }
    expect(runIn(d, ["rules", "sync", "--config", join(d, "none.ts")]).code).toBe(2)
    expect(existsSync(copyIn(d))).toBe(false)
  })

  it("設定の rules の知らない欄、知らない言語、型の違いは、使い方の誤り（2）", () => {
    for (const [rules, message] of [
      [`{ dir: "x" }`, "unknown field: rules.dir"],
      [`{ paths: { kotlin: ["src/**/*.kt"] } }`, "unknown kind of rules: rules.paths.kotlin"],
      [`{ paths: { java: "src" } }`, "rules.paths.java must"],
      [`{ out: 1 }`, "rules.out must"],
      [`{ paths: { typescript: "src" } }`, "rules.paths.typescript must"],
      [`{ paths: ["src"] }`, "rules.paths must"],
      [`"x"`, "rules must"]
    ] as const) {
      const d = freshDir()
      write(
        join(d, "robustive.config.ts"),
        `export default { usecases: "src", out: "docs", rules: ${rules} }\n`
      )
      const r = runIn(d, ["rules", "sync"])
      expect(r.code, rules).toBe(2)
      expect(r.stderr).toContain(message)
    }
  })
})

describe("check も、規約の写しを見る（SPEC 8.3 節）", () => {
  /** 図を作ったフォルダ（設定のファイルつき）。rules は、設定の欄 rules の文（無ければ書かない） */
  function product(rules?: string): string {
    const d = freshDir()
    write(join(d, "src/order.ts"), scenes)
    write(
      join(d, "robustive.config.ts"),
      `export default { usecases: "src", out: "docs"${rules === undefined ? "" : `, rules: ${rules}`} }\n`
    )
    expect(runIn(d, ["visualize"]).code).toBe(0)
    return d
  }

  it("写しも欄も無ければ、見ない", () => {
    const d = product()
    const r = runIn(d, ["check"])
    expect(r.code).toBe(0)
    expect(r.stdout + r.stderr).not.toContain(RULES_FILE)
  })

  it("写しの名前は robustive-typescript.md。古い名前の写し（robustive-d-typescript.md）は、読まず、消さない", () => {
    expect(RULES_FILE).toBe("robustive-typescript.md")
    const d = product()
    const old = write(join(d, ".claude/rules/robustive-d-typescript.md"), "古い写し\n")
    const r = runIn(d, ["check"])
    expect(r.code).toBe(0)
    expect(r.stdout + r.stderr).not.toContain("typescript.md")
    expect(runIn(d, ["rules", "sync"]).code).toBe(0)
    expect(existsSync(copyIn(d))).toBe(true)
    expect(readFileSync(old, "utf8")).toBe("古い写し\n")
    expect(runIn(d, ["check"]).code).toBe(0)
  })

  it("既定の写し先に写しがあれば、見る。写しが古ければ、1（図の検査の結果も、全部出す）", () => {
    const d = product()
    expect(runIn(d, ["rules", "sync"]).code).toBe(0)
    const ok = runIn(d, ["check"])
    expect(ok.code).toBe(0)
    expect(ok.stdout).toContain(`[ok]: `)
    expect(ok.stdout).toContain(RULES_FILE)
    const next: RulesSource = { ...SOURCE, version: "10.0.0" }
    const r = runIn(d, ["check"], next)
    expect(r.code).toBe(1)
    expect(r.stdout).toContain("[unchanged]")
    expect(r.stderr).toContain("the rules copy differs from the current rules text")
    // Scenes のファイルを渡して絞ったときも、見る
    expect(runIn(d, ["check", join(d, "src/order.ts")], next).code).toBe(1)
    // visualize は、見ないし、書かない
    const before = readFileSync(copyIn(d), "utf8")
    const g = runIn(d, ["visualize"], next)
    expect(g.code).toBe(0)
    expect(g.stdout + g.stderr).not.toContain(RULES_FILE)
    expect(readFileSync(copyIn(d), "utf8")).toBe(before)
  })

  it("設定に欄 rules があれば、写しが無くても見る（無ければ 1）", () => {
    const d = product(`{ out: "rules-copy" }`)
    const r = runIn(d, ["check"])
    expect(r.code).toBe(1)
    expect(r.stderr).toContain("no rules copy")
    expect(runIn(d, ["rules", "sync"]).code).toBe(0)
    expect(existsSync(copyIn(d, "rules-copy"))).toBe(true)
    expect(runIn(d, ["check"]).code).toBe(0)
  })

  it("引数だけで流す check でも、流したフォルダの既定の写し先に写しがあれば、見る", () => {
    const d = freshDir()
    const file = write(join(d, "order.ts"), scenes)
    const out = join(d, "docs")
    expect(runIn(d, ["visualize", file, "--out", out]).code).toBe(0)
    expect(runIn(d, ["check", file, "--out", out]).code).toBe(0)
    expect(runIn(d, ["rules", "sync"]).code).toBe(0)
    expect(runIn(d, ["check", file, "--out", out]).code).toBe(0)
    writeFileSync(copyIn(d), "x")
    const r = runIn(d, ["check", file, "--out", out])
    expect(r.code).toBe(1)
    expect(r.stderr).toContain("the rules copy differs from the current rules text")
  })
})

describe('Java の規約の写し（code.backend が "java" のときだけ。SPEC 8.3 節、4.11 節）', () => {
  /** 試験の、Java の規約の文 */
  const SOURCE_JAVA: RulesSource = { ...SOURCE, text: "# Java の決まり\n\n- 1 つ目\n" }
  const bySource =
    (java: RulesSource = SOURCE_JAVA) =>
    (language: RulesLanguage): RulesSource =>
      language === "java" ? java : SOURCE

  function runWith(cwd: string, argv: string[], java?: RulesSource) {
    const stdout: string[] = []
    const stderr: string[] = []
    const code = run(argv, {
      stdout: (t) => stdout.push(t),
      stderr: (t) => stderr.push(t),
      now: () => "2026-12-15 00:00 +09:00",
      git: () => null,
      cwd: () => cwd,
      rulesSource: bySource(java)
    })
    return { code, stdout: stdout.join(""), stderr: stderr.join("") }
  }

  /** 設定のファイルだけのプロダクト */
  function product(code: string, rules = ""): string {
    const d = freshDir()
    write(
      join(d, "robustive.config.ts"),
      `export default { usecases: "src", out: "docs", project: "tsconfig.json", ${code.includes("java") ? `architecture: "client-server", ` : ""}code: ${code}${rules === "" ? "" : `, rules: ${rules}`} }\n`
    )
    return d
  }

  it("Java なら、rules sync が robustive-java.md も写す。paths: は rules.paths.java", () => {
    const d = product(
      `{ backend: "java" }`,
      `{ paths: { typescript: ["src/**/*.ts"], java: ["java/**/*.java"] } }`
    )
    const r = runWith(d, ["rules", "sync"])
    expect(r.code).toBe(0)
    expect(readFileSync(copyIn(d), "utf8")).toBe(rulesCopy(SOURCE, ["src/**/*.ts"]))
    expect(readFileSync(join(d, ".claude/rules", RULES_FILE_JAVA), "utf8")).toBe(
      rulesCopy(SOURCE_JAVA, ["java/**/*.java"])
    )
    expect(r.stdout).toBe(
      [
        copyIn(d),
        join(d, ".claude/rules", RULES_FILE_JAVA),
        join(d, ".claude/rules", RULES_FILE_DEFINITIONS),
        ...SKILL_FILES.map((f) => join(d, SKILL_DIR, f))
      ]
        .map((p) => `[gen]: ${relative(process.cwd(), p)}\n`)
        .join("")
    )
    // 2 度目は、書かない
    expect(runWith(d, ["rules", "sync"]).stdout).toContain("[exists]: ")
    expect(runWith(d, ["rules", "check"]).code).toBe(0)
  })

  it('"typescript"（既定）なら、Java の写しは、写さないし、見ない（rules.paths.java は、読まない）', () => {
    for (const code of [`{ backend: "typescript" }`, `{}`]) {
      const d = product(code, `{ paths: { java: ["java/**/*.java"] } }`)
      const r = runWith(d, ["rules", "sync"])
      expect(r.code).toBe(0)
      expect(r.stdout).not.toContain(RULES_FILE_JAVA)
      expect(existsSync(join(d, ".claude/rules", RULES_FILE_JAVA))).toBe(false)
      // 置いてあっても、見ない
      write(join(d, ".claude/rules", RULES_FILE_JAVA), "古い\n")
      expect(runWith(d, ["rules", "check"]).code).toBe(0)
    }
  })

  it("Java の写しが古いか、無ければ、rules check は 1（TypeScript の写しは、合っていると言う）", () => {
    const d = product(`{ backend: "java" }`)
    expect(runWith(d, ["rules", "sync"]).code).toBe(0)
    const javaCopy = join(d, ".claude/rules", RULES_FILE_JAVA)
    writeFileSync(javaCopy, "x")
    const r = runWith(d, ["rules", "check"])
    expect(r.code).toBe(1)
    expect(r.stdout).toContain(`[ok]: ${relative(process.cwd(), copyIn(d))}`)
    expect(r.stderr).toContain(
      `[ERROR]: ${relative(process.cwd(), javaCopy)}: the rules copy differs from the current rules text\n[HINT]: run robustive rules sync\n`
    )
    rmSync(javaCopy)
    expect(runWith(d, ["rules", "check"]).stderr).toContain("no rules copy")
    // Java の規約の文が変わっても、1 → sync で 0
    expect(runWith(d, ["rules", "sync"]).code).toBe(0)
    const next = { ...SOURCE_JAVA, text: "# Java の決まり\n\n- 2 つ目\n" }
    expect(runWith(d, ["rules", "check"], next).code).toBe(1)
    expect(runWith(d, ["rules", "sync"], next).code).toBe(0)
    expect(runWith(d, ["rules", "check"], next).code).toBe(0)
  })

  it("check も、Java の写しを見る（古ければ 1）", () => {
    const d = freshDir()
    cpSync(join(ROOT, "examples", "app-java"), d, { recursive: true })
    linkTool(d)
    expect(runWith(d, ["check"]).code).toBe(0)
    expect(runWith(d, ["rules", "sync"]).code).toBe(0)
    const ok = runWith(d, ["check"])
    expect(ok.code).toBe(0)
    expect(ok.stdout).toContain(RULES_FILE_JAVA)
    writeFileSync(join(d, ".claude/rules", RULES_FILE_JAVA), "x")
    const r = runWith(d, ["check"])
    expect(r.code).toBe(1)
    expect(r.stderr).toContain("the rules copy differs from the current rules text")
  })

  it("パッケージの中の、Java の規約の文（rules/java.md）を読む。package.json の files に rules/ がある", () => {
    const java = packageRules("java")
    expect(java.text).toBe(readFileSync(join(ROOT, "rules", "java.md"), "utf8"))
    expect(packageRules().text).toBe(readFileSync(join(ROOT, "rules", "typescript.md"), "utf8"))
    const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")) as { files: string[] }
    expect(pkg.files).toContain("rules")
  })
})

describe("定義のための規約の写し（SPEC 8.10 節。rules.paths.definitions）", () => {
  /** 種類ごとに、規約の文を差し替える（定義のための規約は、言語の版ごと） */
  const bySource = (language: RulesLanguage, text: "ja" | "en"): RulesSource =>
    language === "definitions" ? { ...SOURCE, text: `# 定義 ${text}\n` } : SOURCE

  function runDefs(cwd: string, argv: string[]) {
    const stdout: string[] = []
    const stderr: string[] = []
    const code = run(argv, {
      stdout: (t) => stdout.push(t),
      stderr: (t) => stderr.push(t),
      now: () => "2026-12-24 00:00 +09:00",
      git: () => null,
      cwd: () => cwd,
      rulesSource: bySource
    })
    return { code, stdout: stdout.join(""), stderr: stderr.join("") }
  }

  const defsCopy = (d: string): string =>
    readFileSync(join(d, ".claude/rules", RULES_FILE_DEFINITIONS), "utf8")

  function product(fields: string): string {
    const d = freshDir()
    write(
      join(d, "robustive.config.ts"),
      `export default { out: "docs", project: "tsconfig.json", ${fields} }\n`
    )
    return d
  }

  it("rules.paths.definitions があれば、それを paths: に写す", () => {
    const d = product(`usecases: "src/usecases", rules: { paths: { definitions: ["a/**/*.ts"] } }`)
    expect(runDefs(d, ["rules", "sync"]).code).toBe(0)
    expect(defsCopy(d)).toBe(rulesCopy({ ...SOURCE, text: "# 定義 ja\n" }, ["a/**/*.ts"]))
  })

  it("書かなければ、usecases のフォルダの下の全部の .ts。ファイルの並びなら、その並び", () => {
    const folder = product(`usecases: "src/usecases/"`)
    expect(runDefs(folder, ["rules", "sync"]).code).toBe(0)
    expect(defsCopy(folder).startsWith('---\npaths:\n  - "src/usecases/**/*.ts"\n---\n')).toBe(true)
    const files = product(`usecases: ["src/a.ts", "src/b.ts"]`)
    expect(runDefs(files, ["rules", "sync"]).code).toBe(0)
    expect(defsCopy(files).startsWith('---\npaths:\n  - "src/a.ts"\n  - "src/b.ts"\n---\n')).toBe(
      true
    )
  })

  it("設定が無ければ、paths: 無しで写す", () => {
    const d = freshDir()
    expect(runDefs(d, ["rules", "sync"]).code).toBe(0)
    expect(defsCopy(d)).toBe(rulesCopy({ ...SOURCE, text: "# 定義 ja\n" }))
  })

  it('language が "en" なら、英語の版を、英語のコメントで写す。日本語だけと言うのは、実装の書き方の規約だけ', () => {
    const d = product(`language: "en", usecases: "src/usecases"`)
    const r = runDefs(d, ["rules", "sync"])
    expect(r.code).toBe(0)
    expect(defsCopy(d)).toBe(
      rulesCopy({ ...SOURCE, text: "# 定義 en\n" }, ["src/usecases/**/*.ts"], "en")
    )
    expect(defsCopy(d)).toContain(
      "<!-- A copy of the rules from @robustive/robustive-harness-ts 9.9.9 (generated)."
    )
    expect(r.stdout).toContain(
      `[INFO]: the implementation rules (${RULES_FILE}) are available in Japanese only for now\n`
    )
    expect(runDefs(d, ["rules", "check"]).code).toBe(0)
  })

  it("rules.paths の、知らない鍵は、使い方の誤り（2）。definitions は、文字の並び", () => {
    const d = product(`usecases: "src", rules: { paths: { definitions: "src" } }`)
    const r = runDefs(d, ["rules", "sync"])
    expect(r.code).toBe(2)
    expect(r.stderr).toContain("rules.paths.definitions must be a list of paths")
  })

  it("パッケージの中の、定義のための規約（日本語と英語）を読む", () => {
    expect(packageRules("definitions").text).toBe(
      readFileSync(join(ROOT, "rules", "definitions.md"), "utf8")
    )
    expect(packageRules("definitions", "en").text).toBe(
      readFileSync(join(ROOT, "rules", "definitions.en.md"), "utf8")
    )
    // 実装の書き方の規約は、英語を選んでも、日本語の文
    expect(packageRules("typescript", "en").text).toBe(
      readFileSync(join(ROOT, "rules", "typescript.md"), "utf8")
    )
  })
})
