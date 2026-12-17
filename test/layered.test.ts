import { describe, expect, it } from "vitest"
import { buildDiagram } from "../src/core/diagram.js"
import { edgeLabelShape, type EdgeLabelShape } from "../src/core/geometry.js"
import { layeredSeed } from "../src/core/layered.js"
import { layoutDiagram } from "../src/core/layout.js"
import { measureLayout } from "../src/core/measure.js"
import { NO_FACTS, type SceneDef, type UsecaseDef, type UsecaseFacts } from "../src/core/model.js"
import { splitSceneName } from "../src/core/sceneName.js"
import { renderSvg } from "../src/core/svg.js"

function scene(course: SceneDef["course"], key: string): SceneDef {
  return {
    course,
    key,
    ...splitSceneName(key),
    actor: null,
    boundary: null,
    next: [],
    entities: []
  }
}

/**
 * 基本コースが短く、代替コースが深く続く図（Inspector の boot に似た形。このリポジトリのために書いた見本）。
 * 途中で合流し（検証する 2 つが、同じ先へ）、戻る線（要求する → 検証する）もある
 */
const USECASE: UsecaseDef = {
  name: "open",
  typeName: "OpenScenes",
  scenes: [
    scene("basics", "ユーザはサイトを開く"),
    scene("basics", "システムはセッションを確かめる"),
    scene("alternatives", "トークンの場合_システムは印を検証する"),
    scene("alternatives", "印が有効な場合_システムは鍵を確かめる"),
    scene("alternatives", "印が無効な場合_システムは印を要求する"),
    scene("alternatives", "鍵がある場合_システムは鍵を検証する"),
    scene("alternatives", "鍵がない場合_システムは控えを検証する"),
    scene("alternatives", "鍵が無効の場合_システムは控えを検証し直す"),
    scene("alternatives", "控えが有効な場合_システムは鍵を発行する"),
    scene("goals", "セッションがある場合_システムはホームを出す"),
    scene("goals", "鍵が有効な場合_システムはホームを出す"),
    scene("goals", "控えがない場合_システムはサインインを出す"),
    scene("goals", "システムはホームを出す")
  ]
}
const t = (from: string, to: string) => ({ from, to })
const FACTS: UsecaseFacts = {
  ...NO_FACTS,
  transitions: [
    t("ユーザはサイトを開く", "システムはセッションを確かめる"),
    t("システムはセッションを確かめる", "セッションがある場合_システムはホームを出す"),
    t("システムはセッションを確かめる", "トークンの場合_システムは印を検証する"),
    t("トークンの場合_システムは印を検証する", "印が有効な場合_システムは鍵を確かめる"),
    t("トークンの場合_システムは印を検証する", "印が無効な場合_システムは印を要求する"),
    t("印が無効な場合_システムは印を要求する", "トークンの場合_システムは印を検証する"),
    t("印が有効な場合_システムは鍵を確かめる", "鍵がある場合_システムは鍵を検証する"),
    t("印が有効な場合_システムは鍵を確かめる", "鍵がない場合_システムは控えを検証する"),
    t("鍵がある場合_システムは鍵を検証する", "鍵が有効な場合_システムはホームを出す"),
    t("鍵がある場合_システムは鍵を検証する", "鍵が無効の場合_システムは控えを検証し直す"),
    t("鍵がない場合_システムは控えを検証する", "控えが有効な場合_システムは鍵を発行する"),
    t("鍵がない場合_システムは控えを検証する", "控えがない場合_システムはサインインを出す"),
    t("鍵が無効の場合_システムは控えを検証し直す", "控えが有効な場合_システムは鍵を発行する"),
    t("鍵が無効の場合_システムは控えを検証し直す", "控えがない場合_システムはサインインを出す"),
    t("控えが有効な場合_システムは鍵を発行する", "システムはホームを出す"),
    t("控えが有効な場合_システムは鍵を発行する", "印が無効な場合_システムは印を要求する")
  ]
}

const { diagram } = buildDiagram(USECASE, FACTS)
const shapes = new Map<string, EdgeLabelShape>()
for (const edge of diagram.edges) {
  const shape = edgeLabelShape(edge)
  if (shape) shapes.set(edge.id, shape)
}
const c = (key: string): string => {
  const s = USECASE.scenes.find((x) => x.key === key)!
  return `control:${s.course}/${key}`
}

describe("layeredSeed（層に分ける初めの置き方。T-3.21）", () => {
  for (const vertical of [false, true]) {
    const axis = vertical ? 1 : 0
    const seed = layeredSeed(diagram, shapes, 60, vertical)
    const at = (id: string): number => seed.cells.get(id)![axis]

    it(`${vertical ? "縦" : "横"}: 前へ進む線は、層を進む。合流する先は、入る元のどれよりも先。戻る線は、例外`, () => {
      expect([...seed.cells.keys()].sort()).toEqual(diagram.nodes.map((n) => n.id).sort())
      const merge = c("控えが有効な場合_システムは鍵を発行する")
      expect(at(merge)).toBeGreaterThan(at(c("鍵がない場合_システムは控えを検証する")))
      expect(at(merge)).toBeGreaterThan(at(c("鍵が無効の場合_システムは控えを検証し直す")))
      // 戻る線（要求する → 検証する）は、輪を作るので、層を数えるときに除く
      expect(at(c("トークンの場合_システムは印を検証する"))).toBeLessThan(
        at(c("印が無効な場合_システムは印を要求する"))
      )
    })

    it(`${vertical ? "縦" : "横"}: goals の先のバウンダリは、goals の真横（次の層の、同じ位置）`, () => {
      const goal = c("控えがない場合_システムはサインインを出す")
      const boundary = diagram.edges.find((e) => e.from === goal)!.to
      const g = seed.cells.get(goal)!
      const b = seed.cells.get(boundary)!
      expect(b[1 - axis]).toBe(g[1 - axis])
      expect(b[axis]).toBeGreaterThan(g[axis])
    })
  }

  it("同じ入力からは、同じ結果", () => {
    expect(layeredSeed(diagram, shapes, 60, true)).toEqual(layeredSeed(diagram, shapes, 60, true))
  })
})

describe("layoutDiagram（線の多い、深い分岐の図。T-3.21）", () => {
  const first = layoutDiagram(diagram)
  const m = measureLayout(first.diagram, first.layout)

  it("重ならない。同じ入力からは、1 バイトも違わない", () => {
    expect(m.overlaps + m.coveredEnds).toBe(0)
    const again = layoutDiagram(diagram)
    expect(renderSvg(again.diagram, again.layout)).toBe(renderSvg(first.diagram, first.layout))
  })

  it("基本コースの並びの順を保つ", () => {
    const main = diagram.placementOrder
      .filter((s) => s.kind === "node" && s.main === true)
      .map((s) => (s.kind === "node" ? s.id : ""))
    const at = main.map((id) => first.layout.at.get(id)!)
    const horizontal = at.every((p, i) => i === 0 || p[0] > at[i - 1]![0])
    const vertical = at.every((p, i) => i === 0 || p[1] > at[i - 1]![1])
    expect(horizontal || vertical).toBe(true)
  })
})
