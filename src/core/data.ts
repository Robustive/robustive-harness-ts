import type { Cell, LabelSide, NodeKind } from "./model.js"
import { compareStrings } from "./model.js"
import { endShapeOf, type EndShape } from "./ends.js"

/**
 * 図のファイルのデータの行（SPEC 5 節）を読む。文の処理だけ（ファイルは読まない。エディタも使う）。
 */

/** データの 1 行（記号、線、線の文字） */
export interface DataRow {
  readonly id: string
  readonly kind: NodeKind | "edge" | "label"
  /** 記号の名前（形の版 2 から） */
  readonly label?: string
  /** 線の元と先（形の版 2 から） */
  readonly from?: string
  readonly to?: string
  /** 基本コースの線か */
  readonly basics?: boolean
  /** 誤りとして赤で描く記号か（SPEC 5.2 節） */
  readonly error?: boolean
  /** 線の文字（行ごと） */
  readonly labels?: readonly string[]
  /** 記号の升 */
  readonly at?: Cell
  /** 名前を記号の上に出すか（`"name":"above"`） */
  readonly above?: boolean
  /** 名前を記号の横に出すか（`"name":"left"`、`"name":"right"`） */
  readonly side?: LabelSide
  /** エンティティを共有するコントロール */
  readonly for?: readonly string[]
  /** 線の文字の t */
  readonly t?: number
}

export interface DiagramData {
  readonly format: number
  readonly usecase: string
  /** 操作ごとに分けた図の、始まりのシーン（SPEC 5.1 節）。分けない図は null */
  readonly start: string | null
  readonly cell: readonly [number, number]
  /** 図の、細かい升の列の数と行の数（形の版 2 から。無ければ null） */
  readonly size: readonly [number, number] | null
  /** id の順 */
  readonly rows: readonly DataRow[]
}

const KINDS = new Set(["actor", "boundary", "control", "entity", "edge", "label"])

function unescapeMetadata(text: string): string {
  return text.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&")
}

const isCell = (v: unknown): v is [number, number] =>
  Array.isArray(v) && v.length === 2 && v.every((n) => Number.isInteger(n))

/**
 * SVG の文から、データの行を読む。`<metadata id="robustive-d">` が無い、形が読めないときは null。
 * 読めない行は、飛ばす（その id は、新しいものとして置かれる）
 */
export function readDiagramData(svg: string): DiagramData | null {
  const m = /<metadata id="robustive-d">\n([\s\S]*?)\n\s*<\/metadata>/.exec(svg)
  if (!m) return null
  const lines = (m[1] ?? "").split("\n").filter((l) => l.trim() !== "")
  const parse = (line: string): unknown => {
    try {
      return JSON.parse(unescapeMetadata(line)) as unknown
    } catch {
      return null
    }
  }
  const head = parse(lines[0] ?? "") as {
    format?: unknown
    usecase?: unknown
    start?: unknown
    cell?: unknown
    size?: unknown
  } | null
  if (!head || typeof head.format !== "number" || typeof head.usecase !== "string") return null
  const cell = isCell(head.cell) ? head.cell : ([0, 0] as [number, number])
  const rows: DataRow[] = []
  for (const line of lines.slice(1)) {
    const v = parse(line) as Record<string, unknown> | null
    if (!v || typeof v.id !== "string" || typeof v.kind !== "string" || !KINDS.has(v.kind)) {
      continue
    }
    const row: {
      id: string
      kind: DataRow["kind"]
      at?: Cell
      above?: boolean
      side?: LabelSide
      for?: string[]
      t?: number
      label?: string
      from?: string
      to?: string
      basics?: boolean
      error?: boolean
      labels?: string[]
    } = { id: v.id, kind: v.kind as DataRow["kind"] }
    if (typeof v.label === "string") row.label = v.label
    if (typeof v.from === "string") row.from = v.from
    if (typeof v.to === "string") row.to = v.to
    if (v.basics === true) row.basics = true
    if (v.error === true) row.error = true
    if (Array.isArray(v.labels) && v.labels.every((x) => typeof x === "string")) {
      row.labels = [...(v.labels as string[])]
    }
    if (isCell(v.at)) row.at = [v.at[0], v.at[1]]
    if (v.name === "above") row.above = true
    if (v.name === "left" || v.name === "right") row.side = v.name
    if (Array.isArray(v.for) && v.for.every((x) => typeof x === "string")) {
      row.for = [...(v.for as string[])]
    }
    if (typeof v.t === "number" && Number.isFinite(v.t)) row.t = v.t
    rows.push(row)
  }
  rows.sort((a, b) => compareStrings(a.id, b.id))
  const start = typeof head.start === "string" ? head.start : null
  const size = isCell(head.size) ? ([head.size[0], head.size[1]] as [number, number]) : null
  return { format: head.format, usecase: head.usecase, start, cell, size, rows }
}

/** 引き継ぐ位置（SPEC 6.3 節）。layoutDiagram に渡す */
export interface PreviousLayout {
  /** 記号の id から、升と種類 */
  readonly nodes: ReadonlyMap<string, { kind: NodeKind; at: Cell }>
  /** 名前を記号の上に出していた記号 */
  readonly above: ReadonlySet<string>
  /** 名前を記号の横に出していた記号 */
  readonly sides: ReadonlyMap<string, LabelSide>
  /** 線の文字の id から、t */
  readonly t: ReadonlyMap<string, number>
  /** エンティティの id から、共有するコントロール */
  readonly entities: ReadonlyMap<string, readonly string[]>
  /** 終わりのシーンの形（どれをまとめ、どれを入る元ごとに分けているか。SPEC 5.5 節） */
  readonly ends: EndShape
  /**
   * 線（元と先の記号の id と、基本コースの線か。データの行の順）。入れ替わった記号を見分けるのに使う
   * （SPEC 6.3 節）。無ければ、見分けない
   */
  readonly edges?: readonly (readonly [string, string, boolean?])[]
}

/** データの行から、引き継ぐ位置を作る */
export function previousLayoutOf(data: DiagramData): PreviousLayout {
  const nodes = new Map<string, { kind: NodeKind; at: Cell }>()
  const above = new Set<string>()
  const sides = new Map<string, LabelSide>()
  const t = new Map<string, number>()
  const entities = new Map<string, readonly string[]>()
  const edges: [string, string, boolean][] = []
  for (const row of data.rows) {
    if (row.kind === "edge") {
      if (row.from !== undefined && row.to !== undefined)
        edges.push([row.from, row.to, row.basics === true])
      continue
    }
    if (row.kind === "label") {
      if (row.t !== undefined && row.t >= 0 && row.t <= 1) t.set(row.id, row.t)
      continue
    }
    if (!row.at) continue
    nodes.set(row.id, { kind: row.kind, at: row.at })
    if (row.above === true) above.add(row.id)
    if (row.side !== undefined) sides.set(row.id, row.side)
    if (row.kind === "entity") entities.set(row.id, row.for ?? [])
  }
  return { nodes, above, sides, t, entities, ends: endShapeOf(data.rows), edges }
}

/** エンティティの id（`entity:<名前>@<コース>/<シーンの鍵>`）から、名前 */
export function entityNameOf(id: string): string | null {
  const m = /^entity:(.*?)@(basics|alternatives|goals)\//.exec(id)
  return m ? (m[1] ?? null) : null
}
