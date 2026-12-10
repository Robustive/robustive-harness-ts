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
    for (const arg of ["--behavior", "--relayout", "--project", "--presentation", "-x"]) {
      const r = runCapture(["generate", "a.ts", arg])
      expect(r.code).toBe(2)
      expect(r.stderr).toContain(`知らない引数: ${arg}`)
    }
  })

  it("知らないコマンドと、コマンドの無いときは、符号 2", () => {
    expect(runCapture(["check", "a.ts"]).code).toBe(2)
    expect(runCapture([]).code).toBe(2)
  })

  it("ファイルが無い、--out に値が無いときは、符号 2", () => {
    expect(runCapture(["generate"]).code).toBe(2)
    expect(runCapture(["generate", "a.ts", "--out"]).code).toBe(2)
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
