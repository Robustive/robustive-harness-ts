import { NODE_SPAN } from "../../src/core/geometry.js"
import {
  nodeAt,
  readDiagramFile,
  toggleNode,
  toggleOf,
  writeDiagramFile,
  type Cell,
  type DiagramFileModel
} from "../../src/core/index.js"
import {
  dragTo,
  drop,
  dropLabel,
  dropName,
  labelDragTo,
  nameDragTo,
  startDrag,
  startLabelDrag,
  startNameDrag,
  countClick,
  movedEnough,
  type Click,
  type DragState,
  type DropResult,
  type LabelDragState,
  type NameDragState,
  type Point
} from "./drag.js"
import { isToWebview, type ToExtension } from "./messages.js"

/**
 * 画面の側（webview の中。SPEC 9.1 節）。図は、ファイルの文をそのまま出さず、読んだデータの行から
 * src/core で描き直したものを出す（ファイルの中の文を、DOM にそのまま入れない）
 */

interface VsCodeApi {
  postMessage(message: ToExtension): void
}
declare function acquireVsCodeApi(): VsCodeApi

const vscode = acquireVsCodeApi()
const statusEl = document.getElementById("status") as HTMLDivElement
const diagramEl = document.getElementById("diagram") as HTMLDivElement

let model: DiagramFileModel | null = null
/** 掴んだもの: 記号（升から升へ）、線の文字（線に沿って）、名前（記号の 4 つの側へ） */
type Grab =
  | { readonly what: "node"; readonly state: DragState }
  | { readonly what: "label"; readonly state: LabelDragState }
  | { readonly what: "name"; readonly state: NameDragState }
/**
 * 掴んでいる間。start は掴んだ点、moving は、手の揺れより大きく動いて、動かす操作になったか
 * （動かす操作になるまでは、描き直さない。描き直すと、クリックの的の要素が入れ替わる）
 */
let drag: { grab: Grab; pointerId: number; start: Point; moving: boolean } | null = null
/** 前のクリック（動かさずに放した所）。ダブルクリックは、ブラウザの dblclick に頼らず、自分で数える */
let lastClick: Click | null = null

/** ふだんの手がかり（短く。細かい説明は editor/README.md） */
const HINT =
  "掴んで動かせます: 記号は升へ、線の文字は線に沿って、名前は記号の上下左右へ。" +
  "アクターと終わりのシーンは、ダブルクリックで分ける・まとめる"
/** 切り替えられる記号の上に来たときの手がかり（記号の種類と、切り替えの向きごと） */
const TOGGLE_HINT = {
  actor: {
    split: "ダブルクリックで、このアクターを、行ごとに分けます。",
    merge: "ダブルクリックで、このアクターを、1 つにまとめます。"
  },
  control: {
    split: "ダブルクリックで、このシーンを、入る元ごとに分けます。",
    merge: "ダブルクリックで、このシーンを、1 つにまとめます。"
  }
} as const
/** 状態の行に、切り替えの手がかりを出しているか（離れたら、HINT に戻す） */
let hinting = false

const MOVABLE = new Set(["actor", "boundary", "control", "entity"])

function setStatus(text: string, error = false): void {
  statusEl.textContent = text
  // 欄の高さは固定で、あふれる分は切るので、全文は title に
  statusEl.title = text
  statusEl.className = error ? "error" : ""
}

function svgOf(): SVGSVGElement | null {
  return diagramEl.querySelector("svg")
}

/** 画面の点を、図の座標（SVG の px）に */
function toDiagram(e: MouseEvent): Point | null {
  const svg = svgOf()
  const m = svg?.getScreenCTM()
  if (!svg || !m) return null
  const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse())
  return { x: p.x, y: p.y }
}

/** 図を描く。target は、動かしている記号の行き先（置けるかで、色を分ける） */
function draw(
  shown: DiagramFileModel,
  target?: { id: string; cell: Cell; ok: boolean },
  marked?: { id: string; ok: boolean },
  /** 放すと、まとめる相手のアクター（まとまると分かる色で示す） */
  merging?: string | null
): void {
  diagramEl.innerHTML = writeDiagramFile(shown)
  if (merging) {
    for (const g of svgOf()?.querySelectorAll("g[data-id]") ?? []) {
      if (g.getAttribute("data-id") === merging) g.classList.add("merging")
    }
  }
  if (marked) {
    // 動かしている線の文字か名前の、持ち主（線か記号）に印を付ける（置けなければ、赤）
    for (const g of svgOf()?.querySelectorAll("g[data-id]") ?? []) {
      if (g.getAttribute("data-id") === marked.id)
        g.classList.add(marked.ok ? "editing" : "refused")
    }
  }
  if (!target) return
  const svg = svgOf()
  if (!svg) return
  for (const g of svg.querySelectorAll("g[data-id]")) {
    if (g.getAttribute("data-id") === target.id) g.classList.add("moving")
  }
  const [w, h] = shown.layout.cell
  const rect = document.createElementNS("http://www.w3.org/2000/svg", "rect")
  rect.setAttribute("x", String(Math.max(0, target.cell[0]) * w))
  rect.setAttribute("y", String(Math.max(0, target.cell[1]) * h))
  rect.setAttribute("width", String(NODE_SPAN * w))
  rect.setAttribute("height", String(NODE_SPAN * h))
  rect.setAttribute("class", `target ${target.ok ? "ok" : "ng"}`)
  svg.appendChild(rect)
}

function load(text: string): void {
  const read = readDiagramFile(text)
  drag = null
  diagramEl.classList.remove("dragging")
  if (!read.ok) {
    model = null
    diagramEl.innerHTML = ""
    setStatus(read.reason, true)
    return
  }
  model = read.model
  setStatus(HINT)
  draw(model)
}

/** 掴んだ所から、何を掴んだか（記号の絵、記号の名前、線の文字）。掴めない所なら null */
function grabAt(target: Element | null, point: Point): Grab | null {
  if (!model) return null
  const g = target?.closest("g[data-id]")
  const id = g?.getAttribute("data-id")
  const kind = g?.getAttribute("data-kind") ?? ""
  if (!g || !id) return null
  const onText = (target?.closest("text") ?? null) !== null
  if (kind === "edge") {
    // 線の文字（白い下地か、文字）だけを掴める。線そのものは、掴まない
    if (!onText && target?.tagName.toLowerCase() !== "rect") return null
    const state = startLabelDrag(model, `label:${id}`)
    return state ? { what: "label", state } : null
  }
  if (!MOVABLE.has(kind)) return null
  if (onText) {
    const state = startNameDrag(model, id)
    return state ? { what: "name", state } : null
  }
  const state = startDrag(model, id, point)
  return state ? { what: "node", state } : null
}

const reasonText = (check: { reason: string; with: readonly string[] }): string =>
  `置けない: ${check.reason}${check.with.length > 0 ? `（${check.with.join("、")}）` : ""}`

diagramEl.addEventListener("pointerdown", (e) => {
  if (!model || e.button !== 0) return
  const point = toDiagram(e)
  if (!point) return
  const grab = grabAt(e.target as Element | null, point)
  if (!grab) return
  drag = { grab, pointerId: e.pointerId, start: point, moving: false }
  diagramEl.setPointerCapture(e.pointerId)
  diagramEl.classList.add("dragging")
  e.preventDefault()
})

/** 掴んでいないとき: 切り替えられる記号（アクター、終わりのシーン）の上なら、状態の行に手がかりを出す */
function hover(e: PointerEvent): void {
  if (!model) return
  const point = toDiagram(e)
  const id = point ? nodeAt(model, point) : null
  const toggle = id === null ? null : toggleOf(model, id)
  if (toggle !== null && id !== null) {
    setStatus(TOGGLE_HINT[kindOf(id)][toggle])
    hinting = true
  } else if (hinting) {
    setStatus(HINT)
    hinting = false
  }
}

diagramEl.addEventListener("pointermove", (e) => {
  if (model && !drag) {
    hover(e)
    return
  }
  if (!model || !drag || e.pointerId !== drag.pointerId) return
  const point = toDiagram(e)
  if (!point) return
  // 手の小さな揺れでは、動かす操作にしない（クリックのまま）
  if (!drag.moving) {
    if (!movedEnough(drag.start, point)) return
    drag.moving = true
    lastClick = null
  }
  const { grab } = drag
  if (grab.what === "node") {
    const view = dragTo(model, grab.state, point)
    draw(
      view.model,
      { id: grab.state.id, cell: view.cell, ok: view.check.ok },
      undefined,
      view.merge
    )
    setStatus(
      view.merge !== null
        ? `放すと、1 つにまとめます（${view.merge} に重ねています）`
        : view.check.ok
          ? `${grab.state.id} → [${view.cell[0]}, ${view.cell[1]}]`
          : reasonText(view.check),
      !view.check.ok
    )
  } else if (grab.what === "label") {
    const view = labelDragTo(model, grab.state, point)
    draw(view.model, undefined, {
      id: grab.state.labelId.slice("label:".length),
      ok: view.check.ok
    })
    setStatus(
      view.check.ok ? `${grab.state.labelId} → t = ${view.t.toFixed(2)}` : reasonText(view.check),
      !view.check.ok
    )
  } else {
    const view = nameDragTo(model, grab.state, point)
    draw(view.model, undefined, { id: grab.state.id, ok: view.check.ok })
    setStatus(
      view.check.ok ? `${grab.state.id} の名前 → ${view.side}` : reasonText(view.check),
      !view.check.ok
    )
  }
})

/** 切り替えの手がかりと、結果の文の、記号の種類（アクターか、終わりのシーンのコントロール） */
function kindOf(id: string): "actor" | "control" {
  return id.startsWith("actor:") ? "actor" : "control"
}

/** 終わった切り替えの文 */
const TOGGLED = {
  actor: { split: "アクターを、行ごとに分けました。", merge: "アクターを、1 つにまとめました。" },
  control: {
    split: "シーンを、入る元ごとに分けました。",
    merge: "シーンを、1 つにまとめました。"
  }
} as const

/** アクターか、終わりのシーンを、分けるか、まとめる（ダブルクリック） */
function toggleSplit(id: string): void {
  if (!model) return
  const toggle = toggleOf(model, id)
  if (toggle === null) return
  const result = toggleNode(model, id)
  hinting = false
  if (!result.ok) {
    setStatus(
      `${toggle === "split" ? "分けられません" : "まとめられません"}: ${result.reason}`,
      true
    )
    return
  }
  model = result.model
  draw(model)
  setStatus(TOGGLED[kindOf(id)][toggle])
  vscode.postMessage({ type: "edit", text: result.svg })
}

function finish(e: PointerEvent, cancel: boolean): void {
  if (!model || !drag || e.pointerId !== drag.pointerId) return
  const { grab, start, moving } = drag
  drag = null
  diagramEl.classList.remove("dragging")
  if (diagramEl.hasPointerCapture(e.pointerId)) diagramEl.releasePointerCapture(e.pointerId)
  if (!moving) {
    // 動かさずに放した: クリック。描き直さない。同じ記号への 2 回めなら、ダブルクリック
    if (cancel) return
    const counted = countClick(lastClick, {
      id: nodeAt(model, start),
      point: start,
      time: e.timeStamp
    })
    lastClick = counted.last
    if (counted.double) {
      const id = nodeAt(model, start)
      if (id !== null) toggleSplit(id)
    }
    return
  }
  const point = cancel ? null : toDiagram(e)
  let result: DropResult = { kind: "none" }
  if (point) {
    if (grab.what === "node") result = drop(model, grab.state, point)
    else if (grab.what === "label") result = dropLabel(model, grab.state, point)
    else result = dropName(model, grab.state, point)
  }
  if (result.kind === "moved" || result.kind === "merged") {
    model = result.model
    draw(model)
    setStatus(
      result.kind === "merged" && grab.what === "node"
        ? TOGGLED[kindOf(grab.state.id)].merge
        : "動かしました。"
    )
    vscode.postMessage({ type: "edit", text: result.svg })
    return
  }
  // 置けないとき、元の升に放したときは、元へ戻す
  draw(model)
  if (result.kind === "refused") setStatus(`置けないので、元へ戻しました: ${result.reason}`, true)
  else setStatus(HINT)
}

diagramEl.addEventListener("pointerup", (e) => finish(e, false))

diagramEl.addEventListener("pointercancel", (e) => finish(e, true))

window.addEventListener("message", (e: MessageEvent<unknown>) => {
  if (isToWebview(e.data)) load(e.data.text)
})

vscode.postMessage({ type: "ready" })
