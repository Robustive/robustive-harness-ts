import { previousLayoutOf, readDiagramData, type DataRow, type DiagramData } from "./data.js"
import {
  CLIP_RADIUS,
  EDGE_LABEL_TS,
  NODE_SPAN,
  clipSegment,
  edgeLabelId,
  nodeBoxes,
  type Point
} from "./geometry.js"
import { DEFAULT_MAX_WIDTH, layoutDiagram } from "./layout.js"
import { layoutIssues } from "./measure.js"
import {
  ACTOR_ROW_MARK,
  actorBaseOf,
  compareStrings,
  endBaseOf,
  type Cell,
  type Diagram,
  type DiagramEdge,
  type DiagramNode,
  type LabelSide,
  type Layout,
  type PlacementStep
} from "./model.js"
import { FORMAT_VERSION, edgeRoute, renderSvg } from "./svg.js"
import { endBoundaryCopyId, endCopyId, endGroupsOf, type EndGroup } from "./ends.js"

/**
 * 図のファイルだけから、図を組み立て直し、記号を動かして、書き出す（エディタが使う。SPEC 9.1 節）。
 * 定義（Scenes とコード）は読まない。データの行にある中身だけを使う。
 */

/** 図のファイルから組み立て直した図 */
export interface DiagramFileModel {
  /** 操作ごとに分けた図の、始まり。分けない図は null */
  readonly start: string | null
  /** 置いたあとの図（エンティティと、エンティティへの線を含む。id の順） */
  readonly diagram: Diagram
  readonly layout: Layout
  /** 読んだデータの行（位置を引き継ぐのに使う） */
  readonly data: DiagramData
}

export type ReadFileResult =
  | { readonly ok: true; readonly model: DiagramFileModel }
  | { readonly ok: false; readonly reason: string }

/** 図のファイルの文から、図と位置を組み立て直す */
export function readDiagramFile(svg: string): ReadFileResult {
  const data = readDiagramData(svg)
  if (data === null)
    return { ok: false, reason: "cannot read the robustive-harness-ts diagram data (metadata)" }
  return modelOfData(data)
}

/** 図のデータの行から、図と位置を組み立て直す */
export function modelOfData(data: DiagramData): ReadFileResult {
  if (data.format !== FORMAT_VERSION || data.size === null) {
    return {
      ok: false,
      reason: `the diagram format version (${data.format}) differs from the current version (${FORMAT_VERSION}); regenerate it with robustive update`
    }
  }
  const nodes: DiagramNode[] = []
  const edges: DiagramEdge[] = []
  const at = new Map<string, Cell>()
  const t = new Map<string, number>()
  for (const row of data.rows) {
    if (row.kind === "label") {
      if (row.t !== undefined) t.set(row.id, row.t)
      continue
    }
    if (row.kind === "edge") {
      if (row.from === undefined || row.to === undefined) continue
      edges.push({
        id: row.id,
        from: row.from,
        to: row.to,
        labels: row.labels ?? [],
        basics: row.basics === true,
        arrow: true
      })
      continue
    }
    if (!row.at) continue
    at.set(row.id, row.at)
    nodes.push({
      id: row.id,
      kind: row.kind,
      label: row.label ?? row.id,
      ...(row.error === true ? { error: true } : {}),
      ...(row.kind === "entity" ? { for: row.for ?? [] } : {}),
      ...(row.side !== undefined
        ? { labelSide: row.side }
        : row.above === true
          ? { labelAbove: true }
          : {})
    })
  }
  // エンティティへの線は、エンティティの for から（SPEC 5 節）
  for (const node of nodes) {
    if (node.kind !== "entity") continue
    for (const control of node.for ?? []) {
      edges.push({
        id: `${control}->${node.id}`,
        from: control,
        to: node.id,
        labels: [],
        basics: false,
        arrow: false
      })
    }
  }
  const known = new Set(nodes.map((n) => n.id))
  const diagram: Diagram = {
    usecase: data.usecase,
    nodes: nodes.sort((a, b) => compareStrings(a.id, b.id)),
    edges: edges
      .filter((e) => known.has(e.from) && known.has(e.to))
      .sort((a, b) => compareStrings(a.id, b.id)),
    placementOrder: []
  }
  const layout: Layout = {
    cell: [data.cell[0], data.cell[1]],
    size: [data.size[0], data.size[1]],
    at,
    t
  }
  return { ok: true, model: { start: data.start, diagram, layout, data } }
}

/** 図を、図のファイルの文にする（CLI と同じ書き出し。D-5） */
export function writeDiagramFile(model: DiagramFileModel): string {
  return renderSvg(model.diagram, model.layout, model.start)
}

/**
 * 組み立ての段の図（エンティティを含まず、置く順を持つ）に戻す。layoutDiagram に、引き継ぐ位置と一緒に渡す。
 * エンティティは、置く順の entity の手がかりから、引き継いだ for のとおりに組み直される
 */
function definitionOf(model: DiagramFileModel): Diagram {
  const entityIds = new Set(model.diagram.nodes.filter((n) => n.kind === "entity").map((n) => n.id))
  const nodes = model.diagram.nodes
    .filter((n) => n.kind !== "entity")
    .map((n) => ({
      id: n.id,
      kind: n.kind,
      label: n.label,
      ...(n.error === true ? { error: true } : {})
    }))
  const placementOrder: PlacementStep[] = nodes.map((n) => ({
    kind: "node",
    id: n.id,
    anchor: null,
    direction: "right"
  }))
  for (const node of model.diagram.nodes) {
    if (node.kind !== "entity") continue
    for (const control of node.for ?? []) {
      placementOrder.push({ kind: "entity", name: node.label, control })
    }
  }
  return {
    usecase: model.diagram.usecase,
    nodes,
    edges: model.diagram.edges.filter((e) => !entityIds.has(e.to)),
    placementOrder
  }
}

/** 記号を動かせる升か（SPEC 9.1 節） */
export type PlaceCheck =
  | { readonly ok: true }
  | { readonly ok: false; readonly reason: string; readonly with: readonly string[] }

const overlapKey = ([a, b]: readonly [string, string]): string =>
  a < b ? `${a}\n${b}` : `${b}\n${a}`

/** 記号 id を cell に動かしたとき（ほかは、そのまま）の、図と位置。図は、右と下へだけ広がる */
export function previewMove(model: DiagramFileModel, id: string, cell: Cell): DiagramFileModel {
  const at = new Map(model.layout.at)
  at.set(id, [cell[0], cell[1]])
  const size: [number, number] = [
    Math.max(model.layout.size[0], cell[0] + NODE_SPAN),
    Math.max(model.layout.size[1], cell[1] + NODE_SPAN)
  ]
  return { ...model, layout: { ...model.layout, at, size } }
}

/**
 * 記号 id を cell に置けるか（動かしている間の、赤い印に使う）。
 * 断るのは: 図の左か上にはみ出す升。記号の絵か名前が、ほかの記号、名前、線の文字と重なる升（R2）。
 * つながる線の文字が、動かしたせいで重なるのは、断らない（放したときに、その文字の t を選び直す）
 */
export function canPlace(model: DiagramFileModel, id: string, cell: Cell): PlaceCheck {
  if (!model.layout.at.has(id))
    return { ok: false, reason: "no such symbol in the diagram", with: [] }
  if (cell[0] < 0 || cell[1] < 0) {
    return { ok: false, reason: "sticks out to the left or top of the diagram", with: [] }
  }
  const before = new Set(layoutIssues(model.diagram, model.layout).overlaps.map(overlapKey))
  const own = new Set(
    model.diagram.edges.filter((e) => e.from === id || e.to === id).map((e) => `label:${e.id}`)
  )
  const moved = previewMove(model, id, cell)
  const hits = new Set<string>()
  for (const pair of layoutIssues(moved.diagram, moved.layout).overlaps) {
    if (before.has(overlapKey(pair))) continue
    const [a, b] = pair
    const other = a === id ? b : b === id ? a : null
    if (other === null || own.has(other)) continue
    hits.add(other)
  }
  if (hits.size > 0) {
    return { ok: false, reason: "overlaps something else", with: [...hits].sort(compareStrings) }
  }
  return { ok: true }
}

export type MoveResult =
  | { readonly ok: true; readonly model: DiagramFileModel; readonly svg: string }
  | { readonly ok: false; readonly reason: string }

/**
 * 記号 id を cell に動かして、図を書き出し直す（放したとき）。
 * 位置は、CLI の作り直し（位置の引き継ぎ。SPEC 6.3 節）と同じ道で決める: 記号はすべて今の升のまま、
 * 線の文字の t と名前の側は今の値のまま（重なるものだけ、今の決まりで選び直す）。
 * だから、結果のファイルに update を流しても、変わらない
 */
export function moveNode(
  model: DiagramFileModel,
  id: string,
  cell: Cell,
  maxWidth: number = DEFAULT_MAX_WIDTH
): MoveResult {
  const check = canPlace(model, id, cell)
  if (!check.ok) return { ok: false, reason: check.reason }
  const moved = previewMove(model, id, cell)
  const rows = model.data.rows.map((r) =>
    r.id === id ? { ...r, at: [cell[0], cell[1]] as Cell } : r
  )
  const previous = previousLayoutOf({ ...model.data, rows })
  const { diagram, layout } = layoutDiagram(definitionOf(moved), { maxWidth, previous })
  // どの記号も、望んだ升のまま（重なって置き直されたものがあれば、断る）
  for (const [nodeId, want] of moved.layout.at) {
    const got = layout.at.get(nodeId)
    if (!got || got[0] !== want[0] || got[1] !== want[1]) {
      return { ok: false, reason: `cannot place it (${nodeId} would overlap)` }
    }
  }
  const before = new Set(layoutIssues(model.diagram, model.layout).overlaps.map(overlapKey))
  const after = layoutIssues(diagram, layout).overlaps.filter((p) => !before.has(overlapKey(p)))
  if (after.length > 0) {
    return { ok: false, reason: `overlaps: ${after.map(([a, b]) => `${a} and ${b}`).join(", ")}` }
  }
  const svg = renderSvg(diagram, layout, model.start)
  const reread = readDiagramFile(svg)
  if (!reread.ok) return { ok: false, reason: reread.reason }
  return { ok: true, model: reread.model, svg }
}

/**
 * 記号を、この順に動かせるかを試す関数（遠い記号の、動かす先の案を確かめるのに使う。SPEC 8.1 節）。
 * 動かせたら、その結果の上で、次を試す
 */
export function moveTrier(
  model: DiagramFileModel,
  maxWidth: number = DEFAULT_MAX_WIDTH
): (id: string, cell: Cell) => boolean {
  let current = model
  return (id, cell) => {
    const result = moveNode(current, id, cell, maxWidth)
    if (!result.ok) return false
    current = result.model
    return true
  }
}

/** 記号の、左上の升 */
export function nodeCell(model: DiagramFileModel, id: string): Cell | null {
  return model.layout.at.get(id) ?? null
}

// --- 線の文字の位置（t）と、名前の側（T-4.7。SPEC 9.1 節） ---

/** 線の文字の t の、動かせる範囲（CLI が選ぶ範囲と同じ）と、刻み */
export const LABEL_T_MIN = Math.min(...EDGE_LABEL_TS)
export const LABEL_T_MAX = Math.max(...EDGE_LABEL_TS)
export const LABEL_T_STEP = 0.05

/** t を、刻みに吸い付け、範囲に収める（小数 2 桁） */
export function snapT(t: number): number {
  const snapped = Math.round(t / LABEL_T_STEP) * LABEL_T_STEP
  return Math.round(Math.min(LABEL_T_MAX, Math.max(LABEL_T_MIN, snapped)) * 100) / 100
}

/** 線の文字の id（`label:<線の id>`）から、線 */
function edgeOfLabel(model: DiagramFileModel, labelId: string): DiagramEdge | null {
  return model.diagram.edges.find((e) => edgeLabelId(e) === labelId && e.labels.length > 0) ?? null
}

/** 線の文字の、今の t */
export function labelT(model: DiagramFileModel, labelId: string): number | null {
  if (!edgeOfLabel(model, labelId)) return null
  return model.layout.t.get(labelId) ?? 0.5
}

/** 図の点に、いちばん近い、線の上の t（刻みに吸い付けたもの）。線が無いか、短すぎれば null */
export function labelTAt(model: DiagramFileModel, labelId: string, point: Point): number | null {
  const edge = edgeOfLabel(model, labelId)
  if (!edge) return null
  const route = edgeRoute(edge, model.diagram, model.layout)
  const from = model.diagram.nodes.find((n) => n.id === edge.from)
  const to = model.diagram.nodes.find((n) => n.id === edge.to)
  const [a, b] = route ?? []
  if (!a || !b || !from || !to) return null
  const seg = clipSegment(a, b, CLIP_RADIUS[from.kind], CLIP_RADIUS[to.kind])
  if (!seg) return null
  const dx = seg.e.x - seg.s.x
  const dy = seg.e.y - seg.s.y
  const len2 = dx * dx + dy * dy
  if (len2 === 0) return null
  return snapT(((point.x - seg.s.x) * dx + (point.y - seg.s.y) * dy) / len2)
}

/** 線の文字を t に置いたとき（ほかは、そのまま）の、図と位置 */
export function previewLabel(
  model: DiagramFileModel,
  labelId: string,
  t: number
): DiagramFileModel {
  const map = new Map(model.layout.t)
  map.set(labelId, t)
  return { ...model, layout: { ...model.layout, t: map } }
}

/** moved で、新しく重なる組のうち、subject に掛かるもの（相手の id）。ignore の相手は、数えない */
function newOverlaps(
  model: DiagramFileModel,
  moved: DiagramFileModel,
  subject: string,
  ignore: ReadonlySet<string> = new Set()
): string[] {
  const before = new Set(layoutIssues(model.diagram, model.layout).overlaps.map(overlapKey))
  const hits = new Set<string>()
  for (const pair of layoutIssues(moved.diagram, moved.layout).overlaps) {
    if (before.has(overlapKey(pair))) continue
    const [a, b] = pair
    const other = a === subject ? b : b === subject ? a : null
    if (other === null || ignore.has(other)) continue
    hits.add(other)
  }
  return [...hits].sort(compareStrings)
}

/**
 * 線の文字を t に置けるか（動かしている間の、赤い印に使う）。断るのは: 範囲の外、刻みに合わない t、
 * ほかの記号の絵か名前、ほかの線の文字と重なる、線の両端（矢印）を隠す（R2）
 */
export function canMoveLabel(model: DiagramFileModel, labelId: string, t: number): PlaceCheck {
  if (!edgeOfLabel(model, labelId))
    return { ok: false, reason: "no such edge label in the diagram", with: [] }
  if (snapT(t) !== t) return { ok: false, reason: "label position out of range", with: [] }
  const moved = previewLabel(model, labelId, t)
  const before = new Set(layoutIssues(model.diagram, model.layout).coveredEnds)
  if (layoutIssues(moved.diagram, moved.layout).coveredEnds.some((id) => !before.has(id))) {
    return { ok: false, reason: "would hide an end of the edge (an arrowhead)", with: [] }
  }
  const hits = newOverlaps(model, moved, labelId)
  if (hits.length > 0) return { ok: false, reason: "overlaps something else", with: hits }
  return { ok: true }
}

/**
 * 置いたものを、CLI の作り直し（位置の引き継ぎ。SPEC 6.3 節）と同じ道で書き出す。rows は、直したデータの行。
 * 記号の升が、shown のとおりにならないか、新しい重なりがあれば、断る
 */
function relayout(
  model: DiagramFileModel,
  shown: DiagramFileModel,
  rows: readonly DataRow[],
  maxWidth: number
): MoveResult & { layout?: Layout; diagram?: Diagram } {
  const previous = previousLayoutOf({ ...model.data, rows })
  const { diagram, layout } = layoutDiagram(definitionOf(shown), { maxWidth, previous })
  for (const [nodeId, want] of shown.layout.at) {
    const got = layout.at.get(nodeId)
    if (!got || got[0] !== want[0] || got[1] !== want[1]) {
      return { ok: false, reason: `cannot place it (${nodeId} would overlap)` }
    }
  }
  const before = new Set(layoutIssues(model.diagram, model.layout).overlaps.map(overlapKey))
  const after = layoutIssues(diagram, layout).overlaps.filter((p) => !before.has(overlapKey(p)))
  if (after.length > 0) {
    return { ok: false, reason: `overlaps: ${after.map(([a, b]) => `${a} and ${b}`).join(", ")}` }
  }
  const svg = renderSvg(diagram, layout, model.start)
  const reread = readDiagramFile(svg)
  if (!reread.ok) return { ok: false, reason: reread.reason }
  return { ok: true, model: reread.model, svg }
}

/**
 * 線の文字を t に動かして、図を書き出し直す（放したとき）。データの行の、その線の文字の t だけが変わる。
 * 記号を動かすときと同じ道（CLI の作り直し）を通すので、結果のファイルに update を流しても、変わらない
 */
export function moveLabel(
  model: DiagramFileModel,
  labelId: string,
  t: number,
  maxWidth: number = DEFAULT_MAX_WIDTH
): MoveResult {
  const check = canMoveLabel(model, labelId, t)
  if (!check.ok) return { ok: false, reason: check.reason }
  const rows = model.data.rows.some((r) => r.id === labelId)
    ? model.data.rows.map((r) => (r.id === labelId ? { ...r, t } : r))
    : [...model.data.rows, { id: labelId, kind: "label" as const, t }]
  const result = relayout(model, previewLabel(model, labelId, t), rows, maxWidth)
  if (!result.ok) return result
  if (result.model.layout.t.get(labelId) !== t) {
    return { ok: false, reason: "cannot place it (an edge label would overlap something else)" }
  }
  return result
}

/** 名前の側（下は、書かない。上は `above`、横は `right` か `left`） */
export type NameSide = "below" | "above" | LabelSide

/** 記号の名前の、今の側 */
export function nameSide(model: DiagramFileModel, nodeId: string): NameSide | null {
  const node = model.diagram.nodes.find((n) => n.id === nodeId)
  if (!node) return null
  return node.labelSide ?? (node.labelAbove === true ? "above" : "below")
}

/** 記号の中心から見て、図の点がある向きの、名前の側 */
export function nameSideAt(model: DiagramFileModel, nodeId: string, point: Point): NameSide | null {
  const node = model.diagram.nodes.find((n) => n.id === nodeId)
  const cell = model.layout.at.get(nodeId)
  if (!node || !cell) return null
  const box = nodeBoxes(node, cell, model.layout.cell[1]).symbol
  const dx = point.x - (box.x + box.w / 2)
  const dy = point.y - (box.y + box.h / 2)
  if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? "right" : "left"
  return dy < 0 ? "above" : "below"
}

const withSide = (node: DiagramNode, side: NameSide): DiagramNode => {
  const rest: DiagramNode = {
    id: node.id,
    kind: node.kind,
    label: node.label,
    ...(node.error === true ? { error: true } : {}),
    ...(node.for !== undefined ? { for: node.for } : {})
  }
  if (side === "above") return { ...rest, labelAbove: true }
  if (side === "left" || side === "right") return { ...rest, labelSide: side }
  return rest
}

/** 記号の名前を side に出したとき（ほかは、そのまま）の、図と位置 */
export function previewNameSide(
  model: DiagramFileModel,
  nodeId: string,
  side: NameSide
): DiagramFileModel {
  const nodes = model.diagram.nodes.map((n) => (n.id === nodeId ? withSide(n, side) : n))
  return { ...model, diagram: { ...model.diagram, nodes } }
}

/**
 * 記号の名前を side に出せるか。断るのは: 図の左か上にはみ出す。記号の絵か名前が、ほかの記号、名前、
 * 線の文字と重なる（R2）。つながる線の文字が重なるのは、断らない（放したときに、その t を選び直す）
 */
export function canSetNameSide(
  model: DiagramFileModel,
  nodeId: string,
  side: NameSide
): PlaceCheck {
  const node = model.diagram.nodes.find((n) => n.id === nodeId)
  const cell = model.layout.at.get(nodeId)
  if (!node || !cell) return { ok: false, reason: "no such symbol in the diagram", with: [] }
  const moved = previewNameSide(model, nodeId, side)
  const shown = moved.diagram.nodes.find((n) => n.id === nodeId)
  if (!shown) return { ok: false, reason: "no such symbol in the diagram", with: [] }
  const box = nodeBoxes(shown, cell, model.layout.cell[1]).label
  if (box.x < 0 || box.y < 0)
    return { ok: false, reason: "sticks out to the left or top of the diagram", with: [] }
  const own = new Set(
    model.diagram.edges
      .filter((e) => e.from === nodeId || e.to === nodeId)
      .map((e) => edgeLabelId(e))
  )
  const hits = newOverlaps(model, moved, nodeId, own)
  if (hits.length > 0) return { ok: false, reason: "overlaps something else", with: hits }
  return { ok: true }
}

/**
 * 記号の名前を side に出して、図を書き出し直す（放したとき）。データの行の、その記号の `name` が変わる。
 * 記号を動かすときと同じ道（CLI の作り直し）を通す
 */
export function setNameSide(
  model: DiagramFileModel,
  nodeId: string,
  side: NameSide,
  maxWidth: number = DEFAULT_MAX_WIDTH
): MoveResult {
  const check = canSetNameSide(model, nodeId, side)
  if (!check.ok) return { ok: false, reason: check.reason }
  const rows = model.data.rows.map((r) => {
    if (r.id !== nodeId) return r
    const rest: DataRow = { ...r }
    delete (rest as { above?: boolean }).above
    delete (rest as { side?: LabelSide }).side
    if (side === "above") return { ...rest, above: true }
    if (side === "left" || side === "right") return { ...rest, side }
    return rest
  })
  const result = relayout(model, previewNameSide(model, nodeId, side), rows, maxWidth)
  if (!result.ok) return result
  if (nameSide(result.model, nodeId) !== side) {
    return { ok: false, reason: "cannot place it (the name would overlap something else)" }
  }
  return result
}

// --- アクターをまとめる・分ける（T-3.23。SPEC 6.2 節、9.1 節） ---

/** アクターの切り替え: 分ける（まとめた形の 1 つのアクター）か、まとめる（分けた形のアクター） */
export type ActorToggle = "split" | "merge"

/** 分けた形の、2 つめからの行のアクター（1 つめの id から。番号の順） */
function rowActorsOf(model: DiagramFileModel, base: string): string[] {
  return model.diagram.nodes
    .filter((n) => actorBaseOf(n.id) === base)
    .map((n) => n.id)
    .sort((a, b) => rowNumberOf(a) - rowNumberOf(b) || compareStrings(a, b))
}

const rowNumberOf = (id: string): number => Number(id.slice(id.lastIndexOf(ACTOR_ROW_MARK) + 1))

/**
 * まとめた形のアクターの、行の操作の線（基本コースの、アクターからの線）を、行の順（先の記号の、上から下、
 * 左から右）に。CLI は、行を操作の順に上から下へ置くので、この順が、行の番号になる
 */
function rowEdgesOf(model: DiagramFileModel, actor: string): DiagramEdge[] {
  const cell = (id: string): Cell => model.layout.at.get(id) ?? [0, 0]
  return model.diagram.edges
    .filter((e) => e.from === actor && e.basics)
    .sort(
      (a, b) =>
        cell(a.to)[1] - cell(b.to)[1] || cell(a.to)[0] - cell(b.to)[0] || compareStrings(a.to, b.to)
    )
}

/** アクターをダブルクリックしたときの切り替え。切り替えられないアクター（行の操作が 1 つ）なら null */
export function actorToggle(model: DiagramFileModel, id: string): ActorToggle | null {
  const node = model.diagram.nodes.find((n) => n.id === id)
  if (!node || node.kind !== "actor") return null
  const base = actorBaseOf(id) ?? id
  if (base !== id || rowActorsOf(model, base).length > 0) return "merge"
  return rowEdgesOf(model, id).length >= 2 ? "split" : null
}

/** 図の点にある記号（絵か名前）。無ければ null */
export function nodeAt(model: DiagramFileModel, point: Point): string | null {
  for (const node of model.diagram.nodes) {
    const cell = model.layout.at.get(node.id)
    if (!cell) continue
    const box = nodeBoxes(node, cell, model.layout.cell[1])
    for (const r of [box.symbol, box.label]) {
      if (point.x >= r.x && point.x <= r.x + r.w && point.y >= r.y && point.y <= r.y + r.h) {
        return node.id
      }
    }
  }
  return null
}

/** 線の元を変えた図（線の id と、線の文字の t の持ち主も、変える） */
function withEdgeFrom(
  model: DiagramFileModel,
  rows: readonly DataRow[],
  edge: DiagramEdge,
  from: string
): { model: DiagramFileModel; rows: DataRow[] } {
  return rewire(model, rows, edge, from, edge.to)
}

/** 線の元と先を変えた図（線の id と、線の文字の t の持ち主も、変える。同じ id の線があれば、文字を足し合わせる） */
function rewire(
  model: DiagramFileModel,
  rows: readonly DataRow[],
  edge: DiagramEdge,
  from: string,
  to: string
): { model: DiagramFileModel; rows: DataRow[] } {
  const id = `${from}->${to}`
  const oldLabel = edgeLabelId(edge)
  const newLabel = `label:${id}`
  const existing = model.diagram.edges.find((e) => e.id === id)
  const labels = existing
    ? [...existing.labels, ...edge.labels.filter((l) => !existing.labels.includes(l))]
    : edge.labels
  const moved: DiagramEdge = {
    ...edge,
    id,
    from,
    to,
    labels,
    basics: edge.basics || existing?.basics === true
  }
  const edges = model.diagram.edges
    .filter((e) => e.id !== edge.id && e.id !== id)
    .concat(moved)
    .sort((a, b) => compareStrings(a.id, b.id))
  const t = new Map(model.layout.t)
  const kept = t.get(oldLabel)
  t.delete(oldLabel)
  if (kept !== undefined && !t.has(newLabel)) t.set(newLabel, kept)
  const out: DataRow[] = []
  for (const r of rows) {
    if (r.id === edge.id || r.id === id) continue
    if (r.id === oldLabel) {
      if (!rows.some((x) => x.id === newLabel)) out.push({ ...r, id: newLabel })
      continue
    }
    out.push(r)
  }
  out.push({
    id,
    kind: "edge",
    from,
    to,
    ...(moved.basics ? { basics: true } : {}),
    ...(labels.length > 0 ? { labels: [...labels] } : {})
  })
  return {
    model: {
      ...model,
      diagram: { ...model.diagram, edges },
      layout: { ...model.layout, t }
    },
    rows: out.sort((a, b) => compareStrings(a.id, b.id))
  }
}

/**
 * 分けるときの、新しいアクターの升: 行のバウンダリ（線の先）の左で、ほかのものと重ならない、いちばん近い升。
 * 近さは、1 つめのアクターの列と、バウンダリの行の升から測る（CLI の分けた形と同じ所を望む）
 */
function rowActorCell(
  model: DiagramFileModel,
  id: string,
  label: string,
  target: Cell,
  column: number
): Cell | null {
  const right = target[0] - NODE_SPAN
  if (right < 0) return null
  const node: DiagramNode = { id, kind: "actor", label }
  const withNode: DiagramFileModel = {
    ...model,
    diagram: { ...model.diagram, nodes: [...model.diagram.nodes, node] }
  }
  const before = new Set(layoutIssues(model.diagram, model.layout).overlaps.map(overlapKey))
  const candidates: { cell: Cell; cost: number }[] = []
  for (let r = Math.max(0, target[1] - 2 * NODE_SPAN); r <= target[1] + 2 * NODE_SPAN; r++) {
    for (let c = 0; c <= right; c++) {
      const cost = Math.abs(c - column) + Math.abs(r - target[1]) * 1.5
      candidates.push({ cell: [c, r], cost })
    }
  }
  candidates.sort((a, b) => a.cost - b.cost || a.cell[1] - b.cell[1] || a.cell[0] - b.cell[0])
  for (const { cell } of candidates) {
    const shown = previewMove(withNode, id, cell)
    const hits = layoutIssues(shown.diagram, shown.layout).overlaps.filter(
      (p) => !before.has(overlapKey(p)) && (p[0] === id || p[1] === id)
    )
    if (hits.length === 0) return cell
  }
  return null
}

/**
 * まとめた形のアクターを、分ける（行ごとにアクターを出す）。2 つめからの行のアクター `<id>#<n>` を、
 * その行のバウンダリの左の、空いたいちばん近い升に置き、その行の線を、そのアクターから引く。
 * 空いた升が無ければ、断る。書き出しは、記号を動かすときと同じ道（CLI の作り直し）を通す
 */
export function splitActor(
  model: DiagramFileModel,
  id: string,
  maxWidth: number = DEFAULT_MAX_WIDTH
): MoveResult {
  if (actorToggle(model, id) !== "split")
    return { ok: false, reason: "not an actor that can be split" }
  const node = model.diagram.nodes.find((n) => n.id === id)
  const origin = model.layout.at.get(id)
  if (!node || !origin) return { ok: false, reason: "no such symbol in the diagram" }
  let shown: DiagramFileModel = model
  let rows: DataRow[] = [...model.data.rows]
  const rowEdges = rowEdgesOf(model, id)
  for (let i = 1; i < rowEdges.length; i++) {
    const edge = rowEdges[i]
    const target = edge ? model.layout.at.get(edge.to) : undefined
    if (!edge || !target) continue
    const newId = `${id}${ACTOR_ROW_MARK}${String(i + 1)}`
    const cell = rowActorCell(shown, newId, node.label, target, origin[0])
    if (cell === null) {
      return { ok: false, reason: `no free cell to the left of ${edge.to} for the actor` }
    }
    const added: DiagramNode = { id: newId, kind: "actor", label: node.label }
    shown = previewMove(
      {
        ...shown,
        diagram: {
          ...shown.diagram,
          nodes: [...shown.diagram.nodes, added].sort((a, b) => compareStrings(a.id, b.id))
        }
      },
      newId,
      cell
    )
    rows.push({ id: newId, kind: "actor", label: node.label, at: [cell[0], cell[1]] })
    const next = withEdgeFrom(shown, rows, edge, newId)
    shown = next.model
    rows = next.rows
  }
  return relayout(model, shown, rows, maxWidth)
}

/**
 * 分けた形のアクターを、まとめる（id は、1 つめでも、`#<n>` でもよい）。`#<n>` のアクターを消し、その線を、
 * 1 つめのアクターから引く。線の文字が重なるなら、その t を選び直す（CLI の作り直しと同じ道）
 */
export function mergeActor(
  model: DiagramFileModel,
  id: string,
  maxWidth: number = DEFAULT_MAX_WIDTH,
  /** 残る 1 つめのアクターの升（重ねて放したとき、重ねられた側の升）。無ければ、今の升 */
  cell?: Cell
): MoveResult {
  if (actorToggle(model, id) !== "merge")
    return { ok: false, reason: "not an actor that can be merged" }
  const base = actorBaseOf(id) ?? id
  if (!model.layout.at.has(base)) return { ok: false, reason: `${base} is not in the diagram` }
  const extra = rowActorsOf(model, base)
  let shown: DiagramFileModel = model
  let rows: DataRow[] = model.data.rows.filter((r) => !extra.includes(r.id))
  for (const actor of extra) {
    for (const edge of shown.diagram.edges.filter((e) => e.from === actor)) {
      const next = withEdgeFrom(shown, rows, edge, base)
      shown = next.model
      rows = next.rows
    }
  }
  const at = new Map(shown.layout.at)
  for (const actor of extra) at.delete(actor)
  if (cell !== undefined) {
    at.set(base, [cell[0], cell[1]])
    rows = rows.map((r) => (r.id === base ? { ...r, at: [cell[0], cell[1]] as Cell } : r))
  }
  shown = {
    ...shown,
    diagram: { ...shown.diagram, nodes: shown.diagram.nodes.filter((n) => !extra.includes(n.id)) },
    layout: { ...shown.layout, at }
  }
  return relayout(model, shown, rows, maxWidth)
}

/**
 * 記号 id を掴んで、記号の左上を cell に置こうとしているとき、まとめる相手（SPEC 9.1 節、5.5 節）: 同じ名前の、
 * 分けた形の別の記号（アクターか、終わりのシーンのコントロール）のうち、絵が、動かしている絵と重なるもの
 * （重なりの広い方。同じなら id の順で先）。id が分けた形の記号でなければ、null
 */
export function mergeTargetAt(model: DiagramFileModel, id: string, cell: Cell): string | null {
  if (toggleOf(model, id) !== "merge") return null
  const node = model.diagram.nodes.find((n) => n.id === id)
  if (!node) return null
  const base = splitBaseOf(node)
  const mine = nodeBoxes(node, cell, model.layout.cell[1]).symbol
  let best: { id: string; area: number } | null = null
  for (const other of model.diagram.nodes) {
    if (other.id === id || other.kind !== node.kind || splitBaseOf(other) !== base) continue
    const at = model.layout.at.get(other.id)
    if (!at) continue
    const box = nodeBoxes(other, at, model.layout.cell[1]).symbol
    const w = Math.min(mine.x + mine.w, box.x + box.w) - Math.max(mine.x, box.x)
    const h = Math.min(mine.y + mine.h, box.y + box.h) - Math.max(mine.y, box.y)
    if (w <= 0 || h <= 0) continue
    const area = w * h
    if (best === null || area > best.area) best = { id: other.id, area }
  }
  return best?.id ?? null
}

/** 分けた形の記号の、1 つめの id（アクターは行ごと、コントロールは入る元ごと） */
const splitBaseOf = (node: DiagramNode): string =>
  (node.kind === "actor" ? actorBaseOf(node.id) : endBaseOf(node.id)) ?? node.id

/**
 * アクター id を、同じ名前のアクター target に重ねて放し、まとめる（SPEC 9.1 節）。結果は mergeActor と同じ
 * （分けたアクターを全部消し、残るのは 1 つめ）。残るアクターの升は、target の升
 */
export function mergeActorOnto(
  model: DiagramFileModel,
  id: string,
  target: string,
  maxWidth: number = DEFAULT_MAX_WIDTH
): MoveResult {
  const base = actorBaseOf(id) ?? id
  const cell = model.layout.at.get(target)
  if (target === id || (actorBaseOf(target) ?? target) !== base || !cell) {
    return { ok: false, reason: "not a separate actor with the same name" }
  }
  return mergeActor(model, id, maxWidth, cell)
}

// --- 終わりのシーンを、入る元ごとに分ける・まとめる（SPEC 5.5 節、9.1 節） ---

/** 図の、終わりのシーンのコントロールの組（入る元が 2 つ以上のもの） */
function endGroupOf(model: DiagramFileModel, control: string): EndGroup | null {
  return endGroupsOf(model.diagram).find((g) => g.control === control) ?? null
}

/** 分けた形の、2 つめからのコントロール（番号の順） */
function endCopiesOf(model: DiagramFileModel, control: string): string[] {
  return model.diagram.nodes
    .filter((n) => n.kind === "control" && endBaseOf(n.id) === control)
    .map((n) => n.id)
    .sort((a, b) => rowNumberOf(a) - rowNumberOf(b) || compareStrings(a, b))
}

/**
 * 終わりのシーンのコントロールを、ダブルクリックしたときの切り替え: 分ける（まとめた形で、入る元が 2 つ以上）か、
 * まとめる（分けた形の記号）。どちらでもなければ null
 */
export function endToggle(model: DiagramFileModel, id: string): ActorToggle | null {
  const node = model.diagram.nodes.find((n) => n.id === id)
  if (!node || node.kind !== "control") return null
  const base = endBaseOf(id) ?? id
  if (base !== id || endCopiesOf(model, base).length > 0) return "merge"
  return endGroupOf(model, id) !== null ? "split" : null
}

/** 記号をダブルクリックしたときの切り替え（アクターと、終わりのシーンのコントロール）。無ければ null */
export function toggleOf(model: DiagramFileModel, id: string): ActorToggle | null {
  return actorToggle(model, id) ?? endToggle(model, id)
}

/** 記号をダブルクリックしたときの切り替えを、する（分ける・まとめる） */
export function toggleNode(
  model: DiagramFileModel,
  id: string,
  maxWidth: number = DEFAULT_MAX_WIDTH
): MoveResult {
  const node = model.diagram.nodes.find((n) => n.id === id)
  const toggle = toggleOf(model, id)
  if (!node || toggle === null)
    return { ok: false, reason: "this symbol can be neither split nor merged" }
  if (node.kind === "actor") {
    return toggle === "split" ? splitActor(model, id, maxWidth) : mergeActor(model, id, maxWidth)
  }
  return toggle === "split" ? splitEnd(model, id, maxWidth) : mergeEnd(model, id, maxWidth)
}

/**
 * 記号 id を、同じ名前の記号 target に重ねて放し、まとめる（アクターと、終わりのシーンのコントロール）。
 * 残る 1 つめの記号の升は、target の升
 */
export function mergeOnto(
  model: DiagramFileModel,
  id: string,
  target: string,
  maxWidth: number = DEFAULT_MAX_WIDTH
): MoveResult {
  const node = model.diagram.nodes.find((n) => n.id === id)
  const other = model.diagram.nodes.find((n) => n.id === target)
  if (!node || !other || node.kind !== other.kind) {
    return { ok: false, reason: "not a separate symbol with the same name" }
  }
  if (node.kind === "actor") return mergeActorOnto(model, id, target, maxWidth)
  const cell = model.layout.at.get(target)
  if (target === id || splitBaseOf(other) !== splitBaseOf(node) || !cell) {
    return { ok: false, reason: "not a separate symbol with the same name" }
  }
  return mergeEnd(model, id, maxWidth, cell)
}

/**
 * 記号 node を、want の近くの、ほかのものと重ならない、いちばん近い升に置くとき、その升（左か上にはみ出す升は、
 * 選ばない）。無ければ null
 */
function freeCellNear(model: DiagramFileModel, node: DiagramNode, want: Cell): Cell | null {
  const withNode: DiagramFileModel = {
    ...model,
    diagram: {
      ...model.diagram,
      nodes: [...model.diagram.nodes, node].sort((a, b) => compareStrings(a.id, b.id))
    }
  }
  const before = new Set(layoutIssues(model.diagram, model.layout).overlaps.map(overlapKey))
  const candidates: { cell: Cell; cost: number }[] = []
  const reach = 4 * NODE_SPAN
  for (let r = Math.max(0, want[1] - reach); r <= want[1] + reach; r++) {
    for (let c = Math.max(0, want[0] - reach); c <= want[0] + reach; c++) {
      candidates.push({ cell: [c, r], cost: Math.abs(c - want[0]) + Math.abs(r - want[1]) * 1.5 })
    }
  }
  candidates.sort((a, b) => a.cost - b.cost || a.cell[1] - b.cell[1] || a.cell[0] - b.cell[0])
  for (const { cell } of candidates) {
    const shown = previewMove(withNode, node.id, cell)
    const hits = layoutIssues(shown.diagram, shown.layout).overlaps.filter(
      (p) => !before.has(overlapKey(p)) && (p[0] === node.id || p[1] === node.id)
    )
    if (hits.length === 0) return cell
  }
  return null
}

/** 図に、記号を 1 つ足す（升と、データの行も） */
function withNodeAt(
  model: DiagramFileModel,
  rows: DataRow[],
  node: DiagramNode,
  cell: Cell
): { model: DiagramFileModel; rows: DataRow[] } {
  const added: DiagramFileModel = {
    ...model,
    diagram: {
      ...model.diagram,
      nodes: [...model.diagram.nodes, node].sort((a, b) => compareStrings(a.id, b.id))
    }
  }
  return {
    model: previewMove(added, node.id, cell),
    rows: [...rows, { id: node.id, kind: node.kind, label: node.label, at: [cell[0], cell[1]] }]
  }
}

/**
 * まとめた形の、終わりのシーンのコントロールを、入る元ごとに分ける（SPEC 5.5 節）。1 つめ（今の記号）は、いちばん
 * 近い元の線を残す。ほかの元ごとに、コントロール `<id>#<n>` を、その元の右の、空いたいちばん近い升に置き、
 * 先のバウンダリ（goals）も、記号ごとに、その右に置く。空いた升が無ければ、断る
 */
export function splitEnd(
  model: DiagramFileModel,
  id: string,
  maxWidth: number = DEFAULT_MAX_WIDTH
): MoveResult {
  if (endToggle(model, id) !== "split")
    return { ok: false, reason: "not a symbol that can be split" }
  const group = endGroupOf(model, id)
  const node = model.diagram.nodes.find((n) => n.id === id)
  const origin = model.layout.at.get(id)
  if (!group || !node || !origin) return { ok: false, reason: "no such symbol in the diagram" }
  const cellOf = (x: string): Cell => model.layout.at.get(x) ?? [0, 0]
  const distance = (x: string): number =>
    Math.abs(cellOf(x)[0] - origin[0]) + Math.abs(cellOf(x)[1] - origin[1])
  const nearest = [...group.origins].sort(
    (a, b) => distance(a) - distance(b) || compareStrings(a, b)
  )[0]
  const others = group.origins.filter((o) => o !== nearest)
  const boundary =
    group.boundary === null ? null : model.diagram.nodes.find((n) => n.id === group.boundary)
  const out =
    group.boundary === null
      ? undefined
      : model.diagram.edges.find((e) => e.from === id && e.to === group.boundary)
  let shown: DiagramFileModel = model
  let rows: DataRow[] = [...model.data.rows]
  for (const [i, o] of others.entries()) {
    const n = i + 2
    const copyId = endCopyId(id, n)
    const into = shown.diagram.edges.find((e) => e.from === o && e.to === id)
    if (!into) continue
    const near: Cell = [cellOf(o)[0] + 2 * NODE_SPAN, cellOf(o)[1]]
    const copy: DiagramNode = { id: copyId, kind: "control", label: node.label }
    const cell = freeCellNear(shown, copy, near)
    if (cell === null) return { ok: false, reason: `no free cell near ${o} for the symbol` }
    let next = withNodeAt(shown, rows, copy, cell)
    next = rewire(next.model, next.rows, into, o, copyId)
    if (boundary && out && group.boundary !== null) {
      const bId = endBoundaryCopyId(id, group.boundary, n)
      const bNode: DiagramNode = { ...boundary, id: bId }
      const bCell = freeCellNear(next.model, bNode, [cell[0] + 2 * NODE_SPAN, cell[1]])
      if (bCell === null)
        return { ok: false, reason: `no free cell near ${copyId} for the boundary` }
      next = withNodeAt(next.model, next.rows, bNode, bCell)
      const edge: DiagramEdge = {
        id: `${copyId}->${bId}`,
        from: copyId,
        to: bId,
        labels: [],
        basics: into.basics,
        arrow: true
      }
      next = {
        model: {
          ...next.model,
          diagram: {
            ...next.model.diagram,
            edges: [...next.model.diagram.edges, edge].sort((a, b) => compareStrings(a.id, b.id))
          }
        },
        rows: [
          ...next.rows,
          {
            id: edge.id,
            kind: "edge",
            from: copyId,
            to: bId,
            ...(edge.basics ? { basics: true } : {})
          }
        ]
      }
    }
    shown = next.model
    rows = next.rows
  }
  return relayout(model, withEndColor(shown, rows, id, group.boundary), rows.sort(byId), maxWidth)
}

const byId = (a: DataRow, b: DataRow): number => compareStrings(a.id, b.id)

/** 1 つめのコントロールから先への線の色を、残った入る線に合わせる（データの行は、relayout が読み直す） */
function withEndColor(
  model: DiagramFileModel,
  rows: DataRow[],
  control: string,
  boundary: string | null
): DiagramFileModel {
  if (boundary === null) return model
  const basics = model.diagram.edges.some((e) => e.to === control && e.basics)
  const id = `${control}->${boundary}`
  for (const [i, r] of rows.entries()) {
    if (r.id !== id) continue
    const rest: DataRow = { ...r }
    delete (rest as { basics?: boolean }).basics
    rows[i] = basics ? { ...rest, basics: true } : rest
  }
  return {
    ...model,
    diagram: {
      ...model.diagram,
      edges: model.diagram.edges.map((e) => (e.id === id ? { ...e, basics } : e))
    }
  }
}

/**
 * 分けた形の、終わりのシーンの記号を、まとめる（id は、1 つめでも、`#<n>` でもよい）。`#<n>` のコントロールと、
 * その先のバウンダリを消し、入る線を、1 つめのコントロールへ引く。cell があれば、1 つめをそこに置く
 */
export function mergeEnd(
  model: DiagramFileModel,
  id: string,
  maxWidth: number = DEFAULT_MAX_WIDTH,
  cell?: Cell
): MoveResult {
  if (endToggle(model, id) !== "merge")
    return { ok: false, reason: "not a symbol that can be merged" }
  const base = endBaseOf(id) ?? id
  if (!model.layout.at.has(base)) return { ok: false, reason: `${base} is not in the diagram` }
  const copies = endCopiesOf(model, base)
  const outEdges = model.diagram.edges.filter((e) => copies.includes(e.from))
  const removed = new Set<string>([
    ...copies,
    ...outEdges.map((e) => e.to).filter((b) => endBaseOf(b) !== null)
  ])
  let shown: DiagramFileModel = model
  let rows: DataRow[] = model.data.rows.filter((r) => !removed.has(r.id))
  for (const copy of copies) {
    for (const edge of shown.diagram.edges.filter((e) => e.to === copy)) {
      const next = rewire(shown, rows, edge, edge.from, base)
      shown = next.model
      rows = next.rows
    }
  }
  const dropEdges = new Set(outEdges.map((e) => e.id))
  rows = rows.filter((r) => !dropEdges.has(r.id) && !dropEdges.has(r.id.replace(/^label:/, "")))
  const at = new Map(shown.layout.at)
  for (const x of removed) at.delete(x)
  if (cell !== undefined) {
    at.set(base, [cell[0], cell[1]])
    rows = rows.map((r) => (r.id === base ? { ...r, at: [cell[0], cell[1]] as Cell } : r))
  }
  shown = {
    ...shown,
    diagram: {
      ...shown.diagram,
      nodes: shown.diagram.nodes.filter((n) => !removed.has(n.id)),
      edges: shown.diagram.edges.filter((e) => !dropEdges.has(e.id))
    },
    layout: { ...shown.layout, at }
  }
  const boundary = model.diagram.edges.find((e) => e.from === base)?.to ?? null
  return relayout(model, withEndColor(shown, rows, base, boundary), rows, maxWidth)
}
