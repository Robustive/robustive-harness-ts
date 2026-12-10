import {
  CELL_WIDTH,
  cellHeightFor,
  nodeBoxes,
  segmentHitsRect,
  symbolCenter,
  type NodeBoxes,
  type Point
} from "./geometry.js"
import type { Cell, Diagram, DiagramNode, Layout, PlacementStep } from "./model.js"

const OFFSETS: Readonly<Record<PlacementStep["direction"], Cell>> = {
  right: [1, 0],
  rightDown: [1, 1],
  down: [0, 1],
  left: [-1, 0],
  up: [0, -1]
}

/** 線が、ほかの記号や名前の上を通るときの重み。距離より、ずっと重い */
const CROSSING_COST = 100
/** 線が、その線の両端の記号の名前を通るときの重み */
const OWN_LABEL_COST = 2
/** 右へ流したいのに、元の記号より左（か同じ列）に置くときの重み */
const BACKWARD_COST = 6
/** 探す範囲の、置いた記号の外への広がり */
const SEARCH_MARGIN = 2

const keyOf = (c: number, r: number): string => `${c},${r}`

/**
 * 初めの置き方（SPEC 6.1 節、6.2 節）。1 升に 1 つ。置いたあと、空の列と行を詰める。
 * 線が、ほかの記号の升の上を通りにくい升を、重みの小さい順で選ぶ（R4 は努力）。
 */
export function layoutDiagram(diagram: Diagram): Layout {
  const cellHeight = cellHeightFor(diagram)
  const nodeById = new Map<string, DiagramNode>(diagram.nodes.map((n) => [n.id, n]))
  const neighbors = new Map<string, string[]>()
  for (const edge of diagram.edges) {
    for (const [a, b] of [
      [edge.from, edge.to],
      [edge.to, edge.from]
    ] as const) {
      const list = neighbors.get(a) ?? []
      if (!list.includes(b)) list.push(b)
      neighbors.set(a, list)
    }
  }

  const pos = new Map<string, Cell>()
  const boxes = new Map<string, NodeBoxes>()
  const occupied = new Set<string>()

  const place = (id: string, cell: Cell): void => {
    const node = nodeById.get(id)
    if (!node) return
    pos.set(id, cell)
    boxes.set(id, nodeBoxes(node, cell, cellHeight))
    occupied.add(keyOf(cell[0], cell[1]))
  }

  const center = (cell: Cell): Point => symbolCenter(cell, cellHeight)

  /**
   * 升に置いたときの、線の重なりの重み。
   * - この記号の線が、ほかの記号の絵か名前の上を通る: CROSSING_COST
   * - 置いた記号どうしの線が、この記号の絵か名前の上を通る: CROSSING_COST
   * - この記号の線が、両端の記号の名前を通る: OWN_LABEL_COST（名前は記号の下にあるので、下へ向かう線は、
   *   ほぼ必ず通る。重くすると、代替コースを右下に置く決まり（SPEC 6.2 節）が守れない）
   */
  const crossingCost = (id: string, node: DiagramNode, cell: Cell): number => {
    const here = center(cell)
    const mine = nodeBoxes(node, cell, cellHeight)
    let cost = 0
    for (const other of neighbors.get(id) ?? []) {
      const at = pos.get(other)
      if (!at) continue
      const there = center(at)
      for (const [boxId, box] of boxes) {
        if (boxId === other) {
          if (segmentHitsRect(here, there, box.label)) cost += OWN_LABEL_COST
        } else if (
          segmentHitsRect(here, there, box.symbol) ||
          segmentHitsRect(here, there, box.label)
        ) {
          cost += CROSSING_COST
        }
      }
      if (segmentHitsRect(here, there, mine.label)) cost += OWN_LABEL_COST
    }
    for (const edge of diagram.edges) {
      const a = pos.get(edge.from)
      const b = pos.get(edge.to)
      if (!a || !b || edge.from === id || edge.to === id) continue
      const pa = center(a)
      const pb = center(b)
      if (segmentHitsRect(pa, pb, mine.symbol) || segmentHitsRect(pa, pb, mine.label)) {
        cost += CROSSING_COST
      }
    }
    return cost
  }

  for (const step of diagram.placementOrder) {
    const node = nodeById.get(step.id)
    if (!node || pos.has(step.id)) continue
    const anchorCell = step.anchor === null ? undefined : pos.get(step.anchor)

    let preferred: Cell
    if (anchorCell) {
      const [dc, dr] = OFFSETS[step.direction]
      preferred = [anchorCell[0] + dc, anchorCell[1] + dr]
    } else if (pos.size === 0) {
      preferred = [0, 0]
    } else {
      // 元の無い記号は、置いた記号の下の行の、左から
      let minCol = Infinity
      let maxRow = -Infinity
      for (const [c, r] of pos.values()) {
        minCol = Math.min(minCol, c)
        maxRow = Math.max(maxRow, r)
      }
      preferred = [minCol, maxRow + 1]
    }

    let minC = preferred[0]
    let maxC = preferred[0]
    let minR = preferred[1]
    let maxR = preferred[1]
    for (const [c, r] of pos.values()) {
      minC = Math.min(minC, c)
      maxC = Math.max(maxC, c)
      minR = Math.min(minR, r)
      maxR = Math.max(maxR, r)
    }

    // 重みが同じなら、望む升に近い方。それも同じなら、行、列の順に見て先の方（決まった結果になる）
    let best: { cell: Cell; cost: number; near: number } | null = null
    for (let r = minR - SEARCH_MARGIN; r <= maxR + SEARCH_MARGIN; r++) {
      for (let c = minC - SEARCH_MARGIN; c <= maxC + SEARCH_MARGIN; c++) {
        if (occupied.has(keyOf(c, r))) continue
        const cell: Cell = [c, r]
        const near = Math.abs(c - preferred[0]) + Math.abs(r - preferred[1])
        let cost = Math.abs(c - preferred[0]) * 2 + Math.abs(r - preferred[1]) * 3
        if (
          anchorCell &&
          (step.direction === "right" || step.direction === "rightDown") &&
          c <= anchorCell[0]
        ) {
          cost += BACKWARD_COST
        }
        if (best !== null && cost > best.cost) continue
        cost += crossingCost(step.id, node, cell)
        if (best === null || cost < best.cost || (cost === best.cost && near < best.near)) {
          best = { cell, cost, near }
        }
      }
    }
    if (best) place(step.id, best.cell)
  }

  return compact(pos, cellHeight)
}

/** 空の列と行を詰め、左上を (0, 0) にする */
function compact(pos: ReadonlyMap<string, Cell>, cellHeight: number): Layout {
  const cols = [...new Set([...pos.values()].map(([c]) => c))].sort((a, b) => a - b)
  const rows = [...new Set([...pos.values()].map(([, r]) => r))].sort((a, b) => a - b)
  const colIndex = new Map(cols.map((c, i) => [c, i]))
  const rowIndex = new Map(rows.map((r, i) => [r, i]))
  const at = new Map<string, Cell>()
  for (const [id, [c, r]] of pos) at.set(id, [colIndex.get(c) ?? 0, rowIndex.get(r) ?? 0])
  return {
    cell: [CELL_WIDTH, cellHeight],
    size: [Math.max(cols.length, 1), Math.max(rows.length, 1)],
    at
  }
}
