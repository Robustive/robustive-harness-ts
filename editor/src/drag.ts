import {
  canMoveLabel,
  canPlace,
  canSetNameSide,
  labelT,
  labelTAt,
  mergeOnto,
  mergeTargetAt,
  moveLabel,
  moveNode,
  nameSide,
  nameSideAt,
  previewLabel,
  previewMove,
  previewNameSide,
  setNameSide,
  type Cell,
  type DiagramFileModel,
  type NameSide,
  type PlaceCheck
} from "../../src/core/index.js"

/**
 * 記号を掴んで動かす操作の中身（DOM に寄らない。SPEC 9.1 節）。
 * 点は、図の座標（SVG の px。左上が 0, 0）
 */

export interface Point {
  readonly x: number
  readonly y: number
}

export interface DragState {
  /** 掴んだ記号 */
  readonly id: string
  /** 掴んだときの升 */
  readonly origin: Cell
  /** 掴んだ点の、記号の升の左上からのずれ */
  readonly grab: Point
}

/** 記号を掴む。図に無い記号なら null */
export function startDrag(model: DiagramFileModel, id: string, point: Point): DragState | null {
  const origin = model.layout.at.get(id)
  if (!origin) return null
  const [w, h] = model.layout.cell
  return { id, origin, grab: { x: point.x - origin[0] * w, y: point.y - origin[1] * h } }
}

/** 今の点で、記号の左上が吸い付く升 */
export function cellUnder(model: DiagramFileModel, state: DragState, point: Point): Cell {
  const [w, h] = model.layout.cell
  return [Math.round((point.x - state.grab.x) / w), Math.round((point.y - state.grab.y) / h)]
}

export interface DragView {
  readonly cell: Cell
  /** 動かしている間の図（その升に置いたときの絵。線と名前が付いてくる） */
  readonly model: DiagramFileModel
  /** 置けるか（置けなければ、赤く示す） */
  readonly check: PlaceCheck
  /**
   * 放すと、まとめる相手（同じ名前の、分けた形のアクターか、終わりのシーンのコントロールに重ねているとき。
   * SPEC 9.1 節、5.5 節）。無ければ null
   */
  readonly merge: string | null
}

/** 動かしている間: 升に吸い付いた位置での、図と、置けるか */
export function dragTo(model: DiagramFileModel, state: DragState, point: Point): DragView {
  const cell = cellUnder(model, state, point)
  if (cell[0] === state.origin[0] && cell[1] === state.origin[1]) {
    return { cell, model, check: { ok: true }, merge: null }
  }
  // 分けた記号を、同じ名前の記号に重ねている: 放すと、まとめる
  const merge = mergeTargetAt(model, state.id, cell)
  if (merge !== null) {
    const shown: Cell = [Math.max(0, cell[0]), Math.max(0, cell[1])]
    return { cell, model: previewMove(model, state.id, shown), check: { ok: true }, merge }
  }
  // 左と上へは、はみ出させない（絵は、図の端に留める）
  const shown: Cell = [Math.max(0, cell[0]), Math.max(0, cell[1])]
  return {
    cell,
    model: previewMove(model, state.id, shown),
    check: canPlace(model, state.id, cell),
    merge: null
  }
}

export type DropResult =
  /** 元の升に放した（何も変えない） */
  | { readonly kind: "none" }
  /** 動かした。文書を svg に置き換える */
  | { readonly kind: "moved"; readonly svg: string; readonly model: DiagramFileModel }
  /** 同じ名前の記号に重ねて放し、まとめた。文書を svg に置き換える */
  | { readonly kind: "merged"; readonly svg: string; readonly model: DiagramFileModel }
  /** 置けない。元へ戻す */
  | { readonly kind: "refused"; readonly reason: string }

/** 放したとき */
export function drop(model: DiagramFileModel, state: DragState, point: Point): DropResult {
  const cell = cellUnder(model, state, point)
  if (cell[0] === state.origin[0] && cell[1] === state.origin[1]) return { kind: "none" }
  const merge = mergeTargetAt(model, state.id, cell)
  if (merge !== null) {
    const merged = mergeOnto(model, state.id, merge)
    if (!merged.ok) return { kind: "refused", reason: merged.reason }
    return { kind: "merged", svg: merged.svg, model: merged.model }
  }
  const result = moveNode(model, state.id, cell)
  if (!result.ok) return { kind: "refused", reason: result.reason }
  return { kind: "moved", svg: result.svg, model: result.model }
}

// --- 線の文字と、名前を掴む（T-4.7） ---

/** 線の文字を掴んで、線に沿って動かす間 */
export interface LabelDragState {
  /** 線の文字の id（`label:<線の id>`） */
  readonly labelId: string
  /** 掴んだときの t */
  readonly origin: number
}

/** 線の文字を掴む。文字の無い線なら null */
export function startLabelDrag(model: DiagramFileModel, labelId: string): LabelDragState | null {
  const t = labelT(model, labelId)
  return t === null ? null : { labelId, origin: t }
}

export interface LabelDragView {
  readonly t: number
  readonly model: DiagramFileModel
  readonly check: PlaceCheck
}

/** 動かしている間: 点にいちばん近い、線の上の t（0.05 刻み）での、図と、置けるか */
export function labelDragTo(
  model: DiagramFileModel,
  state: LabelDragState,
  point: Point
): LabelDragView {
  const t = labelTAt(model, state.labelId, point) ?? state.origin
  if (t === state.origin) return { t, model, check: { ok: true } }
  return {
    t,
    model: previewLabel(model, state.labelId, t),
    check: canMoveLabel(model, state.labelId, t)
  }
}

/** 線の文字を放したとき */
export function dropLabel(
  model: DiagramFileModel,
  state: LabelDragState,
  point: Point
): DropResult {
  const t = labelTAt(model, state.labelId, point) ?? state.origin
  if (t === state.origin) return { kind: "none" }
  const result = moveLabel(model, state.labelId, t)
  if (!result.ok) return { kind: "refused", reason: result.reason }
  return { kind: "moved", svg: result.svg, model: result.model }
}

/** 記号の名前を掴んで、側を変える間 */
export interface NameDragState {
  readonly id: string
  /** 掴んだときの側 */
  readonly origin: NameSide
}

/** 名前を掴む。図に無い記号なら null */
export function startNameDrag(model: DiagramFileModel, id: string): NameDragState | null {
  const side = nameSide(model, id)
  return side === null ? null : { id, origin: side }
}

export interface NameDragView {
  readonly side: NameSide
  readonly model: DiagramFileModel
  readonly check: PlaceCheck
}

/** 動かしている間: 記号の中心から見た点の向きの側での、図と、置けるか */
export function nameDragTo(
  model: DiagramFileModel,
  state: NameDragState,
  point: Point
): NameDragView {
  const side = nameSideAt(model, state.id, point) ?? state.origin
  if (side === state.origin) return { side, model, check: { ok: true } }
  return {
    side,
    model: previewNameSide(model, state.id, side),
    check: canSetNameSide(model, state.id, side)
  }
}

/** 名前を放したとき */
export function dropName(model: DiagramFileModel, state: NameDragState, point: Point): DropResult {
  const side = nameSideAt(model, state.id, point) ?? state.origin
  if (side === state.origin) return { kind: "none" }
  const result = setNameSide(model, state.id, side)
  if (!result.ok) return { kind: "refused", reason: result.reason }
  return { kind: "moved", svg: result.svg, model: result.model }
}

// --- クリックを数える（T-4.8。ブラウザの dblclick に頼らない） ---

/** 掴んでから、この距離（図の px）を動くまでは、動かす操作にしない（手の小さな揺れ） */
export const DRAG_THRESHOLD = 4
/** 2 回のクリックを、ダブルクリックと見る、間の時間（ms）と、2 つの点の距離（図の px）の上限 */
export const DOUBLE_CLICK_MS = 400
export const DOUBLE_CLICK_DISTANCE = 6

/** 掴んだ点から、動かす操作になるほど動いたか */
export function movedEnough(
  start: Point,
  point: Point,
  threshold: number = DRAG_THRESHOLD
): boolean {
  return Math.hypot(point.x - start.x, point.y - start.y) >= threshold
}

/** 動かさずに放したクリック（どの記号の上か、点、時刻） */
export interface Click {
  readonly id: string | null
  readonly point: Point
  /** ms */
  readonly time: number
}

/**
 * クリックを数える。前のクリック last と、今のクリック click が、同じ記号の上で、時間と距離の上限の中なら、
 * ダブルクリック（double）。次に比べる前のクリックは、ダブルクリックなら無し（3 回めは、新しい 1 回め）
 */
export function countClick(
  last: Click | null,
  click: Click
): { readonly double: boolean; readonly last: Click | null } {
  const double =
    last !== null &&
    click.id !== null &&
    last.id === click.id &&
    click.time - last.time >= 0 &&
    click.time - last.time <= DOUBLE_CLICK_MS &&
    Math.hypot(click.point.x - last.point.x, click.point.y - last.point.y) <= DOUBLE_CLICK_DISTANCE
  return { double, last: double ? null : click }
}
