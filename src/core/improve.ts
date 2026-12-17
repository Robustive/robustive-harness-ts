import {
  CLIP_RADIUS,
  EDGE_LABEL_CLEARANCE,
  EDGE_LABEL_TS,
  NODE_SPAN,
  UNIT_WIDTH,
  edgeLabelPlace,
  edgeLine,
  inflateRect,
  linesCross,
  nodeBoxes,
  nodeCenter,
  pathHitsRect,
  pairedEdges,
  pathsCross,
  rectCells,
  rectsOverlap,
  type EdgeLabelPlace,
  type EdgeLabelShape,
  type NodeBoxes,
  type Point,
  type Rect
} from "./geometry.js"
import {
  compareStrings,
  type Cell,
  type DiagramEdge,
  type DiagramNode,
  type LabelSide
} from "./model.js"

/**
 * 置いたあとの直し（SPEC 6.6 節）。初めの置き方（重みの小さい升を、1 つずつ選ぶ）のあとで、
 * 図の全体の点数が下がる動きを、決まった順で試して、採る。点数は、大事さの順の組（辞書の順で比べる。
 * 上のものを悪くして、下のものを良くする動きは、採らない。ユーザーの決定）:
 * 0. 重なり（R2）: 線の文字が、記号の絵か名前、ほかの線の文字に重なる数と、線の両端（矢印）を隠す数。0 であること
 * 1. 横幅の上限（SPEC 6.5 節）を超えた、細かい升の列の数
 * 2. 線どうしが交わる組の数と、線が、ほかの線の文字か、両端でない記号の絵の上を通る数
 *    （どちらも、別のつながりに見えてしまうので）
 * 3. 線と文字の重なり: 線が、記号の名前の上を通る数（両端の記号の名前も、同じに数える）
 * 4. そのほか: 線の長さ（細かい升の幅 1 つ分あたり LENGTH_COST）、わずかに斜めの線（SLANT_COST）、
 *    線の文字の、線の中ほどからのずれ（LABEL_SHIFT_COST）、図の大きさ（AREA_COST）の和
 * 線は、記号から記号へ、まっすぐ。線の文字は、その線の上の割合 t の点に置く（SPEC 7.1 節）。
 * 記号は、格子の升を 2 つのものが占めない形でしか動かさない。線の文字の重なりは、四角どうしで確かめる。
 */

/**
 * 水平でも垂直でもない線の区間の点の上限。傾きがわずかなほど重い（記号が半升ずれて並ぶ所が、いちばん気になる）。
 * 45 度では 0
 */
const SLANT_COST = 8
/** 線の長さ、細かい升の幅 1 つ分あたりの点 */
const LENGTH_COST = 1
/** 図の幅と高さ、細かい升の幅 1 つ分あたりの点 */
const AREA_COST = 3
/** 線の文字の、線の中ほど（t = 0.5）からのずれ 1 あたりの点 */
const LABEL_SHIFT_COST = 6
/** 1 つの記号を動かす先を探す範囲（細かい升の数。今の升から、縦横に） */
const MOVE_RADIUS = 4
/** まとまり（枝）を、縦にずらす量（細かい升の数） */
const GROUP_SHIFTS = [-6, -4, -2, 2, 4, 6]
/** まとまりの大きさの上限（記号の数の割合）。これより大きいものは、動かさない */
const GROUP_MAX_SHARE = 0.6
/** 繰り返しの上限（すべての動きを、ひと通り試すのを 1 回と数える） */
const MAX_ROUNDS = 12
/** 線の文字の置き場が無いとき、記号の間をあける回数の上限 */
const MAX_WIDENS = 60
/** 下がったと見なす、点の差の下限（小数の誤差で、行き来しないように） */
const EPSILON = 1e-6

/** 点数の組: [重なり, 横幅の上限を超えた列, 線の交わり, 線と文字の重なり, そのほか]（小さいほど良い） */
type Score = [number, number, number, number, number]

const ZERO: Score = [0, 0, 0, 0, 0]

function add(a: Score, b: Score): Score {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2], a[3] + b[3], a[4] + b[4]]
}

function sub(a: Score, b: Score): Score {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2], a[3] - b[3], a[4] - b[4]]
}

/** a が b より良い（辞書の順で小さい）か。数えるもの（初めの 4 つ）は、ちょうどで比べる */
function better(a: Score, b: Score): boolean {
  for (let i = 0; i < 4; i++) {
    const x = a[i] ?? 0
    const y = b[i] ?? 0
    if (x !== y) return x < y
  }
  return a[4] < b[4] - EPSILON
}

/** 格子に置いた記号の、左上の升と大きさ */
export interface Placed {
  readonly cell: Cell
  readonly cols: number
  readonly rows: number
}

export interface Improved {
  /** 記号の升（空の列と行は、詰めてある。左上が 0, 0） */
  readonly at: Map<string, Cell>
  /** 線の文字の t（線の id から） */
  readonly t: Map<string, number>
  /** 図の、細かい升の列の数と、行の数（記号と、線の文字が掛かる升） */
  readonly size: [number, number]
  /** 名前を記号の上に出す記号 */
  readonly above: ReadonlySet<string>
  /** 名前を記号の横に出す記号と、その側 */
  readonly sides: ReadonlyMap<string, LabelSide>
  /** 引き継いだ t が重なったので、選び直した線の文字（線の id） */
  readonly replaced: readonly string[]
  /** 引き継いだ横の名前が重なったので、下に戻した記号 */
  readonly namesReset: readonly string[]
  /** 引き継ぐとき、線の文字の置き場が無いので、両端の間をあけた線（線の id。id の順。SPEC 6.3 節） */
  readonly widened: readonly string[]
}

export interface ImproveInput {
  /** 記号（エンティティを含む） */
  readonly nodes: readonly DiagramNode[]
  readonly edges: readonly DiagramEdge[]
  /** 文字のある線の、文字の形（線の id から） */
  readonly shapes: ReadonlyMap<string, EdgeLabelShape>
  /** 記号の、今の升 */
  readonly items: ReadonlyMap<string, Placed>
  /** 線の文字の、今の t（線の id から） */
  readonly t: ReadonlyMap<string, number>
  /**
   * 記号の親（初めの置き方で、近くに置いた記号。エンティティは、使うコントロール）。
   * 親から子へたどれる記号を、1 つのまとまり（枝）として動かす
   */
  readonly parent: ReadonlyMap<string, string>
  /**
   * 基本コースの並びの記号。順を保つため、横には動かさない（縦にずらすのは、よい。SPEC 6.6 節）。
   * まとまり（枝）としては、動かさない
   */
  readonly fixed: ReadonlySet<string>
  readonly unitHeight: number
  /** 図の横幅の上限（細かい升の数。上限なしは Infinity） */
  readonly maxCols: number
  /**
   * 引き継いだもの（SPEC 6.3 節）。あれば、引き継いだ記号と線の文字は動かさず、空いた列と行も詰めない
   * （新しいものだけを動かす）
   */
  readonly keep?: {
    /** 位置を保つ記号 */
    readonly nodes: ReadonlySet<string>
    /** t を保つ線の文字（線の id） */
    readonly labels: ReadonlySet<string>
    /** 名前を記号の上に出していた記号 */
    readonly above: ReadonlySet<string>
    /** 名前を記号の横に出していた記号 */
    readonly sides?: ReadonlyMap<string, LabelSide>
  }
}

const keyOf = (c: number, r: number): string => `${c},${r}`

/** 線の道と、その長さ、囲む範囲（先に範囲で、掛からないものを除く） */
interface Route {
  readonly points: readonly [Point, Point]
  /** 両端の記号の、中心から縁までの距離 */
  readonly radii: readonly [number, number]
  readonly length: number
  readonly minX: number
  readonly minY: number
  readonly maxX: number
  readonly maxY: number
}

function routeWithBounds(a: Point, b: Point, radii: readonly [number, number]): Route {
  return {
    points: [a, b],
    radii,
    length: Math.hypot(b.x - a.x, b.y - a.y),
    minX: Math.min(a.x, b.x),
    minY: Math.min(a.y, b.y),
    maxX: Math.max(a.x, b.x),
    maxY: Math.max(a.y, b.y)
  }
}

/** 線の斜めの点（水平か垂直なら 0。傾きが小さいほど SLANT_COST に近い） */
function slantCost(route: Route): number {
  const [p, q] = route.points
  if (!p || !q) return 0
  const dx = Math.abs(q.x - p.x)
  const dy = Math.abs(q.y - p.y)
  const small = Math.min(dx, dy)
  if (small < 0.5) return 0
  return SLANT_COST * (1 - small / Math.max(dx, dy))
}

function routeHitsRect(route: Route, r: Rect): boolean {
  if (route.maxX < r.x || r.x + r.w < route.minX || route.maxY < r.y || r.y + r.h < route.minY) {
    return false
  }
  return pathHitsRect(route.points, r)
}

/** 置き方の全体（記号の升、線の文字の t、名前の側） */
interface State {
  readonly items: Map<string, Placed>
  readonly t: Map<string, number>
}

/**
 * 置いたあとの直し。動かしたあとの、記号の升と、線の文字の t を返す（空の列と行は、詰めてある）。
 * 同じ入力からは、同じ結果になる（試す順は、id の順と、決まった動きの順）。
 */
export function improveLayout(input: ImproveInput): Improved {
  const { unitHeight, shapes } = input
  const nodeIds = input.nodes.map((n) => n.id).sort(compareStrings)
  const nodeById = new Map(input.nodes.map((n) => [n.id, n]))
  const edges = [...input.edges].sort((a, b) => compareStrings(a.id, b.id))
  const labelled = edges.filter((e) => shapes.has(e.id) && e.from !== e.to)
  /** 同じ 2 つの記号を、行きと帰りで結ぶ線（平行にずらす。SPEC 7.1 節） */
  const paired = pairedEdges(edges)
  const labelledIds = labelled.map((e) => e.id)
  const labelledById = new Map(labelled.map((e) => [e.id, e]))
  const edgesOfNode = new Map<string, DiagramEdge[]>()
  for (const e of edges) {
    for (const end of new Set([e.from, e.to])) {
      edgesOfNode.set(end, [...(edgesOfNode.get(end) ?? []), e])
    }
  }
  /** 名前を記号の上に出す記号（SPEC 6.6 節。ほかは下） */
  const above = new Set<string>(input.keep?.above ?? [])
  /** 名前を記号の横に出す記号（上とは、どちらか 1 つ） */
  const sides = new Map<string, LabelSide>(input.keep?.sides ?? [])
  const keptNodes = input.keep?.nodes ?? new Set<string>()
  const keptLabels = input.keep?.labels ?? new Set<string>()
  const inherit = input.keep !== undefined
  /**
   * 引き継ぐときの、動かしてよい範囲（置いた記号の右の外と、下の外）。新しい記号を、図の外へ動かして、
   * つながる相手から遠く離さない（SPEC 6.3 節）
   */
  let extentC = 0
  let extentR = 0
  for (const p of input.items.values()) {
    extentC = Math.max(extentC, p.cell[0] + p.cols)
    extentR = Math.max(extentR, p.cell[1] + p.rows)
  }

  // --- 格子（記号だけ。線の文字は、線の上の t で決まる） ---
  const items = new Map<string, Placed>()
  const owner = new Map<string, string>()
  const colCount = new Map<number, number>()
  const rowCount = new Map<number, number>()
  const tOf = new Map<string, number>()
  const bump = (m: Map<number, number>, k: number, d: number): void => {
    const v = (m.get(k) ?? 0) + d
    if (v === 0) m.delete(k)
    else m.set(k, v)
  }
  const put = (id: string, cell: Cell, cols: number, rows: number): void => {
    items.set(id, { cell, cols, rows })
    for (let r = cell[1]; r < cell[1] + rows; r++) {
      bump(rowCount, r, 1)
      for (let c = cell[0]; c < cell[0] + cols; c++) owner.set(keyOf(c, r), id)
    }
    for (let c = cell[0]; c < cell[0] + cols; c++) bump(colCount, c, 1)
    forgetNode(id)
  }
  const lift = (id: string): Placed | undefined => {
    const item = items.get(id)
    if (!item) return undefined
    const { cell, cols, rows } = item
    for (let r = cell[1]; r < cell[1] + rows; r++) {
      bump(rowCount, r, -1)
      for (let c = cell[0]; c < cell[0] + cols; c++) owner.delete(keyOf(c, r))
    }
    for (let c = cell[0]; c < cell[0] + cols; c++) bump(colCount, c, -1)
    items.delete(id)
    forgetNode(id)
    return item
  }
  const isFree = (cell: Cell, cols: number, rows: number): boolean => {
    for (let r = cell[1]; r < cell[1] + rows; r++) {
      for (let c = cell[0]; c < cell[0] + cols; c++) if (owner.has(keyOf(c, r))) return false
    }
    return true
  }
  const load = (state: State): void => {
    items.clear()
    owner.clear()
    colCount.clear()
    rowCount.clear()
    nodeGeom.clear()
    labelCache.clear()
    routeCache.clear()
    for (const id of [...state.items.keys()].sort(compareStrings)) {
      const p = state.items.get(id)
      if (p) put(id, p.cell, p.cols, p.rows)
    }
    tOf.clear()
    for (const id of labelledIds) setT(id, state.t.get(id) ?? 0.5)
  }
  const snapshot = (): State => ({ items: new Map(items), t: new Map(tOf) })

  /** 線の文字の置き場と、線の道の、覚え（記号の形か t が変わったら、忘れる） */
  const labelCache = new Map<string, EdgeLabelPlace | null>()
  const routeCache = new Map<string, Route | null>()
  function forgetNode(id: string): void {
    nodeGeom.delete(id)
    for (const e of edgesOfNode.get(id) ?? []) {
      labelCache.delete(e.id)
      routeCache.delete(e.id)
    }
  }
  function setT(id: string, t: number): void {
    if (tOf.get(id) === t) return
    tOf.set(id, t)
    labelCache.delete(id)
  }

  // --- 形（記号の絵と名前、線の文字）。記号は、動かしたものだけ、作り直す ---
  const nodeGeom = new Map<string, { center: Point; boxes: NodeBoxes }>()
  const geomOf = (id: string): { center: Point; boxes: NodeBoxes } | undefined => {
    const cached = nodeGeom.get(id)
    if (cached) return cached
    const node = nodeById.get(id)
    const cell = items.get(id)?.cell
    if (!node || !cell) return undefined
    const side = sides.get(id)
    const shown: DiagramNode =
      side !== undefined
        ? { ...node, labelSide: side }
        : above.has(id)
          ? { ...node, labelAbove: true }
          : node
    const g = {
      center: nodeCenter(shown, cell, unitHeight),
      boxes: nodeBoxes(shown, cell, unitHeight)
    }
    nodeGeom.set(id, g)
    return g
  }
  /** 線の文字の置き場。置けない（線が短すぎる）ときは null */
  const labelOf = (edge: DiagramEdge): EdgeLabelPlace | null => {
    if (labelCache.has(edge.id)) return labelCache.get(edge.id) ?? null
    const t = tOf.get(edge.id) ?? 0.5
    const shape = shapes.get(edge.id)
    const line = lineOf(edge)
    const from = nodeById.get(edge.from)
    const to = nodeById.get(edge.to)
    if (!shape || !line || !from || !to) {
      labelCache.set(edge.id, null)
      return null
    }
    const [a, b] = line
    const pair = paired.has(edge.id)
    const place = edgeLabelPlace(shape, a, CLIP_RADIUS[from.kind], b, CLIP_RADIUS[to.kind], t, pair)
    labelCache.set(edge.id, place)
    return place
  }
  /** 線の両端（行きと帰りの線は、平行にずらしたもの） */
  const lineOf = (edge: DiagramEdge): [Point, Point] | null => {
    const a = geomOf(edge.from)?.center
    const b = geomOf(edge.to)?.center
    return a && b ? edgeLine(a, b, paired.has(edge.id)) : null
  }
  const routeOf = (edge: DiagramEdge): Route | null => {
    const cached = routeCache.get(edge.id)
    if (cached !== undefined) return cached
    const route = makeRoute(edge)
    routeCache.set(edge.id, route)
    return route
  }
  const makeRoute = (edge: DiagramEdge): Route | null => {
    const line = lineOf(edge)
    const from = nodeById.get(edge.from)
    const to = nodeById.get(edge.to)
    if (!line || !from || !to) return null
    return routeWithBounds(line[0], line[1], [CLIP_RADIUS[from.kind], CLIP_RADIUS[to.kind]])
  }

  // --- 点数 ---
  /** 記号と、線の文字が掛かる、細かい升の列と行 */
  const usedLines = (): { cols: Set<number>; rows: Set<number> } => {
    const cols = new Set(colCount.keys())
    const rows = new Set(rowCount.keys())
    // 横に出した名前が掛かる升も、図の大きさに入れる
    for (const id of sides.keys()) {
      const g = geomOf(id)
      if (!g) continue
      const [c0, r0, c1, r1] = rectCells(g.boxes.label, unitHeight)
      for (let c = c0; c <= c1; c++) cols.add(c)
      for (let r = r0; r <= r1; r++) rows.add(r)
    }
    for (const e of labelled) {
      const place = labelOf(e)
      if (!place) continue
      const [c0, r0, c1, r1] = rectCells(place.rect, unitHeight)
      for (let c = c0; c <= c1; c++) cols.add(c)
      for (let r = r0; r <= r1; r++) rows.add(r)
    }
    return { cols, rows }
  }
  const areaScore = (): Score => {
    const { cols, rows } = usedLines()
    return [
      0,
      Math.max(0, cols.size - input.maxCols),
      0,
      0,
      AREA_COST * (cols.size + (rows.size * unitHeight) / UNIT_WIDTH)
    ]
  }

  /** 線の文字（まわりの空きを含む）が、記号の絵か名前に重なる数 */
  const labelNodeOverlaps = (rect: Rect, id: string): number => {
    const g = geomOf(id)
    if (!g) return 0
    return (
      (rectsOverlap(rect, g.boxes.symbol) ? 1 : 0) + (rectsOverlap(rect, g.boxes.label) ? 1 : 0)
    )
  }

  /**
   * 点数のうち、道が変わる線 changed、範囲が変わる記号 movedNodes と線の文字 movedLabels にかかわる分。
   * 動かす前とあとで、この差を比べれば、全体の差になる。すべてを渡せば、全体の点数（横幅と大きさを除く）
   */
  const partial = (
    changed: ReadonlySet<string>,
    movedNodes: ReadonlySet<string>,
    movedLabels: ReadonlySet<string>
  ): Score => {
    let overlaps = 0
    let crossings = 0
    let hits = 0
    let soft = 0
    const routes: (Route | null)[] = edges.map((e) => routeOf(e))
    const places = new Map<string, EdgeLabelPlace | null>()
    for (const e of labelled) places.set(e.id, labelOf(e))
    const rectOf = (id: string): Rect | undefined => places.get(id)?.rect
    for (let i = 0; i < edges.length; i++) {
      const e = edges[i]
      const route = routes[i]
      if (!e || !route) continue
      if (changed.has(e.id)) {
        soft += (route.length / UNIT_WIDTH) * LENGTH_COST + slantCost(route)
        for (const id of nodeIds) {
          hits += nameHits(route, id)
          crossings += symbolHits(e, route, id)
        }
        for (const f of labelledIds) {
          const rect = f === e.id ? undefined : rectOf(f)
          if (rect && routeHitsRect(route, rect)) crossings++
        }
      } else {
        for (const id of movedNodes) {
          hits += nameHits(route, id)
          crossings += symbolHits(e, route, id)
        }
        for (const f of movedLabels) {
          const rect = f === e.id ? undefined : rectOf(f)
          if (rect && routeHitsRect(route, rect)) crossings++
        }
      }
    }
    // 交わる組: 道が変わる線と、ほかの線（どちらも変わる組は、1 度だけ数える）
    for (let i = 0; i < edges.length; i++) {
      const e = edges[i]
      const p = routes[i]
      if (!e || !p || !changed.has(e.id)) continue
      for (let j = 0; j < edges.length; j++) {
        if (j === i) continue
        const f = edges[j]
        const q = routes[j]
        if (!f || !q || (j < i && changed.has(f.id))) continue
        if (p.maxX < q.minX || q.maxX < p.minX || p.maxY < q.minY || q.maxY < p.minY) continue
        const share = e.from === f.from || e.from === f.to || e.to === f.from || e.to === f.to
        if (linesCross(p.points, p.radii, q.points, q.radii, share)) crossings++
      }
    }
    // 重なり（R2）
    for (const l of labelledIds) {
      const place = places.get(l)
      const moved = movedLabels.has(l)
      if (moved) {
        soft += Math.abs((tOf.get(l) ?? 0.5) - 0.5) * LABEL_SHIFT_COST
        if (!place || !place.clearsEnds) overlaps++
      }
      if (!place) continue
      const rect = inflateRect(place.rect, EDGE_LABEL_CLEARANCE)
      if (moved) {
        for (const id of nodeIds) overlaps += labelNodeOverlaps(rect, id)
        for (const m of labelledIds) {
          if (m === l || (movedLabels.has(m) && compareStrings(m, l) < 0)) continue
          const other = rectOf(m)
          if (other && rectsOverlap(rect, other)) overlaps++
        }
      } else {
        for (const id of movedNodes) overlaps += labelNodeOverlaps(rect, id)
      }
    }
    // 横に出した名前と、ほかの記号の絵と名前の重なり（R2。下と上の名前は、記号の升の中に収まる）
    for (const s of sides.keys()) {
      const gs = geomOf(s)
      if (!gs) continue
      for (const id of nodeIds) {
        if (id === s || !(movedNodes.has(s) || movedNodes.has(id))) continue
        const g = geomOf(id)
        if (!g) continue
        if (rectsOverlap(gs.boxes.label, g.boxes.symbol)) overlaps++
        // 横どうしは、1 度だけ数える
        if (sides.has(id) && compareStrings(id, s) < 0) continue
        if (rectsOverlap(gs.boxes.label, g.boxes.label)) overlaps++
      }
    }
    return [overlaps, 0, crossings, hits, soft]
  }
  /** 線が、記号 id の名前（両端の記号でも）を通るか（1 か 0） */
  function nameHits(route: Route, id: string): number {
    const g = geomOf(id)
    return g && routeHitsRect(route, g.boxes.label) ? 1 : 0
  }
  /** 線が、両端でない記号 id の絵を通るか（1 か 0） */
  function symbolHits(e: DiagramEdge, route: Route, id: string): number {
    if (id === e.from || id === e.to) return 0
    const g = geomOf(id)
    return g && routeHitsRect(route, g.boxes.symbol) ? 1 : 0
  }
  const allEdgeIds = new Set(edges.map((e) => e.id))
  const allNodeIds = new Set(nodeIds)
  const allLabelIds = new Set(labelledIds)
  const fullScore = (): Score => add(partial(allEdgeIds, allNodeIds, allLabelIds), areaScore())

  /** 動かす記号 nodes と、t を変える線の文字 labels から、道が変わる線、範囲が変わる記号と線の文字 */
  const affected = (
    nodes: Iterable<string>,
    labels: Iterable<string>
  ): { changed: Set<string>; movedNodes: Set<string>; movedLabels: Set<string> } => {
    const movedNodes = new Set<string>()
    for (const id of nodes) if (nodeById.has(id)) movedNodes.add(id)
    const changed = new Set<string>()
    for (const id of movedNodes) for (const e of edgesOfNode.get(id) ?? []) changed.add(e.id)
    const movedLabels = new Set<string>()
    for (const id of labels) if (labelledById.has(id)) movedLabels.add(id)
    for (const id of changed) if (labelledById.has(id)) movedLabels.add(id)
    return { changed, movedNodes, movedLabels }
  }
  const scoreOf = (a: ReturnType<typeof affected>): Score =>
    add(partial(a.changed, a.movedNodes, a.movedLabels), areaScore())

  /** 線の文字が、置けないか、矢印を隠すか、ほかのものに重なるか */
  const conflicts = (edge: DiagramEdge): boolean => {
    const place = labelOf(edge)
    if (!place || !place.clearsEnds) return true
    const rect = inflateRect(place.rect, EDGE_LABEL_CLEARANCE)
    for (const id of nodeIds) if (labelNodeOverlaps(rect, id) > 0) return true
    for (const f of labelled) {
      if (f.id === edge.id) continue
      const other = labelOf(f)
      if (other && rectsOverlap(rect, other.rect)) return true
    }
    return false
  }
  const overlapTotal = (): number => partial(new Set(), allNodeIds, allLabelIds)[0]

  /** 線の文字の t を、点数の最も小さい値に選び直す（今の t も候補。同じなら、今の t、中ほどに近い t の順） */
  const relabelBest = (edge: DiagramEdge): void => {
    const cur = tOf.get(edge.id)
    if (cur === undefined) return
    const only = affected([], [edge.id])
    let best: { t: number; cost: Score } = { t: cur, cost: scoreOf(only) }
    for (const t of EDGE_LABEL_TS) {
      if (t === cur) continue
      setT(edge.id, t)
      const cost = scoreOf(only)
      if (better(cost, best.cost)) best = { t, cost }
    }
    setT(edge.id, best.t)
  }
  /** 重なる線の文字の t を、id の順に選び直す */
  const repairLabels = (ids: Iterable<string> = labelledIds): void => {
    for (const id of [...ids].sort(compareStrings)) {
      const e = labelledById.get(id)
      if (e && conflicts(e)) relabelBest(e)
    }
  }

  // --- 詰めることと、あけること ---
  /** 記号を、列 from より右（以上）を dc、行 from より下（以上）を dr だけ、ずらす */
  const shiftNodes = (axis: 0 | 1, from: number, d: number): void => {
    const moves: [string, Placed][] = []
    for (const id of [...items.keys()].sort(compareStrings)) {
      const p = items.get(id)
      if (p && p.cell[axis] >= from) moves.push([id, p])
    }
    for (const [id] of moves) lift(id)
    for (const [id, p] of moves) {
      const cell: Cell = axis === 0 ? [p.cell[0] + d, p.cell[1]] : [p.cell[0], p.cell[1] + d]
      put(id, cell, p.cols, p.rows)
    }
  }
  /** 左上を 0, 0 に（すべてを同じだけずらすので、形は変わらない） */
  const toOrigin = (): void => {
    const { cols, rows } = usedLines()
    if (cols.size === 0) return
    const minC = Math.min(...cols)
    const minR = Math.min(...rows)
    if (minC === 0 && minR === 0) return
    const next = new Map<string, Placed>()
    for (const [id, p] of items) next.set(id, { ...p, cell: [p.cell[0] - minC, p.cell[1] - minR] })
    load({ items: next, t: tOf })
  }
  /**
   * 空の列と行（記号も、線の文字も掛からない）を詰める。詰めると線が短くなり、線の文字が重なることがある。
   * そのときは、線の文字の t を選び直し、それでも重なりが増えるなら、その列か行は詰めない
   */
  const compactAll = (): void => {
    // 引き継ぐときは、詰めない（人が置いた位置が、動いてしまうので。SPEC 6.3 節）
    if (inherit) return
    const before = snapshot()
    const overlapsBefore = overlapTotal()
    const { cols, rows } = usedLines()
    const colList = [...cols].sort((a, b) => a - b)
    const rowList = [...rows].sort((a, b) => a - b)
    const ci = new Map(colList.map((c, i) => [c, i]))
    const ri = new Map(rowList.map((r, i) => [r, i]))
    const next = new Map<string, Placed>()
    for (const [id, p] of items) {
      next.set(id, { ...p, cell: [ci.get(p.cell[0]) ?? 0, ri.get(p.cell[1]) ?? 0] })
    }
    load({ items: next, t: tOf })
    repairLabels()
    if (overlapTotal() <= overlapsBefore) {
      toOrigin()
      return
    }
    // 1 つずつ、右と下から
    load(before)
    for (const axis of [0, 1] as const) {
      const used = axis === 0 ? usedLines().cols : usedLines().rows
      const lo = Math.min(...used)
      const hi = Math.max(...used)
      for (let k = hi - 1; k > lo; k--) {
        const now = axis === 0 ? usedLines().cols : usedLines().rows
        if (now.has(k)) continue
        const keep = snapshot()
        shiftNodes(axis, k + 1, -1)
        repairLabels()
        if (overlapTotal() > overlapsBefore) load(keep)
      }
    }
    toOrigin()
  }

  /**
   * 線の文字の置き場が無い（どの t でも重なる）ときは、両端の記号の間を、1 列か 1 行ずつあける
   * （SPEC 7.1 節。文字のある線でつながる記号は、隣に詰めない）
   */
  const widen = (onWiden?: (edgeId: string, axis: 0 | 1) => void): void => {
    for (let n = 0; n < MAX_WIDENS; n++) {
      repairLabels()
      const bad = labelled.find((e) => conflicts(e))
      if (!bad) return
      const a = items.get(bad.from)?.cell
      const b = items.get(bad.to)?.cell
      if (!a || !b) return
      const dx = Math.abs(b[0] - a[0]) * UNIT_WIDTH
      const dy = Math.abs(b[1] - a[1]) * unitHeight
      const axis: 0 | 1 = dx >= dy ? 0 : 1
      shiftNodes(axis, Math.max(a[axis], b[axis]), 1)
      onWiden?.(bad.id, axis)
    }
    repairLabels()
  }

  // --- 動き ---
  interface Trial {
    /** 動かす記号と、行き先 */
    readonly moves: ReadonlyMap<string, Cell>
    /** t を選び直す線の文字（線の id） */
    readonly relabel: readonly string[]
    /** t を、決めた値にする線の文字 */
    readonly t?: ReadonlyMap<string, number>
  }
  const applyMoves = (moves: ReadonlyMap<string, Cell>): Map<string, Placed> | null => {
    const lifted = new Map<string, Placed>()
    for (const id of moves.keys()) {
      const p = lift(id)
      if (p) lifted.set(id, p)
    }
    for (const [id, cell] of moves) {
      const p = lifted.get(id)
      if (!p || !isFree(cell, p.cols, p.rows)) {
        for (const placedId of moves.keys()) if (items.has(placedId)) lift(placedId)
        for (const [back, q] of lifted) put(back, q.cell, q.cols, q.rows)
        return null
      }
      put(id, cell, p.cols, p.rows)
    }
    return lifted
  }
  const undoMoves = (lifted: ReadonlyMap<string, Placed>): void => {
    for (const id of lifted.keys()) lift(id)
    for (const [id, p] of lifted) put(id, p.cell, p.cols, p.rows)
  }

  /**
   * 動かしたあと、t を選び直す線の文字: 指定のものと、動いた線の文字か、動いた記号に掛かる線の文字のうち、
   * 重なるもの（動きは、当ててある）
   */
  const repairSet = (trial: Trial, movedNodes: ReadonlySet<string>): string[] => {
    const out = new Set(trial.relabel.filter((id) => !keptLabels.has(id)))
    const boxes: Rect[] = []
    for (const id of movedNodes) {
      const g = geomOf(id)
      if (g) boxes.push(g.boxes.symbol, g.boxes.label)
    }
    for (const e of labelled) {
      if (out.has(e.id) || keptLabels.has(e.id)) continue
      const touches = movedNodes.has(e.from) || movedNodes.has(e.to) || trial.t?.has(e.id) === true
      const place = labelOf(e)
      const rect = place ? inflateRect(place.rect, EDGE_LABEL_CLEARANCE) : null
      const hit = rect !== null && boxes.some((b) => rectsOverlap(rect, b))
      if ((touches || hit) && conflicts(e)) out.add(e.id)
    }
    return [...out].sort(compareStrings)
  }

  /**
   * 動きを試し、点数の差（あと − 前。組の要素ごと）と、t を選び直す線の文字を返して、元に戻す。
   * 置けなければ null。差は、動きにかかわる分だけで数えるので、差どうしを、辞書の順で比べられる
   */
  const tryTrial = (trial: Trial): { delta: Score; repair: string[] } | null => {
    const tBefore = new Map(tOf)
    const lifted = applyMoves(trial.moves)
    if (!lifted) return null
    for (const [id, t] of trial.t ?? []) setT(id, t)
    const movedNodes = new Set(trial.moves.keys())
    const repair = repairSet(trial, movedNodes)
    undoMoves(lifted)
    for (const [id, t] of tBefore) setT(id, t)
    const scope = affected(movedNodes, [...repair, ...(trial.t?.keys() ?? [])])
    const before = scoreOf(scope)
    applyMoves(trial.moves)
    for (const [id, t] of trial.t ?? []) setT(id, t)
    for (const id of repair) {
      const e = labelledById.get(id)
      if (e) relabelBest(e)
    }
    const after = scoreOf(scope)
    undoMoves(lifted)
    for (const [id, t] of tBefore) setT(id, t)
    return { delta: sub(after, before), repair }
  }
  const commitTrial = (trial: Trial, repair: readonly string[]): void => {
    applyMoves(trial.moves)
    for (const [id, t] of trial.t ?? []) setT(id, t)
    for (const id of repair) {
      const e = labelledById.get(id)
      if (e) relabelBest(e)
    }
  }

  // --- まとまり（枝） ---
  const children = new Map<string, string[]>()
  for (const id of nodeIds) {
    const p = input.parent.get(id)
    if (p !== undefined) children.set(p, [...(children.get(p) ?? []), id])
  }
  const subtree = (root: string): string[] => {
    const out: string[] = []
    const stack = [root]
    const seen = new Set<string>()
    while (stack.length > 0) {
      const id = stack.pop()
      if (id === undefined || seen.has(id)) continue
      seen.add(id)
      out.push(id)
      for (const c of children.get(id) ?? []) stack.push(c)
    }
    return out.sort(compareStrings)
  }

  /**
   * まとまりの動き: 記号を、同じ変え方で動かす（両端がまとまりの中の線の文字は、線といっしょに動く）。
   * 片方だけの線の文字は、t を選び直す
   */
  const groupTrials = (root: string): Trial[] => {
    const members = new Set(subtree(root))
    if (members.size > nodeIds.length * GROUP_MAX_SHARE) return []
    for (const id of members) if (input.fixed.has(id) || keptNodes.has(id)) return []
    const placed = [...members].filter((id) => items.has(id))
    if (placed.length === 0) return []
    const relabel = labelled
      .filter((e) => members.has(e.from) !== members.has(e.to))
      .map((e) => e.id)
    let minR = Infinity
    let maxR = -Infinity
    for (const id of placed) {
      const p = items.get(id)
      if (!p) continue
      minR = Math.min(minR, p.cell[1])
      maxR = Math.max(maxR, p.cell[1] + p.rows)
    }
    let allMinR = Infinity
    let allMaxR = -Infinity
    for (const [id, p] of items) {
      if (members.has(id)) continue
      allMinR = Math.min(allMinR, p.cell[1])
      allMaxR = Math.max(allMaxR, p.cell[1] + p.rows)
    }
    const transforms: ((p: Placed) => Cell)[] = []
    const parentId = input.parent.get(root)
    const parentCell = parentId === undefined ? undefined : items.get(parentId)
    if (parentCell) {
      // 親の記号の行を軸に、鏡に映す（基本コースの下の枝を、上へ。上の枝を、下へ）
      const axis = parentCell.cell[1] * 2 + parentCell.rows
      transforms.push((p) => [p.cell[0], axis - p.cell[1] - p.rows])
      // 親の記号の列を軸に、左右に映す（右へ伸びる枝を、左へ。横幅の上限に近いとき）
      const axisC = parentCell.cell[0] * 2 + parentCell.cols
      transforms.push((p) => [axisC - p.cell[0] - p.cols, p.cell[1]])
    }
    for (const dc of GROUP_SHIFTS) transforms.push((p) => [p.cell[0] + dc, p.cell[1]])
    for (const dr of GROUP_SHIFTS) transforms.push((p) => [p.cell[0], p.cell[1] + dr])
    if (Number.isFinite(allMinR)) {
      // ほかのすべての上へ、下へ
      const up = allMinR - maxR
      const down = allMaxR - minR
      if (up < 0) transforms.push((p) => [p.cell[0], p.cell[1] + up])
      if (down > 0) transforms.push((p) => [p.cell[0], p.cell[1] + down])
    }
    return transforms.map((t) => {
      const moves = new Map<string, Cell>()
      for (const id of placed) {
        const p = items.get(id)
        if (p) moves.set(id, t(p))
      }
      return { moves, relabel }
    })
  }

  /**
   * 1 つの記号の動き: まわりの空いた升へ。つながる線の文字の t を選び直す形も、近い升で試す。
   * 基本コースの記号は、縦にだけ（順を保つ）
   */
  const nodeTrials = (id: string): Trial[] => {
    const p = items.get(id)
    if (!p) return []
    if (keptNodes.has(id)) return []
    const vertical = input.fixed.has(id)
    const relabel = (edgesOfNode.get(id) ?? [])
      .filter((e) => labelledById.has(e.id))
      .map((e) => e.id)
    const out: Trial[] = []
    const seen = new Set<string>()
    const push = (cell: Cell, withRelabel: readonly string[]): void => {
      if (cell[0] === p.cell[0] && cell[1] === p.cell[1]) return
      if (vertical && cell[0] !== p.cell[0]) return
      const k = `${keyOf(cell[0], cell[1])}/${String(withRelabel.length)}`
      if (seen.has(k)) return
      seen.add(k)
      out.push({ moves: new Map([[id, cell]]), relabel: withRelabel })
    }
    for (let dr = -MOVE_RADIUS; dr <= MOVE_RADIUS; dr++) {
      for (let dc = -MOVE_RADIUS; dc <= MOVE_RADIUS; dc++) {
        push([p.cell[0] + dc, p.cell[1] + dr], [])
      }
    }
    if (relabel.length > 0) {
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -1; dc <= 1; dc++) push([p.cell[0] + dc, p.cell[1] + dr], relabel)
      }
    }
    return out
  }

  /** 線の文字の動き: 線に沿って、t を変える */
  const labelTrials = (edgeId: string): Trial[] => {
    if (keptLabels.has(edgeId)) return []
    const cur = tOf.get(edgeId)
    return EDGE_LABEL_TS.filter((t) => t !== cur).map((t) => ({
      moves: new Map<string, Cell>(),
      relabel: [],
      t: new Map([[edgeId, t]])
    }))
  }

  /** 交わる 2 本の線の、端の記号どうしを入れ替える動き（基本コースの記号は除く） */
  const swapTrials = (): Trial[] => {
    const routes = edges.map((e) => routeOf(e))
    const out: Trial[] = []
    const seen = new Set<string>()
    for (let i = 0; i < edges.length; i++) {
      for (let j = i + 1; j < edges.length; j++) {
        const e = edges[i]
        const f = edges[j]
        const p = routes[i]
        const q = routes[j]
        if (!e || !f || !p || !q || !pathsCross(p.points, q.points)) continue
        for (const x of [e.from, e.to]) {
          for (const y of [f.from, f.to]) {
            if (x === y || input.fixed.has(x) || input.fixed.has(y)) continue
            if (keptNodes.has(x) || keptNodes.has(y)) continue
            const k = compareStrings(x, y) < 0 ? `${x}|${y}` : `${y}|${x}`
            if (seen.has(k)) continue
            seen.add(k)
            const px = items.get(x)
            const py = items.get(y)
            if (!px || !py || px.cols !== py.cols || px.rows !== py.rows) continue
            const relabel = [...(edgesOfNode.get(x) ?? []), ...(edgesOfNode.get(y) ?? [])]
              .filter((g) => labelledById.has(g.id))
              .map((g) => g.id)
              .filter((g, n, all) => all.indexOf(g) === n)
            out.push({
              moves: new Map([
                [x, py.cell],
                [y, px.cell]
              ]),
              relabel
            })
          }
        }
      }
    }
    return out
  }

  /** 1 つの組の動きのうち、点数の最も下がるものを採る。採ったら、詰めて、全体の点数を確かめる */
  let current: Score = ZERO
  const tryBest = (trials: readonly Trial[]): boolean => {
    let best: { trial: Trial; delta: Score; repair: string[] } | null = null
    for (const trial of trials) {
      // 置けない升は、先に除く（安い）
      let free = true
      for (const [id, cell] of trial.moves) {
        const p = items.get(id)
        // 引き継ぐときは、図を左と上へは広げない（今ある記号が動くので）
        if (
          !p ||
          (inherit &&
            (cell[0] < 0 ||
              cell[1] < 0 ||
              cell[0] + p.cols > extentC ||
              cell[1] + p.rows > extentR))
        ) {
          free = false
          break
        }
        for (let r = cell[1]; r < cell[1] + p.rows && free; r++) {
          for (let c = cell[0]; c < cell[0] + p.cols; c++) {
            const o = owner.get(keyOf(c, r))
            if (o !== undefined && !trial.moves.has(o)) {
              free = false
              break
            }
          }
        }
        if (!free) break
      }
      if (!free) continue
      const result = tryTrial(trial)
      if (result === null || !better(result.delta, ZERO)) continue
      if (best === null || better(result.delta, best.delta)) best = { trial, ...result }
    }
    if (!best) return false
    const before = snapshot()
    commitTrial(best.trial, best.repair)
    compactAll()
    const score = fullScore()
    if (better(score, current)) {
      current = score
      return true
    }
    load(before)
    return false
  }

  /** 名前が下のとき、つながる線が、その名前の上を通るか */
  const nameCrossed = (id: string): boolean => {
    const g = geomOf(id)
    if (!g) return false
    return (edgesOfNode.get(id) ?? []).some((e) => {
      const route = routeOf(e)
      return route !== null && routeHitsRect(route, g.boxes.label)
    })
  }
  const flipSide = (id: string): void => {
    if (above.has(id)) above.delete(id)
    else above.add(id)
    forgetNode(id)
  }

  /**
   * 名前の側を変える動き（SPEC 6.6 節）。ids の記号を、まとめて変える（1 つか、線でつながる 2 つ）。
   * 下の名前は、その上をつながる線が通るときだけ、上を試す。点数が下がれば採る。
   * 上から下へは、点数が上がらなければ採る（同じなら、下）
   */
  const trySides = (ids: readonly string[]): boolean => {
    for (const id of ids) if (keptNodes.has(id) || sides.has(id)) return false
    for (const id of ids) if (!above.has(id) && !nameCrossed(id)) return false
    const toBelow = ids.every((id) => above.has(id))
    const scope = affected(ids, [])
    const before = scoreOf(scope)
    for (const id of ids) flipSide(id)
    const after = scoreOf(scope)
    const take = toBelow ? !better(before, after) : better(after, before)
    if (!take) {
      for (const id of ids) flipSide(id)
      return false
    }
    current = fullScore()
    return true
  }
  type NameSide = "below" | "above" | LabelSide
  /**
   * 横に出す名前を試すか。初めは、上と下だけで探し、そのあとで、横も試して、続けて探す
   * （採るのは点数が下がる動きだけなので、横を足しても、上と下だけの結果より悪くならない）
   */
  let allowSides = false
  const sideOf = (id: string): NameSide => sides.get(id) ?? (above.has(id) ? "above" : "below")
  const setSide = (id: string, side: NameSide): void => {
    above.delete(id)
    sides.delete(id)
    if (side === "above") above.add(id)
    else if (side !== "below") sides.set(id, side)
    forgetNode(id)
  }
  /** 線が、記号 id の名前の上を通るか（つながる線でなくても） */
  const nameHitByAny = (id: string): boolean => {
    const g = geomOf(id)
    if (!g) return false
    return edges.some((e) => {
      const route = routeOf(e)
      return route !== null && routeHitsRect(route, g.boxes.label)
    })
  }
  /** 使っている列の範囲（左の端、右の端） */
  const colExtent = (): [number, number] => {
    const { cols } = usedLines()
    return [Math.min(...cols), Math.max(...cols)]
  }
  /**
   * 名前を、記号の横（右、左）に出すかを決める（1 つの記号）。
   * - 今が下か上で、その名前の上を線が通るときだけ、右と左を試し、点数が下がる側を採る
   * - 今が横なら、下、上、もう片方の横を試す。下と上は、点数が上がらなければ採る（横から戻す）
   * 横は、図の列の範囲を広げるなら、試さない
   */
  const trySideways = (id: string): boolean => {
    if (keptNodes.has(id)) return false
    const cur = sideOf(id)
    const sideways = cur === "left" || cur === "right"
    if (!sideways && !nameHitByAny(id)) return false
    const scope = affected([id], [])
    const extent = colExtent()
    const base = scoreOf(scope)
    let best: { side: NameSide; score: Score } = { side: cur, score: base }
    const candidates: NameSide[] = sideways
      ? ["below", "above", "right", "left"]
      : ["right", "left"]
    for (const side of candidates) {
      if (side === cur) continue
      setSide(id, side)
      if (side === "left" || side === "right") {
        const [lo, hi] = colExtent()
        if (lo < extent[0] || hi > extent[1]) continue
      }
      const score = scoreOf(scope)
      const back = side === "below" || side === "above"
      if (better(score, best.score) || (back && best.side === cur && !better(base, score))) {
        best = { side, score }
      }
    }
    setSide(id, best.side)
    if (best.side === cur) return false
    current = fullScore()
    return true
  }
  const sidePass = (): boolean => {
    let improved = false
    // 上と下（つながる線が、下の名前を通るときに、上を試す）。そのあとで、横
    for (const id of nodeIds) {
      if (trySides([id])) improved = true
      if (allowSides && trySideways(id)) improved = true
    }
    // 線でつながる 2 つを、同時に
    for (const e of edges) if (e.from !== e.to && trySides([e.from, e.to])) improved = true
    return improved
  }

  load({ items: new Map(input.items), t: new Map(input.t) })
  const replaced: string[] = []
  const namesReset: string[] = []
  const widened: string[] = []
  if (inherit) {
    // 引き継いだ横の名前が、ほかの記号の絵か名前、線の文字に重なるか、図の左へはみ出すなら、下に戻す
    for (const id of [...sides.keys()].sort(compareStrings)) {
      const g = geomOf(id)
      if (!g) continue
      const name = g.boxes.label
      let bad = name.x < 0
      for (const other of nodeIds) {
        if (bad || other === id) continue
        const o = geomOf(other)
        if (o && (rectsOverlap(name, o.boxes.symbol) || rectsOverlap(name, o.boxes.label))) {
          bad = true
        }
      }
      for (const e of labelled) {
        const place = bad ? null : labelOf(e)
        if (place && rectsOverlap(inflateRect(place.rect, EDGE_LABEL_CLEARANCE), name)) bad = true
      }
      if (bad) {
        setSide(id, "below")
        namesReset.push(id)
      }
    }
    // 引き継いだ t が重なるものは、選び直す（SPEC 6.3 節）。記号は動かさない
    for (const e of labelled) if (conflicts(e)) relabelBest(e)
    // それでも、どの t でも重なる線の文字が残れば、両端の記号の間をあける（SPEC 6.3 節、layout.md 2.4）。
    // あける所から右（下）の記号は、今あるものも、まとめてずれる（互いの並びは保つ）。詰めない。
    // 新しい記号を動かしてよい範囲も、あけた分だけ広げる
    if (labelled.some((e) => conflicts(e))) {
      const opened = new Set<string>()
      widen((edgeId, axis) => {
        opened.add(edgeId)
        if (axis === 0) extentC++
        else extentR++
      })
      widened.push(...[...opened].sort(compareStrings))
    }
    for (const e of labelled) {
      if (keptLabels.has(e.id) && tOf.get(e.id) !== input.t.get(e.id)) replaced.push(e.id)
    }
  } else {
    compactAll()
    // 線の文字の置き場が無ければ、記号の間をあける（R2 が先）
    if (overlapTotal() > 0) {
      widen()
      compactAll()
    }
  }
  current = fullScore()
  const search = (): void => {
    // 初めに、名前の側を決める（動かす動きを、名前の側を決めたうえで比べるため）
    sidePass()
    for (let round = 0; round < MAX_ROUNDS; round++) {
      let improved = false
      // まとまり（枝）: 根の id の順
      for (const root of nodeIds) {
        if (!children.has(root) && !input.parent.has(root)) continue
        if (tryBest(groupTrials(root))) improved = true
      }
      // 1 つずつ: 記号の id の順、線の文字（線の id の順）
      for (const id of [...items.keys()].sort(compareStrings)) {
        if (tryBest(nodeTrials(id))) improved = true
      }
      for (const id of labelledIds) if (tryBest(labelTrials(id))) improved = true
      // 交わる線の、端の記号どうしの入れ替え
      if (current[2] > 0 && tryBest(swapTrials())) improved = true
      // 名前の側: 記号の id の順、線の id の順
      if (sidePass()) improved = true
      if (!improved) break
    }
  }
  search()
  // 横に出す名前も試して、続けて探す（SPEC 6.6 節）
  allowSides = true
  search()
  // 上に出した名前のうち、下に戻しても、どの点数も悪くならないものは、下に戻す（SPEC 6.6 節。上は、要るときだけ。
  // 動かしたあとで、要らなくなったもの）。引き継いだ図では、ファイルの側のまま
  if (!inherit) {
    for (const id of [...above].sort(compareStrings)) {
      const before = fullScore()
      setSide(id, "below")
      const after = fullScore()
      // 数えるもの（重なり、横幅、交わり、線と文字の重なり）の、どれかが増えるなら、上のまま
      if ([0, 1, 2, 3].some((i) => (after[i] ?? 0) > (before[i] ?? 0))) setSide(id, "above")
    }
    current = fullScore()
  }

  const { cols, rows } = usedLines()
  const at = new Map<string, Cell>()
  for (const id of [...items.keys()].sort(compareStrings)) {
    const p = items.get(id)
    if (p) at.set(id, p.cell)
  }
  return {
    at,
    t: new Map(labelledIds.map((id) => [id, tOf.get(id) ?? 0.5])),
    // 左上は 0, 0。線の文字の置き場のために、詰めずに残した空の列と行も含む
    size: [Math.max(Math.max(...cols) + 1, NODE_SPAN), Math.max(Math.max(...rows) + 1, NODE_SPAN)],
    above: new Set([...above].sort(compareStrings)),
    sides: new Map([...sides].sort(([a], [b]) => compareStrings(a, b))),
    replaced,
    namesReset,
    widened
  }
}
