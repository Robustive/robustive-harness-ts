import { NODE_SPAN } from "../../src/core/geometry.js"
import {
  readDiagramFile,
  writeDiagramFile,
  type Cell,
  type DiagramFileModel
} from "../../src/core/index.js"
import { dragTo, drop, startDrag, type DragState, type Point } from "./drag.js"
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
let drag: { state: DragState; pointerId: number } | null = null

const MOVABLE = new Set(["actor", "boundary", "control", "entity", "missing"])
const SVG_NS = "http://www.w3.org/2000/svg"

function setStatus(text: string, error = false): void {
  statusEl.textContent = text
  statusEl.className = error ? "error" : ""
}

function svgOf(): SVGSVGElement | null {
  return diagramEl.querySelector("svg")
}

/** 画面の点を、図の座標（SVG の px）に */
function toDiagram(e: PointerEvent): Point | null {
  const svg = svgOf()
  const m = svg?.getScreenCTM()
  if (!svg || !m) return null
  const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse())
  return { x: p.x, y: p.y }
}

/** 図を描く。target は、動かしている記号の行き先（置けるかで、色を分ける） */
function draw(shown: DiagramFileModel, target?: { id: string; cell: Cell; ok: boolean }): void {
  diagramEl.innerHTML = writeDiagramFile(shown)
  const svg = svgOf()
  if (!svg) return
  // 見えない記号（画面から呼ばれていない操作の行き先。SPEC 5.2 節）は、ファイルには絵が無い。
  // エディタでは、掴めるように、うすい点線の枠を出す（ファイルには書かない）
  const [cw, ch] = shown.layout.cell
  for (const node of shown.diagram.nodes) {
    const at = shown.layout.at.get(node.id)
    if (node.kind !== "missing" || !at) continue
    const g = document.createElementNS(SVG_NS, "g")
    g.setAttribute("data-id", node.id)
    g.setAttribute("data-kind", "missing")
    const frame = document.createElementNS(SVG_NS, "rect")
    frame.setAttribute("x", String(at[0] * cw + 8))
    frame.setAttribute("y", String(at[1] * ch + 8))
    frame.setAttribute("width", String(NODE_SPAN * cw - 16))
    frame.setAttribute("height", String(NODE_SPAN * ch - 16))
    frame.setAttribute("class", "missing")
    g.appendChild(frame)
    svg.appendChild(g)
  }
  if (!target) return
  for (const g of svg.querySelectorAll("g[data-id]")) {
    if (g.getAttribute("data-id") === target.id) g.classList.add("moving")
  }
  const [w, h] = shown.layout.cell
  const rect = document.createElementNS(SVG_NS, "rect")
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
  setStatus("記号を掴んで、升から升へ動かせます。")
  draw(model)
}

diagramEl.addEventListener("pointerdown", (e) => {
  if (!model || e.button !== 0) return
  const g = (e.target as Element | null)?.closest("g[data-id]")
  const id = g?.getAttribute("data-id")
  if (!g || !id || !MOVABLE.has(g.getAttribute("data-kind") ?? "")) return
  const point = toDiagram(e)
  if (!point) return
  const state = startDrag(model, id, point)
  if (!state) return
  drag = { state, pointerId: e.pointerId }
  diagramEl.setPointerCapture(e.pointerId)
  diagramEl.classList.add("dragging")
  e.preventDefault()
})

diagramEl.addEventListener("pointermove", (e) => {
  if (!model || !drag || e.pointerId !== drag.pointerId) return
  const point = toDiagram(e)
  if (!point) return
  const view = dragTo(model, drag.state, point)
  draw(view.model, { id: drag.state.id, cell: view.cell, ok: view.check.ok })
  setStatus(
    view.check.ok
      ? `${drag.state.id} → [${view.cell[0]}, ${view.cell[1]}]`
      : `置けない: ${view.check.reason}${view.check.with.length > 0 ? `（${view.check.with.join("、")}）` : ""}`,
    !view.check.ok
  )
})

function finish(e: PointerEvent, cancel: boolean): void {
  if (!model || !drag || e.pointerId !== drag.pointerId) return
  const { state } = drag
  drag = null
  diagramEl.classList.remove("dragging")
  if (diagramEl.hasPointerCapture(e.pointerId)) diagramEl.releasePointerCapture(e.pointerId)
  const point = cancel ? null : toDiagram(e)
  const result = point ? drop(model, state, point) : ({ kind: "none" } as const)
  if (result.kind === "moved") {
    model = result.model
    draw(model)
    setStatus("動かしました。")
    vscode.postMessage({ type: "edit", text: result.svg })
    return
  }
  // 置けないとき、元の升に放したときは、元へ戻す
  draw(model)
  if (result.kind === "refused") setStatus(`置けないので、元へ戻しました: ${result.reason}`, true)
  else setStatus("記号を掴んで、升から升へ動かせます。")
}

diagramEl.addEventListener("pointerup", (e) => finish(e, false))
diagramEl.addEventListener("pointercancel", (e) => finish(e, true))

window.addEventListener("message", (e: MessageEvent<unknown>) => {
  if (isToWebview(e.data)) load(e.data.text)
})

vscode.postMessage({ type: "ready" })
