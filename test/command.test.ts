import { describe, expect, it } from "vitest"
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
