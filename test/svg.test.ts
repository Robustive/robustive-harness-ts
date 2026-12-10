import { describe, expect, it } from "vitest"
import { UNIT_WIDTH, nodeBoxes } from "../src/core/geometry.js"
import type { Cell, Diagram, DiagramEdge, Layout } from "../src/core/model.js"
import { JUMP_RADIUS, edgeJumps, renderSvg } from "../src/core/svg.js"

/** 4 つのコントロールを、四隅に置き、対角の 2 本の線を交わらせる */
function crossing(firstBasics: boolean, secondBasics: boolean): { d: Diagram; l: Layout } {
  const node = (id: string) => ({ id, kind: "control" as const, label: id })
  const edge = (from: string, to: string, basics: boolean): DiagramEdge => ({
    id: `${from}->${to}`,
    from,
    to,
    labels: [],
    basics,
    arrow: true
  })
  const d: Diagram = {
    usecase: "x",
    nodes: ["control:a", "control:b", "control:c", "control:d"].map(node),
    edges: [
      edge("control:a", "control:d", firstBasics),
      edge("control:b", "control:c", secondBasics)
    ],
    placementOrder: []
  }
  const at = new Map<string, Cell>([
    ["control:a", [0, 0]],
    ["control:b", [6, 0]],
    ["control:c", [0, 6]],
    ["control:d", [6, 6]]
  ])
  return { d, l: { cell: [UNIT_WIDTH, 60], size: [8, 8], at, t: new Map() } }
}

/** 線の id の行（絵） */
function edgeRow(svg: string, id: string): string {
  return svg.split("\n").find((l) => l.includes(`data-id="${id.replace(/>/g, "&gt;")}"`)) ?? ""
}

describe("線のジャンプ（SPEC 7.2 節）", () => {
  it("どちらも基本コースでなければ、id が後の線が、半円で飛び越える", () => {
    const { d, l } = crossing(false, false)
    const jumps = edgeJumps(d, l)
    expect([...jumps.keys()]).toEqual(["control:b->control:c"])
    const svg = renderSvg(d, l)
    const later = edgeRow(svg, "control:b->control:c")
    expect(later).toMatch(
      new RegExp(`<path d="M[^"]*A${JUMP_RADIUS} ${JUMP_RADIUS} 0 0 1 [^"]*" fill="none"`)
    )
    expect(later).not.toContain("<line ")
    expect(edgeRow(svg, "control:a->control:d")).toContain("<line ")
  })

  it("基本コースの線は、飛び越えない（基本コースでない方が飛び越える）", () => {
    const { d, l } = crossing(false, true)
    expect([...edgeJumps(d, l).keys()]).toEqual(["control:a->control:d"])
    const svg = renderSvg(d, l)
    expect(edgeRow(svg, "control:b->control:c")).toContain("<line ")
    expect(edgeRow(svg, "control:a->control:d")).toContain(`A${JUMP_RADIUS} ${JUMP_RADIUS}`)
  })

  it("半円は、交わる点を中心に、進む向きの左へふくらむ", () => {
    const { d, l } = crossing(false, false)
    const row = edgeRow(renderSvg(d, l), "control:b->control:c")
    // 右上から左下へ進む線。交わる点は、図の中ほど (256, 216)
    const m = /L([\d.]+) ([\d.]+)A6 6 0 0 1 ([\d.]+) ([\d.]+)/.exec(row)
    expect(m).not.toBeNull()
    const [x1, y1, x2, y2] = m!.slice(1).map(Number) as [number, number, number, number]
    expect((x1 + x2) / 2).toBeCloseTo(256, 0)
    expect((y1 + y2) / 2).toBeCloseTo(216, 0)
    expect(Math.hypot(x2 - x1, y2 - y1)).toBeCloseTo(JUMP_RADIUS * 2, 0)
  })

  it("交わる点が、線の文字に近ければ、ジャンプを出さない", () => {
    const { d, l } = crossing(false, false)
    const labelled: Diagram = {
      ...d,
      edges: d.edges.map((e) => (e.id === "control:a->control:d" ? { ...e, labels: ["条件"] } : e))
    }
    const layout = { ...l, t: new Map([["label:control:a->control:d", 0.5]]) }
    expect(edgeJumps(labelled, layout).size).toBe(0)
  })

  it("交わりの無い図には、ジャンプを出さない", () => {
    const { d, l } = crossing(false, false)
    const one: Diagram = { ...d, edges: d.edges.slice(0, 1) }
    expect(edgeJumps(one, l).size).toBe(0)
    expect(renderSvg(one, l)).not.toContain(" A")
  })
})

describe("名前を記号の横に出す（SPEC 6.6 節）", () => {
  const { d, l } = crossing(false, false)
  const sided: Diagram = {
    ...d,
    nodes: d.nodes.map((n) =>
      n.id === "control:a"
        ? { ...n, labelSide: "right" as const }
        : n.id === "control:b"
          ? { ...n, labelSide: "left" as const }
          : n
    )
  }

  it("右は左寄せ、左は右寄せ。縦は記号の真ん中。データの行は name に left か right", () => {
    const svg = renderSvg(sided, l)
    expect(svg).toContain(
      `{"id":"control:a","kind":"control","at":[0,0],"label":"control:a","name":"right"}`
    )
    expect(svg).toContain(
      `{"id":"control:b","kind":"control","at":[6,0],"label":"control:b","name":"left"}`
    )
    const a = edgeRow(svg, "control:a")
    const b = edgeRow(svg, "control:b")
    expect(a).toContain(`text-anchor="start"`)
    expect(b).toContain(`text-anchor="end"`)
    expect(edgeRow(svg, "control:c")).toContain(`text-anchor="middle"`)
  })

  it("名前の範囲は、記号の絵の横に並び、縦は記号の真ん中に合う", () => {
    const node = sided.nodes.find((n) => n.id === "control:a")!
    const right = nodeBoxes(node, [0, 0], 60)
    expect(right.label.x).toBeGreaterThan(right.symbol.x + right.symbol.w)
    const mid = (r: { y: number; h: number }) => r.y + r.h / 2
    expect(Math.abs(mid(right.label) - mid(right.symbol))).toBeLessThan(1)
    const left = nodeBoxes({ ...node, labelSide: "left" }, [4, 0], 60)
    expect(left.label.x + left.label.w).toBeLessThan(left.symbol.x)
  })
})
