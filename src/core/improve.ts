import {
  UNIT_WIDTH,
  edgeLabelCenter,
  edgeLabelRect,
  nodeBoxes,
  nodeCenter,
  pathHitsRect,
  pathsCross,
  type EdgeLabelShape,
  type NodeBoxes,
  type Point,
  type Rect
} from "./geometry.js"
import { compareStrings, type Cell, type DiagramEdge, type DiagramNode } from "./model.js"

/**
 * 置いたあとの直し（SPEC 6.6 節）。初めの置き方（重みの小さい升を、1 つずつ選ぶ）のあとで、
 * 図の全体の点数が下がる動きを、決まった順で試して、採る。点数は、大事さの順の組（辞書の順で比べる。
 * 上のものを悪くして、下のものを良くする動きは、採らない。ユーザーの決定）:
 * 1. 横幅の上限（SPEC 6.5 節）を超えた、細かい升の列の数
 * 2. 線どうしが交わる組の数
 * 3. 線と文字の重なり: 線が、記号の名前（両端の記号の名前も、同じに数える）、ほかの線の文字、
 *    両端でない記号の絵の上を通る数
 * 4. そのほか: 線の長さ（細かい升の幅 1 つ分あたり LENGTH_COST）、わずかに斜めの線（SLANT_COST）、
 *    図の大きさ（空の列と行を詰めたあとの、列と行の数。AREA_COST）の和
 * 重なり（R2）は、格子の升を 2 つのものが占めない形でしか動かさないので、起きない。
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
/** 1 つのものを動かす先を探す範囲（細かい升の数。今の升から、縦横に） */
const MOVE_RADIUS = 4
/** 線の文字を置き直す先を探す範囲（線の中ほどの、まわりの細かい升の数） */
const LABEL_RADIUS = 3
/** まとまり（枝）を、縦にずらす量（細かい升の数） */
const GROUP_SHIFTS = [-6, -4, -2, 2, 4, 6]
/** まとまりの大きさの上限（記号の数の割合）。これより大きいものは、動かさない */
const GROUP_MAX_SHARE = 0.6
/** 繰り返しの上限（すべての動きを、ひと通り試すのを 1 回と数える） */
const MAX_ROUNDS = 12
/** 下がったと見なす、点の差の下限（小数の誤差で、行き来しないように） */
const EPSILON = 1e-6

/** 点数の組: [横幅の上限を超えた列, 線どうしの交わり, 線と文字の重なり, そのほか]（小さいほど良い） */
type Score = [number, number, number, number]

const ZERO: Score = [0, 0, 0, 0]

function add(a: Score, b: Score): Score {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2], a[3] + b[3]]
}

/** a が b より良い（辞書の順で小さい）か。数えるもの（初めの 3 つ）は、ちょうどで比べる */
function better(a: Score, b: Score): boolean {
  for (let i = 0; i < 3; i++) {
    const x = a[i] ?? 0
    const y = b[i] ?? 0
    if (x !== y) return x < y
  }
  return a[3] < b[3] - EPSILON
}

/** 格子に置いたもの（記号か、線の文字）の、左上の升と大きさ */
export interface Placed {
  readonly cell: Cell
  readonly cols: number
  readonly rows: number
}

export interface Improved {
  /** 記号と線の文字の升（空の列と行は、詰めてある） */
  readonly items: Map<string, Placed>
  /** 名前を記号の上に出す記号 */
  readonly above: ReadonlySet<string>
}

export interface ImproveInput {
  /** 記号（エンティティを含む） */
  readonly nodes: readonly DiagramNode[]
  readonly edges: readonly DiagramEdge[]
  /** 文字のある線の、文字の形（線の id から） */
  readonly shapes: ReadonlyMap<string, EdgeLabelShape>
  /** 線の文字の id（線の id から） */
  readonly labelIds: ReadonlyMap<string, string>
  /** 記号と線の文字の、今の升 */
  readonly items: ReadonlyMap<string, Placed>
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
}

const keyOf = (c: number, r: number): string => `${c},${r}`

/** 線の道と、その長さ、囲む範囲（先に範囲で、掛からないものを除く） */
interface Route {
  readonly points: readonly Point[]
  readonly length: number
  readonly minX: number
  readonly minY: number
  readonly maxX: number
  readonly maxY: number
}

function routeWithBounds(points: readonly Point[]): Route {
  let length = 0
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (let i = 0; i < points.length; i++) {
    const p = points[i]
    if (!p) continue
    minX = Math.min(minX, p.x)
    minY = Math.min(minY, p.y)
    maxX = Math.max(maxX, p.x)
    maxY = Math.max(maxY, p.y)
    const q = points[i + 1]
    if (q) length += Math.hypot(q.x - p.x, q.y - p.y)
  }
  return { points, length, minX, minY, maxX, maxY }
}

/** 線の区間ごとの、斜めの点（水平か垂直なら 0。傾きが小さいほど SLANT_COST に近い） */
function slantCost(points: readonly Point[]): number {
  let cost = 0
  for (let i = 0; i + 1 < points.length; i++) {
    const p = points[i]
    const q = points[i + 1]
    if (!p || !q) continue
    const dx = Math.abs(q.x - p.x)
    const dy = Math.abs(q.y - p.y)
    const small = Math.min(dx, dy)
    if (small < 0.5) continue
    cost += SLANT_COST * (1 - small / Math.max(dx, dy))
  }
  return cost
}

function routeHitsRect(route: Route, r: Rect): boolean {
  if (route.maxX < r.x || r.x + r.w < route.minX || route.maxY < r.y || r.y + r.h < route.minY) {
    return false
  }
  return pathHitsRect(route.points, r)
}

/**
 * 置いたあとの直し。動かしたあとの、記号と線の文字の升を返す（空の列と行は、詰めてある）。
 * 同じ入力からは、同じ結果になる（試す順は、id の順と、決まった動きの順）。
 */
export function improveLayout(input: ImproveInput): Improved {
  const { unitHeight, shapes } = input
  const nodeIds = input.nodes.map((n) => n.id).sort(compareStrings)
  const nodeById = new Map(input.nodes.map((n) => [n.id, n]))
  const edges = [...input.edges].sort((a, b) => compareStrings(a.id, b.id))
  const labelled = edges.filter((e) => shapes.has(e.id) && input.items.has(labelIdOf(e)))
  const edgeByLabel = new Map(labelled.map((e) => [labelIdOf(e), e]))
  const labelledById = new Map(labelled.map((e) => [e.id, e]))
  const edgesOfNode = new Map<string, DiagramEdge[]>()
  for (const e of edges) {
    for (const end of [e.from, e.to]) edgesOfNode.set(end, [...(edgesOfNode.get(end) ?? []), e])
  }
  /** 名前を記号の上に出す記号（SPEC 6.6 節。ほかは下） */
  const above = new Set<string>()

  function labelIdOf(e: DiagramEdge): string {
    return input.labelIds.get(e.id) ?? `label:${e.id}`
  }

  // --- 格子 ---
  const items = new Map<string, Placed>()
  const owner = new Map<string, string>()
  const colCount = new Map<number, number>()
  const rowCount = new Map<number, number>()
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
    invalidate(id)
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
    invalidate(id)
    return item
  }
  const isFree = (cell: Cell, cols: number, rows: number): boolean => {
    for (let r = cell[1]; r < cell[1] + rows; r++) {
      for (let c = cell[0]; c < cell[0] + cols; c++) if (owner.has(keyOf(c, r))) return false
    }
    return true
  }
  const loadAll = (from: ReadonlyMap<string, Placed>): void => {
    items.clear()
    owner.clear()
    colCount.clear()
    rowCount.clear()
    nodeGeom.clear()
    labelGeom.clear()
    for (const id of [...from.keys()].sort(compareStrings)) {
      const p = from.get(id)
      if (p) put(id, p.cell, p.cols, p.rows)
    }
  }
  const snapshot = (): Map<string, Placed> => new Map(items)

  // --- 形（記号の絵と名前、線の文字）。動かしたものだけ、作り直す ---
  const nodeGeom = new Map<string, { center: Point; boxes: NodeBoxes }>()
  const labelGeom = new Map<string, { center: Point; rect: Rect }>()
  function invalidate(id: string): void {
    nodeGeom.delete(id)
    const edge = edgeByLabel.get(id)
    if (edge) labelGeom.delete(edge.id)
  }
  const geomOf = (id: string): { center: Point; boxes: NodeBoxes } | undefined => {
    const cached = nodeGeom.get(id)
    if (cached) return cached
    const node = nodeById.get(id)
    const cell = items.get(id)?.cell
    if (!node || !cell) return undefined
    const shown: DiagramNode = above.has(id) ? { ...node, labelAbove: true } : node
    const g = {
      center: nodeCenter(shown, cell, unitHeight),
      boxes: nodeBoxes(shown, cell, unitHeight)
    }
    nodeGeom.set(id, g)
    return g
  }
  const labelOf = (edge: DiagramEdge): { center: Point; rect: Rect } | undefined => {
    const cached = labelGeom.get(edge.id)
    if (cached) return cached
    const shape = shapes.get(edge.id)
    const cell = items.get(labelIdOf(edge))?.cell
    if (!shape || !cell) return undefined
    const g = {
      center: edgeLabelCenter(shape, cell, unitHeight),
      rect: edgeLabelRect(shape, cell, unitHeight)
    }
    labelGeom.set(edge.id, g)
    return g
  }
  const routeOf = (edge: DiagramEdge): Point[] | null => {
    const a = geomOf(edge.from)?.center
    const b = geomOf(edge.to)?.center
    if (!a || !b) return null
    const m = labelOf(edge)?.center
    return m ? [a, m, b] : [a, b]
  }

  // --- 点数 ---
  const areaScore = (): Score => [
    Math.max(0, colCount.size - input.maxCols),
    0,
    0,
    AREA_COST * (colCount.size + (rowCount.size * unitHeight) / UNIT_WIDTH)
  ]

  /**
   * 点数のうち、線の組 changed（道が変わる線）と、記号 movedNodes、線の文字 movedLabels（範囲が変わるもの）に
   * かかわる分。動かす前とあとで、この差を比べれば、全体の差になる。changed に、すべての線を渡せば、全体の点数
   */
  const partial = (
    changed: ReadonlySet<string>,
    movedNodes: ReadonlySet<string>,
    movedLabels: ReadonlySet<string>
  ): Score => {
    let crossings = 0
    let hits = 0
    let soft = 0
    const routes: (Route | null)[] = edges.map((e) => {
      const points = routeOf(e)
      return points ? routeWithBounds(points) : null
    })
    const movedLabelRects: { id: string; rect: Rect }[] = []
    for (const edgeId of movedLabels) {
      const f = labelledById.get(edgeId)
      const rect = f ? labelOf(f)?.rect : undefined
      if (rect) movedLabelRects.push({ id: edgeId, rect })
    }
    for (let i = 0; i < edges.length; i++) {
      const e = edges[i]
      const route = routes[i]
      if (!e || !route) continue
      if (changed.has(e.id)) {
        soft += (route.length / UNIT_WIDTH) * LENGTH_COST + slantCost(route.points)
        for (const id of nodeIds) hits += nodeHits(e, route, id)
        for (const f of labelled) {
          if (f.id === e.id) continue
          const rect = labelOf(f)?.rect
          if (rect && routeHitsRect(route, rect)) hits++
        }
      } else {
        for (const id of movedNodes) hits += nodeHits(e, route, id)
        for (const { id, rect } of movedLabelRects) {
          if (id !== e.id && routeHitsRect(route, rect)) hits++
        }
      }
    }
    for (let i = 0; i < edges.length; i++) {
      const e = edges[i]
      const p = routes[i]
      if (!e || !p) continue
      const ci = changed.has(e.id)
      for (let j = i + 1; j < edges.length; j++) {
        const f = edges[j]
        const q = routes[j]
        if (!f || !q || !(ci || changed.has(f.id))) continue
        if (p.maxX < q.minX || q.maxX < p.minX || p.maxY < q.minY || q.maxY < p.minY) continue
        if (pathsCross(p.points, q.points)) crossings++
      }
    }
    return [0, crossings, hits, soft]
  }
  /** 線が、記号 id の名前（両端の記号でも）と、両端でない記号の絵を通る数 */
  function nodeHits(e: DiagramEdge, route: Route, id: string): number {
    const g = geomOf(id)
    if (!g) return 0
    let n = routeHitsRect(route, g.boxes.label) ? 1 : 0
    if (id !== e.from && id !== e.to && routeHitsRect(route, g.boxes.symbol)) n++
    return n
  }
  const allEdgeIds = new Set(edges.map((e) => e.id))
  const fullScore = (): Score => add(partial(allEdgeIds, new Set(), new Set()), areaScore())

  /** 動かすものの組から、道が変わる線、範囲が変わる記号と線の文字 */
  const affected = (
    ids: readonly string[]
  ): { changed: Set<string>; movedNodes: Set<string>; movedLabels: Set<string> } => {
    const movedNodes = new Set<string>()
    const movedLabels = new Set<string>()
    for (const id of ids) {
      if (nodeById.has(id)) movedNodes.add(id)
      const edge = edgeByLabel.get(id)
      if (edge) movedLabels.add(edge.id)
    }
    const changed = new Set<string>(movedLabels)
    for (const id of movedNodes) for (const e of edgesOfNode.get(id) ?? []) changed.add(e.id)
    return { changed, movedNodes, movedLabels }
  }

  /** 空の列と行を詰める（左上を 0, 0 に） */
  const compactAll = (): void => {
    const cols = [...colCount.keys()].sort((a, b) => a - b)
    const rows = [...rowCount.keys()].sort((a, b) => a - b)
    const ci = new Map(cols.map((c, i) => [c, i]))
    const ri = new Map(rows.map((r, i) => [r, i]))
    const next = new Map<string, Placed>()
    for (const [id, p] of items) {
      next.set(id, { ...p, cell: [ci.get(p.cell[0]) ?? 0, ri.get(p.cell[1]) ?? 0] })
    }
    loadAll(next)
  }

  /**
   * 動き（moves: 動かすものと、行き先）を試す。置けなければ null。置けたら、label の置き直し
   * （relabel の線の文字を、点数の最も下がる升へ）をしたうえで、その点数の差を返し、元に戻す
   */
  interface Trial {
    readonly moves: ReadonlyMap<string, Cell>
    readonly relabel: readonly DiagramEdge[]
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
        // 戻す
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

  /** 線の文字を、まわりの空いた升のうち、点数の最も小さい所へ置き直す（今の升も候補）。差を返す */
  const relabelBest = (edge: DiagramEdge): void => {
    const id = labelIdOf(edge)
    const cur = items.get(id)
    if (!cur) return
    const a = items.get(edge.from)?.cell
    const b = items.get(edge.to)?.cell
    if (!a || !b) return
    const { changed, movedNodes, movedLabels } = affected([id])
    // 線の中ほどのまわりと、今の升のまわり
    const windows: { center: Cell; radius: number }[] = [
      {
        center: [Math.round((a[0] + b[0]) / 2), Math.round((a[1] + b[1]) / 2)],
        radius: LABEL_RADIUS
      },
      { center: cur.cell, radius: 1 }
    ]
    const seen = new Set<string>()
    let best: { cell: Cell; cost: Score } = {
      cell: cur.cell,
      cost: add(partial(changed, movedNodes, movedLabels), areaScore())
    }
    lift(id)
    for (const { center, radius } of windows) {
      for (let dr = -radius; dr <= radius; dr++) {
        for (let dc = -radius; dc <= radius; dc++) {
          const cell: Cell = [center[0] + dc, center[1] + dr]
          const k = keyOf(cell[0], cell[1])
          if (seen.has(k)) continue
          seen.add(k)
          if (!isFree(cell, cur.cols, cur.rows)) continue
          put(id, cell, cur.cols, cur.rows)
          const cost = add(partial(changed, movedNodes, movedLabels), areaScore())
          lift(id)
          if (better(cost, best.cost)) best = { cell, cost }
        }
      }
    }
    put(id, best.cell, cur.cols, cur.rows)
  }

  /**
   * 動きを試し、点数の差（あと − 前。組の要素ごと）を返して、元に戻す。置けなければ null。
   * 差は、動きにかかわる分だけで数えるので、差どうしを、辞書の順で比べられる
   */
  const tryTrial = (trial: Trial): Score | null => {
    const ids = [...trial.moves.keys(), ...trial.relabel.map((e) => labelIdOf(e))]
    const { changed, movedNodes, movedLabels } = affected(ids)
    const before = add(partial(changed, movedNodes, movedLabels), areaScore())
    const relabelBefore = new Map<string, Placed>()
    for (const e of trial.relabel) {
      const p = items.get(labelIdOf(e))
      if (p) relabelBefore.set(labelIdOf(e), p)
    }
    const lifted = applyMoves(trial.moves)
    if (!lifted) return null
    for (const e of trial.relabel) relabelBest(e)
    const after = add(partial(changed, movedNodes, movedLabels), areaScore())
    // 戻す
    for (const id of relabelBefore.keys()) lift(id)
    undoMoves(lifted)
    for (const [id, p] of relabelBefore) put(id, p.cell, p.cols, p.rows)
    return [after[0] - before[0], after[1] - before[1], after[2] - before[2], after[3] - before[3]]
  }
  const commitTrial = (trial: Trial): void => {
    applyMoves(trial.moves)
    for (const e of trial.relabel) relabelBest(e)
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

  /** まとまりの動き: 記号と、両端がまとまりの中の線の文字を、同じ変え方で動かす。片方だけの線の文字は、置き直す */
  const groupTrials = (root: string): Trial[] => {
    const members = new Set(subtree(root))
    if (members.size > nodeIds.length * GROUP_MAX_SHARE) return []
    for (const id of members) if (input.fixed.has(id)) return []
    const inner: string[] = [...members]
    const relabel: DiagramEdge[] = []
    for (const e of labelled) {
      const inFrom = members.has(e.from)
      const inTo = members.has(e.to)
      if (inFrom && inTo) inner.push(labelIdOf(e))
      else if (inFrom || inTo) relabel.push(e)
    }
    const placed = inner.filter((id) => items.has(id))
    if (placed.length === 0) return []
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
      if (inner.includes(id)) continue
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
   * 1 つのものの動き: まわりの空いた升へ。記号なら、つながる線の文字も置き直す。
   * 基本コースの記号は、縦にだけ（順を保つ）。線の文字は、線の中ほどと、両端の記号のまわりも試す
   */
  const singleTrials = (id: string): Trial[] => {
    const p = items.get(id)
    if (!p) return []
    const vertical = input.fixed.has(id)
    const relabel = nodeById.has(id)
      ? (edgesOfNode.get(id) ?? []).filter((e) => edgeByLabel.has(labelIdOf(e)))
      : []
    const out: Trial[] = []
    const seen = new Set<string>()
    const push = (cell: Cell, withRelabel: readonly DiagramEdge[]): void => {
      if (cell[0] === p.cell[0] && cell[1] === p.cell[1]) return
      if (vertical && cell[0] !== p.cell[0]) return
      const k = `${keyOf(cell[0], cell[1])}/${String(withRelabel.length)}`
      if (seen.has(k)) return
      seen.add(k)
      out.push({ moves: new Map([[id, cell]]), relabel: withRelabel })
    }
    for (let dr = -MOVE_RADIUS; dr <= MOVE_RADIUS; dr++) {
      for (let dc = -MOVE_RADIUS; dc <= MOVE_RADIUS; dc++)
        push([p.cell[0] + dc, p.cell[1] + dr], [])
    }
    // 記号は、線の文字を置き直す形も、近い升で試す
    if (relabel.length > 0) {
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -1; dc <= 1; dc++) push([p.cell[0] + dc, p.cell[1] + dr], relabel)
      }
    }
    // 線の文字は、線の中ほどと、両端の記号のまわりも
    const edge = edgeByLabel.get(id)
    if (edge) {
      const a = items.get(edge.from)?.cell
      const b = items.get(edge.to)?.cell
      if (a && b) {
        const centers: Cell[] = [
          [Math.round((a[0] + b[0]) / 2), Math.round((a[1] + b[1]) / 2)],
          a,
          b
        ]
        for (const c of centers) {
          for (let dr = -LABEL_RADIUS; dr <= LABEL_RADIUS; dr++) {
            for (let dc = -LABEL_RADIUS; dc <= LABEL_RADIUS; dc++) push([c[0] + dc, c[1] + dr], [])
          }
        }
      }
    }
    return out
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
        if (!e || !f || !p || !q || !pathsCross(p, q)) continue
        for (const x of [e.from, e.to]) {
          for (const y of [f.from, f.to]) {
            if (x === y || input.fixed.has(x) || input.fixed.has(y)) continue
            const k = compareStrings(x, y) < 0 ? `${x}|${y}` : `${y}|${x}`
            if (seen.has(k)) continue
            seen.add(k)
            const px = items.get(x)
            const py = items.get(y)
            if (!px || !py || px.cols !== py.cols || px.rows !== py.rows) continue
            const relabel = [...(edgesOfNode.get(x) ?? []), ...(edgesOfNode.get(y) ?? [])]
              .filter((g) => edgeByLabel.has(labelIdOf(g)))
              .filter((g, n, all) => all.findIndex((h) => h.id === g.id) === n)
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
    let best: { trial: Trial; delta: Score } | null = null
    for (const trial of trials) {
      // 置けない升は、先に除く（安い）
      let free = true
      for (const [id, cell] of trial.moves) {
        const p = items.get(id)
        if (!p) {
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
      const delta = tryTrial(trial)
      if (delta !== null && better(delta, ZERO) && (best === null || better(delta, best.delta))) {
        best = { trial, delta }
      }
    }
    if (!best) return false
    const before = snapshot()
    commitTrial(best.trial)
    compactAll()
    const score = fullScore()
    if (better(score, current)) {
      current = score
      return true
    }
    loadAll(before)
    return false
  }

  /** 名前が下のとき、つながる線が、その名前の上を通るか */
  const nameCrossed = (id: string): boolean => {
    const g = geomOf(id)
    if (!g) return false
    return (edgesOfNode.get(id) ?? []).some((e) => {
      const points = routeOf(e)
      return points !== null && pathHitsRect(points, g.boxes.label)
    })
  }
  const flipSide = (id: string): void => {
    if (above.has(id)) above.delete(id)
    else above.add(id)
    nodeGeom.delete(id)
  }

  /**
   * 名前の側を変える動き（SPEC 6.6 節）。ids の記号を、まとめて変える（1 つか、線でつながる 2 つ）。
   * 下の名前は、その上をつながる線が通るときだけ、上を試す。点数が下がれば採る。
   * 上から下へは、点数が上がらなければ採る（同じなら、下）
   */
  const trySides = (ids: readonly string[]): boolean => {
    for (const id of ids) if (!above.has(id) && !nameCrossed(id)) return false
    const toBelow = ids.every((id) => above.has(id))
    const changed = new Set<string>()
    for (const id of ids) for (const e of edgesOfNode.get(id) ?? []) changed.add(e.id)
    const moved = new Set(ids)
    const before = partial(changed, moved, new Set())
    for (const id of ids) flipSide(id)
    const after = partial(changed, moved, new Set())
    const take = toBelow ? !better(before, after) : better(after, before)
    if (!take) {
      for (const id of ids) flipSide(id)
      return false
    }
    current = fullScore()
    return true
  }
  const sidePass = (): boolean => {
    let improved = false
    for (const id of nodeIds) if (trySides([id])) improved = true
    // 線でつながる 2 つを、同時に
    for (const e of edges) if (e.from !== e.to && trySides([e.from, e.to])) improved = true
    return improved
  }

  loadAll(input.items)
  compactAll()
  current = fullScore()
  // 初めに、名前の側を決める（動かす動きを、名前の側を決めたうえで比べるため）
  sidePass()
  for (let round = 0; round < MAX_ROUNDS; round++) {
    let improved = false
    // まとまり（枝）: 根の id の順
    for (const root of nodeIds) {
      if (!children.has(root) && !input.parent.has(root)) continue
      if (tryBest(groupTrials(root))) improved = true
    }
    // 1 つずつ: 記号、線の文字の id の順
    for (const id of [...items.keys()].sort(compareStrings)) {
      if (tryBest(singleTrials(id))) improved = true
    }
    // 交わる線の、端の記号どうしの入れ替え
    if (current[1] > 0 && tryBest(swapTrials())) improved = true
    // 名前の側: 記号の id の順、線の id の順
    if (sidePass()) improved = true
    if (!improved) break
  }
  return { items: snapshot(), above: new Set([...above].sort(compareStrings)) }
}
