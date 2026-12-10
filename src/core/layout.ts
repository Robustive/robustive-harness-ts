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
import { improveLayout } from "./improve.js"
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
  leftDown: [-1, 1],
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
/** 図の横幅の上限を、細かい升 1 つ分超えるごとの重み（SPEC 6.5 節。縦へ回す置き方を、先に選ぶ） */
const OVER_WIDTH_COST = 60
/**
 * つづら折りで、次の段を置く、前の段からの縦の空き（細かい升の数）。間には、枝と線の文字が入る。
 * 使わなかった行は、置いたあとで詰める
 */
const BAND_GAP = 24
/** 図の横幅の上限の既定（SPEC 6.5 節） */
export const DEFAULT_MAX_WIDTH = 1200
/** 探す範囲の、置いたものの外への広がり（細かい升の数） */
const SEARCH_MARGIN = 4
/**
 * 共有するエンティティと、コントロールの、記号の升の間の空き（細かい升の数）の上限（SPEC 4.5 節の (c)）。
 * 隣の記号の升（縦、横、斜め）まで。縦は、線の文字の行 1 つ分の空きを許す
 */
const ENTITY_SHARE_GAP: Cell = [0, 1]

const keyOf = (c: number, r: number): string => `${c},${r}`

export interface LayoutOptions {
  /** 図の横幅の上限（SPEC 6.5 節）。0 なら、上限なし */
  readonly maxWidth: number
}

export interface LayoutResult {
  /** エンティティの記号と線を足した、図の中身（id の順） */
  readonly diagram: Diagram
  /** 記号と線の文字の升（細かい升。SPEC 6.1 節、7.1 節） */
  readonly layout: Layout
  /** 横幅の上限を超えたときの、知らせ */
  readonly warnings: readonly string[]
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
export function layoutDiagram(
  diagram: Diagram,
  options: LayoutOptions = { maxWidth: DEFAULT_MAX_WIDTH }
): LayoutResult {
  const unitHeight = unitHeightOf(diagram)
  /** 横幅の上限（細かい升の数）。1 つの記号が収まらないほど狭いときは、収まる幅まで広げる */
  const maxCols =
    options.maxWidth > 0
      ? Math.max(NODE_SPAN, Math.floor(options.maxWidth / UNIT_WIDTH))
      : Number.POSITIVE_INFINITY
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

  /** 升 cell から cols 列を占めるものを置いたとき、図の横幅が上限を超える列の数 */
  const overWidth = (cell: Cell, cols: number): number => {
    if (!Number.isFinite(maxCols)) return 0
    const [minC, , maxC] = bounds()
    const left = items.size === 0 ? cell[0] : Math.min(minC, cell[0])
    const right = items.size === 0 ? cell[0] + cols : Math.max(maxC, cell[0] + cols)
    return Math.max(0, right - left - maxCols)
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
        cost += overWidth(cell, cols) * OVER_WIDTH_COST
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
  const placeNear = (
    id: string,
    anchor: string | null,
    direction: Direction,
    extraRows = 0
  ): void => {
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
        anchorItem.cell[1] +
          dr * (NODE_SPAN + (dc === 0 || dr !== 0 ? rows : 0)) +
          (dr > 0 ? extraRows : 0)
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
        if (anchorItem && (direction === "right" || direction === "rightDown")) {
          if (c <= anchorItem.cell[0]) cost += BACKWARD_COST
        }
        if (anchorItem && (direction === "left" || direction === "leftDown")) {
          if (c >= anchorItem.cell[0]) cost += BACKWARD_COST
        }
        cost += overWidth(cell, NODE_SPAN) * OVER_WIDTH_COST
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

  const groups: EntityGroup[] = []
  const addEntityEdge = (control: string, entity: string): void => {
    const id = `${control}->${entity}`
    if (edges.some((e) => e.id === id)) return
    addEdge({ id, from: control, to: entity, labels: [], basics: false, arrow: false })
  }

  // つづら折り（SPEC 6.5 節）: 基本コースの並びが横幅の上限に届いたら、下の段へ折り返し、逆向きに進む。
  // 逆向きの段の記号と、そこから出る枝（近くに置く記号）は、右と左を入れ替えて置く
  const reversed = new Set<string>()
  let bandLeft = false
  let bandOrigin: number | null = null
  const mirrored = (direction: Direction): Direction => {
    switch (direction) {
      case "right":
        return "left"
      case "left":
        return "right"
      case "rightDown":
        return "leftDown"
      case "leftDown":
        return "rightDown"
      default:
        return direction
    }
  }
  for (const step of diagram.placementOrder) {
    if (step.kind === "node") {
      const flip = step.anchor !== null && reversed.has(step.anchor)
      let direction = flip ? mirrored(step.direction) : step.direction
      let extraRows = 0
      const anchorItem = step.anchor === null ? undefined : items.get(step.anchor)
      if (step.main === true && anchorItem && bandOrigin !== null) {
        const [gapC] = labelSizeBetween(step.id, step.anchor ?? "")
        const next = anchorItem.cell[0] + (bandLeft ? -1 : 1) * (NODE_SPAN + gapC)
        if (bandLeft ? next < bandOrigin : next + NODE_SPAN > bandOrigin + maxCols) {
          // 折り返す: 段の終わりの記号の、真下へ
          bandLeft = !bandLeft
          direction = "down"
          extraRows = BAND_GAP
        }
      }
      placeNear(step.id, step.anchor, direction, extraRows)
      if (step.main === true) {
        if (bandOrigin === null) bandOrigin = items.get(step.id)?.cell[0] ?? null
        if (bandLeft) reversed.add(step.id)
      } else if (flip) {
        reversed.add(step.id)
      }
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

  // 置いたあとの直し: 線の交わりと、上を通る所を減らす形を探す（T-3.8）
  const parent = new Map<string, string>()
  const fixed = new Set<string>()
  for (const step of diagram.placementOrder) {
    if (step.kind !== "node") continue
    if (step.anchor !== null) parent.set(step.id, step.anchor)
    if (step.main === true) fixed.add(step.id)
  }
  for (const edge of edges) {
    if (fixed.has(edge.from) && fixed.has(edge.to)) fixed.add(edgeLabelId(edge))
  }
  for (const group of groups) {
    const first = group.controls[0]
    if (first !== undefined) parent.set(group.id, first)
  }
  const improved = improveLayout({
    maxCols,
    nodes: [...nodeById.values()],
    edges,
    shapes,
    labelIds: new Map(edges.map((e) => [e.id, edgeLabelId(e)])),
    items,
    parent,
    fixed,
    unitHeight
  })

  const layout = compact(improved, unitHeight)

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

  // 上限は、1 つの記号が収まる幅までは広げる（SPEC 6.5 節）。広げた上限も超えたら、知らせる
  const width = layout.size[0] * UNIT_WIDTH
  const limit = maxCols * UNIT_WIDTH
  const warnings =
    width > limit
      ? [
          `図の横幅（${width}）が、上限（${limit}）を超えた。記号と線の文字が、上限の中に収まらなかった`
        ]
      : []

  return {
    diagram: {
      usecase: diagram.usecase,
      nodes: nodes.sort((a, b) => compareStrings(a.id, b.id)),
      edges: edges.sort((a, b) => compareStrings(a.id, b.id)),
      placementOrder: diagram.placementOrder
    },
    layout,
    warnings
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
