import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { run, type Io } from "../src/command.js"
import {
  NO_FACTS,
  nextSceneMismatches,
  nextSceneMismatchText,
  type UsecaseDef,
  type UsecaseFacts
} from "../src/core/index.js"
import { parseScenesSource } from "../src/read/scenes.js"

// 定義とコードの、次のシーンの食い違い（SPEC 4.7 節）

const ORDER = `import { empty, type Scenes } from "@robustive/robustive-ts"
export const OrderScenes = {
  basics: {
    ユーザは押す: empty,
    システムは確かめる: empty,
    /**
     * @next システムは出す
     * @next 在庫が無い場合_システムは断る
     */
    システムは確定する: empty
  },
  alternatives: {
    在庫が無い場合_システムは断る: empty,
    支払えない場合_システムは断る: empty,
    ユーザは取り消す: empty
  },
  goals: { システムは出す: empty }
} satisfies Scenes
`

const usecaseOf = (text: string): UsecaseDef => {
  const u = parseScenesSource("order.ts", text).usecases[0]
  if (u === undefined) throw new Error("定義が読めない")
  return u
}

const factsOf = (
  transitions: [string, string][],
  extra: Partial<UsecaseFacts> = {}
): UsecaseFacts => ({
  ...NO_FACTS,
  transitions: transitions.map(([from, to]) => ({ from, to })),
  ...extra
})

const texts = (
  usecase: UsecaseDef,
  facts: UsecaseFacts[],
  pending: string[] = [],
  unread = false
): string[] =>
  nextSceneMismatches({ usecase, facts, pending: new Set(pending), unread }).map(
    nextSceneMismatchText
  )

/** 定義どおりに進むコード */
const AS_DEFINED: [string, string][] = [
  ["ユーザは押す", "システムは確かめる"],
  ["システムは確かめる", "システムは確定する"],
  ["システムは確定する", "システムは出す"],
  ["システムは確定する", "在庫が無い場合_システムは断る"]
]

describe("nextSceneMismatches（純粋な関数）", () => {
  const usecase = usecaseOf(ORDER)

  it("定義どおりなら、無い", () => {
    expect(texts(usecase, [factsOf(AS_DEFINED)])).toEqual([])
  })

  it("定義にあるのに、コードに無い。コードにあるのに、定義に無い。シーンの順、missing、extra の順", () => {
    const code = factsOf([
      ["ユーザは押す", "システムは確かめる"],
      ["システムは確かめる", "システムは確定する"],
      ["システムは確定する", "支払えない場合_システムは断る"],
      ["システムは確定する", "システムは出す"],
      ["ユーザは取り消す", "システムは出す"]
    ])
    expect(texts(usecase, [code])).toEqual([
      'order: basics/システムは確定する: the code does not go to the next scene "在庫が無い場合_システムは断る" in the definition',
      'order: basics/システムは確定する: the code goes to the next scene "支払えない場合_システムは断る", which is not in the definition (write @next in the definition, or fix the code)',
      'order: alternatives/ユーザは取り消す: the code goes to the next scene "システムは出す", which is not in the definition (write @next in the definition, or fix the code)'
    ])
  })

  it("basics の並びの次も、定義の側（コードが進まなければ言う）", () => {
    const code = factsOf(AS_DEFINED.filter(([from]) => from !== "システムは確かめる"))
    // 確かめるの処理が無い（読めた線が無い）ので、言わない
    expect(texts(usecase, [code])).toEqual([])
    const elsewhere = factsOf([
      ...AS_DEFINED.filter(([from]) => from !== "システムは確かめる"),
      ["システムは確かめる", "在庫が無い場合_システムは断る"]
    ])
    expect(texts(usecase, [elsewhere])).toEqual([
      'order: basics/システムは確かめる: the code does not go to the next scene "システムは確定する" in the definition',
      'order: basics/システムは確かめる: the code goes to the next scene "在庫が無い場合_システムは断る", which is not in the definition (write @next in the definition, or fix the code)'
    ])
  })

  it("behavior の無いユースケース（読めた線が無い）は、言わない", () => {
    expect(texts(usecase, [NO_FACTS])).toEqual([])
    expect(texts(usecase, [])).toEqual([])
  })

  it("まだガワのシーン（印がある）は、ほかの return があっても、言わない", () => {
    const code = factsOf([
      ...AS_DEFINED.slice(0, 2),
      ["システムは確定する", "支払えない場合_システムは断る"]
    ])
    expect(texts(usecase, [code], ["basics/システムは確定する"])).toEqual([])
  })

  it("読めなかった式があれば、コードに無いのほうは言わない（コードが定義に無い所へ進むのは、言う）", () => {
    const code = factsOf([
      ...AS_DEFINED.slice(0, 2),
      ["システムは確定する", "支払えない場合_システムは断る"]
    ])
    expect(texts(usecase, [code], [], true)).toEqual([
      'order: basics/システムは確定する: the code goes to the next scene "支払えない場合_システムは断る", which is not in the definition (write @next in the definition, or fix the code)'
    ])
  })

  it("`ユーザは` のシーンへ入る basics の並びの線は、求めない（コードが進んでも、食い違いにしない）", () => {
    const u = usecaseOf(`export const OrderScenes = {
  basics: { システムは開く: empty, ユーザは押す: empty, システムは出す前に確かめる: empty },
  alternatives: empty,
  goals: { システムは出す: empty }
} satisfies Scenes
`)
    // 開くの処理が、どこへも進まない線（出すへ）だけを持つ: 押すへ進まなくても言わない（定義に無い出すへは、言う）
    expect(texts(u, [factsOf([["システムは開く", "システムは出す"]])])).toEqual([
      'order: basics/システムは開く: the code goes to the next scene "システムは出す", which is not in the definition (write @next in the definition, or fix the code)'
    ])
    // 押すへ進んでも、言わない
    expect(texts(u, [factsOf([["システムは開く", "ユーザは押す"]])])).toEqual([])
  })

  it("environment ごとのコードを、足し合わせてから比べる（同じ線は 1 つ）", () => {
    const front = factsOf(AS_DEFINED.slice(0, 2))
    const back = factsOf(AS_DEFINED.slice(2))
    expect(texts(usecase, [front, back])).toEqual([])
    expect(texts(usecase, [front, back, back])).toEqual([])
    // 片方だけでは、もう片方のシーンは、処理が無いので言わない
    expect(texts(usecase, [front])).toEqual([])
  })

  it("元と行き先が同じ線（Java の入口のメソッドなど）は、比べない", () => {
    expect(
      texts(usecase, [factsOf([...AS_DEFINED, ["システムは確定する", "システムは確定する"]])])
    ).toEqual([])
  })

  it("誤りの @next（見つからないシーン）は、定義の側に入れない", () => {
    const u = usecaseOf(
      ORDER.replace(
        " * @next システムは出す\n",
        " * @next システムは出す\n     * @next 無いシーン\n"
      )
    )
    expect(texts(u, [factsOf(AS_DEFINED)])).toEqual([])
  })
})

// ---- コマンド ----

const root = mkdtempSync(join(tmpdir(), "robustive-next-"))
afterAll(() => rmSync(root, { recursive: true, force: true }))
let n = 0

const write = (path: string, text: string): void => {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, text)
}

function cli(argv: string[], cwd?: string) {
  const stdout: string[] = []
  const stderr: string[] = []
  const io: Io = {
    stdout: (t) => stdout.push(t),
    stderr: (t) => stderr.push(t),
    now: () => "2026-12-15 10:00 +09:00",
    git: () => null,
    ...(cwd === undefined ? {} : { cwd: () => cwd })
  }
  const code = run(argv, io)
  return { code, stdout: stdout.join(""), stderr: stderr.join("") }
}

/** フロントとバックエンドに分かれた見本（定義の @next は、在庫が無い場合へ。バックエンドは、支払えない場合へ進む） */
const SPLIT = `import { empty, type Scenes } from "@robustive/robustive-ts"
export const OrderScenes = {
  basics: {
    ユーザは押す: empty,
    フロントエンドは送る: empty,
    /**
     * @next フロントエンドは出す
     * @next 在庫が無い場合_バックエンドは断る
     */
    バックエンドは確かめる: empty
  },
  alternatives: {
    在庫が無い場合_バックエンドは断る: empty,
    支払えない場合_バックエンドは断る: empty
  },
  goals: { フロントエンドは出す: empty }
} satisfies Scenes
export type OrderScenes = typeof OrderScenes
`
const FRONT = `const { basics: B } = R.shop.order.keys
export const behavior = {
  [B.ユーザは押す]: () => scenario.just(scenario.basics.フロントエンドは送る()),
  [B.フロントエンドは送る]: () => scenario.just(scenario.basics.バックエンドは確かめる())
}
`
const BACK = `const { basics: B } = R.shop.order.keys
export const behavior = {
  [B.バックエンドは確かめる]: () =>
    ok
      ? scenario.just(scenario.goals.フロントエンドは出す())
      : scenario.just(scenario.alternatives.支払えない場合_バックエンドは断る())
}
`
const MISSING =
  '[ERROR]: order: basics/バックエンドは確かめる: the code does not go to the next scene "在庫が無い場合_バックエンドは断る" in the definition\n'
const EXTRA =
  '[ERROR]: order: basics/バックエンドは確かめる: the code goes to the next scene "支払えない場合_バックエンドは断る", which is not in the definition (write @next in the definition, or fix the code)\n'
const SUMMARY =
  "[ERROR]: the definitions and the code disagree on next scenes (2)\n[HINT]: make the code match the definitions; to change the scenario, fix @next in the definitions and check the diagram again\n"

describe("check が、次のシーンの食い違いを言い、1 にする（SPEC 4.7 節、8.4 節）", () => {
  it("引数で流す: 2 種類を言い、--strict でなくても 1。違いの数には入れない。visualize と update は言わない", () => {
    const d = join(root, `p${++n}`)
    write(join(d, "order.ts"), SPLIT)
    write(join(d, "src", "front.behavior.ts"), FRONT)
    write(join(d, "src", "back.behavior.ts"), BACK)
    const args = [join(d, "order.ts"), "--source", join(d, "src"), "--out", join(d, "diagrams")]
    const made = cli(["visualize", ...args])
    expect(made.code).toBe(0)
    expect(made.stderr).not.toContain("next scene")
    const r = cli(["check", ...args])
    expect(r.code).toBe(1)
    expect(r.stdout).toBe(
      "  └─ order\n        [unchanged]\n\n[resolved] 0, [deviated] 0, [regressed] 0, [unchanged] 1\n"
    )
    expect(r.stderr).toContain(MISSING + EXTRA + SUMMARY)
    const updated = cli(["update", ...args])
    expect(updated.code).toBe(0)
    expect(updated.stderr).not.toContain("next scene")
    // コードを定義に合わせれば、0
    write(
      join(d, "src", "back.behavior.ts"),
      BACK.replace("支払えない場合_バックエンドは断る", "在庫が無い場合_バックエンドは断る")
    )
    // 支払えない場合は、入る線の無いシーン（新しい赤。regressed）になるので、基準に入れてから見る
    expect(cli(["update", ...args, "--accept-regressed"]).code).toBe(0)
    const fixed = cli(["check", ...args])
    expect(fixed.stderr).not.toContain("next scene")
    expect(fixed.code).toBe(0)
  })

  it("設定で、environment ごとに読むコードが違う: 足し合わせてから比べ、同じ食い違いは 1 度だけ", () => {
    const d = join(root, `p${++n}`)
    write(join(d, "uc", "order.ts"), SPLIT)
    write(join(d, "api", "order.behavior.ts"), BACK)
    write(join(d, "web", "order.behavior.ts"), FRONT)
    write(join(d, "mobile", "order.behavior.ts"), FRONT)
    write(
      join(d, "robustive.config.ts"),
      `export default {
  usecases: ["uc/order.ts"],
  architecture: "client-server",
  source: ["api"],
  out: "diagrams",
  environments: { web: { source: ["web"] }, mobile: { source: ["mobile"] } }
}
`
    )
    expect(cli(["visualize"], d).code).toBe(0)
    const r = cli(["check"], d)
    expect(r.code).toBe(1)
    expect(r.stderr).toContain(MISSING + EXTRA + SUMMARY)
    expect(r.stderr.split(MISSING).length).toBe(2)
    // フロントの線（ユーザは押す → フロントエンドは送る → バックエンドは確かめる）は、どの environment でも、定義どおり
    expect(r.stderr).not.toContain("フロントエンドは送る:")
  })
})
