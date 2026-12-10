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

/** 横 cols 升の線の文字を、折り返す幅 */
export function edgeLabelMaxWidth(cols: number): number {
  return UNIT_WIDTH * cols - EDGE_LABEL_MARGIN_X * 2
}

/** 線を切る、記号の中心からの距離（記号の縁） */
export const CLIP_RADIUS: Readonly<Record<NodeKind, number>> = {
  actor: 24,
  boundary: 26,
  control: 22,
  entity: 22,
  // 見えない記号: バウンダリの絵の左の端に当たる所で、矢印を止める
  missing: 26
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

/** 線の文字の形: 行（1 本にまとめた線は、文字ごとに行を分ける）と、折り返した幅の升の数、白い下地の大きさ */
export interface EdgeLabelShape {
  readonly lines: readonly string[]
  /** 折り返した幅の、細かい升の数（1 か EDGE_LABEL_SPAN） */
  readonly cols: number
  /** 白い下地の幅 */
  readonly w: number
  /** 白い下地の高さ */
  readonly h: number
}

/** 線の文字の形。文字の無い線は null */
export function edgeLabelShape(edge: DiagramEdge): EdgeLabelShape | null {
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
  let w = 0
  for (const line of lines) w = Math.max(w, textWidth(line, FONT_SIZE))
  return {
    lines,
    cols: one ? 1 : EDGE_LABEL_SPAN,
    w: w + EDGE_LABEL_PAD_X * 2,
    h: lines.length * LINE_HEIGHT + 2
  }
}

/**
 * 線の文字と、ほかの記号の絵、名前、線の文字との間に、少なくとも空ける幅（SPEC 7.1 節。R2 を、四角どうしで確かめる）
 */
export const EDGE_LABEL_CLEARANCE = 4
/** 矢印の長さ */
export const ARROW_LENGTH = 9
/** 線の両端（記号の縁）から、文字で隠さない長さ（矢印が見えるように） */
export const EDGE_END_CLEAR = ARROW_LENGTH + 4

/** 線の文字の t（線の上の割合）の、試す値。0.5 に近い順（同じ点数なら、中ほどを選ぶ） */
export const EDGE_LABEL_TS: readonly number[] = (() => {
  const out: number[] = [50]
  for (let d = 5; d <= 30; d += 5) out.push(50 - d, 50 + d)
  return out.map((x) => x / 100)
})()
/** 線の文字の t の既定 */
export const DEFAULT_EDGE_LABEL_T = 0.5

/**
 * 文字のある記号の間を、縦に並べるときの、文字のための空き（細かい升の数。SPEC 7.1 節）。
 * 文字の高さと、上下の空きが、入るだけ
 */
export function edgeLabelGapRows(shape: EdgeLabelShape, unitHeight: number): number {
  return Math.max(1, Math.ceil((shape.h + EDGE_LABEL_CLEARANCE * 2) / unitHeight))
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

/** 線分 a-b を、両端の記号の縁（中心から ra、rb）で切った区間。短くて残らなければ null */
export function clipSegment(
  a: Point,
  b: Point,
  ra: number,
  rb: number
): { s: Point; e: Point } | null {
  const len = Math.hypot(b.x - a.x, b.y - a.y)
  if (len <= ra + rb) return null
  const ux = (b.x - a.x) / len
  const uy = (b.y - a.y) / len
  return { s: { x: a.x + ux * ra, y: a.y + uy * ra }, e: { x: b.x - ux * rb, y: b.y - uy * rb } }
}

/** 線の文字の置き場: 中心（切った区間の上の、割合 t の点）と、白い下地の範囲 */
export interface EdgeLabelPlace {
  readonly center: Point
  readonly rect: Rect
  /** 文字が、線の両端（矢印）を隠さないか */
  readonly clearsEnds: boolean
}

/**
 * 線の文字の置き場（SPEC 7.1 節）。線は、元の記号の中心 a から、先の記号の中心 b へ、まっすぐ。
 * 文字の中心は、記号の縁で切った区間の、元の側からの割合 t の点。区間が残らなければ null
 */
export function edgeLabelPlace(
  shape: EdgeLabelShape,
  a: Point,
  ra: number,
  b: Point,
  rb: number,
  t: number,
  paired = false
): EdgeLabelPlace | null {
  const seg = clipSegment(a, b, ra, rb)
  if (!seg) return null
  const { s, e } = seg
  let center = { x: s.x + (e.x - s.x) * t, y: s.y + (e.y - s.y) * t }
  if (paired) {
    // 行きと帰りの線: 白い下地が、相手の線（進む向きの右、PAIR_OFFSET の 2 倍の所）を隠さないよう、
    // 文字を、自分の線の外側（左）へ、要るだけ寄せる
    const n = leftNormal(a, b)
    const reach = (Math.abs(n.x) * shape.w + Math.abs(n.y) * shape.h) / 2
    const shift = Math.max(0, reach + PAIR_LABEL_GAP - PAIR_OFFSET * 2)
    center = { x: center.x + n.x * shift, y: center.y + n.y * shift }
  }
  const rect = { x: center.x - shape.w / 2, y: center.y - shape.h / 2, w: shape.w, h: shape.h }
  const len = Math.hypot(e.x - s.x, e.y - s.y)
  const k = Math.min(1, EDGE_END_CLEAR / len)
  const s2 = { x: s.x + (e.x - s.x) * k, y: s.y + (e.y - s.y) * k }
  const e2 = { x: e.x - (e.x - s.x) * k, y: e.y - (e.y - s.y) * k }
  const clearsEnds = !segmentHitsRect(s, s2, rect) && !segmentHitsRect(e2, e, rect)
  return { center, rect, clearsEnds }
}

/** 行きと帰りの 2 本の線を、それぞれ進む向きの左へ、ずらす幅（SPEC 7.1 節。矢印の頭が、互いに重ならない） */
export const PAIR_OFFSET = 6
/** 行きと帰りの線の文字の下地と、相手の線との間の、少なくとも空ける幅 */
const PAIR_LABEL_GAP = 3

/** a から b へ進む向きの、左の向き（長さ 1。画面の座標は、下が正） */
export function leftNormal(a: Point, b: Point): Point {
  const len = Math.hypot(b.x - a.x, b.y - a.y)
  if (len === 0) return { x: 0, y: 0 }
  return { x: (b.y - a.y) / len, y: -(b.x - a.x) / len }
}

/** 線の道（記号の中心から中心へ）。行きと帰りの線は、進む向きの左へ PAIR_OFFSET だけ、平行にずらす */
export function edgeLine(a: Point, b: Point, paired: boolean): [Point, Point] {
  if (!paired) return [a, b]
  const n = leftNormal(a, b)
  return [
    { x: a.x + n.x * PAIR_OFFSET, y: a.y + n.y * PAIR_OFFSET },
    { x: b.x + n.x * PAIR_OFFSET, y: b.y + n.y * PAIR_OFFSET }
  ]
}

/** 同じ 2 つの記号を、行きと帰りで結ぶ線（線の id） */
export function pairedEdges(edges: readonly DiagramEdge[]): Set<string> {
  const keys = new Set(edges.map((e) => `${e.from}\n${e.to}`))
  return new Set(
    edges.filter((e) => e.from !== e.to && keys.has(`${e.to}\n${e.from}`)).map((e) => e.id)
  )
}

/** 四角を、まわりに m だけ広げる */
export function inflateRect(r: Rect, m: number): Rect {
  return { x: r.x - m, y: r.y - m, w: r.w + m * 2, h: r.h + m * 2 }
}

/** 四角が掛かる、細かい升の範囲（左の列、上の行、右の列、下の行。端を含む） */
export function rectCells(r: Rect, unitHeight: number): [number, number, number, number] {
  return [
    Math.floor(r.x / UNIT_WIDTH),
    Math.floor(r.y / unitHeight),
    Math.ceil((r.x + r.w) / UNIT_WIDTH) - 1,
    Math.ceil((r.y + r.h) / unitHeight) - 1
  ]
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
  if (node.labelAbove !== true || node.labelSide !== undefined)
    return symbolCenter(cell, unitHeight)
  const lines = nodeLabelLines(node).length
  return {
    x: cell[0] * UNIT_WIDTH + NODE_WIDTH / 2,
    y: cell[1] * unitHeight + LABEL_ABOVE_TOP + lines * LINE_HEIGHT + LABEL_ABOVE_GAP + SYMBOL_HALF
  }
}

/** 記号の絵の半分の大きさ（四角で見積もる） */
export const SYMBOL_HALF = 24
/** 名前を記号の横に出すとき: 記号の絵の端から、名前の端まで */
export const LABEL_SIDE_GAP = 6

/** 名前の文字の置き方（左右の基準の x と、1 行目の上の y、寄せ方） */
export function nodeLabelAnchor(
  node: DiagramNode,
  cell: Cell,
  unitHeight: number
): { x: number; top: number; anchor: "middle" | "start" | "end" } {
  const c = nodeCenter(node, cell, unitHeight)
  if (node.labelSide !== undefined) {
    // 横に出す名前は、記号の側に寄せ、縦は、記号の真ん中に合わせる
    const top = c.y - (nodeLabelLines(node).length * LINE_HEIGHT) / 2
    return node.labelSide === "right"
      ? { x: c.x + SYMBOL_HALF + LABEL_SIDE_GAP, top, anchor: "start" }
      : { x: c.x - SYMBOL_HALF - LABEL_SIDE_GAP, top, anchor: "end" }
  }
  return { x: c.x, top: cell[1] * unitHeight + labelTop(node), anchor: "middle" }
}

export interface NodeBoxes {
  /** 記号の絵 */
  readonly symbol: Rect
  /** 名前の文字 */
  readonly label: Rect
}

/** 升に置いた記号の、絵と名前の文字の範囲。線が通ると読みにくい所 */
export function nodeBoxes(node: DiagramNode, cell: Cell, unitHeight: number): NodeBoxes {
  const c = nodeCenter(node, cell, unitHeight)
  const symbol = {
    x: c.x - SYMBOL_HALF,
    y: c.y - SYMBOL_HALF,
    w: SYMBOL_HALF * 2,
    h: SYMBOL_HALF * 2
  }
  // 見えない記号（SPEC 5.2 節）: 名前は無い（大きさ 0 の範囲を、記号の真ん中に）
  if (node.kind === "missing") return { symbol, label: { x: c.x, y: c.y, w: 0, h: 0 } }
  const lines = nodeLabelLines(node)
  let w = 0
  for (const line of lines) w = Math.max(w, textWidth(line, FONT_SIZE))
  const pad = 2
  const a = nodeLabelAnchor(node, cell, unitHeight)
  const left = a.anchor === "middle" ? a.x - w / 2 : a.anchor === "start" ? a.x : a.x - w
  return {
    symbol: { x: c.x - SYMBOL_HALF, y: c.y - SYMBOL_HALF, w: SYMBOL_HALF * 2, h: SYMBOL_HALF * 2 },
    label: {
      x: left - pad,
      y: a.top - pad,
      w: w + pad * 2,
      h: lines.length * LINE_HEIGHT + pad * 2
    }
  }
}

/** 線分が、四角に掛かるか（Liang–Barsky） */
export function segmentHitsRect(a: Point, b: Point, r: Rect): boolean {
  // 大きさ 0 の範囲（見えない記号の名前）には、何も掛からない
  if (r.w <= 0 || r.h <= 0) return false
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
  // 大きさ 0 の範囲（見えない記号の名前）は、何とも重ならない
  if (a.w <= 0 || a.h <= 0 || b.w <= 0 || b.h <= 0) return false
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

/**
 * 2 本の線（記号の中心から中心への p と q。縁までの距離 pr、qr）が、見える所で交わるか。
 * 端の記号を共にする線は、記号の中で交わっても見えない（行きと帰りの線を、ずらしたとき）ので、
 * 記号の縁で切った区間で比べる
 */
export function linesCross(
  p: readonly [Point, Point],
  pr: readonly [number, number],
  q: readonly [Point, Point],
  qr: readonly [number, number],
  shareEnd: boolean
): boolean {
  if (!shareEnd) return segmentsCross(p[0], p[1], q[0], q[1])
  const a = clipSegment(p[0], p[1], pr[0], pr[1])
  const b = clipSegment(q[0], q[1], qr[0], qr[1])
  return a !== null && b !== null && segmentsCross(a.s, a.e, b.s, b.e)
}
