import { describe, expect, it } from "vitest"
import { buildDiagram } from "../src/core/diagram.js"
import type { SceneDef } from "../src/core/model.js"
import { splitSceneName } from "../src/core/sceneName.js"
import {
  CELL_WIDTH,
  LABEL_MAX_WIDTH,
  FONT_SIZE,
  nodeBoxes,
  nodeLabelLines
} from "../src/core/geometry.js"
import { layoutDiagram } from "../src/core/layout.js"
import { textWidth } from "../src/core/text.js"
import { exampleUsecases } from "./helpers.js"

describe("layoutDiagram（見本のすべてのユースケース）", () => {
  for (const usecase of exampleUsecases()) {
    describe(usecase.name, () => {
      const { diagram, layout } = layoutDiagram(buildDiagram(usecase).diagram)
      const [cellW, cellH] = layout.cell

      it("すべての記号を、図の中の升に置く", () => {
        expect([...layout.at.keys()].sort()).toEqual(diagram.nodes.map((n) => n.id))
        for (const [c, r] of layout.at.values()) {
          expect(c).toBeGreaterThanOrEqual(0)
          expect(r).toBeGreaterThanOrEqual(0)
          expect(c).toBeLessThan(layout.size[0])
          expect(r).toBeLessThan(layout.size[1])
        }
      })

      it("1 つの升に、記号は 1 つ", () => {
        const cells = [...layout.at.values()].map(([c, r]) => `${c},${r}`)
        expect(new Set(cells).size).toBe(cells.length)
      })

      it("空の列と行が無い（詰めてある）", () => {
        const cols = new Set([...layout.at.values()].map(([c]) => c))
        const rows = new Set([...layout.at.values()].map(([, r]) => r))
        expect(cols.size).toBe(layout.size[0])
        expect(rows.size).toBe(layout.size[1])
      })

      it("記号の絵と名前の文字が、その升に収まる（だから、ほかの記号と重ならない）", () => {
        expect(cellW).toBe(CELL_WIDTH)
        for (const node of diagram.nodes) {
          const at = layout.at.get(node.id)!
          for (const line of nodeLabelLines(node)) {
            expect(textWidth(line, FONT_SIZE)).toBeLessThanOrEqual(LABEL_MAX_WIDTH)
          }
          const { symbol, label } = nodeBoxes(node, at, cellH)
          for (const box of [symbol, label]) {
            expect(box.x).toBeGreaterThanOrEqual(at[0] * cellW)
            expect(box.x + box.w).toBeLessThanOrEqual((at[0] + 1) * cellW)
            expect(box.y).toBeGreaterThanOrEqual(at[1] * cellH)
            expect(box.y + box.h).toBeLessThanOrEqual((at[1] + 1) * cellH)
          }
          // 記号の絵と、名前の文字は、重ならない（名前は、記号の下か、上）
          if (node.labelAbove === true) expect(label.y + label.h).toBeLessThanOrEqual(symbol.y)
          else expect(symbol.y + symbol.h).toBeLessThanOrEqual(label.y)
        }
      })

      it("同じ入力からは、同じ置き方", () => {
        const again = layoutDiagram(buildDiagram(usecase).diagram)
        expect([...again.layout.at]).toEqual([...layout.at])
        expect(again.layout.cell).toEqual(layout.cell)
        expect(again.diagram).toEqual(diagram)
      })
    })
  }

  it("名前が升に収まらない行数なら、升の高さを増やす", () => {
    const long = "あ".repeat(60)
    const { diagram } = buildDiagram({
      name: "x",
      typeName: "XScenes",
      scenes: [
        {
          course: "basics",
          key: `システムは${long}`,
          condition: null,
          body: `システムは${long}`,
          subject: "system",
          actor: null,
          boundary: null,
          from: [],
          entities: []
        }
      ]
    })
    const { layout } = layoutDiagram(diagram)
    expect(layout.cell[1]).toBeGreaterThan(120)
  })
})

function system(key: string, entities: string[] = []): SceneDef {
  return {
    course: "basics",
    key,
    ...splitSceneName(key),
    actor: null,
    boundary: null,
    from: [],
    entities: entities.map((name) => ({ name, param: name }))
  }
}

function layoutOf(scenes: SceneDef[]) {
  return layoutDiagram(buildDiagram({ name: "x", typeName: "XScenes", scenes }).diagram)
}

describe("エンティティの共有と分割（SPEC 4.5 節）", () => {
  it("近い 2 つのコントロールは、1 つの記号を共有する。for は、符号の順", () => {
    const { diagram } = layoutOf([
      system("システムはBを読む", ["記録"]),
      system("システムはAを書く", ["記録"])
    ])
    const entities = diagram.nodes.filter((n) => n.kind === "entity")
    expect(entities).toHaveLength(1)
    expect(entities[0]?.id).toBe("entity:記録@basics/システムはBを読む")
    expect(entities[0]?.for).toEqual([
      "control:basics/システムはAを書く",
      "control:basics/システムはBを読む"
    ])
    expect(diagram.edges.map((e) => e.id)).toEqual(
      expect.arrayContaining([
        "control:basics/システムはAを書く->entity:記録@basics/システムはBを読む",
        "control:basics/システムはBを読む->entity:記録@basics/システムはBを読む"
      ])
    )
  })

  it("升 2 つ分より遠いコントロールには、記号を分けて、それぞれのそばに置く", () => {
    const { diagram, layout } = layoutOf([
      system("システムはAをする", ["記録"]),
      system("システムはBをする"),
      system("システムはCをする"),
      system("システムはDをする"),
      system("システムはEをする", ["記録"])
    ])
    const entities = diagram.nodes.filter((n) => n.kind === "entity")
    expect(entities.map((n) => [n.id, n.label, n.for])).toEqual([
      ["entity:記録@basics/システムはAをする", "記録", ["control:basics/システムはAをする"]],
      ["entity:記録@basics/システムはEをする", "記録", ["control:basics/システムはEをする"]]
    ])
    for (const e of entities) {
      const at = layout.at.get(e.id)!
      const control = layout.at.get(e.for![0]!)!
      expect(
        Math.max(Math.abs(at[0] - control[0]), Math.abs(at[1] - control[1]))
      ).toBeLessThanOrEqual(1)
    }
  })

  it("コントロールの上に置いたエンティティは、名前を記号の上に出す", () => {
    const { diagram, layout } = layoutOf([system("システムはAをする", ["記録"])])
    const entity = diagram.nodes.find((n) => n.kind === "entity")!
    const control = layout.at.get("control:basics/システムはAをする")!
    expect(layout.at.get(entity.id)![1]).toBeLessThan(control[1])
    expect(entity.labelAbove).toBe(true)
  })
})
