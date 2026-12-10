import {
  CLIP_RADIUS,
  EDGE_LABEL_CLEARANCE,
  edgeLabelId,
  inflateRect,
  linesCross,
  nodeBoxes,
  pathHitsRect,
  rectsOverlap,
  type Point,
  type Rect
} from "./geometry.js"
import type { Diagram, DiagramEdge, Layout } from "./model.js"
import { edgeLabelIn, edgeRoute } from "./svg.js"

/** 図の中の、文字や絵の範囲 1 つ */
interface Part {
  /** 持ち主（記号の id か、線の id） */
  readonly owner: string
  readonly what: "symbol" | "name" | "label"
  readonly rect: Rect
}

export interface LayoutMeasure {
  /**
   * 記号の絵、名前、線の文字の、持ち主の違うものどうしの重なりの数（R2。0 であること）。
   * 線の文字は、まわりに EDGE_LABEL_CLEARANCE の空きを含めて数える。線の文字が、自分の線の両端の記号に
   * 重なるのも数える
   */
  readonly overlaps: number
  /** 線の文字が、自分の線の両端（矢印）を隠す数。置けない（線が短すぎる）線の文字も数える */
  readonly coveredEnds: number
  /** 線が、両端でない記号の名前の上を通る数（線と、通るものの組の数。R4） */
  readonly crossings: number
  /** 線が、両端でない記号の絵の上を通る数（SPEC 6.6 節では、線どうしの交わりに数える） */
  readonly symbolCrossings: number
  /** 線が、両端の記号の名前の上を通る数 */
  readonly ownNameCrossings: number
  /** 線どうしが交わる組の数（R4） */
  readonly edgeCrossings: number
  /** 線が、ほかの線の文字の上を通る数（SPEC 6.6 節では、線どうしの交わりに数える） */
  readonly labelCrossings: number
}

/** 置き方の重なりと、線の通り方の、1 つずつ（check の知らせに使う。SPEC 8 節） */
export interface LayoutIssues {
  /** 重なる 2 つ（記号の id か、線の文字の id） */
  readonly overlaps: readonly [string, string][]
  /** 矢印を隠すか、置けない線の文字（線の文字の id） */
  readonly coveredEnds: readonly string[]
  /** 交わる 2 本の線（線の id） */
  readonly edgeCrossings: readonly [string, string][]
  /** 線と、その線が上を通る、ほかの線の文字（線の文字の id） */
  readonly labelCrossings: readonly [string, string][]
  /** 線と、その線が上を通る、両端でない記号の絵 */
  readonly symbolCrossings: readonly [string, string][]
  /** 線と、その線が上を通る、両端でない記号の名前 */
  readonly nameCrossings: readonly [string, string][]
  /** 線と、その線が上を通る、両端の記号の名前 */
  readonly ownNameCrossings: readonly [string, string][]
}

/** 置き方の重なりと、線の通り方を、1 つずつ挙げる（SPEC 2 節の R2、R4。6.6 節、7.1 節、7.2 節） */
export function layoutIssues(diagram: Diagram, layout: Layout): LayoutIssues {
  const parts: (Part & { name: string })[] = []
  for (const node of diagram.nodes) {
    const at = layout.at.get(node.id)
    if (!at) continue
    const box = nodeBoxes(node, at, layout.cell[1])
    parts.push({ owner: node.id, name: node.id, what: "symbol", rect: box.symbol })
    parts.push({ owner: node.id, name: node.id, what: "name", rect: box.label })
  }
  const coveredEnds: string[] = []
  for (const edge of diagram.edges) {
    if (edge.labels.length === 0) continue
    const id = edgeLabelId(edge)
    const label = edgeLabelIn(edge, diagram, layout)
    if (!label) {
      coveredEnds.push(id)
      continue
    }
    if (!label.place.clearsEnds) coveredEnds.push(id)
    parts.push({ owner: edge.id, name: id, what: "label", rect: label.place.rect })
  }

  const overlaps: [string, string][] = []
  for (let i = 0; i < parts.length; i++) {
    for (let j = i + 1; j < parts.length; j++) {
      const a = parts[i]
      const b = parts[j]
      if (!a || !b || a.owner === b.owner) continue
      const gap = a.what === "label" || b.what === "label" ? EDGE_LABEL_CLEARANCE : 0
      if (rectsOverlap(inflateRect(a.rect, gap), b.rect)) overlaps.push([a.name, b.name])
    }
  }

  const nameCrossings: [string, string][] = []
  const ownNameCrossings: [string, string][] = []
  const labelCrossings: [string, string][] = []
  const symbolCrossings: [string, string][] = []
  const lines: {
    edge: DiagramEdge
    points: [Point, Point]
    radii: [number, number]
  }[] = []
  for (const edge of diagram.edges) {
    const route = edgeRoute(edge, diagram, layout)
    const from = diagram.nodes.find((n) => n.id === edge.from)
    const to = diagram.nodes.find((n) => n.id === edge.to)
    if (!route || !from || !to) continue
    const [a, b] = route
    if (!a || !b) continue
    lines.push({
      edge,
      points: [a, b],
      radii: [CLIP_RADIUS[from.kind], CLIP_RADIUS[to.kind]]
    })
    for (const part of parts) {
      if (part.owner === edge.id) continue
      const end = part.owner === edge.from || part.owner === edge.to
      if (end && part.what === "symbol") continue
      if (!pathHitsRect(route, part.rect)) continue
      const pair: [string, string] = [edge.id, part.name]
      if (part.what === "label") labelCrossings.push(pair)
      else if (part.what === "symbol") symbolCrossings.push(pair)
      else if (end) ownNameCrossings.push(pair)
      else nameCrossings.push(pair)
    }
  }
  const edgeCrossings: [string, string][] = []
  for (let i = 0; i < lines.length; i++) {
    for (let j = i + 1; j < lines.length; j++) {
      const p = lines[i]
      const q = lines[j]
      if (!p || !q) continue
      const share = [p.edge.from, p.edge.to].some((id) => id === q.edge.from || id === q.edge.to)
      if (linesCross(p.points, p.radii, q.points, q.radii, share)) {
        edgeCrossings.push([p.edge.id, q.edge.id])
      }
    }
  }
  return {
    overlaps,
    coveredEnds,
    edgeCrossings,
    labelCrossings,
    symbolCrossings,
    nameCrossings,
    ownNameCrossings
  }
}

/** 置き方の重なりと、線の通り方を数える（SPEC 2 節の R2、R4。6.6 節、7.1 節、7.2 節） */
export function measureLayout(diagram: Diagram, layout: Layout): LayoutMeasure {
  const i = layoutIssues(diagram, layout)
  return {
    overlaps: i.overlaps.length,
    coveredEnds: i.coveredEnds.length,
    crossings: i.nameCrossings.length,
    symbolCrossings: i.symbolCrossings.length,
    ownNameCrossings: i.ownNameCrossings.length,
    edgeCrossings: i.edgeCrossings.length,
    labelCrossings: i.labelCrossings.length
  }
}
