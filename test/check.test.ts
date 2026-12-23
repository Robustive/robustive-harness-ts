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
import { join, relative, sep } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { colorOf, run, type Io } from "../src/command.js"
import {
  compareBaseline,
  formatComparison,
  type BaselineInput,
  type DataRow,
  type DiagramData
} from "../src/core/index.js"
import { buildToc, tocWarnings, TOC_MARK } from "../src/core/toc.js"

// ---- 比べる所（純粋な関数。SPEC 8.4 節） ----

const data = (rows: DataRow[], start: string | null = null): DiagramData => ({
  format: 1,
  usecase: "order",
  start,
  cell: [64, 60],
  size: [20, 10],
  rows: [...rows].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
})
const node = (id: string, label: string, error = false): DataRow => ({
  id,
  kind: id.slice(0, id.indexOf(":")) as DataRow["kind"],
  label,
  at: [0, 0],
  ...(error ? { error: true } : {})
})
const edge = (from: string, to: string, labels: string[] = []): DataRow => ({
  id: `${from}->${to}`,
  kind: "edge",
  from,
  to,
  ...(labels.length > 0 ? { labels } : {})
})

const ACTOR = "actor:ユーザ"
const CART = "boundary:cart"
const PUSH = "control:basics/システムは確かめる"
const GOAL = "control:goals/システムは出す"
const SAME = "boundary:goals/システムは出す"
const DONE = "boundary:done"

/** 基準の図: ユーザ → カート → 確かめる → 出す → （元の画面） */
const BASE = [
  node(ACTOR, "ユーザ"),
  node(CART, "カート"),
  node(PUSH, "システムは確かめる"),
  node(GOAL, "システムは出す"),
  node(SAME, "（元の画面）"),
  edge(ACTOR, CART, ["ユーザは押す"]),
  edge(CART, PUSH),
  edge(PUSH, GOAL),
  edge(GOAL, SAME)
]

const input = (
  baseline: DataRow[][] | null,
  current: DataRow[][] | null,
  warnings: { base?: string[]; now?: string[] } = {}
): BaselineInput => ({
  usecase: "order",
  baseline: baseline?.map((rows) => data(rows)) ?? null,
  current: current?.map((rows) => data(rows)) ?? null,
  baselineWarnings: warnings.base ?? [],
  currentWarnings: warnings.now ?? []
})

const one = (i: BaselineInput) => compareBaseline([i])[0]!

describe("compareBaseline（基準との違いを、種類に分ける。SPEC 8.4 節）", () => {
  it("違いが無ければ unchanged。位置だけの違いは、違いにしない", () => {
    const moved = BASE.map((r) => (r.id === GOAL ? { ...r, at: [9, 9] as [number, number] } : r))
    expect(one(input([BASE], [moved]))).toEqual({
      usecase: "order",
      label: "unchanged",
      differences: []
    })
  })

  it("分けた図は、ユースケースの分を合わせて比べる（分け方の違いそのものは、違いにしない）", () => {
    const first = BASE.filter((r) => r.id !== SAME && r.id !== `${GOAL}->${SAME}`)
    const second = [node(GOAL, "システムは出す"), node(SAME, "（元の画面）"), edge(GOAL, SAME)]
    expect(one(input([first, second], [BASE])).label).toBe("unchanged")
    // 分けた形の記号（`#<n>`）は、1 つめと見る
    const copies = [
      ...BASE,
      node(`${ACTOR}#2`, "ユーザ"),
      edge(`${ACTOR}#2`, CART, ["ユーザは押す"])
    ]
    expect(one(input([copies], [BASE])).label).toBe("unchanged")
  })

  it("線の増減と、名前の違いは deviated", () => {
    const more = [...BASE, node(DONE, "完了"), edge(GOAL, DONE)]
    expect(one(input([BASE], [more]))).toEqual({
      usecase: "order",
      label: "deviated",
      differences: [
        { label: "deviated", text: "symbol added: boundary 完了" },
        { label: "deviated", text: "edge added: システムは出す → 完了" }
      ]
    })
    expect(one(input([more], [BASE])).differences).toEqual([
      { label: "deviated", text: "symbol removed: boundary 完了" },
      { label: "deviated", text: "edge removed: システムは出す → 完了" }
    ])
    const renamed = BASE.map((r) => (r.id === CART ? { ...r, label: "買い物かご" } : r))
    expect(one(input([BASE], [renamed])).differences).toEqual([
      { label: "deviated", text: "renamed: boundary カート → 買い物かご" }
    ])
  })

  it("仮のバウンダリ（（元の画面））が、名前のあるバウンダリに置き換わると resolved（線の入れ替わりも含む）", () => {
    const navigated = [
      ...BASE.filter((r) => r.id !== SAME && r.id !== `${GOAL}->${SAME}`),
      node(DONE, "完了"),
      edge(GOAL, DONE)
    ]
    expect(one(input([BASE], [navigated]))).toEqual({
      usecase: "order",
      label: "resolved",
      differences: [
        {
          label: "resolved",
          text: "placeholder boundary replaced by a screen: （元の画面） (goals/システムは出す) → 完了"
        }
      ]
    })
    // 逆は、1 つの deviated
    expect(one(input([navigated], [BASE])).differences).toEqual([
      {
        label: "deviated",
        text: "screen replaced by a placeholder boundary: 完了 → （元の画面） (goals/システムは出す)"
      }
    ])
  })

  it("呼び出し箇所なしが、画面に置き換わると、赤が消えた resolved だけを言う。新しい赤は regressed", () => {
    const UNCALLED = "boundary:呼び出し箇所なし@alternatives/ユーザは取り消す"
    const CANCEL = "control:alternatives/システムは取り消す"
    const red = [
      ...BASE,
      node(UNCALLED, "呼び出し箇所なし", true),
      node(CANCEL, "システムは取り消す"),
      edge(ACTOR, UNCALLED, ["ユーザは取り消す"]),
      edge(UNCALLED, CANCEL)
    ]
    const called = [
      ...BASE.map((r) =>
        r.id === `${ACTOR}->${CART}` ? edge(ACTOR, CART, ["ユーザは取り消す", "ユーザは押す"]) : r
      ),
      node(CANCEL, "システムは取り消す"),
      edge(CART, CANCEL)
    ]
    expect(one(input([red], [called]))).toEqual({
      usecase: "order",
      label: "resolved",
      differences: [
        { label: "resolved", text: "operation with no call site: alternatives/ユーザは取り消す" }
      ]
    })
    expect(one(input([called], [red]))).toEqual({
      usecase: "order",
      label: "regressed",
      differences: [
        { label: "regressed", text: "operation with no call site: alternatives/ユーザは取り消す" }
      ]
    })
  })

  it("入る線の無いシーンに線が入ると resolved。線が無くなって赤くなると regressed", () => {
    const LOST = "control:alternatives/在庫が無い場合_システムは断る"
    const unreached = [...BASE, node(LOST, "システムは断る", true)]
    const reached = [...BASE, node(LOST, "システムは断る"), edge(PUSH, LOST, ["在庫が無い場合"])]
    expect(one(input([unreached], [reached])).differences).toEqual([
      {
        label: "resolved",
        text: "scene with no incoming edge: alternatives/在庫が無い場合_システムは断る"
      }
    ])
    expect(one(input([reached], [unreached])).differences).toEqual([
      {
        label: "regressed",
        text: "scene with no incoming edge: alternatives/在庫が無い場合_システムは断る"
      }
    ])
  })

  it("ユースケースの行は、いちばん重いラベル（regressed > deviated > resolved > unchanged）。行の並びは regressed、resolved、deviated", () => {
    const more = [...BASE, node(DONE, "完了"), edge(GOAL, DONE)]
    const w = "goals/システムは出す — ../src/helpers.ts（処理の表が無い）"
    const mixed = one(input([BASE], [more], { base: [w] }))
    expect(mixed.label).toBe("deviated")
    expect(mixed.differences.map((d) => d.label)).toEqual(["resolved", "deviated", "deviated"])
    const worst = one(input([BASE], [more], { now: [w] }))
    expect(worst.label).toBe("regressed")
    expect(worst.differences.map((d) => d.label)).toEqual(["regressed", "deviated", "deviated"])
  })

  it("読めなかった式: 基準に無ければ regressed、あれば unchanged、消えれば resolved。同じ文は、数で比べる", () => {
    const w = "goals/システムは出す — ../src/helpers.ts（処理の表が無い）"
    expect(one(input([BASE], [BASE], { now: [w] })).differences).toEqual([
      { label: "regressed", text: `unread scene expression: ${w}` }
    ])
    expect(one(input([BASE], [BASE], { base: [w], now: [w] })).label).toBe("unchanged")
    expect(one(input([BASE], [BASE], { base: [w] })).differences).toEqual([
      { label: "resolved", text: `unread scene expression: ${w}` }
    ])
    expect(one(input([BASE], [BASE], { base: [w], now: [w, w] })).differences).toEqual([
      { label: "regressed", text: `unread scene expression: ${w}` }
    ])
    // 出す文だけを変えられる（比べるのは、目次の文のまま）
    const shown = (t: string) => t.replace("../src/", "src/")
    const w2 = "goals/システムは出す — ../src/other.ts（処理の表が無い）"
    expect(
      compareBaseline([input([BASE], [BASE], { base: [w, w2], now: [w] })], shown)[0]?.differences
    ).toEqual([
      {
        label: "resolved",
        text: "unread scene expression: goals/システムは出す — src/other.ts（処理の表が無い）"
      }
    ])
  })

  it("図の無いユースケース、定義の無くなったユースケースの図は deviated。並びは、ユースケースの名前の順", () => {
    const list = compareBaseline([
      { ...input(null, [BASE]), usecase: "zeta" },
      { ...input([BASE], null), usecase: "alpha", files: ["alpha.robustive.svg"] },
      { ...input([BASE], [BASE]), usecase: "mid" }
    ])
    expect(list).toEqual([
      {
        usecase: "alpha",
        label: "deviated",
        differences: [
          {
            label: "deviated",
            text: "diagram remains for a use case with no definition: alpha.robustive.svg"
          }
        ]
      },
      { usecase: "mid", label: "unchanged", differences: [] },
      {
        usecase: "zeta",
        label: "deviated",
        differences: [{ label: "deviated", text: "no diagram yet" }]
      }
    ])
  })

  it("出し方: ドメインごとの木。違いは 1 つ 1 行（[<ラベル>]: <文>）、違いが無ければ [unchanged]。終わりに数の行を 1 度。色は、ラベルの文字だけ", () => {
    const more = [...BASE, node(DONE, "完了"), edge(GOAL, DONE)]
    const list = compareBaseline([
      { ...input([BASE], [BASE]), usecase: "a" },
      { ...input([BASE], [more]), usecase: "b" },
      { ...input(null, [BASE]), usecase: "c" }
    ])
    const [a, b, c] = list
    if (a === undefined || b === undefined || c === undefined) throw new Error("no comparison")
    const reports = [
      { domain: "shop", comparison: b },
      { domain: "account", comparison: c },
      { domain: "shop", comparison: a }
    ]
    expect(formatComparison(reports, false)).toBe(
      [
        "account",
        "  └─ c",
        "        [deviated]: no diagram yet",
        "",
        "shop",
        "  ├─ a",
        "  │     [unchanged]",
        "  └─ b",
        "        [deviated]: symbol added: boundary 完了",
        "        [deviated]: edge added: システムは出す → 完了",
        "",
        "[resolved] 0, [deviated] 2, [regressed] 0, [unchanged] 1",
        ""
      ].join("\n")
    )
    const colored = formatComparison(reports, true)
    expect(colored).toContain("  │     \u001b[36m[unchanged]\u001b[0m\n")
    expect(colored).toContain("        \u001b[33m[deviated]\u001b[0m: no diagram yet\n")
    expect(colored).toContain("\u001b[32m[resolved]\u001b[0m 0, ")
    expect(colored).toContain("\u001b[31m[regressed]\u001b[0m 0, ")
    // 色の印を除けば、同じ文
    expect(colored.replace(new RegExp(`${String.fromCharCode(27)}\\[\\d+m`, "g"), "")).toBe(
      formatComparison(reports, false)
    )
  })

  it("出し方: ドメインの無い流し方では、木の 1 段めを省く。ユースケースが無ければ、数の行だけ。印の行と数", () => {
    const [a] = compareBaseline([{ ...input([BASE], [BASE]), usecase: "a" }])
    if (a === undefined) throw new Error("no comparison")
    expect(
      formatComparison(
        [{ domain: null, comparison: a, pending: ["basics/ユーザは押す (src/a.ts)"] }],
        false
      )
    ).toBe(
      [
        "  └─ a",
        "        [unchanged]",
        "        [pending]: basics/ユーザは押す (src/a.ts)",
        "",
        "[resolved] 0, [deviated] 0, [regressed] 0, [unchanged] 1, [pending] 1",
        ""
      ].join("\n")
    )
    expect(formatComparison([], false)).toBe(
      "[resolved] 0, [deviated] 0, [regressed] 0, [unchanged] 0\n"
    )
  })
})

// ---- 目次の警告の節（SPEC 5.3 節） ----

describe("目次の警告の節（SPEC 5.3 節）", () => {
  const svg = (usecase: string): string =>
    `<svg>\n  <metadata id="robustive-d">\n{"format":1,"usecase":"${usecase}","cell":[64,60],"size":[2,2]}\n  </metadata>\n</svg>\n`
  const sources = [
    { fileName: "cart.robustive.svg", svg: svg("cart") },
    { fileName: "order.robustive.svg", svg: svg("order") }
  ]

  it("1 件も無ければ、節を書かない", () => {
    expect(buildToc(sources)).not.toContain("## 警告")
  })

  it("有れば、誤りのまとめのあとに、ユースケース、文の順で書き、読み戻せる。作り直さなかったユースケースの分は、引き継ぐ", () => {
    const first = buildToc(sources, null, new Map(), {
      regenerated: new Set(["cart", "order"]),
      lines: [
        { usecase: "order", text: "goals/システムは出す — ../src/a|b.ts（処理の表が無い）" },
        { usecase: "cart", text: "goals/システムは空ける — ../src/cart.ts（処理の表が無い）" }
      ]
    })
    const lines = first.split("\n")
    expect(lines.slice(lines.indexOf("## 警告（2）"), lines.indexOf("## 警告（2）") + 5)).toEqual([
      "## 警告（2）",
      "",
      "- **読めなかった式**: cart: goals/システムは空ける — [../src/cart.ts](../src/cart.ts)（処理の表が無い）",
      "- **読めなかった式**: order: goals/システムは出す — [../src/a\\|b.ts](../src/a|b.ts)（処理の表が無い）",
      ""
    ])
    expect(lines.indexOf("## 警告（2）")).toBeGreaterThan(lines.indexOf("## 誤りは、ありません"))
    expect(lines.indexOf("## 警告（2）")).toBeLessThan(lines.indexOf("## cart"))
    expect(tocWarnings(first)).toEqual([
      { usecase: "cart", text: "goals/システムは空ける — ../src/cart.ts（処理の表が無い）" },
      { usecase: "order", text: "goals/システムは出す — ../src/a|b.ts（処理の表が無い）" }
    ])
    // cart だけを作り直し、cart の警告が消えた。order の分は、引き継ぐ
    const second = buildToc(sources, first, new Map(), {
      regenerated: new Set(["cart"]),
      lines: []
    })
    expect(tocWarnings(second)).toEqual([
      { usecase: "order", text: "goals/システムは出す — ../src/a|b.ts（処理の表が無い）" }
    ])
    // 何も渡さなければ、全部を引き継ぐ
    expect(buildToc(sources, first)).toBe(first)
    // 目次でない文からは、読まない
    expect(tocWarnings(first.replace(TOC_MARK, "# 人の文書"))).toEqual([])
  })

  it("ファイルの道は、Markdown のリンク。空白か丸括弧のある道は、先を山括弧で囲む。リンクを外して読み戻す", () => {
    const lines = [
      { usecase: "cart", text: "goals/システムは空ける — ../src/my cart.ts（処理の表が無い）" },
      { usecase: "order", text: "goals/システムは出す — ../src/(shop)/[id].ts（処理の表が無い）" }
    ]
    const toc = buildToc(sources, null, new Map(), { regenerated: new Set(), lines })
    expect(toc).toContain(
      "- **読めなかった式**: cart: goals/システムは空ける — [../src/my cart.ts](<../src/my cart.ts>)（処理の表が無い）\n" +
        "- **読めなかった式**: order: goals/システムは出す — [../src/(shop)/\\[id\\].ts](<../src/(shop)/[id].ts>)（処理の表が無い）\n"
    )
    expect(tocWarnings(toc)).toEqual(lines)
  })

  it("リンクの無い、前の形の目次も、同じ基準に読める。作り直すと、新しい形になる", () => {
    const lines = [
      { usecase: "cart", text: "goals/システムは空ける — ../src/my cart.ts（処理の表が無い）" },
      { usecase: "order", text: "goals/システムは出す — ../src/a|b.ts（処理の表が無い）" }
    ]
    const current = buildToc(sources, null, new Map(), { regenerated: new Set(), lines })
    const old = current
      .replace("[../src/my cart.ts](<../src/my cart.ts>)", "../src/my cart.ts")
      .replace("[../src/a\\|b.ts](../src/a|b.ts)", "../src/a\\|b.ts")
    expect(old).toContain(
      "- **読めなかった式**: cart: goals/システムは空ける — ../src/my cart.ts（処理の表が無い）\n"
    )
    expect(old).not.toBe(current)
    expect(tocWarnings(old)).toEqual(lines)
    // 作り直さなかったユースケースの分を、前の形から引き継いでも、新しい形で書く
    expect(buildToc(sources, old)).toBe(current)
  })
})

// ---- check のコマンド（SPEC 8.4 節） ----

describe("check のコマンド（基準との違い。SPEC 8.4 節）", () => {
  const root = mkdtempSync(join(tmpdir(), "robustive-check-"))
  afterAll(() => rmSync(root, { recursive: true, force: true }))
  let n = 0

  // 定義の @next は、behavior の分岐と合わせる（次のシーンの食い違いを、check が落とすので。SPEC 4.7 節）
  const ORDER = `import { empty, withValues, type Scenes } from "@robustive/robustive-ts"
export const OrderScenes = {
  basics: {
    ユーザは押す: empty,
    /**
     * @next システムは出す
     * @next 在庫が無い場合_システムは断る
     */
    システムは確かめる: empty
  },
  alternatives: {
    在庫が無い場合_システムは断る: empty,
    /** @next システムは取り消す */
    ユーザは取り消す: empty,
    システムは取り消す: empty
  },
  goals: { システムは出す: empty }
} satisfies Scenes
export type OrderScenes = typeof OrderScenes
`
  const BEHAVIOR = `const { basics: B, alternatives: A } = R.shop.order.keys
export const behavior = {
  [B.ユーザは押す]: () => scenario.just(scenario.basics.システムは確かめる()),
  [B.システムは確かめる]: () =>
    ok
      ? scenario.just(scenario.goals.システムは出す())
      : scenario.just(scenario.alternatives.在庫が無い場合_システムは断る()),
  [A.ユーザは取り消す]: () => scenario.just(scenario.alternatives.システムは取り消す())
}
`
  /** 見本のプロダクト（取り消しは、画面から呼ばれていない: 赤）。visualize して、基準を作る */
  const product = () => {
    const d = join(root, `p${++n}`)
    mkdirSync(join(d, "src"), { recursive: true })
    writeFileSync(join(d, "order.ts"), ORDER)
    writeFileSync(join(d, "src", "order.behavior.ts"), BEHAVIOR)
    writeFileSync(join(d, "src", "Order.tsx"), "trigger(R.shop.order.basics.ユーザは押す())\n")
    const args = [join(d, "order.ts"), "--source", join(d, "src"), "--out", join(d, "diagrams")]
    expect(cli(["visualize", ...args]).code).toBe(0)
    return {
      d,
      args,
      out: join(d, "diagrams"),
      write: (f: string, text: string) => writeFileSync(join(d, "src", f), text),
      writeScenes: (text: string) => writeFileSync(join(d, "order.ts"), text),
      remove: (f: string) => rmSync(join(d, "src", f))
    }
  }
  const cli = (argv: string[], extra: Partial<Io> = {}) => {
    const stdout: string[] = []
    const stderr: string[] = []
    const code = run(argv, {
      stdout: (t) => stdout.push(t),
      stderr: (t) => stderr.push(t),
      now: () => "2026-12-15 10:00 +09:00",
      git: () => null,
      ...extra
    })
    return { code, stdout: stdout.join(""), stderr: stderr.join("") }
  }
  /**
   * 断ったあとに、出す（線が 1 本増える。図は分かれない）。定義の @next で足す（断るシーンには、処理が無いので、コードとの
   * 食い違いにはならない。SPEC 4.7 節）
   */
  const deviate = (p: { writeScenes: (text: string) => void }) =>
    p.writeScenes(
      ORDER.replace(
        "    在庫が無い場合_システムは断る: empty,",
        "    /** @next システムは出す */\n    在庫が無い場合_システムは断る: empty,"
      )
    )
  const SUMMARY = (r: number, d: number, g: number, u: number) =>
    `[resolved] ${r}, [deviated] ${d}, [regressed] ${g}, [unchanged] ${u}\n`
  /** ドメインの無い流し方の、1 つのユースケースの木（その下の行）と、空行 */
  const TREE = (usecase: string, ...lines: string[]) =>
    `  └─ ${usecase}\n${lines.map((l) => `        ${l}\n`).join("")}\n`
  const HINT = '[INFO]: Run "robustive update" with the same arguments to regenerate the diagrams\n'
  /** 端末の違いの行の、ファイルの道（流したフォルダから見た相対の道。区切りは `/`） */
  const shownPath = (abs: string) => relative(process.cwd(), abs).split(sep).join("/")

  it("作ったばかりなら unchanged（赤があっても、基準にあれば、落とさない）", () => {
    const p = product()
    const r = cli(["check", ...p.args])
    expect(r.code).toBe(0)
    expect(r.stdout).toBe(`${TREE("order", "[unchanged]")}${SUMMARY(0, 0, 0, 1)}`)
    // 赤の一覧は、今までどおり、標準エラーに
    expect(r.stderr).toContain("operations with no call site (1):")
  })

  it("赤が消えると resolved（0）。画面を足すと、呼び出し箇所なしが、名前のあるバウンダリに置き換わる", () => {
    const p = product()
    p.write("Cancel.tsx", "trigger(R.shop.order.alternatives.ユーザは取り消す())\n")
    const r = cli(["check", ...p.args])
    expect(r.code).toBe(0)
    expect(r.stdout).toBe(
      TREE("order", "[resolved]: operation with no call site: alternatives/ユーザは取り消す") +
        SUMMARY(1, 0, 0, 0) +
        HINT
    )
  })

  it("線の増減は deviated（0）", () => {
    const p = product()
    deviate(p)
    const r = cli(["check", ...p.args])
    expect(r.code).toBe(0)
    expect(r.stdout).toBe(
      TREE("order", "[deviated]: edge added: 在庫が無い場合_システムは断る → システムは出す") +
        SUMMARY(0, 1, 0, 0) +
        HINT
    )
    // 線が減っても
    expect(cli(["update", ...p.args]).code).toBe(0)
    p.writeScenes(ORDER)
    expect(cli(["check", ...p.args]).stdout).toContain(
      "[deviated]: edge removed: 在庫が無い場合_システムは断る → システムは出す\n"
    )
  })

  it("新しい赤は regressed（1）: 画面から呼ばれなくなった操作、入る線の無くなったシーン", () => {
    const p = product()
    p.write("Order.tsx", "\n")
    const uncalled = cli(["check", ...p.args])
    expect(uncalled.code).toBe(1)
    expect(uncalled.stdout).toBe(
      TREE("order", "[regressed]: operation with no call site: basics/ユーザは押す") +
        SUMMARY(0, 0, 1, 0)
    )
    p.write("Order.tsx", "trigger(R.shop.order.basics.ユーザは押す())\n")
    // 定義とコードの両方から、断るへの分岐を消す
    p.writeScenes(ORDER.replace("     * @next 在庫が無い場合_システムは断る\n", ""))
    p.write(
      "order.behavior.ts",
      BEHAVIOR.replace(
        ": scenario.just(scenario.alternatives.在庫が無い場合_システムは断る())",
        ": null"
      )
    )
    const unreached = cli(["check", ...p.args])
    expect(unreached.code).toBe(1)
    expect(unreached.stdout).toContain(
      "[regressed]: scene with no incoming edge: alternatives/在庫が無い場合_システムは断る\n"
    )
  })

  it("読めなかった式: 目次に無ければ regressed（1）。update --accept-regressed で目次に入れば unchanged。行の番号が変わっても unchanged。消えれば resolved", () => {
    const p = product()
    const helper = "export const toGoal = () => R.shop.order.goals.システムは出す()\n"
    p.write("helpers.ts", helper)
    const added = cli(["check", ...p.args])
    expect(added.code).toBe(1)
    // 端末の行の道は、流したフォルダ（process.cwd()）から見た道。目次の文は、目次のフォルダから見た道
    const line = `unread scene expression: goals/システムは出す — ${shownPath(join(p.d, "src", "helpers.ts"))} (no handler table)`
    expect(added.stdout).toBe(`${TREE("order", `[regressed]: ${line}`)}${SUMMARY(0, 0, 1, 0)}`)
    // 一覧は、今までどおり、標準エラーにも（行の番号つき）
    expect(added.stderr).toContain(
      `${join(p.d, "src", "helpers.ts")}:1: order: goals/システムは出す`
    )
    // 基準に入れる（目次の節「警告」。行の番号は書かない）。regressed なので、分かっていて通す
    expect(cli(["update", ...p.args, "--accept-regressed"]).code).toBe(0)
    const toc = readFileSync(join(p.out, "README.md"), "utf8")
    expect(toc).toContain(
      "## 警告（1）\n\n- **読めなかった式**: order: goals/システムは出す — [../src/helpers.ts](../src/helpers.ts)（処理の表が無い）\n"
    )
    expect(cli(["check", ...p.args]).stdout).toBe(
      `${TREE("order", "[unchanged]")}${SUMMARY(0, 0, 0, 1)}`
    )
    p.write("helpers.ts", `\n\n${helper}`)
    const moved = cli(["check", ...p.args])
    expect(moved.code).toBe(0)
    expect(moved.stdout).toBe(`${TREE("order", "[unchanged]")}${SUMMARY(0, 0, 0, 1)}`)
    p.remove("helpers.ts")
    const gone = cli(["check", ...p.args])
    expect(gone.code).toBe(0)
    expect(gone.stdout).toBe(`${TREE("order", `[resolved]: ${line}`)}${SUMMARY(1, 0, 0, 0)}${HINT}`)
    // 作り直すと、節は消える
    expect(cli(["update", ...p.args]).code).toBe(0)
    expect(readFileSync(join(p.out, "README.md"), "utf8")).not.toContain("## 警告")
  })

  it("読めなかった式の、端末の行の道は、流したフォルダから見た道。目次の文（目次のフォルダから見た道）は変えない", () => {
    const p = product()
    // 目次を、流したフォルダより 2 つ深い所に置く
    const out = join(p.d, "diagrams", "shop")
    const args = ["order.ts", "--source", "src", "--out", join("diagrams", "shop")]
    const before = process.cwd()
    process.chdir(p.d)
    try {
      expect(cli(["visualize", ...args]).code).toBe(0)
      p.write("helpers.ts", "export const toGoal = () => R.shop.order.goals.システムは出す()\n")
      const line =
        "unread scene expression: goals/システムは出す — src/helpers.ts (no handler table)"
      const added = cli(["check", ...args])
      expect(added.code).toBe(1)
      expect(added.stdout).toBe(`${TREE("order", `[regressed]: ${line}`)}${SUMMARY(0, 0, 1, 0)}`)
      // 終わりの一覧と、同じ形の道
      expect(added.stderr).toContain("  src/helpers.ts:1: order: goals/システムは出す")
      const updated = cli(["update", ...args, "--accept-regressed"])
      expect(updated.code).toBe(0)
      expect(updated.stdout).toContain(`[regressed]: ${line}\n`)
      // 目次の文と、比べる鍵は、目次のフォルダから見た道のまま
      expect(readFileSync(join(out, "README.md"), "utf8")).toContain(
        "- **読めなかった式**: order: goals/システムは出す — [../../src/helpers.ts](../../src/helpers.ts)（処理の表が無い）\n"
      )
      expect(cli(["check", ...args]).stdout).toBe(
        `${TREE("order", "[unchanged]")}${SUMMARY(0, 0, 0, 1)}`
      )
      // 目次にだけある（消えた）ものも、流したフォルダから見た道で言う
      p.remove("helpers.ts")
      const gone = cli(["check", ...args])
      expect(gone.code).toBe(0)
      expect(gone.stdout).toBe(
        `${TREE("order", `[resolved]: ${line}`)}${SUMMARY(1, 0, 0, 0)}${HINT}`
      )
    } finally {
      process.chdir(before)
    }
  })

  it("読めなかった式の理由: 端末には英語の文、目次には今の日本語の文。日本語の理由の、今ある目次と照らして unchanged", () => {
    const p = product()
    p.write("helpers.ts", "export const toGoal = () => R.shop.order.goals.システムは出す()\n")
    const added = cli(["check", ...p.args])
    expect(added.code).toBe(1)
    expect(added.stdout).toContain("(no handler table)")
    expect(added.stdout).not.toContain("処理の表が無い")
    expect(cli(["update", ...p.args, "--accept-regressed"]).code).toBe(0)
    const tocPath = join(p.out, "README.md")
    const toc = readFileSync(tocPath, "utf8")
    // 目次の文（ファイル）は、日本語の理由のまま
    expect(toc).toContain(
      "- **読めなかった式**: order: goals/システムは出す — [../src/helpers.ts](../src/helpers.ts)（処理の表が無い）\n"
    )
    // 日本語の理由の目次を、そのまま基準にして照らす
    writeFileSync(tocPath, toc)
    const r = cli(["check", ...p.args])
    expect(r.code).toBe(0)
    expect(r.stdout).toBe(`${TREE("order", "[unchanged]")}${SUMMARY(0, 0, 0, 1)}`)
    expect(readFileSync(tocPath, "utf8")).toBe(toc)
  })

  it("リンクの無い、前の形の目次: 警告は unchanged。目次は違うと言うが、落とさない（--strict では 1）。update で新しい形", () => {
    const p = product()
    p.write("helpers.ts", "export const toGoal = () => R.shop.order.goals.システムは出す()\n")
    expect(cli(["update", ...p.args, "--accept-regressed"]).code).toBe(0)
    const tocPath = join(p.out, "README.md")
    const linked = readFileSync(tocPath, "utf8")
    const old = linked.replace("[../src/helpers.ts](../src/helpers.ts)", "../src/helpers.ts")
    expect(old).not.toBe(linked)
    writeFileSync(tocPath, old)
    const r = cli(["check", ...p.args])
    expect(r.code).toBe(0)
    expect(r.stdout).toBe(`${TREE("order", "[unchanged]")}${SUMMARY(0, 0, 0, 1)}`)
    expect(r.stderr).toContain(
      "the table of contents differs from the current diagrams (robustive update regenerates it)"
    )
    const strict = cli(["check", ...p.args, "--strict"])
    expect(strict.code).toBe(1)
    expect(strict.stderr).toContain(
      "[ERROR]: --strict: the table of contents differs from the current diagrams (or is missing)"
    )
    expect(cli(["update", ...p.args]).code).toBe(0)
    expect(readFileSync(tocPath, "utf8")).toBe(linked)
  })

  it("図の無いユースケースは deviated で 0", () => {
    const p = product()
    rmSync(p.out, { recursive: true })
    const r = cli(["check", ...p.args])
    expect(r.code).toBe(0)
    expect(r.stdout).toBe(
      `${TREE("order", "[deviated]: no diagram yet")}${SUMMARY(0, 1, 0, 0)}${HINT}`
    )
    expect(r.stderr).toContain("no table of contents")
  })

  it("色は、io.color のときだけ、ラベルの文字に付ける。既定（cli.ts）は、端末で、NO_COLOR が無いとき", () => {
    const p = product()
    expect(cli(["check", ...p.args]).stdout).not.toContain("\u001b[")
    expect(cli(["check", ...p.args], { color: true }).stdout).toBe(
      `${TREE("order", "\u001b[36m[unchanged]\u001b[0m")}\u001b[32m[resolved]\u001b[0m 0, \u001b[33m[deviated]\u001b[0m 0, \u001b[31m[regressed]\u001b[0m 0, \u001b[36m[unchanged]\u001b[0m 1\n`
    )
    expect(colorOf(true, {})).toBe(true)
    expect(colorOf(true, { NO_COLOR: "1" })).toBe(false)
    expect(colorOf(true, { NO_COLOR: "" })).toBe(true)
    expect(colorOf(false, {})).toBe(false)
    expect(colorOf(undefined, {})).toBe(false)
  })

  it("訊かない（端末でも。作り直すのは update。SPEC 8.5 節）。書き換えない", () => {
    const p = product()
    deviate(p)
    const svg = join(p.out, "order.robustive.svg")
    const before = readFileSync(svg, "utf8")
    const asked: string[] = []
    const r = cli(["check", ...p.args], { ask: (q) => (asked.push(q), "y") })
    expect(r.code).toBe(0)
    expect(asked).toEqual([])
    expect(r.stdout).not.toContain("[gen]:")
    expect(r.stdout).toContain(HINT)
    expect(readFileSync(svg, "utf8")).toBe(before)
  })

  describe("check --strict（SPEC 8.4 節）", () => {
    const STRICT =
      "[ERROR]: --strict: some results are not unchanged (resolved, deviated, regressed)\n"
    const STRICT_HINT =
      "[HINT]: run robustive update with the same arguments (without --strict), and commit the regenerated diagrams and table of contents\n"

    it("unchanged だけなら 0", () => {
      const p = product()
      const r = cli(["check", ...p.args, "--strict"])
      expect(r.code).toBe(0)
      expect(r.stdout).toBe(`${TREE("order", "[unchanged]")}${SUMMARY(0, 0, 0, 1)}`)
      expect(r.stderr).not.toContain("--strict")
    })

    it("resolved だけでも 1。理由の 1 行と、直し方を言う", () => {
      const p = product()
      p.write("Cancel.tsx", "trigger(R.shop.order.alternatives.ユーザは取り消す())\n")
      expect(cli(["check", ...p.args]).code).toBe(0)
      const r = cli(["check", "--strict", ...p.args])
      expect(r.code).toBe(1)
      expect(r.stdout).toContain("[resolved]: ")
      expect(r.stderr).toContain(STRICT + STRICT_HINT)
    })

    it("deviated だけでも 1", () => {
      const p = product()
      deviate(p)
      const r = cli(["check", ...p.args, "--strict"])
      expect(r.code).toBe(1)
      expect(r.stdout).toContain("[deviated]: ")
      expect(r.stderr).toContain(STRICT)
    })

    it("目次だけが違う・無いときも 1", () => {
      const p = product()
      const toc = join(p.out, "README.md")
      writeFileSync(toc, readFileSync(toc, "utf8").replace("order", "ordr"))
      const differs = cli(["check", ...p.args, "--strict"])
      expect(differs.stdout).toBe(`${TREE("order", "[unchanged]")}${SUMMARY(0, 0, 0, 1)}`)
      expect(differs.code).toBe(1)
      expect(differs.stderr).toContain(
        "[ERROR]: --strict: the table of contents differs from the current diagrams (or is missing)\n" +
          STRICT_HINT
      )
      // 引数なしなら、落とさない
      expect(cli(["check", ...p.args]).code).toBe(0)
      rmSync(toc)
      const missing = cli(["check", ...p.args, "--strict"])
      expect(missing.code).toBe(1)
      expect(missing.stderr).toContain("no table of contents")
    })

    it("作り直すかを訊かない", () => {
      const p = product()
      deviate(p)
      const asked: string[] = []
      const r = cli(["check", ...p.args, "--strict"], { ask: (q) => (asked.push(q), "y") })
      expect(r.code).toBe(1)
      expect(asked).toEqual([])
      expect(r.stdout).not.toContain("[gen]:")
    })

    it("設定のファイルと一緒に渡せる", () => {
      const p = product()
      const config = join(p.d, "robustive.config.ts")
      writeFileSync(
        config,
        `export default { usecases: ["order.ts"], source: ["src"], out: "diagrams" }\n`
      )
      const ok = cli(["check", "--config", config, "--strict"])
      expect(ok.code).toBe(0)
      expect(ok.stdout).toContain(TREE("order", "[unchanged]"))
      deviate(p)
      expect(cli(["check", "--strict", "--config", config]).code).toBe(1)
      expect(cli(["check", join(p.d, "order.ts"), "--config", config, "--strict"]).code).toBe(1)
    })

    it("visualize と update に --strict を渡すと、使い方の誤り（2）", () => {
      const p = product()
      for (const command of ["visualize", "update"]) {
        const r = cli([command, ...p.args, "--strict"])
        expect(r.code).toBe(2)
        expect(r.stderr).toContain("[ERROR]: --strict can be passed only to check")
      }
    })
  })

  describe("update も、何を変えたかを言う（SPEC 8.4 節、8.5 節）", () => {
    it("線を足して作り直すと、書き換える前に deviated の行を言い、そのあとに作った: の行。符号は 0。作り直したあとの check は unchanged", () => {
      const p = product()
      deviate(p)
      const r = cli(["update", ...p.args])
      expect(r.code).toBe(0)
      const svg = join(p.out, "order.robustive.svg")
      const toc = join(p.out, "README.md")
      expect(r.stdout).toBe(
        TREE("order", "[deviated]: edge added: 在庫が無い場合_システムは断る → システムは出す") +
          SUMMARY(0, 1, 0, 0) +
          `[gen]: ${svg}\n`
      )
      // 目次は、中身が同じなので、書かない（作成の値も、試験では同じ）
      expect(r.stdout).not.toContain(toc)
      // 直し方と、訊くことは無い
      expect(r.stdout).not.toContain("[INFO]")
      const after = cli(["check", ...p.args, "--strict"])
      expect(after.code).toBe(0)
      expect(after.stdout).toBe(`${TREE("order", "[unchanged]")}${SUMMARY(0, 0, 0, 1)}`)
    })

    it("変わらなければ unchanged だけ（書かないので、作った: も無い）。色は、check と同じ", () => {
      const p = product()
      expect(cli(["update", ...p.args]).stdout).toBe(
        `${TREE("order", "[unchanged]")}${SUMMARY(0, 0, 0, 1)}`
      )
      expect(cli(["update", ...p.args], { color: true }).stdout).toContain(
        "\u001b[36m[unchanged]\u001b[0m\n"
      )
    })

    it("update で初めて作ると deviated（図が無い）。visualize は、比べの文を出さず、[gen] の木で言う", () => {
      const p = product()
      rmSync(p.out, { recursive: true })
      const r = cli(["update", ...p.args])
      expect(r.code).toBe(0)
      expect(r.stdout).toContain(
        `${TREE("order", "[deviated]: no diagram yet")}${SUMMARY(0, 1, 0, 0)}`
      )
      const q = product()
      rmSync(q.out, { recursive: true })
      const v = cli(["visualize", ...q.args])
      expect(v.code).toBe(0)
      expect(v.stdout).toBe(
        `  └─ order\n        [gen]: ${join(q.out, "order.robustive.svg")}\n\n[gen] 1, [exists] 0\n[gen]: ${join(q.out, "README.md")}\n`
      )
      expect(v.stdout).not.toContain("deviated")
    })

    it("--relayout で位置だけ変わっても unchanged", () => {
      const p = product()
      const svg = join(p.out, "order.robustive.svg")
      expect(cli(["move", svg, "control:basics/システムは確かめる", "9,9"]).code).toBe(0)
      const moved = readFileSync(svg, "utf8")
      const r = cli(["update", ...p.args, "--relayout"])
      expect(r.code).toBe(0)
      expect(readFileSync(svg, "utf8")).not.toBe(moved)
      expect(r.stdout).toContain(`${TREE("order", "[unchanged]")}${SUMMARY(0, 0, 0, 1)}`)
    })

    it("読めなかった式が増えると regressed と言う。--accept-regressed なら、符号は 0（目次に入る）", () => {
      const p = product()
      p.write("helpers.ts", "export const toGoal = () => R.shop.order.goals.システムは出す()\n")
      const r = cli(["update", ...p.args, "--accept-regressed"])
      expect(r.code).toBe(0)
      expect(r.stdout).toContain(
        `  └─ order\n        [regressed]: unread scene expression: goals/システムは出す — ${shownPath(join(p.d, "src", "helpers.ts"))} (no handler table)\n`
      )
      expect(cli(["check", ...p.args]).stdout).toBe(
        `${TREE("order", "[unchanged]")}${SUMMARY(0, 0, 0, 1)}`
      )
    })
  })
})

describe("update は、作り直したユースケースの、もう作らない図を消す（SPEC 8.4 節）", () => {
  const d = mkdtempSync(join(tmpdir(), "robustive-prune-"))
  afterAll(() => rmSync(d, { recursive: true, force: true }))
  const scenes = (name: string) =>
    `export const ${name}Scenes = { basics: { ユーザは押す: empty, システムは入れる: empty }, alternatives: empty, goals: empty } satisfies Scenes\n`
  const io = { stdout: () => undefined, stderr: () => undefined }

  it("分けた図の残りを消し、`消した:` と言う。名前が前から重なる、別のユースケースの図は消さない", () => {
    const signIn = join(d, "signIn.ts")
    const google = join(d, "signInWithGoogle.ts")
    writeFileSync(signIn, scenes("SignIn"))
    writeFileSync(google, scenes("SignInWithGoogle"))
    const out = join(d, "diagrams")
    expect(run(["visualize", signIn, google, "--out", out], io)).toBe(0)
    // 前の分け方の図（分けた図の名前）が、残っているとする。中身は signIn のもの
    const stale = join(out, "signIn.ユーザは押す.robustive.svg")
    writeFileSync(stale, readFileSync(join(out, "signIn.robustive.svg"), "utf8"))
    // 名前は signIn. で始まるが、中身は別のユースケースの図
    const other = join(out, "signIn.other.robustive.svg")
    writeFileSync(other, readFileSync(join(out, "signInWithGoogle.robustive.svg"), "utf8"))
    const stdout: string[] = []
    expect(run(["update", signIn, "--out", out], { ...io, stdout: (t) => stdout.push(t) })).toBe(0)
    expect(stdout).toContain(`[delete]: ${stale}\n`)
    expect(existsSync(stale)).toBe(false)
    expect(existsSync(other)).toBe(true)
    expect(readdirSync(out).sort()).toEqual([
      "README.md",
      "signIn.other.robustive.svg",
      "signIn.robustive.svg",
      "signInWithGoogle.robustive.svg"
    ])
  })

  it("定義の無くなったユースケースの図は消さない（check は deviated と言う）", () => {
    const signIn = join(d, "signIn.ts")
    const out = join(d, "gone")
    const google = join(d, "signInWithGoogle.ts")
    expect(run(["visualize", signIn, google, "--out", out], io)).toBe(0)
    expect(run(["update", signIn, "--out", out], io)).toBe(0)
    expect(existsSync(join(out, "signInWithGoogle.robustive.svg"))).toBe(true)
    const stdout: string[] = []
    expect(run(["check", signIn, "--out", out], { ...io, stdout: (t) => stdout.push(t) })).toBe(0)
    expect(stdout.join("")).toBe(
      [
        "  ├─ signIn",
        "  │     [unchanged]",
        "  └─ signInWithGoogle",
        "        [deviated]: diagram remains for a use case with no definition: signInWithGoogle.robustive.svg",
        "",
        "[resolved] 0, [deviated] 1, [regressed] 0, [unchanged] 1",
        '[INFO]: Run "robustive update" with the same arguments to regenerate the diagrams',
        ""
      ].join("\n")
    )
  })
})
