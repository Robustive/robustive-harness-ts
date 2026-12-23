import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, relative } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { run, type Io } from "../src/command.js"
import { authorizationErrors, authorizationWarnings } from "../src/core/index.js"
import { parseScenesSource } from "../src/read/scenes.js"

// static authorizations の無い Scenario を、定義の誤りとして言う（SPEC 4.12 節、8.4 節）。中身を読み、読めなければ警告する

const SCENES = `import { empty, Scenario, type Scenes } from "@robustive/robustive-ts"
export const HelloScenes = {
  basics: { ユーザはHelloを送る: empty, システムは返事をする: empty },
  alternatives: empty,
  goals: { システムは終える: empty }
} satisfies Scenes
export type HelloScenes = typeof HelloScenes
`

const MESSAGE =
  "no static authorizations (write who can start it on the Scenario class; Robustive-ts 1.5.0)"

/** 定義のファイルの、誤りの文（parseScenesSource で読んで、authorizationErrors に渡す） */
const errorsOf = (text: string): string[] =>
  parseScenesSource("hello.ts", text).usecases.flatMap(authorizationErrors)

describe("authorizationErrors（定義を読む所と、純粋な関数）", () => {
  it("static authorizations のあるクラスは、言わない（readonly の有無、satisfies、get）", () => {
    for (const member of [
      `static readonly authorizations = { member: { basics: ["ユーザはHelloを送る"] } }`,
      `static authorizations = {}`,
      `static readonly authorizations = { member: {} } satisfies Authorizations<HelloScenes, ActorKind>`,
      `static get authorizations() { return {} }`
    ]) {
      const text = `${SCENES}export class HelloScenario extends Scenario<HelloScenes, D> {
  static readonly scenes = HelloScenes
  ${member}
}
`
      expect(errorsOf(text), member).toEqual([])
    }
  })

  it("static scenes（readonly の有無）を持つクラスに、static authorizations が無ければ、クラスの名前で言う", () => {
    for (const scenes of ["static readonly scenes = HelloScenes", "static scenes = HelloScenes"]) {
      const text = `${SCENES}export class HelloScenario extends Scenario<HelloScenes, D> {
  ${scenes}
}
`
      expect(errorsOf(text), scenes).toEqual([`HelloScenario: ${MESSAGE}`])
    }
  })

  it("static でない authorizations は、無いのと同じ", () => {
    const text = `${SCENES}export class HelloScenario extends Scenario<HelloScenes, D> {
  static readonly scenes = HelloScenes
  readonly authorizations = {}
}
`
    expect(errorsOf(text)).toEqual([`HelloScenario: ${MESSAGE}`])
  })

  it("クラスの無い定義（Scenes の表だけ）と、ほかの定義を scenes に持つクラスは、見ない", () => {
    expect(errorsOf(SCENES)).toEqual([])
    expect(
      errorsOf(`${SCENES}export class OtherScenario extends Scenario<OtherScenes, D> {
  static readonly scenes = OtherScenes
}
`)
    ).toEqual([])
    // static scenes の無いクラスも、見ない
    expect(
      errorsOf(`${SCENES}export class HelloScenario extends Scenario<HelloScenes, D> {}\n`)
    ).toEqual([])
  })

  it("同じ定義を持つクラスが 2 つあれば、無いものを、ファイルの順に、全部言う", () => {
    const text = `${SCENES}class B {
  static readonly scenes = HelloScenes
}
class A {
  static readonly scenes = HelloScenes
}
class C {
  static readonly scenes = HelloScenes
  static readonly authorizations = {}
}
`
    expect(errorsOf(text)).toEqual([`B: ${MESSAGE}`, `A: ${MESSAGE}`])
  })
})

const SCENES_ALT = `import { empty, Scenario, type Scenes } from "@robustive/robustive-ts"
export const HelloScenes = {
  basics: { ユーザはHelloを送る: empty, システムは返事をする: empty },
  alternatives: { 混んでいる場合_システムは待たせる: empty },
  goals: { システムは終える: empty }
} satisfies Scenes
export type HelloScenes = typeof HelloScenes
`

/** authorizations の値（とクラスの項目）を差し替えた定義を読んだ、Scenario のクラス */
const classOf = (member: string) => {
  const text = `${SCENES_ALT}export class HelloScenario extends Scenario<HelloScenes, D> {
  static readonly scenes = HelloScenes
  ${member}
}
`
  const usecase = parseScenesSource("hello.ts", text).usecases[0]
  const c = usecase?.scenarioClasses?.[0]
  if (usecase === undefined || c === undefined) throw new Error("クラスが無い")
  return { c, usecase }
}

const UNREADABLE =
  "HelloScenario: cannot read static authorizations (write them directly as an object literal)"

describe("static authorizations の中身を読む（SPEC 4.12 節）", () => {
  it('物の書き方: 種別の鍵（識別子か文字）ごとに、basics と alternatives の並び（文字、X.名前、X["名前"]）を読む', () => {
    const { c, usecase } = classOf(`static readonly authorizations = ({
    member: {
      basics: ["ユーザはHelloを送る", B.システムは返事をする] as const,
      alternatives: [A["混んでいる場合_システムは待たせる"]]
    },
    "guest": { basics: [\`ユーザはHelloを送る\`] },
    admin: {}
  } as const) satisfies Authorizations<HelloScenes, ActorKind>`)
    expect(c).toEqual({
      name: "HelloScenario",
      authorizations: true,
      grants: [
        {
          kind: "member",
          basics: ["ユーザはHelloを送る", "システムは返事をする"],
          alternatives: ["混んでいる場合_システムは待たせる"]
        },
        { kind: "guest", basics: ["ユーザはHelloを送る"], alternatives: [] },
        { kind: "admin", basics: [], alternatives: [] }
      ]
    })
    expect(authorizationWarnings(usecase)).toEqual([])
    expect(authorizationErrors(usecase)).toEqual([])
  })

  it("その Scenes のそのコースに無い名前は、言わずに読み飛ばす。空の物も読める", () => {
    const { c, usecase } = classOf(`static authorizations = {
    member: { basics: ["無いシーン", "ユーザはHelloを送る", "混んでいる場合_システムは待たせる"], alternatives: ["ユーザはHelloを送る"] }
  }`)
    expect(c.grants).toEqual([
      { kind: "member", basics: ["ユーザはHelloを送る"], alternatives: [] }
    ])
    expect(authorizationWarnings(usecase)).toEqual([])
    expect(classOf("static authorizations = {}").c.grants).toEqual([])
  })

  it("読めない形は、クラスの名前で言い、中身は無いものとする（無いの誤りにはしない）", () => {
    for (const member of [
      `static readonly authorizations = { ...BASE }`,
      `static readonly authorizations = { [KIND]: { basics: [] } }`,
      `static readonly authorizations = { member }`,
      `static readonly authorizations = { member: MEMBER }`,
      `static readonly authorizations = { member: { basics: BASICS } }`,
      `static readonly authorizations = { member: { basics: [...BASICS] } }`,
      `static readonly authorizations = { member: { basics: [nameOf("ユーザはHelloを送る")] } }`,
      `static readonly authorizations = { member: { basics: [R.x.keys.ユーザはHelloを送る] } }`,
      `static readonly authorizations = { member: { ...BASE } }`,
      `static readonly authorizations = { 1: { basics: [] } }`,
      `static readonly authorizations = TABLE`,
      `static readonly authorizations = build()`,
      `static readonly authorizations: Authorizations<HelloScenes, ActorKind>`,
      `static get authorizations() { return { member: { basics: ["ユーザはHelloを送る"] } } }`
    ]) {
      const { c, usecase } = classOf(member)
      expect(c.grants, member).toBeUndefined()
      expect(c.unreadable, member).toBe(true)
      expect(authorizationWarnings(usecase), member).toEqual([UNREADABLE])
      expect(authorizationErrors(usecase), member).toEqual([])
    }
  })

  it("authorizations の無いクラスは、読めないとは言わない（無いの誤りだけ）", () => {
    const { c, usecase } = classOf("")
    expect(c).toEqual({ name: "HelloScenario", authorizations: false })
    expect(authorizationWarnings(usecase)).toEqual([])
  })
})

describe("命令（visualize、update、check、scaffold）", () => {
  const dir = mkdtempSync(join(tmpdir(), "robustive-authorizations-"))
  afterAll(() => rmSync(dir, { recursive: true, force: true }))

  const MISSING = `${SCENES}export class HelloScenario extends Scenario<HelloScenes, D> {
  static readonly scenes = HelloScenes
}
`
  const FAILED =
    "[ERROR]: some Scenario classes have no static authorizations (1; see the warnings above)\n"
  const NEXT_FAILED = "[ERROR]: the definitions have @next errors (1; see the warnings above)\n"

  function ioOf() {
    const stdout: string[] = []
    const stderr: string[] = []
    const io: Io = {
      stdout: (t) => stdout.push(t),
      stderr: (t) => stderr.push(t),
      now: () => "2026-12-18 00:00 +09:00",
      git: () => null
    }
    return { io, out: () => stdout.join(""), err: () => stderr.join("") }
  }

  const count = (text: string, line: string): number => text.split(line).length - 1

  it("引数で流す: visualize、update は言って 0。check は言って、--strict でなくても 1（終わりの行）。違いの行は変えない", () => {
    const d = join(dir, "args")
    mkdirSync(d)
    const scenes = join(d, "hello.ts")
    writeFileSync(scenes, MISSING)
    const args = [scenes, "--out", join(d, "diagrams")]
    const warning = `[WARN]: ${scenes}: HelloScenario: ${MESSAGE}\n`

    const v = ioOf()
    expect(run(["visualize", ...args], v.io)).toBe(0)
    expect(count(v.err(), warning)).toBe(1)
    expect(v.err()).not.toContain(FAILED)

    const u = ioOf()
    expect(run(["update", ...args], u.io)).toBe(0)
    expect(count(u.err(), warning)).toBe(1)
    expect(u.err()).not.toContain(FAILED)

    const c = ioOf()
    expect(run(["check", ...args], c.io)).toBe(1)
    expect(count(c.err(), warning)).toBe(1)
    expect(count(c.err(), FAILED)).toBe(1)
    expect(c.err().indexOf(warning)).toBeLessThan(c.err().indexOf(FAILED))
    expect(c.out()).toBe(
      "  └─ hello\n        [unchanged]\n\n[resolved] 0, [deviated] 0, [regressed] 0, [unchanged] 1\n"
    )
  })

  it("authorizations があれば、check は 0 で、何も言わない", () => {
    const d = join(dir, "clean")
    mkdirSync(d)
    const scenes = join(d, "hello.ts")
    writeFileSync(
      scenes,
      MISSING.replace(
        "  static readonly scenes = HelloScenes\n",
        '  static readonly scenes = HelloScenes\n  static readonly authorizations = { member: { basics: ["ユーザはHelloを送る"] } }\n'
      )
    )
    const args = [scenes, "--out", join(d, "diagrams")]
    expect(run(["visualize", ...args], ioOf().io)).toBe(0)
    const c = ioOf()
    expect(run(["check", ...args], c.io)).toBe(0)
    expect(c.err()).not.toContain("authorizations")
  })

  it("中身を読めない authorizations は、どの命令も 1 度だけ言い、check は落とさない（0）", () => {
    const d = join(dir, "unreadable")
    mkdirSync(d)
    const scenes = join(d, "hello.ts")
    writeFileSync(
      scenes,
      MISSING.replace(
        "  static readonly scenes = HelloScenes\n",
        "  static readonly scenes = HelloScenes\n  static readonly authorizations = TABLE\n"
      )
    )
    const args = [scenes, "--out", join(d, "diagrams")]
    const warning = `[WARN]: ${scenes}: ${UNREADABLE}\n`
    for (const command of ["visualize", "update", "check"]) {
      const r = ioOf()
      expect(run([command, ...args], r.io), command).toBe(0)
      expect(count(r.err(), warning), command).toBe(1)
      expect(r.err(), command).not.toContain("[ERROR]:")
    }
    const strict = ioOf()
    expect(run(["check", ...args, "--strict"], strict.io)).toBe(0)
    expect(count(strict.err(), warning)).toBe(1)
  })

  it("@next の誤りとは、別に数え、終わりの行も別（両方あれば、2 行）", () => {
    const d = join(dir, "both")
    mkdirSync(d)
    const scenes = join(d, "hello.ts")
    writeFileSync(
      scenes,
      MISSING.replace(
        "ユーザはHelloを送る: empty,",
        "ユーザはHelloを送る: empty,\n    /** @next 無いシーン */"
      )
    )
    const args = [scenes, "--out", join(d, "diagrams")]
    expect(run(["visualize", ...args], ioOf().io)).toBe(0)
    const c = ioOf()
    expect(run(["check", ...args], c.io)).toBe(1)
    expect(count(c.err(), NEXT_FAILED)).toBe(1)
    expect(count(c.err(), FAILED)).toBe(1)
  })

  it("設定で流す（environment が 2 つ）: どの命令も 1 度だけ言う。check は 1、scaffold は 0", () => {
    const d = join(dir, "config")
    mkdirSync(join(d, "uc", "shop"), { recursive: true })
    writeFileSync(join(d, "uc", "shop", "hello.ts"), MISSING)
    const config = join(d, "robustive.config.ts")
    writeFileSync(
      config,
      `export default { usecases: "uc", out: "diagrams", environments: { web: {}, mobile: {} } }\n`
    )
    const shown = join(relative(process.cwd(), d), "uc", "shop", "hello.ts")
    const warning = `[WARN]: ${shown}: HelloScenario: ${MESSAGE}\n`
    for (const command of ["visualize", "update", "check", "scaffold"]) {
      const r = ioOf()
      expect(run([command, "--config", config], r.io), command).toBe(command === "check" ? 1 : 0)
      expect(count(r.err(), warning), command).toBe(1)
      expect(count(r.err(), FAILED), command).toBe(command === "check" ? 1 : 0)
    }
  })

  it("設定で流す（environment が 2 つ）: 読めない authorizations も、どの命令も 1 度だけ言う。check は 0", () => {
    const d = join(dir, "config-unreadable")
    mkdirSync(join(d, "uc", "shop"), { recursive: true })
    writeFileSync(
      join(d, "uc", "shop", "hello.ts"),
      MISSING.replace(
        "  static readonly scenes = HelloScenes\n",
        "  static readonly scenes = HelloScenes\n  static get authorizations() { return {} }\n"
      )
    )
    const config = join(d, "robustive.config.ts")
    writeFileSync(
      config,
      `export default { usecases: "uc", out: "diagrams", environments: { web: {}, mobile: {} } }\n`
    )
    const shown = join(relative(process.cwd(), d), "uc", "shop", "hello.ts")
    const warning = `[WARN]: ${shown}: ${UNREADABLE}\n`
    for (const command of ["visualize", "update", "check", "scaffold"]) {
      const r = ioOf()
      expect(run([command, "--config", config], r.io), command).toBe(0)
      expect(count(r.err(), warning), command).toBe(1)
    }
  })
})
