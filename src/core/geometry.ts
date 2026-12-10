import type { Cell, DiagramEdge, DiagramNode, NodeKind } from "./model.js"
import { textWidth, wrapText, wrapTextDetail } from "./text.js"

/** 細かい升の幅（SPEC 6.1 節） */
export const UNIT_WIDTH = 64
/** 細かい升の高さの初めの値。名前の行が記号の升に収まらなければ、図の全体で増やす */
export const BASE_UNIT_HEIGHT = 60
/** 記号が占める、細かい升の数（横、縦） */
export const NODE_SPAN = 2
/** 線の文字が占める、細かい升の横の数の上限（短い文字は、1 つ。縦は、行の数で決まる） */
export const EDGE_LABEL_SPAN = 2
/**
 * 線の文字を、横 1 升に収める条件: 1 升の幅で折り返した行の数が、これ以下で、
 * 語の途中で切らず、2 升の幅で折り返した行の数より 1 つまでしか増えないとき（0 なら、いつも 2 升）
 */
const ONE_COLUMN_MAX_LINES = 2
/** 記号の升の幅 */
export const NODE_WIDTH = UNIT_WIDTH * NODE_SPAN
export const FONT_SIZE = 12
export const LINE_HEIGHT = 16
/** 記号の升の上から、記号の中心まで */
export const SYMBOL_CENTER_Y = 36
/** 記号の升の上から、名前の文字の 1 行目の上まで */
export const LABEL_TOP = 64
/** 名前の文字の、升の左右の余白 */
export const LABEL_PADDING_X = 4
/** 名前の文字の下の余白 */
export const LABEL_PADDING_BOTTOM = 8
/** 名前の文字を折り返す幅 */
export const LABEL_MAX_WIDTH = NODE_WIDTH - LABEL_PADDING_X * 2
/** 線の文字の下地の、文字の左右の余白 */
const EDGE_LABEL_PAD_X = 3
/** 線の文字の、升の左右の余白（下地を含めて、升に収まる） */
const EDGE_LABEL_MARGIN_X = 6
/** 線の文字の、升の上下の余白の合計 */
const EDGE_LABEL_PADDING_Y = 8

/** 横 cols 升の線の文字を、折り返す幅 */
export function edgeLabelMaxWidth(cols: number): number {
  return UNIT_WIDTH * cols - EDGE_LABEL_MARGIN_X * 2
}

/** 線を切る、記号の中心からの距離（記号の縁） */
export const CLIP_RADIUS: Readonly<Record<NodeKind, number>> = {
  actor: 24,
  boundary: 26,
  control: 22,
  entity: 22
}

export function nodeLabelLines(node: DiagramNode): string[] {
  return wrapText(node.label, LABEL_MAX_WIDTH, FONT_SIZE)
}

/** すべての名前（行の数 lines まで）が、記号の升（縦 2 つ）に収まる、細かい升の高さ */
export function unitHeightFor(lines: number): number {
  const need = LABEL_TOP + lines * LINE_HEIGHT + LABEL_PADDING_BOTTOM
  return Math.max(BASE_UNIT_HEIGHT, Math.ceil(need / NODE_SPAN))
}

/** 線の文字の id（SPEC 7.1 節） */
export function edgeLabelId(edge: DiagramEdge): string {
  return `label:${edge.id}`
}

/** 線の文字の形: 行（1 本にまとめた線は、文字ごとに行を分ける）と、占める升の数 */
export interface EdgeLabelShape {
  readonly lines: readonly string[]
  readonly cols: number
  readonly rows: number
}

/**
 * 線の文字が占める、細かい升の縦の数。線の通る点（文字の縦の中心）を、記号の中心と同じ高さ
 * （升の上から SYMBOL_CENTER_Y）に置けるだけの高さを取る（基本コースの線が、斜めにならないように）。
 * 文字の半分が SYMBOL_CENTER_Y より高いときは、文字の高さだけ
 */
export function edgeLabelRows(lines: number, unitHeight: number): number {
  const text = lines * LINE_HEIGHT + EDGE_LABEL_PADDING_Y
  const need = text / 2 <= SYMBOL_CENTER_Y ? SYMBOL_CENTER_Y + text / 2 : text
  return Math.max(1, Math.ceil(need / unitHeight))
}

/** 線の文字の形。文字の無い線は null */
export function edgeLabelShape(edge: DiagramEdge, unitHeight: number): EdgeLabelShape | null {
  if (edge.labels.length === 0) return null
  const wrap = (cols: number): { lines: string[]; brokeWord: boolean } => {
    const parts = edge.labels.map((l) => wrapTextDetail(l, edgeLabelMaxWidth(cols), FONT_SIZE))
    return {
      lines: parts.flatMap((p) => p.lines),
      brokeWord: parts.some((p) => p.brokeWord)
    }
  }
  const wide = wrap(EDGE_LABEL_SPAN)
  const narrow = wrap(1)
  const one =
    narrow.lines.length <= ONE_COLUMN_MAX_LINES &&
    !narrow.brokeWord &&
    narrow.lines.length <= wide.lines.length + 1
  const lines = one ? narrow.lines : wide.lines
  const cols = one ? 1 : EDGE_LABEL_SPAN
  return { lines, cols, rows: edgeLabelRows(lines.length, unitHeight) }
}

export interface Point {
  readonly x: number
  readonly y: number
}

export interface Rect {
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
}

/** 占める升（左上の細かい升から、横 cols、縦 rows）の範囲 */
export function blockRect(cell: Cell, cols: number, rows: number, unitHeight: number): Rect {
  return {
    x: cell[0] * UNIT_WIDTH,
    y: cell[1] * unitHeight,
    w: cols * UNIT_WIDTH,
    h: rows * unitHeight
  }
}

export function rectCenter(r: Rect): Point {
  return { x: r.x + r.w / 2, y: r.y + r.h / 2 }
}

/**
 * 線の文字の升の、線が通る点（文字の中心）。横は升の中ほど。縦は、升に収まる範囲で、記号の中心と同じ高さ
 * （記号の升と同じ行の文字なら、横の線がまっすぐになる）
 */
export function edgeLabelCenter(shape: EdgeLabelShape, cell: Cell, unitHeight: number): Point {
  const block = blockRect(cell, shape.cols, shape.rows, unitHeight)
  const half = (shape.lines.length * LINE_HEIGHT + EDGE_LABEL_PADDING_Y) / 2
  const y = Math.max(half, Math.min(SYMBOL_CENTER_Y, block.h - half))
  return { x: block.x + block.w / 2, y: block.y + y }
}

/** 線の文字の、白い下地の範囲（升の中に収まる）。線が通ると読みにくい所 */
export function edgeLabelRect(shape: EdgeLabelShape, cell: Cell, unitHeight: number): Rect {
  const c = edgeLabelCenter(shape, cell, unitHeight)
  let w = 0
  for (const line of shape.lines) w = Math.max(w, textWidth(line, FONT_SIZE))
  w += EDGE_LABEL_PAD_X * 2
  const h = shape.lines.length * LINE_HEIGHT + 2
  return { x: c.x - w / 2, y: c.y - h / 2, w, h }
}

/** 記号の升の、記号の中心（名前を下に出すとき） */
export function symbolCenter(cell: Cell, unitHeight: number): Point {
  return { x: cell[0] * UNIT_WIDTH + NODE_WIDTH / 2, y: cell[1] * unitHeight + SYMBOL_CENTER_Y }
}

/** 名前を記号の上に出すとき: 升の上から、名前の 1 行目の上まで */
export const LABEL_ABOVE_TOP = 6
/** 名前を記号の上に出すとき: 名前の下から、記号の絵の上まで */
const LABEL_ABOVE_GAP = 4

/** 升の上から、名前の 1 行目の上まで（名前の位置による） */
export function labelTop(node: DiagramNode): number {
  return node.labelAbove === true ? LABEL_ABOVE_TOP : LABEL_TOP
}

/**
 * 記号の中心。名前を上に出す記号は、名前の行の分だけ、記号を下げる（記号の升の中に収まる。
 * 升の高さは、名前が下にあるときの高さ LABEL_TOP + 行 × LINE_HEIGHT + 余白 以上なので、足りる）
 */
export function nodeCenter(node: DiagramNode, cell: Cell, unitHeight: number): Point {
  if (node.labelAbove !== true) return symbolCenter(cell, unitHeight)
  const lines = nodeLabelLines(node).length
  return {
    x: cell[0] * UNIT_WIDTH + NODE_WIDTH / 2,
    y: cell[1] * unitHeight + LABEL_ABOVE_TOP + lines * LINE_HEIGHT + LABEL_ABOVE_GAP + SYMBOL_HALF
  }
}

/** 記号の絵の半分の大きさ（四角で見積もる） */
export const SYMBOL_HALF = 24

export interface NodeBoxes {
  /** 記号の絵 */
  readonly symbol: Rect
  /** 名前の文字 */
  readonly label: Rect
}

/** 升に置いた記号の、絵と名前の文字の範囲。線が通ると読みにくい所 */
export function nodeBoxes(node: DiagramNode, cell: Cell, unitHeight: number): NodeBoxes {
  const c = nodeCenter(node, cell, unitHeight)
  const lines = nodeLabelLines(node)
  let w = 0
  for (const line of lines) w = Math.max(w, textWidth(line, FONT_SIZE))
  const pad = 2
  return {
    symbol: { x: c.x - SYMBOL_HALF, y: c.y - SYMBOL_HALF, w: SYMBOL_HALF * 2, h: SYMBOL_HALF * 2 },
    label: {
      x: c.x - w / 2 - pad,
      y: cell[1] * unitHeight + labelTop(node) - pad,
      w: w + pad * 2,
      h: lines.length * LINE_HEIGHT + pad * 2
    }
  }
}

/** 線分が、四角に掛かるか（Liang–Barsky） */
export function segmentHitsRect(a: Point, b: Point, r: Rect): boolean {
  const dx = b.x - a.x
  const dy = b.y - a.y
  let t0 = 0
  let t1 = 1
  const clip = (p: number, q: number): boolean => {
    if (p === 0) return q >= 0
    const t = q / p
    if (p < 0) {
      if (t > t1) return false
      if (t > t0) t0 = t
    } else {
      if (t < t0) return false
      if (t < t1) t1 = t
    }
    return true
  }
  return (
    clip(-dx, a.x - r.x) &&
    clip(dx, r.x + r.w - a.x) &&
    clip(-dy, a.y - r.y) &&
    clip(dy, r.y + r.h - a.y) &&
    t0 <= t1
  )
}

/** 折れ線（点の並び）が、四角に掛かるか */
export function pathHitsRect(points: readonly Point[], r: Rect): boolean {
  for (let i = 0; i + 1 < points.length; i++) {
    const a = points[i]
    const b = points[i + 1]
    if (a && b && segmentHitsRect(a, b, r)) return true
  }
  return false
}

/** 2 つの四角が重なるか（辺が接するだけなら、重ならない） */
export function rectsOverlap(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
}

/** 線分 a-b と c-d が、端以外の所で交わるか */
export function segmentsCross(a: Point, b: Point, c: Point, d: Point): boolean {
  const cross = (p: Point, q: Point, r: Point): number =>
    (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x)
  const d1 = cross(c, d, a)
  const d2 = cross(c, d, b)
  const d3 = cross(a, b, c)
  const d4 = cross(a, b, d)
  return d1 * d2 < 0 && d3 * d4 < 0
}

/** 2 つの折れ線が、端以外の所で交わるか */
export function pathsCross(p: readonly Point[], q: readonly Point[]): boolean {
  for (let i = 0; i + 1 < p.length; i++) {
    for (let j = 0; j + 1 < q.length; j++) {
      const a = p[i]
      const b = p[i + 1]
      const c = q[j]
      const d = q[j + 1]
      if (a && b && c && d && segmentsCross(a, b, c, d)) return true
    }
  }
  return false
}
