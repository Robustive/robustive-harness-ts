import { describe, expect, it } from "vitest"
import { buildDiagram } from "../src/core/diagram.js"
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
      const { diagram } = buildDiagram(usecase)
      const layout = layoutDiagram(diagram)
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
          // 記号の絵と、名前の文字は、重ならない
          expect(symbol.y + symbol.h).toBeLessThanOrEqual(label.y)
        }
      })

      it("同じ入力からは、同じ置き方", () => {
        const again = layoutDiagram(buildDiagram(usecase).diagram)
        expect([...again.at]).toEqual([...layout.at])
        expect(again.cell).toEqual(layout.cell)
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
    const layout = layoutDiagram(diagram)
    expect(layout.cell[1]).toBeGreaterThan(120)
  })
})
