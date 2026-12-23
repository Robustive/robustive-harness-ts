import { NODE_SPAN } from "./geometry.js"
import { layoutIssues } from "./measure.js"
import { compareStrings, type Cell, type Diagram, type Layout } from "./model.js"

/**
 * 図の警告（SPEC 8.1 節）。`check`、`show`、`update`（位置を引き継いだ図の、遠い記号と空いた行）が、同じものを出す。
 * 落とさない。直し方の手がかりを添える（手がかりの `<diagram>` は、出す側が、図のファイルの道に置き換える）
 */

export type WarningKind =
  "covered-end" | "crossing" | "name-crossing" | "over-width" | "far" | "empty-rows"

export interface DiagramWarning {
  readonly kind: WarningKind
  /** 当てはまるもの（線の組、記号の id、行の幅など）。数は、この長さ */
  readonly items: readonly string[]
  /** 1 行の文（数と、当てはまるもの） */
  readonly text: string
  /** 直し方の手がかり（`<diagram>` は、図のファイル） */
  readonly hint: string
  /** 遠い記号の、動かす先の案（この順に動かす）。遠い記号の警告だけ */
  readonly moves?: readonly { readonly id: string; readonly cell: Cell }[]
}

/** 記号が、つながる相手から遠い、とする距離（記号の幅 2 升を 1 とする、縦と横の和。SPEC 8.1 節） */
export const FAR_DISTANCE = 5
/** 記号のある行の間の、記号の無い行が、これだけ続けば、警告する（SPEC 8.1 節） */
export const EMPTY_ROWS = 3

/** シェルに、そのまま貼れる形（単引用符で囲む） */
export function shellQuote(text: string): string {
  return `'${text.replace(/'/g, `'\\''`)}'`
}

/** 警告の手がかり。file は、手がかりの `<diagram>` に入れる図のファイル */
export function warningHint(warning: DiagramWarning, file: string): string {
  return warning.hint.split("<diagram>").join(shellQuote(file))
}

/** 警告を 1 行にする（文と、手がかり） */
export function warningLine(warning: DiagramWarning, file: string): string {
  return `${warning.text} — ${warningHint(warning, file)}`
}

/** 警告の数の合計（当てはまるものの数の和） */
export function warningCount(warnings: readonly DiagramWarning[]): number {
  return warnings.reduce((n, w) => n + w.items.length, 0)
}

const pairs = (list: readonly (readonly [string, string])[], sep: string): string[] =>
  list.map(([a, b]) => `${a} ${sep} ${b}`)

/** 2 つの升の距離（記号の幅 2 升を 1 とする、縦と横の和） */
const distance = (a: Cell, b: Cell): number =>
  (Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1])) / NODE_SPAN

/** 記号ごとの、つながる相手（線の両端。id の順） */
function neighborsOf(diagram: Diagram, at: ReadonlyMap<string, Cell>): Map<string, string[]> {
  const out = new Map<string, Set<string>>()
  const link = (a: string, b: string): void => {
    const set = out.get(a) ?? new Set<string>()
    set.add(b)
    out.set(a, set)
  }
  for (const edge of diagram.edges) {
    if (edge.from === edge.to || !at.has(edge.from) || !at.has(edge.to)) continue
    link(edge.from, edge.to)
    link(edge.to, edge.from)
  }
  return new Map([...out].map(([id, set]) => [id, [...set].sort(compareStrings)]))
}

/** 遠い記号（いちばん近い相手との距離が FAR_DISTANCE 以上）と、その距離。id の順 */
function farNodes(
  diagram: Diagram,
  at: ReadonlyMap<string, Cell>
): { id: string; nearest: string; distance: number; total: number }[] {
  const out: { id: string; nearest: string; distance: number; total: number }[] = []
  for (const [id, list] of neighborsOf(diagram, at)) {
    const cell = at.get(id)
    if (!cell) continue
    let best: { id: string; d: number } | null = null
    let total = 0
    for (const other of list) {
      const o = at.get(other)
      if (!o) continue
      const d = distance(cell, o)
      total += d
      if (best === null || d < best.d) best = { id: other, d }
    }
    if (best !== null && best.d >= FAR_DISTANCE) {
      out.push({ id, nearest: best.id, distance: best.d, total })
    }
  }
  return out.sort((a, b) => compareStrings(a.id, b.id))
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

const overlapKey = ([a, b]: readonly [string, string]): string =>
  a < b ? `${a}\n${b}` : `${b}\n${a}`

/**
 * 遠い記号を、相手の近くへ動かす案（この順に動かす）。遠い記号のうち、相手との距離の和の大きいものから 1 つずつ、
 * 図の中の空いた升（ほかのものと重ならない）のうち、遠くならない所へ。交わりと、線が名前を通る所の少ない升、
 * 相手との距離の和の小さい升、上、左の順で選ぶ
 */
function suggestMoves(
  diagram: Diagram,
  layout: Layout,
  tryMove: ((id: string, cell: Cell) => boolean) | undefined
): { id: string; cell: Cell }[] {
  const at = new Map(layout.at)
  const moves: { id: string; cell: Cell }[] = []
  const neighbors = neighborsOf(diagram, at)
  const tried = new Set<string>()
  for (;;) {
    const far = farNodes(diagram, at).filter((f) => !tried.has(f.id))
    if (far.length === 0) return moves
    const pick = [...far].sort((a, b) => b.total - a.total || compareStrings(a.id, b.id))[0]
    if (!pick) return moves
    tried.add(pick.id)
    const others = (neighbors.get(pick.id) ?? []).flatMap((o) => {
      const c = at.get(o)
      return c ? [c] : []
    })
    const current: Layout = { ...layout, at: new Map(at) }
    const before = layoutIssues(diagram, current)
    const known = new Set(before.overlaps.map(overlapKey))
    const own = new Set(
      diagram.edges
        .filter((e) => e.from === pick.id || e.to === pick.id)
        .map((e) => `label:${e.id}`)
    )
    const candidates: { cell: Cell; sum: number }[] = []
    for (let r = 0; r + NODE_SPAN <= layout.size[1]; r++) {
      for (let c = 0; c + NODE_SPAN <= layout.size[0]; c++) {
        const cell: Cell = [c, r]
        const ds = others.map((o) => distance(cell, o))
        if (ds.length === 0 || Math.min(...ds) >= FAR_DISTANCE) continue
        candidates.push({ cell, sum: ds.reduce((a, b) => a + b, 0) })
      }
    }
    candidates.sort((a, b) => a.sum - b.sum || a.cell[1] - b.cell[1] || a.cell[0] - b.cell[0])
    const scored: { cell: Cell; score: [number, number, number, number] }[] = []
    // 近い升から、見る数を限る（決まった結果になる）
    for (const { cell, sum } of candidates.slice(0, 80)) {
      const moved = new Map(at)
      moved.set(pick.id, cell)
      const issues = layoutIssues(diagram, { ...layout, at: moved })
      const hit = issues.overlaps.some(
        (p) =>
          !known.has(overlapKey(p)) &&
          (p[0] === pick.id || p[1] === pick.id) &&
          !own.has(p[0] === pick.id ? p[1] : p[0])
      )
      if (hit) continue
      const bad =
        issues.edgeCrossings.length +
        issues.labelCrossings.length +
        issues.symbolCrossings.length +
        issues.nameCrossings.length +
        issues.ownNameCrossings.length
      scored.push({ cell, score: [bad, sum, cell[1], cell[0]] })
    }
    scored.sort((a, b) => (lexLess(a.score, b.score) ? -1 : lexLess(b.score, a.score) ? 1 : 0))
    // 本当に動かせる（動かしたあと、線の文字も置ける）升だけ
    const best = scored.find((s) => tryMove === undefined || tryMove(pick.id, s.cell))
    if (best === undefined) continue
    at.set(pick.id, best.cell)
    moves.push({ id: pick.id, cell: best.cell })
  }
}

/** 記号のある行の間で、記号の無い行が EMPTY_ROWS 行以上続く所（[初めの行, 終わりの行]。上から） */
function emptyRowBands(diagram: Diagram, at: ReadonlyMap<string, Cell>): [number, number][] {
  const used = new Set<number>()
  for (const node of diagram.nodes) {
    const cell = at.get(node.id)
    if (!cell) continue
    for (let r = cell[1]; r < cell[1] + NODE_SPAN; r++) used.add(r)
  }
  if (used.size === 0) return []
  const rows = [...used].sort((a, b) => a - b)
  const bands: [number, number][] = []
  for (let i = 1; i < rows.length; i++) {
    const a = rows[i - 1] ?? 0
    const b = rows[i] ?? 0
    if (b - a - 1 >= EMPTY_ROWS) bands.push([a + 1, b - 1])
  }
  return bands
}

const cellText = (cell: Cell): string => `${String(cell[0])},${String(cell[1])}`

/**
 * 図の警告の全部（SPEC 8.1 節）。今の位置のまま見る。maxWidth が 0 なら、横幅は見ない。
 * 順: 線の文字が矢印を隠す、線の交わり、線が名前を通る、横幅、遠い記号、空いた行
 */
export function diagramWarnings(
  diagram: Diagram,
  layout: Layout,
  maxWidth: number,
  /** 遠い記号の、動かす先の案を、本当に動かせるか確かめる関数（edit.ts の moveTrier）。無ければ、確かめない */
  tryMove?: (id: string, cell: Cell) => boolean
): DiagramWarning[] {
  const issues = layoutIssues(diagram, layout)
  const out: DiagramWarning[] = []
  if (issues.coveredEnds.length > 0) {
    out.push({
      kind: "covered-end",
      items: issues.coveredEnds,
      text: `edge labels hide arrowheads (${issues.coveredEnds.length}): ${issues.coveredEnds.join(", ")}`,
      hint: "hint: move the label along the edge with robustive label <diagram> '<edge id>' <t>"
    })
  }
  const crossings = pairs(
    [...issues.edgeCrossings, ...issues.labelCrossings, ...issues.symbolCrossings],
    "x"
  )
  if (crossings.length > 0) {
    out.push({
      kind: "crossing",
      items: crossings,
      text: `edge crossings (${crossings.length}): ${crossings.join(", ")}`,
      hint: "hint: move symbols with robustive move and edge labels with label; to lay out everything again, update --relayout"
    })
  }
  const names = pairs([...issues.nameCrossings, ...issues.ownNameCrossings], "crosses")
  if (names.length > 0) {
    out.push({
      kind: "name-crossing",
      items: names,
      text: `edges cross names (${names.length}): ${names.join(", ")}`,
      hint: "hint: change the name side with robustive name <diagram> '<symbol id>' above|left|right, or move the symbol with move"
    })
  }
  const width = layout.size[0] * layout.cell[0]
  if (maxWidth > 0 && width > maxWidth) {
    out.push({
      kind: "over-width",
      items: [String(width)],
      text: `diagram width (${width}) exceeds the limit (${maxWidth})`,
      hint: "hint: move symbols to the left with robustive move, or lay out again with update --relayout"
    })
  }
  const far = farNodes(diagram, layout.at)
  if (far.length > 0) {
    const moves = suggestMoves(diagram, layout, tryMove)
    const list = far.map((f) => `${f.id} (${String(f.distance)} from ${f.nearest})`)
    const steps = moves.map(
      (m) => `robustive move <diagram> ${shellQuote(m.id)} ${cellText(m.cell)}`
    )
    out.push({
      kind: "far",
      items: far.map((f) => f.id),
      text: `symbols far from what they connect to (${far.length}): ${list.join(", ")}`,
      hint:
        steps.length > 0
          ? `hint: ${steps.join(", then ")} (free cells near what they connect to); to lay out everything again, update --relayout`
          : "hint: move them near what they connect to with robustive move, or lay out again with update --relayout",
      moves
    })
  }
  const bands = emptyRowBands(diagram, layout.at)
  if (bands.length > 0) {
    const list = bands.map(([a, b]) => `rows ${String(a)}-${String(b)} (${String(b - a + 1)} rows)`)
    out.push({
      kind: "empty-rows",
      items: list,
      text: `runs of rows with no symbols inside the diagram (${bands.length}): ${list.join(", ")}`,
      hint: "hint: move the symbols below up with robustive move (moving far symbols often removes it), or lay out again with update --relayout"
    })
  }
  return out
}
