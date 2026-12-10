import {
  CLIP_RADIUS,
  FONT_SIZE,
  LINE_HEIGHT,
  edgeLabelCenter,
  edgeLabelId,
  edgeLabelShape,
  edgeLabelRect,
  labelTop,
  nodeCenter,
  nodeLabelLines,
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
const ARROW_LENGTH = 9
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

/** 線の道: 元の記号の中心、（文字があれば）文字の升の中心、先の記号の中心（SPEC 7.1 節） */
export function edgeRoute(edge: DiagramEdge, diagram: Diagram, layout: Layout): Point[] | null {
  const fromNode = diagram.nodes.find((n) => n.id === edge.from)
  const toNode = diagram.nodes.find((n) => n.id === edge.to)
  const fromCell = layout.at.get(edge.from)
  const toCell = layout.at.get(edge.to)
  if (!fromNode || !toNode || !fromCell || !toCell) return null
  const unitHeight = layout.cell[1]
  const a = nodeCenter(fromNode, fromCell, unitHeight)
  const b = nodeCenter(toNode, toCell, unitHeight)
  const shape = edgeLabelShape(edge, unitHeight)
  const labelCell = layout.at.get(edgeLabelId(edge))
  if (!shape || !labelCell) return [a, b]
  return [a, edgeLabelCenter(shape, labelCell, unitHeight), b]
}

function edgeSvg(edge: DiagramEdge, diagram: Diagram, layout: Layout): string {
  const fromNode = diagram.nodes.find((n) => n.id === edge.from)
  const toNode = diagram.nodes.find((n) => n.id === edge.to)
  const route = edgeRoute(edge, diagram, layout)
  if (!fromNode || !toNode || !route) return ""
  const a = route[0]
  const b = route[route.length - 1]
  const first = route[1]
  const last = route[route.length - 2]
  if (!a || !b || !first || !last) return ""
  const ra = CLIP_RADIUS[fromNode.kind]
  const rb = CLIP_RADIUS[toNode.kind]
  // 記号の縁で切る（文字の所で折れる線は、それぞれの区間の向きで）
  const len1 = Math.hypot(first.x - a.x, first.y - a.y)
  const len2 = Math.hypot(b.x - last.x, b.y - last.y)
  if (route.length === 2 ? len1 <= ra + rb : len1 <= ra || len2 <= rb) return ""
  const u1x = (first.x - a.x) / len1
  const u1y = (first.y - a.y) / len1
  const ux = (b.x - last.x) / len2
  const uy = (b.y - last.y) / len2
  const sx = a.x + u1x * ra
  const sy = a.y + u1y * ra
  const ex = b.x - ux * rb
  const ey = b.y - uy * rb
  const color = edge.basics ? BASICS_STROKE : STROKE
  let out = `<g data-id="${escapeXml(edge.id)}" data-kind="edge"${edge.basics ? ` data-course="basics"` : ""}>`
  const shape = edgeLabelShape(edge, layout.cell[1])
  const labelCell = layout.at.get(edgeLabelId(edge))
  if (route.length === 3 && labelCell && shape) {
    out += `<path d="M${num(sx)} ${num(sy)}L${num(first.x)} ${num(first.y)}L${num(ex)} ${num(ey)}" fill="none" stroke="${color}" stroke-width="1.5"/>`
    // 文字の升の中ほどに、白い下地を敷いて置く
    const rect = edgeLabelRect(shape, labelCell, layout.cell[1])
    out += `<rect x="${num(rect.x)}" y="${num(rect.y)}" width="${num(rect.w)}" height="${num(rect.h)}" fill="${BACKGROUND}"/>`
    out += multilineText(shape.lines, rect.x + rect.w / 2, rect.y + 1, ` fill="${color}"`)
  } else {
    out += `<line x1="${num(sx)}" y1="${num(sy)}" x2="${num(ex)}" y2="${num(ey)}" stroke="${color}" stroke-width="1.5"/>`
  }
  // 矢印は、先の記号の側の区間に。線の文字の下地に隠れないよう、最後に描く
  if (edge.arrow) {
    const bx = ex - ux * ARROW_LENGTH
    const by = ey - uy * ARROW_LENGTH
    const px = -uy * ARROW_HALF_WIDTH
    const py = ux * ARROW_HALF_WIDTH
    out += `<path d="M${num(ex)} ${num(ey)}L${num(bx + px)} ${num(by + py)}L${num(bx - px)} ${num(by - py)}Z" fill="${color}"/>`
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
    const at = layout.at.get(id)
    if (!at || edge.labels.length === 0) continue
    rows.push({ id, json: JSON.stringify({ id, kind: "label", at: [at[0], at[1]] }) })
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
