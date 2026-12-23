import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, relative } from "node:path"
import { afterAll, describe, expect, it, vi } from "vitest"
import { REGENERATE_QUESTION, run, type Io } from "../src/command.js"
import type { DiagramData } from "../src/core/index.js"

/**
 * 作り直した図に、重なりが残る（update が書かない）ことにするユースケース（null なら、本物の見方のまま）。
 * 位置の引き継ぎは、重なりを残さないように置くので、本物の入力では、この場合を作れない
 */
const forced = vi.hoisted(() => ({ overlap: null as string | null }))
vi.mock("../src/core/index.js", async (importOriginal) => {
  const real = await importOriginal<typeof import("../src/core/index.js")>()
  return {
    ...real,
    overlapErrorsOf: (data: DiagramData): string[] =>
      data.usecase === forced.overlap
        ? ["overlaps (1): actor:ユーザ and label:actor:ユーザ->boundary:Order"]
        : real.overlapErrorsOf(data)
  }
})

// visualize、update、check の役目（SPEC 8.5 節）

const root = mkdtempSync(join(tmpdir(), "robustive-update-"))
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
  alternatives: { 在庫が無い場合_システムは断る: empty },
  goals: { システムは出す: empty }
} satisfies Scenes
export type OrderScenes = typeof OrderScenes
`
const ORDER_BEHAVIOR = `const { basics: B } = R.shop.order.keys
export const behavior = {
  [B.ユーザは押す]: () => scenario.just(scenario.basics.システムは確かめる()),
  [B.システムは確かめる]: () =>
    ok
      ? scenario.just(scenario.goals.システムは出す())
      : scenario.just(scenario.alternatives.在庫が無い場合_システムは断る())
}
`
const CART = `import { empty, withValues, type Scenes } from "@robustive/robustive-ts"
export const CartScenes = {
  basics: {
    ユーザは入れる: empty,
    /** @next システムは数を出す */
    システムは入れる: empty
  },
  alternatives: empty,
  goals: { システムは数を出す: empty }
} satisfies Scenes
export type CartScenes = typeof CartScenes
`
const CART_BEHAVIOR = `const { basics: B } = R.shop.cart.keys
export const behavior = {
  [B.ユーザは入れる]: () => scenario.just(scenario.basics.システムは入れる()),
  [B.システムは入れる]: () => scenario.just(scenario.goals.システムは数を出す())
}
`
const ORDER_SCREEN = "trigger(R.shop.order.basics.ユーザは押す())\n"
const CART_SCREEN = "trigger(R.shop.cart.basics.ユーザは入れる())\n"
const UNREAD = "export const toGoal = () => R.shop.order.goals.システムは出す()\n"

function cli(argv: string[], extra: Partial<Io> = {}) {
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

const asker = (answer: string | null) => {
  const asked: string[] = []
  return { asked, ask: (q: string) => (asked.push(q), answer) }
}

/**
 * 見本のプロダクト（order と cart の 2 つのシナリオ。カートの画面は、まだ無い: 赤）。設定のファイルも置く。
 * made なら、visualize で、図を作っておく
 */
function product(made = true) {
  const d = join(root, `p${++n}`)
  mkdirSync(join(d, "uc"), { recursive: true })
  mkdirSync(join(d, "src"), { recursive: true })
  writeFileSync(join(d, "uc", "order.ts"), ORDER)
  writeFileSync(join(d, "uc", "cart.ts"), CART)
  writeFileSync(join(d, "src", "order.behavior.ts"), ORDER_BEHAVIOR)
  writeFileSync(join(d, "src", "cart.behavior.ts"), CART_BEHAVIOR)
  writeFileSync(join(d, "src", "Order.tsx"), ORDER_SCREEN)
  const config = join(d, "robustive.config.ts")
  writeFileSync(config, `export default { usecases: "uc", source: ["src"], out: "diagrams" }\n`)
  const out = join(d, "diagrams")
  const order = join(d, "uc", "order.ts")
  const cart = join(d, "uc", "cart.ts")
  /** 設定を使わない、引数だけの形（両方のシナリオ） */
  const args = [order, cart, "--source", join(d, "src"), "--out", out]
  if (made) expect(cli(["visualize", ...args]).code).toBe(0)
  return {
    d,
    out,
    order,
    cart,
    args,
    config: ["--config", config],
    svg: (name: string) => join(out, `${name}.robustive.svg`),
    read: (name: string) => readFileSync(join(out, `${name}.robustive.svg`), "utf8"),
    toc: () => readFileSync(join(out, "README.md"), "utf8"),
    write: (f: string, text: string) => writeFileSync(join(d, "src", f), text),
    remove: (f: string) => rmSync(join(d, "src", f))
  }
}

describe("visualize: 図の無いシナリオの図だけを作る（SPEC 8.5 節）", () => {
  it("名指しして、図がもうあれば、断る（1）。何も書かない。update を使うように言う", () => {
    const p = product()
    p.write("Cart.tsx", CART_SCREEN)
    const before = [p.read("order"), p.read("cart"), p.toc()]
    const r = cli(["visualize", ...p.args])
    expect(r.code).toBe(1)
    expect(r.stderr).toContain(
      `[ERROR]: ${p.order}: the diagram of order already exists (${p.svg("order")}); use robustive update to regenerate it\n`
    )
    expect(r.stderr).toContain(`[ERROR]: ${p.cart}: the diagram of cart already exists`)
    expect(r.stdout).toBe("")
    expect([p.read("order"), p.read("cart"), p.toc()]).toEqual(before)
    // 設定があって、Scenes のファイルを渡すのも、名指し
    const one = cli(["visualize", p.cart, ...p.config])
    expect(one.code).toBe(1)
    expect(one.stderr).toContain("the diagram of cart already exists")
    // 1 つでも、もうあれば、無いほうも作らない
    rmSync(p.svg("cart"))
    expect(cli(["visualize", ...p.args]).code).toBe(1)
    expect(existsSync(p.svg("cart"))).toBe(false)
  })

  it("名指ししない（設定の全部）ときは、無いものだけを作り（0）、もうあるものは [exists] で言って飛ばす", () => {
    const p = product()
    rmSync(p.svg("cart"))
    // order は、定義から作るものと違うが、もうあるので、書き換えない
    p.write("Order.tsx", "\n")
    const order = p.read("order")
    const r = cli(["visualize", ...p.config])
    expect(r.code).toBe(0)
    // 道は、設定のファイルのあるフォルダから見たものを、流したフォルダから見たものに直したもの。ドメインが無いので、
    // 木の 1 段め（ドメイン）は無い。作った図の、比べの文（deviated、図が無い）は出さない
    const out = relative(process.cwd(), p.out)
    expect(r.stdout).toBe(
      [
        "  ├─ cart",
        `  │     [gen]: ${join(out, "cart.robustive.svg")}`,
        "  └─ order",
        `        [exists]: ${join(out, "order.robustive.svg")}`,
        "",
        "[gen] 1, [exists] 1",
        '[INFO]: Scenarios that already have diagrams were left as they are (run "robustive update" to regenerate them)',
        ""
      ].join("\n")
    )
    expect(r.stdout).not.toContain("deviated")
    expect(p.read("order")).toBe(order)
    // 全部あれば、飛ばすだけ。何も書かない
    const toc = p.toc()
    const again = cli(["visualize", ...p.config])
    expect(again.code).toBe(0)
    expect(again.stdout).toBe(
      [
        "  ├─ cart",
        `  │     [exists]: ${join(out, "cart.robustive.svg")}`,
        "  └─ order",
        `        [exists]: ${join(out, "order.robustive.svg")}`,
        "",
        "[gen] 0, [exists] 2",
        '[INFO]: Scenarios that already have diagrams were left as they are (run "robustive update" to regenerate them)',
        ""
      ].join("\n")
    )
    expect(p.toc()).toBe(toc)
  })

  it("色: io.color なら、ラベルに scaffold と同じ色を付け、道をリンクにする", () => {
    const p = product(false)
    const r = cli(["visualize", ...p.args], { color: true })
    expect(r.code).toBe(0)
    expect(r.stdout).toContain("\u001b[32m[gen]\u001b[0m: \u001b]8;;file://")
    expect(r.stdout).toContain("\u001b[32m[gen]\u001b[0m 2, \u001b[90m[exists]\u001b[0m 0\n")
  })

  it("名前が前から重なる、別のシナリオの図とは、取り違えない", () => {
    const d = join(root, `prefix${++n}`)
    mkdirSync(d, { recursive: true })
    const scenes = (name: string) =>
      `export const ${name}Scenes = { basics: { ユーザは押す: empty, システムは入れる: empty }, alternatives: empty, goals: empty } satisfies Scenes\n`
    const signIn = join(d, "signIn.ts")
    const google = join(d, "signInWithGoogle.ts")
    writeFileSync(signIn, scenes("SignIn"))
    writeFileSync(google, scenes("SignInWithGoogle"))
    const out = join(d, "out")
    expect(cli(["visualize", google, "--out", out]).code).toBe(0)
    // signIn. で始まる名前でも、中身が別のシナリオの図は、signIn の図でない
    writeFileSync(
      join(out, "signIn.other.robustive.svg"),
      readFileSync(join(out, "signInWithGoogle.robustive.svg"), "utf8")
    )
    const r = cli(["visualize", signIn, "--out", out])
    expect(r.code).toBe(0)
    expect(r.stdout).toContain(`[gen]: ${join(out, "signIn.robustive.svg")}\n`)
    expect(r.stdout).toContain("[gen] 1, [exists] 0\n")
    expect(cli(["visualize", signIn, "--out", out]).code).toBe(1)
  })

  it("--relayout、--accept-regressed、--strict は、使い方の誤り（2）", () => {
    const p = product(false)
    const relayout = cli(["visualize", ...p.args, "--relayout"])
    expect(relayout.code).toBe(2)
    expect(relayout.stderr).toContain(
      "[ERROR]: --relayout cannot be passed to visualize (to lay out existing diagrams again, use robustive update --relayout)"
    )
    expect(cli(["visualize", ...p.args, "--accept-regressed"]).code).toBe(2)
    expect(cli(["visualize", ...p.config, "--relayout"]).code).toBe(2)
    expect(existsSync(p.out)).toBe(false)
  })
})

describe("update: 比べてから、作り直す（SPEC 8.5 節）", () => {
  it("端末でなければ（ask が無ければ）、訊かずに書く。ログは、書く前に出し、そのあとに作った: の行", () => {
    const p = product()
    p.write("Cart.tsx", CART_SCREEN)
    const r = cli(["update", ...p.args])
    expect(r.code).toBe(0)
    expect(r.stdout).toBe(
      [
        "  ├─ cart",
        "  │     [resolved]: operation with no call site: basics/ユーザは入れる",
        "  └─ order",
        "        [unchanged]",
        "",
        "[resolved] 1, [deviated] 0, [regressed] 0, [unchanged] 1",
        `[gen]: ${p.svg("cart")}`,
        `[gen]: ${join(p.out, "README.md")}`,
        ""
      ].join("\n")
    )
    expect(cli(["check", ...p.args, "--strict"]).code).toBe(0)
  })

  it("端末では、書き換える前に訊く。Y か Enter なら書く。n なら書かずに 0", () => {
    for (const answer of ["Y", "", "y", "yes"]) {
      const p = product()
      p.write("Cart.tsx", CART_SCREEN)
      const a = asker(answer)
      const r = cli(["update", ...p.args], { ask: a.ask })
      expect(a.asked).toEqual([REGENERATE_QUESTION])
      expect(REGENERATE_QUESTION).toBe("Regenerate the diagrams? [Y/n] ")
      expect(r.code).toBe(0)
      expect(r.stdout).toContain(`[gen]: ${p.svg("cart")}`)
      expect(cli(["check", ...p.args, "--strict"]).code).toBe(0)
    }
    for (const answer of ["n", "no", null]) {
      const p = product()
      p.write("Cart.tsx", CART_SCREEN)
      const before = [p.read("cart"), p.toc()]
      const a = asker(answer)
      const r = cli(["update", ...p.args], { ask: a.ask })
      expect(a.asked).toHaveLength(1)
      expect(r.code).toBe(0)
      // ログは出すが、書かない
      expect(r.stdout).toContain("  ├─ cart\n  │     [resolved]: ")
      expect(r.stdout).not.toContain("[gen]:")
      expect([p.read("cart"), p.toc()]).toEqual(before)
    }
  })

  it("書き換えるものが無ければ、訊かない（書かない）", () => {
    const p = product()
    const a = asker("y")
    const r = cli(["update", ...p.args], { ask: a.ask })
    expect(r.code).toBe(0)
    expect(a.asked).toEqual([])
    expect(r.stdout).toBe(
      "  ├─ cart\n  │     [unchanged]\n  └─ order\n        [unchanged]\n\n" +
        "[resolved] 0, [deviated] 0, [regressed] 0, [unchanged] 2\n"
    )
    // 目次だけが違えば、訊いて、書く
    writeFileSync(join(p.out, "README.md"), p.toc().replace("## 誤り", "## 誤 り"))
    const toc = cli(["update", ...p.args], { ask: a.ask })
    expect(a.asked).toEqual([REGENERATE_QUESTION])
    expect(toc.stdout).toContain(`[gen]: ${join(p.out, "README.md")}\n`)
    expect(cli(["check", ...p.args, "--strict"]).code).toBe(0)
  })

  it("regressed のシナリオだけを書き換えず、1。ほかは書く。理由と直し方を、標準エラーに言う", () => {
    const p = product()
    const order = p.read("order")
    p.write("Order.tsx", "\n") // order: 画面から呼ばれなくなった（新しい赤）
    p.write("Cart.tsx", CART_SCREEN) // cart: 赤が消えた
    const a = asker("y")
    const r = cli(["update", ...p.args], { ask: a.ask })
    expect(r.code).toBe(1)
    expect(a.asked).toEqual([REGENERATE_QUESTION])
    expect(r.stdout).toContain(
      "  └─ order\n        [regressed]: operation with no call site: basics/ユーザは押す\n"
    )
    expect(r.stdout).toContain(`[gen]: ${p.svg("cart")}\n`)
    expect(r.stdout).not.toContain(`[gen]: ${p.svg("order")}`)
    expect(p.read("order")).toBe(order)
    expect(r.stderr).toContain(
      "[ERROR]: regressed scenarios were not written: order\n" +
        "[HINT]: fix the implementation; to pass them knowingly, run with --accept-regressed\n"
    )
    // 止めた分は、基準のまま（check は、regressed を言い続ける）
    const c = cli(["check", ...p.args])
    expect(c.code).toBe(1)
    expect(c.stdout).toContain("  └─ order\n        [regressed]: ")
    expect(c.stdout).toContain("  ├─ cart\n  │     [unchanged]\n")
    // regressed だけで、書き換えるものが無ければ、訊かずに 1
    const b = asker("y")
    const only = cli(["update", ...p.args], { ask: b.ask })
    expect(only.code).toBe(1)
    expect(b.asked).toEqual([])
    expect(only.stdout).not.toContain("[gen]:")
  })

  it("--accept-regressed なら、regressed のシナリオも書いて、0。ログには regressed の行が残る", () => {
    const p = product()
    const order = p.read("order")
    p.write("Order.tsx", "\n")
    const r = cli(["update", ...p.args, "--accept-regressed"])
    expect(r.code).toBe(0)
    expect(r.stdout).toContain("  └─ order\n        [regressed]: ")
    expect(r.stdout).toContain(`[gen]: ${p.svg("order")}\n`)
    expect(p.read("order")).not.toBe(order)
    expect(r.stderr).not.toContain("were not written")
    expect(cli(["check", ...p.args, "--strict"]).code).toBe(0)
    // 設定のファイルと一緒にも渡せる
    p.write("Order.tsx", ORDER_SCREEN)
    // 定義とコードの両方から、断るへの分岐を消す（断るが、入る線の無いシーンになる）
    p.remove("order.behavior.ts")
    writeFileSync(p.order, ORDER.replace("     * @next 在庫が無い場合_システムは断る\n", ""))
    expect(cli(["update", ...p.config]).code).toBe(1)
    expect(cli(["update", "--accept-regressed", ...p.config]).code).toBe(0)
  })

  it("図の無いシナリオも作る（deviated、図が無い）", () => {
    const p = product(false)
    const r = cli(["update", ...p.args])
    expect(r.code).toBe(0)
    expect(r.stdout).toContain("  ├─ cart\n  │     [deviated]: no diagram yet\n")
    expect(r.stdout).toContain(`[gen]: ${p.svg("cart")}\n`)
    expect(r.stdout).toContain(`[gen]: ${p.svg("order")}\n`)
    // 1 つだけ無いときも
    rmSync(p.svg("order"))
    const one = cli(["update", ...p.config])
    expect(one.code).toBe(0)
    expect(one.stdout).toMatch(/^\[gen\]: \S*diagrams\/order\.robustive\.svg$/m)
    expect(one.stdout).not.toMatch(/cart\.robustive\.svg/)
  })

  it("位置は引き継ぐ。--relayout なら、中身が unchanged でも、置き直して書く", () => {
    const p = product()
    const fresh = p.read("order")
    expect(cli(["move", p.svg("order"), "control:basics/システムは確かめる", "9,9"]).code).toBe(0)
    const moved = p.read("order")
    const kept = cli(["update", ...p.args])
    expect(kept.stdout).toContain("  └─ order\n        [unchanged]\n")
    expect(kept.stdout).not.toContain("[gen]:")
    expect(p.read("order")).toBe(moved)
    const relayout = cli(["update", ...p.args, "--relayout"])
    expect(relayout.code).toBe(0)
    expect(relayout.stdout).toContain("  └─ order\n        [unchanged]\n")
    expect(relayout.stdout).toContain(`[gen]: ${p.svg("order")}\n`)
    expect(p.read("order")).toBe(fresh)
  })

  it("中身が unchanged でも、ファイルの文が違えば、書く", () => {
    const p = product()
    const fresh = p.read("order")
    // 絵の文だけを変える（データの行は、そのまま）
    writeFileSync(p.svg("order"), fresh.replace("<svg ", '<svg data-old="1" '))
    const r = cli(["update", ...p.args])
    expect(r.stdout).toContain("  └─ order\n        [unchanged]\n")
    expect(r.stdout).toContain(`[gen]: ${p.svg("order")}\n`)
    expect(p.read("order")).toBe(fresh)
  })

  it("目次の警告の節: 書き換えなかった regressed のシナリオの分は、今の目次のまま", () => {
    const p = product()
    // 読めなかった式を、分かっていて、基準に入れる
    p.write("helpers.ts", UNREAD)
    expect(cli(["update", ...p.args, "--accept-regressed"]).code).toBe(0)
    const warning =
      "## 警告（1）\n\n- **読めなかった式**: order: goals/システムは出す — [../src/helpers.ts](../src/helpers.ts)（処理の表が無い）\n"
    expect(p.toc()).toContain(warning)
    // order は、警告が消える（resolved）が、新しい赤も出る（regressed）。cart は、赤が消える
    p.remove("helpers.ts")
    p.write("Order.tsx", "\n")
    p.write("Cart.tsx", CART_SCREEN)
    const r = cli(["update", ...p.args])
    expect(r.code).toBe(1)
    expect(r.stdout).toContain(`[gen]: ${p.svg("cart")}\n`)
    // order の分の警告は、止めたので、今の目次のまま
    expect(p.toc()).toContain(warning)
    // 通せば、消える
    expect(cli(["update", ...p.args, "--accept-regressed"]).code).toBe(0)
    expect(p.toc()).not.toContain("## 警告")
  })

  it("もう作らない図を消すのは、書き換えたシナリオの分だけ", () => {
    const p = product()
    // 前の分け方の図が、残っているとする（中身は、そのシナリオのもの）
    const staleOrder = join(p.out, "order.ユーザは押す.robustive.svg")
    const staleCart = join(p.out, "cart.ユーザは入れる.robustive.svg")
    writeFileSync(staleOrder, p.read("order"))
    writeFileSync(staleCart, p.read("cart"))
    p.write("Order.tsx", "\n") // order は regressed で止める
    const r = cli(["update", ...p.args])
    expect(r.code).toBe(1)
    expect(r.stdout).toContain(`[delete]: ${staleCart}\n`)
    expect(existsSync(staleCart)).toBe(false)
    expect(existsSync(staleOrder)).toBe(true)
    expect(cli(["update", ...p.args, "--accept-regressed"]).stdout).toContain(
      `[delete]: ${staleOrder}\n`
    )
    expect(existsSync(staleOrder)).toBe(false)
  })
})

describe("update: 重なりが残る図は、書かない（SPEC 6.3 節）", () => {
  it("作り直した結果に重なりが残る図は、書かずに、誤りと直し方を言って 1。ほかの図は書く", () => {
    const p = product()
    const order = p.read("order")
    const cart = p.read("cart")
    p.write("Cart.tsx", CART_SCREEN) // cart: 赤が消えて、書き換わる
    writeFileSync(p.svg("order"), order.replace("<svg ", '<svg data-old="1" ')) // order も、書き換えるはず
    forced.overlap = "order"
    try {
      const r = cli(["update", ...p.args])
      expect(r.code).toBe(1)
      expect(r.stderr).toContain(
        `[ERROR]: ${p.svg("order")}: the regenerated diagram still has overlaps, so it was not written: overlaps (1): actor:ユーザ and label:actor:ユーザ->boundary:Order\n` +
          "[HINT]: lay it out again with --relayout (positions fixed by hand are lost), or move symbols with robustive move and run robustive update again\n"
      )
      expect(r.stdout).not.toContain(`[gen]: ${p.svg("order")}`)
      expect(p.read("order")).toBe(order.replace("<svg ", '<svg data-old="1" '))
      expect(r.stdout).toContain(`[gen]: ${p.svg("cart")}\n`)
      expect(p.read("cart")).not.toBe(cart)
      // 書くものが、重なりの残る図だけなら、訊かずに 1
      const a = asker("y")
      const only = cli(["update", ...p.args], { ask: a.ask })
      expect(only.code).toBe(1)
      expect(a.asked).toEqual([])
      expect(only.stdout).not.toContain("[gen]:")
    } finally {
      forced.overlap = null
    }
    // 重なりが無ければ、書く
    const r = cli(["update", ...p.args])
    expect(r.code).toBe(0)
    expect(r.stdout).toContain(`[gen]: ${p.svg("order")}\n`)
  })
})

describe("check は、訊かず、直し方に update を言う（SPEC 8.4 節、8.5 節）", () => {
  it("端末でも訊かない。書き換えない", () => {
    const p = product()
    p.write("Cart.tsx", CART_SCREEN)
    const before = p.read("cart")
    const a = asker("y")
    const r = cli(["check", ...p.args], { ask: a.ask })
    expect(r.code).toBe(0)
    expect(a.asked).toEqual([])
    expect(r.stdout).toContain(
      '[INFO]: Run "robustive update" with the same arguments to regenerate the diagrams\n'
    )
    expect(p.read("cart")).toBe(before)
  })

  it("--relayout と --accept-regressed は、使い方の誤り（2）", () => {
    const p = product()
    expect(cli(["check", ...p.args, "--relayout"]).code).toBe(2)
    expect(cli(["check", ...p.args, "--accept-regressed"]).code).toBe(2)
    expect(cli(["check", ...p.config, "--relayout"]).code).toBe(2)
  })
})
