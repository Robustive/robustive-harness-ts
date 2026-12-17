import { describe, expect, it } from "vitest"
import { buildDiagram } from "../src/core/diagram.js"
import { splitEnds } from "../src/core/ends.js"
import type { SceneDef } from "../src/core/model.js"
import { splitSceneName } from "../src/core/sceneName.js"
import {
  CLIP_RADIUS,
  EDGE_LABEL_CLEARANCE,
  EDGE_LABEL_SPAN,
  LABEL_MAX_WIDTH,
  FONT_SIZE,
  NODE_SPAN,
  PAIR_OFFSET,
  SYMBOL_CENTER_Y,
  UNIT_WIDTH,
  clipSegment,
  edgeLabelId,
  edgeLabelMaxWidth,
  edgeLabelShape,
  inflateRect,
  nodeBoxes,
  nodeLabelLines,
  pathHitsRect,
  rectCells,
  rectsOverlap
} from "../src/core/geometry.js"
import { DEFAULT_MAX_WIDTH, layoutDiagram } from "../src/core/layout.js"
import { measureLayout } from "../src/core/measure.js"
import { edgeLabelIn, edgeRoute, renderSvg } from "../src/core/svg.js"
import { textWidth } from "../src/core/text.js"
import type { Cell, Diagram, DiagramEdge, DiagramNode, Layout } from "../src/core/model.js"
import { exampleUsecases } from "./helpers.js"

/** 記号の占める升の範囲 */
function nodeBlocks(diagram: Diagram, layout: Layout): { id: string; at: Cell }[] {
  return diagram.nodes.map((node) => ({ id: node.id, at: layout.at.get(node.id)! }))
}

/** 線の文字が掛かる升の範囲（左の列、上の行、右の列、下の行。端を含む） */
function labelCells(diagram: Diagram, layout: Layout): [number, number, number, number][] {
  const out: [number, number, number, number][] = []
  for (const edge of diagram.edges) {
    const label = edgeLabelIn(edge, diagram, layout)
    if (label) out.push(rectCells(label.place.rect, layout.cell[1]))
  }
  return out
}

describe("layoutDiagram（見本のすべてのユースケース）", () => {
  for (const usecase of exampleUsecases()) {
    describe(usecase.name, () => {
      // 作る図と同じく、終わりのシーンは、入る元ごとに分けた形（SPEC 5.5 節）
      const { diagram, layout } = layoutDiagram(splitEnds(buildDiagram(usecase).diagram))
      const [unitW, unitH] = layout.cell
      const labelled = diagram.edges.filter((e) => e.labels.length > 0)

      it("すべての記号を図の中の升に、文字のある線の文字を線の上（t）に置く", () => {
        expect([...layout.at.keys()].sort()).toEqual(diagram.nodes.map((n) => n.id).sort())
        expect([...layout.t.keys()].sort()).toEqual(labelled.map((e) => edgeLabelId(e)).sort())
        for (const t of layout.t.values()) {
          expect(t).toBeGreaterThanOrEqual(0)
          expect(t).toBeLessThanOrEqual(1)
        }
        for (const b of nodeBlocks(diagram, layout)) {
          expect(b.at[0]).toBeGreaterThanOrEqual(0)
          expect(b.at[1]).toBeGreaterThanOrEqual(0)
          expect(b.at[0] + NODE_SPAN).toBeLessThanOrEqual(layout.size[0])
          expect(b.at[1] + NODE_SPAN).toBeLessThanOrEqual(layout.size[1])
        }
        for (const [c0, r0, c1, r1] of labelCells(diagram, layout)) {
          expect(c0).toBeGreaterThanOrEqual(0)
          expect(r0).toBeGreaterThanOrEqual(0)
          expect(c1).toBeLessThan(layout.size[0])
          expect(r1).toBeLessThan(layout.size[1])
        }
      })

      it("1 つの細かい升を、2 つの記号が占めない（SPEC 6.1 節）", () => {
        const owner = new Map<string, string>()
        for (const b of nodeBlocks(diagram, layout)) {
          for (let c = b.at[0]; c < b.at[0] + NODE_SPAN; c++) {
            for (let r = b.at[1]; r < b.at[1] + NODE_SPAN; r++) {
              expect(owner.get(`${c},${r}`)).toBeUndefined()
              owner.set(`${c},${r}`, b.id)
            }
          }
        }
      })

      it("空の列と行を詰めてある（記号と、線の文字が掛かる升のほか）", () => {
        const cols = new Set<number>()
        const rows = new Set<number>()
        for (const b of nodeBlocks(diagram, layout)) {
          for (let c = b.at[0]; c < b.at[0] + NODE_SPAN; c++) cols.add(c)
          for (let r = b.at[1]; r < b.at[1] + NODE_SPAN; r++) rows.add(r)
        }
        for (const [c0, r0, c1, r1] of labelCells(diagram, layout)) {
          for (let c = c0; c <= c1; c++) cols.add(c)
          for (let r = r0; r <= r1; r++) rows.add(r)
        }
        // 左上は 0, 0。空の列と行は、詰めると線の文字の置き場が無くなる所だけ、残す
        expect(Math.min(...cols)).toBe(0)
        expect(Math.min(...rows)).toBe(0)
        expect(Math.max(...cols) + 1).toBe(layout.size[0])
        expect(Math.max(...rows) + 1).toBe(layout.size[1])
        expect(layout.size[0] - cols.size + layout.size[1] - rows.size).toBeLessThanOrEqual(1)
      })

      it("記号の絵と名前の文字が、記号の升に収まる", () => {
        expect(unitW).toBe(UNIT_WIDTH)
        for (const node of diagram.nodes) {
          const at = layout.at.get(node.id)!
          for (const line of nodeLabelLines(node)) {
            expect(textWidth(line, FONT_SIZE)).toBeLessThanOrEqual(LABEL_MAX_WIDTH)
          }
          const { symbol, label } = nodeBoxes(node, at, unitH)
          // 横に出した名前は、記号の升の外へ出てよい（図の幅には入れる。SPEC 6.6 節）
          for (const box of node.labelSide === undefined ? [symbol, label] : [symbol]) {
            expect(box.x).toBeGreaterThanOrEqual(at[0] * unitW)
            expect(box.x + box.w).toBeLessThanOrEqual((at[0] + NODE_SPAN) * unitW)
            expect(box.y).toBeGreaterThanOrEqual(at[1] * unitH)
            expect(box.y + box.h).toBeLessThanOrEqual((at[1] + NODE_SPAN) * unitH)
          }
          // 記号の絵と、名前の文字は、重ならない（名前は、記号の下か、上）
          if (node.labelAbove === true) expect(label.y + label.h).toBeLessThanOrEqual(symbol.y)
          else if (node.labelSide === "right")
            expect(symbol.x + symbol.w).toBeLessThanOrEqual(label.x)
          else if (node.labelSide === "left")
            expect(label.x + label.w).toBeLessThanOrEqual(symbol.x)
          else expect(symbol.y + symbol.h).toBeLessThanOrEqual(label.y)
        }
      })

      it("線の文字は、まっすぐな線の上の 1 点を中心に置く（SPEC 7.1 節）", () => {
        for (const edge of labelled) {
          const shape = edgeLabelShape(edge)!
          expect(shape.cols).toBeLessThanOrEqual(EDGE_LABEL_SPAN)
          for (const line of shape.lines) {
            expect(textWidth(line, FONT_SIZE)).toBeLessThanOrEqual(edgeLabelMaxWidth(shape.cols))
          }
          const [a, b] = edgeRoute(edge, diagram, layout)!
          const from = diagram.nodes.find((n) => n.id === edge.from)!
          const to = diagram.nodes.find((n) => n.id === edge.to)!
          const { s, e } = clipSegment(a!, b!, CLIP_RADIUS[from.kind], CLIP_RADIUS[to.kind])!
          const t = layout.t.get(edgeLabelId(edge))!
          const { center, rect } = edgeLabelIn(edge, diagram, layout)!.place
          expect(center.x).toBeCloseTo(s.x + (e.x - s.x) * t, 6)
          expect(center.y).toBeCloseTo(s.y + (e.y - s.y) * t, 6)
          expect(rect.x + rect.w / 2).toBeCloseTo(center.x, 6)
          expect(rect.y + rect.h / 2).toBeCloseTo(center.y, 6)
        }
      })

      it("記号の絵、名前、線の文字が、互いに重ならない（R2。線の文字は、まわりの空きを含めて）", () => {
        expect(measureLayout(diagram, layout).overlaps).toBe(0)
        // 四角どうしで、直に確かめる
        const rects = labelled.map((e) => edgeLabelIn(e, diagram, layout)!.place.rect)
        for (const [i, rect] of rects.entries()) {
          const r = inflateRect(rect, EDGE_LABEL_CLEARANCE)
          for (const node of diagram.nodes) {
            const box = nodeBoxes(node, layout.at.get(node.id)!, unitH)
            expect(rectsOverlap(r, box.symbol)).toBe(false)
            expect(rectsOverlap(r, box.label)).toBe(false)
          }
          for (const [j, other] of rects.entries()) {
            if (i !== j) expect(rectsOverlap(r, other)).toBe(false)
          }
        }
      })

      it("線の文字は、線の両端（矢印）を隠さない", () => {
        expect(measureLayout(diagram, layout).coveredEnds).toBe(0)
      })

      it("線は、ほかの記号の名前の上を通らない（見本では 0。R4 は努力）", () => {
        expect(measureLayout(diagram, layout).crossings).toBe(0)
      })

      it("名前を上に出すのは、下の名前の上を、線が通るときだけ（SPEC 6.6 節）", () => {
        for (const node of diagram.nodes.filter((n) => n.labelAbove === true)) {
          const below: Diagram = {
            ...diagram,
            nodes: diagram.nodes.map((n) => (n.id === node.id ? { ...n, labelAbove: false } : n))
          }
          const box = nodeBoxes({ ...node, labelAbove: false }, layout.at.get(node.id)!, unitH)
          const crossed = diagram.edges.some((e) => {
            const route = edgeRoute(e, below, layout)
            return route !== null && pathHitsRect(route, box.label)
          })
          expect(crossed, node.id).toBe(true)
        }
      })

      it("基本コースの記号は、行の中で順（左から右）を保ち、操作ごとの行は上から下。縦にずれるのは、よい（SPEC 6.2 節、6.6 節）", () => {
        const rows: string[][] = []
        for (const s of diagram.placementOrder) {
          if (s.kind !== "node" || s.main !== true) continue
          if (s.row === true || rows.length === 0) rows.push([])
          rows[rows.length - 1]!.push(s.id)
        }
        for (const row of rows) {
          for (let i = 1; i < row.length; i++) {
            expect(layout.at.get(row[i]!)![0]).toBeGreaterThan(layout.at.get(row[i - 1]!)![0])
          }
        }
        for (let k = 1; k < rows.length; k++) {
          const above = Math.max(...rows[k - 1]!.map((id) => layout.at.get(id)![1]))
          for (const id of rows[k]!) expect(layout.at.get(id)![1]).toBeGreaterThan(above)
        }
      })

      it("線どうしが交わらず、線が、ほかの線の文字と、ほかの記号の絵の上を通らない（見本では 0。SPEC 6.6 節）", () => {
        const m = measureLayout(diagram, layout)
        expect(m.edgeCrossings).toBe(0)
        expect(m.labelCrossings).toBe(0)
        // ほかの記号の絵の上を通るのも、交わりに数える（別のつながりに見えるので）
        expect(m.symbolCrossings).toBe(0)
      })

      it("図の横幅は、既定の上限（1200）を超えない（SPEC 6.5 節）", () => {
        expect(layout.size[0] * unitW).toBeLessThanOrEqual(DEFAULT_MAX_WIDTH)
      })

      it("同じ入力からは、同じ置き方", () => {
        const again = layoutDiagram(splitEnds(buildDiagram(usecase).diagram))
        expect([...again.layout.at]).toEqual([...layout.at])
        expect([...again.layout.t]).toEqual([...layout.t])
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
          next: [],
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
    next: [],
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

describe("線の文字（SPEC 7.1 節）", () => {
  const scenes = [system("システムはAをする"), system("Bの場合_システムはCをする")]
  const { diagram, layout } = layoutOf(scenes)
  const edge = diagram.edges.find((e) => e.labels.length > 0)!
  const from = layout.at.get(edge.from)!
  const to = layout.at.get(edge.to)!

  it("文字のある線でつながる記号は、隣に詰めず、文字の分をあける（短い文字は、横 1 升）", () => {
    expect(edge.labels).toEqual(["Bの場合"])
    expect(edgeLabelShape(edge)?.cols).toBe(1)
    expect(to[1]).toBe(from[1])
    expect(to[0] - from[0]).toBe(NODE_SPAN + 1)
    expect(layout.t.get(edgeLabelId(edge))).toBe(0.5)
  })

  it("長い文字は、横 2 升の幅で折り返す", () => {
    const { diagram: d2, layout: l2 } = layoutOf([
      system("システムはAをする"),
      system("在庫がまだ届いていない場合_システムはCをする")
    ])
    const long = d2.edges.find((e) => e.labels.length > 0)!
    expect(edgeLabelShape(long)?.cols).toBe(EDGE_LABEL_SPAN)
    // 基本コースの記号は、置いたあとの探しで縦にずれることがある（SPEC 6.6 節）。順（左から右）は保つ
    const a = l2.at.get(long.from)!
    const b = l2.at.get(long.to)!
    expect(b[0]).toBeGreaterThan(a[0])
    expect(measureLayout(d2, l2).overlaps).toBe(0)
    expect(measureLayout(d2, l2).coveredEnds).toBe(0)
  })

  it("3 行の文字も、記号に重ねず、矢印を隠さずに、線の上に置く", () => {
    const { diagram: d2, layout: l2 } = layoutOf([
      system("システムはAをする"),
      system("ユーザがサインアウトボタンを押下して確かめた場合_システムはCをする")
    ])
    const long = d2.edges.find((e) => e.labels.length > 0)!
    expect(edgeLabelShape(long)!.lines.length).toBeGreaterThanOrEqual(3)
    const m = measureLayout(d2, l2)
    expect(m.overlaps).toBe(0)
    expect(m.coveredEnds).toBe(0)
  })

  it("データの行に t（小数 2 桁）を持ち、元の記号から先の記号へ、まっすぐな 1 本の線を描く", () => {
    const svg = renderSvg(diagram, layout)
    const id = `label:${edge.id}`.replace(/>/g, "&gt;")
    expect(svg).toContain(`{"id":"${id}","kind":"label","t":0.5}`)
    const row = svg
      .split("\n")
      .find((l) => l.includes(`data-id="${edge.id.replace(/>/g, "&gt;")}"`))!
    expect(row).toMatch(/^ {2}<g [^>]*><line /)
    expect(row).not.toMatch(/<path d="M[^"]*" fill="none"/)
    expect(row).toContain("<rect ")
  })

  it("t を変えると、文字だけが線に沿って動く", () => {
    const id = edgeLabelId(edge)
    const moved = { ...layout, t: new Map([[id, 0.25]]) }
    const before = edgeLabelIn(edge, diagram, layout)!.place.center
    const after = edgeLabelIn(edge, diagram, moved)!.place.center
    expect(after.y).toBeCloseTo(before.y, 6)
    expect(after.x).toBeLessThan(before.x)
    expect(edgeRoute(edge, diagram, moved)).toEqual(edgeRoute(edge, diagram, layout))
    expect(renderSvg(diagram, moved)).toContain(`"kind":"label","t":0.25}`)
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

describe("行きと帰りの 2 本の線（SPEC 7.1 節）", () => {
  const nodes: DiagramNode[] = [
    { id: "control:a", kind: "control", label: "システムはAをする" },
    { id: "control:b", kind: "control", label: "システムはBをする" }
  ]
  const pairDiagram = (go: string, back: string): Diagram => ({
    usecase: "x",
    nodes,
    edges: [
      {
        id: "control:a->control:b",
        from: "control:a",
        to: "control:b",
        labels: [go],
        basics: false,
        arrow: true
      },
      {
        id: "control:b->control:a",
        from: "control:b",
        to: "control:a",
        labels: [back],
        basics: false,
        arrow: true
      }
    ],
    placementOrder: [
      { kind: "node", id: "control:a", anchor: null, direction: "right" },
      { kind: "node", id: "control:b", anchor: "control:a", direction: "right" }
    ]
  })
  const fixedLayout = (b: Cell): Layout => ({
    cell: [UNIT_WIDTH, 60],
    size: [b[0] + NODE_SPAN, b[1] + NODE_SPAN],
    at: new Map<string, Cell>([
      ["control:a", [0, 0]],
      ["control:b", b]
    ]),
    t: new Map([
      // 文字は、互いに重ならない t に（それぞれ、元の記号の側）
      ["label:control:a->control:b", 0.3],
      ["label:control:b->control:a", 0.3]
    ])
  })

  it("それぞれを、進む向きの左へ PAIR_OFFSET だけ、平行にずらす", () => {
    const d = pairDiagram("行きの場合", "帰りの場合")
    const l = fixedLayout([6, 0])
    const [go, back] = d.edges as [DiagramEdge, DiagramEdge]
    const p = edgeRoute(go, d, l)!
    const q = edgeRoute(back, d, l)!
    // 右へ進む線の左は、上（画面の y が小さい方）
    expect(p[0]!.y).toBeCloseTo(SYMBOL_CENTER_Y - PAIR_OFFSET, 6)
    expect(p[1]!.y).toBeCloseTo(SYMBOL_CENTER_Y - PAIR_OFFSET, 6)
    expect(q[0]!.y).toBeCloseTo(SYMBOL_CENTER_Y + PAIR_OFFSET, 6)
    const m = measureLayout(d, l)
    expect(m.edgeCrossings).toBe(0)
    expect(m.labelCrossings).toBe(0)
    expect(m.overlaps).toBe(0)
  })

  it("文字の白い下地は、相手の線を隠さない（縦に並ぶ 2 本でも、2 行の文字でも）", () => {
    for (const b of [[8, 0] as Cell, [0, 6] as Cell]) {
      const d = pairDiagram("在庫がまだ届いていない場合の長い条件", "帰りの場合")
      const l = fixedLayout(b)
      const [go, back] = d.edges as [DiagramEdge, DiagramEdge]
      for (const [mine, other] of [
        [go, back],
        [back, go]
      ] as const) {
        const rect = edgeLabelIn(mine, d, l)!.place.rect
        expect(pathHitsRect(edgeRoute(other, d, l)!, rect)).toBe(false)
      }
      expect(measureLayout(d, l).labelCrossings).toBe(0)
    }
  })

  it("置き方は、2 本を交わりに数えず、文字を互いに重ねない", () => {
    const { diagram: d, layout: l } = layoutDiagram(pairDiagram("行きの場合", "帰りの場合"))
    const m = measureLayout(d, l)
    expect(m.overlaps).toBe(0)
    expect(m.coveredEnds).toBe(0)
    expect(m.edgeCrossings + m.labelCrossings + m.symbolCrossings).toBe(0)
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

  it("goals は、元のシーンを置いた直後に置く（元の隣の升を取る）", () => {
    const { layout } = layoutOf([
      sc("basics", "システムはAをする"),
      sc("alternatives", "Pの場合_システムはCをする", ["システムはAをする"]),
      sc("alternatives", "システムはEをする", ["Pの場合_システムはCをする"]),
      sc("goals", "システムはDを出す", ["Pの場合_システムはCをする"])
    ])
    const c = layout.at.get("control:alternatives/Pの場合_システムはCをする")!
    const d = layout.at.get("control:goals/システムはDを出す")!
    // 置いたあとの直しで、縦に半分ずれることと、枝ごと左右に映すことはある（T-3.8、T-3.11）
    expect(Math.abs(d[0] - c[0])).toBe(NODE_SPAN)
    expect(Math.abs(d[1] - c[1])).toBeLessThanOrEqual(1)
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

describe("操作ごとに、行を分ける（SPEC 6.2 節）", () => {
  const user = (key: string, actor: string | null, boundary: string): SceneDef => ({
    ...system(key),
    actor,
    boundary
  })
  const at = (layout: Layout, id: string): Cell => layout.at.get(id)!
  /** 2 つの操作の、短い基本コース（交わりも、名前を通る線も無い） */
  const scenes = (actor2: string | null): SceneDef[] => [
    user("ユーザは申し込む", null, "申し込みの画面"),
    system("システムは申し込みを受け付ける"),
    user("ユーザは承認する", actor2, "承認の画面"),
    system("システムは承認を記録する")
  ]

  it("アクターが違えば、2 つめの操作は、1 つめの行の下に、アクターから左に揃えて始める", () => {
    const { diagram, layout } = layoutOf(scenes("管理者"))
    const m = measureLayout(diagram, layout)
    // 交わりも、名前を通る線も無い図でも、行を分ける
    expect(m.edgeCrossings + m.crossings + m.ownNameCrossings).toBe(0)
    const row1 = [
      "actor:ユーザ",
      "boundary:申し込みの画面",
      "control:basics/システムは申し込みを受け付ける"
    ]
    const row2 = ["actor:管理者", "boundary:承認の画面", "control:basics/システムは承認を記録する"]
    for (const row of [row1, row2]) {
      for (let i = 1; i < row.length; i++) {
        expect(at(layout, row[i]!)[0]).toBeGreaterThan(at(layout, row[i - 1]!)[0])
      }
    }
    const bottom1 = Math.max(...row1.map((id) => at(layout, id)[1]))
    for (const id of row2) expect(at(layout, id)[1]).toBeGreaterThan(bottom1)
    expect(at(layout, "actor:管理者")[0]).toBe(at(layout, "actor:ユーザ")[0])
    // 行は、まっすぐ（同じ升の行）
    for (const row of [row1, row2]) {
      expect(new Set(row.map((id) => at(layout, id)[1])).size).toBe(1)
    }
  })

  it("同じアクターなら、アクターは 1 つのまま、そのアクターから、2 つめの行のバウンダリへ線を引く", () => {
    const { diagram, layout } = layoutOf(scenes(null))
    expect(diagram.nodes.filter((n) => n.kind === "actor").map((n) => n.id)).toEqual([
      "actor:ユーザ"
    ])
    expect(diagram.edges.map((e) => e.id)).toContain("actor:ユーザ->boundary:承認の画面")
    const first = at(layout, "boundary:申し込みの画面")
    const second = at(layout, "boundary:承認の画面")
    // 2 つめの行のバウンダリは、1 つめの行のバウンダリの真下（アクターの右）
    expect(second[0]).toBe(first[0])
    expect(second[1]).toBeGreaterThan(
      at(layout, "control:basics/システムは申し込みを受け付ける")[1]
    )
    expect(at(layout, "control:basics/システムは承認を記録する")[0]).toBeGreaterThan(second[0])
  })

  it("操作が 1 つなら、行の印を付けない", () => {
    const { diagram } = buildDiagram({
      name: "x",
      typeName: "XScenes",
      scenes: scenes("管理者").slice(0, 2)
    })
    expect(diagram.placementOrder.some((s) => s.kind === "node" && s.row === true)).toBe(false)
  })
})
