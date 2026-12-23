import {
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
import { buildEnvironmentsToc, TOC_MARK } from "../src/core/index.js"
import type { RulesSource } from "../src/core/index.js"

// 設定のファイルの environment（SPEC 8.2.1 節。docs/specifications/config-file.md の「environment」）

const dir = mkdtempSync(join(tmpdir(), "robustive-env-"))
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

/** 定義のある Scenes のファイルの中身 */
const scenesOf = (type: string): string => `export const ${type}Scenes = {
  basics: { ユーザは押す: empty, システムは確かめる: empty },
  alternatives: empty,
  goals: { システムは出す: empty }
} satisfies Scenes
export type ${type}Scenes = typeof ${type}Scenes
export class ${type}Scenario extends Scenario<${type}Scenes, ResponseDirective> {}
`

/** 試験の規約の文（実物の rules/typescript.md は、読まない） */
const RULES: RulesSource = {
  name: "@robustive/robustive-harness-ts",
  version: "9.9.9",
  text: "# 決まり\n"
}

/** 決まった値の io。cwd は、設定を探すフォルダ。ask を渡せば、端末として訊く */
function ioOf(cwd: string, ask?: (q: string) => string | null) {
  const stdout: string[] = []
  const stderr: string[] = []
  const io: Io = {
    stdout: (t) => stdout.push(t),
    stderr: (t) => stderr.push(t),
    now: () => "2026-12-17 00:00 +09:00",
    git: () => null,
    cwd: () => cwd,
    rulesSource: () => RULES,
    ...(ask === undefined ? {} : { ask })
  }
  return { io, out: () => stdout.join(""), err: () => stderr.join("") }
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

/** 画面のまとまり（web か mobile）の、画面の一覧と、サインインの画面（同じ名前のファイル） */
function writeScreens(app: string, env: string, label: string, body: string): void {
  write(
    join(app, "src", env, "views.ts"),
    `import SignIn from "./SignIn"
declare function defineViews<B>(b: B, specs: { [K in keyof B]?: { component: unknown } }): B
const Boundaries = { signIn: { name: "${label}" } } as const
export const Views = defineViews(Boundaries, { signIn: { component: SignIn } })
`
  )
  write(
    join(app, "src", env, "SignIn.tsx"),
    `declare function trigger(x: unknown): void
declare const R: any
${body}
export default {}
`
  )
}

const SIGN_IN = "export function go() { trigger(R.account.signIn.basics.ユーザは押す()) }"
const GOOGLE =
  "export function google() { trigger(R.account.googleOnMobile.basics.ユーザは押す()) }"
const SEND = "export function send() { trigger(R.messaging.send.basics.ユーザは押す()) }"

/**
 * 小さなプロダクト: ドメイン 2 つ（account: signIn、googleOnMobile。messaging: send）。web と mobile の画面のフォルダに、
 * 同じ名前の画面のファイル（SignIn.tsx）と、それぞれの Views。共通の層（src/shared）は、どの environment でも読む
 */
function setup(environments = DEFAULT_ENVS, extra = ""): string {
  const app = freshDir()
  write(join(app, "uc", "account", "signIn.ts"), scenesOf("SignIn"))
  write(join(app, "uc", "account", "googleOnMobile.ts"), scenesOf("GoogleOnMobile"))
  write(join(app, "uc", "messaging", "send.ts"), scenesOf("Send"))
  write(join(app, "src", "shared", "note.ts"), `export const note = 1\n`)
  writeScreens(app, "web", "Webのサインイン", `${SIGN_IN}\n${SEND}`)
  writeScreens(app, "mobile", "スマホのサインイン", `${SIGN_IN}\n${GOOGLE}`)
  write(
    join(app, "tsconfig.json"),
    JSON.stringify({
      compilerOptions: { strict: true, noEmit: true, jsx: "preserve", types: [] },
      include: ["src/**/*.ts", "src/**/*.tsx"]
    })
  )
  write(
    join(app, "robustive.config.ts"),
    `import { defineConfig } from "@robustive/robustive-harness-ts"
export default defineConfig({
  usecases: "uc",
  source: ["src/shared"],
  project: "tsconfig.json",
  out: "diagrams",${extra}
  environments: ${environments}
})
`
  )
  return app
}

const DEFAULT_ENVS = `{
    web: { source: ["src/web"], exclude: ["account/googleOnMobile"] },
    mobile: { source: ["src/mobile"], exclude: ["messaging"] }
  }`

/** 図のファイルの、バウンダリの名前（show の出力から） */
function boundaryNames(app: string, svg: string): string[] {
  const r = ioOf(app)
  expect(run(["show", join(app, svg)], r.io)).toBe(0)
  return [...r.out().matchAll(/'boundary:[^']*'\s+boundary\s+\S+\s+\S+\s+"([^"]*)"/g)].map(
    (m) => m[1] ?? ""
  )
}

describe("environment の設定を読む（SPEC 8.2.1 節）", () => {
  it("名前の形、空、知らない欄、頭だけの欄、型の違う値、exclude の形と重なりは、どれかを言って、使い方の誤り（2）", () => {
    const cases: [string, string][] = [
      [`{}`, "environments is empty"],
      [`[]`, "environments must be"],
      [`{ Web: {} }`, "the environment name Web does not match the form"],
      [`{ "1web": {} }`, "the environment name 1web does not match the form"],
      [`{ web_app: {} }`, "the environment name web_app does not match the form"],
      [`{ web: 1 }`, "environments.web must be"],
      [`{ web: { foo: 1 } }`, "unknown field: environments.web.foo"],
      [`{ web: { out: "x" } }`, "environments.web.out cannot be written in an environment"],
      [`{ web: { project: "x" } }`, "environments.web.project cannot be written in an environment"],
      [`{ web: { source: "src/web" } }`, "environments.web.source must be"],
      [`{ web: { views: "" } }`, "environments.web.views must be"],
      [
        `{ web: { entries: [{ boundary: "MCP" }] } }`,
        "missing required field environments.web.entries[0].actor"
      ],
      [`{ web: { exclude: "account" } }`, "environments.web.exclude must be"],
      [
        `{ web: { exclude: ["a/b/c"] } }`,
        "environments.web.exclude: a/b/c does not match the form"
      ],
      [`{ web: { exclude: ["/a"] } }`, "environments.web.exclude: /a does not match the form"],
      [
        `{ web: { exclude: ["account", "account"] } }`,
        "environments.web.exclude: account appears twice"
      ]
    ]
    for (const [envs, message] of cases) {
      const app = setup(envs)
      const r = ioOf(app)
      expect(run(["visualize"], r.io), envs).toBe(2)
      expect(r.err()).toContain(message)
      expect(existsSync(join(app, "diagrams"))).toBe(false)
    }
  })

  it("exclude が定義に無い名前と、全部を外すことは、定義のファイルを探したあとで、使い方の誤り（2）", () => {
    const cases: [string, string][] = [
      [
        `{ web: { exclude: ["shop"] } }`,
        "environments.web.exclude: shop is not in the definitions (no such domain or use case)"
      ],
      [
        `{ web: { exclude: ["account/nope"] } }`,
        "environments.web.exclude: account/nope is not in the definitions (no such use case)"
      ],
      [
        `{ web: { exclude: ["shop/signIn"] } }`,
        "environments.web.exclude: shop/signIn is not in the definitions (no such use case)"
      ],
      [
        `{ web: {}, mobile: { exclude: ["account", "messaging"] } }`,
        "environments.mobile.exclude excludes every use case"
      ]
    ]
    for (const [envs, message] of cases) {
      const app = setup(envs)
      for (const command of ["visualize", "check", "update"]) {
        const r = ioOf(app)
        expect(run([command], r.io), `${command} ${envs}`).toBe(2)
        expect(r.err()).toContain(message)
      }
      // --env で、ほかの environment だけを流すときも、全部の environment を確かめる
      const one = ioOf(app)
      expect(run(["check", "--env", "web"], one.io)).toBe(2)
      expect(existsSync(join(app, "diagrams"))).toBe(false)
    }
  })

  it("ドメインの無いユースケースは、名前だけで外す（ファイルの並びの usecases も）", () => {
    const app = freshDir()
    write(join(app, "uc", "a.ts"), scenesOf("A"))
    write(join(app, "uc", "b.ts"), scenesOf("B"))
    write(
      join(app, "robustive.config.ts"),
      `export default {
  usecases: ["uc/a.ts", "uc/b.ts"],
  out: "diagrams",
  environments: { one: { exclude: ["a"] }, two: {} }
}
`
    )
    expect(run(["visualize"], ioOf(app).io)).toBe(0)
    expect([...filesOf(join(app, "diagrams")).keys()]).toEqual([
      "README.md",
      join("one", "README.md"),
      join("one", "b.robustive.svg"),
      join("two", "README.md"),
      join("two", "a.robustive.svg"),
      join("two", "b.robustive.svg")
    ])
  })
})

describe("environment ごとに、図を作る（SPEC 8.2.1 節）", () => {
  it("それぞれの Views の名前のバウンダリになる。exclude はドメインごと、ユースケースごと。出し先は <out>/<名前>、まとめの目次", () => {
    const app = setup()
    const r = ioOf(app)
    expect(run(["visualize"], r.io)).toBe(0)
    expect([...filesOf(join(app, "diagrams")).keys()]).toEqual([
      "README.md",
      join("mobile", "README.md"),
      join("mobile", "account", "README.md"),
      join("mobile", "account", "googleOnMobile.robustive.svg"),
      join("mobile", "account", "signIn.robustive.svg"),
      join("web", "README.md"),
      join("web", "account", "README.md"),
      join("web", "account", "signIn.robustive.svg"),
      join("web", "messaging", "README.md"),
      join("web", "messaging", "send.robustive.svg")
    ])
    // 同じ名前の画面のファイルでも、environment ごとの Views の名前
    expect(boundaryNames(app, "diagrams/web/account/signIn.robustive.svg")).toContain(
      "Webのサインイン"
    )
    expect(boundaryNames(app, "diagrams/mobile/account/signIn.robustive.svg")).toContain(
      "スマホのサインイン"
    )
    // まとめの目次は、設定に書いた順（名前の順でない）
    const summary = [
      TOC_MARK,
      "# ロバストネス図",
      "",
      "- [web](web/README.md)",
      "- [mobile](mobile/README.md)",
      ""
    ].join("\n")
    expect(readFileSync(join(app, "diagrams", "README.md"), "utf8")).toBe(summary)
    expect(buildEnvironmentsToc(["web", "mobile"])).toBe(summary)
    // 見出しの 1 行を出してから、今までの出力（設定に書いた順）
    const out = r.out()
    const d = join(relative(process.cwd(), app), "diagrams")
    const created = (env: string, domain: string, name: string) =>
      join(d, env, domain, `${name}.robustive.svg`)
    expect(out).toBe(
      [
        "# environment: web",
        "",
        "account",
        "  └─ signIn",
        `        [gen]: ${created("web", "account", "signIn")}`,
        "",
        "messaging",
        "  └─ send",
        `        [gen]: ${created("web", "messaging", "send")}`,
        "",
        "[gen] 2, [exists] 0",
        `[gen]: ${join(d, "web", "account", "README.md")}`,
        `[gen]: ${join(d, "web", "messaging", "README.md")}`,
        `[gen]: ${join(d, "web", "README.md")}`,
        "",
        "# environment: mobile",
        "",
        "account",
        "  ├─ googleOnMobile",
        `  │     [gen]: ${created("mobile", "account", "googleOnMobile")}`,
        "  └─ signIn",
        `        [gen]: ${created("mobile", "account", "signIn")}`,
        "",
        "[gen] 2, [exists] 0",
        `[gen]: ${join(d, "mobile", "account", "README.md")}`,
        `[gen]: ${join(d, "mobile", "README.md")}`,
        `[gen]: ${join(d, "README.md")}`,
        ""
      ].join("\n")
    )
    expect(out).not.toContain("deviated")
    // 流し直すと、全部が [exists]。INFO は、environment ごとに 1 度だけ
    const second = ioOf(app)
    expect(run(["visualize"], second.io)).toBe(0)
    const notice =
      '[INFO]: Scenarios that already have diagrams were left as they are (run "robustive update" to regenerate them)'
    expect(second.out()).toBe(
      [
        "# environment: web",
        "",
        "account",
        "  └─ signIn",
        `        [exists]: ${created("web", "account", "signIn")}`,
        "",
        "messaging",
        "  └─ send",
        `        [exists]: ${created("web", "messaging", "send")}`,
        "",
        "[gen] 0, [exists] 2",
        notice,
        "",
        "# environment: mobile",
        "",
        "account",
        "  ├─ googleOnMobile",
        `  │     [exists]: ${created("mobile", "account", "googleOnMobile")}`,
        "  └─ signIn",
        `        [exists]: ${created("mobile", "account", "signIn")}`,
        "",
        "[gen] 0, [exists] 2",
        notice,
        ""
      ].join("\n")
    )
    // 同じ設定から流し直しても、1 バイトも違わない（check は unchanged、--strict も通る）
    const before = filesOf(join(app, "diagrams"))
    const again = ioOf(app)
    expect(run(["update"], again.io)).toBe(0)
    expect(filesOf(join(app, "diagrams"))).toEqual(before)
    expect(again.out()).not.toContain("[gen]:")
    expect(run(["check", "--strict"], ioOf(app).io)).toBe(0)
  })

  it("environment の根の下は、environment の無い設定で out を <out>/<名前> にしたときと、1 バイトも違わない", () => {
    const app = setup()
    expect(run(["visualize"], ioOf(app).io)).toBe(0)
    // 同じ定義とコードを、environment の無い設定（web の分。source を足し、exclude の分の定義を除く）で流す
    const plain = freshDir()
    write(join(plain, "uc", "account", "signIn.ts"), scenesOf("SignIn"))
    write(join(plain, "uc", "messaging", "send.ts"), scenesOf("Send"))
    write(join(plain, "src", "shared", "note.ts"), `export const note = 1\n`)
    writeScreens(plain, "web", "Webのサインイン", `${SIGN_IN}\n${SEND}`)
    write(join(plain, "tsconfig.json"), readFileSync(join(app, "tsconfig.json"), "utf8"))
    write(
      join(plain, "robustive.config.ts"),
      `export default { usecases: "uc", source: ["src/shared", "src/web"], project: "tsconfig.json", out: "diagrams/web" }\n`
    )
    expect(run(["visualize"], ioOf(plain).io)).toBe(0)
    expect(filesOf(join(app, "diagrams", "web"))).toEqual(filesOf(join(plain, "diagrams", "web")))
  })

  it("views、trigger、navigate は、environment にあれば代わりに使い、entries は頭に足す", () => {
    const app = setup(`{
    web: { source: ["src/web"], exclude: ["account/googleOnMobile"], views: "Screens" },
    mobile: { source: ["src/mobile"], exclude: ["messaging"], entries: [{ boundary: "MCP", actor: "エージェント", files: ["src/mcp.ts"] }] }
  }`)
    write(
      join(app, "src", "mcp.ts"),
      `export const tool = () => R.account.signIn.basics.システムは確かめる()\ndeclare const R: any\n`
    )
    const r = ioOf(app)
    expect(run(["visualize"], r.io)).toBe(0)
    // web は、Screens を探す（無いので、ファイルの名前）
    expect(r.err()).toContain('the screen list "Screens" is not found in --source')
    expect(boundaryNames(app, "diagrams/web/account/signIn.robustive.svg")).toContain("SignIn")
    // mobile は、入口を足す
    expect(boundaryNames(app, "diagrams/mobile/account/signIn.robustive.svg")).toContain("MCP")
    expect(boundaryNames(app, "diagrams/web/account/signIn.robustive.svg")).not.toContain("MCP")
  })

  it("--env で 1 つだけを流す（まとめの目次は、全部を並べる）。設定に無い名前、environments の無い設定、設定の無い流し方は、2", () => {
    const app = setup()
    const r = ioOf(app)
    expect(run(["visualize", "--env", "mobile"], r.io)).toBe(0)
    expect(r.out()).toContain("# environment: mobile\n\n")
    expect(r.out()).not.toContain("# environment: web")
    expect(existsSync(join(app, "diagrams", "web"))).toBe(false)
    expect(readFileSync(join(app, "diagrams", "README.md"), "utf8")).toBe(
      buildEnvironmentsToc(["web", "mobile"])
    )
    const eq = ioOf(app)
    expect(run(["check", "--env=mobile"], eq.io)).toBe(0)
    expect(eq.out()).toContain("# environment: mobile\n\n")
    const unknown = ioOf(app)
    expect(run(["check", "--env", "tv"], unknown.io)).toBe(2)
    expect(unknown.err()).toContain("tv in --env is not among the environments")
    const twice = ioOf(app)
    expect(run(["check", "--env", "web", "--env", "mobile"], twice.io)).toBe(2)
    expect(twice.err()).toContain("--env given twice")
    // environments の無い設定
    const plain = freshDir()
    write(join(plain, "uc", "a.ts"), scenesOf("A"))
    write(join(plain, "robustive.config.ts"), `export default { usecases: "uc", out: "out" }\n`)
    const none = ioOf(plain)
    expect(run(["visualize", "--env", "web"], none.io)).toBe(2)
    expect(none.err()).toContain("has no environments, so --env cannot be passed")
    // 設定のファイルが無い
    const args = ioOf(freshDir())
    expect(run(["visualize", join(plain, "uc", "a.ts"), "--env", "web"], args.io)).toBe(2)
    expect(args.err()).toContain("--env goes with environments in a config file")
  })

  it("Scenes のファイルを渡せば、そのユースケースを、外していない environment の全部で流す", () => {
    const app = setup()
    const google = join(app, "uc", "account", "googleOnMobile.ts")
    const r = ioOf(app)
    expect(run(["visualize", google], r.io)).toBe(0)
    expect(r.out()).not.toContain("# environment: web")
    expect(r.out()).toContain("# environment: mobile\n\n")
    expect([...filesOf(join(app, "diagrams")).keys()]).toEqual([
      "README.md",
      join("mobile", "README.md"),
      join("mobile", "account", "README.md"),
      join("mobile", "account", "googleOnMobile.robustive.svg")
    ])
    const signIn = ioOf(app)
    expect(run(["visualize", join(app, "uc", "account", "signIn.ts")], signIn.io)).toBe(0)
    expect(signIn.out()).toContain("# environment: web\n\n")
    expect(signIn.out()).toContain("# environment: mobile\n\n")
    // 外した environment だけを --env で選ぶ
    const excluded = ioOf(app)
    expect(run(["check", google, "--env", "web"], excluded.io)).toBe(2)
    expect(excluded.err()).toContain("excluded by exclude in environment web")
  })
})

describe("check と update（SPEC 8.2.1 節）", () => {
  it("片方だけが regressed なら、両方を見てから 1。まとめの目次が無い・違うのは知らせ（--strict は 1）", () => {
    const app = setup()
    expect(run(["visualize"], ioOf(app).io)).toBe(0)
    // web の画面から、サインインの呼び出しを消す（web の signIn に、新しい赤）
    writeScreens(app, "web", "Webのサインイン", SEND)
    const r = ioOf(app)
    expect(run(["check"], r.io)).toBe(1)
    const out = r.out()
    // environment ごとに、ドメインごとの木と、数の行を 1 度
    expect(out).toBe(
      [
        "# environment: web",
        "",
        "account",
        "  └─ signIn",
        "        [regressed]: operation with no call site: basics/ユーザは押す",
        "",
        "messaging",
        "  └─ send",
        "        [unchanged]",
        "",
        "[resolved] 0, [deviated] 0, [regressed] 1, [unchanged] 1",
        "",
        "# environment: mobile",
        "",
        "account",
        "  ├─ googleOnMobile",
        "  │     [unchanged]",
        "  └─ signIn",
        "        [unchanged]",
        "",
        "[resolved] 0, [deviated] 0, [regressed] 0, [unchanged] 2",
        ""
      ].join("\n")
    )
    // mobile だけなら、0
    expect(run(["check", "--env", "mobile"], ioOf(app).io)).toBe(0)
    // update は、regressed の web の signIn を書き換えず 1。mobile は流す
    const u = ioOf(app)
    expect(run(["update"], u.io)).toBe(1)
    expect(
      u.out().startsWith("# environment: web\n\naccount\n  └─ signIn\n        [regressed]: ")
    ).toBe(true)
    expect(u.out()).toContain("\n\n# environment: mobile\n\n")
    expect(u.err()).toContain("regressed scenarios were not written: signIn")
    // 元に戻すと 0
    writeScreens(app, "web", "Webのサインイン", `${SIGN_IN}\n${SEND}`)
    expect(run(["check", "--strict"], ioOf(app).io)).toBe(0)
    // まとめの目次が無い
    rmSync(join(app, "diagrams", "README.md"))
    const missing = ioOf(app)
    expect(run(["check"], missing.io)).toBe(0)
    expect(missing.err()).toContain("no environments table of contents")
    const strict = ioOf(app)
    expect(run(["check", "--strict"], strict.io)).toBe(1)
    expect(strict.err()).toContain(
      "[ERROR]: --strict: the table of contents differs from the current diagrams (or is missing)"
    )
    // 違う（environments を入れ替えた古い目次）
    writeFileSync(join(app, "diagrams", "README.md"), buildEnvironmentsToc(["mobile", "web"]))
    const differs = ioOf(app)
    expect(run(["check"], differs.io)).toBe(0)
    expect(differs.err()).toContain(
      "the environments table of contents differs from the environments in the config"
    )
    // update が直す
    expect(run(["update"], ioOf(app).io)).toBe(0)
    expect(run(["check", "--strict"], ioOf(app).io)).toBe(0)
    // 印の無い README.md（人の文書）は、書き換えず、--strict でも落とさない
    writeFileSync(join(app, "diagrams", "README.md"), "# 手で書いた\n")
    const human = ioOf(app)
    expect(run(["update"], human.io)).toBe(0)
    expect(human.err()).toContain(
      "a README.md without the table of contents mark exists, so the environments table of contents is not written"
    )
    expect(readFileSync(join(app, "diagrams", "README.md"), "utf8")).toBe("# 手で書いた\n")
    expect(run(["check", "--strict"], ioOf(app).io)).toBe(0)
  })

  it("外したユースケースの図が、もうあれば、余る図として言う（消さない）", () => {
    const app = setup()
    expect(run(["visualize"], ioOf(app).io)).toBe(0)
    const stray = join(app, "diagrams", "web", "account", "googleOnMobile.robustive.svg")
    writeFileSync(
      stray,
      readFileSync(join(app, "diagrams", "mobile", "account", "googleOnMobile.robustive.svg"))
    )
    const r = ioOf(app)
    expect(run(["check"], r.io)).toBe(0)
    expect(r.out()).toContain(
      "account\n  ├─ googleOnMobile\n  │     [deviated]: diagram remains for a use case with no definition: googleOnMobile.robustive.svg\n"
    )
    expect(run(["update"], ioOf(app).io)).toBe(0)
    expect(existsSync(stray)).toBe(true)
  })

  it("端末の「書く前に訊く」は、environment ごと。全部を断れば、まとめの目次も書かない", () => {
    const app = setup()
    const asked: string[] = []
    const answers = ["n", "y"]
    const r = ioOf(app, (q) => (asked.push(q), answers.shift() ?? null))
    expect(run(["update"], r.io)).toBe(0)
    expect(asked.length).toBe(2)
    expect(existsSync(join(app, "diagrams", "web"))).toBe(false)
    expect(existsSync(join(app, "diagrams", "mobile", "account", "signIn.robustive.svg"))).toBe(
      true
    )
    expect(existsSync(join(app, "diagrams", "README.md"))).toBe(true)
    const other = setup()
    const none = ioOf(other, () => "n")
    expect(run(["update"], none.io)).toBe(0)
    expect(existsSync(join(other, "diagrams"))).toBe(false)
  })

  it("check の、規約の写しは、environment ごとに繰り返さず、1 回だけ見る", () => {
    const app = setup(DEFAULT_ENVS, `\n  rules: { out: ".claude/rules" },`)
    expect(run(["visualize"], ioOf(app).io)).toBe(0)
    const missing = ioOf(app)
    expect(run(["check"], missing.io)).toBe(1)
    // 規約の写し 2 つ（TypeScript と、定義のための規約）と、スキル。どれも 1 度だけ
    expect(missing.err().match(/no rules copy/g)?.length).toBe(2)
    expect(missing.err().match(/no skill copy/g)?.length).toBe(5)
    expect(run(["rules", "sync"], ioOf(app).io)).toBe(0)
    const r = ioOf(app)
    expect(run(["check"], r.io)).toBe(0)
    // 規約の写し 2 つ（TypeScript と、定義のための規約）と、スキル。どれも 1 度だけ
    expect(r.out().match(/\[ok\]: /g)?.length).toBe(3)
    // 規約の行は、終わりの environment の出力のあと
    expect(r.out().indexOf("[ok]: ")).toBeGreaterThan(r.out().indexOf("# environment: mobile"))
  })
})

describe("scaffold と rules は、environment を見ない（SPEC 8.2.1 節）", () => {
  it("environments のある設定でも、無い設定と同じ雛形を作る。--env は、使い方の誤り（2）", () => {
    const withEnvs = setup()
    const plain = setup(DEFAULT_ENVS)
    // plain から environments を除く
    write(
      join(plain, "robustive.config.ts"),
      readFileSync(join(plain, "robustive.config.ts"), "utf8").replace(
        /,\n {2}environments: [\s\S]*\n\}\)\n$/,
        "\n})\n"
      )
    )
    expect(readFileSync(join(plain, "robustive.config.ts"), "utf8")).not.toContain("environments")
    const a = ioOf(withEnvs)
    expect(run(["scaffold"], a.io)).toBe(0)
    const b = ioOf(plain)
    expect(run(["scaffold"], b.io)).toBe(0)
    const generated = (app: string) =>
      new Map(
        [...filesOf(join(app, "src")).entries()].filter(([p]) => p.startsWith("implementation"))
      )
    expect(generated(withEnvs).size).toBeGreaterThan(0)
    expect(generated(withEnvs)).toEqual(generated(plain))
    expect(a.out()).not.toContain("environment:")
    for (const argv of [
      ["scaffold", "--env", "web"],
      ["scaffold", "--env=web"],
      ["rules", "sync", "--env", "web"],
      ["rules", "check", "--env=web"]
    ]) {
      const r = ioOf(withEnvs)
      expect(run(argv, r.io), argv.join(" ")).toBe(2)
      expect(r.err()).toContain("does not look at environments, so --env cannot be passed")
    }
  })
})
