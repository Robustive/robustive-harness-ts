import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { run, type Io } from "../src/command.js"
import {
  actorAnnotationWarnings,
  buildDiagram,
  NO_FACTS,
  readDiagramData,
  unstartableErrors,
  unstartableWarnings,
  type Diagram,
  type UsecaseDef,
  type UsecaseFacts
} from "../src/core/index.js"
import type { PreviousLayout } from "../src/core/data.js"
import { NO_END_SHAPE } from "../src/core/ends.js"
import { withFormerIds } from "../src/core/inherit.js"
import {
  DEFAULT_SUBJECTS,
  signInOf,
  subjectListOf,
  type SubjectList
} from "../src/core/sceneName.js"
import { ConfigError, validateConfig } from "../src/read/config.js"
import { parseScenesSource } from "../src/read/scenes.js"

// 図のアクターを、static authorizations の鍵から作る（SPEC 4.12.1 節。decisions/043）

const HEAD = `import { empty, Scenario, type Scenes } from "@robustive/robustive-ts"\n`

const LIBRARY = `${HEAD}export const LendScenes = {
  basics: {
    ユーザは本を借りる: empty,
    バックエンドは貸し出しを記録する: empty,
    ユーザは本を返す: empty,
    バックエンドは返却を記録する: empty
  },
  alternatives: { 延滞の場合_PMOは督促する: empty },
  goals: { フロントエンドは終える: empty }
} satisfies Scenes
export type LendScenes = typeof LendScenes
`

const classOf = (
  authorizations: string
): string => `export class LendScenario extends Scenario<LendScenes, D> {
  static readonly scenes = LendScenes
  static readonly authorizations = ${authorizations}
}
`

const ALL = `{
    nobody: { basics: ["ユーザは本を借りる"] },
    member: { basics: ["ユーザは本を借りる", "バックエンドは貸し出しを記録する", "ユーザは本を返す"] },
    librarian: { basics: ["ユーザは本を借りる", "ユーザは本を返す"], alternatives: ["延滞の場合_PMOは督促する"] }
  }`

const usecaseOf = (text: string, subjects: SubjectList = DEFAULT_SUBJECTS): UsecaseDef => {
  const u = parseScenesSource("lend.ts", text, subjects).usecases[0]
  if (!u) throw new Error("定義が無い")
  return u
}

const actorsOf = (d: Diagram): { id: string; label: string }[] =>
  d.nodes.filter((n) => n.kind === "actor").map(({ id, label }) => ({ id, label }))

const PMO: SubjectList = subjectListOf({ actors: ["PMO"] })

describe("図のアクター（buildDiagram）", () => {
  it("始められる人の組を 1 つの記号に。名前は鍵を「 / 」で、id は鍵を + で（表が無ければ、鍵のまま）", () => {
    const { diagram } = buildDiagram(usecaseOf(LIBRARY + classOf(ALL), PMO))
    expect(actorsOf(diagram)).toEqual([
      { id: "actor:librarian", label: "librarian" },
      { id: "actor:member+librarian", label: "member / librarian" },
      { id: "actor:nobody+member+librarian", label: "nobody / member / librarian" }
    ])
    // 線は、組の記号から
    const ids = diagram.edges.map((e) => e.id)
    expect(ids).toContain("actor:nobody+member+librarian->boundary:lend")
    expect(ids).toContain("actor:member+librarian->boundary:lend")
    expect(ids).toContain("actor:librarian->control:alternatives/延滞の場合_PMOは督促する")
    expect(ids.some((id) => id.startsWith("actor:ユーザ") || id.startsWith("actor:PMO"))).toBe(
      false
    )
  })

  it("1 人だけなら、その鍵。設定の表の名前を使う（表に無い鍵は、鍵のまま）", () => {
    const subjects = subjectListOf({ actors: { member: "会員", librarian: "司書" } })
    const one = `{ member: { basics: ["ユーザは本を借りる", "ユーザは本を返す"] }, librarian: { alternatives: ["延滞の場合_PMOは督促する"] } }`
    expect(actorsOf(buildDiagram(usecaseOf(LIBRARY + classOf(one), subjects)).diagram)).toEqual([
      { id: "actor:librarian", label: "司書" },
      { id: "actor:member", label: "会員" }
    ])
    expect(
      actorsOf(buildDiagram(usecaseOf(LIBRARY + classOf(ALL), subjects)).diagram).map(
        (a) => a.label
      )
    ).toEqual(["司書", "会員 / 司書", "nobody / 会員 / 司書"])
  })

  it("並びにあるが、アクターを出さないバックエンドのシーンには、何も足さない", () => {
    const { diagram } = buildDiagram(usecaseOf(LIBRARY + classOf(ALL), PMO))
    expect(
      diagram.edges.filter((e) => e.to === "control:basics/バックエンドは貸し出しを記録する")
    ).toEqual([expect.objectContaining({ from: "boundary:lend" })])
  })

  it("分けたアクター: 同じ組が 2 つの行の操作をすれば、2 つめは #2（前の id も #2）", () => {
    const both = `{ member: { basics: ["ユーザは本を借りる", "ユーザは本を返す"] }, librarian: { alternatives: ["延滞の場合_PMOは督促する"] } }`
    const { diagram } = buildDiagram(
      usecaseOf(LIBRARY + classOf(both), PMO),
      NO_FACTS,
      null,
      true,
      true
    )
    expect(actorsOf(diagram).map((a) => a.id)).toEqual([
      "actor:librarian",
      "actor:member",
      "actor:member#2"
    ])
    expect(diagram.formerIds).toEqual([
      ["actor:member", "actor:ユーザ"],
      ["actor:member#2", "actor:ユーザ#2"],
      ["actor:librarian", "actor:PMO"]
    ])
  })

  it("入口のあるシーン: 入口のバウンダリは使い、アクターは鍵から（入口のアクターの名前は使わない）", () => {
    const text = `${HEAD}export const TickScenes = {
  basics: { サービスは延滞を確かめる: empty, バックエンドは督促を送る: empty },
  alternatives: { 夜の場合_バックエンドは集計する: empty },
  goals: { バックエンドは終える: empty }
} satisfies Scenes
export type TickScenes = typeof TickScenes
export class TickScenario extends Scenario<TickScenes, D> {
  static readonly scenes = TickScenes
  static readonly authorizations = { scheduler: { basics: ["サービスは延滞を確かめる"], alternatives: ["夜の場合_バックエンドは集計する"] } }
}
`
    const usecase = usecaseOf(text, subjectListOf({ actors: { scheduler: "タイマー" } }))
    const facts: UsecaseFacts = {
      ...NO_FACTS,
      entries: [
        { scene: "サービスは延滞を確かめる", boundary: "Timer", actor: "サービス" },
        { scene: "夜の場合_バックエンドは集計する", boundary: "Night", actor: "サービス" }
      ]
    }
    const { diagram } = buildDiagram(usecase, facts)
    expect(actorsOf(diagram)).toEqual([{ id: "actor:scheduler", label: "タイマー" }])
    const ids = diagram.edges.map((e) => e.id)
    expect(ids).toContain("actor:scheduler->boundary:Timer")
    expect(ids).toContain("actor:scheduler->boundary:Night")
    expect(ids).toContain("boundary:Night->control:alternatives/夜の場合_バックエンドは集計する")
    expect(unstartableErrors(usecase, facts)).toEqual([])
    // 入口のあるバックエンドのシーンが、並びに無ければ、だれも始められない
    const missing = usecaseOf(
      text.replace(`, alternatives: ["夜の場合_バックエンドは集計する"]`, "")
    )
    expect(unstartableErrors(missing, facts)).toEqual([
      "alternatives/夜の場合_バックエンドは集計する: an actor starts this scene, but it is in no list of static authorizations (nobody can start it)"
    ])
    // 図では、今までどおりのアクター（入口の名前）
    expect(actorsOf(buildDiagram(missing, facts).diagram).map((a) => a.id)).toEqual([
      "actor:scheduler",
      "actor:サービス"
    ])
  })

  it("authorizations の無い定義と、中身を読めない定義は、今までどおり（主語、@actor）", () => {
    const plain = usecaseOf(LIBRARY, PMO)
    const before = buildDiagram(plain)
    expect(actorsOf(before.diagram).map((a) => a.id)).toEqual(["actor:PMO", "actor:ユーザ"])
    expect(before.diagram.formerIds).toBeUndefined()
    expect(unstartableErrors(plain, NO_FACTS)).toEqual([])
    const unreadable = usecaseOf(LIBRARY + classOf("TABLE"), PMO)
    expect(buildDiagram(unreadable).diagram).toEqual(before.diagram)
    expect(unstartableErrors(unreadable, NO_FACTS)).toEqual([])
    expect(actorAnnotationWarnings(unreadable)).toEqual([])
  })
})

describe("だれも始められないシーンと、@actor の警告", () => {
  it("アクターを出すシーンが、どの並びにも無ければ、シーンの順に言う。図は、今までどおりのアクター", () => {
    const usecase = usecaseOf(
      LIBRARY + classOf(`{ member: { basics: ["ユーザは本を借りる"] } }`),
      PMO
    )
    expect(unstartableErrors(usecase, NO_FACTS)).toEqual([
      "basics/ユーザは本を返す: an actor starts this scene, but it is in no list of static authorizations (nobody can start it)",
      "alternatives/延滞の場合_PMOは督促する: an actor starts this scene, but it is in no list of static authorizations (nobody can start it)"
    ])
    expect(actorsOf(buildDiagram(usecase).diagram).map((a) => a.id)).toEqual([
      "actor:PMO",
      "actor:member",
      "actor:ユーザ"
    ])
  })

  it("呼び出す所も無い操作（図で「呼び出し箇所なし」）は、警告にとどめる。呼び出す所があれば、誤り", () => {
    const usecase = usecaseOf(
      LIBRARY + classOf(`{ member: { basics: ["ユーザは本を借りる"] } }`),
      PMO
    )
    const read: UsecaseFacts = { ...NO_FACTS, sourceRead: true }
    const uncalledId = "boundary:呼び出し箇所なし@basics/ユーザは本を返す"
    // コードを読んで、ユーザは本を返す を始める呼び出しが無い: 警告。アクターの主語のシーンは、誤りのまま
    expect(unstartableWarnings(usecase, read)).toEqual([
      "basics/ユーザは本を返す: in no list of static authorizations (nothing calls it either; add it to a list when you build the screen)"
    ])
    expect(unstartableErrors(usecase, read)).toEqual([
      "alternatives/延滞の場合_PMOは督促する: an actor starts this scene, but it is in no list of static authorizations (nobody can start it)"
    ])
    // 図は、今までどおり、赤い「呼び出し箇所なし」（authorizations の無い定義と、同じ記号）
    const shown = buildDiagram(usecase, read).diagram
    expect(shown.nodes.find((n) => n.id === uncalledId)?.error).toBe(true)
    const plain = buildDiagram(usecaseOf(LIBRARY, PMO), read).diagram
    expect(plain.nodes.find((n) => n.id === uncalledId)?.error).toBe(true)
    expect(shown.nodes.filter((n) => n.error === true).map((n) => n.id)).toEqual(
      plain.nodes.filter((n) => n.error === true).map((n) => n.id)
    )
    // 画面から呼ぶ所がある: 誤り（図に「呼び出し箇所なし」は無い）
    const called: UsecaseFacts = {
      ...read,
      triggers: [{ scene: "ユーザは本を返す", boundary: "ReturnPage", screen: true }]
    }
    expect(unstartableWarnings(usecase, called)).toEqual([])
    expect(unstartableErrors(usecase, called)).toEqual([
      "basics/ユーザは本を返す: an actor starts this scene, but it is in no list of static authorizations (nobody can start it)",
      "alternatives/延滞の場合_PMOは督促する: an actor starts this scene, but it is in no list of static authorizations (nobody can start it)"
    ])
    expect(buildDiagram(usecase, called).diagram.nodes.some((n) => n.id === uncalledId)).toBe(false)
    // 画面でない所から始める呼び出し、入口、@boundary も、呼び出す所（誤り）
    const elsewhere: UsecaseFacts = {
      ...read,
      triggers: [{ scene: "ユーザは本を返す", boundary: "job", screen: false }]
    }
    expect(unstartableWarnings(usecase, elsewhere)).toEqual([])
    const entry: UsecaseFacts = {
      ...read,
      entries: [{ scene: "ユーザは本を返す", boundary: "Mcp", actor: "エージェント" }]
    }
    expect(unstartableWarnings(usecase, entry)).toEqual([])
    expect(unstartableErrors(usecase, entry)).toHaveLength(2)
    const bounded = usecaseOf(
      LIBRARY.replace(
        "    ユーザは本を返す: empty,",
        "    /** @boundary 返却の画面 */\n    ユーザは本を返す: empty,"
      ) + classOf(`{ member: { basics: ["ユーザは本を借りる"] } }`),
      PMO
    )
    expect(unstartableWarnings(bounded, read)).toEqual([])
    expect(unstartableErrors(bounded, read)).toHaveLength(2)
    // コードを読まない流し方（--source 無し、scaffold）: 図は「呼び出し箇所なし」を出さないので、誤りのまま
    expect(unstartableWarnings(usecase, NO_FACTS)).toEqual([])
    expect(unstartableErrors(usecase, NO_FACTS)).toHaveLength(2)
    expect(buildDiagram(usecase).diagram.nodes.some((n) => n.id === uncalledId)).toBe(false)
  })

  it("@actor は、中身を読めた authorizations のある定義でだけ、警告する（図では使わない）", () => {
    const annotated = LIBRARY.replace(
      "    ユーザは本を返す: empty,",
      "    /** @actor 司書 */\n    ユーザは本を返す: empty,"
    )
    const usecase = usecaseOf(annotated + classOf(ALL), PMO)
    expect(actorAnnotationWarnings(usecase)).toEqual([
      "basics/ユーザは本を返す: @actor is not used in a definition with static authorizations (actors come from the authorizations keys)"
    ])
    expect(actorsOf(buildDiagram(usecase).diagram).some((a) => a.label === "司書")).toBe(false)
    expect(actorAnnotationWarnings(usecaseOf(annotated, PMO))).toEqual([])
  })
})

describe("設定の subjects.actors の表", () => {
  const fails = (subjects: unknown): string => {
    try {
      validateConfig({ usecases: "uc", out: "out", subjects }, "c.ts")
    } catch (e) {
      if (e instanceof ConfigError) return e.message
      throw e
    }
    return ""
  }

  it("表で書ける。名前は、アクターの主語にも足す（既定の主語と同じ名前は、よい）", () => {
    expect(fails({ actors: { member: "会員", authenticatedUser: "ユーザ" } })).toBe("")
    const list = subjectListOf({ actors: { member: "会員", authenticatedUser: "ユーザ" } })
    expect(list.actors).toEqual(["ユーザ", "user", "サービス", "service", "会員"])
    expect(list.actorNames).toEqual([
      ["member", "会員"],
      ["authenticatedUser", "ユーザ"]
    ])
    expect(subjectListOf({ actors: ["PMO"] }).actorNames).toBeUndefined()
  })

  it("誤り: 鍵が識別子の形でない、名前が空、同じ名前を 2 つの鍵に、ほかの種類の主語と重なる", () => {
    expect(fails({ actors: { "a-b": "会員" } })).toBe(
      'c.ts: the subjects.actors key "a-b" is not an identifier (write an authorizations key)'
    )
    expect(fails({ actors: { member: "" } })).toBe(
      "c.ts: subjects.actors.member must be a non-empty name (string)"
    )
    expect(fails({ actors: { member: 1 } })).toBe(
      "c.ts: subjects.actors.member must be a non-empty name (string)"
    )
    expect(fails({ actors: { member: "会員", librarian: "会員" } })).toBe(
      'c.ts: the subjects.actors name "会員" is under two keys (member, librarian)'
    )
    expect(fails({ actors: { member: "バックエンド" } })).toBe(
      'c.ts: the subject "バックエンド" is in two kinds (actors, backend)'
    )
  })

  // サインインする前とあと（specifications/authorizations.md の 7 節）
  it("値は物（{ name, signsInAs }）でも書ける。名前を読む所は name を使う", () => {
    const actors = {
      nobody: { name: "だれでもない人", signsInAs: "authenticatedUser" },
      authenticatedUser: "サインインした人",
      signedOutUser: { name: "B のサインインしていない人", signsInAs: ["signedInUser"] },
      signedInUser: { name: "B のサインインした人" },
      agent: "エージェント"
    }
    expect(fails({ actors })).toBe("")
    const list = subjectListOf({ actors })
    expect(list.actorNames).toEqual([
      ["nobody", "だれでもない人"],
      ["authenticatedUser", "サインインした人"],
      ["signedOutUser", "B のサインインしていない人"],
      ["signedInUser", "B のサインインした人"],
      ["agent", "エージェント"]
    ])
    expect(list.actors.slice(4)).toEqual([
      "だれでもない人",
      "サインインした人",
      "B のサインインしていない人",
      "B のサインインした人",
      "エージェント"
    ])
    // 鍵は表の順、先は書いた順（文字 1 つは、並び 1 つ）
    expect(list.signIn).toEqual([
      ["nobody", ["authenticatedUser"]],
      ["signedOutUser", ["signedInUser"]]
    ])
    expect(signInOf({ s: { name: "S", signsInAs: ["b", "a"] }, a: "A", b: "B" })).toEqual([
      ["s", ["b", "a"]]
    ])
  })

  it("どの値にも signsInAs が無ければ、nobody と authenticatedUser が両方あるときだけ、その対", () => {
    expect(signInOf({ nobody: "ゲスト", authenticatedUser: "ユーザ" })).toEqual([
      ["nobody", ["authenticatedUser"]]
    ])
    expect(signInOf({ authenticatedUser: "ユーザ", nobody: { name: "ゲスト" } })).toEqual([
      ["nobody", ["authenticatedUser"]]
    ])
    expect(signInOf({ nobody: "ゲスト", member: "会員" })).toEqual([])
    expect(signInOf({ authenticatedUser: "ユーザ" })).toEqual([])
    // 1 つでも書けば、既定は使わない
    expect(
      signInOf({
        nobody: "ゲスト",
        authenticatedUser: "ユーザ",
        guest: { name: "客", signsInAs: "member" },
        member: "会員"
      })
    ).toEqual([["guest", ["member"]]])
    // 表でなければ、いない
    expect(signInOf(["PMO"])).toEqual([])
    expect(signInOf(undefined)).toEqual([])
    expect(subjectListOf({ actors: { member: "会員" } }).signIn).toBeUndefined()
  })

  it("誤り: signsInAs の先が表の鍵でない、自分を指す、先も signsInAs を持つ、空の並び。知らない欄、name が空", () => {
    expect(fails({ actors: { nobody: { name: "ゲスト", signsInAs: "member" } } })).toBe(
      'c.ts: subjects.actors.nobody.signsInAs: "member" is not a key of subjects.actors'
    )
    expect(fails({ actors: { nobody: { name: "ゲスト", signsInAs: ["nobody"] } } })).toBe(
      'c.ts: subjects.actors.nobody.signsInAs: "nobody" is the actor itself (write the kind after signing in)'
    )
    expect(
      fails({
        actors: {
          nobody: { name: "ゲスト", signsInAs: "guest" },
          guest: { name: "客", signsInAs: "member" },
          member: "会員"
        }
      })
    ).toBe(
      'c.ts: subjects.actors.nobody.signsInAs: "guest" has signsInAs too (a kind after signing in has no signsInAs)'
    )
    expect(fails({ actors: { nobody: { name: "ゲスト", signsInAs: [] }, member: "会員" } })).toBe(
      "c.ts: subjects.actors.nobody.signsInAs is an empty list (write the kinds this actor becomes on signing in)"
    )
    expect(fails({ actors: { nobody: { name: "ゲスト", signsInAs: 1 } } })).toBe(
      "c.ts: subjects.actors.nobody.signsInAs must be a key of subjects.actors or a list of keys (strings)"
    )
    expect(fails({ actors: { nobody: { name: "ゲスト", kind: "x" } } })).toBe(
      "c.ts: unknown field: subjects.actors.nobody.kind (name or signsInAs)"
    )
    expect(fails({ actors: { nobody: { name: "" } } })).toBe(
      "c.ts: subjects.actors.nobody.name must be a non-empty name (string)"
    )
    expect(fails({ actors: { nobody: { signsInAs: "member" }, member: "会員" } })).toBe(
      "c.ts: subjects.actors.nobody.name must be a non-empty name (string)"
    )
    // 名前の重なりは、物の name も見る
    expect(fails({ actors: { member: "会員", librarian: { name: "会員" } } })).toBe(
      'c.ts: the subjects.actors name "会員" is under two keys (member, librarian)'
    )
  })
})

describe("位置の引き継ぎ（withFormerIds）", () => {
  const previousOf = (ids: [string, [number, number]][]): PreviousLayout => ({
    nodes: new Map(ids.map(([id, at]) => [id, { kind: "actor" as const, at }])),
    above: new Set(),
    sides: new Map(),
    t: new Map([["label:actor:ユーザ->boundary:a", 0.3]]),
    entities: new Map(),
    ends: NO_END_SHAPE,
    edges: [["actor:ユーザ", "boundary:a", true]]
  })
  const diagramOf = (actors: string[], formerIds: [string, string][]): Diagram => ({
    usecase: "x",
    nodes: actors.map((id) => ({ id, kind: "actor", label: id })),
    edges: [],
    placementOrder: [],
    formerIds
  })

  it("前の id の位置と、線の文字の t を、新しい id で引ける。同じ前の id は、初めの 1 つだけ", () => {
    const p = withFormerIds(
      diagramOf(
        ["actor:member", "actor:librarian"],
        [
          ["actor:member", "actor:ユーザ"],
          ["actor:librarian", "actor:ユーザ"]
        ]
      ),
      previousOf([["actor:ユーザ", [0, 4]]])
    )
    expect([...p.nodes.keys()]).toEqual(["actor:member"])
    expect(p.nodes.get("actor:member")?.at).toEqual([0, 4])
    expect(p.t.get("label:actor:member->boundary:a")).toBe(0.3)
    expect(p.edges).toEqual([["actor:member", "boundary:a", true]])
  })

  it("新しい id が今のファイルにあるか、前の id が新しい図にもあれば、継がない", () => {
    const prev = previousOf([
      ["actor:ユーザ", [0, 4]],
      ["actor:member", [2, 0]]
    ])
    expect(
      withFormerIds(diagramOf(["actor:member"], [["actor:member", "actor:ユーザ"]]), prev)
    ).toBe(prev)
    const still = previousOf([["actor:ユーザ", [0, 4]]])
    expect(
      withFormerIds(
        diagramOf(["actor:member", "actor:ユーザ"], [["actor:member", "actor:ユーザ"]]),
        still
      )
    ).toBe(still)
  })
})

describe("命令（visualize、update、check）", () => {
  const dir = mkdtempSync(join(tmpdir(), "robustive-authorized-actors-"))
  afterAll(() => rmSync(dir, { recursive: true, force: true }))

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

  const SIMPLE = `${HEAD}export const HelloScenes = {
  basics: { ユーザはHelloを送る: empty, バックエンドは返事をする: empty, ユーザはByeを送る: empty },
  alternatives: empty,
  goals: { フロントエンドは終える: empty }
} satisfies Scenes
export type HelloScenes = typeof HelloScenes
`
  const helloClass = (authorizations: string): string =>
    `export class HelloScenario extends Scenario<HelloScenes, D> {
  static readonly scenes = HelloScenes
  static readonly authorizations = ${authorizations}
}
`

  it("だれも始められないシーン: どの命令も言い、check は --strict でなくても 1（終わりの行）", () => {
    const d = join(dir, "unstartable")
    mkdirSync(d)
    const scenes = join(d, "hello.ts")
    writeFileSync(scenes, SIMPLE + helloClass(`{ member: { basics: ["ユーザはHelloを送る"] } }`))
    const args = [scenes, "--out", join(d, "diagrams")]
    const warning = `[WARN]: ${scenes}: HelloScenes: basics/ユーザはByeを送る: an actor starts this scene, but it is in no list of static authorizations (nobody can start it)\n`
    const failed =
      "[ERROR]: the definitions have scenes nobody can start (1; see the warnings above)\n"
    const v = ioOf()
    expect(run(["visualize", ...args], v.io)).toBe(0)
    expect(v.err().split(warning).length - 1).toBe(1)
    expect(v.err()).not.toContain(failed)
    const c = ioOf()
    expect(run(["check", ...args], c.io)).toBe(1)
    expect(c.err().split(warning).length - 1).toBe(1)
    expect(c.err()).toContain(failed)
    expect(c.err().indexOf(warning)).toBeLessThan(c.err().indexOf(failed))
  })

  it("呼び出す所も無いシーンは、警告にとどめ、check は --strict でも 0。呼び出す所があれば、誤りで 1", () => {
    const d = join(dir, "uncalled")
    mkdirSync(d)
    const scenes = join(d, "hello.ts")
    writeFileSync(scenes, SIMPLE + helloClass(`{ member: { basics: ["ユーザはHelloを送る"] } }`))
    const src = join(d, "src")
    mkdirSync(src)
    writeFileSync(join(src, "Hello.tsx"), `trigger(R.app.hello.basics.ユーザはHelloを送る())\n`)
    const out = join(d, "diagrams")
    const args = [scenes, "--source", src, "--out", out]
    const svg = join(out, "hello.robustive.svg")
    const warning = `[WARN]: ${scenes}: HelloScenes: basics/ユーザはByeを送る: in no list of static authorizations (nothing calls it either; add it to a list when you build the screen)\n`
    const errorLine = `[WARN]: ${scenes}: HelloScenes: basics/ユーザはByeを送る: an actor starts this scene, but it is in no list of static authorizations (nobody can start it)\n`
    const v = ioOf()
    expect(run(["visualize", ...args], v.io)).toBe(0)
    expect(v.err().split(warning).length - 1).toBe(1)
    expect(v.err()).not.toContain(errorLine)
    const drawn = readFileSync(svg, "utf8")
    // 図は、今までどおり、赤い「呼び出し箇所なし」
    const uncalled = readDiagramData(drawn)?.rows.find(
      (r) => r.id === "boundary:呼び出し箇所なし@basics/ユーザはByeを送る"
    )
    expect(uncalled).toBeDefined()
    for (const strict of [[], ["--strict"]]) {
      const c = ioOf()
      expect(run(["check", ...args, ...strict], c.io)).toBe(0)
      expect(c.err().split(warning).length - 1).toBe(1)
      expect(c.err()).not.toContain("scenes nobody can start (")
    }
    expect(readFileSync(svg, "utf8")).toBe(drawn)

    // 画面から呼ぶ所ができたのに、並びに無い: 誤りで 1
    writeFileSync(join(src, "Bye.tsx"), `trigger(R.app.hello.basics.ユーザはByeを送る())\n`)
    const c = ioOf()
    expect(run(["check", ...args], c.io)).toBe(1)
    expect(c.err()).toContain(errorLine)
    expect(c.err()).not.toContain(warning)
    expect(c.err()).toContain(
      "[ERROR]: the definitions have scenes nobody can start (1; see the warnings above)\n"
    )
  })

  it("アクターの主語のシーン（サービスは…）は、呼び出す所が無くても、誤りで 1", () => {
    const d = join(dir, "subject")
    mkdirSync(d)
    const scenes = join(d, "hello.ts")
    writeFileSync(
      scenes,
      SIMPLE.replace("ユーザはByeを送る: empty", "サービスはByeを送る: empty") +
        helloClass(`{ member: { basics: ["ユーザはHelloを送る"] } }`)
    )
    const src = join(d, "src")
    mkdirSync(src)
    writeFileSync(join(src, "Hello.tsx"), `trigger(R.app.hello.basics.ユーザはHelloを送る())\n`)
    const args = [scenes, "--source", src, "--out", join(d, "diagrams")]
    expect(run(["visualize", ...args], ioOf().io)).toBe(0)
    const c = ioOf()
    expect(run(["check", ...args], c.io)).toBe(1)
    expect(c.err()).toContain(
      `[WARN]: ${scenes}: HelloScenes: basics/サービスはByeを送る: an actor starts this scene, but it is in no list of static authorizations (nobody can start it)\n`
    )
    expect(c.err()).not.toContain("nothing calls it either")
  })

  it("@actor の警告は、check を落とさない", () => {
    const d = join(dir, "annotation")
    mkdirSync(d)
    const scenes = join(d, "hello.ts")
    writeFileSync(
      scenes,
      SIMPLE.replace(
        "  basics: { ユーザはHelloを送る: empty, バックエンドは返事をする: empty, ユーザはByeを送る: empty },",
        "  basics: {\n    ユーザはHelloを送る: empty,\n    バックエンドは返事をする: empty,\n    /** @actor 会員 */\n    ユーザはByeを送る: empty\n  },"
      ) + helloClass(`{ member: { basics: ["ユーザはHelloを送る", "ユーザはByeを送る"] } }`)
    )
    const args = [scenes, "--out", join(d, "diagrams")]
    expect(run(["visualize", ...args], ioOf().io)).toBe(0)
    const c = ioOf()
    expect(run(["check", ...args], c.io)).toBe(0)
    expect(c.err()).toContain(
      `[WARN]: ${scenes}: HelloScenes: basics/ユーザはByeを送る: @actor is not used in a definition with static authorizations (actors come from the authorizations keys)\n`
    )
  })

  it("update: 前の actor:ユーザ の位置と、その線の文字の t を、新しい記号が継ぐ", () => {
    const d = join(dir, "inherit")
    mkdirSync(d)
    const scenes = join(d, "hello.ts")
    const svg = join(d, "diagrams", "hello.robustive.svg")
    writeFileSync(scenes, SIMPLE)
    const args = [scenes, "--out", join(d, "diagrams")]
    expect(run(["visualize", ...args], ioOf().io)).toBe(0)
    const rowsOf = () => readDiagramData(readFileSync(svg, "utf8"))?.rows ?? []
    const before = rowsOf().find((r) => r.id === "actor:ユーザ")
    expect(before?.at).toBeDefined()
    // 人が直した位置（下へ 1 行ずらす）と、線の文字の位置
    const [c, r] = before?.at ?? [0, 0]
    expect(run(["move", svg, "actor:ユーザ", `${String(c)},${String(r + 8)}`], ioOf().io)).toBe(0)
    const edge = rowsOf().find((x) => x.kind === "edge" && x.from === "actor:ユーザ")
    expect(edge).toBeDefined()
    expect(run(["label", svg, edge?.id ?? "", "0.3"], ioOf().io)).toBe(0)
    const moved = rowsOf().find((x) => x.id === "actor:ユーザ")?.at

    writeFileSync(
      scenes,
      SIMPLE + helloClass(`{ member: { basics: ["ユーザはHelloを送る", "ユーザはByeを送る"] } }`)
    )
    const u = ioOf()
    expect(run(["update", ...args], u.io)).toBe(0)
    const after = rowsOf()
    expect(after.some((x) => x.id === "actor:ユーザ")).toBe(false)
    expect(after.find((x) => x.id === "actor:member")?.at).toEqual(moved)
    const newEdge = edge?.id.replace("actor:ユーザ", "actor:member") ?? ""
    expect(after.find((x) => x.id === `label:${newEdge}`)?.t).toBe(0.3)
  })
})
