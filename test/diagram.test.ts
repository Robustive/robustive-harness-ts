import { describe, expect, it } from "vitest"
import { buildDiagram } from "../src/core/diagram.js"
import { compareStrings, type SceneDef, type UsecaseDef } from "../src/core/model.js"
import { splitSceneName } from "../src/core/sceneName.js"

function scene(
  course: SceneDef["course"],
  key: string,
  extra: Partial<Pick<SceneDef, "actor" | "boundary" | "from" | "entities">> = {}
): SceneDef {
  return {
    course,
    key,
    ...splitSceneName(key),
    actor: extra.actor ?? null,
    boundary: extra.boundary ?? null,
    from: extra.from ?? [],
    entities: extra.entities ?? []
  }
}

const USECASE: UsecaseDef = {
  name: "signIn",
  typeName: "SignInScenes",
  scenes: [
    scene("basics", "ユーザはボタンを押す", { boundary: "サインイン" }),
    scene("basics", "システムは確かめる", { entities: [{ name: "アカウント", param: "a" }] }),
    scene("basics", "OKの場合_システムは通す"),
    scene("basics", "ユーザは次へ進む"),
    scene("alternatives", "NGの場合_システムは断る", { from: ["システムは確かめる"] }),
    scene("alternatives", "システムは迷子"),
    scene("goals", "システムはトップを出す", { from: ["OKの場合_システムは通す"] }),
    scene("goals", "失敗した場合_システムは理由を出す", {
      boundary: "エラー",
      from: ["NGの場合_システムは断る", "無いシーン"]
    })
  ]
}

describe("buildDiagram", () => {
  const { diagram, warnings } = buildDiagram(USECASE)

  it("記号の id と種類と名前を、id の順で作る", () => {
    const expected: [string, string, string][] = [
      ["actor:ユーザ", "actor", "ユーザ"],
      ["boundary:goals/システムはトップを出す", "boundary", "（元の画面）"],
      ["boundary:signIn", "boundary", "signIn"],
      ["boundary:エラー", "boundary", "エラー"],
      ["boundary:サインイン", "boundary", "サインイン"],
      ["control:alternatives/NGの場合_システムは断る", "control", "システムは断る"],
      ["control:alternatives/システムは迷子", "control", "システムは迷子"],
      ["control:basics/OKの場合_システムは通す", "control", "システムは通す"],
      ["control:basics/システムは確かめる", "control", "システムは確かめる"],
      ["control:goals/システムはトップを出す", "control", "システムはトップを出す"],
      ["control:goals/失敗した場合_システムは理由を出す", "control", "システムは理由を出す"]
    ]
    expect(diagram.nodes.map((n) => [n.id, n.kind, n.label])).toEqual(
      expected.sort((a, b) => compareStrings(a[0], b[0]))
    )
  })

  it("basics の並びは緑、@from は黒。条件は、入る線に出す", () => {
    const e = new Map(diagram.edges.map((x) => [x.id, x]))
    const pick = (id: string) => {
      const x = e.get(id)
      return x ? [x.labels, x.basics, x.arrow] : undefined
    }
    expect(pick("actor:ユーザ->boundary:サインイン")).toEqual([
      ["ユーザはボタンを押す"],
      true,
      true
    ])
    expect(pick("boundary:サインイン->control:basics/システムは確かめる")).toEqual([[], true, true])
    expect(
      pick("control:basics/システムは確かめる->control:basics/OKの場合_システムは通す")
    ).toEqual([["OKの場合"], true, true])
    // @boundary の無い ユーザは のシーンは、ユースケースの名前のバウンダリ
    expect(pick("control:basics/OKの場合_システムは通す->boundary:signIn")).toEqual([
      [],
      true,
      true
    ])
    expect(pick("actor:ユーザ->boundary:signIn")).toEqual([["ユーザは次へ進む"], true, true])
    expect(
      pick("control:basics/システムは確かめる->control:alternatives/NGの場合_システムは断る")
    ).toEqual([["NGの場合"], false, true])
  })

  it("goals は、コントロールと、その先のバウンダリ（SPEC 4.6 節）", () => {
    const e = new Map(diagram.edges.map((x) => [x.id, x]))
    const pick = (id: string) => {
      const x = e.get(id)
      return x ? [x.labels, x.basics, x.arrow] : undefined
    }
    // 条件の文字は、goals のコントロールへ入る線に出す
    expect(
      pick(
        "control:alternatives/NGの場合_システムは断る->control:goals/失敗した場合_システムは理由を出す"
      )
    ).toEqual([["失敗した場合"], false, true])
    // @boundary があれば、その名前のバウンダリへ。線に文字は無い
    expect(pick("control:goals/失敗した場合_システムは理由を出す->boundary:エラー")).toEqual([
      [],
      false,
      true
    ])
    // @boundary が無ければ、シーンごとの「（元の画面）」
    expect(
      pick("control:basics/OKの場合_システムは通す->control:goals/システムはトップを出す")
    ).toEqual([[], false, true])
    expect(
      pick("control:goals/システムはトップを出す->boundary:goals/システムはトップを出す")
    ).toEqual([[], false, true])
  })

  it("（元の画面）は、goals のシーンごとに別の記号。@boundary が同じなら、1 つにつなぐ", () => {
    const { diagram: d } = buildDiagram({
      name: "x",
      typeName: "XScenes",
      scenes: [
        scene("basics", "システムは始める"),
        scene("goals", "システムはAを出す", { from: ["システムは始める"] }),
        scene("goals", "システムはBを出す", { from: ["システムは始める"] }),
        scene("goals", "システムはCへ移る", { from: ["システムは始める"], boundary: "画面C" }),
        scene("goals", "システムはDへ移る", {
          from: ["システムは始める"],
          boundary: "画面C",
          entities: [{ name: "記録", param: "r" }]
        })
      ]
    })
    expect(d.nodes.filter((n) => n.kind === "boundary").map((n) => [n.id, n.label])).toEqual([
      ["boundary:goals/システムはAを出す", "（元の画面）"],
      ["boundary:goals/システムはBを出す", "（元の画面）"],
      ["boundary:画面C", "画面C"]
    ])
    // goals の引数の @entity は、エンティティとして出す（組み分けは置き方で決まるので、ここでは使う印だけ）
    expect(d.placementOrder).toContainEqual({
      kind: "entity",
      name: "記録",
      control: "control:goals/システムはDへ移る"
    })
    // バウンダリは、goals のコントロールの右に置く
    const step = d.placementOrder.find(
      (s) => s.kind === "node" && s.id === "boundary:goals/システムはAを出す"
    )
    expect(step).toEqual({
      kind: "node",
      id: "boundary:goals/システムはAを出す",
      anchor: "control:goals/システムはAを出す",
      direction: "right"
    })
  })

  it("線は id の順で、ほかの線は無い", () => {
    const ids = diagram.edges.map((x) => x.id)
    expect([...ids].sort()).toEqual(ids)
    expect(ids).toHaveLength(10)
  })

  it("@from の無い代替コース、見つからない @from を、警告する", () => {
    expect(warnings).toEqual([
      "goals/失敗した場合_システムは理由を出す: @from のシーン「無いシーン」が見つからない",
      "alternatives/システムは迷子: @from が無いので、線なしで置く"
    ])
  })

  it("入る線が無い、条件付きのシーンは、条件ごと名前に出す", () => {
    const { diagram: d } = buildDiagram({
      name: "x",
      typeName: "XScenes",
      scenes: [scene("alternatives", "NGの場合_システムは断る")]
    })
    expect(d.nodes[0]?.label).toBe("NGの場合_システムは断る")
  })

  it("エンティティは、組み立ての段では記号にせず、使うコントロールの印を、シーンのすぐあとに置く", () => {
    expect(diagram.nodes.some((n) => n.kind === "entity")).toBe(false)
    const order = diagram.placementOrder
    const at = order.findIndex((s) => s.kind === "entity")
    expect(order[at]).toEqual({
      kind: "entity",
      name: "アカウント",
      control: "control:basics/システムは確かめる"
    })
    expect(order[at - 1]).toMatchObject({ kind: "node", id: "control:basics/システムは確かめる" })
  })

  it("置く順に、すべての記号が 1 度ずつ出る", () => {
    const ids = diagram.placementOrder.flatMap((s) => (s.kind === "node" ? [s.id] : []))
    expect([...ids].sort()).toEqual(diagram.nodes.map((n) => n.id))
  })
})
