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
  labelTop,
  nodeCenter,
  nodeLabelLines,
  type EdgeLabelPlace,
  type EdgeLabelShape,
  type Point
} from "./geometry.js"
import {
  compareStrings,
  type Diagram,
  type DiagramEdge,
  type DiagramNode,
  type Layout
} from "./model.js"

/** 図のファイルの形の版（SPEC 5 節の `format`） */
export const FORMAT_VERSION = 1

const FONT_FAMILY =
  "'Hiragino Sans','Hiragino Kaku Gothic ProN','Noto Sans CJK JP','Noto Sans JP','Yu Gothic','Meiryo',sans-serif"
const STROKE = "#222222"
const BASICS_STROKE = "#2e7d32"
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
function multilineText(lines: readonly string[], cx: number, top: number, attrs: string): string {
  const spans = lines
    .map(
      (line, i) =>
        `<tspan x="${num(cx)}" y="${num(top + (i + 1) * LINE_HEIGHT - 3)}">${escapeXml(line)}</tspan>`
    )
    .join("")
  return `<text text-anchor="middle"${attrs}>${spans}</text>`
}

function symbolSvg(node: DiagramNode, c: Point): string {
  const s = `fill="${BACKGROUND}" stroke="${STROKE}" stroke-width="1.5"`
  const { x, y } = c
  switch (node.kind) {
    case "actor":
      // 棒人間
      return (
        `<circle cx="${num(x)}" cy="${num(y - 17)}" r="7" ${s}/>` +
        `<path d="M${num(x)} ${num(y - 10)}V${num(y + 6)}M${num(x - 12)} ${num(y - 4)}H${num(x + 12)}` +
        `M${num(x - 10)} ${num(y + 22)}L${num(x)} ${num(y + 6)}L${num(x + 10)} ${num(y + 22)}" fill="none" stroke="${STROKE}" stroke-width="1.5"/>`
      )
    case "boundary":
      // 円の左に縦棒と、つなぐ短い横棒
      return (
        `<path d="M${num(x - 22)} ${num(y - 18)}V${num(y + 18)}M${num(x - 22)} ${num(y)}H${num(x - 12)}" fill="none" stroke="${STROKE}" stroke-width="1.5"/>` +
        `<circle cx="${num(x + 6)}" cy="${num(y)}" r="18" ${s}/>`
      )
    case "control":
      // 円の上に矢じり
      return (
        `<circle cx="${num(x)}" cy="${num(y)}" r="20" ${s}/>` +
        `<path d="M${num(x + 5)} ${num(y - 26)}L${num(x - 3)} ${num(y - 20)}L${num(x + 5)} ${num(y - 14)}" fill="none" stroke="${STROKE}" stroke-width="1.5"/>`
      )
    case "entity":
      // 円の下に横棒
      return (
        `<circle cx="${num(x)}" cy="${num(y)}" r="20" ${s}/>` +
        `<path d="M${num(x - 20)} ${num(y + 20)}H${num(x + 20)}" fill="none" stroke="${STROKE}" stroke-width="1.5"/>`
      )
  }
}

function nodeSvg(node: DiagramNode, layout: Layout): string {
  const cell = layout.at.get(node.id)
  if (!cell) return ""
  const cellHeight = layout.cell[1]
  const c = nodeCenter(node, cell, cellHeight)
  const label = multilineText(
    nodeLabelLines(node),
    c.x,
    cell[1] * cellHeight + labelTop(node),
    // 白い縁取り: 名前の上を線が通っても、文字が読めるように
    ` fill="${TEXT_FILL}" stroke="${BACKGROUND}" stroke-width="3" stroke-linejoin="round" paint-order="stroke"`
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

function edgeSvg(edge: DiagramEdge, diagram: Diagram, layout: Layout): string {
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
  const color = edge.basics ? BASICS_STROKE : STROKE
  let out = `<g data-id="${escapeXml(edge.id)}" data-kind="edge"${edge.basics ? ` data-course="basics"` : ""}>`
  out += `<line x1="${num(s.x)}" y1="${num(s.y)}" x2="${num(e.x)}" y2="${num(e.y)}" stroke="${color}" stroke-width="1.5"/>`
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
export function renderSvg(diagram: Diagram, layout: Layout): string {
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
      JSON.stringify({ format: FORMAT_VERSION, usecase: diagram.usecase, cell: [cellW, cellH] })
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
      ...(node.for === undefined ? {} : { for: node.for }),
      ...(node.labelAbove === true ? { name: "above" } : {})
    }
    rows.push({ id: node.id, json: JSON.stringify(row) })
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
  for (const edge of diagram.edges) {
    const svg = edgeSvg(edge, diagram, layout)
    if (svg !== "") lines.push(`  ${svg}`)
  }
  for (const node of diagram.nodes) {
    const svg = nodeSvg(node, layout)
    if (svg !== "") lines.push(`  ${svg}`)
  }
  lines.push(`</svg>`)
  return lines.join("\n") + "\n"
}
