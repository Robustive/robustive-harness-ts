import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import type { Course } from "../src/core/model.js"
import { readCode } from "../src/read/code.js"
import { readTypeEntities } from "../src/read/entities.js"
import { loadProject } from "../src/read/project.js"
import { readScenesFile, parseScenesSource } from "../src/read/scenes.js"
import { collectSourceFiles, vueScript } from "../src/read/source.js"
import { ROOT } from "./helpers.js"

const APP = join(ROOT, "examples", "app")
const SIGN_IN = join(APP, "src/domain/usecases/account/signIn.ts")
const PLACE_ORDER = join(APP, "src/domain/usecases/shop/placeOrder.ts")
const usecases = [...readScenesFile(SIGN_IN).usecases, ...readScenesFile(PLACE_ORDER).usecases]
const OPTIONS = { trigger: "trigger", navigate: "navigateTo", views: "Views", project: null }

describe("collectSourceFiles と vueScript", () => {
  it(".ts、.tsx、.vue を、パスの順で集める。試験のファイルと .d.ts は除く", () => {
    const files = collectSourceFiles([join(APP, "src")]).map((f) => f.slice(APP.length + 1))
    expect(files).toContain("src/screens/SignIn.vue")
    expect(files).toContain("src/screens/CartPage.tsx")
    expect(files).toContain("src/frontend/startup.ts")
    expect(files).not.toContain("src/screens/CartPage.spec.ts")
    expect([...files].sort()).toEqual(files)
  })

  it(".vue は、<script> の中だけを残し、行の番号を保つ", () => {
    const src =
      '<template>\n  <p>x</p>\n</template>\n<script setup lang="ts">\nconst a = 1\n</script>\n'
    const { text } = vueScript(src)
    expect(text.length).toBe(src.length)
    expect(text.split("\n")[4]).toBe("const a = 1")
    expect(text).not.toContain("template")
  })
})

describe("readCode（見本のアプリ、--project なし）", () => {
  const { facts, warnings } = readCode(collectSourceFiles([join(APP, "src")]), usecases, OPTIONS)
  const placeOrder = facts.get("placeOrder")!
  const signIn = facts.get("signIn")!

  it("処理の表から、つながりを読む。同じファイルの関数（循環、処理の値の名前、引数で渡す関数を含む）の中も、たどる", () => {
    expect(placeOrder.transitions).toEqual([
      { from: "ユーザは注文ボタンを押す", to: "システムは在庫を確かめる" },
      { from: "システムは在庫を確かめる", to: "在庫がない場合_システムは入荷待ちを案内する" },
      { from: "システムは在庫を確かめる", to: "在庫がある場合_システムは注文を確定する" },
      { from: "在庫がある場合_システムは注文を確定する", to: "システムは注文の完了を表示する" },
      { from: "ユーザは入荷の知らせを申し込む", to: "システムは入荷の知らせを登録する" },
      // `[A.X]: port.quiet ? registered : () => registered()`（処理の値が、関数の名前そのもの）
      {
        from: "システムは入荷の知らせを登録する",
        to: "システムは入荷待ちを受け付けたことを表示する"
      },
      // `settle(port.cancel(""), cancelled)`（関数を、引数として渡す）
      { from: "システムは注文を取り消す", to: "システムは注文の取り消しを表示する" }
    ])
    expect(signIn.transitions).toHaveLength(6)
  })

  it("始める呼び出しを、別名、オブジェクトの値の別名、包む関数、シーンを返す手元の関数、.vue を含めて読む。試験のファイルとほかのユースケースは、飛ばす", () => {
    expect(placeOrder.triggers).toEqual([
      { scene: "ユーザは入荷の知らせを申し込む", boundary: "StockNotice", screen: true },
      { scene: "ユーザは注文ボタンを押す", boundary: "CartPage", screen: true }
    ])
    // 画面でない所（startup.ts）の始める呼び出しは、screen: false。--project が無ければ、部品のファイルの名前のまま
    expect(signIn.triggers).toEqual([
      { scene: "ユーザはサインインボタンを押す", boundary: "SignInForm", screen: true },
      { scene: "ユーザは保存した資格で入り直す", boundary: "startup", screen: false }
    ])
  })

  it("goals の移る先は、検査器が無ければ、引数の文字。呼ばない goals は無い", () => {
    expect(signIn.navigations).toEqual([
      { goal: "システムはホーム画面を表示する", boundary: "Boundaries.home" }
    ])
    expect(placeOrder.navigations).toEqual([
      { goal: "システムは注文の完了を表示する", boundary: "Boundaries.orderDone" }
    ])
  })

  it("見本では、警告が無い", () => {
    expect(warnings).toEqual([])
  })
})

describe("readCode と readTypeEntities（--project あり）", () => {
  const { project, warnings: projectWarnings } = loadProject(join(APP, "tsconfig.json"))

  it("移る先は、Boundaries の値の name の文字", () => {
    const { facts } = readCode(collectSourceFiles([join(APP, "src")]), usecases, {
      ...OPTIONS,
      project
    })
    expect(projectWarnings).toEqual([])
    expect(facts.get("signIn")!.navigations).toEqual([
      { goal: "システムはホーム画面を表示する", boundary: "ホーム" }
    ])
    expect(facts.get("placeOrder")!.navigations).toEqual([
      { goal: "システムは注文の完了を表示する", boundary: "注文の完了" }
    ])
  })

  it("操作を受けるバウンダリは、画面の一覧（Views）から、Boundaries の名前にそろう。部品は、読み込む画面までたどる", () => {
    const { facts, warnings } = readCode(collectSourceFiles([join(APP, "src")]), usecases, {
      ...OPTIONS,
      project
    })
    expect(warnings).toEqual([])
    // 画面のファイル（CartPage.tsx）と、2 つの画面（カート、遅れて読む品物）が読み込む部品（StockNotice.vue）
    expect(facts.get("placeOrder")!.triggers).toEqual([
      {
        scene: "ユーザは入荷の知らせを申し込む",
        boundary: "カート",
        screen: true,
        key: "cart",
        order: 3
      },
      {
        scene: "ユーザは入荷の知らせを申し込む",
        boundary: "品物",
        screen: true,
        key: "item",
        order: 4
      },
      {
        scene: "ユーザは注文ボタンを押す",
        boundary: "カート",
        screen: true,
        key: "cart",
        order: 3
      }
    ])
    // 1 つの画面（SignIn.vue）だけが読み込む部品（SignInForm.vue）。画面でない所は、ファイルの名前のまま
    expect(facts.get("signIn")!.triggers).toEqual([
      {
        scene: "ユーザはサインインボタンを押す",
        boundary: "サインイン",
        screen: true,
        key: "signIn",
        order: 2
      },
      { scene: "ユーザは保存した資格で入り直す", boundary: "startup", screen: false }
    ])
  })

  it("型の宣言の @entity を、配列、| null、入れ子の入れ物、別のファイルまでたどる。印の無い型は拾わない", () => {
    const placeOrder = readScenesFile(PLACE_ORDER).usecases
    const { entities, warnings } = readTypeEntities(project, PLACE_ORDER, placeOrder)
    expect(warnings).toEqual([])
    expect(entities.get("placeOrder")).toEqual([
      { scene: "システムは在庫を確かめる", entity: { name: "在庫", param: "stock" } },
      {
        scene: "在庫がある場合_システムは注文を確定する",
        entity: { name: "注文", param: "order" }
      },
      {
        scene: "在庫がない場合_システムは入荷待ちを案内する",
        entity: { name: "在庫", param: "stock" }
      },
      { scene: "システムは注文の完了を表示する", entity: { name: "注文", param: "order" } }
    ])
  })
})

describe("readCode（読めないものの警告）", () => {
  const dir = mkdtempSync(join(tmpdir(), "robustive-d-code-"))
  afterAll(() => rmSync(dir, { recursive: true, force: true }))
  const scenes = parseScenesSource(
    "x.ts",
    `type Empty = Record<string, never>
export type OrderScenes = {
  basics: { ユーザは押す: Empty; システムは確かめる: Empty }
  alternatives: Empty
  goals: { システムは出す: Empty }
}`
  ).usecases
  const file = join(dir, "order.behavior.ts")
  writeFileSync(
    file,
    `const { basics: B, goals: G } = R.shop.order.keys
const loop = () => again()
const again = () => loop()
export const behavior = {
  [B.ユーザは押す]: () => { loop(); return scenario.just(scenario.basics.システムは確かめる()) },
  [B.無い鍵]: () => scenario.just(scenario.goals.システムは出す()),
  [B.システムは確かめる]: () => scenario.just(scenario.goals.無いゴール()),
  [G.システムは出す]: () => { go(Pages.a); go("/b") }
}
start(R.shop.order.basics.無いシーン())
start(R.other.usecase.basics.ほかのシーン())
start(someContext)
`
  )
  const { facts, warnings } = readCode([file], scenes, {
    trigger: "start",
    views: "Views",
    navigate: "go",
    project: null
  })

  it("定義に無い鍵、たどれない呼び出し、2 つ以上の移る先を、警告する。ほかのユースケースは、警告しない", () => {
    expect(warnings.map((w) => w.slice(file.length))).toEqual([
      ":6: order の basics に、シーン「無い鍵」が無い（処理の鍵）",
      ":7: order の goals に、シーン「無いゴール」が無い",
      ":8: order の システムは出す は、移る先が 2 つ以上ある。初めの「Pages.a」を使う（ほか: /b）",
      ":10: order の basics に、シーン「無いシーン」が無い（始める呼び出し）",
      ":12: start の引数から、ユースケースのシーンが読めない"
    ])
  })

  it("循環する関数でも止まり、名前を変えた始める関数と移る関数を使う", () => {
    expect(facts.get("order")!.transitions).toEqual([
      { from: "ユーザは押す", to: "システムは確かめる" }
    ])
    expect(facts.get("order")!.navigations).toEqual([
      { goal: "システムは出す", boundary: "Pages.a" }
    ])
  })
})

describe("readCode（呼ぶ形でない、関数の名前。SPEC 4.3 節）", () => {
  const dir = mkdtempSync(join(tmpdir(), "robustive-d-code-"))
  afterAll(() => rmSync(dir, { recursive: true, force: true }))
  const scenes = parseScenesSource(
    "x.ts",
    `type Empty = Record<string, never>
export type FlowScenes = {
  basics: { ユーザは始める: Empty; システムは分ける: Empty; システムは渡す: Empty }
  alternatives: { システムは値を見る: Empty; システムは回る: Empty }
  goals: { システムはAを出す: Empty; システムはBを出す: Empty; システムはCを出す: Empty; システムは移る: Empty }
}`
  ).usecases
  const file = join(dir, "flow.behavior.ts")
  writeFileSync(
    file,
    `const { basics: B, alternatives: A, goals: G } = R.x.flow.keys
const toA = () => scenario.just(scenario.goals.システムはAを出す())
const toB = () => scenario.just(scenario.goals.システムはBを出す())
const toC = () => scenario.just(scenario.goals.システムはCを出す())
const outcome = (ok: boolean, goal: () => unknown) => (ok ? goal() : null)
const ping = () => pong
const pong = () => ping
const leave = () => go(Pages.next)
const value = 1
export const behavior = {
  [B.ユーザは始める]: toA,
  [B.システムは分ける]: flag ? toB : () => toA(),
  [B.システムは渡す]: async () => outcome(await check(), toC),
  [A.システムは値を見る]: () => port.toB + value,
  [A.システムは回る]: ping
}
export const mutation = {
  [G.システムは移る]: () => later(leave)
}
`
  )
  const { facts, warnings } = readCode([file], scenes, {
    trigger: "start",
    views: "Views",
    navigate: "go",
    project: null
  })
  const flow = facts.get("flow")!

  it("処理の値の名前、条件式の枝、引数として渡す関数を、たどる。ただの値と、a.f の f は、たどらない。輪でも止まる", () => {
    expect(flow.transitions).toEqual([
      { from: "ユーザは始める", to: "システムはAを出す" },
      { from: "システムは分ける", to: "システムはBを出す" },
      { from: "システムは分ける", to: "システムはAを出す" },
      { from: "システムは渡す", to: "システムはCを出す" }
    ])
    expect(warnings).toEqual([])
  })

  it("goals の移る先も、引数として渡す関数の中から読む", () => {
    expect(flow.navigations).toEqual([{ goal: "システムは移る", boundary: "Pages.next" }])
  })
})

describe("readCode（始める呼び出しの、オブジェクトの別名、シーンを返す関数、中継。SPEC 4.4 節）", () => {
  const dir = mkdtempSync(join(tmpdir(), "robustive-d-code-"))
  afterAll(() => rmSync(dir, { recursive: true, force: true }))
  const scenes = parseScenesSource(
    "x.ts",
    `type Empty = Record<string, never>
export type OrderScenes = {
  basics: { ユーザは押す: Empty; システムは確かめる: Empty }
  alternatives: { ユーザは止める: Empty; ユーザは再開する: Empty; ユーザは消す: Empty; ユーザは戻す: Empty }
  goals: { システムは出す: Empty }
}
export type MemberScenes = {
  basics: { ユーザは加える: Empty }
  alternatives: Empty
  goals: Empty
}`
  ).usecases
  const file = join(dir, "Order.vue")
  writeFileSync(
    file,
    `<script setup lang="ts">
const S = R.team.member
const G = { order: R.shop.order, member: S }
const A = R.shop
const made = make()
const relay = (usecase) => start(usecase)
function pass(ctx) { return start(ctx).then(() => 1) }
const sceneFor = (action) => {
  const inner = () => { return G.order.alternatives.ユーザは戻す() }
  switch (action) {
    case "stop":
      return G.order.alternatives.ユーザは止める()
    case "resume":
      return action ? R.shop.order.alternatives.ユーザは再開する() : more()
  }
}
function more() { return G.order.alternatives.ユーザは消す() }
start(G.order.basics.ユーザは押す())
start(G.member.basics.ユーザは加える())
start(G.nothing.basics.ユーザは押す())
start(made.thing.basics.ユーザは押す())
start(A.other.basics.ほかのシーン())
start(Ext.other.basics.ほかのシーン())
start(sceneFor("stop"))
start(noScenes())
relay(G.order.basics.ユーザは押す())
function noScenes() { return 1 }
</script>
`
  )
  const { facts, warnings } = readCode([file], scenes, {
    trigger: "start",
    views: "Views",
    navigate: "go",
    project: null
  })

  it("オブジェクトの値の別名のプロパティ（R.x.y と、ユースケースの別名）を、ユースケースとして読む", () => {
    expect(facts.get("member")!.triggers.map((t) => t.scene)).toEqual(["ユーザは加える"])
    expect(facts.get("order")!.triggers.map((t) => t.scene)).toEqual([
      "ユーザは押す",
      "ユーザは止める",
      "ユーザは再開する",
      "ユーザは消す"
    ])
  })

  it("シーンを返す手元の関数は、return の全部（switch の枝、条件式、ほかの関数）を読む。入れ子の関数の return は、読まない", () => {
    expect(facts.get("order")!.triggers.map((t) => t.scene)).not.toContain("ユーザは戻す")
  })

  it("ユースケースが分からないものは、黙って捨てずに警告する。引数の中継と、ほかのユースケースは、警告しない", () => {
    expect(warnings.map((w) => w.slice(file.length))).toEqual([
      ":20: start の引数から、ユースケースが分からない",
      ":21: start の引数の、ユースケース（made.thing）が分からない",
      ":25: start の引数から、ユースケースのシーンが読めない"
    ])
  })
})

describe("readCode（読めなかった、シーンを作る式。SPEC 4.8 節）", () => {
  const dir = mkdtempSync(join(tmpdir(), "robustive-d-code-"))
  afterAll(() => rmSync(dir, { recursive: true, force: true }))
  const scenes = parseScenesSource(
    "x.ts",
    `type Empty = Record<string, never>
export type OrderScenes = {
  basics: { ユーザは押す: Empty; システムは確かめる: Empty; システムは決める: Empty }
  alternatives: {
    /** @from システムは確かめる */
    システムは断る: Empty
  }
  goals: { システムは出す: Empty; システムは知らせる: Empty }
}`
  ).usecases
  // 共通の手伝いのファイル（処理の表が無い）
  const helpers = join(dir, "helpers.ts")
  writeFileSync(
    helpers,
    `export const toGoal = () => R.shop.order.goals.システムは出す()
export const deny = () => R.shop.order.alternatives.システムは断る()
export const other = () => R.shop.other.basics.ほかのシーン()
export const missing = () => R.shop.order.goals.無いシーン()
export const viaParam = (scenario) => scenario.goals.システムは出す()
`
  )
  // 振る舞いのファイル（処理の表がある）
  const behavior = join(dir, "order.behavior.ts")
  writeFileSync(
    behavior,
    `const { basics: B } = R.shop.order.keys
const step = () => scenario.basics.システムは決める()
const lost = () => scenario.goals.システムは知らせる()
export const behavior = {
  [B.ユーザは押す]: () => scenario.just(scenario.basics.システムは確かめる()),
  [B.システムは確かめる]: () => scenario.just(step()),
  ["システムは決める"]: () => scenario.just(scenario.goals.システムは出す()),
  システムは出す: () => R.shop.order.goals.システムは知らせる(),
  [B.システムは決める]: () => lost
}
`
  )
  // 画面（始める呼び出し。直に渡すものと、手元の関数が返すもの）
  const screen = join(dir, "Order.tsx")
  writeFileSync(
    screen,
    `const sceneOf = () => R.shop.order.basics.ユーザは押す()
trigger(R.shop.order.basics.ユーザは押す())
trigger(sceneOf())
`
  )
  const { unread, excused, linked, facts } = readCode([helpers, behavior, screen], scenes, OPTIONS)

  it("線の先にも、操作の始まりにもならなかった式を、3 つの理由に分けて、ファイルを読む順、行の順に返す", () => {
    expect(unread).toEqual([
      {
        file: helpers,
        line: 1,
        usecase: "order",
        course: "goals",
        scene: "システムは出す",
        reason: "no-table"
      },
      {
        file: behavior,
        line: 7,
        usecase: "order",
        course: "goals",
        scene: "システムは出す",
        reason: "unreadable-key"
      }
    ])
  })

  it("作るシーンに、もう読めた線が入っていれば、出さずに、別に数える", () => {
    // `システムは知らせる` へは、`[B.システムは決める]` の処理（`lost` をたどる）から、線が読めている
    expect(linked).toEqual([
      {
        file: behavior,
        line: 8,
        usecase: "order",
        course: "goals",
        scene: "システムは知らせる",
        reason: "unreadable-key"
      }
    ])
  })

  it("読めた線は、どのファイルのものでも数える。並びの順の線だけのシーンは出す。@from のあるシーンは、読めた線があっても @from で数える", () => {
    // 処理の表の無いファイルを、振る舞いのファイルより先に読む
    const shared = join(dir, "shared.ts")
    writeFileSync(
      shared,
      `export const done = () => R.shop.order.goals.システムは出す()
export const next = () => R.shop.order.basics.システムは確かめる()
export const deny = () => R.shop.order.alternatives.システムは断る()
`
    )
    const file = join(dir, "linked.behavior.ts")
    writeFileSync(
      file,
      `const { basics: B } = R.shop.order.keys
export const behavior = {
  [B.ユーザは押す]: () => scenario.just(scenario.alternatives.システムは断る()),
  [B.システムは決める]: () => scenario.just(scenario.goals.システムは出す())
}
`
    )
    const r = readCode([shared, file], scenes, OPTIONS)
    expect(r.facts.get("order")!.transitions).toEqual([
      { from: "ユーザは押す", to: "システムは断る" },
      { from: "システムは決める", to: "システムは出す" }
    ])
    const entry = (line: number, course: Course, scene: string) => ({
      file: shared,
      line,
      usecase: "order",
      course,
      scene,
      reason: "no-table"
    })
    expect(r.linked).toEqual([entry(1, "goals", "システムは出す")])
    expect(r.unread).toEqual([entry(2, "basics", "システムは確かめる")])
    expect(r.excused).toEqual([entry(3, "alternatives", "システムは断る")])
  })

  it("処理の表があっても、どの処理からもたどれない関数の中は、unreached", () => {
    // `lost` は、処理の値（`() => lost`）の中で、名前が出ているので、たどれる。名前の出ない関数だけが、たどれない
    const file = join(dir, "flow.behavior.ts")
    writeFileSync(
      file,
      `const { basics: B } = R.shop.order.keys
const lost = () => scenario.goals.システムは知らせる()
export const behavior = {
  [B.ユーザは押す]: () => scenario.just(scenario.basics.システムは確かめる())
}
`
    )
    expect(readCode([file], scenes, OPTIONS).unread).toEqual([
      {
        file,
        line: 2,
        usecase: "order",
        course: "goals",
        scene: "システムは知らせる",
        reason: "unreached"
      }
    ])
  })

  it("処理の中、たどれる関数の中、始める呼び出しの引数と、そこから返すものは、読めた式として出さない", () => {
    expect(facts.get("order")!.transitions).toEqual([
      { from: "ユーザは押す", to: "システムは確かめる" },
      { from: "システムは確かめる", to: "システムは決める" },
      { from: "システムは決める", to: "システムは知らせる" }
    ])
    expect(unread.filter((u) => u.file === screen)).toEqual([])
    expect(
      unread.some((u) => u.scene === "システムは確かめる" || u.scene === "システムは決める")
    ).toBe(false)
  })

  it("@from のあるシーンを作る式は、出さずに、別に数える", () => {
    expect(unread.some((u) => u.scene === "システムは断る")).toBe(false)
    expect(excused).toEqual([
      {
        file: helpers,
        line: 2,
        usecase: "order",
        course: "alternatives",
        scene: "システムは断る",
        reason: "no-table"
      }
    ])
  })

  it("定義に無いユースケース、定義に無いシーン、ユースケースの分からない式は、出さない", () => {
    expect(unread.filter((u) => u.file === helpers).map((u) => u.line)).toEqual([1])
  })

  it("関数の引数の既定値の中は、その関数をたどる処理から読む（宣言、矢印の関数、関数の式）", () => {
    const file = join(dir, "defaults.behavior.ts")
    writeFileSync(
      file,
      `const { basics: B } = R.shop.order.keys
const guard = async (id, next, denied = () => scenario.goals.システムは知らせる()) => {
  return id ? next() : denied()
}
function check(ok, fail = () => scenario.basics.システムは決める()) {
  return ok ? null : fail()
}
const decide = function (ok, fail = scenario.goals.システムは出す()) {
  return ok ? null : fail
}
export const behavior = {
  [B.ユーザは押す]: () => guard(1, () => null),
  [B.システムは確かめる]: () => check(true),
  [B.システムは決める]: async () => decide(false)
}
`
    )
    const r = readCode([file], scenes, OPTIONS)
    expect(r.facts.get("order")!.transitions).toEqual([
      { from: "ユーザは押す", to: "システムは知らせる" },
      { from: "システムは確かめる", to: "システムは決める" },
      { from: "システムは決める", to: "システムは出す" }
    ])
    expect(r.unread).toEqual([])
  })

  it("引数の既定値は、その位置の引数を渡さない呼び出しのある処理からだけ読む", () => {
    const file = join(dir, "passed.behavior.ts")
    writeFileSync(
      file,
      `const { basics: B } = R.shop.order.keys
const guard = async (id, next, denied = () => scenario.goals.システムは知らせる()) => {
  return id ? next() : denied()
}
export const behavior = {
  [B.ユーザは押す]: () => guard(1, () => null, () => scenario.goals.システムは出す()),
  [B.システムは確かめる]: async () => {
    await guard(1, () => null, () => null)
    return guard(2, () => null)
  },
  [B.システムは決める]: () => guard(3, () => scenario.just(scenario.goals.システムは出す()))
}
`
    )
    const r = readCode([file], scenes, OPTIONS)
    expect(r.facts.get("order")!.transitions).toEqual([
      { from: "ユーザは押す", to: "システムは出す" },
      { from: "システムは確かめる", to: "システムは知らせる" },
      { from: "システムは決める", to: "システムは知らせる" },
      { from: "システムは決める", to: "システムは出す" }
    ])
    expect(r.unread).toEqual([])
  })

  it("引数の既定値は、undefined を渡す、広げて渡す、名前だけが出ている、のどれからも読む", () => {
    const file = join(dir, "maybe.behavior.ts")
    writeFileSync(
      file,
      `const { basics: B } = R.shop.order.keys
const guard = (id, denied = () => scenario.goals.システムは知らせる()) => (id ? null : denied())
const pass = (ok, fail = scenario.goals.システムは出す()) => (ok ? null : fail)
const raise = (ok, fail = () => scenario.goals.システムは知らせる()) => (ok ? null : fail())
export const behavior = {
  [B.ユーザは押す]: () => guard(1, undefined),
  [B.システムは確かめる]: (args) => pass(...args),
  [B.システムは決める]: () => later(raise)
}
`
    )
    const r = readCode([file], scenes, OPTIONS)
    expect(r.facts.get("order")!.transitions).toEqual([
      { from: "ユーザは押す", to: "システムは知らせる" },
      { from: "システムは確かめる", to: "システムは出す" },
      { from: "システムは決める", to: "システムは知らせる" }
    ])
    expect(r.unread).toEqual([])
  })

  it("既定値のある引数が 2 つあり、片方だけ渡すとき、渡さない方の既定値だけを読む", () => {
    const file = join(dir, "two.behavior.ts")
    writeFileSync(
      file,
      `const { basics: B } = R.shop.order.keys
const guard = (
  id,
  denied = () => scenario.goals.システムは知らせる(),
  done = () => scenario.goals.システムは出す()
) => (id ? done() : denied())
export const behavior = {
  [B.ユーザは押す]: () => guard(1, () => null),
  [B.システムは確かめる]: () => guard(1, undefined, () => null)
}
`
    )
    const r = readCode([file], scenes, OPTIONS)
    expect(r.facts.get("order")!.transitions).toEqual([
      { from: "ユーザは押す", to: "システムは出す" },
      { from: "システムは確かめる", to: "システムは知らせる" }
    ])
    expect(r.unread).toEqual([])
  })

  it("たどる関数から呼ぶ関数の既定値も、呼び出しごとに決める", () => {
    const file = join(dir, "nested.behavior.ts")
    writeFileSync(
      file,
      `const { basics: B } = R.shop.order.keys
const guard = (id, denied = () => scenario.goals.システムは知らせる()) => (id ? null : denied())
const strict = (id) => guard(id, () => null)
const loose = (id) => guard(id)
export const behavior = {
  [B.ユーザは押す]: () => strict(1),
  [B.システムは確かめる]: () => loose(1)
}
`
    )
    const r = readCode([file], scenes, OPTIONS)
    expect(r.facts.get("order")!.transitions).toEqual([
      { from: "システムは確かめる", to: "システムは知らせる" }
    ])
    expect(r.unread).toEqual([])
  })

  it("どの呼び出しも、既定値のある引数を渡していれば、既定値の中の式は、線にせず、unreached", () => {
    const file = join(dir, "always.behavior.ts")
    writeFileSync(
      file,
      `const { basics: B } = R.shop.order.keys
const guard = (id, denied = () => scenario.goals.システムは知らせる()) => (id ? null : denied())
export const behavior = {
  [B.ユーザは押す]: () => guard(1, () => scenario.just(scenario.basics.システムは確かめる()))
}
`
    )
    const r = readCode([file], scenes, OPTIONS)
    expect(r.facts.get("order")!.transitions).toEqual([
      { from: "ユーザは押す", to: "システムは確かめる" }
    ])
    expect(r.unread).toEqual([
      {
        file,
        line: 2,
        usecase: "order",
        course: "goals",
        scene: "システムは知らせる",
        reason: "unreached"
      }
    ])
  })

  it("呼び出しの結果を入れた変数は、名前の出ている処理から、渡した関数とオブジェクトの中を読む", () => {
    const file = join(dir, "handOver.choreography.ts")
    writeFileSync(
      file,
      `const { basics: B } = R.shop.order.keys
const send = build(port.backend, {
  byStatus: { 401: (scenario) => scenario.goals.システムは知らせる() }
})
const relay = wrap((scenario) => scenario.goals.システムは出す(), port.other)
export const behavior = {
  [B.ユーザは押す]: (actor, scenario) => send(actor, scenario),
  [B.システムは確かめる]: () => later(relay)
}
`
    )
    const r = readCode([file], scenes, OPTIONS)
    expect(r.facts.get("order")!.transitions).toEqual([
      { from: "ユーザは押す", to: "システムは知らせる" },
      { from: "システムは確かめる", to: "システムは出す" }
    ])
    expect(r.unread).toEqual([])
  })

  it("呼び出しの結果を入れた変数の名前が、どの処理にも出ていなければ、線にせず、unreached", () => {
    const file = join(dir, "unused.choreography.ts")
    writeFileSync(
      file,
      `const { basics: B } = R.shop.order.keys
const send = build(port.backend, {
  byStatus: { 401: (scenario) => scenario.goals.システムは知らせる() }
})
export const behavior = {
  [B.ユーザは押す]: () => scenario.just(scenario.basics.システムは確かめる())
}
export const wiring = { send }
`
    )
    const r = readCode([file], scenes, OPTIONS)
    expect(r.facts.get("order")!.transitions).toEqual([
      { from: "ユーザは押す", to: "システムは確かめる" }
    ])
    expect(r.unread).toEqual([
      {
        file,
        line: 3,
        usecase: "order",
        course: "goals",
        scene: "システムは知らせる",
        reason: "unreached"
      }
    ])
  })

  it("呼び出しの結果を入れた変数は、宣言の届く範囲の中の名前だけを引き当てる（ほかの処理の、同じ名前の変数に当たらない）", () => {
    const file = join(dir, "scope.behavior.ts")
    writeFileSync(
      file,
      `const { basics: B } = R.shop.order.keys
export const behavior = {
  [B.ユーザは押す]: async () => {
    const result = await run(async () => scenario.just(scenario.goals.システムは出す()))
    return result
  },
  [B.システムは確かめる]: async () => {
    const result = await port.load()
    return result ? scenario.just(scenario.basics.システムは決める()) : later(result)
  }
}
`
    )
    expect(readCode([file], scenes, OPTIONS).facts.get("order")!.transitions).toEqual([
      { from: "ユーザは押す", to: "システムは出す" },
      { from: "システムは確かめる", to: "システムは決める" }
    ])
  })

  it("変数と関数が互いを指しても、止まる", () => {
    const file = join(dir, "cycle.behavior.ts")
    writeFileSync(
      file,
      `const { basics: B } = R.shop.order.keys
const first = make({ next: () => second, done: () => scenario.goals.システムは出す() })
const second = make(() => first)
const loop = (again = () => loop() ?? first) => again()
export const behavior = {
  [B.ユーザは押す]: () => second,
  [B.システムは確かめる]: () => loop()
}
`
    )
    const r = readCode([file], scenes, OPTIONS)
    expect(r.facts.get("order")!.transitions).toEqual([
      { from: "ユーザは押す", to: "システムは出す" },
      { from: "システムは確かめる", to: "システムは出す" }
    ])
    expect(r.unread).toEqual([])
  })

  it("見本のアプリでは、読めなかった式が無い", () => {
    const r = readCode(collectSourceFiles([join(APP, "src")]), usecases, OPTIONS)
    expect(r.unread).toEqual([])
    expect(r.excused).toEqual([])
    expect(r.linked).toEqual([])
  })
})
