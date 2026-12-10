import {
  NODE_SPAN,
  UNIT_WIDTH,
  blockRect,
  edgeLabelCenter,
  edgeLabelId,
  edgeLabelRect,
  edgeLabelShape,
  nodeBoxes,
  nodeLabelLines,
  pathHitsRect,
  pathsCross,
  rectCenter,
  symbolCenter,
  unitHeightFor,
  type EdgeLabelShape,
  type NodeBoxes,
  type Point,
  type Rect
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

/** 向きごとの、記号の升 1 つ分の動き（細かい升の数は、NODE_SPAN 倍） */
const OFFSETS: Readonly<Record<Direction, Cell>> = {
  right: [1, 0],
  rightDown: [1, 1],
  down: [0, 1],
  left: [-1, 0],
  up: [0, -1]
}

/** 線が、ほかの記号、名前、線の文字の上を通るときの重み。距離より、ずっと重い */
const CROSSING_COST = 100
/** 線が、その線の両端の記号の名前を通るときの重み */
const OWN_LABEL_COST = 2
/**
 * 線の文字の升を選ぶとき、線が両端の記号の名前を通る重み。記号を置くときより重い
 * （文字の升は、少し横にずらせば、名前を避けられることが多い）
 */
const LABEL_OWN_NAME_COST = 8
/** 右へ流したいのに、元の記号より左（か同じ列）に置くときの重み */
const BACKWARD_COST = 6
/** 文字のある線の、両端の記号の間に、文字の升が空いていないときの重み */
const LABEL_ROOM_COST = 30
/** 文字の升に寄り道して、線が長くなるときの重み（細かい升の幅 1 つ分あたり） */
const DETOUR_COST = 2
/** 望む升から、横に 1 つ離れる重み */
const COLUMN_COST = 1
/** 望む升から、縦に 1 つ離れる重み */
const ROW_COST = 1.5
/** 置いたあとの直しで、動かす先を探す範囲（細かい升の数）と、繰り返す回数の上限 */
const REPAIR_RADIUS = 8
const REPAIR_ROUNDS = 3
/** 探す範囲の、置いたものの外への広がり（細かい升の数） */
const SEARCH_MARGIN = 4
/**
 * 共有するエンティティと、コントロールの、記号の升の間の空き（細かい升の数）の上限（SPEC 4.5 節の (c)）。
 * 隣の記号の升（縦、横、斜め）まで。縦は、線の文字の行 1 つ分の空きを許す
 */
const ENTITY_SHARE_GAP: Cell = [0, 1]

const keyOf = (c: number, r: number): string => `${c},${r}`

export interface LayoutResult {
  /** エンティティの記号と線を足した、図の中身（id の順） */
  readonly diagram: Diagram
  /** 記号と線の文字の升（細かい升。SPEC 6.1 節、7.1 節） */
  readonly layout: Layout
}

/** エンティティの組（同じ名前を共有する記号 1 つ） */
interface EntityGroup {
  readonly id: string
  readonly name: string
  readonly controls: string[]
}

/** 格子に置いたもの（記号か、線の文字）の、左上の升と大きさ */
interface Item {
  readonly cell: Cell
  readonly cols: number
  readonly rows: number
}

/**
 * 初めの置き方（SPEC 6.1 節、6.2 節、7.1 節）。記号と線の文字は、細かい升の格子に、互いに重ならずに置く。
 * 置いたあと、空の列と行を詰める。
 * 線が、ほかの記号や文字の上を通りにくい升を、重みの小さい順で選ぶ（R4 は努力）。
 * エンティティは、ここで組み分ける（共有か、分けるか。SPEC 4.5 節）。だから、記号と線の一覧も返す。
 */
export function layoutDiagram(diagram: Diagram): LayoutResult {
  const unitHeight = unitHeightOf(diagram)
  const nodeById = new Map<string, DiagramNode>(diagram.nodes.map((n) => [n.id, n]))
  const edges: DiagramEdge[] = []
  const edgesOf = new Map<string, DiagramEdge[]>()
  const addEdge = (edge: DiagramEdge): void => {
    edges.push(edge)
    for (const end of [edge.from, edge.to]) {
      const list = edgesOf.get(end) ?? []
      list.push(edge)
      edgesOf.set(end, list)
    }
  }
  for (const edge of diagram.edges) addEdge(edge)

  /** 文字のある線の、文字の形（線の id から） */
  const shapes = new Map<string, EdgeLabelShape>()
  for (const edge of edges) {
    const shape = edgeLabelShape(edge, unitHeight)
    if (shape) shapes.set(edge.id, shape)
  }

  const items = new Map<string, Item>()
  const owner = new Map<string, string>()
  /** 記号の絵と名前の範囲 */
  const boxes = new Map<string, NodeBoxes>()
  /** 線の文字の下地の範囲（線の id から） */
  const labelRects = new Map<string, Rect>()
  /** 線の文字の升の中心（線の id から） */
  const labelCenters = new Map<string, Point>()

  const isFree = (cell: Cell, cols: number, rows: number): boolean => {
    for (let r = cell[1]; r < cell[1] + rows; r++) {
      for (let c = cell[0]; c < cell[0] + cols; c++) if (owner.has(keyOf(c, r))) return false
    }
    return true
  }
  const occupy = (id: string, cell: Cell, cols: number, rows: number): void => {
    items.set(id, { cell, cols, rows })
    for (let r = cell[1]; r < cell[1] + rows; r++) {
      for (let c = cell[0]; c < cell[0] + cols; c++) owner.set(keyOf(c, r), id)
    }
  }
  /** 置いたものの範囲（左、上、右の外、下の外） */
  const bounds = (): [number, number, number, number] => {
    let minC = Infinity
    let minR = Infinity
    let maxC = -Infinity
    let maxR = -Infinity
    for (const { cell, cols, rows } of items.values()) {
      minC = Math.min(minC, cell[0])
      minR = Math.min(minR, cell[1])
      maxC = Math.max(maxC, cell[0] + cols)
      maxR = Math.max(maxR, cell[1] + rows)
    }
    return items.size === 0 ? [0, 0, 0, 0] : [minC, minR, maxC, maxR]
  }

  // 置く間は、名前は記号の下として計る（エンティティの名前を上に出すかは、置いたあとで決める）
  const centerAt = (cell: Cell): Point => symbolCenter(cell, unitHeight)
  const centerOf = (id: string): Point | undefined => {
    const item = items.get(id)
    return item ? centerAt(item.cell) : undefined
  }

  /** 線の道（元の記号の中心、文字の升の中心、先の記号の中心）。override は、まだ置いていない記号の仮の升 */
  const routeOf = (edge: DiagramEdge, override?: { id: string; cell: Cell }): Point[] | null => {
    const at = (id: string): Point | undefined =>
      override !== undefined && override.id === id ? centerAt(override.cell) : centerOf(id)
    const a = at(edge.from)
    const b = at(edge.to)
    if (!a || !b) return null
    const m = labelCenters.get(edge.id)
    return m ? [a, m, b] : [a, b]
  }

  /**
   * 線の道の重み。両端でない記号の絵か名前、ほかの線の文字を通る: CROSSING_COST。
   * 両端の記号の名前を通る: OWN_LABEL_COST（名前は記号の下にあるので、下へ向かう線は、ほぼ必ず通る）
   */
  const routeCost = (
    edge: DiagramEdge,
    route: readonly Point[],
    extra?: { id: string; boxes: NodeBoxes },
    ownLabelCost = OWN_LABEL_COST
  ): number => {
    let cost = 0
    const check = (id: string, box: NodeBoxes): void => {
      if (id === edge.from || id === edge.to) {
        if (pathHitsRect(route, box.label)) cost += ownLabelCost
      } else if (pathHitsRect(route, box.symbol) || pathHitsRect(route, box.label)) {
        cost += CROSSING_COST
      }
    }
    for (const [id, box] of boxes) check(id, box)
    if (extra) check(extra.id, extra.boxes)
    for (const [edgeId, rect] of labelRects) {
      if (edgeId !== edge.id && pathHitsRect(route, rect)) cost += CROSSING_COST
    }
    return cost
  }

  /** 置いたものの、線の道（両端を置いた線） */
  const placedRoutes = (): { edge: DiagramEdge; route: Point[] }[] => {
    const out: { edge: DiagramEdge; route: Point[] }[] = []
    for (const edge of edges) {
      const route = routeOf(edge)
      if (route) out.push({ edge, route })
    }
    return out
  }

  /** a と b の間に、線の文字の升（shape の大きさ）が空いているか。skip の範囲は、空きと見なさない */
  const hasLabelRoom = (a: Point, b: Point, shape: EdgeLabelShape, skip: Item): boolean => {
    const { cols, rows } = shape
    const minX = Math.min(a.x, b.x)
    const maxX = Math.max(a.x, b.x)
    const minY = Math.min(a.y, b.y)
    const maxY = Math.max(a.y, b.y)
    const slackX = UNIT_WIDTH / 2
    const slackY = unitHeight / 2
    for (let r = Math.floor(minY / unitHeight) - rows; r <= Math.ceil(maxY / unitHeight); r++) {
      for (let c = Math.floor(minX / UNIT_WIDTH) - cols; c <= Math.ceil(maxX / UNIT_WIDTH); c++) {
        const center = rectCenter(blockRect([c, r], cols, rows, unitHeight))
        if (center.x < minX - slackX || center.x > maxX + slackX) continue
        if (center.y < minY - slackY || center.y > maxY + slackY) continue
        if (!isFree([c, r], cols, rows)) continue
        const overlapsSkip =
          c < skip.cell[0] + skip.cols &&
          skip.cell[0] < c + cols &&
          r < skip.cell[1] + skip.rows &&
          skip.cell[1] < r + rows
        if (!overlapsSkip) return true
      }
    }
    return false
  }

  /** 線の文字を、両端の記号の間の、重みの最も小さい空いた升に置く */
  const placeLabel = (edge: DiagramEdge): void => {
    const shape = shapes.get(edge.id)
    const a = centerOf(edge.from)
    const b = centerOf(edge.to)
    if (!shape || !a || !b || labelCenters.has(edge.id)) return
    const { cols, rows } = shape
    const mid: Point = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
    const preferred: Cell = [
      Math.round(mid.x / UNIT_WIDTH - cols / 2),
      Math.round(mid.y / unitHeight - rows / 2)
    ]
    const straight = Math.hypot(b.x - a.x, b.y - a.y)
    const others = placedRoutes().filter((p) => p.edge.id !== edge.id)
    const [minC, minR, maxC, maxR] = bounds()
    let best: { cell: Cell; cost: number } | null = null
    for (
      let r = Math.min(minR, preferred[1]) - SEARCH_MARGIN;
      r <= Math.max(maxR, preferred[1]) + SEARCH_MARGIN;
      r++
    ) {
      for (
        let c = Math.min(minC, preferred[0]) - SEARCH_MARGIN;
        c <= Math.max(maxC, preferred[0]) + SEARCH_MARGIN;
        c++
      ) {
        const cell: Cell = [c, r]
        let cost = Math.abs(c - preferred[0]) * COLUMN_COST + Math.abs(r - preferred[1]) * ROW_COST
        if (best !== null && cost > best.cost) continue
        if (!isFree(cell, cols, rows)) continue
        const m = edgeLabelCenter(shape, cell, unitHeight)
        const length = Math.hypot(m.x - a.x, m.y - a.y) + Math.hypot(b.x - m.x, b.y - m.y)
        cost += ((length - straight) / UNIT_WIDTH) * DETOUR_COST
        if (best !== null && cost > best.cost) continue
        cost += routeCost(edge, [a, m, b], undefined, LABEL_OWN_NAME_COST)
        const rect = edgeLabelRect(shape, cell, unitHeight)
        for (const other of others) if (pathHitsRect(other.route, rect)) cost += CROSSING_COST
        if (best === null || cost < best.cost) best = { cell, cost }
      }
    }
    if (!best) return
    occupy(edgeLabelId(edge), best.cell, cols, rows)
    labelRects.set(edge.id, edgeLabelRect(shape, best.cell, unitHeight))
    labelCenters.set(edge.id, edgeLabelCenter(shape, best.cell, unitHeight))
  }

  /** 記号を置き、両端がそろった、文字のある線の文字を置く（線の id の順） */
  const place = (id: string, cell: Cell): void => {
    const node = nodeById.get(id)
    if (!node) return
    occupy(id, cell, NODE_SPAN, NODE_SPAN)
    boxes.set(id, nodeBoxes(node, cell, unitHeight))
    const mine = [...(edgesOf.get(id) ?? [])].sort((x, y) => compareStrings(x.id, y.id))
    for (const edge of mine) if (shapes.has(edge.id)) placeLabel(edge)
  }

  /** anchor と id の間の、文字のある線の、文字の升の横と縦の数（無ければ 0） */
  const labelSizeBetween = (id: string, anchor: string): Cell => {
    let cols = 0
    let rows = 0
    for (const edge of edgesOf.get(id) ?? []) {
      const other = edge.from === id ? edge.to : edge.from
      const shape = shapes.get(edge.id)
      if (other !== anchor || !shape) continue
      cols = Math.max(cols, shape.cols)
      rows = Math.max(rows, shape.rows)
    }
    return [cols, rows]
  }

  /** 記号を、anchor の direction の向きを望んで、重みの最も小さい空いた升に置く */
  const placeNear = (id: string, anchor: string | null, direction: Direction): void => {
    const node = nodeById.get(id)
    if (!node || items.has(id)) return
    const anchorItem = anchor === null ? undefined : items.get(anchor)

    let preferred: Cell
    if (anchorItem && anchor !== null) {
      // 文字のある線でつながる記号は、隣に詰めず、文字の分をあける（SPEC 7.1 節）
      const [gapC, rows] = labelSizeBetween(id, anchor)
      const [dc, dr] = OFFSETS[direction]
      preferred = [
        anchorItem.cell[0] + dc * (NODE_SPAN + gapC),
        anchorItem.cell[1] + dr * (NODE_SPAN + (dc === 0 || direction === "rightDown" ? rows : 0))
      ]
    } else if (items.size === 0) {
      preferred = [0, 0]
    } else {
      // 元の無い記号は、置いたものの下の行の、左から
      const [minC, , , maxR] = bounds()
      preferred = [minC, maxR + 1]
    }

    const [minC, minR, maxC, maxR] = bounds()
    const routes = placedRoutes()
    const myEdges = (edgesOf.get(id) ?? []).filter((e) => {
      const other = e.from === id ? e.to : e.from
      return items.has(other)
    })

    // 重みが同じなら、望む升に近い方。それも同じなら、行、列の順に見て先の方（決まった結果になる）
    // 記号の列は、望む升と同じ偶奇に揃える（記号の升の縦の線が揃う）
    let best: { cell: Cell; cost: number; near: number } | null = null
    const startC = Math.min(minC, preferred[0]) - SEARCH_MARGIN
    const parity = ((preferred[0] % NODE_SPAN) + NODE_SPAN) % NODE_SPAN
    const firstC = startC + ((((parity - startC) % NODE_SPAN) + NODE_SPAN) % NODE_SPAN)
    for (
      let r = Math.min(minR, preferred[1]) - SEARCH_MARGIN;
      r <= Math.max(maxR, preferred[1]) + SEARCH_MARGIN;
      r++
    ) {
      for (let c = firstC; c <= Math.max(maxC, preferred[0]) + SEARCH_MARGIN; c += NODE_SPAN) {
        const cell: Cell = [c, r]
        if (!isFree(cell, NODE_SPAN, NODE_SPAN)) continue
        const near = Math.abs(c - preferred[0]) + Math.abs(r - preferred[1])
        let cost = Math.abs(c - preferred[0]) * COLUMN_COST + Math.abs(r - preferred[1]) * ROW_COST
        if (
          anchorItem &&
          (direction === "right" || direction === "rightDown") &&
          c <= anchorItem.cell[0]
        ) {
          cost += BACKWARD_COST
        }
        if (best !== null && cost > best.cost) continue
        const mine = nodeBoxes(node, cell, unitHeight)
        const self: Item = { cell, cols: NODE_SPAN, rows: NODE_SPAN }
        const here = centerAt(cell)
        for (const edge of myEdges) {
          const route = routeOf(edge, { id, cell })
          if (route) cost += routeCost(edge, route, { id, boxes: mine })
          const other = edge.from === id ? edge.to : edge.from
          const there = centerOf(other)
          const shape = shapes.get(edge.id)
          if (shape && there && !hasLabelRoom(here, there, shape, self)) cost += LABEL_ROOM_COST
        }
        for (const { edge, route } of routes) {
          if (edge.from === id || edge.to === id) continue
          if (pathHitsRect(route, mine.symbol) || pathHitsRect(route, mine.label)) {
            cost += CROSSING_COST
          }
        }
        if (best === null || cost < best.cost || (cost === best.cost && near < best.near)) {
          best = { cell, cost, near }
        }
      }
    }
    if (best) place(id, best.cell)
  }

  /**
   * 置いたエンティティ group から、コントロールへ線を引くと、混み合うか（SPEC 4.5 節）。
   * (a) ほかの記号か、その名前、線の文字の上を通る、(b) ほかの線と交わる、(c) 隣の記号の升より遠い
   */
  const crowded = (group: EntityGroup, control: string): boolean => {
    const g = items.get(group.id)
    const k = items.get(control)
    if (!g || !k) return true
    const gapC = Math.max(0, Math.abs(g.cell[0] - k.cell[0]) - NODE_SPAN)
    const gapR = Math.max(0, Math.abs(g.cell[1] - k.cell[1]) - NODE_SPAN)
    if (gapC > ENTITY_SHARE_GAP[0] || gapR > ENTITY_SHARE_GAP[1]) return true
    const line = [centerAt(g.cell), centerAt(k.cell)]
    for (const [id, box] of boxes) {
      if (id === group.id || id === control) continue
      if (pathHitsRect(line, box.symbol) || pathHitsRect(line, box.label)) return true
    }
    for (const rect of labelRects.values()) if (pathHitsRect(line, rect)) return true
    for (const { edge, route } of placedRoutes()) {
      if (edge.from === group.id || edge.to === group.id) continue
      if (edge.from === control || edge.to === control) continue
      if (pathsCross(line, route)) return true
    }
    return false
  }

  /** 置いたものを、格子から外す */
  const unoccupy = (id: string): void => {
    const item = items.get(id)
    if (!item) return
    for (let r = item.cell[1]; r < item.cell[1] + item.rows; r++) {
      for (let c = item.cell[0]; c < item.cell[0] + item.cols; c++) owner.delete(keyOf(c, r))
    }
    items.delete(id)
  }

  /**
   * 図の全体の重み: 線が、両端でない記号の絵か名前、ほかの線の文字を通る数（CROSSING_COST）、
   * 両端の記号の名前を通る数（OWN_LABEL_COST）、線の長さ（細かい升の幅 1 つ分あたり DETOUR_COST）
   */
  const totalCost = (): { cost: number; crossings: number } => {
    let cost = 0
    let crossings = 0
    for (const edge of edges) {
      const route = routeOf(edge)
      if (!route) continue
      for (let i = 0; i + 1 < route.length; i++) {
        const a = route[i]
        const b = route[i + 1]
        if (a && b) cost += (Math.hypot(b.x - a.x, b.y - a.y) / UNIT_WIDTH) * DETOUR_COST
      }
      for (const [id, box] of boxes) {
        if (id === edge.from || id === edge.to) {
          if (pathHitsRect(route, box.label)) cost += OWN_LABEL_COST
        } else if (pathHitsRect(route, box.symbol) || pathHitsRect(route, box.label)) {
          crossings++
        }
      }
      for (const [edgeId, rect] of labelRects) {
        if (edgeId !== edge.id && pathHitsRect(route, rect)) crossings++
      }
    }
    return { cost: cost + crossings * CROSSING_COST, crossings }
  }

  /**
   * 置いたあとの直し: 線が、ほかの記号、名前、文字の上を通っていれば、記号か線の文字を、近くの空いた升へ
   * 動かして、図の全体の重みが下がる所を探す（決まった順で試し、下がるときだけ動かす）
   */
  const repair = (): void => {
    for (let round = 0; round < REPAIR_ROUNDS; round++) {
      let current = totalCost()
      if (current.crossings === 0) return
      let improved = false
      const ids = [...items.keys()].sort(compareStrings)
      for (const id of ids) {
        const item = items.get(id)
        if (!item) continue
        const labelEdge = id.startsWith("label:")
          ? edges.find((e) => edgeLabelId(e) === id)
          : undefined
        const node = nodeById.get(id)
        if (!labelEdge && !node) continue
        const shape = labelEdge ? shapes.get(labelEdge.id) : undefined
        const from = item.cell
        let best: { cell: Cell; cost: number } | null = null
        const step = node ? NODE_SPAN : 1
        for (let dr = -REPAIR_RADIUS; dr <= REPAIR_RADIUS; dr++) {
          for (let dc = -REPAIR_RADIUS; dc <= REPAIR_RADIUS; dc += step) {
            if (dc === 0 && dr === 0) continue
            const cell: Cell = [from[0] + dc, from[1] + dr]
            unoccupy(id)
            const free = isFree(cell, item.cols, item.rows)
            const apply = (at: Cell): void => {
              occupy(id, at, item.cols, item.rows)
              if (node) boxes.set(id, nodeBoxes(node, at, unitHeight))
              if (labelEdge && shape) {
                labelRects.set(labelEdge.id, edgeLabelRect(shape, at, unitHeight))
                labelCenters.set(labelEdge.id, edgeLabelCenter(shape, at, unitHeight))
              }
            }
            if (!free) {
              apply(from)
              continue
            }
            apply(cell)
            const trial = totalCost().cost
            unoccupy(id)
            apply(from)
            if (trial < current.cost && (best === null || trial < best.cost))
              best = { cell, cost: trial }
          }
        }
        if (best) {
          unoccupy(id)
          occupy(id, best.cell, item.cols, item.rows)
          if (node) boxes.set(id, nodeBoxes(node, best.cell, unitHeight))
          if (labelEdge && shape) {
            labelRects.set(labelEdge.id, edgeLabelRect(shape, best.cell, unitHeight))
            labelCenters.set(labelEdge.id, edgeLabelCenter(shape, best.cell, unitHeight))
          }
          current = totalCost()
          improved = true
          if (current.crossings === 0) return
        }
      }
      if (!improved) return
    }
  }

  const groups: EntityGroup[] = []
  const addEntityEdge = (control: string, entity: string): void => {
    const id = `${control}->${entity}`
    if (edges.some((e) => e.id === id)) return
    addEdge({ id, from: control, to: entity, labels: [], basics: false, arrow: false })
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

  // 詰めると線の向きが変わるので、詰めてから直し、もう一度詰める
  const reposition = (at: ReadonlyMap<string, Cell>): void => {
    const all = [...items.entries()]
    for (const [id] of all) unoccupy(id)
    for (const [id, item] of all) {
      const cell = at.get(id) ?? item.cell
      occupy(id, cell, item.cols, item.rows)
      const node = nodeById.get(id)
      if (node) boxes.set(id, nodeBoxes(node, cell, unitHeight))
    }
    for (const edge of edges) {
      const shape = shapes.get(edge.id)
      const cell = items.get(edgeLabelId(edge))?.cell
      if (!shape || !cell) continue
      labelRects.set(edge.id, edgeLabelRect(shape, cell, unitHeight))
      labelCenters.set(edge.id, edgeLabelCenter(shape, cell, unitHeight))
    }
  }
  reposition(compact(items, unitHeight).at)
  repair()

  const layout = compact(items, unitHeight)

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

/** すべての名前（エンティティの名前を含む）が記号の升に収まる、細かい升の高さ */
function unitHeightOf(diagram: Diagram): number {
  let lines = 0
  for (const node of diagram.nodes) lines = Math.max(lines, nodeLabelLines(node).length)
  for (const step of diagram.placementOrder) {
    if (step.kind !== "entity") continue
    const probe: DiagramNode = { id: "", kind: "entity", label: step.name }
    lines = Math.max(lines, nodeLabelLines(probe).length)
  }
  return unitHeightFor(lines)
}

/** 空の列と行（どれも占めない、細かい升の列と行）を詰め、左上を (0, 0) にする */
function compact(items: ReadonlyMap<string, Item>, unitHeight: number): Layout {
  const usedCols = new Set<number>()
  const usedRows = new Set<number>()
  for (const { cell, cols, rows } of items.values()) {
    for (let c = cell[0]; c < cell[0] + cols; c++) usedCols.add(c)
    for (let r = cell[1]; r < cell[1] + rows; r++) usedRows.add(r)
  }
  const colList = [...usedCols].sort((a, b) => a - b)
  const rowList = [...usedRows].sort((a, b) => a - b)
  const colIndex = new Map(colList.map((c, i) => [c, i]))
  const rowIndex = new Map(rowList.map((r, i) => [r, i]))
  const at = new Map<string, Cell>()
  const ids = [...items.keys()].sort(compareStrings)
  for (const id of ids) {
    const item = items.get(id)
    if (!item) continue
    at.set(id, [colIndex.get(item.cell[0]) ?? 0, rowIndex.get(item.cell[1]) ?? 0])
  }
  return {
    cell: [UNIT_WIDTH, unitHeight],
    size: [Math.max(colList.length, NODE_SPAN), Math.max(rowList.length, NODE_SPAN)],
    at
  }
}
