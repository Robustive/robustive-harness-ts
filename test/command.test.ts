import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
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
      const r = runCapture(["generate", "a.ts", arg])
      expect(r.code).toBe(2)
      expect(r.stderr).toContain(`知らない引数: ${arg}`)
    }
  })

  it("知らないコマンドと、コマンドの無いときは、符号 2", () => {
    expect(runCapture(["inspect", "a.ts"]).code).toBe(2)
    expect(runCapture([]).code).toBe(2)
  })

  it("ファイルが無い、値を取る引数に値が無いときは、符号 2", () => {
    expect(runCapture(["generate"]).code).toBe(2)
    expect(runCapture(["generate", "a.ts", "--out"]).code).toBe(2)
    expect(runCapture(["generate", "a.ts", "--project"]).code).toBe(2)
    expect(runCapture(["generate", "a.ts", "--source", "--out", "x"]).code).toBe(2)
    expect(runCapture(["generate", "a.ts", "--out", "x", "--out", "y"]).code).toBe(2)
  })

  it("--max-width は、0 以上の整数だけ受ける", () => {
    expect(runCapture(["generate", "a.ts", "--max-width", "-1"]).code).toBe(2)
    expect(runCapture(["generate", "a.ts", "--max-width", "wide"]).code).toBe(2)
    expect(runCapture(["generate", "a.ts", "--max-width=1.5"]).stderr).toContain("--max-width")
    // 値が正しければ、引数の誤りにはならない（ファイルが無いので、符号 1）
    expect(runCapture(["generate", "no/such/file.ts", "--max-width", "0"]).code).toBe(1)
  })

  it("--trigger、--navigate、--views は、--source が無ければ断る", () => {
    const r = runCapture(["generate", "a.ts", "--trigger", "start"])
    expect(r.code).toBe(2)
    expect(r.stderr).toContain("--source と一緒に使う")
    expect(runCapture(["generate", "a.ts", "--views", "Pages"]).code).toBe(2)
    expect(runCapture(["generate", "a.ts", "--views"]).stderr).toContain("--views に、値が無い")
  })

  it("読めないファイルは、符号 1", () => {
    const r = runCapture(["generate", "no/such/file.ts", "--out", "no/such/out"])
    expect(r.code).toBe(1)
    expect(r.stderr).toContain("no/such/file.ts")
  })

  it("--help は、使い方を出す", () => {
    const r = runCapture(["--help"])
    expect(r.code).toBe(0)
    expect(r.stdout).toContain("robustive-d generate")
  })
})

describe("読めなかった、シーンを作る式の一覧（SPEC 4.8 節）", () => {
  const dir = mkdtempSync(join(tmpdir(), "robustive-d-command-"))
  afterAll(() => rmSync(dir, { recursive: true, force: true }))
  const scenes = join(dir, "order.ts")
  writeFileSync(
    scenes,
    `type Empty = Record<string, never>
export type OrderScenes = {
  basics: { ユーザは押す: Empty; システムは確かめる: Empty }
  alternatives: {
    /** @from システムは確かめる */
    システムは断る: Empty
  }
  goals: { システムは出す: Empty; システムは知らせる: Empty }
}
`
  )
  const src = join(dir, "src")
  mkdirSync(src)
  const helpers = join(src, "helpers.ts")
  writeFileSync(
    helpers,
    `export const toGoal = () => R.shop.order.goals.システムは出す()
export const deny = () => R.shop.order.alternatives.システムは断る()
export const notify = () => R.shop.order.goals.システムは知らせる()
`
  )
  writeFileSync(
    join(src, "order.behavior.ts"),
    `const { basics: B } = R.shop.order.keys
export const behavior = {
  [B.ユーザは押す]: () => scenario.just(scenario.basics.システムは確かめる()),
  [B.システムは確かめる]: () => scenario.just(scenario.goals.システムは知らせる())
}
`
  )
  writeFileSync(join(src, "Order.tsx"), `trigger(R.shop.order.basics.ユーザは押す())\n`)
  const out = join(dir, "diagrams")
  const args = [scenes, "--source", src, "--out", out]
  const list = [
    "読めなかった、シーンを作る式（1）:\n",
    `  ${helpers}:1: order: goals/システムは出す — このファイルに、order の処理の表が無い\n`,
    "    直し方: order の振る舞いの処理（鍵のある処理）の中に移す。または、定義の「システムは出す」に @from を書く\n",
    "@from で補った、読めなかった式: 1（定義の @from: 1）\n",
    "もう線のあるシーンを作る、読めなかった式: 1\n"
  ].join("")

  it("generate と check の終わりに、一覧と、@from の数と、もう線のあるシーンの数を出す。警告なので、終わりの符号は変えない", () => {
    const generated = runCapture(["generate", ...args])
    expect(generated.code).toBe(0)
    expect(generated.stderr.endsWith(list)).toBe(true)
    const checked = runCapture(["check", ...args])
    expect(checked.code).toBe(0)
    expect(checked.stderr.endsWith(list)).toBe(true)
  })

  it("--source が無ければ、一覧を出さない", () => {
    const r = runCapture(["generate", scenes, "--out", join(dir, "plain")])
    expect(r.code).toBe(0)
    expect(r.stderr).not.toContain("読めなかった、シーンを作る式")
    expect(r.stderr).not.toContain("@from で補った")
    expect(r.stderr).not.toContain("もう線のある")
  })
})
