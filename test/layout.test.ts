import { describe, expect, it } from "vitest"
import { buildDiagram } from "../src/core/diagram.js"
import type { SceneDef } from "../src/core/model.js"
import { splitSceneName } from "../src/core/sceneName.js"
import {
  EDGE_LABEL_SPAN,
  LABEL_MAX_WIDTH,
  FONT_SIZE,
  NODE_SPAN,
  UNIT_WIDTH,
  edgeLabelCenter,
  edgeLabelId,
  edgeLabelRect,
  edgeLabelMaxWidth,
  edgeLabelShape,
  nodeBoxes,
  nodeLabelLines,
  pathHitsRect,
  SYMBOL_CENTER_Y
} from "../src/core/geometry.js"
import { DEFAULT_MAX_WIDTH, layoutDiagram } from "../src/core/layout.js"
import { measureLayout } from "../src/core/measure.js"
import { edgeRoute, renderSvg } from "../src/core/svg.js"
import { textWidth } from "../src/core/text.js"
import type { Cell, Diagram, Layout } from "../src/core/model.js"
import { exampleUsecases } from "./helpers.js"

/** 置いたもの（記号と線の文字）の、占める升の範囲 */
function blocks(
  diagram: Diagram,
  layout: Layout
): { id: string; at: Cell; cols: number; rows: number }[] {
  const out: { id: string; at: Cell; cols: number; rows: number }[] = []
  for (const node of diagram.nodes) {
    out.push({ id: node.id, at: layout.at.get(node.id)!, cols: NODE_SPAN, rows: NODE_SPAN })
  }
  for (const edge of diagram.edges) {
    const shape = edgeLabelShape(edge, layout.cell[1])
    if (!shape) continue
    out.push({
      id: edgeLabelId(edge),
      at: layout.at.get(edgeLabelId(edge))!,
      cols: shape.cols,
      rows: shape.rows
    })
  }
  return out
}

describe("layoutDiagram（見本のすべてのユースケース）", () => {
  for (const usecase of exampleUsecases()) {
    describe(usecase.name, () => {
      const { diagram, layout } = layoutDiagram(buildDiagram(usecase).diagram)
      const [unitW, unitH] = layout.cell
      const labelled = diagram.edges.filter((e) => e.labels.length > 0)

      it("すべての記号と、文字のある線の文字を、図の中の升に置く", () => {
        expect([...layout.at.keys()].sort()).toEqual(
          [...diagram.nodes.map((n) => n.id), ...labelled.map((e) => edgeLabelId(e))].sort()
        )
        for (const b of blocks(diagram, layout)) {
          expect(b.at[0]).toBeGreaterThanOrEqual(0)
          expect(b.at[1]).toBeGreaterThanOrEqual(0)
          expect(b.at[0] + b.cols).toBeLessThanOrEqual(layout.size[0])
          expect(b.at[1] + b.rows).toBeLessThanOrEqual(layout.size[1])
        }
      })

      it("1 つの細かい升を、2 つのものが占めない（SPEC 6.1 節）", () => {
        const owner = new Map<string, string>()
        for (const b of blocks(diagram, layout)) {
          for (let c = b.at[0]; c < b.at[0] + b.cols; c++) {
            for (let r = b.at[1]; r < b.at[1] + b.rows; r++) {
              expect(owner.get(`${c},${r}`)).toBeUndefined()
              owner.set(`${c},${r}`, b.id)
            }
          }
        }
      })

      it("空の列と行が無い（詰めてある）", () => {
        const cols = new Set<number>()
        const rows = new Set<number>()
        for (const b of blocks(diagram, layout)) {
          for (let c = b.at[0]; c < b.at[0] + b.cols; c++) cols.add(c)
          for (let r = b.at[1]; r < b.at[1] + b.rows; r++) rows.add(r)
        }
        expect(cols.size).toBe(layout.size[0])
        expect(rows.size).toBe(layout.size[1])
      })

      it("記号の絵と名前の文字が、記号の升に収まる", () => {
        expect(unitW).toBe(UNIT_WIDTH)
        for (const node of diagram.nodes) {
          const at = layout.at.get(node.id)!
          for (const line of nodeLabelLines(node)) {
            expect(textWidth(line, FONT_SIZE)).toBeLessThanOrEqual(LABEL_MAX_WIDTH)
          }
          const { symbol, label } = nodeBoxes(node, at, unitH)
          for (const box of [symbol, label]) {
            expect(box.x).toBeGreaterThanOrEqual(at[0] * unitW)
            expect(box.x + box.w).toBeLessThanOrEqual((at[0] + NODE_SPAN) * unitW)
            expect(box.y).toBeGreaterThanOrEqual(at[1] * unitH)
            expect(box.y + box.h).toBeLessThanOrEqual((at[1] + NODE_SPAN) * unitH)
          }
          // 記号の絵と、名前の文字は、重ならない（名前は、記号の下か、上）
          if (node.labelAbove === true) expect(label.y + label.h).toBeLessThanOrEqual(symbol.y)
          else expect(symbol.y + symbol.h).toBeLessThanOrEqual(label.y)
        }
      })

      it("線の文字が、文字の升に収まる（SPEC 7.1 節）", () => {
        for (const edge of labelled) {
          const at = layout.at.get(edgeLabelId(edge))!
          const shape = edgeLabelShape(edge, unitH)!
          expect(shape.cols).toBeLessThanOrEqual(EDGE_LABEL_SPAN)
          for (const line of shape.lines) {
            expect(textWidth(line, FONT_SIZE)).toBeLessThanOrEqual(edgeLabelMaxWidth(shape.cols))
          }
          const rect = edgeLabelRect(shape, at, unitH)
          expect(rect.x).toBeGreaterThanOrEqual(at[0] * unitW)
          expect(rect.x + rect.w).toBeLessThanOrEqual((at[0] + shape.cols) * unitW)
          expect(rect.y).toBeGreaterThanOrEqual(at[1] * unitH)
          expect(rect.y + rect.h).toBeLessThanOrEqual((at[1] + shape.rows) * unitH)
        }
      })

      it("記号の絵、名前、線の文字が、互いに重ならない（R2）", () => {
        expect(measureLayout(diagram, layout).overlaps).toBe(0)
      })

      it("線は、ほかの記号の絵と名前、ほかの線の文字の上を通らない（見本では 0。R4 は努力）", () => {
        expect(measureLayout(diagram, layout).crossings).toBe(0)
      })

      it("名前を上に出すのは、下の名前の上を、つながる線が通るときだけ（SPEC 6.6 節）", () => {
        for (const node of diagram.nodes.filter((n) => n.labelAbove === true)) {
          const below: Diagram = {
            ...diagram,
            nodes: diagram.nodes.map((n) => (n.id === node.id ? { ...n, labelAbove: false } : n))
          }
          const box = nodeBoxes({ ...node, labelAbove: false }, layout.at.get(node.id)!, unitH)
          const crossed = diagram.edges
            .filter((e) => e.from === node.id || e.to === node.id)
            .some((e) => {
              const route = edgeRoute(e, below, layout)
              return route !== null && pathHitsRect(route, box.label)
            })
          expect(crossed, node.id).toBe(true)
        }
      })

      it("基本コースの記号は、順（左から右）を保つ。縦にずれるのは、よい（SPEC 6.6 節）", () => {
        const main = diagram.placementOrder.flatMap((s) =>
          s.kind === "node" && s.main === true ? [s.id] : []
        )
        for (let i = 1; i < main.length; i++) {
          expect(layout.at.get(main[i]!)![0]).toBeGreaterThan(layout.at.get(main[i - 1]!)![0])
        }
      })

      it("線どうしが交わらない（置いたあとの直し。見本では 0。T-3.8）", () => {
        expect(measureLayout(diagram, layout).edgeCrossings).toBe(0)
      })

      it("図の横幅は、既定の上限（1200）を超えない（SPEC 6.5 節）", () => {
        expect(layout.size[0] * unitW).toBeLessThanOrEqual(DEFAULT_MAX_WIDTH)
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
    expect(layout.cell[1]).toBeGreaterThan(60)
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
    // それぞれ、コントロールの隣の記号の升（縦は、文字の行 1 つ分の空きまで）
    for (const e of entities) {
      const at = layout.at.get(e.id)!
      const control = layout.at.get(e.for![0]!)!
      expect(Math.abs(at[0] - control[0])).toBeLessThanOrEqual(NODE_SPAN)
      expect(Math.abs(at[1] - control[1])).toBeLessThanOrEqual(NODE_SPAN + 1)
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

describe("線の文字の升（SPEC 7.1 節）", () => {
  const scenes = [system("システムはAをする"), system("Bの場合_システムはCをする")]
  const { diagram, layout } = layoutOf(scenes)
  const edge = diagram.edges.find((e) => e.labels.length > 0)!
  const from = layout.at.get(edge.from)!
  const to = layout.at.get(edge.to)!
  const label = layout.at.get(edgeLabelId(edge))!

  it("文字のある線でつながる記号は、隣に詰めず、間に文字の升を置く（短い文字は、横 1 升）", () => {
    expect(edge.labels).toEqual(["Bの場合"])
    expect(edgeLabelShape(edge, layout.cell[1])?.cols).toBe(1)
    expect(to[1]).toBe(from[1])
    expect(to[0] - from[0]).toBe(NODE_SPAN + 1)
    expect(label).toEqual([from[0] + NODE_SPAN, from[1]])
  })

  it("長い文字は、横 2 升を占める", () => {
    const { diagram: d2, layout: l2 } = layoutOf([
      system("システムはAをする"),
      system("在庫がまだ届いていない場合_システムはCをする")
    ])
    const long = d2.edges.find((e) => e.labels.length > 0)!
    expect(edgeLabelShape(long, l2.cell[1])?.cols).toBe(EDGE_LABEL_SPAN)
    // 基本コースの記号は、置いたあとの探しで縦にずれることがある（SPEC 6.6 節）。順（左から右）は保つ
    const a = l2.at.get(long.from)!
    const b = l2.at.get(long.to)!
    const at = l2.at.get(edgeLabelId(long))!
    expect(b[0]).toBeGreaterThan(a[0])
    expect(at[0]).toBeGreaterThanOrEqual(a[0] + NODE_SPAN)
  })

  it("データの行と、元の記号から文字の升の中心を通って先の記号へ引く線を描く", () => {
    const svg = renderSvg(diagram, layout)
    const id = `label:${edge.id}`.replace(/>/g, "&gt;")
    expect(svg).toContain(`{"id":"${id}","kind":"label","at":[${label[0]},${label[1]}]}`)
    const unitH = layout.cell[1]
    const center = edgeLabelCenter(edgeLabelShape(edge, unitH)!, label, unitH)
    expect(svg).toMatch(
      new RegExp(`<path d="M[0-9.]+ [0-9.]+L${center.x} ${center.y}L[0-9.]+ [0-9.]+" fill="none"`)
    )
  })

  it("文字の無い線は、まっすぐ", () => {
    const { diagram: d2, layout: l2 } = layoutOf([
      system("システムはAをする"),
      system("システムはCをする")
    ])
    const plain = d2.edges.find(
      (e) => e.from.startsWith("control:") && e.to.startsWith("control:")
    )!
    expect(plain.labels).toEqual([])
    expect(l2.at.get(plain.to)![0] - l2.at.get(plain.from)![0]).toBe(NODE_SPAN)
    expect(renderSvg(d2, l2)).toContain(
      `<g data-id="${plain.id.replace(/>/g, "&gt;")}" data-kind="edge" data-course="basics"><line `
    )
  })
})

describe("置き方の直し（T-3.4）", () => {
  const sc = (course: SceneDef["course"], key: string, from: string[] = []): SceneDef => ({
    ...system(key),
    course,
    from
  })

  it("入る線の無いシーンは、先（そのシーンから進むシーン）の手前（左）の近くに置く", () => {
    const { layout } = layoutOf([
      sc("basics", "システムはAをする"),
      sc("basics", "システムはBをする"),
      sc("alternatives", "システムはCをする", ["システムはAをする"]),
      sc("alternatives", "システムはXをする"),
      sc("goals", "システムはDを出す", ["システムはCをする", "システムはXをする"])
    ])
    const orphan = layout.at.get("control:alternatives/システムはXをする")!
    const next = layout.at.get("control:goals/システムはDを出す")!
    // 初めは左に置く。置いたあとの直しで、隣の升（縦か横）へ動くことはある（T-3.8）
    expect(Math.abs(orphan[0] - next[0])).toBeLessThanOrEqual(NODE_SPAN * 2)
    expect(Math.abs(orphan[1] - next[1])).toBeLessThanOrEqual(NODE_SPAN * 2)
  })

  it("先も無い、入る線の無いシーンは、図の下の端に、横に並べて置く", () => {
    const { layout } = layoutOf([
      sc("basics", "システムはAをする"),
      sc("basics", "システムはBをする"),
      sc("alternatives", "システムはXをする"),
      sc("alternatives", "システムはYをする")
    ])
    const a = layout.at.get("control:basics/システムはAをする")!
    const x = layout.at.get("control:alternatives/システムはXをする")!
    const y = layout.at.get("control:alternatives/システムはYをする")!
    expect(x[1]).toBeGreaterThan(a[1])
    expect(y[1]).toBe(x[1])
    expect(y[0]).toBeGreaterThan(x[0])
  })

  it("goals は、元のシーンを置いた直後に置く（元の右の升を取る）", () => {
    const { layout } = layoutOf([
      sc("basics", "システムはAをする"),
      sc("alternatives", "Pの場合_システムはCをする", ["システムはAをする"]),
      sc("alternatives", "システムはEをする", ["Pの場合_システムはCをする"]),
      sc("goals", "システムはDを出す", ["Pの場合_システムはCをする"])
    ])
    const c = layout.at.get("control:alternatives/Pの場合_システムはCをする")!
    const d = layout.at.get("control:goals/システムはDを出す")!
    // 置いたあとの直しで、縦に半分ずれることはある（T-3.8）
    expect(d[0]).toBe(c[0] + NODE_SPAN)
    expect(Math.abs(d[1] - c[1])).toBeLessThanOrEqual(1)
  })
})

describe("線の文字の、線が通る点（SPEC 7.1 節）", () => {
  it("3 行の文字も、線が通る点を、記号の中心と同じ高さに置く（升が足りなければ、縦に増やす）", () => {
    const edge = {
      id: "a->b",
      from: "a",
      to: "b",
      labels: ["ユーザはサインアウトボタンを押下する"],
      basics: true,
      arrow: true
    }
    const shape = edgeLabelShape(edge, 60)!
    expect(shape.lines).toHaveLength(3)
    expect(shape.rows).toBe(2)
    const cell: Cell = [3, 5]
    expect(edgeLabelCenter(shape, cell, 60).y).toBe(5 * 60 + SYMBOL_CENTER_Y)
    const rect = edgeLabelRect(shape, cell, 60)
    expect(rect.y + rect.h).toBeLessThanOrEqual((5 + shape.rows) * 60)
  })
})

describe("横幅の上限と、つづら折り（SPEC 6.5 節）", () => {
  const keys = Array.from({ length: 12 }, (_, i) => `システムは手順${String(i + 1)}をする`)
  const scenes = keys.map((k) => system(k))
  const ids = keys.map((k) => `control:basics/${k}`)
  const at = (layout: Layout, id: string): Cell => layout.at.get(id)!

  it("基本コースの並びが上限に届いたら、下の段へ折り返し、逆向きに進む", () => {
    const { layout, warnings } = layoutDiagram(
      buildDiagram({ name: "x", typeName: "XScenes", scenes }).diagram,
      { maxWidth: 1200 }
    )
    const cells = ids.map((id) => at(layout, id))
    const rows = [...new Set(cells.map((c) => c[1]))]
    expect(rows).toHaveLength(2)
    const [first, second] = rows as [number, number]
    expect(second).toBeGreaterThan(first)
    const band1 = cells.filter((c) => c[1] === first)
    const band2 = cells.filter((c) => c[1] === second)
    // 1 段めは左から右、2 段めは右から左（定義の順に並べて）
    for (let i = 1; i < band1.length; i++) expect(band1[i]![0]).toBeGreaterThan(band1[i - 1]![0])
    for (let i = 1; i < band2.length; i++) expect(band2[i]![0]).toBeLessThan(band2[i - 1]![0])
    // 段の終わりの、真下に、次の段の初め
    expect(band2[0]![0]).toBe(band1[band1.length - 1]![0])
    expect(layout.size[0] * UNIT_WIDTH).toBeLessThanOrEqual(1200)
    expect(warnings).toEqual([])
  })

  it("上限を 0 にすると、今までどおり 1 段に並べる", () => {
    const { layout } = layoutDiagram(
      buildDiagram({ name: "x", typeName: "XScenes", scenes }).diagram,
      { maxWidth: 0 }
    )
    const cells = ids.map((id) => at(layout, id))
    expect(new Set(cells.map((c) => c[1])).size).toBe(1)
    for (let i = 1; i < cells.length; i++) expect(cells[i]![0]).toBeGreaterThan(cells[i - 1]![0])
  })

  it("1 つの記号が収まらないほど狭い上限は、収まる幅まで広げる（知らせない）", () => {
    const { layout, warnings } = layoutDiagram(
      buildDiagram({ name: "x", typeName: "XScenes", scenes: scenes.slice(0, 3) }).diagram,
      { maxWidth: 100 }
    )
    expect(layout.size[0]).toBe(NODE_SPAN)
    expect(warnings).toEqual([])
  })
})
