import { type DiagramData, previousLayoutOf } from "./data.js"
import { NODE_SPAN, UNIT_WIDTH, edgeLabelId, nodeBoxes } from "./geometry.js"
import { modelOfData, moveTrier } from "./edit.js"
import { layoutDiagram } from "./layout.js"
import { layoutIssues } from "./measure.js"
import {
  actorBaseOf,
  compareStrings,
  copyBaseOf,
  type Cell,
  type Diagram,
  type Layout
} from "./model.js"
import type { DiagramPart } from "./split.js"
import { FORMAT_VERSION } from "./svg.js"
import { diagramWarnings, type DiagramWarning } from "./warnings.js"

export interface CheckResult {
  /** 落とす理由（SPEC 8 節）。空なら、合っている */
  readonly errors: readonly string[]
  /** 警告だけのもの（SPEC 8.1 節。show と同じもの） */
  readonly warnings: readonly DiagramWarning[]
  /**
   * 図の中身（形の版、ユースケース、始まり、データの行）が、定義から作るものと違うか。違えば、errors は、その中身の違いで、
   * 重なりは見ていない（SPEC 8.4 節の check は、中身の違いを、基準との違いとして別に言い、重なりは checkDiagramFile で見る）
   */
  readonly differs: boolean
}

/** データの行の、比べる形（id、種類、記号の名前、エンティティの for、線の元と先と文字） */
function rowKey(row: {
  readonly id: string
  readonly kind: string
  readonly label?: string | undefined
  readonly for?: readonly string[] | undefined
  readonly from?: string | undefined
  readonly to?: string | undefined
  readonly basics?: boolean | undefined
  readonly error?: boolean | undefined
  readonly labels?: readonly string[] | undefined
}): string {
  const parts: string[] = [row.kind]
  if (row.kind === "edge") {
    parts.push(`from ${row.from ?? "?"} to ${row.to ?? "?"}`)
    if (row.basics === true) parts.push("basic course")
    if (row.labels !== undefined && row.labels.length > 0)
      parts.push(`label: ${row.labels.join(" / ")}`)
  } else if (row.kind !== "label") {
    parts.push(`name: ${row.label ?? "?"}`)
    if (row.error === true) parts.push("error")
    if (row.kind === "entity") parts.push(`for: ${(row.for ?? []).join(", ")}`)
  }
  return `${row.id} (${parts.join(", ")})`
}

/**
 * 分けた形の記号（アクターの `actor:<名前>#<n>`、終わりのシーンの `control:<シーン>#<n>` とその先のバウンダリ）を、
 * 1 つめの記号に読み替える。線（`<元>-><先>`）と線の文字（`label:<線>`）は、両端を読み替える
 */
const mergedId = (id: string): string => {
  if (id.startsWith("label:")) return `label:${mergedId(id.slice("label:".length))}`
  const arrow = id.indexOf("->")
  if (arrow >= 0) return `${mergedId(id.slice(0, arrow))}->${mergedId(id.slice(arrow + 2))}`
  return copyBaseOf(id) ?? id
}

/** データの行の id、線の元と先を、まとめた形に読み替える */
function merged<T extends { readonly id: string; readonly from?: string; readonly to?: string }>(
  row: T
): T {
  return {
    ...row,
    id: mergedId(row.id),
    ...(row.from !== undefined ? { from: mergedId(row.from) } : {}),
    ...(row.to !== undefined ? { to: mergedId(row.to) } : {})
  }
}

const pairs = (list: readonly (readonly [string, string])[], sep: string): string =>
  list.map(([a, b]) => `${a} ${sep} ${b}`).join(", ")

/**
 * 今のファイルのデータの行（data）が、定義から作る図と合っているかを確かめる（SPEC 8 節の check）。
 * 落とすのは: 形の版が違う、図の中身（id と種類、エンティティの for）が違う、記号、名前、線の文字の重なり。
 * 警告だけは: 線の交わり（ほかの線の文字、記号の絵の上を通るのを含む）、線が名前を通る所、横幅の上限を超える、
 * 記号がつながる相手から遠い、記号の無い行が続く（SPEC 8.1 節）。
 * 絵の文は、比べない
 */
export function checkDiagram(part: DiagramPart, maxWidth: number, data: DiagramData): CheckResult {
  const usecase = { name: part.diagram.usecase }
  if (data.format !== FORMAT_VERSION) {
    return {
      errors: [
        `the diagram format version (${data.format}) differs from the current version (${FORMAT_VERSION})`
      ],
      warnings: [],
      differs: true
    }
  }
  if (data.usecase !== usecase.name) {
    return {
      errors: [`the diagram's use case (${data.usecase}) differs from ${usecase.name}`],
      warnings: [],
      differs: true
    }
  }
  if (data.start !== part.start) {
    const name = (s: string | null): string => s ?? "(unsplit diagram)"
    return {
      errors: [`the diagram's start (${name(data.start)}) differs from ${name(part.start)}`],
      warnings: [],
      differs: true
    }
  }
  // 定義から作る図（エンティティのまとめ方は、ファイルから引き継ぐ）。アクターの形も、ファイルのとおり
  const wasSplit = data.rows.some((r) => actorBaseOf(r.id) !== null)
  const source = wasSplit && part.split !== null ? part.split : part.diagram
  const { diagram: expectedDiagram } = layoutDiagram(source, {
    maxWidth,
    previous: previousLayoutOf(data)
  })
  // アクターをまとめた形か、分けた形かは、見せ方なので、比べない（`#<n>` のアクターを、1 つめと見て比べる。
  // SPEC 6.2 節）
  const expected = new Set<string>()
  const kindOf = new Map(expectedDiagram.nodes.map((n) => [n.id, n.kind]))
  for (const node of expectedDiagram.nodes) expected.add(rowKey(merged(node)))
  for (const edge of expectedDiagram.edges) {
    // エンティティへの線は、エンティティの for で分かるので、行を持たない
    if (kindOf.get(edge.to) !== "entity") expected.add(rowKey(merged({ ...edge, kind: "edge" })))
    if (edge.labels.length > 0) {
      expected.add(rowKey(merged({ id: edgeLabelId(edge), kind: "label" })))
    }
  }
  const actual = new Set(data.rows.map((r) => rowKey(merged(r))))
  const missing = [...expected].filter((k) => !actual.has(k)).sort(compareStrings)
  const extra = [...actual].filter((k) => !expected.has(k)).sort(compareStrings)
  const errors: string[] = []
  if (missing.length > 0) errors.push(`missing from the diagram: ${missing.join(", ")}`)
  if (extra.length > 0) errors.push(`extra in the diagram: ${extra.join(", ")}`)
  if (errors.length > 0) return { errors, warnings: [], differs: true }

  // ファイルの位置のままで、重なりと、線の通り方を見る。アクターと、アクターからの線は、ファイルの行のとおり
  const fileActors = data.rows.filter((r) => r.kind === "actor")
  const actorIds = new Set(fileActors.map((r) => r.id))
  const diagram: Diagram = {
    ...expectedDiagram,
    nodes: [
      ...expectedDiagram.nodes.filter((n) => n.kind !== "actor"),
      ...fileActors.map((r) => ({ id: r.id, kind: "actor" as const, label: r.label ?? r.id }))
    ].sort((a, b) => compareStrings(a.id, b.id)),
    edges: [
      ...expectedDiagram.edges.filter((e) => kindOf.get(e.from) !== "actor"),
      ...data.rows.flatMap((r) =>
        r.kind === "edge" && r.from !== undefined && r.to !== undefined && actorIds.has(r.from)
          ? [
              {
                id: r.id,
                from: r.from,
                to: r.to,
                labels: r.labels ?? [],
                basics: r.basics === true,
                arrow: true
              }
            ]
          : []
      )
    ].sort((a, b) => compareStrings(a.id, b.id))
  }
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
    errors.push(`overlaps (${issues.overlaps.length}): ${pairs(issues.overlaps, "and")}`)
  }
  const model = modelOfData(data)
  const tryMove = model.ok ? moveTrier(model.model, maxWidth) : undefined
  return { errors, warnings: diagramWarnings(raw, layout, maxWidth, tryMove), differs: false }
}

/**
 * 図のファイルだけから（定義と比べずに）、記号、名前、線の文字の重なりと、見た目の警告を見る（show と同じ読み方）。
 * 中身が定義と違う図の、今の位置での重なり（SPEC 8.4 節の R2）に使う。errors は、重なり（形の版が違えば、その理由）
 */
export function checkDiagramFile(data: DiagramData, maxWidth: number): CheckResult {
  const model = modelOfData(data)
  if (!model.ok) return { errors: [model.reason], warnings: [], differs: true }
  const { diagram, layout } = model.model
  const errors = overlapErrorsOfModel(diagram, layout)
  const warnings = diagramWarnings(diagram, layout, maxWidth, moveTrier(model.model, maxWidth))
  return { errors, warnings, differs: false }
}

function overlapErrorsOfModel(diagram: Diagram, layout: Layout): string[] {
  const issues = layoutIssues(diagram, layout)
  return issues.overlaps.length > 0
    ? [`overlaps (${issues.overlaps.length}): ${pairs(issues.overlaps, "and")}`]
    : []
}

/**
 * 図のファイルのデータだけから、記号、名前、線の文字の重なり（R2。check が誤りにするもの）を見る（警告は作らない）。
 * update が、作り直した図を書く前に使う（SPEC 6.3 節）。データが読めなければ、その理由
 */
export function overlapErrorsOf(data: DiagramData): string[] {
  const model = modelOfData(data)
  if (!model.ok) return [model.reason]
  return overlapErrorsOfModel(model.model.diagram, model.model.layout)
}
