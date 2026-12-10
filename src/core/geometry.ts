import type { Cell, Diagram, DiagramNode, NodeKind } from "./model.js"
import { textWidth, wrapText } from "./text.js"

/** 升の幅（SPEC 6.1 節の案） */
export const CELL_WIDTH = 160
/** 升の高さの初めの値。名前の行が収まらなければ、図の全体で増やす */
export const BASE_CELL_HEIGHT = 120
export const FONT_SIZE = 12
export const LINE_HEIGHT = 16
/** 升の上から、記号の中心まで */
export const SYMBOL_CENTER_Y = 36
/** 升の上から、名前の文字の 1 行目の上まで */
export const LABEL_TOP = 64
/** 名前の文字の、升の左右の余白 */
export const LABEL_PADDING_X = 12
/** 名前の文字の下の余白 */
export const LABEL_PADDING_BOTTOM = 8
/** 名前の文字を折り返す幅 */
export const LABEL_MAX_WIDTH = CELL_WIDTH - LABEL_PADDING_X * 2
/** 線の文字を折り返す幅 */
export const EDGE_LABEL_MAX_WIDTH = 96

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

/** すべての名前が収まる、升の高さ */
export function cellHeightFor(diagram: Diagram): number {
  let lines = 0
  for (const node of diagram.nodes) lines = Math.max(lines, nodeLabelLines(node).length)
  return Math.max(BASE_CELL_HEIGHT, LABEL_TOP + lines * LINE_HEIGHT + LABEL_PADDING_BOTTOM)
}

export interface Point {
  readonly x: number
  readonly y: number
}

/** 升の記号の中心 */
export function symbolCenter(cell: Cell, cellHeight: number): Point {
  return { x: cell[0] * CELL_WIDTH + CELL_WIDTH / 2, y: cell[1] * cellHeight + SYMBOL_CENTER_Y }
}

export interface Rect {
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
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
export function nodeBoxes(node: DiagramNode, cell: Cell, cellHeight: number): NodeBoxes {
  const c = symbolCenter(cell, cellHeight)
  const lines = nodeLabelLines(node)
  let w = 0
  for (const line of lines) w = Math.max(w, textWidth(line, FONT_SIZE))
  const pad = 2
  return {
    symbol: { x: c.x - SYMBOL_HALF, y: c.y - SYMBOL_HALF, w: SYMBOL_HALF * 2, h: SYMBOL_HALF * 2 },
    label: {
      x: c.x - w / 2 - pad,
      y: cell[1] * cellHeight + LABEL_TOP - pad,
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

/** 2 つの四角が重なるか（辺が接するだけなら、重ならない） */
export function rectsOverlap(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
}
