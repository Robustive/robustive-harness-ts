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
import { join, relative } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { run, type Io } from "../src/command.js"
import { ConfigError, configGroups, loadConfig } from "../src/read/config.js"
import { ROOT } from "./helpers.js"

const dir = mkdtempSync(join(tmpdir(), "robustive-config-"))
afterAll(() => rmSync(dir, { recursive: true, force: true }))

/** 試験ごとのフォルダ */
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

/** 定義のある Scenes のファイルの中身 */
const scenesOf = (type: string): string => `export const ${type}Scenes = {
  basics: { ユーザは押す: empty, システムは確かめる: empty },
  alternatives: empty,
  goals: { システムは出す: empty }
} satisfies Scenes
export type ${type}Scenes = typeof ${type}Scenes
`

/** 決まった値の io（目次の、作成、ブランチ、コミットを、決める）。cwd は、設定を探すフォルダ */
function ioOf(cwd?: string) {
  const stdout: string[] = []
  const stderr: string[] = []
  const io: Io = {
    stdout: (t) => stdout.push(t),
    stderr: (t) => stderr.push(t),
    now: () => "2026-12-15 00:00 +09:00",
    git: () => null,
    ...(cwd === undefined ? {} : { cwd: () => cwd })
  }
  return { io, stdout, stderr, err: () => stderr.join("") }
}

/** フォルダの中の、全部のファイル（下のフォルダを含む。道の順）と、中身 */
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
  walk(root)
  return out
}

describe("設定のファイルを読む（SPEC 8.2 節）", () => {
  it("defineConfig、export default だけ、satisfies つき、の形を読む", () => {
    const d = freshDir()
    const a = write(
      join(d, "a.config.ts"),
      `import { defineConfig } from "@robustive/robustive-harness-ts"
export default defineConfig({ usecases: "src", out: "docs" })
`
    )
    expect(loadConfig(a)).toEqual({ usecases: "src", out: "docs" })
    const b = write(join(d, "b.config.ts"), `export default { usecases: ["a.ts"], out: "docs" }\n`)
    expect(loadConfig(b)).toEqual({ usecases: ["a.ts"], out: "docs" })
    const c = write(
      join(d, "c.config.ts"),
      `import type { RobustiveConfig } from "@robustive/robustive-harness-ts"
import { defineConfig as dc, type RobustiveEntry } from "@robustive/robustive-harness-ts"
const entry: RobustiveEntry = { boundary: "MCP", actor: "エージェント", files: ["mcp"] }
// 例外の理由を、コメントで書ける
export default dc({
  usecases: "src",
  out: "docs",
  entries: [entry],
  maxWidth: 0
} satisfies RobustiveConfig)
`
    )
    expect(loadConfig(c)).toEqual({
      usecases: "src",
      out: "docs",
      entries: [{ boundary: "MCP", actor: "エージェント", files: ["mcp"] }],
      maxWidth: 0
    })
    const ns = write(
      join(d, "ns.config.ts"),
      `import * as rd from "@robustive/robustive-harness-ts"
export default rd.defineConfig({ usecases: "src", out: "docs" })
`
    )
    expect(loadConfig(ns)).toEqual({ usecases: "src", out: "docs" })
  })

  it("ほかの import は、誤り（どの import かを言う）。一時のファイルを書かない", () => {
    const d = freshDir()
    for (const [name, line] of [
      ["file", `import { x } from "./other"`],
      ["pkg", `import ts from "typescript"`],
      ["reexport", `export { x } from "./other"`],
      ["dynamic", `const m = import("node:fs")`]
    ] as const) {
      const path = write(
        join(d, `${name}.config.ts`),
        `${line}\nexport default { usecases: "src", out: "docs" }\n`
      )
      expect(() => loadConfig(path)).toThrow(ConfigError)
      expect(() => loadConfig(path)).toThrow(`${path}:1:`)
    }
    expect(() => loadConfig(join(d, "file.config.ts"))).toThrow('"./other"')
    expect(() => loadConfig(join(d, "pkg.config.ts"))).toThrow('"typescript"')
    expect(readdirSync(d).sort()).toEqual([
      "dynamic.config.ts",
      "file.config.ts",
      "pkg.config.ts",
      "reexport.config.ts"
    ])
  })

  it("知らない欄、型の違う値、必須の欄の不足は、どの欄かを言って、使い方の誤り（2）", () => {
    const cases: [string, string][] = [
      [`{ usecases: "src", out: "docs", outDir: "x" }`, "unknown field: outDir"],
      [`{ usecases: "src" }`, "missing required field out"],
      [`{ out: "docs" }`, "missing required field usecases"],
      [`{ usecases: 1, out: "docs" }`, "usecases must"],
      [`{ usecases: "src", out: "docs", source: "src" }`, "source must"],
      [`{ usecases: "src", out: "docs", maxWidth: -1 }`, "maxWidth must"],
      [`{ usecases: "src", out: "docs", project: 1 }`, "project must"],
      [`{ usecases: "src", out: "docs", views: "" }`, "views must"],
      [
        `{ usecases: "src", out: "docs", entries: [{ boundary: "MCP", actor: "A" }] }`,
        "entries[0].files"
      ],
      [
        `{ usecases: "src", out: "docs", entries: [{ boundary: "MCP", actor: "A", files: [], kind: 1 }] }`,
        "unknown field: entries[0].kind"
      ],
      [`[]`, "is not an object"],
      [`{ usecases: "src", out: "docs", language: "fr" }`, 'language must be "ja" or "en"'],
      [
        `{ usecases: "src", out: "docs", code: { imports: "paths" } }`,
        'code.imports must be "relative" or "alias"'
      ],
      [
        `{ usecases: "src", out: "docs", code: { backendApi: "" } }`,
        "code.backendApi must be a file or a folder (string)"
      ],
      [
        `{ usecases: "src", out: "docs", code: { backendApi: ["a"] } }`,
        "code.backendApi must be a file or a folder (string)"
      ],
      [
        `{ usecases: "src", out: "docs", code: { actorResolver: 1 } }`,
        "code.actorResolver must be a file (string)"
      ],
      [
        `{ usecases: "src", out: "docs", code: { actorResolvers: "a.ts" } }`,
        "unknown field: code.actorResolvers"
      ],
      [
        `{ usecases: "src", out: "docs", environments: { web: { language: "en" } } }`,
        "environments.web.language cannot be written in an environment"
      ]
    ]
    for (const [value, message] of cases) {
      const d = freshDir()
      write(join(d, "robustive.config.ts"), `export default ${value}\n`)
      const r = ioOf(d)
      expect(run(["visualize"], r.io)).toBe(2)
      expect(r.err()).toContain(message)
    }
  })
})

describe("usecases（SPEC 8.2 節）", () => {
  it("フォルダ: 直下はドメイン。定義の無いファイルと、定義の無いドメインを、飛ばす。並びは、名前の符号の順", () => {
    const d = freshDir()
    const uc = join(d, "usecases")
    write(join(uc, "index.ts"), `export * from "./shop/order"\n`)
    write(join(uc, "shop", "order.ts"), scenesOf("Order"))
    write(join(uc, "shop", "cart.ts"), scenesOf("Cart"))
    write(join(uc, "shop", "index.ts"), `export const x = 1\n`)
    write(join(uc, "shop", "types.d.ts"), scenesOf("Typed"))
    write(join(uc, "account", "signIn.ts"), scenesOf("SignIn"))
    write(join(uc, "empty", "index.ts"), `export const y = 1\n`)
    write(join(uc, "account", "deep", "deeper.ts"), scenesOf("Deeper"))
    expect(configGroups(uc, "out")).toEqual([
      { files: [join(uc, "account", "signIn.ts")], out: join("out", "account"), root: "out" },
      {
        files: [join(uc, "shop", "cart.ts"), join(uc, "shop", "order.ts")],
        out: join("out", "shop"),
        root: "out"
      }
    ])
  })

  it("フォルダ: 直下の、定義のあるファイルは、out へ（ドメインが無ければ、全体の目次は無い）", () => {
    const d = freshDir()
    const uc = join(d, "usecases")
    write(join(uc, "b.ts"), scenesOf("B"))
    write(join(uc, "a.ts"), scenesOf("A"))
    write(join(uc, "index.ts"), `export {}\n`)
    expect(configGroups(uc, "out")).toEqual([
      { files: [join(uc, "a.ts"), join(uc, "b.ts")], out: "out", root: null }
    ])
  })

  it("フォルダ: 型で書く形の定義しか無いファイルも、渡す（飛ばさずに、あとで直し方を言う誤りにする。SPEC 4.1 節）", () => {
    const d = freshDir()
    const uc = join(d, "usecases")
    write(join(uc, "a.ts"), scenesOf("A"))
    write(
      join(uc, "old.ts"),
      `export type OldScenes = { basics: { ユーザは押す: {} }; alternatives: {}; goals: {} }\n`
    )
    expect(configGroups(uc, "out")).toEqual([
      { files: [join(uc, "a.ts"), join(uc, "old.ts")], out: "out", root: null }
    ])
    const r = ioOf(d)
    write(join(d, "robustive.config.ts"), `export default { usecases: "usecases", out: "docs" }\n`)
    expect(run(["visualize"], r.io)).toBe(1)
    expect(r.err()).toContain(
      "OldScenes: definitions in the type form (type XxxScenes = { basics: … }) are not read"
    )
  })

  it("ファイルの並び: その全部を、書いた順に out へ", () => {
    expect(configGroups(["b.ts", "a.ts"], "out")).toEqual([
      { files: ["b.ts", "a.ts"], out: "out", root: null }
    ])
  })

  it("ドメインのフォルダで流すと、ドメインごとに --out と --root を渡して流したのと、1 バイトも違わない", () => {
    const d = freshDir()
    const app = join(d, "app")
    write(join(app, "uc", "shop", "order.ts"), scenesOf("Order"))
    write(join(app, "uc", "shop", "cart.ts"), scenesOf("Cart"))
    write(join(app, "uc", "account", "signIn.ts"), scenesOf("SignIn"))
    write(join(app, "uc", "index.ts"), `export {}\n`)
    write(join(app, "src", "Order.tsx"), `trigger(R.shop.order.basics.ユーザは押す())\n`)
    write(
      join(app, "robustive.config.ts"),
      `import { defineConfig } from "@robustive/robustive-harness-ts"
export default defineConfig({ usecases: "uc", source: ["src"], out: "docs/diagrams" })
`
    )
    const byConfig = ioOf(app)
    expect(run(["visualize"], byConfig.io)).toBe(0)
    const args = join(d, "args")
    for (const [domain, files] of [
      ["account", ["signIn.ts"]],
      ["shop", ["cart.ts", "order.ts"]]
    ] as const) {
      const r = ioOf(d)
      const code = run(
        [
          "visualize",
          ...files.map((f) => join(app, "uc", domain, f)),
          "--source",
          join(app, "src"),
          "--out",
          join(args, domain),
          "--root",
          args
        ],
        r.io
      )
      expect(code).toBe(0)
    }
    const a = filesOf(join(app, "docs", "diagrams"))
    expect([...a.keys()]).toEqual([
      "README.md",
      join("account", "README.md"),
      join("account", "signIn.robustive.svg"),
      join("shop", "README.md"),
      join("shop", "cart.robustive.svg"),
      join("shop", "order.robustive.svg")
    ])
    expect(a).toEqual(filesOf(args))
    // check も、設定で動く
    const checked = ioOf(app)
    expect(run(["check"], checked.io)).toBe(0)
    expect(checked.stdout.join("")).toContain("  └─ order\n        [unchanged]\n")
  })
})

describe("引数との関係（SPEC 8.2 節）", () => {
  const setup = () => {
    const d = freshDir()
    write(join(d, "uc", "a.ts"), scenesOf("A"))
    write(join(d, "uc", "b.ts"), scenesOf("B"))
    write(join(d, "other.ts"), scenesOf("Other"))
    write(join(d, "robustive.config.ts"), `export default { usecases: "uc", out: "out" }\n`)
    return d
  }

  it("Scenes のファイルを渡せば、そのユースケースだけ。設定に無いファイルは、誤り（2）", () => {
    const d = setup()
    const r = ioOf(d)
    expect(run(["visualize", join(d, "uc", "b.ts")], r.io)).toBe(0)
    expect(readdirSync(join(d, "out")).sort()).toEqual(["README.md", "b.robustive.svg"])
    const bad = ioOf(d)
    expect(run(["visualize", join(d, "other.ts")], bad.io)).toBe(2)
    expect(bad.err()).toContain("is not in usecases in the config")
  })

  it("一緒に渡せるのは、Scenes のファイル、--config と、命令ごとの引数だけ。ほかは、使い方の誤り（2。SPEC 8.5 節）", () => {
    const d = setup()
    for (const args of [
      ["--out", "x"],
      ["--out=x"],
      ["--source", "src"],
      ["--entry", "MCP=A:x.ts"],
      ["--max-width", "0"],
      ["--root", "x"],
      ["--project", "tsconfig.json"]
    ]) {
      const r = ioOf(d)
      expect(run(["visualize", ...args], r.io)).toBe(2)
      expect(r.err()).toContain("cannot be passed when there is a config file")
    }
    // visualize は、Scenes のファイルと --config だけ
    for (const flag of ["--relayout", "--accept-regressed", "--strict"]) {
      const r = ioOf(d)
      expect(run(["visualize", flag], r.io)).toBe(2)
      expect(r.err()).toContain(`${flag} can`)
    }
    expect(run(["visualize"], ioOf(d).io)).toBe(0)
    // update は、それに --relayout と --accept-regressed
    expect(run(["update", "--relayout"], ioOf(d).io)).toBe(0)
    expect(run(["update", "--accept-regressed", join(d, "uc", "a.ts")], ioOf(d).io)).toBe(0)
    const strict = ioOf(d)
    expect(run(["update", "--strict"], strict.io)).toBe(2)
    expect(strict.err()).toContain("--strict can be passed only to check")
    // check は、Scenes のファイル、--config、--strict
    expect(run(["check", "--strict"], ioOf(d).io)).toBe(0)
    for (const flag of ["--relayout", "--accept-regressed"]) {
      const r = ioOf(d)
      expect(run(["check", flag], r.io)).toBe(2)
      expect(r.err()).toContain(`${flag} can`)
    }
  })

  it("--config で、場所を渡せる。道は、設定のファイルのあるフォルダから見たもの", () => {
    const d = setup()
    const elsewhere = freshDir()
    const r = ioOf(elsewhere)
    expect(run(["visualize", "--config", join(d, "robustive.config.ts")], r.io)).toBe(0)
    expect(readdirSync(join(d, "out")).sort()).toEqual([
      "README.md",
      "a.robustive.svg",
      "b.robustive.svg"
    ])
    expect(existsSync(join(elsewhere, "out"))).toBe(false)
    expect(run(["check", `--config=${join(d, "robustive.config.ts")}`], ioOf(elsewhere).io)).toBe(0)
    const missing = ioOf(elsewhere)
    expect(run(["visualize", "--config", join(d, "no.config.ts")], missing.io)).toBe(2)
    expect(missing.err()).toContain("the --config file does not exist")
  })

  it("設定のファイルが無ければ、今までどおり、引数だけで動く", () => {
    const d = freshDir()
    write(join(d, "a.ts"), scenesOf("A"))
    const none = ioOf(d)
    expect(run(["visualize"], none.io)).toBe(2)
    expect(none.err()).toContain("no scenes file given")
    expect(run(["visualize", join(d, "a.ts"), "--out", join(d, "out")], ioOf(d).io)).toBe(0)
    expect(readdirSync(join(d, "out")).sort()).toEqual(["README.md", "a.robustive.svg"])
  })
})

describe("見本のアプリ（examples/app）: 設定で流した結果と、引数で流した結果が、1 バイトも違わない", () => {
  it("examples/app/robustive.config.ts と、package.json の examples のスクリプトの引数", () => {
    const d = freshDir()
    const app = join(d, "app")
    cpSync(join(ROOT, "examples", "app"), app, {
      recursive: true,
      filter: (src) => !src.startsWith(join(ROOT, "examples", "app", "diagrams"))
    })
    const byConfig = ioOf(d)
    expect(
      run(["update", "--relayout", "--config", join(app, "robustive.config.ts")], byConfig.io)
    ).toBe(0)
    const e = (p: string): string => join(ROOT, "examples", "app", p)
    const out = join(d, "args")
    const byArgs = ioOf(d)
    const code = run(
      [
        "update",
        e("src/domain/usecases/account/signIn.ts"),
        e("src/domain/usecases/shop/placeOrder.ts"),
        e("src/domain/usecases/shop/restock.ts"),
        "--source",
        e("src"),
        "--project",
        e("tsconfig.json"),
        "--entry",
        `MCP=エージェント:${e("src/agent/tools.ts")}`,
        "--entry",
        `Timer=サービス:${e("src/jobs")}`,
        "--out",
        out,
        "--relayout"
      ],
      byArgs.io
    )
    expect(code).toBe(0)
    // 設定の subjects で足した主語は、一覧に無い警告にならない。引数で流すと、出る（SPEC 4.10 節）
    expect(byConfig.err()).not.toContain("is not in the list")
    expect(byArgs.err().match(/is not in the list/g)?.length).toBe(2)
    const a = filesOf(join(app, "diagrams"))
    expect(a.size).toBeGreaterThan(1)
    expect(a).toEqual(filesOf(out))
    // 図は、持っている見本とも同じ
    for (const [name, text] of a) {
      if (name.endsWith(".svg")) expect(text).toBe(readFileSync(e(join("diagrams", name)), "utf8"))
    }
    expect(run(["check", "--config", join(app, "robustive.config.ts")], ioOf(d).io)).toBe(0)
  })
})
