import { previousLayoutOf, readDiagramData, type DiagramData } from "./data.js"
import { NODE_SPAN } from "./geometry.js"
import { DEFAULT_MAX_WIDTH, layoutDiagram } from "./layout.js"
import { layoutIssues } from "./measure.js"
import {
  compareStrings,
  type Cell,
  type Diagram,
  type DiagramEdge,
  type DiagramNode,
  type Layout,
  type PlacementStep
} from "./model.js"
import { FORMAT_VERSION, renderSvg } from "./svg.js"

/**
 * 図のファイルだけから、図を組み立て直し、記号を動かして、書き出す（エディタが使う。SPEC 9.1 節）。
 * 定義（Scenes とコード）は読まない。データの行（形の版 2）にある中身だけを使う。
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
  if (data === null) return { ok: false, reason: "robustive-d の図のデータ（metadata）が読めない" }
  if (data.format !== FORMAT_VERSION || data.size === null) {
    return {
      ok: false,
      reason: `図の形の版（${data.format}）が、今の版（${FORMAT_VERSION}）と違う。robustive-d generate で作り直す`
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
        arrow: true,
        ...(row.error === true ? { error: true } : {})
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
  if (!model.layout.at.has(id)) return { ok: false, reason: "図に無い記号", with: [] }
  if (cell[0] < 0 || cell[1] < 0) {
    return { ok: false, reason: "図の左か上にはみ出す", with: [] }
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
    return { ok: false, reason: "ほかのものと重なる", with: [...hits].sort(compareStrings) }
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
 * だから、結果のファイルに generate を流しても、変わらない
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
      return { ok: false, reason: `置けない（${nodeId} が重なる）` }
    }
  }
  const before = new Set(layoutIssues(model.diagram, model.layout).overlaps.map(overlapKey))
  const after = layoutIssues(diagram, layout).overlaps.filter((p) => !before.has(overlapKey(p)))
  if (after.length > 0) {
    return { ok: false, reason: `重なる: ${after.map(([a, b]) => `${a} と ${b}`).join("、")}` }
  }
  const svg = renderSvg(diagram, layout, model.start)
  const reread = readDiagramFile(svg)
  if (!reread.ok) return { ok: false, reason: reread.reason }
  return { ok: true, model: reread.model, svg }
}

/** 記号の、左上の升 */
export function nodeCell(model: DiagramFileModel, id: string): Cell | null {
  return model.layout.at.get(id) ?? null
}
