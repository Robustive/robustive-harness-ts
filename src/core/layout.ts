import {
  CLIP_RADIUS,
  DEFAULT_EDGE_LABEL_T,
  EDGE_LABEL_CLEARANCE,
  EDGE_LABEL_TS,
  NODE_SPAN,
  UNIT_WIDTH,
  edgeLabelGapRows,
  edgeLabelId,
  edgeLabelPlace,
  edgeLabelShape,
  edgeLine,
  inflateRect,
  nodeBoxes,
  nodeLabelLines,
  pairedEdges,
  pathHitsRect,
  pathsCross,
  rectsOverlap,
  symbolCenter,
  unitHeightFor,
  type EdgeLabelPlace,
  type EdgeLabelShape,
  type NodeBoxes,
  type Point,
  type Rect
} from "./geometry.js"
import { entityNameOf, type PreviousLayout } from "./data.js"
import { withRenames } from "./inherit.js"
import { improveLayout } from "./improve.js"
import { layeredSeed, type Seed } from "./layered.js"
import { measureLayout } from "./measure.js"
import {
  actorBaseOf,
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
/** 右へ流したいのに、元の記号より左（か同じ列）に置くときの重み */
const BACKWARD_COST = 6
/** 文字のある線の、両端の記号の間に、文字の置き場が無いときの重み */
const LABEL_ROOM_COST = 30
/** 線の文字の、線の中ほど（t = 0.5）からのずれ 1 あたりの重み */
const LABEL_SHIFT_COST = 6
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
/**
 * 操作ごとの新しい行（SPEC 6.2 節）を、それまでに置いたものの下に置くときの、縦の空き（細かい升の数）。
 * 使わなかった行は、置いたあとで詰める
 */
const ROW_GAP = 1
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
  /** 引き継ぐ位置（SPEC 6.3 節。今のファイルのデータの行から）。無ければ、全部を置く */
  readonly previous?: PreviousLayout
}

export interface LayoutResult {
  /** エンティティの記号と線を足した、図の中身（id の順） */
  readonly diagram: Diagram
  /** 記号の升（細かい升。SPEC 6.1 節）と、線の文字の t（7.1 節） */
  readonly layout: Layout
  /** 横幅の上限を超えたとき、引き継いだ位置を置き直したときの、知らせ */
  readonly warnings: readonly string[]
  /**
   * 引き継ぐときに、名前の変更と見た記号（前の id と、新しい id。新しい id の順。SPEC 6.3 節）。
   * 図に残ったものだけ
   */
  readonly renames?: readonly (readonly [string, string])[]
}

/** エンティティの組（同じ名前を共有する記号 1 つ） */
interface EntityGroup {
  readonly id: string
  readonly name: string
  readonly controls: string[]
}

/** 格子に置いた記号の、左上の升と大きさ */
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
  const first = layoutWith(diagram, options, null)
  // 引き継ぐときは、今の置き方だけ（人が置いた位置を、動かさない。SPEC 6.3 節）
  if (options.previous !== undefined) return first
  const score = scoreOf(first, options.maxWidth)
  // 線の交わりも、名前を通る線も無ければ、そのまま
  if (score[2] === 0 && score[3] === 0) return first
  // 層に分ける置き方（横と縦）も作り、大事さの順で、はっきり良いものだけを採る（同じなら、今の置き方）
  const unitHeight = unitHeightOf(diagram)
  const shapes = new Map<string, EdgeLabelShape>()
  for (const edge of diagram.edges) {
    const shape = edgeLabelShape(edge)
    if (shape && edge.from !== edge.to) shapes.set(edge.id, shape)
  }
  let best = first
  let bestScore = score
  const mains = diagram.placementOrder.filter((s) => s.kind === "node" && s.main === true).length
  for (const vertical of [false, true]) {
    const seed = layeredSeed(diagram, shapes, unitHeight, vertical)
    // 縦（上から下）は、基本コースが短く、代替コースが深く続く図だけ（基本コースは、ふつう、左から右。SPEC 6.2 節）
    if (vertical && mains * VERTICAL_DEPTH_RATIO > seed.layers) continue
    const other = layoutWith(diagram, options, seed)
    // 基本コースの並びの順を保つ（横は左から右、縦は上から下。SPEC 6.6 節）。保たない置き方は、採らない
    if (!mainOrderKept(diagram, other.layout, vertical ? 1 : 0)) continue
    const otherScore = scoreOf(other, options.maxWidth)
    if (dominates(otherScore, bestScore)) {
      best = other
      bestScore = otherScore
    }
  }
  return best
}

/**
 * 同じアクターが 2 つ以上の行の操作をする図の、置き方（SPEC 6.2 節）。merged はアクターを 1 つにまとめた形、
 * split は行ごとにアクターを出した形（無ければ null）。
 * 位置を引き継ぐときは、今のファイルの形（`actor:<名前>#<n>` の記号があれば、分けた形）を保つ。
 * 全部を置き直すときは、まとめた形で置き、点数のどれかが 0 でないときだけ、分けた形も作り、
 * どれも悪くせず、1 つ以上を良くするときに、分けた形を採る
 */
export function layoutActors(
  merged: Diagram,
  split: Diagram | null,
  options: LayoutOptions = { maxWidth: DEFAULT_MAX_WIDTH }
): LayoutResult {
  if (split === null) return layoutDiagram(merged, options)
  if (options.previous !== undefined) {
    const wasSplit = [...options.previous.nodes.keys()].some((id) => actorBaseOf(id) !== null)
    return layoutDiagram(wasSplit ? split : merged, options)
  }
  const first = layoutDiagram(merged, options)
  const score = scoreOf(first, options.maxWidth)
  if (score.every((x) => x === 0)) return first
  const other = layoutDiagram(split, options)
  return dominates(scoreOf(other, options.maxWidth), score) ? other : first
}

/**
 * 基本コースの並びの記号が、置く順に、axis の向き（0 は列、1 は行）で、真に増えていくか。
 * 横（0）で、操作ごとの行（SPEC 6.2 節）があれば、行の中で左から右、行と行は上から下（次の行の記号は、
 * どれも、前の行のどの記号より下）
 */
function mainOrderKept(diagram: Diagram, layout: Layout, axis: 0 | 1): boolean {
  let prev = -Infinity
  /** 前の行までの、記号の行の最大と、今の行の、記号の行の最小と最大 */
  let above = -Infinity
  let rowTop = Infinity
  let rowBottom = -Infinity
  for (const step of diagram.placementOrder) {
    if (step.kind !== "node" || step.main !== true) continue
    const at = layout.at.get(step.id)
    if (!at) continue
    if (axis === 0 && step.row === true) {
      if (rowTop <= above) return false
      above = Math.max(above, rowBottom)
      rowTop = Infinity
      prev = -Infinity
    }
    if (at[axis] <= prev) return false
    prev = at[axis]
    rowTop = Math.min(rowTop, at[1])
    rowBottom = Math.max(rowBottom, at[1])
  }
  return rowTop > above
}

/**
 * 縦に層を分ける置き方を試す、図の形の目安: 層の数が、基本コースの並びの記号の数のこの倍以上
 * （基本コースが短く、代替コースが深い）
 */
const VERTICAL_DEPTH_RATIO = 2

/** 置き方の点数: [重なり, 横幅の上限を超えた列, 線の交わり, 線が名前を通る数]（SPEC 6.6 節の大事さの順） */
function scoreOf(result: LayoutResult, maxWidth: number): [number, number, number, number] {
  const m = measureLayout(result.diagram, result.layout)
  const limit = maxWidth > 0 ? Math.max(NODE_SPAN, Math.floor(maxWidth / UNIT_WIDTH)) : Infinity
  return [
    m.overlaps + m.coveredEnds,
    Math.max(0, result.layout.size[0] - limit),
    m.edgeCrossings + m.labelCrossings + m.symbolCrossings,
    m.crossings + m.ownNameCrossings
  ]
}

/**
 * a が b より良いか: どの数も b 以下で、1 つ以上が小さい（重なり、横幅、交わり、名前を通る線の、どれも悪くしない。
 * 大事さの順で 1 つを良くしても、ほかを悪くする置き方は、採らない）
 */
function dominates(a: readonly number[], b: readonly number[]): boolean {
  let less = false
  for (let i = 0; i < a.length; i++) {
    const x = a[i] ?? 0
    const y = b[i] ?? 0
    if (x > y) return false
    if (x < y) less = true
  }
  return less
}

/** 数の組を、前から順に比べて、a が小さいか */
function lexLess(a: readonly number[], b: readonly number[]): boolean {
  for (let i = 0; i < a.length; i++) {
    const x = a[i] ?? 0
    const y = b[i] ?? 0
    if (x !== y) return x < y
  }
  return false
}

/** 置き方の本体。seed があれば、記号を、その望む升の近くに、その順で置く（層に分ける置き方） */
function layoutWith(diagram: Diagram, options: LayoutOptions, seed: Seed | null): LayoutResult {
  const unitHeight = unitHeightOf(diagram)
  /** 横幅の上限（細かい升の数）。1 つの記号が収まらないほど狭いときは、収まる幅まで広げる */
  const maxCols =
    options.maxWidth > 0
      ? Math.max(NODE_SPAN, Math.floor(options.maxWidth / UNIT_WIDTH))
      : Number.POSITIVE_INFINITY
  const nodeById = new Map<string, DiagramNode>(diagram.nodes.map((n) => [n.id, n]))
  // 入れ替わった記号は、前の記号の位置を継ぐ（SPEC 6.3 節）
  const renamed =
    options.previous === undefined ? undefined : withRenames(diagram, options.previous)
  const previous = renamed?.previous
  const inherit = previous !== undefined
  const notices: string[] = []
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
  /** 同じ 2 つの記号を、行きと帰りで結ぶ線（平行にずらす。SPEC 7.1 節） */
  const paired = pairedEdges(diagram.edges)

  /** 文字のある線の、文字の形（線の id から） */
  const shapes = new Map<string, EdgeLabelShape>()
  for (const edge of edges) {
    const shape = edgeLabelShape(edge)
    if (shape && edge.from !== edge.to) shapes.set(edge.id, shape)
  }

  const items = new Map<string, Item>()
  const owner = new Map<string, string>()
  /** 記号の絵と名前の範囲 */
  const boxes = new Map<string, NodeBoxes>()
  /** 線の文字の下地の範囲（線の id から） */
  const labelRects = new Map<string, Rect>()
  /** 線の文字の t（線の id から） */
  const labelTs = new Map<string, number>()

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

  /** 線の道（元の記号の中心から、先の記号の中心へ、まっすぐ）。override は、まだ置いていない記号の仮の升 */
  const routeOf = (edge: DiagramEdge, override?: { id: string; cell: Cell }): Point[] | null => {
    const at = (id: string): Point | undefined =>
      override !== undefined && override.id === id ? centerAt(override.cell) : centerOf(id)
    const a = at(edge.from)
    const b = at(edge.to)
    return a && b ? edgeLine(a, b, paired.has(edge.id)) : null
  }

  /**
   * 線の道の重み。両端でない記号の絵か名前、ほかの線の文字を通る: CROSSING_COST。
   * 両端の記号の名前を通る: OWN_LABEL_COST（名前は記号の下にあるので、下へ向かう線は、ほぼ必ず通る）
   */
  const routeCost = (
    edge: DiagramEdge,
    route: readonly Point[],
    extra?: { id: string; boxes: NodeBoxes }
  ): number => {
    let cost = 0
    const check = (id: string, box: NodeBoxes): void => {
      if (id === edge.from || id === edge.to) {
        if (pathHitsRect(route, box.label)) cost += OWN_LABEL_COST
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

  /**
   * 線の文字の置き場（t）が、ほかの記号の絵と名前、ほかの線の文字に重ならず、線の両端を隠さないか（R2）。
   * extra は、まだ置いていない記号の、仮の範囲
   */
  const labelFits = (
    edgeId: string,
    place: EdgeLabelPlace | null,
    extra?: NodeBoxes
  ): place is EdgeLabelPlace => {
    if (!place || !place.clearsEnds) return false
    const rect = inflateRect(place.rect, EDGE_LABEL_CLEARANCE)
    const hits = (box: NodeBoxes): boolean =>
      rectsOverlap(rect, box.symbol) || rectsOverlap(rect, box.label)
    for (const box of boxes.values()) if (hits(box)) return false
    if (extra && hits(extra)) return false
    for (const [id, other] of labelRects)
      if (id !== edgeId && rectsOverlap(rect, other)) return false
    return true
  }

  /** 線の文字の置き場（線の上の割合 t の点）。記号の中心 a、b は、名前を下として計る */
  const labelPlaceAt = (
    edge: DiagramEdge,
    a: Point,
    b: Point,
    t: number
  ): EdgeLabelPlace | null => {
    const shape = shapes.get(edge.id)
    const from = nodeById.get(edge.from)
    const to = nodeById.get(edge.to)
    if (!shape || !from || !to) return null
    const pair = paired.has(edge.id)
    const [p, q] = edgeLine(a, b, pair)
    return edgeLabelPlace(shape, p, CLIP_RADIUS[from.kind], q, CLIP_RADIUS[to.kind], t, pair)
  }

  /** 線の文字を置ける t が、1 つでもあるか（記号 id を、仮に here に置くとき） */
  const hasLabelRoom = (edge: DiagramEdge, id: string, cell: Cell, mine: NodeBoxes): boolean => {
    const a = edge.from === id ? centerAt(cell) : centerOf(edge.from)
    const b = edge.to === id ? centerAt(cell) : centerOf(edge.to)
    if (!a || !b) return true
    return EDGE_LABEL_TS.some((t) => labelFits(edge.id, labelPlaceAt(edge, a, b, t), mine))
  }

  /**
   * 線の文字を、線の上の、重みの最も小さい t に置く。重なる t しか無ければ、t = 0.5 に置く
   * （置いたあとの直しで、記号の間をあける）
   */
  const placeLabel = (edge: DiagramEdge): void => {
    const a = centerOf(edge.from)
    const b = centerOf(edge.to)
    if (!shapes.has(edge.id) || !a || !b || labelTs.has(edge.id)) return
    // 引き継いだ t は、そのまま（重なるかは、置いたあとの直しで確かめる）
    const kept = previous?.t.get(edgeLabelId(edge))
    if (kept !== undefined) {
      keptLabels.add(edge.id)
      labelTs.set(edge.id, kept)
      const place = labelPlaceAt(edge, a, b, kept)
      if (place) labelRects.set(edge.id, place.rect)
      return
    }
    const others = placedRoutes().filter((p) => p.edge.id !== edge.id)
    let best: { t: number; rect: Rect; cost: number } | null = null
    for (const t of EDGE_LABEL_TS) {
      const place = labelPlaceAt(edge, a, b, t)
      if (!labelFits(edge.id, place)) continue
      let cost = Math.abs(t - DEFAULT_EDGE_LABEL_T) * LABEL_SHIFT_COST
      for (const other of others) if (pathHitsRect(other.route, place.rect)) cost += CROSSING_COST
      if (best === null || cost < best.cost) best = { t, rect: place.rect, cost }
    }
    if (best === null) {
      const place = labelPlaceAt(edge, a, b, DEFAULT_EDGE_LABEL_T)
      labelTs.set(edge.id, DEFAULT_EDGE_LABEL_T)
      if (place) labelRects.set(edge.id, place.rect)
      return
    }
    labelTs.set(edge.id, best.t)
    labelRects.set(edge.id, best.rect)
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

  /** anchor と id の間の、文字のある線の、文字のための空き（細かい升の、横と縦の数。無ければ 0） */
  const labelSizeBetween = (id: string, anchor: string): Cell => {
    let cols = 0
    let rows = 0
    for (const edge of edgesOf.get(id) ?? []) {
      const other = edge.from === id ? edge.to : edge.from
      const shape = shapes.get(edge.id)
      if (other !== anchor || !shape) continue
      cols = Math.max(cols, shape.cols)
      rows = Math.max(rows, edgeLabelGapRows(shape, unitHeight))
    }
    return [cols, rows]
  }

  /**
   * 位置を引き継ぐときの、新しい記号の置き方（SPEC 6.3 節）: 今の図の範囲（置いた記号のある列と行）の中の、
   * 空いた升のうち、重なり、交わり、線が名前を通る所を増やさない所を先に、つながる相手（置いたもの）との
   * 距離の合計が小さい所から。範囲の中に空いた升が無いときだけ、範囲を、右と下へ 1 列と 1 行ずつ広げる。
   * 置けたら true
   */
  const placeInherited = (
    id: string,
    node: DiagramNode,
    preferred: Cell,
    myEdges: readonly DiagramEdge[],
    routes: readonly { edge: DiagramEdge; route: Point[] }[],
    anchorItem: Item | undefined,
    direction: Direction,
    line: number | undefined
  ): boolean => {
    const [minC, minR, maxC, maxR] = bounds()
    const left = Math.max(0, items.size === 0 ? 0 : minC)
    const top = Math.max(0, items.size === 0 ? 0 : minR)
    const others: Point[] = []
    for (const edge of myEdges) {
      const other = centerOf(edge.from === id ? edge.to : edge.from)
      if (other) others.push(other)
    }
    const limit = Math.max(maxC - left, maxR - top) + 2 * NODE_SPAN
    for (let grow = 0; grow <= limit; grow++) {
      let best: { cell: Cell; score: [number, number, number] } | null = null
      for (let r = top; r + NODE_SPAN <= Math.max(maxR, top) + grow; r++) {
        if (line !== undefined && r !== line) continue
        for (let c = left; c + NODE_SPAN <= Math.max(maxC, left) + grow; c++) {
          const cell: Cell = [c, r]
          if (!isFree(cell, NODE_SPAN, NODE_SPAN)) continue
          const mine = nodeBoxes(node, cell, unitHeight)
          // 線の文字に、記号の絵と名前を重ねない（R2）
          let onLabel = false
          for (const rect of labelRects.values()) {
            const x = inflateRect(rect, EDGE_LABEL_CLEARANCE)
            if (rectsOverlap(x, mine.symbol) || rectsOverlap(x, mine.label)) onLabel = true
          }
          if (onLabel) continue
          let penalty = overWidth(cell, NODE_SPAN) * OVER_WIDTH_COST
          for (const edge of myEdges) {
            const route = routeOf(edge, { id, cell })
            if (route) penalty += routeCost(edge, route, { id, boxes: mine })
            if (shapes.has(edge.id) && !hasLabelRoom(edge, id, cell, mine)) {
              penalty += LABEL_ROOM_COST
            }
          }
          for (const { edge, route } of routes) {
            if (edge.from === id || edge.to === id) continue
            if (pathHitsRect(route, mine.symbol) || pathHitsRect(route, mine.label)) {
              penalty += CROSSING_COST
            }
          }
          const center = centerAt(cell)
          let distance = 0
          for (const p of others) distance += Math.abs(p.x - center.x) + Math.abs(p.y - center.y)
          let pos = Math.abs(c - preferred[0]) * COLUMN_COST + Math.abs(r - preferred[1]) * ROW_COST
          if (anchorItem && (direction === "right" || direction === "rightDown")) {
            if (c <= anchorItem.cell[0]) pos += BACKWARD_COST
          }
          if (anchorItem && (direction === "left" || direction === "leftDown")) {
            if (c >= anchorItem.cell[0]) pos += BACKWARD_COST
          }
          const score: [number, number, number] = [penalty, distance, pos]
          // 同じなら、行、列の順に見て先の方（決まった結果になる）
          if (best === null || lexLess(score, best.score)) best = { cell, score }
        }
      }
      if (best) {
        place(id, best.cell)
        return true
      }
    }
    return false
  }

  /** 記号を、anchor の direction の向きを望んで、重みの最も小さい空いた升に置く */
  const placeNear = (
    id: string,
    anchor: string | null,
    direction: Direction,
    extraRows = 0,
    /** 望む升（新しい行の初めの記号）。無ければ、anchor と direction から */
    at?: Cell,
    /** 置く行（升の行）。操作ごとの行に分けた図の、基本コースの並び（行をまっすぐ保つ） */
    line?: number
  ): void => {
    const node = nodeById.get(id)
    if (!node || items.has(id)) return
    const anchorItem = anchor === null ? undefined : items.get(anchor)

    let preferred: Cell
    const seeded = seed?.cells.get(id)
    if (seeded !== undefined) {
      preferred = seeded
    } else if (at !== undefined) {
      preferred = at
    } else if (anchorItem && anchor !== null) {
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
    if (
      inherit &&
      placeInherited(id, node, preferred, myEdges, routes, anchorItem, direction, line)
    ) {
      return
    }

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
        if (line !== undefined && r !== line) continue
        // 引き継ぐときは、図を左と上へは広げない（今ある記号が動くので。SPEC 6.3 節）
        if (inherit && (c < 0 || r < 0)) continue
        if (!isFree(cell, NODE_SPAN, NODE_SPAN)) continue
        const near = Math.abs(c - preferred[0]) + Math.abs(r - preferred[1])
        let cost = Math.abs(c - preferred[0]) * COLUMN_COST + Math.abs(r - preferred[1]) * ROW_COST
        if (!seeded && anchorItem && (direction === "right" || direction === "rightDown")) {
          if (c <= anchorItem.cell[0]) cost += BACKWARD_COST
        }
        if (!seeded && anchorItem && (direction === "left" || direction === "leftDown")) {
          if (c >= anchorItem.cell[0]) cost += BACKWARD_COST
        }
        cost += overWidth(cell, NODE_SPAN) * OVER_WIDTH_COST
        if (best !== null && cost > best.cost) continue
        const mine = nodeBoxes(node, cell, unitHeight)
        // 線の文字に、記号の絵と名前を重ねない（R2）
        let onLabel = false
        for (const rect of labelRects.values()) {
          const r = inflateRect(rect, EDGE_LABEL_CLEARANCE)
          if (rectsOverlap(r, mine.symbol) || rectsOverlap(r, mine.label)) onLabel = true
        }
        if (onLabel) continue
        for (const edge of myEdges) {
          const route = routeOf(edge, { id, cell })
          if (route) cost += routeCost(edge, route, { id, boxes: mine })
          if (shapes.has(edge.id) && !hasLabelRoom(edge, id, cell, mine)) cost += LABEL_ROOM_COST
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
    // 行の中に空いた升が無ければ、行を問わずに
    else if (line !== undefined) placeNear(id, anchor, direction, extraRows, at)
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

  // 引き継ぐ記号を、先に、今の升に置く（SPEC 6.3 節）。重なるものは、新しいものとして置き直す
  const keptNodes = new Set<string>()
  const keptLabels = new Set<string>()
  const covered = new Set<string>()
  if (previous) {
    for (const node of [...diagram.nodes].sort((x, y) => compareStrings(x.id, y.id))) {
      const prev = previous.nodes.get(node.id)
      if (!prev || prev.kind !== node.kind) continue
      if (prev.at[0] < 0 || prev.at[1] < 0 || !isFree(prev.at, NODE_SPAN, NODE_SPAN)) {
        notices.push(`kept position overlaps, so it was placed again: ${node.id}`)
        continue
      }
      keptNodes.add(node.id)
      place(node.id, prev.at)
    }
    // エンティティのまとめ方（for）を保つ。今の定義で、その名前を使うコントロールだけ
    const uses = new Set<string>()
    for (const step of diagram.placementOrder) {
      if (step.kind === "entity") uses.add(`${step.control}\n${step.name}`)
    }
    for (const [id, controls] of [...previous.entities].sort((x, y) =>
      compareStrings(x[0], y[0])
    )) {
      const name = entityNameOf(id)
      const prev = previous.nodes.get(id)
      if (name === null || !prev) continue
      const mine = [...controls]
        .filter((c) => uses.has(`${c}\n${name}`) && !covered.has(`${c}\n${name}`))
        .sort(compareStrings)
      if (mine.length === 0) continue
      const group: EntityGroup = { id, name, controls: mine }
      groups.push(group)
      nodeById.set(id, { id, kind: "entity", label: name })
      for (const c of mine) {
        covered.add(`${c}\n${name}`)
        addEntityEdge(c, id)
      }
      if (prev.at[0] < 0 || prev.at[1] < 0 || !isFree(prev.at, NODE_SPAN, NODE_SPAN)) {
        notices.push(`kept position overlaps, so it was placed again: ${id}`)
        continue
      }
      keptNodes.add(id)
      place(id, prev.at)
    }
  }

  /** 操作ごとの行に分けた図か（SPEC 6.2 節） */
  const rowed = diagram.placementOrder.some((s) => s.kind === "node" && s.row === true)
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
  // 層に分ける置き方では、記号を、層の順に置く（エンティティは、そのあと）
  const steps = seed === null ? diagram.placementOrder : seededSteps(diagram, seed)
  for (const step of steps) {
    if (step.kind === "node" && seed !== null) {
      placeNear(step.id, step.anchor, step.direction)
      continue
    }
    if (step.kind === "node") {
      const flip = step.anchor !== null && reversed.has(step.anchor)
      let direction = flip ? mirrored(step.direction) : step.direction
      let extraRows = 0
      const anchorItem = step.anchor === null ? undefined : items.get(step.anchor)
      if (step.row === true && items.size > 0) {
        // 新しい行（SPEC 6.2 節）: それまでに置いたものの下に、左（1 つめの行の初め）から。
        // 同じアクターから始めるときは、そのアクターの右に
        const [minC, , , maxR] = bounds()
        const left = bandOrigin ?? minC
        const [gapC] = step.anchor === null ? [0] : labelSizeBetween(step.id, step.anchor)
        const col = anchorItem ? anchorItem.cell[0] + NODE_SPAN + gapC : left
        bandLeft = false
        placeNear(step.id, step.anchor, "right", 0, [col, maxR + ROW_GAP])
        continue
      }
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
      // 操作ごとの行に分けた図では、折り返さない限り、基本コースの並びは、元の記号と同じ行に
      const line =
        rowed && step.main === true && direction === "right" && anchorItem
          ? anchorItem.cell[1]
          : undefined
      placeNear(step.id, step.anchor, direction, extraRows, undefined, line)
      if (step.main === true) {
        if (bandOrigin === null) bandOrigin = items.get(step.id)?.cell[0] ?? null
        if (bandLeft) reversed.add(step.id)
      } else if (flip) {
        reversed.add(step.id)
      }
      continue
    }
    // エンティティ: 同じ名前の組のうち、混み合わない初めの組を共有する。無ければ、新しい組を、コントロールの上に
    if (covered.has(`${step.control}\n${step.name}`)) continue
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

  // 引き継いだのに、重なって置けなかったエンティティを、コントロールの上に
  for (const group of groups) {
    const first = group.controls[0]
    if (!items.has(group.id) && first !== undefined) placeNear(group.id, first, "up")
  }

  // 置いたあとの直し: 線の交わりと、上を通る所を減らす形を探す（T-3.8）
  const parent = new Map<string, string>()
  const fixed = new Set<string>()
  for (const step of diagram.placementOrder) {
    if (step.kind !== "node") continue
    if (step.anchor !== null) parent.set(step.id, step.anchor)
    if (step.main === true) fixed.add(step.id)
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
    items,
    t: labelTs,
    parent,
    fixed,
    unitHeight,
    ...(previous
      ? {
          keep: {
            nodes: keptNodes,
            labels: keptLabels,
            above: new Set([...previous.above].filter((id) => keptNodes.has(id))),
            sides: new Map([...previous.sides].filter(([id]) => keptNodes.has(id)))
          }
        }
      : {})
  })
  for (const id of improved.namesReset) {
    notices.push(`kept name side (beside) overlaps, so it was moved back below: ${id}`)
  }
  for (const id of improved.replaced) {
    notices.push(`kept edge label position overlaps, so it was placed again: label:${id}`)
  }
  for (const id of improved.widened) {
    notices.push(`no room for the edge label, so space was opened: label:${id}`)
  }

  const t = new Map<string, number>()
  for (const edge of [...edges].sort((x, y) => compareStrings(x.id, y.id))) {
    const value = improved.t.get(edge.id)
    if (value !== undefined) t.set(edgeLabelId(edge), value)
  }
  const layout: Layout = {
    cell: [UNIT_WIDTH, unitHeight],
    size: improved.size,
    at: improved.at,
    t
  }

  // 名前の側は、置いたあとの探しが決める（SPEC 6.6 節）。上のときだけ、labelAbove を持つ
  const shown = (node: DiagramNode): DiagramNode => {
    const side = improved.sides.get(node.id)
    if (side !== undefined) return { ...node, labelSide: side }
    return improved.above.has(node.id) ? { ...node, labelAbove: true } : node
  }
  const nodes: DiagramNode[] = diagram.nodes.map(shown)
  for (const group of groups) {
    nodes.push(
      shown({
        id: group.id,
        kind: "entity",
        label: group.name,
        for: [...group.controls].sort(compareStrings)
      })
    )
  }

  // 上限は、1 つの記号が収まる幅までは広げる（SPEC 6.5 節）。広げた上限も超えたら、知らせる
  const width = layout.size[0] * UNIT_WIDTH
  const limit = maxCols * UNIT_WIDTH
  // 人が位置を直した図は、上限を超えていても、そのまま保つ（知らせない。SPEC 6.5 節）
  const warnings =
    width > limit && !inherit
      ? [
          `diagram width (${width}) exceeds the limit (${limit}); the symbols and edge labels did not fit within it`
        ]
      : []
  warnings.push(...notices)

  return {
    diagram: {
      usecase: diagram.usecase,
      nodes: nodes.sort((a, b) => compareStrings(a.id, b.id)),
      edges: edges.sort((a, b) => compareStrings(a.id, b.id)),
      placementOrder: diagram.placementOrder
    },
    layout,
    warnings,
    renames: (renamed?.renames ?? []).filter(([, n]) => nodeById.has(n))
  }
}

/** 層に分ける置き方の、置く順（記号は seed の順、エンティティは、もとの順で、そのあと） */
function seededSteps(diagram: Diagram, seed: Seed): Diagram["placementOrder"] {
  const nodeSteps = new Map<string, Diagram["placementOrder"][number]>()
  const rest: Diagram["placementOrder"][number][] = []
  for (const step of diagram.placementOrder) {
    if (step.kind === "node") nodeSteps.set(step.id, step)
    else rest.push(step)
  }
  const out: Diagram["placementOrder"][number][] = []
  for (const id of seed.order) {
    const step = nodeSteps.get(id)
    if (step) out.push(step)
  }
  for (const step of diagram.placementOrder) {
    if (step.kind === "node" && !seed.order.includes(step.id)) out.push(step)
  }
  return [...out, ...rest]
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
