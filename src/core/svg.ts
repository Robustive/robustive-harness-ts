import {
  CLIP_RADIUS,
  EDGE_LABEL_MAX_WIDTH,
  FONT_SIZE,
  LINE_HEIGHT,
  nodeBoxes,
  nodeLabelLines,
  rectsOverlap,
  labelTop,
  nodeCenter,
  type Point,
  type Rect
} from "./geometry.js"
import type { Diagram, DiagramEdge, DiagramNode, Layout } from "./model.js"
import { textWidth, wrapText } from "./text.js"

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

/** 線の文字を置く所の候補（線の上の割合）。中ほどから順に、少しずつ離れる */
const LABEL_POSITIONS = [0.5, 0.4, 0.6, 0.3, 0.7, 0.2, 0.8]

interface LabelSpace {
  /** 記号の絵と名前の範囲 */
  readonly nodes: readonly Rect[]
  /** すでに置いた、線の文字の範囲（置くたびに足す） */
  readonly placed: Rect[]
}

function edgeSvg(edge: DiagramEdge, diagram: Diagram, layout: Layout, space: LabelSpace): string {
  const fromNode = diagram.nodes.find((n) => n.id === edge.from)
  const toNode = diagram.nodes.find((n) => n.id === edge.to)
  const fromCell = layout.at.get(edge.from)
  const toCell = layout.at.get(edge.to)
  if (!fromNode || !toNode || !fromCell || !toCell) return ""
  const cellHeight = layout.cell[1]
  const a = nodeCenter(fromNode, fromCell, cellHeight)
  const b = nodeCenter(toNode, toCell, cellHeight)
  const dx = b.x - a.x
  const dy = b.y - a.y
  const len = Math.hypot(dx, dy)
  const ra = CLIP_RADIUS[fromNode.kind]
  const rb = CLIP_RADIUS[toNode.kind]
  if (len <= ra + rb) return ""
  const ux = dx / len
  const uy = dy / len
  // 記号の縁で切る
  const sx = a.x + ux * ra
  const sy = a.y + uy * ra
  const ex = b.x - ux * rb
  const ey = b.y - uy * rb
  const color = edge.basics ? BASICS_STROKE : STROKE
  let out = `<g data-id="${escapeXml(edge.id)}" data-kind="edge"${edge.basics ? ` data-course="basics"` : ""}>`
  out += `<line x1="${num(sx)}" y1="${num(sy)}" x2="${num(ex)}" y2="${num(ey)}" stroke="${color}" stroke-width="1.5"/>`
  const lines = edge.labels.flatMap((l) => wrapText(l, EDGE_LABEL_MAX_WIDTH, FONT_SIZE))
  if (lines.length > 0) {
    // 線の中ほどに、白い下地を敷いて置く。記号、名前、ほかの線の文字に重なるなら、線に沿って少しずらす
    let w = 0
    for (const line of lines) w = Math.max(w, textWidth(line, FONT_SIZE))
    const h = lines.length * LINE_HEIGHT
    let best: { rect: Rect; hits: number } = { rect: { x: 0, y: 0, w: 0, h: 0 }, hits: Infinity }
    for (const t of LABEL_POSITIONS) {
      const cx = sx + (ex - sx) * t
      const cy = sy + (ey - sy) * t
      const rect: Rect = { x: cx - w / 2 - 3, y: cy - h / 2 - 1, w: w + 6, h: h + 2 }
      let hits = 0
      for (const r of space.nodes) if (rectsOverlap(rect, r)) hits++
      for (const r of space.placed) if (rectsOverlap(rect, r)) hits++
      if (hits < best.hits) best = { rect, hits }
      if (hits === 0) break
    }
    const { rect } = best
    space.placed.push(rect)
    const mx = rect.x + rect.w / 2
    const top = rect.y + 1
    out += `<rect x="${num(rect.x)}" y="${num(rect.y)}" width="${num(rect.w)}" height="${num(rect.h)}" fill="${BACKGROUND}"/>`
    out += multilineText(lines, mx, top, ` fill="${color}"`)
  }
  // 矢印は、線の文字の下地に隠れないよう、最後に描く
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
  for (const node of diagram.nodes) {
    const at = layout.at.get(node.id)
    if (!at) continue
    const row =
      node.for === undefined
        ? { id: node.id, kind: node.kind, at: [at[0], at[1]] }
        : { id: node.id, kind: node.kind, at: [at[0], at[1]], for: node.for }
    lines.push(escapeMetadata(JSON.stringify(row)))
  }
  lines.push(`  </metadata>`)
  lines.push(`  <title>${escapeXml(diagram.usecase)}</title>`)
  lines.push(`  <rect width="${width}" height="${height}" fill="${BACKGROUND}"/>`)
  const nodeRects: Rect[] = []
  for (const node of diagram.nodes) {
    const at = layout.at.get(node.id)
    if (!at) continue
    const box = nodeBoxes(node, at, cellH)
    nodeRects.push(box.symbol, box.label)
  }
  const space: LabelSpace = { nodes: nodeRects, placed: [] }
  for (const edge of diagram.edges) {
    const svg = edgeSvg(edge, diagram, layout, space)
    if (svg !== "") lines.push(`  ${svg}`)
  }
  for (const node of diagram.nodes) {
    const svg = nodeSvg(node, layout)
    if (svg !== "") lines.push(`  ${svg}`)
  }
  lines.push(`</svg>`)
  return lines.join("\n") + "\n"
}
