import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { run } from "../src/command.js"

function runCapture(argv: string[]) {
  const stdout: string[] = []
  const stderr: string[] = []
  const code = run(argv, { stdout: (t) => stdout.push(t), stderr: (t) => stderr.push(t) })
  return { code, stdout: stdout.join(""), stderr: stderr.join("") }
}

describe("run", () => {
  it("知らない引数は、断る（符号 2）", () => {
    for (const arg of ["--behavior", "--presentation", "-x"]) {
      const r = runCapture(["visualize", "a.ts", arg])
      expect(r.code).toBe(2)
      expect(r.stderr).toContain(`知らない引数: ${arg}`)
    }
  })

  it("知らないコマンドと、コマンドの無いときは、符号 2", () => {
    expect(runCapture(["inspect", "a.ts"]).code).toBe(2)
    expect(runCapture([]).code).toBe(2)
  })

  it("古い名前 generate は、知らないコマンド（別名にしない。SPEC 8.5 節）", () => {
    const r = runCapture(["generate", "a.ts"])
    expect(r.code).toBe(2)
    expect(r.stderr).toContain("知らないコマンド: generate")
  })

  it("ファイルが無い、値を取る引数に値が無いときは、符号 2", () => {
    expect(runCapture(["visualize"]).code).toBe(2)
    expect(runCapture(["visualize", "a.ts", "--out"]).code).toBe(2)
    expect(runCapture(["visualize", "a.ts", "--project"]).code).toBe(2)
    expect(runCapture(["visualize", "a.ts", "--source", "--out", "x"]).code).toBe(2)
    expect(runCapture(["visualize", "a.ts", "--out", "x", "--out", "y"]).code).toBe(2)
  })

  it("--max-width は、0 以上の整数だけ受ける", () => {
    expect(runCapture(["visualize", "a.ts", "--max-width", "-1"]).code).toBe(2)
    expect(runCapture(["visualize", "a.ts", "--max-width", "wide"]).code).toBe(2)
    expect(runCapture(["visualize", "a.ts", "--max-width=1.5"]).stderr).toContain("--max-width")
    // 値が正しければ、引数の誤りにはならない（ファイルが無いので、符号 1）
    expect(runCapture(["visualize", "no/such/file.ts", "--max-width", "0"]).code).toBe(1)
  })

  it("--trigger、--navigate、--views は、--source が無ければ断る", () => {
    const r = runCapture(["visualize", "a.ts", "--trigger", "start"])
    expect(r.code).toBe(2)
    expect(r.stderr).toContain("--source と一緒に使う")
    expect(runCapture(["visualize", "a.ts", "--views", "Pages"]).code).toBe(2)
    expect(runCapture(["visualize", "a.ts", "--views"]).stderr).toContain("--views に、値が無い")
  })

  it("読めないファイルは、符号 1", () => {
    const r = runCapture(["visualize", "no/such/file.ts", "--out", "no/such/out"])
    expect(r.code).toBe(1)
    expect(r.stderr).toContain("no/such/file.ts")
  })

  it("--help は、使い方を出す", () => {
    const r = runCapture(["--help"])
    expect(r.code).toBe(0)
    expect(r.stdout).toContain("robustive visualize")
  })
})

describe("型で書く形の定義（SPEC 4.1 節。Robustive-ts 1.2.0 まで）は、読まない", () => {
  const dir = mkdtempSync(join(tmpdir(), "robustive-type-form-"))
  afterAll(() => rmSync(dir, { recursive: true, force: true }))
  const typeForm = join(dir, "order.ts")
  writeFileSync(
    typeForm,
    `import type { Empty } from "@robustive/robustive-ts"
export type OrderScenes = {
  basics: { ユーザは押す: { id: string }; システムは確かめる: Empty }
  alternatives: Empty
  goals: { システムは出す: Empty }
}
`
  )
  const none = join(dir, "none.ts")
  writeFileSync(none, `export const x = 1\n`)

  it("型で書く形しか無いファイルは、誤り（1）。値で書く形に直すことを言う。図を書かない", () => {
    for (const command of ["visualize", "check"]) {
      const out = join(dir, `out-${command}`)
      const r = runCapture([command, typeForm, "--out", out])
      expect(r.code, command).toBe(1)
      expect(r.stderr, command).toContain(
        `誤り: ${typeForm}: OrderScenes: 型で書く形の定義（type XxxScenes = { basics: … }）は、読まない。値で書く形（export const XxxScenes = { basics: { … }, alternatives: …, goals: … } satisfies Scenes と、export type XxxScenes = typeof XxxScenes。シーンの値は withValues<{ … }>() か empty。Robustive-ts 1.3.0 から）に直す\n`
      )
      expect(existsSync(out), command).toBe(false)
    }
  })

  it("定義が 1 つも無いファイルは、値で書く形の定義が無い、と言う", () => {
    const r = runCapture(["visualize", none, "--out", join(dir, "out-none")])
    expect(r.code).toBe(1)
    expect(r.stderr).toContain(
      `誤り: ${none}: Scenes の定義（export const XxxScenes = { basics: … } satisfies Scenes）が無い\n`
    )
  })
})

describe("読めなかった、シーンを作る式の一覧（SPEC 4.8 節）", () => {
  const dir = mkdtempSync(join(tmpdir(), "robustive-command-"))
  afterAll(() => rmSync(dir, { recursive: true, force: true }))
  const scenes = join(dir, "order.ts")
  writeFileSync(
    scenes,
    `import { empty, withValues, type Scenes } from "@robustive/robustive-ts"
export const OrderScenes = {
  basics: {
    ユーザは押す: empty,
    /** @next システムは断る */
    システムは確かめる: empty
  },
  alternatives: { システムは断る: empty },
  goals: { システムは出す: empty }
} satisfies Scenes
export type OrderScenes = typeof OrderScenes
`
  )
  const src = join(dir, "src")
  mkdirSync(src)
  const helpers = join(src, "helpers.ts")
  writeFileSync(
    helpers,
    `export const toGoal = () => R.shop.order.goals.システムは出す()
export const deny = () => R.shop.order.alternatives.システムは断る()
`
  )
  writeFileSync(
    join(src, "order.behavior.ts"),
    `const { basics: B } = R.shop.order.keys
export const behavior = {
  [B.ユーザは押す]: () => scenario.just(scenario.basics.システムは確かめる())
}
`
  )
  writeFileSync(join(src, "Order.tsx"), `trigger(R.shop.order.basics.ユーザは押す())\n`)
  const out = join(dir, "diagrams")
  const args = [scenes, "--source", src, "--out", out]
  const list = [
    "読めなかった、シーンを作る式（2）:\n",
    `  ${helpers}:1: order: goals/システムは出す — このファイルに、order の処理の表が無い\n`,
    "    直し方: order の振る舞いの処理（鍵のある処理）の中に移す\n",
    `  ${helpers}:2: order: alternatives/システムは断る — このファイルに、order の処理の表が無い\n`,
    "    直し方: order の振る舞いの処理（鍵のある処理）の中に移す\n"
  ].join("")

  it("visualize と check の終わりに、一覧を出す（@next の行き先のシーンも言う）。警告なので、終わりの符号は変えない", () => {
    const generated = runCapture(["visualize", ...args])
    expect(generated.code).toBe(0)
    expect(generated.stderr.endsWith(list)).toBe(true)
    const checked = runCapture(["check", ...args])
    expect(checked.code).toBe(0)
    expect(checked.stderr.endsWith(list)).toBe(true)
  })

  it("--source が無ければ、一覧を出さない", () => {
    const r = runCapture(["visualize", scenes, "--out", join(dir, "plain")])
    expect(r.code).toBe(0)
    expect(r.stderr).not.toContain("読めなかった、シーンを作る式")
  })
})
