import {
  EDGE_LABEL_CLEARANCE,
  inflateRect,
  nodeBoxes,
  pathHitsRect,
  pathsCross,
  rectsOverlap,
  type Point,
  type Rect
} from "./geometry.js"
import type { Diagram, Layout } from "./model.js"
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
  /** 線が、両端でない記号の絵か名前の上を通る数（線と、通るものの組の数。R4） */
  readonly crossings: number
  /** 線が、両端の記号の名前の上を通る数 */
  readonly ownNameCrossings: number
  /** 線どうしが交わる組の数（R4） */
  readonly edgeCrossings: number
  /** 線が、ほかの線の文字の上を通る数（SPEC 6.6 節では、線どうしの交わりに数える） */
  readonly labelCrossings: number
}

/** 置き方の重なりと、線の通り方を数える（SPEC 2 節の R2、R4。6.6 節、7.1 節、7.2 節） */
export function measureLayout(diagram: Diagram, layout: Layout): LayoutMeasure {
  const parts: Part[] = []
  for (const node of diagram.nodes) {
    const at = layout.at.get(node.id)
    if (!at) continue
    const box = nodeBoxes(node, at, layout.cell[1])
    parts.push({ owner: node.id, what: "symbol", rect: box.symbol })
    parts.push({ owner: node.id, what: "name", rect: box.label })
  }
  let coveredEnds = 0
  for (const edge of diagram.edges) {
    if (edge.labels.length === 0) continue
    const label = edgeLabelIn(edge, diagram, layout)
    if (!label) {
      coveredEnds++
      continue
    }
    if (!label.place.clearsEnds) coveredEnds++
    parts.push({ owner: edge.id, what: "label", rect: label.place.rect })
  }

  let overlaps = 0
  for (let i = 0; i < parts.length; i++) {
    for (let j = i + 1; j < parts.length; j++) {
      const a = parts[i]
      const b = parts[j]
      if (!a || !b || a.owner === b.owner) continue
      const gap = a.what === "label" || b.what === "label" ? EDGE_LABEL_CLEARANCE : 0
      if (rectsOverlap(inflateRect(a.rect, gap), b.rect)) overlaps++
    }
  }

  let crossings = 0
  let ownNameCrossings = 0
  let labelCrossings = 0
  const routes: Point[][] = []
  for (const edge of diagram.edges) {
    const route = edgeRoute(edge, diagram, layout)
    if (!route) continue
    routes.push(route)
    for (const part of parts) {
      if (part.owner === edge.id) continue
      const end = part.owner === edge.from || part.owner === edge.to
      if (end && part.what === "symbol") continue
      if (!pathHitsRect(route, part.rect)) continue
      if (part.what === "label") labelCrossings++
      else if (end) ownNameCrossings++
      else crossings++
    }
  }
  let edgeCrossings = 0
  for (let i = 0; i < routes.length; i++) {
    for (let j = i + 1; j < routes.length; j++) {
      const p = routes[i]
      const q = routes[j]
      if (p && q && pathsCross(p, q)) edgeCrossings++
    }
  }
  return { overlaps, coveredEnds, crossings, ownNameCrossings, edgeCrossings, labelCrossings }
}
