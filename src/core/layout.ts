import {
  BASE_CELL_HEIGHT,
  CELL_WIDTH,
  LABEL_PADDING_BOTTOM,
  LABEL_TOP,
  LINE_HEIGHT,
  nodeBoxes,
  nodeLabelLines,
  segmentHitsRect,
  segmentsCross,
  symbolCenter,
  type NodeBoxes,
  type Point
} from "./geometry.js"
import {
  compareStrings,
  type Cell,
  type Diagram,
  type DiagramEdge,
  type DiagramNode,
  type Direction,
  type Layout
} from "./model.js"

const OFFSETS: Readonly<Record<Direction, Cell>> = {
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
/** 共有するエンティティと、コントロールの、升の数で測った遠さの上限。隣の升（縦、横、斜め）まで（SPEC 4.5 節の (c)） */
const ENTITY_SHARE_REACH = 1

const keyOf = (c: number, r: number): string => `${c},${r}`

export interface LayoutResult {
  /** エンティティの記号と線を足した、図の中身（id の順） */
  readonly diagram: Diagram
  readonly layout: Layout
}

/** エンティティの組（同じ名前を共有する記号 1 つ） */
interface EntityGroup {
  readonly id: string
  readonly name: string
  readonly controls: string[]
}

/**
 * 初めの置き方（SPEC 6.1 節、6.2 節）。1 升に 1 つ。置いたあと、空の列と行を詰める。
 * 線が、ほかの記号の升の上を通りにくい升を、重みの小さい順で選ぶ（R4 は努力）。
 * エンティティは、ここで組み分ける（共有か、分けるか。SPEC 4.5 節）。だから、記号と線の一覧も返す。
 */
export function layoutDiagram(diagram: Diagram): LayoutResult {
  const cellHeight = cellHeightOf(diagram)
  const nodeById = new Map<string, DiagramNode>(diagram.nodes.map((n) => [n.id, n]))
  const edges: DiagramEdge[] = [...diagram.edges]
  const neighbors = new Map<string, string[]>()
  const link = (a: string, b: string): void => {
    for (const [x, y] of [
      [a, b],
      [b, a]
    ] as const) {
      const list = neighbors.get(x) ?? []
      if (!list.includes(y)) list.push(y)
      neighbors.set(x, list)
    }
  }
  for (const edge of edges) link(edge.from, edge.to)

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

  // 置く間は、名前は記号の下として計る（エンティティの名前を上に出すかは、置いたあとで決める）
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
    for (const edge of edges) {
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

  /** 記号を、anchor の direction の向きを望んで、重みの最も小さい空いた升に置く */
  const placeNear = (id: string, anchor: string | null, direction: Direction): void => {
    const node = nodeById.get(id)
    if (!node || pos.has(id)) return
    const anchorCell = anchor === null ? undefined : pos.get(anchor)

    let preferred: Cell
    if (anchorCell) {
      const [dc, dr] = OFFSETS[direction]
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
          (direction === "right" || direction === "rightDown") &&
          c <= anchorCell[0]
        ) {
          cost += BACKWARD_COST
        }
        if (best !== null && cost > best.cost) continue
        cost += crossingCost(id, node, cell)
        if (best === null || cost < best.cost || (cost === best.cost && near < best.near)) {
          best = { cell, cost, near }
        }
      }
    }
    if (best) place(id, best.cell)
  }

  /**
   * 置いたエンティティ group から、コントロールへ線を引くと、混み合うか（SPEC 4.5 節）。
   * (a) ほかの記号か、その名前の上を通る、(b) ほかの線と交わる、(c) 隣の升より遠い
   */
  const crowded = (group: EntityGroup, control: string): boolean => {
    const ga = pos.get(group.id)
    const ca = pos.get(control)
    if (!ga || !ca) return true
    if (Math.max(Math.abs(ga[0] - ca[0]), Math.abs(ga[1] - ca[1])) > ENTITY_SHARE_REACH) {
      return true
    }
    const a = center(ga)
    const b = center(ca)
    for (const [id, box] of boxes) {
      if (id === group.id || id === control) continue
      if (segmentHitsRect(a, b, box.symbol) || segmentHitsRect(a, b, box.label)) return true
    }
    for (const edge of edges) {
      if (edge.from === group.id || edge.to === group.id) continue
      if (edge.from === control || edge.to === control) continue
      const pa = pos.get(edge.from)
      const pb = pos.get(edge.to)
      if (!pa || !pb) continue
      if (segmentsCross(a, b, center(pa), center(pb))) return true
    }
    return false
  }

  const groups: EntityGroup[] = []
  const addEntityEdge = (control: string, entity: string): void => {
    const id = `${control}->${entity}`
    if (edges.some((e) => e.id === id)) return
    edges.push({ id, from: control, to: entity, labels: [], basics: false, arrow: false })
    link(control, entity)
  }

  for (const step of diagram.placementOrder) {
    if (step.kind === "node") {
      placeNear(step.id, step.anchor, step.direction)
      continue
    }
    // エンティティ: 同じ名前の組のうち、混み合わない初めの組を共有する。無ければ、新しい組を、コントロールの上に
    const same = groups.filter((g) => g.name === step.name)
    if (same.some((g) => g.controls.includes(step.control))) continue
    const shared = same.find((g) => !crowded(g, step.control))
    if (shared) {
      shared.controls.push(step.control)
      addEntityEdge(step.control, shared.id)
      continue
    }
    // id は、組の初めのコントロールから作る（SPEC 5 節）。`control:` を除いた `<コース>/<シーンの鍵>`
    const group: EntityGroup = {
      id: `entity:${step.name}@${step.control.replace(/^control:/, "")}`,
      name: step.name,
      controls: [step.control]
    }
    groups.push(group)
    nodeById.set(group.id, { id: group.id, kind: "entity", label: step.name })
    addEntityEdge(step.control, group.id)
    placeNear(group.id, step.control, "up")
  }

  const layout = compact(pos, cellHeight)

  // エンティティの名前は、線の来る側と反対に出す: 下から来る線が、上から来る線より多ければ、上に
  const nodes: DiagramNode[] = diagram.nodes.map((n) => n)
  for (const group of groups) {
    const at = layout.at.get(group.id)
    let below = 0
    let above = 0
    for (const control of group.controls) {
      const ca = layout.at.get(control)
      if (!at || !ca) continue
      if (ca[1] > at[1]) below++
      else if (ca[1] < at[1]) above++
    }
    const node: DiagramNode = {
      id: group.id,
      kind: "entity",
      label: group.name,
      for: [...group.controls].sort(compareStrings)
    }
    nodes.push(below > above ? { ...node, labelAbove: true } : node)
  }

  return {
    diagram: {
      usecase: diagram.usecase,
      nodes: nodes.sort((a, b) => compareStrings(a.id, b.id)),
      edges: edges.sort((a, b) => compareStrings(a.id, b.id)),
      placementOrder: diagram.placementOrder
    },
    layout
  }
}

/** すべての名前（エンティティの名前を含む）が収まる、升の高さ */
function cellHeightOf(diagram: Diagram): number {
  let lines = 0
  for (const node of diagram.nodes) lines = Math.max(lines, nodeLabelLines(node).length)
  for (const step of diagram.placementOrder) {
    if (step.kind !== "entity") continue
    const probe: DiagramNode = { id: "", kind: "entity", label: step.name }
    lines = Math.max(lines, nodeLabelLines(probe).length)
  }
  return Math.max(BASE_CELL_HEIGHT, LABEL_TOP + lines * LINE_HEIGHT + LABEL_PADDING_BOTTOM)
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
