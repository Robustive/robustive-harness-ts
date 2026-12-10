import { type DiagramData, previousLayoutOf } from "./data.js"
import { NODE_SPAN, UNIT_WIDTH, edgeLabelId, nodeBoxes } from "./geometry.js"
import { layoutDiagram } from "./layout.js"
import { layoutIssues } from "./measure.js"
import { compareStrings, type Cell, type Diagram, type Layout } from "./model.js"
import type { DiagramPart } from "./split.js"
import { FORMAT_VERSION } from "./svg.js"

export interface CheckResult {
  /** 落とす理由（SPEC 8 節）。空なら、合っている */
  readonly errors: readonly string[]
  /** 警告だけのもの */
  readonly warnings: readonly string[]
}

/** データの行の、比べる形（id、種類、エンティティの for） */
function rowKey(id: string, kind: string, forList?: readonly string[]): string {
  return forList === undefined ? `${id} (${kind})` : `${id} (${kind}, for: ${forList.join(", ")})`
}

const pairs = (list: readonly (readonly [string, string])[], sep: string): string =>
  list.map(([a, b]) => `${a} ${sep} ${b}`).join("、")

/**
 * 今のファイルのデータの行（data）が、定義から作る図と合っているかを確かめる（SPEC 8 節の check）。
 * 落とすのは: 形の版が違う、図の中身（id と種類、エンティティの for）が違う、記号、名前、線の文字の重なり。
 * 警告だけは: 線の交わり（ほかの線の文字、記号の絵の上を通るのを含む）、線が名前を通る所、横幅の上限を超える。
 * 絵の文は、比べない
 */
export function checkDiagram(part: DiagramPart, maxWidth: number, data: DiagramData): CheckResult {
  const usecase = { name: part.diagram.usecase }
  if (data.format !== FORMAT_VERSION) {
    return {
      errors: [`図の形の版（${data.format}）が、今の版（${FORMAT_VERSION}）と違う`],
      warnings: []
    }
  }
  if (data.usecase !== usecase.name) {
    return {
      errors: [`図のユースケース（${data.usecase}）が、${usecase.name} と違う`],
      warnings: []
    }
  }
  if (data.start !== part.start) {
    const name = (s: string | null): string => s ?? "（分けない図）"
    return {
      errors: [`図の始まり（${name(data.start)}）が、${name(part.start)} と違う`],
      warnings: []
    }
  }
  // 定義から作る図（エンティティのまとめ方は、ファイルから引き継ぐ）
  const { diagram } = layoutDiagram(part.diagram, { maxWidth, previous: previousLayoutOf(data) })
  const expected = new Set<string>()
  for (const node of diagram.nodes) expected.add(rowKey(node.id, node.kind, node.for))
  for (const edge of diagram.edges) {
    if (edge.labels.length > 0) expected.add(rowKey(edgeLabelId(edge), "label"))
  }
  const actual = new Set(
    data.rows.map((r) => rowKey(r.id, r.kind, r.kind === "entity" ? (r.for ?? []) : undefined))
  )
  const missing = [...expected].filter((k) => !actual.has(k)).sort(compareStrings)
  const extra = [...actual].filter((k) => !expected.has(k)).sort(compareStrings)
  const errors: string[] = []
  if (missing.length > 0) errors.push(`図に足りない: ${missing.join("、")}`)
  if (extra.length > 0) errors.push(`図に余る: ${extra.join("、")}`)
  if (errors.length > 0) return { errors, warnings: [] }

  // ファイルの位置のままで、重なりと、線の通り方を見る
  const byId = new Map(data.rows.map((r) => [r.id, r]))
  const at = new Map<string, Cell>()
  let maxC = NODE_SPAN
  let maxR = NODE_SPAN
  for (const node of diagram.nodes) {
    const cell = byId.get(node.id)?.at
    if (!cell) continue
    at.set(node.id, cell)
    maxC = Math.max(maxC, cell[0] + NODE_SPAN)
    maxR = Math.max(maxR, cell[1] + NODE_SPAN)
  }
  const t = new Map<string, number>()
  for (const row of data.rows) if (row.kind === "label" && row.t !== undefined) t.set(row.id, row.t)
  const raw: Diagram = {
    ...diagram,
    nodes: diagram.nodes.map((n) => {
      const rest = { id: n.id, kind: n.kind, label: n.label, ...(n.for ? { for: n.for } : {}) }
      const row = byId.get(n.id)
      if (row?.side !== undefined) return { ...rest, labelSide: row.side }
      return row?.above === true ? { ...rest, labelAbove: true } : rest
    })
  }
  // 横に出した名前が、記号の升の外へ出る分も、図の幅に入れる
  for (const node of raw.nodes) {
    const cell = at.get(node.id)
    if (!cell || node.labelSide === undefined) continue
    const name = nodeBoxes(node, cell, data.cell[1]).label
    maxC = Math.max(maxC, Math.ceil((name.x + name.w) / UNIT_WIDTH))
  }
  const layout: Layout = { cell: [UNIT_WIDTH, data.cell[1]], size: [maxC, maxR], at, t }
  const issues = layoutIssues(raw, layout)
  if (issues.overlaps.length > 0) {
    errors.push(`重なる（${issues.overlaps.length}）: ${pairs(issues.overlaps, "と")}`)
  }
  const warnings: string[] = []
  if (issues.coveredEnds.length > 0) {
    warnings.push(
      `線の文字が、矢印を隠す（${issues.coveredEnds.length}）: ${issues.coveredEnds.join("、")}`
    )
  }
  const crossings = [...issues.edgeCrossings, ...issues.labelCrossings, ...issues.symbolCrossings]
  if (crossings.length > 0) {
    warnings.push(`線の交わり（${crossings.length}）: ${pairs(crossings, "×")}`)
  }
  const names = [...issues.nameCrossings, ...issues.ownNameCrossings]
  if (names.length > 0) {
    warnings.push(`線が名前の上を通る（${names.length}）: ${pairs(names, "が")}`)
  }
  const width = maxC * UNIT_WIDTH
  if (maxWidth > 0 && width > maxWidth) {
    warnings.push(`図の横幅（${width}）が、上限（${maxWidth}）を超える`)
  }
  return { errors, warnings }
}
