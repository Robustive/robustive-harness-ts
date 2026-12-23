import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, relative } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { run, type Io } from "../src/command.js"
import { definitionErrors } from "../src/core/index.js"
import { parseScenesSource } from "../src/read/scenes.js"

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
      expect(r.stderr).toContain(`unknown argument: ${arg}`)
    }
  })

  it("知らないコマンドと、コマンドの無いときは、符号 2", () => {
    expect(runCapture(["inspect", "a.ts"]).code).toBe(2)
    expect(runCapture([]).code).toBe(2)
  })

  it("古い名前 generate は、知らないコマンド（別名にしない。SPEC 8.5 節）", () => {
    const r = runCapture(["generate", "a.ts"])
    expect(r.code).toBe(2)
    expect(r.stderr).toContain("unknown command: generate")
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
    expect(r.stderr).toContain("go with --source")
    expect(runCapture(["visualize", "a.ts", "--views", "Pages"]).code).toBe(2)
    expect(runCapture(["visualize", "a.ts", "--views"]).stderr).toContain("--views has no value")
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
        `[ERROR]: ${typeForm}: OrderScenes: definitions in the type form (type XxxScenes = { basics: … }) are not read. Rewrite them in the value form (export const XxxScenes = { basics: { … }, alternatives: …, goals: … } satisfies Scenes, and export type XxxScenes = typeof XxxScenes; scene values are withValues<{ … }>() or empty; from Robustive-ts 1.3.0)\n`
      )
      expect(existsSync(out), command).toBe(false)
    }
  })

  it("定義が 1 つも無いファイルは、値で書く形の定義が無い、と言う", () => {
    const r = runCapture(["visualize", none, "--out", join(dir, "out-none")])
    expect(r.code).toBe(1)
    expect(r.stderr).toContain(
      `[ERROR]: ${none}: no Scenes definition (export const XxxScenes = { basics: … } satisfies Scenes)\n`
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
    "unread scene expressions (2):\n",
    `  ${helpers}:1: order: goals/システムは出す — this file has no handler table for order\n`,
    "    [HINT]: move it into a behavior handler of order (a handler with a key)\n",
    `  ${helpers}:2: order: alternatives/システムは断る — this file has no handler table for order\n`,
    "    [HINT]: move it into a behavior handler of order (a handler with a key)\n"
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
    expect(r.stderr).not.toContain("unread scene expressions")
  })
})

describe("同じ名前のシーン（SPEC 4.7 節。decisions/042）は、定義の誤りとして、どの命令でも言い、check を 1 にする", () => {
  const dir = mkdtempSync(join(tmpdir(), "robustive-twin-scenes-"))
  afterAll(() => rmSync(dir, { recursive: true, force: true }))
  const RULE =
    " (a scene name is unique across the scenario; if the processing differs, give them different names)"
  const FIX =
    "[HINT]: if the processing differs, give the scenes different names (if it is the same, make it one scene and connect it with @next)\n"
  /** basics と alternatives に、同じ名前のシーン（TypeScript だけのユースケース） */
  const withAlternatives = `export const SaveScenes = {
  basics: {
    ユーザは保存を頼む: empty,
    /** @next 失敗した場合_システムは知らせる */
    システムはデータを保存する: empty
  },
  alternatives: {
    失敗した場合_システムは知らせる: empty,
    システムはデータを保存する: empty
  },
  goals: {
    システムは保存を終える: empty
  }
} satisfies Scenes
export type SaveScenes = typeof SaveScenes
`
  /** basics と goals に、同じ名前のシーン */
  const withGoals = `export const SaveScenes = {
  basics: {
    ユーザは保存を頼む: empty,
    システムはデータを保存する: empty
  },
  alternatives: {},
  goals: {
    システムはデータを保存する: empty
  }
} satisfies Scenes
export type SaveScenes = typeof SaveScenes
export class SaveScenario extends Scenario<SaveScenes, ResponseDirective> {}
`

  function ioOf() {
    const stdout: string[] = []
    const stderr: string[] = []
    const io: Io = {
      stdout: (t) => stdout.push(t),
      stderr: (t) => stderr.push(t),
      now: () => "2026-12-22 00:00 +09:00",
      git: () => null
    }
    return { io, out: () => stdout.join(""), err: () => stderr.join("") }
  }
  const count = (text: string, part: string): number => text.split(part).length - 1

  it("basics と alternatives: visualize と update は言うだけ（0）。check は、--strict でなくても 1。まとめは、@next の誤りと分けて、直し方つき", () => {
    const d = join(dir, "alternatives")
    mkdirSync(d)
    const scenes = join(d, "save.ts")
    writeFileSync(scenes, withAlternatives)
    const args = [scenes, "--out", join(d, "diagrams")]
    const line = `[WARN]: ${scenes}: SaveScenes: alternatives/システムはデータを保存する: a scene with the same name is also in basics${RULE}\n`

    const v = ioOf()
    expect(run(["visualize", ...args], v.io)).toBe(0)
    expect(count(v.err(), line)).toBe(1)
    expect(v.err()).not.toContain("[ERROR]: the definitions have scenes with the same name")

    const u = ioOf()
    expect(run(["update", ...args], u.io)).toBe(0)
    expect(count(u.err(), line)).toBe(1)

    const c = ioOf()
    expect(run(["check", ...args], c.io)).toBe(1)
    expect(count(c.err(), line)).toBe(1)
    expect(c.err()).toContain(
      `[ERROR]: the definitions have scenes with the same name (1; see the warnings above)\n${FIX}`
    )
    expect(c.err()).not.toContain("[ERROR]: the definitions have @next errors")
    expect(c.out()).toBe(
      "  └─ save\n        [unchanged]\n\n[resolved] 0, [deviated] 0, [regressed] 0, [unchanged] 1\n"
    )
  })

  it("3 つのコースにあれば、あとの 2 つのそれぞれで、basics にもある、と言う（シーンの順。@next の誤りと並ぶ）", () => {
    const [usecase] = parseScenesSource(
      "triple.ts",
      `export const TripleScenes = {
  basics: {
    ユーザは頼む: empty,
    /** @next 無いシーン */
    システムは保存する: empty
  },
  alternatives: {
    システムは保存する: empty
  },
  goals: {
    システムは保存する: empty
  }
} satisfies Scenes
export type TripleScenes = typeof TripleScenes
`
    ).usecases
    expect(definitionErrors(usecase!)).toEqual([
      'basics/システムは保存する: the @next scene "無いシーン" is not found',
      `alternatives/システムは保存する: a scene with the same name is also in basics${RULE}`,
      `goals/システムは保存する: a scene with the same name is also in basics${RULE}`
    ])
  })

  it("basics と goals: 設定で流しても、visualize、check、scaffold が、同じ文を 1 度だけ言う。check だけが 1", () => {
    const d = join(dir, "goals")
    mkdirSync(join(d, "uc", "shop"), { recursive: true })
    writeFileSync(join(d, "uc", "shop", "save.ts"), withGoals)
    const config = join(d, "robustive.config.ts")
    writeFileSync(
      config,
      `import { defineConfig } from "@robustive/robustive-harness-ts"
export default defineConfig({ usecases: "uc", out: "diagrams" })
`
    )
    const shown = join(relative(process.cwd(), d), "uc", "shop", "save.ts")
    const line = `[WARN]: ${shown}: SaveScenes: goals/システムはデータを保存する: a scene with the same name is also in basics${RULE}\n`
    for (const command of ["visualize", "check", "scaffold"]) {
      const r = ioOf()
      expect(run([command, "--config", config], r.io), command).toBe(command === "check" ? 1 : 0)
      expect(count(r.err(), line), command).toBe(1)
      if (command === "check") {
        expect(r.err()).toContain(
          `[ERROR]: the definitions have scenes with the same name (1; see the warnings above)\n${FIX}`
        )
      }
    }
  })
})

describe("定義の @next の誤り（SPEC 4.7 節、8.4 節）は、どの命令でも言い、check を 1 にする", () => {
  const dir = mkdtempSync(join(tmpdir(), "robustive-next-errors-"))
  afterAll(() => rmSync(dir, { recursive: true, force: true }))
  /** 誤り 3 つ（見つからない @next、やめた @from、goals の @next）。操作が 2 つなので、図は 2 枚以上に分かれる */
  const scenesText = `export const HelloScenes = {
  basics: {
    ユーザはHelloを送る: empty,
    /** @next 無いシーン */
    システムは確かめる: empty,
    ユーザは別の操作をする: empty,
    システムは返事をする: empty
  },
  alternatives: {
    /** @from システムは確かめる */
    NGの場合_システムは断る: empty
  },
  goals: {
    /** @next NGの場合_システムは断る */
    システムは終える: empty
  }
} satisfies Scenes
export type HelloScenes = typeof HelloScenes
export class HelloScenario extends Scenario<HelloScenes, ResponseDirective> {}
`
  const errorsOf = (file: string): string[] => [
    `[WARN]: ${file}: HelloScenes: basics/システムは確かめる: the @next scene "無いシーン" is not found\n`,
    `[WARN]: ${file}: HelloScenes: alternatives/NGの場合_システムは断る: @from is no longer supported (write @next NGの場合_システムは断る on the source scene "システムは確かめる")\n`,
    `[WARN]: ${file}: HelloScenes: goals/システムは終える: @next cannot be written on a goals scene\n`
  ]
  const FAILED = "[ERROR]: the definitions have @next errors (3; see the warnings above)\n"
  /** 誤りの行が、それぞれ 1 度だけ、この順に出ているか */
  const expectOnce = (stderr: string, lines: readonly string[], label: string): void => {
    let at = -1
    for (const line of lines) {
      expect(stderr.split(line).length - 1, `${label}: ${line}`).toBe(1)
      const i = stderr.indexOf(line)
      expect(i, `${label}: 並び`).toBeGreaterThan(at)
      at = i
    }
  }

  function ioOf() {
    const stdout: string[] = []
    const stderr: string[] = []
    const io: Io = {
      stdout: (t) => stdout.push(t),
      stderr: (t) => stderr.push(t),
      now: () => "2026-12-17 00:00 +09:00",
      git: () => null
    }
    return { io, out: () => stdout.join(""), err: () => stderr.join("") }
  }

  it("引数で流す: visualize、update、check とも言う（図が 2 枚以上でも 1 度）。check だけが 1。ほかの出力は変えない", () => {
    const d = join(dir, "args")
    mkdirSync(d)
    const scenes = join(d, "hello.ts")
    writeFileSync(scenes, scenesText)
    const out = join(d, "diagrams")
    const args = [scenes, "--out", out]

    const v = ioOf()
    expect(run(["visualize", ...args], v.io)).toBe(0)
    expectOnce(v.err(), errorsOf(scenes), "visualize")
    expect(v.err()).not.toContain(FAILED)
    expect(readdirSync(out).filter((f) => f.endsWith(".svg")).length).toBeGreaterThan(1)

    const u = ioOf()
    expect(run(["update", ...args], u.io)).toBe(0)
    expectOnce(u.err(), errorsOf(scenes), "update")
    expect(u.err()).not.toContain(FAILED)

    const c = ioOf()
    expect(run(["check", ...args], c.io)).toBe(1)
    expectOnce(c.err(), [...errorsOf(scenes), FAILED], "check")
    // 違いの種類と数の行は、変えない（この誤りを、regressed に数えない）
    expect(c.out()).toBe(
      "  └─ hello\n        [unchanged]\n\n[resolved] 0, [deviated] 0, [regressed] 0, [unchanged] 1\n"
    )

    const strict = ioOf()
    expect(run(["check", ...args, "--strict"], strict.io)).toBe(1)
    expectOnce(strict.err(), [...errorsOf(scenes), FAILED], "check --strict")
    expect(strict.err()).not.toContain("[ERROR]: --strict")
  })

  it("誤りが無ければ、check は 0 で、誤りの行を出さない", () => {
    const d = join(dir, "clean")
    mkdirSync(d)
    const scenes = join(d, "hello.ts")
    writeFileSync(
      scenes,
      scenesText
        .replace("/** @next 無いシーン */", "/** @next NGの場合_システムは断る */")
        .replace("/** @from システムは確かめる */\n", "")
        .replace("/** @next NGの場合_システムは断る */\n    システムは終える", "システムは終える")
    )
    const args = [scenes, "--out", join(d, "diagrams")]
    expect(run(["visualize", ...args], ioOf().io)).toBe(0)
    const c = ioOf()
    expect(run(["check", ...args], c.io)).toBe(0)
    expect(c.err()).not.toContain("@next")
    expect(c.err()).not.toContain("@from")
  })

  it("設定で流す（environment が 2 つ）: どの命令も、同じ誤りを 1 度だけ言う。check は 1、scaffold の符号は変えない", () => {
    const d = join(dir, "config")
    mkdirSync(join(d, "uc", "shop"), { recursive: true })
    const scenes = join(d, "uc", "shop", "hello.ts")
    writeFileSync(scenes, scenesText)
    const config = join(d, "robustive.config.ts")
    writeFileSync(
      config,
      `import { defineConfig } from "@robustive/robustive-harness-ts"
export default defineConfig({
  usecases: "uc",
  out: "diagrams",
  environments: { web: {}, mobile: {} }
})
`
    )
    const shown = join(relative(process.cwd(), d), "uc", "shop", "hello.ts")
    for (const command of ["visualize", "update", "check", "scaffold"]) {
      const r = ioOf()
      const code = run([command, "--config", config], r.io)
      expect(code, command).toBe(command === "check" ? 1 : 0)
      const errors = errorsOf(shown)
      expectOnce(r.err(), command === "check" ? [...errors, FAILED] : errors, command)
      if (command !== "check") expect(r.err(), command).not.toContain(FAILED)
    }
  })
})
