import { describe, expect, it } from "vitest"
import { buildDiagram } from "../src/core/diagram.js"
import type { SceneDef, UsecaseDef } from "../src/core/model.js"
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
    expect(diagram.nodes.map((n) => [n.id, n.kind, n.label])).toEqual([
      ["actor:ユーザ", "actor", "ユーザ"],
      ["boundary:signIn", "boundary", "signIn"],
      ["boundary:エラー", "boundary", "エラー"],
      ["boundary:サインイン", "boundary", "サインイン"],
      ["boundary:システムはトップを出す", "boundary", "システムはトップを出す"],
      ["control:alternatives/NGの場合_システムは断る", "control", "システムは断る"],
      ["control:alternatives/システムは迷子", "control", "システムは迷子"],
      ["control:basics/OKの場合_システムは通す", "control", "システムは通す"],
      ["control:basics/システムは確かめる", "control", "システムは確かめる"],
      ["entity:アカウント", "entity", "アカウント"]
    ])
  })

  it("basics の並びは緑、@from は黒。goals へ入る線の文字は条件", () => {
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
    expect(pick("control:alternatives/NGの場合_システムは断る->boundary:エラー")).toEqual([
      ["失敗した場合"],
      false,
      true
    ])
    expect(pick("control:basics/システムは確かめる->entity:アカウント")).toEqual([[], false, false])
  })

  it("線は id の順で、ほかの線は無い", () => {
    const ids = diagram.edges.map((x) => x.id)
    expect([...ids].sort()).toEqual(ids)
    expect(ids).toHaveLength(9)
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

  it("置く順に、すべての記号が 1 度ずつ出る", () => {
    const ids = diagram.placementOrder.map((s) => s.id)
    expect([...ids].sort()).toEqual(diagram.nodes.map((n) => n.id))
  })
})
