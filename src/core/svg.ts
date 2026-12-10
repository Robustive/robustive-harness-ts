import {
  ARROW_LENGTH,
  CLIP_RADIUS,
  DEFAULT_EDGE_LABEL_T,
  FONT_SIZE,
  LINE_HEIGHT,
  clipSegment,
  edgeLabelId,
  edgeLabelPlace,
  edgeLabelShape,
  edgeLine,
  nodeLabelAnchor,
  nodeCenter,
  nodeBoxes,
  nodeLabelLines,
  rectsOverlap,
  type EdgeLabelPlace,
  type EdgeLabelShape,
  type Point,
  type Rect
} from "./geometry.js"
import {
  compareStrings,
  type Diagram,
  type DiagramEdge,
  type DiagramNode,
  type Layout
} from "./model.js"

/**
 * 図のファイルの形の版（SPEC 5 節の `format`）。
 * 2: データの行に、図の中身（記号の名前、線）と、図の大きさを持つ（エディタが、ファイルだけから描き直すため。SPEC 9.1 節）
 */
export const FORMAT_VERSION = 2

const FONT_FAMILY =
  "'Hiragino Sans','Hiragino Kaku Gothic ProN','Noto Sans CJK JP','Noto Sans JP','Yu Gothic','Meiryo',sans-serif"
const STROKE = "#222222"
const BASICS_STROKE = "#2e7d32"
/** 誤り（つながらないシーン。SPEC 5.2 節）の色 */
const ERROR_STROKE = "#c62828"
const TEXT_FILL = "#222222"
const BACKGROUND = "#ffffff"
const ARROW_HALF_WIDTH = 4

/** 桁を決めて、数を文にする（0.1 の単位。-0 は 0） */
function num(n: number): string {
  const v = Math.round(n * 10) / 10
  return String(v === 0 ? 0 : v)
}

function escapeXml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
}

/** 1 行の JSON を、`<metadata>` の中に置けるようにする */
function escapeMetadata(json: string): string {
  return json.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
}

/** 複数行の文字（`<tspan>` で行を分ける）。y は 1 行目の上 */
function multilineText(
  lines: readonly string[],
  cx: number,
  top: number,
  attrs: string,
  anchor: "middle" | "start" | "end" = "middle"
): string {
  const spans = lines
    .map(
      (line, i) =>
        `<tspan x="${num(cx)}" y="${num(top + (i + 1) * LINE_HEIGHT - 3)}">${escapeXml(line)}</tspan>`
    )
    .join("")
  return `<text text-anchor="${anchor}"${attrs}>${spans}</text>`
}

function symbolSvg(node: DiagramNode, c: Point): string {
  const stroke = node.error === true ? ERROR_STROKE : STROKE
  const s = `fill="${BACKGROUND}" stroke="${stroke}" stroke-width="1.5"`
  const { x, y } = c
  switch (node.kind) {
    case "missing":
      // 見えない記号（絵なし）
      return ""
    case "actor":
      // 棒人間
      return (
        `<circle cx="${num(x)}" cy="${num(y - 17)}" r="7" ${s}/>` +
        `<path d="M${num(x)} ${num(y - 10)}V${num(y + 6)}M${num(x - 12)} ${num(y - 4)}H${num(x + 12)}` +
        `M${num(x - 10)} ${num(y + 22)}L${num(x)} ${num(y + 6)}L${num(x + 10)} ${num(y + 22)}" fill="none" stroke="${stroke}" stroke-width="1.5"/>`
      )
    case "boundary":
      // 円の左に縦棒と、つなぐ短い横棒
      return (
        `<path d="M${num(x - 22)} ${num(y - 18)}V${num(y + 18)}M${num(x - 22)} ${num(y)}H${num(x - 12)}" fill="none" stroke="${stroke}" stroke-width="1.5"/>` +
        `<circle cx="${num(x + 6)}" cy="${num(y)}" r="18" ${s}/>`
      )
    case "control":
      // 円の上に矢じり
      return (
        `<circle cx="${num(x)}" cy="${num(y)}" r="20" ${s}/>` +
        `<path d="M${num(x + 5)} ${num(y - 26)}L${num(x - 3)} ${num(y - 20)}L${num(x + 5)} ${num(y - 14)}" fill="none" stroke="${stroke}" stroke-width="1.5"/>`
      )
    case "entity":
      // 円の下に横棒
      return (
        `<circle cx="${num(x)}" cy="${num(y)}" r="20" ${s}/>` +
        `<path d="M${num(x - 20)} ${num(y + 20)}H${num(x + 20)}" fill="none" stroke="${stroke}" stroke-width="1.5"/>`
      )
  }
}

function nodeSvg(node: DiagramNode, layout: Layout): string {
  const cell = layout.at.get(node.id)
  // 見えない記号は、絵も名前も描かない（データの行だけ。SPEC 5.2 節）
  if (!cell || node.kind === "missing") return ""
  const cellHeight = layout.cell[1]
  const c = nodeCenter(node, cell, cellHeight)
  const a = nodeLabelAnchor(node, cell, cellHeight)
  const label = multilineText(
    nodeLabelLines(node),
    a.x,
    a.top,
    // 白い縁取り: 名前の上を線が通っても、文字が読めるように
    ` fill="${node.error === true ? ERROR_STROKE : TEXT_FILL}" stroke="${BACKGROUND}" stroke-width="3" stroke-linejoin="round" paint-order="stroke"`,
    a.anchor
  )
  return `<g data-id="${escapeXml(node.id)}" data-kind="${node.kind}">${symbolSvg(node, c)}${label}</g>`
}

/** 線の道: 元の記号の中心から、先の記号の中心へ、まっすぐ（文字のある線も。SPEC 7.1 節） */
export function edgeRoute(edge: DiagramEdge, diagram: Diagram, layout: Layout): Point[] | null {
  const fromNode = diagram.nodes.find((n) => n.id === edge.from)
  const toNode = diagram.nodes.find((n) => n.id === edge.to)
  const fromCell = layout.at.get(edge.from)
  const toCell = layout.at.get(edge.to)
  if (!fromNode || !toNode || !fromCell || !toCell) return null
  const unitHeight = layout.cell[1]
  return edgeLine(
    nodeCenter(fromNode, fromCell, unitHeight),
    nodeCenter(toNode, toCell, unitHeight),
    isPaired(edge, diagram)
  )
}

/** 同じ 2 つの記号を、行きと帰りで結ぶ線か（SPEC 7.1 節） */
function isPaired(edge: DiagramEdge, diagram: Diagram): boolean {
  return (
    edge.from !== edge.to && diagram.edges.some((f) => f.from === edge.to && f.to === edge.from)
  )
}

/** 線の文字の形と、置き場（線の上の割合 t の点）。文字の無い線や、置けない線は null */
export function edgeLabelIn(
  edge: DiagramEdge,
  diagram: Diagram,
  layout: Layout
): { shape: EdgeLabelShape; place: EdgeLabelPlace } | null {
  const shape = edgeLabelShape(edge)
  const fromNode = diagram.nodes.find((n) => n.id === edge.from)
  const toNode = diagram.nodes.find((n) => n.id === edge.to)
  const route = edgeRoute(edge, diagram, layout)
  if (!shape || !fromNode || !toNode || !route) return null
  const [a, b] = route
  if (!a || !b) return null
  const t = layout.t.get(edgeLabelId(edge)) ?? DEFAULT_EDGE_LABEL_T
  const place = edgeLabelPlace(
    shape,
    a,
    CLIP_RADIUS[fromNode.kind],
    b,
    CLIP_RADIUS[toNode.kind],
    t,
    isPaired(edge, diagram)
  )
  return place ? { shape, place } : null
}

/** 線のジャンプの半円の半径（SPEC 7.2 節） */
export const JUMP_RADIUS = 6
/** 半円と、記号の縁、線の文字、矢印の頭、ほかのジャンプとの間に、少なくとも空ける幅 */
const JUMP_CLEARANCE = 3

/** 線の見える区間（記号の縁で切ったもの）と、進む向き */
interface Visible {
  readonly edge: DiagramEdge
  readonly s: Point
  readonly e: Point
  readonly ux: number
  readonly uy: number
  readonly length: number
}

function visibleOf(edge: DiagramEdge, diagram: Diagram, layout: Layout): Visible | null {
  const fromNode = diagram.nodes.find((n) => n.id === edge.from)
  const toNode = diagram.nodes.find((n) => n.id === edge.to)
  const route = edgeRoute(edge, diagram, layout)
  if (!fromNode || !toNode || !route) return null
  const [a, b] = route
  if (!a || !b) return null
  const seg = clipSegment(a, b, CLIP_RADIUS[fromNode.kind], CLIP_RADIUS[toNode.kind])
  if (!seg) return null
  const { s, e } = seg
  const length = Math.hypot(e.x - s.x, e.y - s.y)
  return { edge, s, e, ux: (e.x - s.x) / length, uy: (e.y - s.y) / length, length }
}

/** 2 つの区間が交わる点の、p の上の距離（端を除く。交わらなければ null） */
function crossingAt(p: Visible, q: Visible): number | null {
  const rx = p.e.x - p.s.x
  const ry = p.e.y - p.s.y
  const sx = q.e.x - q.s.x
  const sy = q.e.y - q.s.y
  const den = rx * sy - ry * sx
  if (den === 0) return null
  const qx = q.s.x - p.s.x
  const qy = q.s.y - p.s.y
  const t = (qx * sy - qy * sx) / den
  const u = (qx * ry - qy * rx) / den
  if (t <= 0 || t >= 1 || u <= 0 || u >= 1) return null
  return t * p.length
}

/**
 * 線のジャンプ（SPEC 7.2 節）: 線の id から、半円を置く所（見える区間の、元の側からの距離。近い順）。
 * 交わる 2 本のうち、基本コースでない方が飛び越える（同じなら、線の id が後の方）。
 * 交わる点が、記号の縁、線の文字、矢印の頭、ほかのジャンプに近すぎるときは、出さない。
 * 位置から、毎回、計算する（データの行には持たない）
 */
export function edgeJumps(diagram: Diagram, layout: Layout): Map<string, number[]> {
  const edges = [...diagram.edges].sort((x, y) => compareStrings(x.id, y.id))
  const lines: Visible[] = []
  for (const edge of edges) {
    const v = visibleOf(edge, diagram, layout)
    if (v) lines.push(v)
  }
  const labels: Rect[] = []
  for (const edge of edges) {
    const label = edgeLabelIn(edge, diagram, layout)
    if (label) labels.push(label.place.rect)
  }
  const symbols: Rect[] = []
  for (const node of diagram.nodes) {
    const at = layout.at.get(node.id)
    if (at) symbols.push(nodeBoxes(node, at, layout.cell[1]).symbol)
  }
  /** 線 v の、元の側から d の所が、端（矢印の頭を含む）から十分に離れているか */
  const awayFromEnds = (v: Visible, d: number): boolean => {
    const head = v.edge.arrow ? ARROW_LENGTH : 0
    return d >= JUMP_RADIUS + JUMP_CLEARANCE && v.length - d >= JUMP_RADIUS + JUMP_CLEARANCE + head
  }
  const placed: Point[] = []
  const out = new Map<string, number[]>()
  const reach = JUMP_RADIUS + JUMP_CLEARANCE
  for (let i = 0; i < lines.length; i++) {
    for (let j = i + 1; j < lines.length; j++) {
      const p = lines[i]
      const q = lines[j]
      if (!p || !q) continue
      // 基本コースでない方。同じなら、id が後の方（j）
      const [jumper, other] =
        p.edge.basics === q.edge.basics ? [q, p] : p.edge.basics ? [q, p] : [p, q]
      const d = crossingAt(jumper, other)
      const d2 = crossingAt(other, jumper)
      if (d === null || d2 === null) continue
      if (!awayFromEnds(jumper, d) || !awayFromEnds(other, d2)) continue
      const at = { x: jumper.s.x + jumper.ux * d, y: jumper.s.y + jumper.uy * d }
      const box = { x: at.x - reach, y: at.y - reach, w: reach * 2, h: reach * 2 }
      if (labels.some((r) => rectsOverlap(box, r))) continue
      if (symbols.some((r) => rectsOverlap(box, r))) continue
      if (placed.some((c) => Math.hypot(c.x - at.x, c.y - at.y) < reach * 2)) continue
      placed.push(at)
      out.set(
        jumper.edge.id,
        [...(out.get(jumper.edge.id) ?? []), d].sort((x, y) => x - y)
      )
    }
  }
  return out
}

function edgeSvg(
  edge: DiagramEdge,
  diagram: Diagram,
  layout: Layout,
  jumps: readonly number[]
): string {
  const fromNode = diagram.nodes.find((n) => n.id === edge.from)
  const toNode = diagram.nodes.find((n) => n.id === edge.to)
  const route = edgeRoute(edge, diagram, layout)
  if (!fromNode || !toNode || !route) return ""
  const [a, b] = route
  if (!a || !b) return ""
  // 記号の縁で切る
  const seg = clipSegment(a, b, CLIP_RADIUS[fromNode.kind], CLIP_RADIUS[toNode.kind])
  if (!seg) return ""
  const { s, e } = seg
  const len = Math.hypot(b.x - a.x, b.y - a.y)
  const ux = (b.x - a.x) / len
  const uy = (b.y - a.y) / len
  const color = edge.error === true ? ERROR_STROKE : edge.basics ? BASICS_STROKE : STROKE
  let out = `<g data-id="${escapeXml(edge.id)}" data-kind="edge"${edge.basics ? ` data-course="basics"` : ""}>`
  if (jumps.length === 0) {
    out += `<line x1="${num(s.x)}" y1="${num(s.y)}" x2="${num(e.x)}" y2="${num(e.y)}" stroke="${color}" stroke-width="1.5"/>`
  } else {
    // 線と、交わる所の半円（進む向きの左へふくらむ）を、1 本の path で
    const vx = (e.x - s.x) / Math.hypot(e.x - s.x, e.y - s.y)
    const vy = (e.y - s.y) / Math.hypot(e.x - s.x, e.y - s.y)
    let d = `M${num(s.x)} ${num(s.y)}`
    for (const at of jumps) {
      const x1 = s.x + vx * (at - JUMP_RADIUS)
      const y1 = s.y + vy * (at - JUMP_RADIUS)
      const x2 = s.x + vx * (at + JUMP_RADIUS)
      const y2 = s.y + vy * (at + JUMP_RADIUS)
      d += `L${num(x1)} ${num(y1)}A${JUMP_RADIUS} ${JUMP_RADIUS} 0 0 1 ${num(x2)} ${num(y2)}`
    }
    d += `L${num(e.x)} ${num(e.y)}`
    out += `<path d="${d}" fill="none" stroke="${color}" stroke-width="1.5"/>`
  }
  const label = edgeLabelIn(edge, diagram, layout)
  if (label) {
    // 線の上の 1 点に、白い下地を敷いて置く
    const { rect } = label.place
    out += `<rect x="${num(rect.x)}" y="${num(rect.y)}" width="${num(rect.w)}" height="${num(rect.h)}" fill="${BACKGROUND}"/>`
    out += multilineText(label.shape.lines, rect.x + rect.w / 2, rect.y + 1, ` fill="${color}"`)
  }
  // 矢印は、線の文字の下地に隠れないよう、最後に描く
  if (edge.arrow) {
    const bx = e.x - ux * ARROW_LENGTH
    const by = e.y - uy * ARROW_LENGTH
    const px = -uy * ARROW_HALF_WIDTH
    const py = ux * ARROW_HALF_WIDTH
    out += `<path d="M${num(e.x)} ${num(e.y)}L${num(bx + px)} ${num(by + py)}L${num(bx - px)} ${num(by - py)}Z" fill="${color}"/>`
  }
  return out + "</g>"
}

/**
 * 図を、SVG の文にする（SPEC 5 節、7 節）。頭の `<metadata>` に、1 要素 1 行、id の順のデータ。
 * 絵は、線ごと、記号ごとに 1 行、id の順。同じ図と位置からは、同じ文になる（D-5）。
 */
export function renderSvg(diagram: Diagram, layout: Layout, start: string | null = null): string {
  const [cellW, cellH] = layout.cell
  const width = layout.size[0] * cellW
  const height = layout.size[1] * cellH
  const lines: string[] = []
  lines.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="${FONT_FAMILY}" font-size="${FONT_SIZE}">`
  )
  lines.push(`  <metadata id="robustive-d">`)
  lines.push(
    escapeMetadata(
      JSON.stringify({
        format: FORMAT_VERSION,
        usecase: diagram.usecase,
        // 操作ごとに分けた図の、始まりのシーン（SPEC 5.1 節）
        ...(start === null ? {} : { start }),
        cell: [cellW, cellH],
        size: [layout.size[0], layout.size[1]]
      })
    )
  )
  // 記号と線の文字の行を、id の順で
  const rows: { id: string; json: string }[] = []
  for (const node of diagram.nodes) {
    const at = layout.at.get(node.id)
    if (!at) continue
    // 名前が記号の上のときだけ、"name":"above" を持つ（SPEC 6.6 節）
    const row = {
      id: node.id,
      kind: node.kind,
      at: [at[0], at[1]],
      label: node.label,
      ...(node.error === true ? { error: true } : {}),
      ...(node.for === undefined ? {} : { for: node.for }),
      ...(node.labelAbove === true
        ? { name: "above" }
        : node.labelSide !== undefined
          ? { name: node.labelSide }
          : {})
    }
    rows.push({ id: node.id, json: JSON.stringify(row) })
  }
  // 線（エンティティへの線は、エンティティの for から分かるので、持たない）
  const kindOf = new Map(diagram.nodes.map((n) => [n.id, n.kind]))
  for (const edge of diagram.edges) {
    if (kindOf.get(edge.to) === "entity") continue
    const row = {
      id: edge.id,
      kind: "edge",
      from: edge.from,
      to: edge.to,
      ...(edge.basics ? { basics: true } : {}),
      ...(edge.error === true ? { error: true } : {}),
      ...(edge.labels.length > 0 ? { labels: edge.labels } : {})
    }
    rows.push({ id: edge.id, json: JSON.stringify(row) })
  }
  for (const edge of diagram.edges) {
    const id = edgeLabelId(edge)
    const t = layout.t.get(id)
    if (t === undefined || edge.labels.length === 0) continue
    // t は、小数 2 桁（SPEC 7.1 節）
    rows.push({ id, json: JSON.stringify({ id, kind: "label", t: Math.round(t * 100) / 100 }) })
  }
  rows.sort((a, b) => compareStrings(a.id, b.id))
  for (const row of rows) lines.push(escapeMetadata(row.json))
  lines.push(`  </metadata>`)
  lines.push(`  <title>${escapeXml(diagram.usecase)}</title>`)
  lines.push(`  <rect width="${width}" height="${height}" fill="${BACKGROUND}"/>`)
  const jumps = edgeJumps(diagram, layout)
  for (const edge of diagram.edges) {
    const svg = edgeSvg(edge, diagram, layout, jumps.get(edge.id) ?? [])
    if (svg !== "") lines.push(`  ${svg}`)
  }
  for (const node of diagram.nodes) {
    const svg = nodeSvg(node, layout)
    if (svg !== "") lines.push(`  ${svg}`)
  }
  lines.push(`</svg>`)
  return lines.join("\n") + "\n"
}
