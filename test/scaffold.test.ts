import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync
} from "node:fs"
import { tmpdir } from "node:os"
import { join, relative, resolve } from "node:path"
import { pathToFileURL } from "node:url"
import { format, resolveConfig } from "prettier"
import { afterAll, describe, expect, it } from "vitest"
import { run, type Io } from "../src/command.js"
import {
  backendChoreographyText,
  backendTestText,
  behaviorText,
  compareBaseline,
  formatComparison,
  frontendChoreographyText,
  frontendTestText,
  pendingLines,
  pendingMarks,
  SCAFFOLD_WORDS,
  type ScaffoldTarget
} from "../src/core/index.js"
import { JAVA_WORDS } from "../src/core/contract/javaWords.js"
import {
  backendChoreographiesText,
  frontendChoreographiesText,
  requirementsTableText
} from "../src/core/registry.js"
import { readCode } from "../src/read/code.js"
import { readNotImplementedMarks } from "../src/read/scaffold.js"
import { parseScenesSource } from "../src/read/scenes.js"
import { ROOT } from "./helpers.js"

const dir = mkdtempSync(join(tmpdir(), "robustive-scaffold-"))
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

function ioOf(cwd: string) {
  const stdout: string[] = []
  const stderr: string[] = []
  const io: Io = {
    stdout: (t) => stdout.push(t),
    stderr: (t) => stderr.push(t),
    now: () => "2026-12-15 00:00 +09:00",
    git: () => null,
    cwd: () => cwd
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
  if (existsSync(root)) walk(root)
  return out
}

// ---- 雛形の文（docs/specifications/scaffold-typescript.md の例と、1 バイトも違わない） ----

const SPEC_TEXT = readFileSync(
  join(ROOT, "docs", "specifications", "scaffold-typescript.md"),
  "utf8"
)

/**
 * 仕様の文書の、行の頭から始まる ```ts の塊（書いた順）: 定義、behavior、バックエンドとフロントの choreography、2 つの試験。
 * 箇条の中の（字下げした）塊は、含めない
 */
const SPEC_BLOCKS = [...SPEC_TEXT.matchAll(/^```ts\n([\s\S]*?)^```/gm)].map((m) => m[1] ?? "")

/** 箇条の中の（字下げした）```ts の塊の、字下げを外したもの（書いた順） */
const SPEC_ITEM_BLOCKS = [...SPEC_TEXT.matchAll(/^( +)```ts\n([\s\S]*?)^\1```/gm)].map((m) =>
  (m[2] ?? "")
    .split("\n")
    .map((l) => l.slice((m[1] ?? "").length))
    .join("\n")
)

const targetOf = (
  text: string,
  domain = "account",
  module = "viewPublicProfile"
): ScaffoldTarget => {
  const usecase = parseScenesSource("x.ts", text).usecases[0]
  if (usecase === undefined) throw new Error("定義が無い")
  return { domain, usecase, module }
}

const SPEC_SCENES = SPEC_BLOCKS[0] ?? ""

/** 権限で断られたときの行き先の注釈の例（scaffold-typescript.md の 1 節の箇条）を作る定義 */
const BORROW_BOOK = `export const BorrowBookScenes = {
  basics: {
    ユーザは本を借りる: empty,
    /**
     * @next フロントエンドは貸し出しを表示する
     * @next サインインしていない場合_フロントエンドはサインインを求める
     */
    バックエンドは貸し出しを記録する: empty
  },
  alternatives: empty,
  goals: {
    フロントエンドは貸し出しを表示する: withValues<{ id: string }>(),
    サインインしていない場合_フロントエンドはサインインを求める: empty
  }
} satisfies Scenes
export type BorrowBookScenes = typeof BorrowBookScenes
export class BorrowBookScenario extends Scenario<BorrowBookScenes, ResponseDirective> {
  static readonly scenes = BorrowBookScenes
  static readonly authorizations = {
    member: { basics: ["ユーザは本を借りる", "バックエンドは貸し出しを記録する"] }
  } satisfies Authorizations<BorrowBookScenes, ActorKind>
}
`

describe("雛形の文（SPEC 8.6 節。scaffold-typescript.md の 1〜4 節）", () => {
  it("仕様の文書の例と、空白・改行まで同じ", () => {
    // 箇条の中の塊（次のシーンの注釈の例、権限で断られたときの行き先の注釈の例と、フロントが関わらないユースケースの
    // 形の目安）は、別に見る
    expect(SPEC_BLOCKS).toHaveLength(6)
    expect(SPEC_ITEM_BLOCKS).toHaveLength(5)
    const t = targetOf(SPEC_SCENES)
    // 1 節の例は、次のシーンの注釈（1 節の箇条）を、まだ書いていない。書いてあれば、そのまま比べる
    const shell = `    [B.ユーザは公開のプロフィールを開く]: () => {\n`
    const behaviorBlock = (SPEC_BLOCKS[1] ?? "").includes("// 次のシーン")
      ? SPEC_BLOCKS[1]
      : (SPEC_BLOCKS[1] ?? "").replace(
          shell,
          `${shell}      // 次のシーン:\n      //   return scenario.just(scenario.basics.システムは公開のプロフィールを取得する({ … }))\n`
        )
    expect(behaviorText(t)).toBe(behaviorBlock)
    expect(backendChoreographyText(t)).toBe(SPEC_BLOCKS[2])
    expect(frontendChoreographyText(t)).toBe(SPEC_BLOCKS[3])
    expect(backendTestText(t)).toBe(SPEC_BLOCKS[4])
    expect(frontendTestText(t)).toBe(SPEC_BLOCKS[5])
  })

  it("次のシーンを、注釈で書いておく（1 節の箇条の例と、空白・改行まで同じ）", () => {
    const t = targetOf(
      `export const HelloScenes = {
  basics: {
    システムはActorを確認する: empty,
    AuthenticatedUserの場合_システムはトランザクションを開始する: empty
  },
  alternatives: empty,
  goals: {
    システムは返事をする: withValues<{ message: string }>(),
    Nobodyの場合_システムは返事をする: withValues<{ message: string }>()
  }
} satisfies Scenes
export type HelloScenes = typeof HelloScenes
`,
      "application",
      "hello"
    )
    // 例の行き先を作るため、@next を、確認のシーンに書いた定義（goals の @next は、読まない）
    const withNext = {
      ...t,
      usecase: {
        ...t.usecase,
        scenes: t.usecase.scenes.map((s) =>
          s.key === "システムはActorを確認する"
            ? { ...s, next: ["Nobodyの場合_システムは返事をする"] }
            : s
        )
      }
    }
    expect(behaviorText(withNext)).toContain(SPEC_ITEM_BLOCKS[0])
  })

  it("権限で断られたときの行き先を、注釈で書いておく（1 節の箇条の例と、空白・改行まで同じ）", () => {
    const t = targetOf(BORROW_BOOK, "lending", "borrowBook")
    const text = behaviorText(t)
    expect(text).toContain(SPEC_ITEM_BLOCKS[1])
    // 終わりのガワのあと、返す物の閉じの前。終わりのガワに、カンマは足さない
    expect(text).toContain(
      `      throw new Error("NotImplementedYet: lending.borrowBook.basics.バックエンドは貸し出しを記録する")\n    }\n    // 権限で断られたときの行き先`
    )
    expect(
      text.endsWith(
        "    // } satisfies UnauthorizedGoals<typeof BorrowBookScenario.authorizations, BorrowBookScenes>\n  })\n}\n"
      )
    ).toBe(true)
  })

  it("入口のガワ（1 節の箇条の例と、空白・改行まで同じ）: 候補は、主語がバックエンドで、だれかの並びにある basics と alternatives のシーン", () => {
    const text = behaviorText(targetOf(BORROW_BOOK, "lending", "borrowBook"))
    expect(text.startsWith(SPEC_ITEM_BLOCKS[2] ?? "-")).toBe(true)
    // 候補が無い（主語がバックエンドのシーンが、どの並びにも無い）なら、入口の型もガワも出さない
    const none = behaviorText(
      targetOf(
        BORROW_BOOK.replace(
          `["ユーザは本を借りる", "バックエンドは貸し出しを記録する"]`,
          `["ユーザは本を借りる"]`
        ),
        "lending",
        "borrowBook"
      )
    )
    expect(none).not.toContain("endpoints")
    expect(none).not.toContain("Endpoints")
    expect(none).toContain(") => Behavior<BorrowBookScenes> {\n")
    // 入口が無ければ、口も出さない（依存の型も、フロントの choreography も、今までの形）
    expect(none).toContain("  frontend: Record<never, never>\n")
    expect(none).not.toContain("HandOverToBackend")
  })

  it("注釈の言葉（4.1 節）: language が en なら、雛形と登録の表に、シーンの名前のほかの日本語の文字が無い。印の文字は変えない", () => {
    const ja = targetOf(BORROW_BOOK, "lending", "borrowBook")
    const t: ScaffoldTarget = { ...ja, language: "en" }
    const names = t.usecase.scenes.map((s) => s.key)
    const strip = (text: string): string =>
      names.reduce((rest, name) => rest.replaceAll(name, ""), text)
    const texts = [
      behaviorText(t),
      backendChoreographyText(t),
      frontendChoreographyText(t),
      backendTestText(t),
      frontendTestText(t),
      requirementsTableText([], "en"),
      frontendChoreographiesText(
        "c",
        [{ domain: "d", usecase: "u", fn: "f", takesArgument: true }],
        "en"
      ),
      backendChoreographiesText(
        "c",
        [{ domain: "d", usecase: "u", fn: "f", takesArgument: true }],
        "en"
      )
    ]
    for (const text of texts) expect(strip(text)).not.toMatch(/[぀-ヿ一-鿿]/)
    const behavior = behaviorText(t)
    expect(behavior).toContain("      // Next scene:\n")
    expect(behavior).toContain(
      "      // Next scenes (write the conditions, and go on to one of them):\n"
    )
    expect(behavior).toContain(
      `throw new Error("NotImplementedYet: lending.borrowBook.basics.ユーザは本を借りる")`
    )
    expect(frontendTestText(t)).toContain(
      `describe("Frontend service: lending.borrowBook", () => {`
    )
    // 注釈のほか（コードの行）は、言葉で変わらない
    const code = (text: string): string =>
      text
        .split("\n")
        .filter((l) => !/^\s*(\/\/|\/\*\*)/.test(l))
        .join("\n")
    expect(code(behaviorText(t))).toBe(code(behaviorText(ja)))
    expect(code(frontendChoreographyText(t))).toBe(code(frontendChoreographyText(ja)))
  })

  it("言葉の表は、2 つの言葉で、鍵の組が同じ", () => {
    expect(Object.keys(SCAFFOLD_WORDS.en).sort()).toEqual(Object.keys(SCAFFOLD_WORDS.ja).sort())
    expect(Object.keys(JAVA_WORDS.en).sort()).toEqual(Object.keys(JAVA_WORDS.ja).sort())
  })

  it("フロントからバックエンドへ渡す口（3 節の箇条の例と、空白・改行まで同じ）: 入口のあるユースケースは、口を作って behavior に渡す", () => {
    const t = targetOf(BORROW_BOOK, "lending", "borrowBook")
    const front = frontendChoreographyText(t)
    expect(front).toContain(SPEC_ITEM_BLOCKS[3])
    expect(front).toContain(
      '    behavior: createBorrowBookBehavior({\n      frontend: { handOverToBackend: createHandOverToBackend(context.backend) },\n      backend: notImplemented<BorrowBookDependencies["backend"]>()\n    }),\n'
    )
    // 入口が無ければ、今までの形（引数に _ を付け、frontend は空）
    const none = frontendChoreographyText(
      targetOf(
        BORROW_BOOK.replace(
          `["ユーザは本を借りる", "バックエンドは貸し出しを記録する"]`,
          `["ユーザは本を借りる"]`
        ),
        "lending",
        "borrowBook"
      )
    )
    expect(none).toContain("  _context: FrontendChoreographyContext\n")
    expect(none).toContain("      frontend: {},\n")
    expect(none).not.toContain("createHandOverToBackend")
    // バックエンドから入口へ進む線（バックエンドどうし）は、口へ渡さない
    expect(behaviorText(t)).not.toContain("frontend.handOverToBackend(scenario.goals")
  })

  it("入口のガワ: 2 つのコース、同じコースに 2 つ、値を受けないシーン、アクターが主語のシーンは出さない", () => {
    const t = targetOf(
      `export const SyncScenes = {
  basics: {
    サービスは同期を始める: empty,
    バックエンドは取り込む: withValues<{ id: string }>(),
    バックエンドは確かめる: empty
  },
  alternatives: {
    /** @next フロントエンドは出す */
    古い場合_バックエンドは捨てる: empty
  },
  goals: { フロントエンドは出す: empty }
} satisfies Scenes
export type SyncScenes = typeof SyncScenes
export class SyncScenario extends Scenario<SyncScenes, ResponseDirective> {
  static readonly scenes = SyncScenes
  static readonly authorizations = {
    service: { basics: ["サービスは同期を始める", "バックエンドは取り込む"] },
    member: { basics: ["バックエンドは確かめる"], alternatives: ["古い場合_バックエンドは捨てる"] }
  }
}
`,
      "data",
      "sync"
    )
    const text = behaviorText(t)
    expect(text).toContain(`const { basics: EB, alternatives: EA } = R.data.sync.keys

/** 入口（バックエンドが外から受けるシーンと、来る値の形） */
export type SyncEndpoints = Endpoints<
  SyncScenes,
  Pick<SyncScenes["basics"], typeof EB.バックエンドは取り込む | typeof EB.バックエンドは確かめる> & Pick<SyncScenes["alternatives"], typeof EA.古い場合_バックエンドは捨てる>
>
`)
    expect(text).toContain(`  return (_actor: Actor, _scenario: Scenario<SyncScenes>) => ({
    endpoints: {
      basics: {
        [EB.バックエンドは取り込む]: async () => {
          // 入口は (raw, actor) を受け、来た値の形のチェックだけ（形が悪ければ throw new InvalidEntryValues("<項目>")）
          // 次のシーン:
          //   return scenario.just(scenario.basics.バックエンドは取り込む({ … }))
          throw new Error("NotImplementedYet: data.sync.endpoints.basics.バックエンドは取り込む")
        },
        [EB.バックエンドは確かめる]: async () => {
          // 入口は (raw, actor) を受け、来た値の形のチェックだけ（形が悪ければ throw new InvalidEntryValues("<項目>")）
          // 次のシーン:
          //   return scenario.just(scenario.basics.バックエンドは確かめる())
          throw new Error("NotImplementedYet: data.sync.endpoints.basics.バックエンドは確かめる")
        }
      },
      alternatives: {
        [EA.古い場合_バックエンドは捨てる]: async () => {
          // 入口は (raw, actor) を受け、来た値の形のチェックだけ（形が悪ければ throw new InvalidEntryValues("<項目>")）
          // 次のシーン:
          //   return scenario.just(scenario.alternatives.古い場合_バックエンドは捨てる())
          throw new Error("NotImplementedYet: data.sync.endpoints.alternatives.古い場合_バックエンドは捨てる")
        }
      }
    },
    [B.サービスは同期を始める]: () => {
`)
    // アクターが主語のシーン（サービスは…）は、並びにあっても、入口の候補にしない
    expect(text).not.toContain("[EB.サービスは同期を始める]")
    // 印は、check が「入口の、まだ書いていない」に数える
    expect(
      pendingMarks(
        [
          {
            file: "f.ts",
            line: 1,
            text: "NotImplementedYet: data.sync.endpoints.alternatives.古い場合_バックエンドは捨てる"
          }
        ],
        [{ domain: "data", usecase: t.usecase }]
      )
    ).toEqual([
      {
        usecase: "sync",
        course: "alternatives",
        scene: "古い場合_バックエンドは捨てる",
        entry: true,
        file: "f.ts",
        line: 1
      }
    ])
  })

  it("権限の注釈: 載せるシーンが 2 つ、候補が 1 つ、alternatives のシーン、値を受けるゴール", () => {
    const t = targetOf(
      `export const LendScenes = {
  basics: {
    /** @next システムは貸し出しを見せる */
    ユーザは借りる: empty,
    /** @next システムは返却を見せる */
    ユーザは返す: empty,
    /** @next システムは返却を見せる */
    システムは記録する: empty
  },
  alternatives: {
    /**
     * @next システムは貸し出しを見せる
     * @next 延滞の場合_システムは断る
     */
    延滞の場合_システムは確かめる: empty
  },
  goals: {
    システムは貸し出しを見せる: withValues<{ id: string }>(),
    システムは返却を見せる: empty,
    延滞の場合_システムは断る: empty
  }
} satisfies Scenes
export type LendScenes = typeof LendScenes
export class LendScenario extends Scenario<LendScenes, ResponseDirective> {
  static readonly scenes = LendScenes
  static readonly authorizations = {
    member: { basics: [B.ユーザは返す, "ユーザは借りる"] },
    "staff": { alternatives: ["延滞の場合_システムは確かめる"], basics: ["無いシーン"] }
  } as const
}
`,
      "lending",
      "lend"
    )
    const text = behaviorText(t)
    // システムは記録する は、どの並びにも無いので載せない。並びは、定義の順（書いた順でない）
    expect(text).toContain(`    }
    // 権限で断られたときの行き先（書くときは、注釈を外し、ゴールを 1 つ選び、次の 2 つを読み込む）:
    //   import type { LendScenario } from "@domain/usecases/lending/lend"
    //   import type { UnauthorizedGoals } from "@shared/scenarioDelegate"
    // unauthorized: {
    //   basics: {
    //     [B.ユーザは借りる]: () => scenario.goals.システムは貸し出しを見せる({ … }),
    //     [B.ユーザは返す]: () => scenario.goals.システムは返却を見せる()
    //   },
    //   alternatives: {
    //     [A.延滞の場合_システムは確かめる]: () =>
    //       // 行き先のゴール（どれか）:
    //       scenario.goals.システムは貸し出しを見せる({ … })
    //       scenario.goals.延滞の場合_システムは断る()
    //   }
    // } satisfies UnauthorizedGoals<typeof LendScenario.authorizations, LendScenes>
  })
}
`)
  })

  it("権限の注釈を書かない: 載せるものが無い、クラスが無い、authorizations が無いか読めない、シーンが無い", () => {
    const scenes = `export const HiScenes = {
  basics: {
    ユーザは押す: empty,
    システムは確かめる: empty
  },
  alternatives: empty,
  goals: { システムは出す: empty }
} satisfies Scenes
export type HiScenes = typeof HiScenes
`
    const cls = (member: string): string =>
      `${scenes}export class HiScenario extends Scenario<HiScenes, D> {\n  static readonly scenes = HiScenes\n  ${member}\n}\n`
    const base = behaviorText(targetOf(scenes, "misc", "hi"))
    expect(base).not.toContain("unauthorized")
    // ゴールへの線が無い（並びにあるのは、basics の並びの次がゴールでないシーン）
    for (const member of [
      `static readonly authorizations = { member: { basics: ["ユーザは押す", "システムは確かめる"] } }`,
      `static readonly authorizations = { member: {} }`,
      `static readonly authorizations = {}`,
      `static get authorizations() { return { member: { basics: ["システムは確かめる"] } } }`,
      `static readonly authorizations = TABLE`
    ]) {
      expect(behaviorText(targetOf(cls(member), "misc", "hi")), member).toBe(base)
    }
    // authorizations が無いクラス
    expect(behaviorText(targetOf(cls(""), "misc", "hi"))).toBe(base)
    // ゴールへの線があっても、並びに無ければ書かない
    const withGoal = cls(
      `static readonly authorizations = { member: { basics: ["ユーザは押す"] } }`
    ).replace(
      "システムは確かめる: empty",
      "/** @next システムは出す */\n    システムは確かめる: empty"
    )
    expect(behaviorText(targetOf(withGoal, "misc", "hi"))).not.toContain("unauthorized")
    // 並びにあれば書く
    expect(
      behaviorText(
        targetOf(withGoal.replace(`["ユーザは押す"]`, `["システムは確かめる"]`), "misc", "hi")
      )
    ).toContain("    //     [B.システムは確かめる]: () => scenario.goals.システムは出す()\n")
    // basics と alternatives にシーンが無い（空の物を返す形）なら、書かない
    const empty = `export const NoneScenes = {
  basics: {},
  alternatives: empty,
  goals: { システムは出す: empty }
} satisfies Scenes
export type NoneScenes = typeof NoneScenes
export class NoneScenario extends Scenario<NoneScenes, D> {
  static readonly scenes = NoneScenes
  static readonly authorizations = { member: { basics: [] } }
}
`
    expect(behaviorText(targetOf(empty, "misc", "none"))).not.toContain("//")
  })

  it("権限の注釈を含めて、behavior の雛形は Prettier の検査を通る（注釈は、動かず、形も変わらない）", async () => {
    const options = { ...(await resolveConfig(join(ROOT, "x.ts"))), parser: "typescript" }
    // 名前の長さで折り方が変わる所（関数の型、長い印の行）が、Prettier の折り方と合う見本は、ファイルの全部が通る
    const english = targetOf(
      `export const BorrowBookScenes = {
  basics: {
    userBorrows: empty,
    /**
     * @next frontendShows
     * @next noSession_frontendAsks
     */
    backendRecords: empty
  },
  alternatives: {
    /** @next frontendShows */
    late_seen: empty
  },
  goals: {
    frontendShows: withValues<{ id: string }>(),
    noSession_frontendAsks: empty
  }
} satisfies Scenes
export type BorrowBookScenes = typeof BorrowBookScenes
export class BorrowBookScenario extends Scenario<BorrowBookScenes, D> {
  static readonly scenes = BorrowBookScenes
  static readonly authorizations = {
    member: { basics: ["userBorrows", "backendRecords"], alternatives: ["late_seen"] }
  }
}
`,
      "l",
      "borrowBook"
    )
    const englishText = behaviorText(english)
    expect(englishText).toContain("    // unauthorized: {")
    expect(await format(englishText, options)).toBe(englishText)
    // 日本語の名前の見本（関数の型、長い印の行は、Prettier が折り直す）も、注釈の行は、そのまま残る
    const japanese = behaviorText(targetOf(BORROW_BOOK, "lending", "borrowBook"))
    const comment = japanese.slice(
      japanese.indexOf("    // 権限で断られた"),
      japanese.indexOf("  })\n}")
    )
    expect(comment).toContain("    // } satisfies UnauthorizedGoals<")
    const formatted = await format(japanese, options)
    expect(formatted).toContain(`    }\n${comment}  })\n}\n`)
  })

  it("次のシーンの注釈: 1 つなら見出しが短く、行き先が値を受けなければ引数なし。ゴールと、アクターの主語へ入る並びには書かない", () => {
    const t = targetOf(
      `export const OrderScenes = {
  basics: {
    システムは受け付ける: empty,
    ユーザは確かめる: empty,
    システムは記録する: withValues<{ id: string }>()
  },
  alternatives: {
    "在庫が無い場合_システムは断る": empty
  },
  goals: {
    システムは見せる: empty
  }
} satisfies Scenes
export type OrderScenes = typeof OrderScenes
`,
      "shop",
      "order"
    )
    const text = behaviorText(t)
    // システムは受け付ける → ユーザは確かめる（アクターの主語へ入る並び）は書かない
    expect(text).toContain(
      `    [B.システムは受け付ける]: () => {\n      throw new Error("NotImplementedYet: shop.order.basics.システムは受け付ける")`
    )
    expect(text).toContain(
      `    [B.ユーザは確かめる]: () => {\n      // 次のシーン:\n      //   return scenario.just(scenario.basics.システムは記録する({ … }))\n      throw`
    )
    // 次の決まらないシーンは、今までのガワ
    expect(text).toContain(
      `    [B.システムは記録する]: () => {\n      throw new Error("NotImplementedYet: shop.order.basics.システムは記録する")`
    )
    expect(text).not.toContain("scenario.goals")
  })

  it("注釈の中の return は、線として読まない。印の数も変わらない", () => {
    const t = targetOf(
      `export const OrderScenes = {
  basics: {
    ユーザは注文する: empty,
    /**
     * @next システムは注文を見せる
     * @next 在庫が無い場合_システムは断る
     */
    システムは在庫を確かめる: empty
  },
  alternatives: {
    在庫が無い場合_システムは断る: empty
  },
  goals: {
    システムは注文を見せる: empty
  }
} satisfies Scenes
export type OrderScenes = typeof OrderScenes
`,
      "shop",
      "order"
    )
    const text = behaviorText(t)
    expect(text).toContain("// 次のシーン（条件を書いて、どれかへ進む）:")
    const file = write(join(freshDir(), "order.behavior.ts"), text)
    const read = readCode([file], [t.usecase], {
      trigger: "trigger",
      navigate: "navigateTo",
      views: "Views",
      project: null
    })
    expect(read.facts.get("order")?.transitions ?? []).toEqual([])
    expect(read.unread).toEqual([])
    expect(readNotImplementedMarks([file]).map((m) => m.text)).toEqual([
      "NotImplementedYet: shop.order.basics.ユーザは注文する",
      "NotImplementedYet: shop.order.basics.システムは在庫を確かめる",
      "NotImplementedYet: shop.order.alternatives.在庫が無い場合_システムは断る"
    ])
  })

  it("代替コースがあれば、behavior は A も取り出し、試験は、代替コースのシーンごとに it.todo を足す", () => {
    const t = targetOf(
      `export const PlaceOrderScenes = {
  basics: { ユーザは注文する: empty, システムは在庫を確かめる: empty },
  alternatives: { 在庫が無い場合_システムは入荷を待つ: empty, 期限が切れた場合_システムは取り消す: empty },
  goals: { システムは注文を見せる: empty }
} satisfies Scenes
export type PlaceOrderScenes = typeof PlaceOrderScenes
`,
      "shop",
      "placeOrder"
    )
    expect(behaviorText(t)).toBe(`import type { Actor } from "@domain/actors"
import { R } from "@domain/usecases"
import type { PlaceOrderScenes } from "@domain/usecases/shop/placeOrder"
import type { Behavior, Scenario } from "@shared/scenarioDelegate"

export type PlaceOrderDependencies = {
  frontend: Record<never, never>
  backend: Record<never, never>
}

export function createPlaceOrderBehavior(
  _dependencies: PlaceOrderDependencies
): (
  actor: Actor,
  scenario: Scenario<PlaceOrderScenes>
) => Behavior<PlaceOrderScenes> {
  const { basics: B, alternatives: A } = R.shop.placeOrder.keys

  return (_actor: Actor, _scenario: Scenario<PlaceOrderScenes>) => ({
    [B.ユーザは注文する]: () => {
      // 次のシーン:
      //   return scenario.just(scenario.basics.システムは在庫を確かめる())
      throw new Error("NotImplementedYet: shop.placeOrder.basics.ユーザは注文する")
    },
    [B.システムは在庫を確かめる]: () => {
      throw new Error("NotImplementedYet: shop.placeOrder.basics.システムは在庫を確かめる")
    },
    [A.在庫が無い場合_システムは入荷を待つ]: () => {
      throw new Error("NotImplementedYet: shop.placeOrder.alternatives.在庫が無い場合_システムは入荷を待つ")
    },
    [A.期限が切れた場合_システムは取り消す]: () => {
      throw new Error("NotImplementedYet: shop.placeOrder.alternatives.期限が切れた場合_システムは取り消す")
    }
  })
}
`)
    expect(backendTestText(t)).toBe(`import { describe, it } from "vitest"

describe("Usecase API: shop.placeOrder", () => {
  it.todo("基本コース")
  it.todo("在庫が無い場合_システムは入荷を待つ")
  it.todo("期限が切れた場合_システムは取り消す")
})
`)
  })

  it("シーンの無いコースは、取り出さない。basics と alternatives が空なら、behavior は空の物を返す（R を読み込まない）", () => {
    const t = targetOf(
      `export const NothingScenes = {
  basics: {},
  alternatives: empty,
  goals: {}
} satisfies Scenes
export type NothingScenes = typeof NothingScenes
`,
      "misc",
      "nothing"
    )
    expect(behaviorText(t)).toBe(`import type { Actor } from "@domain/actors"
import type { NothingScenes } from "@domain/usecases/misc/nothing"
import type { Behavior, Scenario } from "@shared/scenarioDelegate"

export type NothingDependencies = {
  frontend: Record<never, never>
  backend: Record<never, never>
}

export function createNothingBehavior(
  _dependencies: NothingDependencies
): (
  actor: Actor,
  scenario: Scenario<NothingScenes>
) => Behavior<NothingScenes> {
  return (_actor: Actor, _scenario: Scenario<NothingScenes>) => ({})
}
`)
    const front = frontendChoreographyText(t)
    expect(front).not.toContain(`import { R }`)
    expect(front).toContain(
      `  const mutation = (): Mutation<NothingScenes> => ({})\n\n  return () => ({`
    )
  })

  it("シナリオの全部のシーンが英語の名前なら、試験の文は英語", () => {
    const t = targetOf(
      `export const SignInScenes = {
  basics: { userClicksSignIn: empty, backendStartsSession: empty },
  alternatives: { accountMissing_backendRejects: empty },
  goals: { frontendShowsHome: empty }
} satisfies Scenes
export type SignInScenes = typeof SignInScenes
`,
      "account",
      "signIn"
    )
    expect(backendTestText(t)).toBe(`import { describe, it } from "vitest"

describe("Usecase API: account.signIn", () => {
  it.todo("basics")
  it.todo("accountMissing_backendRejects")
})
`)
    expect(frontendTestText(t)).toBe(`import { describe, it } from "vitest"

describe("Frontend service: account.signIn", () => {
  it.todo("basics")
  it.todo("accountMissing_backendRejects")
})
`)
    // 1 つでも英語でない名前があれば、日本語
    const mixed = targetOf(
      `export const MixScenes = {
  basics: { userClicksSignIn: empty, システムは確かめる: empty },
  alternatives: empty,
  goals: { frontendShowsHome: empty }
} satisfies Scenes
export type MixScenes = typeof MixScenes
`
    )
    expect(frontendTestText(mixed)).toContain(`describe("フロントのサービス: account.mix"`)
    expect(frontendTestText(mixed)).toContain(`it.todo("基本コース")`)
  })
})

// ---- 命令（SPEC 8.6 節） ----

/** 定義のある Scenes のファイルの中身 */
const scenesOf = (type: string): string => `export const ${type}Scenes = {
  basics: { ユーザは押す: empty, システムは確かめる: empty },
  alternatives: { 無い場合_システムは断る: empty },
  goals: { システムは出す: empty, 無い場合_システムは伝える: empty }
} satisfies Scenes
export type ${type}Scenes = typeof ${type}Scenes
export class ${type}Scenario extends Scenario<${type}Scenes, ResponseDirective> {
  static readonly scenes = ${type}Scenes
  static readonly authorizations = { member: { basics: ["ユーザは押す"] } }
}
`

/** ドメインのある見本: uc/shop/order.ts、uc/shop/cart.ts、uc/account/signIn.ts */
function setup(config = `{ usecases: "uc", out: "docs", source: ["src"] }`): string {
  const d = freshDir()
  write(join(d, "uc", "shop", "order.ts"), scenesOf("Order"))
  write(join(d, "uc", "shop", "cart.ts"), scenesOf("Cart"))
  write(join(d, "uc", "account", "signIn.ts"), scenesOf("SignIn"))
  write(join(d, "robustive.config.ts"), `export default ${config}\n`)
  mkdirSync(join(d, "src"))
  return d
}

/** 雛形（定義、設定、道具が作る登録の表を除いたファイル） */
const handWritten = (f: string): boolean =>
  !f.startsWith("uc") && !f.startsWith("robustive") && !f.endsWith(".generated.ts")

/** 流したフォルダ（試験は、リポジトリの根）から見た道 */
const shown = (d: string, p: string): string => relative(process.cwd(), join(d, p))

describe("robustive scaffold（SPEC 8.6 節）", () => {
  it("既定の置き場に、ユースケースごとに 4 つのファイル（振る舞いの試験の骨組みを含む）を作り、標準出力に、ドメインごとの木で言う（名前の順）", () => {
    const d = setup()
    const r = ioOf(d)
    expect(run(["scaffold"], r.io)).toBe(0)
    const files = [...filesOf(join(d, "src")).keys()]
    expect(files).toEqual([
      "implementation/backend/choreographies/account/signIn.choreography.ts",
      "implementation/backend/choreographies/shop/cart.choreography.ts",
      "implementation/backend/choreographies/shop/order.choreography.ts",
      "implementation/backend/choreographies.generated.ts",
      "implementation/frontend-shared/choreographies/account/signIn.choreography.ts",
      "implementation/frontend-shared/choreographies/shop/cart.choreography.ts",
      "implementation/frontend-shared/choreographies/shop/order.choreography.ts",
      "implementation/frontend-shared/choreographies.generated.ts",
      "implementation/shared/behaviors/account/signIn.behavior.ts",
      "implementation/shared/behaviors/shop/cart.behavior.ts",
      "implementation/shared/behaviors/shop/order.behavior.ts",
      // バックエンドが TypeScript なら、前の it.todo の骨組み（<ユースケース>.spec.ts）は作らない（SPEC 8.9 節）
      "implementation/test/behavior/account/signIn.behavior.spec.ts",
      "implementation/test/behavior/shop/cart.behavior.spec.ts",
      "implementation/test/behavior/shop/order.behavior.spec.ts"
    ])
    // 色なしの出力の全部: 木の枝（├─／└─）、字下げ、空行。並びは、ドメインの名前の順、ユースケースの名前の順
    const files5 = (name: string, domain: string, bar: string): string[] => [
      `${bar}[gen]: ${shown(d, `src/implementation/shared/behaviors/${domain}/${name}.behavior.ts`)}`,
      `${bar}[gen]: ${shown(d, `src/implementation/backend/choreographies/${domain}/${name}.choreography.ts`)}`,
      `${bar}[gen]: ${shown(d, `src/implementation/frontend-shared/choreographies/${domain}/${name}.choreography.ts`)}`,
      `${bar}[gen]: ${shown(d, `src/implementation/test/behavior/${domain}/${name}.behavior.spec.ts`)}`
    ]
    const last = "        "
    const mid = "  │     "
    expect(r.out()).toBe(
      [
        "# TypeScript",
        "",
        "account",
        "  └─ signIn",
        ...files5("signIn", "account", last),
        "",
        "shop",
        "  ├─ cart",
        ...files5("cart", "shop", mid),
        "  └─ order",
        ...files5("order", "shop", last),
        "",
        // 支えのファイルが無ければ、数の行の前に言う（behavior-spec.md の 2 節）
        `[required]: no behavior test support: ${shown(d, "src/implementation/test/support/scenario.ts")} (export useScenarioRunner and todo; see the README for the form)`,
        "[gen] 12, [exists] 0, [missing] 0",
        // 登録の表の節（registration-tables.md の 7 節）。権限の表は、見ない（5 節）
        "",
        "# Registry",
        "",
        `[gen]: ${shown(d, "uc/requirements.generated.ts")}`,
        `[gen]: ${shown(d, "uc/signIn.generated.ts")}`,
        `[gen]: ${shown(d, "src/implementation/frontend-shared/choreographies.generated.ts")}`,
        `[gen]: ${shown(d, "src/implementation/backend/choreographies.generated.ts")}`,
        // 雛形を作ったら、出力の終わりに、空行を 1 つ置いて、整形の案内（バックエンドが TypeScript なら 1 行）
        "",
        "[INFO]: You may reformat the generated code with your project's formatter (e.g. Prettier). This is optional.",
        ""
      ].join("\n")
    )
    // 色なしのときは、エスケープの文字が 1 つも無い
    expect(r.out()).not.toContain("\u001b")
    // 雛形の文は、core の文と同じ。読み込みは、既定（code.imports が "relative"）なので、behavior の置き場からの相対の道。
    // 定義と R は、設定の usecases（uc）の実際の道から。ほかは、別名の根の既定の置き場（src/domain など）から
    const t = targetOf(scenesOf("Order"), "shop", "order")
    expect(
      readFileSync(join(d, "src/implementation/shared/behaviors/shop/order.behavior.ts"), "utf8")
    ).toBe(
      behaviorText(t)
        .replace('"@domain/actors"', '"../../../../domain/actors"')
        .replace('"@domain/usecases"', '"../../../../../uc"')
        .replace('"@domain/usecases/shop/order"', '"../../../../../uc/shop/order"')
        .replace('"@shared/scenarioDelegate"', '"../../scenarioDelegate"')
    )
  })

  it('code.imports が "alias" なら、雛形の読み込みは、別名（前の形）のまま（core の文と 1 バイトも同じ）', () => {
    const d = setup(`{ usecases: "uc", out: "docs", source: ["src"], code: { imports: "alias" } }`)
    expect(run(["scaffold"], ioOf(d).io)).toBe(0)
    const t = targetOf(scenesOf("Order"), "shop", "order")
    const read = (p: string): string => readFileSync(join(d, "src/implementation", p), "utf8")
    expect(read("shared/behaviors/shop/order.behavior.ts")).toBe(behaviorText(t))
    expect(read("backend/choreographies/shop/order.choreography.ts")).toBe(
      backendChoreographyText(t)
    )
    expect(read("frontend-shared/choreographies/shop/order.choreography.ts")).toBe(
      frontendChoreographyText(t)
    )
    expect(read("test/behavior/shop/order.behavior.spec.ts")).toContain(
      'import { R } from "@domain/usecases"\n'
    )
  })

  it("色ありなら、ラベルの文字だけに色を付け、ファイルの道を OSC 8 のリンク（先は file:// の絶対の道）にする", () => {
    const d = setup()
    const order = join(d, "uc/shop/order.ts")
    const behavior = "src/implementation/shared/behaviors/shop/order.behavior.ts"
    const front = "src/implementation/frontend-shared/choreographies/shop/order.choreography.ts"
    const paint = (code: string, label: string): string => `\u001b[${code}m${label}\u001b[0m`
    const link = (p: string): string =>
      `\u001b]8;;${pathToFileURL(resolve(p)).href}\u001b\\${p}\u001b]8;;\u001b\\`
    const first = ioOf(d)
    expect(run(["scaffold", order], { ...first.io, color: true })).toBe(0)
    const out1 = first.out()
    expect(out1).toContain(`        ${paint("32", "[gen]")}: ${link(shown(d, behavior))}\n`)
    expect(out1).toContain(`\n${paint("31", "[required]")}: no behavior test support: `)
    // 数の行の 3 つのラベルも、表の色（[gen] 緑、[exists] グレー、[missing] 赤）
    expect(out1).toContain(
      `\n${paint("32", "[gen]")} 4, ${paint("90", "[exists]")} 0, ${paint("31", "[missing]")} 0\n`
    )
    // リンクの先は、file:// の絶対の道
    expect(link(shown(d, behavior))).toContain(`file://${resolve(d, behavior)}`)

    // 鍵が読めない behavior（[INFO]）と、goals の 1 つが足りないフロントの choreography（[missing]）
    write(join(d, behavior), `export const behavior = () => ({ ユーザは押す: () => {} })\n`)
    write(
      join(d, front),
      readFileSync(join(d, front), "utf8").replace(
        /,\n {4}\[G\.無い場合_システムは伝える\]: \(\) => \{\n.*\n {4}\}/,
        ""
      )
    )
    const second = ioOf(d)
    expect(run(["scaffold", order], { ...second.io, color: true })).toBe(0)
    const out2 = second.out()
    expect(out2).toContain(`        ${paint("90", "[exists]")}: ${link(shown(d, behavior))}\n`)
    expect(out2).toContain(
      `              ${paint("90", "[INFO]")}: cannot read the keys, so missing shells cannot be listed`
    )
    expect(out2).toContain(
      `              ${paint("31", "[missing]")}: missing goals (add to mutation):\n`
    )
    // コロンには、色を付けない
    expect(out2).not.toContain(":\u001b[0m")
    // 色なしなら、同じ出力に、エスケープの文字が 1 つも無い
    const plain = ioOf(d)
    expect(run(["scaffold", order], plain.io)).toBe(0)
    expect(plain.out()).not.toContain("\u001b")
    // 色とリンクの印を除けば、色ありと同じ
    const esc = String.fromCharCode(27)
    const sgr = new RegExp(`${esc}\\[\\d+m`, "g")
    const osc8 = new RegExp(`${esc}\\]8;;[^${esc}]*${esc}\\\\`, "g")
    expect(plain.out()).toBe(out2.replace(sgr, "").replace(osc8, ""))
  })

  it("Scenes のファイルを渡せば、そのユースケースだけ", () => {
    const d = setup()
    const r = ioOf(d)
    expect(run(["scaffold", join(d, "uc", "shop", "cart.ts")], r.io)).toBe(0)
    const made = [...filesOf(join(d, "src")).keys()].filter((f) => !f.endsWith(".generated.ts"))
    expect(made.every((f) => f.includes("cart."))).toBe(true)
    expect(made).toHaveLength(4)
    // 登録の表は、全部のユースケースで作る。choreography の表に載るのは、choreography のファイルがあるものだけ
    expect(readFileSync(join(d, "uc/requirements.generated.ts"), "utf8")).toContain(
      "  account: {\n    signIn: SignInScenario\n  },\n  shop: {\n    cart: CartScenario,\n    order: OrderScenario\n  }\n"
    )
    const front = readFileSync(
      join(d, "src/implementation/frontend-shared/choreographies.generated.ts"),
      "utf8"
    )
    expect(front).toContain(
      "    shop: {\n      cart: createFrontendCartChoreography(context)\n    }\n"
    )
    expect(front).not.toContain("Order")
    expect(front).not.toContain("SignIn")
  })

  it("置き場は、設定の code で変えられる（道は、設定のファイルのあるフォルダから見たもの）", () => {
    const d = setup(`{
  usecases: "uc",
  out: "docs",
  code: {
    behaviors: "app/behaviors",
    backendChoreographies: "app/back/choreographies",
    frontendChoreographies: "app/front/choreographies",
    tests: { behavior: "spec/behavior" }
  }
}`)
    const elsewhere = freshDir()
    const r = ioOf(elsewhere)
    expect(
      run(
        ["scaffold", "--config", join(d, "robustive.config.ts"), join(d, "uc/shop/order.ts")],
        r.io
      )
    ).toBe(0)
    expect([...filesOf(d).keys()].filter(handWritten)).toEqual([
      "app/back/choreographies/shop/order.choreography.ts",
      "app/behaviors/shop/order.behavior.ts",
      "app/front/choreographies/shop/order.choreography.ts",
      "spec/behavior/shop/order.behavior.spec.ts"
    ])
    expect(readdirSync(elsewhere)).toEqual([])
  })

  it('tests: "beside" なら、振る舞いの試験の骨組みは behavior の隣。支えは既定の置き場', () => {
    const d = setup(`{ usecases: "uc", out: "docs", code: { tests: "beside" } }`)
    const r = ioOf(d)
    expect(run(["scaffold", join(d, "uc/shop/order.ts")], r.io)).toBe(0)
    expect([...filesOf(join(d, "src")).keys()].filter(handWritten)).toEqual([
      "implementation/backend/choreographies/shop/order.choreography.ts",
      "implementation/frontend-shared/choreographies/shop/order.choreography.ts",
      "implementation/shared/behaviors/shop/order.behavior.spec.ts",
      "implementation/shared/behaviors/shop/order.behavior.ts"
    ])
    // 支えの読み込みの道は、骨組みの場所から、既定の支えへの相対の道
    expect(
      readFileSync(
        join(d, "src/implementation/shared/behaviors/shop/order.behavior.spec.ts"),
        "utf8"
      )
    ).toContain(`import { todo, useScenarioRunner } from "../../../test/support/scenario"\n`)
    expect(r.out()).toContain(
      `[required]: no behavior test support: ${shown(d, "src/implementation/test/support/scenario.ts")}`
    )
  })

  it("tests.behavior が false なら、振る舞いの試験の骨組みを作らない（行も数も、支えの行も無い。もうあるファイルも見ない）", () => {
    const off = setup(`{ usecases: "uc", out: "docs", code: { tests: { behavior: false } } }`)
    // もうある骨組みは、見ない（「もうある」と言わない）
    write(join(off, "src/implementation/test/behavior/shop/order.behavior.spec.ts"), "// 手書き\n")
    const a = ioOf(off)
    expect(run(["scaffold", join(off, "uc/shop/order.ts")], a.io)).toBe(0)
    expect([...filesOf(join(off, "src")).keys()].filter(handWritten)).toEqual([
      "implementation/backend/choreographies/shop/order.choreography.ts",
      "implementation/frontend-shared/choreographies/shop/order.choreography.ts",
      "implementation/shared/behaviors/shop/order.behavior.ts",
      "implementation/test/behavior/shop/order.behavior.spec.ts"
    ])
    expect(a.out()).not.toContain(".spec.ts")
    expect(a.out()).not.toContain("no behavior test support")
    expect(a.out()).toContain("[gen] 3, [exists] 0, ")
  })

  it("バックエンドが TypeScript なら、tests の backend と frontend は効かない（前の it.todo の骨組みは、作らず、もうあっても言わない）", () => {
    const d = setup(
      `{ usecases: "uc", out: "docs", code: { tests: { backend: "spec/back", frontend: false } } }`
    )
    // 人が書いた、同じ名前の試験には、触らず、言わない
    write(join(d, "src/implementation/test/backend/order.spec.ts"), "// 手書き\n")
    const r = ioOf(d)
    expect(run(["scaffold", join(d, "uc/shop/order.ts")], r.io)).toBe(0)
    expect([...filesOf(d).keys()].filter(handWritten)).toEqual([
      "src/implementation/backend/choreographies/shop/order.choreography.ts",
      "src/implementation/frontend-shared/choreographies/shop/order.choreography.ts",
      "src/implementation/shared/behaviors/shop/order.behavior.ts",
      "src/implementation/test/backend/order.spec.ts",
      "src/implementation/test/behavior/shop/order.behavior.spec.ts"
    ])
    expect(readFileSync(join(d, "src/implementation/test/backend/order.spec.ts"), "utf8")).toBe(
      "// 手書き\n"
    )
    expect(r.out()).not.toContain("order.spec.ts")
    expect(r.out()).toContain("[gen] 4, [exists] 0, ")
  })

  it("支えのファイルがあれば、[required] の行は出ない（設定の scenarioSupport で置き場を変えられる）", () => {
    const d = setup(
      `{ usecases: "uc", out: "docs", code: { tests: { scenarioSupport: "spec/support.ts" } } }`
    )
    write(join(d, "spec/support.ts"), "// 支え\n")
    const r = ioOf(d)
    expect(run(["scaffold", join(d, "uc/shop/order.ts")], r.io)).toBe(0)
    expect(r.out()).not.toContain("[required]: no behavior test support")
    expect(
      readFileSync(join(d, "src/implementation/test/behavior/shop/order.behavior.spec.ts"), "utf8")
    ).toContain(`from "../../../../../spec/support"\n`)
  })

  it("もうあるファイルは書き換えない。behavior とフロントの choreography は、足りないガワを言う", () => {
    const d = setup()
    const order = join(d, "uc/shop/order.ts")
    expect(run(["scaffold", order], ioOf(d).io)).toBe(0)
    const behavior = "src/implementation/shared/behaviors/shop/order.behavior.ts"
    const front = "src/implementation/frontend-shared/choreographies/shop/order.choreography.ts"
    const spec = "src/implementation/test/behavior/shop/order.behavior.spec.ts"
    // behavior は、手で書いたもの（basics の 1 つめと、alternatives が無い。別名は、S を通す）
    write(
      join(d, behavior),
      `import { R } from "@domain/usecases"
const S = R.shop.order
export function createOrderBehavior() {
  const { basics: B } = S.keys
  return () => ({
    [B.システムは確かめる]: () => S.goals.システムは出す()
  })
}
`
    )
    // フロントの choreography は、goals の 1 つを消す
    const frontText = readFileSync(join(d, front), "utf8")
    write(
      join(d, front),
      frontText.replace(/,\n {4}\[G\.無い場合_システムは伝える\]: \(\) => \{\n.*\n {4}\}/, "")
    )
    // 手で直した骨組みと、消した choreography
    write(join(d, spec), "// 手で書いた\n")
    rmSync(join(d, "src/implementation/backend/choreographies/shop/order.choreography.ts"))
    const before = filesOf(join(d, "src"))

    const r = ioOf(d)
    expect(run(["scaffold", order], r.io)).toBe(0)
    const after = filesOf(join(d, "src"))
    // 消した choreography だけを作る。ほかは、1 バイトも変えない
    for (const [path, text] of before) expect(after.get(path)).toBe(text)
    expect(after.size).toBe(before.size + 1)
    expect(r.out()).toBe(
      [
        `# TypeScript`,
        ``,
        `shop`,
        `  └─ order`,
        `        [exists]: ${shown(d, behavior)}`,
        `              [missing]: missing basics (add to behavior):`,
        `                [B.ユーザは押す]: () => {`,
        `                  // 次のシーン:`,
        `                  //   return scenario.just(scenario.basics.システムは確かめる())`,
        `                  throw new Error("NotImplementedYet: shop.order.basics.ユーザは押す")`,
        `                }`,
        `              [missing]: missing alternatives (add to behavior):`,
        `                [A.無い場合_システムは断る]: () => {`,
        `                  throw new Error("NotImplementedYet: shop.order.alternatives.無い場合_システムは断る")`,
        `                }`,
        `        [gen]: ${shown(d, "src/implementation/backend/choreographies/shop/order.choreography.ts")}`,
        `        [exists]: ${shown(d, front)}`,
        `              [missing]: missing goals (add to mutation):`,
        `                [G.無い場合_システムは伝える]: () => {`,
        `                  throw new Error("NotImplementedYet: shop.order.goals.無い場合_システムは伝える")`,
        `                }`,
        `        [exists]: ${shown(d, spec)}`,
        // 道筋は、basics の並びと behavior の線の足し合わせ（behavior に初めのシーンが無くても、basics の並びでつながる）
        `              [missing]: untested paths (add to describe("Basics")):`,
        `                describe(U.keys.basics.ユーザは押す, () => {`,
        `                  it("should follow the basic course", async () => {`,
        `                    const result = await scenario.run(`,
        `                      U.basics.ユーザは押す(),`,
        `                      todo("アクター（member）")`,
        `                    )`,
        `                    expect(result.path).toEqual([`,
        `                      U.keys.basics.ユーザは押す,`,
        `                      U.keys.basics.システムは確かめる,`,
        `                      U.keys.goals.システムは出す`,
        `                    ])`,
        `                  })`,
        `                })`,
        ``,
        `[required]: no behavior test support: ${shown(d, "src/implementation/test/support/scenario.ts")} (export useScenarioRunner and todo; see the README for the form)`,
        `[gen] 1, [exists] 3, [missing] 4`,
        ``,
        `# Registry`,
        ``,
        `[exists]: ${shown(d, "uc/requirements.generated.ts")}`,
        `[exists]: ${shown(d, "uc/signIn.generated.ts")}`,
        `[exists]: ${shown(d, "src/implementation/frontend-shared/choreographies.generated.ts")}`,
        `[exists]: ${shown(d, "src/implementation/backend/choreographies.generated.ts")}`,
        ``,
        `[INFO]: You may reformat the generated code with your project's formatter (e.g. Prettier). This is optional.`,
        ``
      ].join("\n")
    )
  })

  it("フロントが関わらないユースケース: フロントの choreography は behavior を返すだけ。フロントの試験の骨組みは作らない", () => {
    // 雛形の全文を、別名の形で見る（code.imports が "alias"）
    const d = setup(
      `{ usecases: "uc", out: "docs", source: ["src"], architecture: "client-server", code: { imports: "alias" } }`
    )
    const remind = write(
      join(d, "uc", "shop", "remind.ts"),
      `export const RemindScenes = {
  basics: { サービスは期限を確かめる: empty, バックエンドは知らせを送る: empty },
  alternatives: { 期限が無い場合_バックエンドは何もしない: empty },
  goals: { バックエンドは送った数を返す: empty }
} satisfies Scenes
export type RemindScenes = typeof RemindScenes
export class RemindScenario extends Scenario<RemindScenes, ResponseDirective> {}
`
    )
    const r = ioOf(d)
    expect(run(["scaffold", remind], r.io)).toBe(0)
    const front = "src/implementation/frontend-shared/choreographies/shop/remind.choreography.ts"
    expect(readFileSync(join(d, front), "utf8"))
      .toBe(`import type { RemindScenes } from "@domain/usecases/shop/remind"
import type { ResponseDirective } from "@domain/usecases/directive"
import type { FrontendChoreographyContext } from "@frontend-shared/choreographies/context"
import {
  createRemindBehavior,
  type RemindDependencies
} from "@shared/behaviors/shop/remind.behavior"
import { notImplemented } from "@shared/handOverToBackend"
import type { Choreography } from "@shared/scenarioDelegate"

export function createFrontendRemindChoreography(
  _context: FrontendChoreographyContext
): () => Choreography<"shop", "remind", RemindScenes, ResponseDirective> {
  return () => ({
    behavior: createRemindBehavior({
      frontend: {},
      backend: notImplemented<RemindDependencies["backend"]>()
    })
  })
}
`)
    expect(existsSync(join(d, "src/implementation/test/frontend-shared/remind.spec.ts"))).toBe(
      false
    )
    expect(
      existsSync(join(d, "src/implementation/test/behavior/shop/remind.behavior.spec.ts"))
    ).toBe(true)
    expect(r.out()).not.toContain("frontend-shared/remind.spec.ts")
    expect(r.out()).toContain("[gen] 4, [exists] 0, ")
    // 前の「登録が要る」の行は、やめた（登録は、道具が作る）
    expect(r.out()).not.toContain("ユースケースの表")

    // もうあるフロントの choreography は、「もうある」と言うだけ（素の名前の鍵があっても、鍵が読めないと言わない）。
    // 作り手の関数が無いので、choreography の表には載せず、1（registration-tables.md の 3 節）
    write(
      join(d, front),
      `export const c = () => ({ mutation: () => ({ バックエンドは送った数を返す: () => undefined }) })\n`
    )
    const again = ioOf(d)
    expect(run(["scaffold", remind], again.io)).toBe(1)
    expect(again.err()).toBe(
      `[ERROR]: ${shown(d, front)}: cannot read createFrontendRemindChoreography (it must be an exported function taking 0 or 1 arguments)\n`
    )
    expect(again.out()).toBe(
      [
        "# TypeScript",
        "",
        "shop",
        "  └─ remind",
        `        [exists]: ${shown(d, "src/implementation/shared/behaviors/shop/remind.behavior.ts")}`,
        `        [exists]: ${shown(d, "src/implementation/backend/choreographies/shop/remind.choreography.ts")}`,
        `        [exists]: ${shown(d, front)}`,
        `        [exists]: ${shown(d, "src/implementation/test/behavior/shop/remind.behavior.spec.ts")}`,
        "",
        `[required]: no behavior test support: ${shown(d, "src/implementation/test/support/scenario.ts")} (export useScenarioRunner and todo; see the README for the form)`,
        "[gen] 0, [exists] 4, [missing] 0",
        "",
        "# Registry",
        "",
        `[exists]: ${shown(d, "uc/requirements.generated.ts")}`,
        `[exists]: ${shown(d, "uc/signIn.generated.ts")}`,
        `[rewrite]: ${shown(d, "src/implementation/frontend-shared/choreographies.generated.ts")}`,
        `[exists]: ${shown(d, "src/implementation/backend/choreographies.generated.ts")}`,
        // 作ったファイルが無ければ、整形の案内は出さない
        ""
      ].join("\n")
    )
  })

  it("フロントが関わらないかは、設定の subjects を足した一覧で引く（一覧に無い主語があれば、ふつうの形）", () => {
    const scenes = `export const CountScenes = {
  basics: { 倉庫係は在庫を数える: empty, バックエンドは在庫を直す: empty },
  alternatives: {},
  goals: { バックエンドは直した数を返す: empty }
} satisfies Scenes
export type CountScenes = typeof CountScenes
export class CountScenario extends Scenario<CountScenes, ResponseDirective> {}
`
    const plain = setup()
    const count = write(join(plain, "uc", "shop", "count.ts"), scenes)
    expect(run(["scaffold", count], ioOf(plain).io)).toBe(0)
    const front = "src/implementation/frontend-shared/choreographies/shop/count.choreography.ts"
    // 倉庫係 は一覧に無い主語: ふつうの形（goals のガワつき）
    expect(readFileSync(join(plain, front), "utf8")).toContain("const mutation = ")

    const added = setup(`{ usecases: "uc", out: "docs", subjects: { actors: ["倉庫係"] } }`)
    const count2 = write(join(added, "uc", "shop", "count.ts"), scenes)
    expect(run(["scaffold", count2], ioOf(added).io)).toBe(0)
    expect(readFileSync(join(added, front), "utf8")).not.toContain("mutation")
  })

  it("前の「登録が要る」の行は、やめた。choreography を作り直せば、表は、作ったあとのファイルで作る", () => {
    const d = setup()
    const order = join(d, "uc/shop/order.ts")
    expect(run(["scaffold", order], ioOf(d).io)).toBe(0)
    rmSync(join(d, "src/implementation/frontend-shared/choreographies/shop/order.choreography.ts"))
    const r = ioOf(d)
    expect(run(["scaffold", order], r.io)).toBe(0)
    expect(r.out()).not.toMatch(/\[required\]: (ユースケースの表|create)/)
    expect(r.out()).toContain(
      `\n[exists]: ${shown(d, "src/implementation/frontend-shared/choreographies.generated.ts")}\n`
    )
  })

  it("鍵が読めない書き方のファイルは、足りないガワを言えないと 1 行で言う（落とさない）", () => {
    const d = setup()
    const order = join(d, "uc/shop/order.ts")
    const behavior = "src/implementation/shared/behaviors/shop/order.behavior.ts"
    write(
      join(d, behavior),
      `export const behavior = () => ({\n  ユーザは押す: () => {},\n  "システムは確かめる": () => {}\n})\n`
    )
    const r = ioOf(d)
    expect(run(["scaffold", order], r.io)).toBe(0)
    expect(r.out()).toContain(
      `        [exists]: ${shown(d, behavior)}\n              [INFO]: cannot read the keys, so missing shells cannot be listed (write keys with the aliases taken from keys)\n`
    )
    expect(r.out()).toContain("[gen] 3, [exists] 1, [missing] 0\n")
  })

  it("ドメインの無い定義は、1 行で言って飛ばす。名指しなら、使い方の誤り（2）", () => {
    const d = freshDir()
    write(join(d, "a.ts"), scenesOf("A"))
    write(join(d, "uc", "account", "signIn.ts"), scenesOf("SignIn"))
    write(
      join(d, "robustive.config.ts"),
      `export default { usecases: ["a.ts", "uc/account/signIn.ts"], out: "docs" }\n`
    )
    const r = ioOf(d)
    expect(run(["scaffold"], r.io)).toBe(0)
    expect(r.out()).toBe(
      `[skip]: ${shown(d, "a.ts")}: no domain (not in a folder directly under the usecases folder)\n` +
        `[skip]: ${shown(d, "uc/account/signIn.ts")}: no domain (not in a folder directly under the usecases folder)\n` +
        `# TypeScript\n\n[gen] 0, [exists] 0, [missing] 0\n`
    )
    expect(existsSync(join(d, "src"))).toBe(false)
    const named = ioOf(d)
    expect(run(["scaffold", join(d, "a.ts")], named.io)).toBe(2)
    expect(named.err()).toContain("has no domain")
  })

  it("設定のファイルが無い、知らない引数、設定の code の誤りは、使い方の誤り（2）", () => {
    const none = freshDir()
    write(join(none, "uc", "shop", "order.ts"), scenesOf("Order"))
    const r = ioOf(none)
    expect(run(["scaffold", join(none, "uc/shop/order.ts")], r.io)).toBe(2)
    expect(r.err()).toContain("scaffold needs a config file (robustive.config.ts")

    const d = setup()
    for (const arg of ["--out", "--source", "--strict", "--relayout"]) {
      const bad = ioOf(d)
      expect(run(["scaffold", arg], bad.io)).toBe(2)
      expect(bad.err()).toContain(`unknown argument: ${arg}`)
    }
    const outside = ioOf(d)
    expect(run(["scaffold", join(d, "robustive.config.ts")], outside.io)).toBe(2)
    expect(outside.err()).toContain("is not in usecases in the config")

    const cases: [string, string][] = [
      [`code: "src"`, "code must be an object"],
      [`code: { behavior: "x" }`, "unknown field: code.behavior"],
      [`code: { behaviors: 1 }`, "code.behaviors must be a folder (string)"],
      [
        `code: { frontendChoreographies: "" }`,
        "code.frontendChoreographies must be a folder (string)"
      ],
      [
        `code: { tests: "next" }`,
        `code.tests must be an object { backend, frontend, behavior, scenarioSupport } or "beside"`
      ],
      [`code: { tests: { e2e: "x" } }`, "unknown field: code.tests.e2e"],
      [
        `code: { tests: { backend: ["x"] } }`,
        "code.tests.backend must be a folder (string) or false (no test skeletons)"
      ],
      [
        `code: { tests: { frontend: true } }`,
        "code.tests.frontend must be a folder (string) or false (no test skeletons)"
      ],
      [
        `code: { tests: { backend: null } }`,
        "code.tests.backend must be a folder (string) or false (no test skeletons)"
      ],
      [
        `code: { tests: { behavior: true } }`,
        "code.tests.behavior must be a folder (string) or false (no test skeletons)"
      ],
      [
        `code: { tests: { scenarioSupport: false } }`,
        "code.tests.scenarioSupport must be a file (string)"
      ]
    ]
    for (const [field, message] of cases) {
      const c = setup(`{ usecases: "uc", out: "docs", ${field} }`)
      const e = ioOf(c)
      expect(run(["scaffold"], e.io)).toBe(2)
      expect(e.err()).toContain(message)
      // 設定の誤りは、ほかの命令でも同じ
      expect(run(["check"], ioOf(c).io)).toBe(2)
    }
  })

  it("読めない定義は 1（ほかのユースケースは作る）", () => {
    const d = setup()
    // 読めないファイル（読む権限が無い）は、定義のあるファイルとして数え、読むときに誤りにする
    const broken = write(join(d, "uc", "shop", "broken.ts"), scenesOf("Broken"))
    chmodSync(broken, 0o000)
    const r = ioOf(d)
    try {
      expect(run(["scaffold"], r.io)).toBe(1)
    } finally {
      chmodSync(broken, 0o644)
    }
    expect(r.err()).toContain("broken.ts: cannot read")
    expect(r.out()).toContain("[gen] 12, ")
  })

  it("同じ入力からは、1 バイトも違わない（2 度流して同じ）", () => {
    const d = setup()
    const first = ioOf(d)
    expect(run(["scaffold"], first.io)).toBe(0)
    const files = filesOf(join(d, "src"))
    rmSync(join(d, "src"), { recursive: true })
    rmSync(join(d, "uc/requirements.generated.ts"))
    rmSync(join(d, "uc/signIn.generated.ts"))
    const second = ioOf(d)
    expect(run(["scaffold"], second.io)).toBe(0)
    expect(filesOf(join(d, "src"))).toEqual(files)
    expect(second.out()).toBe(first.out())
  })
})

// ---- check が数える、まだ書いていない印（SPEC 8.4 節。scaffold-typescript.md の 7 節） ----

describe("check の、まだ書いていない印（SPEC 8.4 節）", () => {
  /** 図まで作った見本（印は、scaffold の作った behavior とフロントの choreography にある） */
  const prepared = (): string => {
    const d = setup()
    expect(run(["visualize"], ioOf(d).io)).toBe(0)
    return d
  }

  it("印の無いときは、今までと 1 バイトも違わない", () => {
    const d = prepared()
    const r = ioOf(d)
    expect(run(["check"], r.io)).toBe(0)
    expect(r.out()).not.toContain("[pending]")
    // ドメインごとの木（account と shop）。数の行は 1 度だけ
    expect(r.out()).toBe(
      [
        "account",
        "  └─ signIn",
        "        [unchanged]",
        "",
        "shop",
        "  ├─ cart",
        "  │     [unchanged]",
        "  └─ order",
        "        [unchanged]",
        "",
        "[resolved] 0, [deviated] 0, [regressed] 0, [unchanged] 3",
        ""
      ].join("\n")
    )
    const strict = ioOf(d)
    expect(run(["check", "--strict"], strict.io)).toBe(0)
    expect(strict.out()).toBe(r.out())
    // 印の行を渡さない文と、空の印の行を渡した文は、同じ
    const compared = compareBaseline([
      { usecase: "a", baseline: null, current: [], baselineWarnings: [], currentWarnings: [] }
    ]).map((comparison) => ({ domain: null, comparison }))
    expect(
      formatComparison(
        compared.map((c) => ({ ...c, pending: [] })),
        false
      )
    ).toBe(formatComparison(compared, false))
  })

  it("定義に合う印を、ユースケースの行の下に言い、まとめの行に数を足す。ラベルは変えない。--strict だけが 1", () => {
    const d = prepared()
    const before = ioOf(d)
    run(["check"], before.io)
    expect(run(["scaffold", join(d, "uc/shop/order.ts")], ioOf(d).io)).toBe(0)
    // 名前の合わないもの、コースの合わないもの、前の形、形の違うものは、数えない
    write(
      join(d, "src", "other.ts"),
      `export const f = () => {
  throw new Error("NotImplementedYet: account.order.basics.ユーザは押す")
}
export const g = () => {
  throw new Error("NotImplementedYet: shop.order.basics.無いシーン")
}
export const h = () => {
  throw new Error("Not implemented")
}
export const i = () => {
  throw new Error(\`NotImplementedYet: shop.cart.goals.システムは出す\`)
}
export const j = (x: string) => {
  throw new Error(\`NotImplementedYet: shop.cart.goals.\${x}\`)
}
export const k = () => {
  throw new Error("NotImplementedYet: shop.cart/システムは出す")
}
export const l = () => {
  throw new Error("NotImplementedYet: shop.cart.basics.システムは出す")
}
`
    )
    const behavior = shown(d, "src/implementation/shared/behaviors/shop/order.behavior.ts")
    const front = shown(
      d,
      "src/implementation/frontend-shared/choreographies/shop/order.choreography.ts"
    )
    const other = shown(d, "src/other.ts")
    const r = ioOf(d)
    expect(run(["check"], r.io)).toBe(0)
    expect(r.out()).toBe(
      [
        `account`,
        `  └─ signIn`,
        `        [unchanged]`,
        ``,
        `shop`,
        `  ├─ cart`,
        `  │     [unchanged]`,
        `  │     [pending]: goals/システムは出す (${other})`,
        `  └─ order`,
        `        [unchanged]`,
        `        [pending]: basics/ユーザは押す (${behavior})`,
        `        [pending]: basics/システムは確かめる (${behavior})`,
        `        [pending]: alternatives/無い場合_システムは断る (${behavior})`,
        `        [pending]: goals/システムは出す (${front})`,
        `        [pending]: goals/無い場合_システムは伝える (${front})`,
        ``,
        `[resolved] 0, [deviated] 0, [regressed] 0, [unchanged] 3, [pending] 6`,
        ``
      ].join("\n")
    )
    // ラベルは、印を足す前と同じ
    expect(before.out()).toContain(
      "  ├─ cart\n  │     [unchanged]\n  └─ order\n        [unchanged]\n"
    )

    const strict = ioOf(d)
    expect(run(["check", "--strict"], strict.io)).toBe(1)
    expect(strict.err()).toContain(
      '[ERROR]: --strict: "not written yet" marks (NotImplementedYet) remain (6)\n[HINT]: write the parts not written yet, and remove the throws of the marks\n'
    )
    expect(strict.err()).not.toContain("robustive update")
    // update と visualize の出力は、印で変わらない
    const update = ioOf(d)
    expect(run(["update"], update.io)).toBe(0)
    expect(update.out()).not.toContain("[pending]")
  })

  it("pendingMarks: ドメイン、ユースケース、コース、シーンが、定義に合うものだけ。並びは、シーンの定義の順、入口が先、ファイル、行", () => {
    const usecase = parseScenesSource("x.ts", scenesOf("Order")).usecases[0]!
    const marks = pendingMarks(
      [
        { file: "b.ts", line: 3, text: "NotImplementedYet: shop.order.goals.システムは出す" },
        { file: "a.ts", line: 9, text: "NotImplementedYet: shop.order.basics.ユーザは押す" },
        { file: "z.ts", line: 5, text: "NotImplementedYet: shop.order.basics.システムは確かめる" },
        {
          file: "z.ts",
          line: 1,
          text: "NotImplementedYet: shop.order.endpoints.basics.システムは確かめる"
        },
        { file: "a.ts", line: 1, text: "NotImplementedYet: shop.order.goals.システムは出す" },
        { file: "a.ts", line: 2, text: "NotImplementedYet: other.order.goals.システムは出す" },
        // コースが合わない、知らないコース、前の形、形の違うもの
        { file: "a.ts", line: 3, text: "NotImplementedYet: shop.order.basics.システムは出す" },
        { file: "a.ts", line: 5, text: "NotImplementedYet: shop.order.extras.システムは出す" },
        { file: "a.ts", line: 6, text: "NotImplementedYet: shop.order/システムは出す" },
        { file: "a.ts", line: 4, text: "NotImplementedYet: shop.order" }
      ],
      [{ domain: "shop", usecase }]
    )
    const at = (course: string, scene: string, entry: boolean, file: string, line: number) => ({
      usecase: "order",
      course,
      scene,
      entry,
      file,
      line
    })
    expect(marks).toEqual([
      at("basics", "ユーザは押す", false, "a.ts", 9),
      at("basics", "システムは確かめる", true, "z.ts", 1),
      at("basics", "システムは確かめる", false, "z.ts", 5),
      at("goals", "システムは出す", false, "a.ts", 1),
      at("goals", "システムは出す", false, "b.ts", 3)
    ])
    expect(pendingLines(marks).get("order")).toEqual([
      "basics/ユーザは押す (a.ts)",
      "entry of basics/システムは確かめる (z.ts)",
      "basics/システムは確かめる (z.ts)",
      "goals/システムは出す (a.ts)",
      "goals/システムは出す (b.ts)"
    ])
  })
})
