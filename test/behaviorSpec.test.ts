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
import ts from "typescript"
import { afterAll, describe, expect, it } from "vitest"
import { run, type Io } from "../src/command.js"
import {
  behaviorSpecText,
  missingPathLines,
  missingPaths,
  namePaths,
  scenarioLines,
  scenarioPaths,
  type BehaviorSpecTarget
} from "../src/core/index.js"
import { readSpecArrays } from "../src/read/behaviorSpec.js"
import { parseScenesSource } from "../src/read/scenes.js"

const dir = mkdtempSync(join(tmpdir(), "robustive-behavior-spec-"))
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

function ioOf() {
  const stdout: string[] = []
  const stderr: string[] = []
  const io: Io = {
    stdout: (t) => stdout.push(t),
    stderr: (t) => stderr.push(t),
    now: () => "2026-12-17 00:00 +09:00",
    git: () => null,
    cwd: () => process.cwd()
  }
  return { io, out: () => stdout.join(""), err: () => stderr.join("") }
}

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
  if (existsSync(root)) walk(root)
  return out
}

const targetOf = (text: string, domain = "lending"): BehaviorSpecTarget => {
  const usecase = parseScenesSource("x.ts", text).usecases[0]
  if (usecase === undefined) throw new Error("定義が無い")
  return { domain, usecase }
}

/** 流したフォルダ（試験は、リポジトリの根）から見た道 */
const shown = (d: string, p: string): string => relative(process.cwd(), join(d, p))

// ---- 骨組みの文（behavior-spec.md の 3 節） ----

const RETURN_BOOK = `export const ReturnBookScenes = {
  basics: {
    ユーザは返却する: withValues<{ bookId: string }>(),
    システムは貸出を確かめる: empty,
    システムは返却を記録する: empty
  },
  alternatives: { 貸出が無い場合_システムは断る: empty },
  goals: { システムは返却を伝える: empty, 貸出が無い場合_システムは伝える: empty }
} satisfies Scenes
export type ReturnBookScenes = typeof ReturnBookScenes
`

/** 仕様の文書の例（behavior-spec.md の 3 節）の、だれが始められるか */
const RETURN_BOOK_SCENARIO = `export class ReturnBookScenario extends Scenario<ReturnBookScenes, ResponseDirective> {
  static readonly scenes = ReturnBookScenes
  static readonly authorizations = { member: { basics: ["ユーザは返却する"] } }
}
`

describe("振る舞いの試験の骨組みの文（behavior-spec.md の 3 節）", () => {
  it("仕様の文書の例と、空白・改行まで同じ（初めのシーンが値を受ける。ゴールが 2 つ以上なら、終わりは置き物）", () => {
    const spec = readFileSync(
      join(process.cwd(), "docs", "specifications", "behavior-spec.md"),
      "utf8"
    )
    const block = spec.split("## 3. 骨組みの文")[1]?.match(/```ts\n([\s\S]*?)```/)?.[1]
    expect(
      behaviorSpecText(targetOf(RETURN_BOOK + RETURN_BOOK_SCENARIO), "../../support/scenario")
    ).toBe(block)
  })

  it("アクターの置き物は、初めのシーンを始められる人（authorizations の鍵。定義の順で初めの 1 人）の名前つき（SPEC 8.9 節）", () => {
    const scenario = `export class ReturnBookScenario extends Scenario<ReturnBookScenes, ResponseDirective> {
  static readonly scenes = ReturnBookScenes
  static readonly authorizations = {
    nobody: { basics: ["システムは貸出を確かめる"] },
    librarian: { basics: ["ユーザは返却する"] },
    member: { basics: ["ユーザは返却する"] }
  }
}
`
    const text = behaviorSpecText(targetOf(RETURN_BOOK + scenario), "./s")
    expect(text).toContain(`          todo("アクター（librarian）")\n`)
    expect(text).not.toContain(`todo("アクター")`)
  })

  it('初めのシーンを始められる人がいなければ（authorizations が無い、読めない、並びに無い）、todo("アクター") のまま', () => {
    const cases = [
      "",
      `export class ReturnBookScenario extends Scenario<ReturnBookScenes, ResponseDirective> {
  static readonly scenes = ReturnBookScenes
  static readonly authorizations = grants
}
`,
      `export class ReturnBookScenario extends Scenario<ReturnBookScenes, ResponseDirective> {
  static readonly scenes = ReturnBookScenes
  static readonly authorizations = { member: { basics: ["システムは貸出を確かめる"] } }
}
`
    ]
    for (const scenario of cases) {
      const text = behaviorSpecText(targetOf(RETURN_BOOK + scenario), "./s")
      expect(text).toContain(`          todo("アクター")\n`)
      expect(text).not.toContain(`アクター（`)
    }
  })

  it("権限で断られる道筋は、断られる人を言う（SPEC 8.9 節）: 初めのシーンで断られる人、あとのシーンで断られる人。道筋の数は変えない", () => {
    // init の見本と同じ形: 並びのシーン 2 つ（書く、記録する）の両方から、同じゴール（サインインを求める）へ進める
    const text = `export const AddNoteScenes = {
  basics: {
    /** @next サインインしていない場合_フロントエンドはサインインを求める */
    ユーザはメモを書く: withValues<{ text: string }>(),
    /**
     * @next フロントエンドは足したメモを表示する
     * @next 重なる場合_フロントエンドは重なりを伝える
     * @next サインインしていない場合_フロントエンドはサインインを求める
     */
    バックエンドはメモを記録する: withValues<{ text: string }>()
  },
  alternatives: empty,
  goals: {
    フロントエンドは足したメモを表示する: empty,
    重なる場合_フロントエンドは重なりを伝える: empty,
    サインインしていない場合_フロントエンドはサインインを求める: empty
  }
} satisfies Scenes
export type AddNoteScenes = typeof AddNoteScenes
export class AddNoteScenario extends Scenario<AddNoteScenes, ResponseDirective> {
  static readonly scenes = AddNoteScenes
  static readonly authorizations = {
    authenticatedUser: { basics: ["ユーザはメモを書く", "バックエンドはメモを記録する"] }
  }
}
`
    const base = targetOf(text, "notes")
    // 知っている種別は、設定の subjects.actors（nobody）と、authorizations の鍵
    const t: BehaviorSpecTarget = {
      ...base,
      usecase: {
        ...base.usecase,
        actorNames: [
          ["nobody", "ゲスト"],
          ["authenticatedUser", "ユーザ"]
        ]
      }
    }
    const spec = behaviorSpecText(t, "./s")
    const actors = [...spec.matchAll(/^ +(todo\("アクター[^"]*"\))$/gm)].map((m) => m[1])
    // 基本コース、書くで断られる、重なる（ふつうの道筋）、記録するで断られる（フロントでは始められる人）
    expect(actors).toEqual([
      `todo("アクター（authenticatedUser）")`,
      `todo("アクター（nobody）")`,
      `todo("アクター（authenticatedUser）")`,
      `todo("アクター（authenticatedUser。バックエンドはメモを記録する では nobody として断られる）")`
    ])
    // 英語（設定の language が en）
    const en = behaviorSpecText({ ...t, language: "en" }, "./s")
    expect(en).toContain(`todo("actor (nobody)")`)
    expect(en).toContain(
      `todo("actor (authenticatedUser, refused as nobody at バックエンドはメモを記録する)")`
    )
    // 知っている種別が、始められる人だけなら、だれも断られない（ふつうの道筋の置き物）
    expect(behaviorSpecText(base, "./s")).not.toContain("nobody")
    // 並びのシーンが 1 つだけなら、断りのゴールと、ふつうのゴールの見分けが付かないので、見分けない
    const one: BehaviorSpecTarget = {
      ...t,
      usecase: {
        ...t.usecase,
        scenarioClasses: (t.usecase.scenarioClasses ?? []).map((c) => ({
          ...c,
          grants: (c.grants ?? []).map((g) => ({ ...g, basics: ["ユーザはメモを書く"] }))
        }))
      }
    }
    expect(behaviorSpecText(one, "./s")).not.toContain("nobody")
  })

  it("英語（設定の language が en）: 置き物の文は英語。シーンの名前のほかに、日本語の文字が無い", () => {
    const t = targetOf(RETURN_BOOK + RETURN_BOOK_SCENARIO)
    const en = behaviorSpecText({ ...t, language: "en" }, "./s")
    expect(en).toContain(`U.basics.ユーザは返却する(todo("values of the first scene")),\n`)
    expect(en).toContain(`          todo("actor (member)")\n`)
    expect(en).toContain(`          todo("goal of the basic course")\n`)
    const names = t.usecase.scenes.map((s) => s.key)
    const rest = names.reduce((text, name) => text.replaceAll(name, ""), en)
    expect(rest).not.toMatch(/[぀-ヿ一-鿿]/)
  })

  it("初めのシーンが値を受けなければ、引数なしで呼ぶ。ゴールが 1 つなら、終わりにそのゴールを書く", () => {
    const t = targetOf(
      `export const SearchBooksScenes = {
  basics: { ユーザは本を探す: empty, システムは本を探す: empty },
  alternatives: empty,
  goals: { システムは本の一覧を見せる: withValues<{ count: number }>() }
} satisfies Scenes
export type SearchBooksScenes = typeof SearchBooksScenes
`,
      "catalog"
    )
    expect(behaviorSpecText(t, "../support")).toBe(`import { describe, expect, it } from "vitest"
import { R } from "@domain/usecases"
import { todo, useScenarioRunner } from "../support"

describe(R.catalog.keys.searchBooks, () => {
  const U = R.catalog.searchBooks
  const scenario = useScenarioRunner()

  describe("Basics", () => {
    describe(U.keys.basics.ユーザは本を探す, () => {
      it("should follow the basic course", async () => {
        const result = await scenario.run(
          U.basics.ユーザは本を探す(),
          todo("アクター")
        )
        expect(result.path).toEqual([
          U.keys.basics.ユーザは本を探す,
          U.keys.basics.システムは本を探す,
          U.keys.goals.システムは本の一覧を見せる
        ])
      })
    })
  })
})
`)
  })

  it("英語のシーンの名前でも、Basics と should follow the basic course の文字は同じ（英語）", () => {
    const t = targetOf(
      `export const SignInScenes = {
  basics: { userClicksSignIn: empty, backendStartsSession: empty },
  alternatives: { accountMissing_backendRejects: empty },
  goals: { frontendShowsHome: empty }
} satisfies Scenes
export type SignInScenes = typeof SignInScenes
`,
      "account"
    )
    expect(behaviorSpecText(t, "../../support/scenario"))
      .toBe(`import { describe, expect, it } from "vitest"
import { R } from "@domain/usecases"
import { todo, useScenarioRunner } from "../../support/scenario"

describe(R.account.keys.signIn, () => {
  const U = R.account.signIn
  const scenario = useScenarioRunner()

  describe("Basics", () => {
    describe(U.keys.basics.userClicksSignIn, () => {
      it("should follow the basic course", async () => {
        const result = await scenario.run(
          U.basics.userClicksSignIn(),
          todo("アクター")
        )
        expect(result.path).toEqual([
          U.keys.basics.userClicksSignIn,
          U.keys.basics.backendStartsSession,
          U.keys.goals.frontendShowsHome
        ])
      })
    })
  })
})
`)
  })

  it('識別子でないシーンの名前は、["…"] で引く（behavior の雛形と同じ決まり）', () => {
    const t = targetOf(
      `export const PayScenes = {
  basics: { "ユーザは 払う": withValues<{ amount: number }>(), "3Dセキュアの場合_システムは確かめる": empty },
  alternatives: empty,
  goals: { "システムは 領収を出す": empty }
} satisfies Scenes
export type PayScenes = typeof PayScenes
`,
      "shop"
    )
    const text = behaviorSpecText(t, "./s")
    expect(text).toContain(`    describe(U.keys.basics["ユーザは 払う"], () => {\n`)
    expect(text).toContain(`          U.basics["ユーザは 払う"](todo("初めのシーンの値")),\n`)
    expect(text).toContain(
      `          U.keys.basics["ユーザは 払う"],\n          U.keys.basics["3Dセキュアの場合_システムは確かめる"],\n          U.keys.goals["システムは 領収を出す"]\n`
    )
  })

  it("basics が空なら、流すシーンが無いので、Basics に it.todo だけ（支えを読み込まない）", () => {
    const t = targetOf(
      `export const NothingScenes = { basics: {}, alternatives: empty, goals: {} } satisfies Scenes
export type NothingScenes = typeof NothingScenes
`,
      "misc"
    )
    expect(behaviorSpecText(t, "./s")).toBe(`import { describe, it } from "vitest"
import { R } from "@domain/usecases"

describe(R.misc.keys.nothing, () => {
  describe("Basics", () => {
    it.todo("Basics")
  })
})
`)
  })
})

// ---- 道筋（behavior-spec.md の 4 節） ----

/** Inspector の Hello の形（このリポジトリのために書いた見本） */
const HELLO = `export const HelloScenes = {
  basics: {
    ユーザはHelloを送る: withValues<{ text: string }>(),
    システムはActorを確認する: empty,
    AuthenticatedUserの場合_システムはトランザクションを開始する: empty,
    システムはユーザ情報を取得する: empty
  },
  alternatives: empty,
  goals: {
    システムは返事をする: empty,
    Nobodyの場合_システムは返事をする: empty
  }
} satisfies Scenes
export type HelloScenes = typeof HelloScenes
export class HelloScenario extends Scenario<HelloScenes, ResponseDirective> {
  static readonly scenes = HelloScenes
  static readonly authorizations = { member: { basics: ["ユーザはHelloを送る"] } }
}
`

const HELLO_LINES = [
  { from: "ユーザはHelloを送る", to: "システムはActorを確認する" },
  {
    from: "システムはActorを確認する",
    to: "AuthenticatedUserの場合_システムはトランザクションを開始する"
  },
  { from: "システムはActorを確認する", to: "Nobodyの場合_システムは返事をする" },
  {
    from: "AuthenticatedUserの場合_システムはトランザクションを開始する",
    to: "システムはユーザ情報を取得する"
  },
  { from: "システムはユーザ情報を取得する", to: "システムは返事をする" },
  { from: "システムはユーザ情報を取得する", to: "Nobodyの場合_システムは返事をする" }
]

const keysOf = (steps: readonly { course: string; key: string }[]): string[] =>
  steps.map((s) => `${s.course}.${s.key}`)

describe("道筋の数え方と名前（behavior-spec.md の 4 節）", () => {
  it("分かれの無いもの: 1 本（基本コース。Basics の、初めのシーンの keys の describe の、should follow the basic course）", () => {
    const u = targetOf(HELLO).usecase
    const lines = [
      { from: "ユーザはHelloを送る", to: "システムはActorを確認する" },
      {
        from: "システムはActorを確認する",
        to: "AuthenticatedUserの場合_システムはトランザクションを開始する"
      },
      {
        from: "AuthenticatedUserの場合_システムはトランザクションを開始する",
        to: "システムはユーザ情報を取得する"
      },
      { from: "システムはユーザ情報を取得する", to: "システムは返事をする" }
    ]
    const named = namePaths(u, scenarioPaths(u, lines))
    expect(named.map((p) => [p.group, p.describes, p.name])).toEqual([
      ["Basics", ["U.keys.basics.ユーザはHelloを送る"], '"should follow the basic course"']
    ])
    expect(keysOf(named[0]!.steps)).toEqual([
      "basics.ユーザはHelloを送る",
      "basics.システムはActorを確認する",
      "basics.AuthenticatedUserの場合_システムはトランザクションを開始する",
      "basics.システムはユーザ情報を取得する",
      "goals.システムは返事をする"
    ])
  })

  it("同じ分岐のシーンに 2 か所から入るもの（Hello の形: 3 本。深さ優先で、線の順）: 外の describe（外れる前のシーン）が分ける", () => {
    const u = targetOf(HELLO).usecase
    const named = namePaths(u, scenarioPaths(u, HELLO_LINES))
    expect(named.map((p) => [p.group, p.describes, p.name, p.steps.length])).toEqual([
      ["Basics", ["U.keys.basics.ユーザはHelloを送る"], '"should follow the basic course"', 5],
      [
        "Alternatives",
        [
          "U.keys.basics.システムはユーザ情報を取得する",
          "U.keys.goals.Nobodyの場合_システムは返事をする"
        ],
        "`should reach ${U.keys.goals.Nobodyの場合_システムは返事をする}`",
        5
      ],
      [
        "Alternatives",
        [
          "U.keys.basics.システムはActorを確認する",
          "U.keys.goals.Nobodyの場合_システムは返事をする"
        ],
        "`should reach ${U.keys.goals.Nobodyの場合_システムは返事をする}`",
        3
      ]
    ])
  })

  it("代替コースのシーンを通るもの", () => {
    const u = targetOf(RETURN_BOOK).usecase
    const paths = scenarioPaths(u, [
      { from: "ユーザは返却する", to: "システムは貸出を確かめる" },
      { from: "システムは貸出を確かめる", to: "貸出が無い場合_システムは断る" },
      { from: "システムは貸出を確かめる", to: "システムは返却を記録する" },
      { from: "システムは返却を記録する", to: "システムは返却を伝える" },
      { from: "貸出が無い場合_システムは断る", to: "貸出が無い場合_システムは伝える" }
    ])
    const named = namePaths(u, paths)
    // 並びは線の順（代替コースが先）。基本コースは、並びによらず Basics
    expect(named.map((p) => [p.group, p.describes, p.name])).toEqual([
      [
        "Alternatives",
        [
          "U.keys.basics.システムは貸出を確かめる",
          "U.keys.alternatives.貸出が無い場合_システムは断る"
        ],
        "`should reach ${U.keys.goals.貸出が無い場合_システムは伝える}`"
      ],
      ["Basics", ["U.keys.basics.ユーザは返却する"], '"should follow the basic course"']
    ])
    expect(keysOf(named[0]!.steps)).toEqual([
      "basics.ユーザは返却する",
      "basics.システムは貸出を確かめる",
      "alternatives.貸出が無い場合_システムは断る",
      "goals.貸出が無い場合_システムは伝える"
    ])
  })

  it("輪のあるもの: 通ったシーンへ戻る線は、たどらない。戻る線しか無い枝は、道筋にしない", () => {
    const u = targetOf(RETURN_BOOK).usecase
    const paths = scenarioPaths(u, [
      { from: "ユーザは返却する", to: "システムは貸出を確かめる" },
      { from: "システムは貸出を確かめる", to: "貸出が無い場合_システムは断る" },
      { from: "システムは貸出を確かめる", to: "システムは返却を記録する" },
      // 戻る線（やり直し）
      { from: "貸出が無い場合_システムは断る", to: "ユーザは返却する" },
      { from: "システムは返却を記録する", to: "システムは貸出を確かめる" },
      { from: "システムは返却を記録する", to: "システムは返却を伝える" }
    ])
    expect(paths.map(keysOf)).toEqual([
      [
        "basics.ユーザは返却する",
        "basics.システムは貸出を確かめる",
        "basics.システムは返却を記録する",
        "goals.システムは返却を伝える"
      ]
    ])
  })

  it("behavior がガワだけ（線が無い）なら、道筋は無い。初めのシーンから出る線が無くても無い", () => {
    const u = targetOf(RETURN_BOOK).usecase
    expect(scenarioPaths(u, [])).toEqual([])
    expect(
      scenarioPaths(u, [{ from: "システムは返却を記録する", to: "システムは返却を伝える" }])
    ).toEqual([])
  })

  it("ゴールでないシーンで止まる枝は、道筋にしない。ゴールに着く枝と混ざっていれば、着くほうだけ", () => {
    const u = targetOf(RETURN_BOOK).usecase
    // 書きかけ: 2 つめのシーンがガワだけ（出る線が無い）
    expect(
      scenarioPaths(u, [{ from: "ユーザは返却する", to: "システムは貸出を確かめる" }])
    ).toEqual([])
    // 基本コースは、記録するシーンで止まる（ガワだけ）。代替コースは、ゴールに着く
    const paths = scenarioPaths(u, [
      { from: "ユーザは返却する", to: "システムは貸出を確かめる" },
      { from: "システムは貸出を確かめる", to: "システムは返却を記録する" },
      { from: "システムは貸出を確かめる", to: "貸出が無い場合_システムは断る" },
      { from: "貸出が無い場合_システムは断る", to: "貸出が無い場合_システムは伝える" }
    ])
    expect(paths.map(keysOf)).toEqual([
      [
        "basics.ユーザは返却する",
        "basics.システムは貸出を確かめる",
        "alternatives.貸出が無い場合_システムは断る",
        "goals.貸出が無い場合_システムは伝える"
      ]
    ])
  })

  it("同じ分岐のシーンで、ゴールが違えば、重ならない（同じ外と中の describe に、it が 2 つ）", () => {
    const u = targetOf(RETURN_BOOK).usecase
    const named = namePaths(
      u,
      scenarioPaths(u, [
        { from: "ユーザは返却する", to: "システムは貸出を確かめる" },
        { from: "システムは貸出を確かめる", to: "システムは返却を記録する" },
        { from: "システムは返却を記録する", to: "システムは返却を伝える" },
        { from: "システムは貸出を確かめる", to: "貸出が無い場合_システムは断る" },
        { from: "貸出が無い場合_システムは断る", to: "貸出が無い場合_システムは伝える" },
        { from: "貸出が無い場合_システムは断る", to: "システムは返却を伝える" }
      ])
    )
    const inner = [
      "U.keys.basics.システムは貸出を確かめる",
      "U.keys.alternatives.貸出が無い場合_システムは断る"
    ]
    expect(named.map((p) => [p.describes, p.name])).toEqual([
      [["U.keys.basics.ユーザは返却する"], '"should follow the basic course"'],
      [inner, "`should reach ${U.keys.goals.貸出が無い場合_システムは伝える}`"],
      [inner, "`should reach ${U.keys.goals.システムは返却を伝える}`"]
    ])
  })

  it("同じ中の describe の中で名前が重なれば、2 つめから ` (2)`（from は書き添えない）。重なりは、読んだ道筋の全部で決める", () => {
    const u = targetOf(
      `export const ReturnBookScenes = {
  basics: { ユーザは返却する: empty, システムは貸出を確かめる: empty, システムは返却を記録する: empty },
  alternatives: { 貸出が無い場合_システムは断る: empty, システムは延滞を確かめる: empty, システムは罰金を記録する: empty },
  goals: { システムは返却を伝える: empty, 貸出が無い場合_システムは伝える: empty }
} satisfies Scenes
export type ReturnBookScenes = typeof ReturnBookScenes
`
    ).usecase
    const named = namePaths(
      u,
      scenarioPaths(u, [
        { from: "ユーザは返却する", to: "システムは貸出を確かめる" },
        { from: "システムは貸出を確かめる", to: "システムは返却を記録する" },
        { from: "システムは返却を記録する", to: "システムは返却を伝える" },
        { from: "システムは貸出を確かめる", to: "貸出が無い場合_システムは断る" },
        { from: "貸出が無い場合_システムは断る", to: "システムは延滞を確かめる" },
        { from: "貸出が無い場合_システムは断る", to: "システムは罰金を記録する" },
        { from: "貸出が無い場合_システムは断る", to: "システムは返却を伝える" },
        { from: "システムは延滞を確かめる", to: "貸出が無い場合_システムは伝える" },
        { from: "システムは罰金を記録する", to: "貸出が無い場合_システムは伝える" }
      ])
    )
    expect(named.map((p) => p.name)).toEqual([
      '"should follow the basic course"',
      "`should reach ${U.keys.goals.貸出が無い場合_システムは伝える}`",
      "`should reach ${U.keys.goals.貸出が無い場合_システムは伝える} (2)`",
      "`should reach ${U.keys.goals.システムは返却を伝える}`"
    ])
    // 1 本めに試験があっても、残る 2 本めは ` (2)` のまま（ファイルに今ある試験でなく、道筋の全部で決める）
    const tested = named[1]!.steps.map((s) => ({ course: s.course, key: s.key }))
    const lines = [
      { from: "ユーザは返却する", to: "システムは貸出を確かめる" },
      { from: "システムは貸出を確かめる", to: "システムは返却を記録する" },
      { from: "システムは返却を記録する", to: "システムは返却を伝える" },
      { from: "システムは貸出を確かめる", to: "貸出が無い場合_システムは断る" },
      { from: "貸出が無い場合_システムは断る", to: "システムは延滞を確かめる" },
      { from: "貸出が無い場合_システムは断る", to: "システムは罰金を記録する" },
      { from: "貸出が無い場合_システムは断る", to: "システムは返却を伝える" },
      { from: "システムは延滞を確かめる", to: "貸出が無い場合_システムは伝える" },
      { from: "システムは罰金を記録する", to: "貸出が無い場合_システムは伝える" }
    ]
    const missing = missingPaths(u, lines, [tested])
    expect(missing.map((p) => p.name)).toEqual([
      '"should follow the basic course"',
      "`should reach ${U.keys.goals.貸出が無い場合_システムは伝える} (2)`",
      "`should reach ${U.keys.goals.システムは返却を伝える}`"
    ])
    // 外と中の describe は 1 つずつ。中に、試験の無い it だけ
    const text = missingPathLines(
      u,
      missing.filter((p) => p.group === "Alternatives")
    )
    expect(text.filter((l) => l.trimStart().startsWith("describe("))).toEqual([
      "describe(U.keys.basics.システムは貸出を確かめる, () => {",
      "  describe(U.keys.alternatives.貸出が無い場合_システムは断る, () => {"
    ])
    expect(text.filter((l) => l.trimStart().startsWith("it("))).toHaveLength(2)
  })

  it("試験があるか: 同じ並びの配列（keys の取り出しか、シーンの名前の文字）があれば、ある。置き物入りの配列は数えない", () => {
    const d = freshDir()
    const file = write(
      join(d, "hello.behavior.spec.ts"),
      `const a = [
  U.keys.basics.ユーザはHelloを送る,
  U.keys.basics.システムはActorを確認する,
  U.keys.basics["AuthenticatedUserの場合_システムはトランザクションを開始する"],
  R.application.hello.keys.basics.システムはユーザ情報を取得する,
  U.keys.goals.システムは返事をする
]
const b = ["ユーザはHelloを送る", "システムはActorを確認する", \`Nobodyの場合_システムは返事をする\`]
// 置き物が入っている（数えない）
const c = [
  U.keys.basics.ユーザはHelloを送る,
  U.keys.basics.システムはActorを確認する,
  U.keys.basics.AuthenticatedUserの場合_システムはトランザクションを開始する,
  U.keys.basics.システムはユーザ情報を取得する,
  todo("ゴール")
]
// コースの違う keys（数えない）
const e = [
  U.keys.basics.ユーザはHelloを送る,
  U.keys.basics.システムはActorを確認する,
  U.keys.basics.AuthenticatedUserの場合_システムはトランザクションを開始する,
  U.keys.basics.システムはユーザ情報を取得する,
  U.keys.alternatives.Nobodyの場合_システムは返事をする
]
`
    )
    const { arrays, placeholders } = readSpecArrays(file)
    expect(arrays).toHaveLength(3)
    // 終わりだけが置き物の配列（c）は、置き物の前までを別に返す
    expect(placeholders.map((a) => a.length)).toEqual([4])
    const u = targetOf(HELLO).usecase
    expect(missingPaths(u, HELLO_LINES, arrays).map((p) => [p.describes, p.name])).toEqual([
      [
        [
          "U.keys.basics.システムはユーザ情報を取得する",
          "U.keys.goals.Nobodyの場合_システムは返事をする"
        ],
        "`should reach ${U.keys.goals.Nobodyの場合_システムは返事をする}`"
      ]
    ])
    // 置き物の入った配列だけなら、3 本とも無い
    expect(missingPaths(u, HELLO_LINES, [])).toHaveLength(3)
  })

  it("基本コースの試験が無く、終わりだけが置き物で、その前がゴールの前までと同じ配列があれば、置き物のまま（基本コースだけ）", () => {
    const d = freshDir()
    const file = write(
      join(d, "hello.behavior.spec.ts"),
      `const a = [
  U.keys.basics.ユーザはHelloを送る,
  U.keys.basics.システムはActorを確認する,
  U.keys.basics.AuthenticatedUserの場合_システムはトランザクションを開始する,
  U.keys.basics.システムはユーザ情報を取得する,
  todo("基本コースのゴール")
]
// 置き物が終わりでない（数えない）
const b = [U.keys.basics.ユーザはHelloを送る, todo("x"), U.keys.goals.Nobodyの場合_システムは返事をする]
// 置き物でない呼び出し（数えない）
const c = [U.keys.basics.ユーザはHelloを送る, U.keys.basics.システムはActorを確認する, other()]
`
    )
    const { arrays, placeholders } = readSpecArrays(file)
    expect(arrays).toEqual([])
    expect(placeholders).toHaveLength(1)
    const u = targetOf(HELLO).usecase
    const found = missingPaths(u, HELLO_LINES, arrays, placeholders)
    expect(found.map((p) => [p.group, p.placeholder === true])).toEqual([
      ["Basics", true],
      ["Alternatives", false],
      ["Alternatives", false]
    ])
    // 置き物の前が、道筋と合わなければ、今までどおり（it を足す）
    const short = [placeholders[0]!.slice(0, 3)]
    expect(missingPaths(u, HELLO_LINES, arrays, short)[0]!.placeholder).toBeUndefined()
  })
})

// ---- 定義の @next から、全部の道筋を書く（behavior-spec.md の 3 節） ----

/** Hello の形の、@next のある定義（basics 6 つ、ゴール 2 つ、@next 3 つ。このリポジトリのために書いた見本） */
const HELLO_NEXT = `export const HelloScenes = {
  basics: {
    ユーザはHelloを送る: withValues<{ text: string }>(),
    /** @next Nobodyの場合_システムは返事をする */
    システムはActorを確認する: empty,
    AuthenticatedUserの場合_システムはトランザクションを開始する: empty,
    /** @next Nobodyの場合_システムは返事をする */
    システムはユーザ情報を取得する: empty,
    システムは挨拶を作る: empty,
    /** @next システムは返事をする */
    システムはトランザクションを終える: empty
  },
  alternatives: empty,
  goals: {
    システムは返事をする: empty,
    Nobodyの場合_システムは返事をする: empty
  }
} satisfies Scenes
export type HelloScenes = typeof HelloScenes
export class HelloScenario extends Scenario<HelloScenes, ResponseDirective> {
  static readonly scenes = HelloScenes
  static readonly authorizations = { member: { basics: ["ユーザはHelloを送る"] } }
}
`

/** HELLO_NEXT の骨組みの全文 */
const HELLO_NEXT_SPEC = `import { describe, expect, it } from "vitest"
import { R } from "@domain/usecases"
import { todo, useScenarioRunner } from "../../support/scenario"

describe(R.application.keys.hello, () => {
  const U = R.application.hello
  const scenario = useScenarioRunner()

  describe("Basics", () => {
    describe(U.keys.basics.ユーザはHelloを送る, () => {
      it("should follow the basic course", async () => {
        const result = await scenario.run(
          U.basics.ユーザはHelloを送る(todo("初めのシーンの値")),
          todo("アクター（member）")
        )
        expect(result.path).toEqual([
          U.keys.basics.ユーザはHelloを送る,
          U.keys.basics.システムはActorを確認する,
          U.keys.basics.AuthenticatedUserの場合_システムはトランザクションを開始する,
          U.keys.basics.システムはユーザ情報を取得する,
          U.keys.basics.システムは挨拶を作る,
          U.keys.basics.システムはトランザクションを終える,
          U.keys.goals.システムは返事をする
        ])
      })
    })
  })

  describe("Alternatives", () => {
    describe(U.keys.basics.システムはActorを確認する, () => {
      describe(U.keys.goals.Nobodyの場合_システムは返事をする, () => {
        it(\`should reach \${U.keys.goals.Nobodyの場合_システムは返事をする}\`, async () => {
          const result = await scenario.run(
            U.basics.ユーザはHelloを送る(todo("初めのシーンの値")),
            todo("アクター（member）")
          )
          expect(result.path).toEqual([
            U.keys.basics.ユーザはHelloを送る,
            U.keys.basics.システムはActorを確認する,
            U.keys.goals.Nobodyの場合_システムは返事をする
          ])
        })
      })
    })
    describe(U.keys.basics.システムはユーザ情報を取得する, () => {
      describe(U.keys.goals.Nobodyの場合_システムは返事をする, () => {
        it(\`should reach \${U.keys.goals.Nobodyの場合_システムは返事をする}\`, async () => {
          const result = await scenario.run(
            U.basics.ユーザはHelloを送る(todo("初めのシーンの値")),
            todo("アクター（member）")
          )
          expect(result.path).toEqual([
            U.keys.basics.ユーザはHelloを送る,
            U.keys.basics.システムはActorを確認する,
            U.keys.basics.AuthenticatedUserの場合_システムはトランザクションを開始する,
            U.keys.basics.システムはユーザ情報を取得する,
            U.keys.goals.Nobodyの場合_システムは返事をする
          ])
        })
      })
    })
  })
})
`

describe("定義の @next から、全部の道筋を書く（behavior-spec.md の 3 節）", () => {
  it("Hello の形（basics 6、ゴール 2、@next 3）: 基本コースのゴールを埋め、Alternatives に 2 本（外はシナリオの順）", () => {
    expect(behaviorSpecText(targetOf(HELLO_NEXT, "application"), "../../support/scenario")).toBe(
      HELLO_NEXT_SPEC
    )
  })

  it("数える線は、basics の並び、@next、behavior の線の足し合わせ（重なれば 1 つ。図の sceneSources と同じ順）", () => {
    const u = targetOf(HELLO_NEXT).usecase
    expect(scenarioLines(u).map((l) => `${l.from} -> ${l.to}`)).toEqual([
      "ユーザはHelloを送る -> システムはActorを確認する",
      "システムはActorを確認する -> AuthenticatedUserの場合_システムはトランザクションを開始する",
      "AuthenticatedUserの場合_システムはトランザクションを開始する -> システムはユーザ情報を取得する",
      "システムはユーザ情報を取得する -> システムは挨拶を作る",
      "システムは挨拶を作る -> システムはトランザクションを終える",
      "システムはトランザクションを終える -> システムは返事をする",
      "システムはActorを確認する -> Nobodyの場合_システムは返事をする",
      "システムはユーザ情報を取得する -> Nobodyの場合_システムは返事をする"
    ])
    // behavior の線は、重なれば 1 つ。新しいものは、行き先のシーンの定義の順の所に入る
    expect(
      scenarioLines(u, [
        { from: "システムはActorを確認する", to: "Nobodyの場合_システムは返事をする" },
        { from: "システムは挨拶を作る", to: "Nobodyの場合_システムは返事をする" }
      ]).slice(6)
    ).toEqual([
      { from: "システムはActorを確認する", to: "Nobodyの場合_システムは返事をする" },
      { from: "システムはユーザ情報を取得する", to: "Nobodyの場合_システムは返事をする" },
      { from: "システムは挨拶を作る", to: "Nobodyの場合_システムは返事をする" }
    ])
  })

  it("@next が 1 つも無い定義は、今までの骨組みと同じ（Alternatives を書かない）", () => {
    const text = behaviorSpecText(targetOf(HELLO, "application"), "./s")
    expect(text).not.toContain("Alternatives")
    expect(text).toContain(
      `          U.keys.basics.システムはユーザ情報を取得する,\n          todo("基本コースのゴール")\n`
    )
  })

  it("基本コースがゴールに着かなければ、終わりは今までの決まり（置き物）。ほかの道筋は書く", () => {
    const t = targetOf(
      `export const ReturnBookScenes = {
  basics: {
    ユーザは返却する: withValues<{ bookId: string }>(),
    /** @next 貸出が無い場合_システムは断る */
    システムは貸出を確かめる: empty,
    システムは返却を記録する: empty
  },
  alternatives: {
    /** @next 貸出が無い場合_システムは伝える */
    貸出が無い場合_システムは断る: empty
  },
  goals: { システムは返却を伝える: empty, 貸出が無い場合_システムは伝える: empty }
} satisfies Scenes
export type ReturnBookScenes = typeof ReturnBookScenes
`
    )
    const text = behaviorSpecText(t, "./s")
    expect(text).toContain(
      `          U.keys.basics.システムは返却を記録する,\n          todo("基本コースのゴール")\n`
    )
    expect(text).toContain(
      [
        `  describe("Alternatives", () => {`,
        `    describe(U.keys.basics.システムは貸出を確かめる, () => {`,
        `      describe(U.keys.alternatives.貸出が無い場合_システムは断る, () => {`,
        "        it(`should reach ${U.keys.goals.貸出が無い場合_システムは伝える}`, async () => {"
      ].join("\n")
    )
  })
})

// ---- 命令（scaffold） ----

/** 型の検査の見本: Robustive-ts 1.4.0 の形（R.<d>.keys.<u>、R.<d>.<u>.keys.<c>.<s>、R.<d>.<u>.<c>.<s>(…)）の最小の型 */
const LIB = `export type Empty = Record<string, never>
export declare const empty: Empty
export declare function withValues<T extends object>(): T
export type Scenes = { basics: object; alternatives: object; goals: object }
export declare class Scenario<Z extends Scenes, D> {
  private readonly _scenes: Z
  private readonly _directive: D
}
export interface Usecase<D, U> {
  readonly domain: D
  readonly name: U
}
type ScenesOf<S> = S extends abstract new () => Scenario<infer Z, unknown> ? Z : never
type Factory<T, D, U> = {
  readonly [K in keyof T]: T[K] extends Empty
    ? (id?: string) => Usecase<D, U>
    : (withValues: T[K], id?: string) => Usecase<D, U>
}
type CourseSelector<Z extends Scenes, D, U> = {
  readonly keys: { readonly [C in keyof Z]: { readonly [K in keyof Z[C]]: K } }
} & { readonly [C in keyof Z]: Factory<Z[C], D, U> }
export type Robustive<R> = { readonly keys: { readonly [D in keyof R]: D } } & {
  readonly [D in keyof R]: { readonly keys: { readonly [U in keyof R[D]]: U } } & {
    readonly [U in keyof R[D]]: CourseSelector<ScenesOf<R[D][U]>, D, U>
  }
}
export declare function robustive<R>(requirements: R): Robustive<R>
`

/** vitest の型の代わり（使う所だけ。toEqual は、期待の型を、確かめる値の型に揃える） */
const VITEST = `export declare function describe(name: string, fn: () => void): void
export declare const it: ((name: string, fn: () => Promise<void>) => void) & {
  todo(name: string): void
}
export declare function expect<T>(actual: T): { toEqual(expected: T): void }
`

/** 約束どおりの形の、最小の支え（behavior-spec.md の 2 節） */
const SUPPORT = `import type { Actor } from "@domain/actors"
import type { Usecase } from "@lib/robustive"

export function useScenarioRunner(): {
  run(
    usecase: Usecase<string, string>,
    actor: Actor,
    options?: { readonly before?: () => Promise<void> }
  ): Promise<{
    readonly path: readonly string[]
    readonly frontend: readonly string[]
    readonly backend: readonly (readonly string[])[]
  }>
} {
  return {
    run: async () => {
      throw new Error("NotImplementedYet: 支え")
    }
  }
}

export function todo(what: string): never {
  throw new Error(\`NotImplementedYet: \${what}\`)
}
`

const SUPPORT_PATH = "src/implementation/test/support/scenario.ts"

/** 型の検査ができる見本（Hello と returnBook の定義、R、支え）。support が false なら、支えを置かない */
function app(options: { support?: boolean; config?: string; hello?: string } = {}): string {
  const d = freshDir()
  write(join(d, "src/lib/robustive.d.ts"), LIB)
  write(join(d, "src/stubs/vitest.d.ts"), VITEST)
  write(join(d, "src/domain/actors/index.ts"), `export type Actor = { readonly kind: string }\n`)
  write(
    join(d, "src/domain/usecases/directive.ts"),
    `export type ResponseDirective = { case: "done" }\n`
  )
  write(
    join(d, "src/domain/usecases/index.ts"),
    `import { robustive } from "@lib/robustive"\nimport { requirements } from "./requirements.generated"\n\nexport const R = robustive(requirements)\n`
  )
  const head = `import { Scenario, empty, withValues, type Scenes } from "@lib/robustive"\nimport type { ResponseDirective } from "@domain/usecases/directive"\n\n`
  write(join(d, "src/domain/usecases/application/hello.ts"), head + (options.hello ?? HELLO))
  write(
    join(d, "src/domain/usecases/lending/returnBook.ts"),
    head + RETURN_BOOK + RETURN_BOOK_SCENARIO
  )
  if (options.support !== false) write(join(d, SUPPORT_PATH), SUPPORT)
  write(
    join(d, "tsconfig.json"),
    JSON.stringify({
      compilerOptions: {
        target: "ES2022",
        lib: ["ES2022"],
        module: "ESNext",
        moduleResolution: "Bundler",
        strict: true,
        noEmit: true,
        noUnusedLocals: true,
        skipLibCheck: true,
        types: [],
        baseUrl: ".",
        paths: {
          vitest: ["src/stubs/vitest.d.ts"],
          "@lib/*": ["src/lib/*"],
          "@domain/*": ["src/domain/*"]
        }
      },
      // 振る舞いの試験の骨組みと支えだけ（behavior と choreography の型は、ここでは見ない）
      include: ["src/implementation/test/**/*.ts"]
    })
  )
  write(
    join(d, "robustive.config.ts"),
    `export default ${options.config ?? `{ usecases: "src/domain/usecases", out: "diagrams" }`}\n`
  )
  return d
}

function typeErrors(d: string): string[] {
  const parsed = ts.getParsedCommandLineOfConfigFile(join(d, "tsconfig.json"), undefined, {
    ...ts.sys,
    onUnRecoverableConfigFileDiagnostic: () => undefined
  })
  if (parsed === undefined) throw new Error("tsconfig が読めない")
  return ts
    .getPreEmitDiagnostics(ts.createProgram(parsed.fileNames, parsed.options))
    .map(
      (x) =>
        `${x.file === undefined ? "" : relative(d, x.file.fileName)}: ${ts.flattenDiagnosticMessageText(x.messageText, "\n")}`
    )
}

function scaffold(d: string) {
  const r = ioOf()
  const code = run(["scaffold", "--config", join(d, "robustive.config.ts")], r.io)
  return { code, out: r.out(), err: r.err() }
}

const HELLO_SPEC = "src/implementation/test/behavior/application/hello.behavior.spec.ts"
const HELLO_BEHAVIOR = "src/implementation/shared/behaviors/application/hello.behavior.ts"

/** Hello の behavior（3 本の道筋が読める形） */
const HELLO_IMPLEMENTED = `import { R } from "@domain/usecases"

export function createHelloBehavior() {
  const { basics: B } = R.application.hello.keys
  return (actor: { kind: string }, scenario: any) => ({
    [B.ユーザはHelloを送る]: () => scenario.just(scenario.basics.システムはActorを確認する()),
    [B.システムはActorを確認する]: () =>
      actor.kind !== "nobody"
        ? scenario.just(scenario.basics.AuthenticatedUserの場合_システムはトランザクションを開始する())
        : scenario.just(scenario.goals.Nobodyの場合_システムは返事をする()),
    [B.AuthenticatedUserの場合_システムはトランザクションを開始する]: () =>
      scenario.just(scenario.basics.システムはユーザ情報を取得する()),
    [B.システムはユーザ情報を取得する]: (user: unknown) =>
      user !== null
        ? scenario.just(scenario.goals.システムは返事をする())
        : scenario.just(scenario.goals.Nobodyの場合_システムは返事をする())
  })
}
`

describe("scaffold の、振る舞いの試験の骨組み（SPEC 8.9 節）", () => {
  it("作った骨組みは、約束どおりの支えと一緒に、型の検査を通る。名前を間違えれば、型の検査が止める", () => {
    const d = app()
    const r = scaffold(d)
    expect(r.err).toBe("")
    expect(r.code).toBe(0)
    expect(existsSync(join(d, HELLO_SPEC))).toBe(true)
    expect(r.out).not.toContain("no behavior test support")
    expect(typeErrors(d)).toEqual([])
    // 足す it の文（Alternatives の中）も、型の検査を通る
    const u = targetOf(HELLO, "application").usecase
    const lines = missingPathLines(
      u,
      missingPaths(u, HELLO_LINES, []).filter((p) => p.group === "Alternatives")
    )
    const spec = readFileSync(join(d, HELLO_SPEC), "utf8")
    write(
      join(d, HELLO_SPEC),
      spec.replace(
        /\n {2}\}\)\n\}\)\n$/,
        `\n  })\n\n  describe("Alternatives", () => {\n${lines.map((l) => `    ${l}`).join("\n")}\n  })\n})\n`
      )
    )
    expect(typeErrors(d)).toEqual([])
    // 名前を間違えると、止まる
    write(
      join(d, HELLO_SPEC),
      spec.replace("U.keys.basics.システムはActorを確認する", "U.keys.basics.システムは確認する")
    )
    expect(typeErrors(d).length).toBeGreaterThan(0)
  })

  it("支えのファイルが無ければ、骨組みは作り、TypeScript の節の数の行の前に [required] と言う", () => {
    const d = app({ support: false })
    const r = scaffold(d)
    expect(r.code).toBe(0)
    expect(existsSync(join(d, HELLO_SPEC))).toBe(true)
    expect(r.out).toContain(
      `\n\n[required]: no behavior test support: ${shown(d, SUPPORT_PATH)} (export useScenarioRunner and todo; see the README for the form)\n[gen] 8, [exists] 0, [missing] 0\n\n# Registry\n`
    )
  })

  it("骨組みがもうあれば、書き換えず、図と同じ読みで道筋を数え、試験の無い道筋を言う（Hello の形。1 本だけ試験がある）", () => {
    const d = app()
    expect(scaffold(d).code).toBe(0)
    // behavior がガワだけなら、道筋が読めないので、何も言わない
    const shell = scaffold(d)
    expect(shell.out).toContain(`        [exists]: ${shown(d, HELLO_SPEC)}\n\n`)
    expect(shell.out).toContain("[gen] 0, [exists] 8, [missing] 0\n")

    write(join(d, HELLO_BEHAVIOR), HELLO_IMPLEMENTED)
    // 基本コースのゴールを埋めた（1 本だけ試験がある）
    const spec = readFileSync(join(d, HELLO_SPEC), "utf8").replace(
      `todo("基本コースのゴール")`,
      "U.keys.goals.システムは返事をする"
    )
    write(join(d, HELLO_SPEC), spec)
    const before = filesOf(join(d, "src"))
    const r = scaffold(d)
    expect(r.code).toBe(0)
    expect(filesOf(join(d, "src"))).toEqual(before)
    const start = r.out.indexOf("application\n")
    // 外の describe は、シナリオの順（外れる前のシーンが、基本コースの上で早いものから）
    expect(r.out.slice(start, r.out.indexOf("\n\n", start))).toBe(
      [
        "application",
        "  └─ hello",
        `        [exists]: ${shown(d, HELLO_BEHAVIOR)}`,
        `        [exists]: ${shown(d, "src/implementation/backend/choreographies/application/hello.choreography.ts")}`,
        `        [exists]: ${shown(d, "src/implementation/frontend-shared/choreographies/application/hello.choreography.ts")}`,
        `        [exists]: ${shown(d, HELLO_SPEC)}`,
        `              [missing]: untested paths (add to describe("Alternatives")):`,
        `                describe(U.keys.basics.システムはActorを確認する, () => {`,
        `                  describe(U.keys.goals.Nobodyの場合_システムは返事をする, () => {`,
        "                    it(`should reach ${U.keys.goals.Nobodyの場合_システムは返事をする}`, async () => {",
        `                      const result = await scenario.run(`,
        `                        U.basics.ユーザはHelloを送る(todo("初めのシーンの値")),`,
        `                        todo("アクター（member）")`,
        `                      )`,
        `                      expect(result.path).toEqual([`,
        `                        U.keys.basics.ユーザはHelloを送る,`,
        `                        U.keys.basics.システムはActorを確認する,`,
        `                        U.keys.goals.Nobodyの場合_システムは返事をする`,
        `                      ])`,
        `                    })`,
        `                  })`,
        `                })`,
        `                describe(U.keys.basics.システムはユーザ情報を取得する, () => {`,
        `                  describe(U.keys.goals.Nobodyの場合_システムは返事をする, () => {`,
        "                    it(`should reach ${U.keys.goals.Nobodyの場合_システムは返事をする}`, async () => {",
        `                      const result = await scenario.run(`,
        `                        U.basics.ユーザはHelloを送る(todo("初めのシーンの値")),`,
        `                        todo("アクター（member）")`,
        `                      )`,
        `                      expect(result.path).toEqual([`,
        `                        U.keys.basics.ユーザはHelloを送る,`,
        `                        U.keys.basics.システムはActorを確認する,`,
        `                        U.keys.basics.AuthenticatedUserの場合_システムはトランザクションを開始する,`,
        `                        U.keys.basics.システムはユーザ情報を取得する,`,
        `                        U.keys.goals.Nobodyの場合_システムは返事をする`,
        `                      ])`,
        `                    })`,
        `                  })`,
        `                })`
      ].join("\n")
    )
    expect(r.out).toContain("[gen] 0, [exists] 8, [missing] 2\n")

    // 骨組みのまま（ゴールが置き物）なら、it を足さず、置き物を書き換えると言う。[missing] には 1 と数える
    write(
      join(d, HELLO_SPEC),
      spec.replace("U.keys.goals.システムは返事をする", `todo("基本コースのゴール")`)
    )
    const pending = scaffold(d)
    expect(pending.out).toContain(
      `        [exists]: ${shown(d, HELLO_SPEC)}\n              [missing]: the basics goal is still a placeholder (replace todo("基本コースのゴール") with the line below):\n                U.keys.goals.システムは返事をする\n              [missing]: untested paths (add to describe("Alternatives")):\n`
    )
    expect(pending.out).not.toContain(`untested paths (add to describe("Basics"))`)
    expect(pending.out).toContain("[missing] 3\n")

    // 基本コースの試験も無ければ、Basics の見出しが先
    write(join(d, HELLO_SPEC), "// まだ書いていない\n")
    const none = scaffold(d)
    expect(none.out).toContain(
      `        [exists]: ${shown(d, HELLO_SPEC)}\n              [missing]: untested paths (add to describe("Basics")):\n                describe(U.keys.basics.ユーザはHelloを送る, () => {\n                  it("should follow the basic course", async () => {\n`
    )
    expect(none.out).toContain("[missing] 3\n")
  })

  it("書きかけの behavior（途中のシーンがガワだけ）では、途中で終わる並びを、足す試験として言わない", () => {
    const d = app()
    expect(scaffold(d).code).toBe(0)
    write(
      join(d, HELLO_BEHAVIOR),
      `import { R } from "@domain/usecases"

export function createHelloBehavior() {
  const { basics: B } = R.application.hello.keys
  return (_actor: unknown, scenario: any) => ({
    [B.ユーザはHelloを送る]: () => scenario.just(scenario.basics.システムはActorを確認する()),
    [B.システムはActorを確認する]: () => {
      throw new Error("NotImplementedYet: application.hello.basics.システムはActorを確認する")
    }
  })
}
`
    )
    const r = scaffold(d)
    expect(r.code).toBe(0)
    expect(r.out).not.toContain("untested paths")
    // [missing] は、behavior の足りないガワ（2 つ）だけ
    expect(r.out).toContain("[gen] 0, [exists] 8, [missing] 2\n")
  })

  it("何も変えずにもう 1 度流すと、何も変わらない（ファイルも、出力も）", () => {
    const d = app()
    expect(scaffold(d).code).toBe(0)
    write(join(d, HELLO_BEHAVIOR), HELLO_IMPLEMENTED)
    const files = filesOf(d)
    const first = scaffold(d)
    const second = scaffold(d)
    expect(filesOf(d)).toEqual(files)
    expect(second.out).toBe(first.out)
  })

  it('"beside" なら behavior の隣。false なら作らない', () => {
    const beside = app({
      config: `{ usecases: "src/domain/usecases", out: "diagrams", code: { tests: "beside" } }`
    })
    expect(scaffold(beside).code).toBe(0)
    const path = "src/implementation/shared/behaviors/application/hello.behavior.spec.ts"
    expect(readFileSync(join(beside, path), "utf8")).toContain(
      `import { todo, useScenarioRunner } from "../../../test/support/scenario"\n`
    )
    expect(existsSync(join(beside, "src/implementation/test/behavior"))).toBe(false)

    const off = app({
      config: `{ usecases: "src/domain/usecases", out: "diagrams", code: { tests: { behavior: false } } }`
    })
    const r = scaffold(off)
    expect(existsSync(join(off, "src/implementation/test/behavior"))).toBe(false)
    expect(r.out).not.toContain("behavior.spec.ts")
  })
  it("@next のある定義の骨組みは、Alternatives まで型の検査を通り、流し直しても [missing] が出ない（behavior がガワでも、@next の線で数える）", () => {
    const d = app({ hello: HELLO_NEXT })
    const first = scaffold(d)
    expect(first.err).toBe("")
    expect(first.code).toBe(0)
    // 骨組みの置き場から見た支えの道も、全文の見本と同じ（../../support/scenario）。R は、既定（code.imports が
    // "relative"）なので、骨組みの置き場からの相対の道
    expect(readFileSync(join(d, HELLO_SPEC), "utf8")).toBe(
      HELLO_NEXT_SPEC.replace('from "@domain/usecases"', 'from "../../../../domain/usecases"')
    )
    expect(typeErrors(d)).toEqual([])
    const again = scaffold(d)
    expect(again.code).toBe(0)
    expect(again.out).toContain(`        [exists]: ${shown(d, HELLO_SPEC)}\n\n`)
    expect(again.out).not.toContain("untested paths")
    expect(again.out).not.toContain("still a placeholder")
    expect(again.out).toContain("[gen] 0, [exists] 8, [missing] 0\n")

    // Alternatives の it を 1 つ消すと、その道筋を、試験の無い道筋として言う（@next の線だけで数える）
    const spec = readFileSync(join(d, HELLO_SPEC), "utf8")
    const from = spec.indexOf("    describe(U.keys.basics.システムはActorを確認する, () => {")
    const to = spec.indexOf("    describe(U.keys.basics.システムはユーザ情報を取得する, () => {")
    write(join(d, HELLO_SPEC), spec.slice(0, from) + spec.slice(to))
    const less = scaffold(d)
    expect(less.out).toContain(
      `        [exists]: ${shown(d, HELLO_SPEC)}\n              [missing]: untested paths (add to describe("Alternatives")):\n                describe(U.keys.basics.システムはActorを確認する, () => {\n`
    )
    expect(less.out).toContain("[gen] 0, [exists] 8, [missing] 1\n")
  })
})
