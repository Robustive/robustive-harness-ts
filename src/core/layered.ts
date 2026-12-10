import { NODE_SPAN, edgeLabelGapRows, type EdgeLabelShape } from "./geometry.js"
import { compareStrings, type Cell, type Diagram } from "./model.js"

/**
 * 層に分ける初めの置き方（SPEC 6.2 節の、もう 1 つの案。T-3.21）。基本コースが短く、代替コースが深く続く図のため。
 * - 始まりからの段の深さ（いちばん長い道）で、層を決める。合流する先は、入る元より先の層。戻る線（輪）は、除いて数える
 * - 同じ層の中の順は、隣の層の、つながる記号の位置の平均で、何度か並べ替える（交わりを減らす）
 * - 層の中の位置は、入る元の位置の平均を望み、重ならないように、順に詰める。goals の先のバウンダリは、goals の真横
 * 向きは、横（層が列。左から右）か、縦（層が行。上から下）。どちらも、記号の望む升を返すだけ（置くのは layout.ts）
 */

/** 層の中で、記号の間にあける、細かい升の数 */
const SLOT_GAP = 1
/** 並べ替えを繰り返す回数 */
const SWEEPS = 8

export interface Seed {
  /** 記号の、望む升 */
  readonly cells: ReadonlyMap<string, Cell>
  /** 置く順（層の順、層の中の順） */
  readonly order: readonly string[]
  /** 層の数（始まりからの、いちばん長い道の段の数） */
  readonly layers: number
}

export function layeredSeed(
  diagram: Diagram,
  shapes: ReadonlyMap<string, EdgeLabelShape>,
  unitHeight: number,
  vertical: boolean
): Seed {
  // 記号の、初めの順（置く順）
  const initial: string[] = []
  for (const step of diagram.placementOrder) if (step.kind === "node") initial.push(step.id)
  for (const n of [...diagram.nodes].sort((a, b) => compareStrings(a.id, b.id))) {
    if (!initial.includes(n.id)) initial.push(n.id)
  }
  const rank = new Map(initial.map((id, i) => [id, i]))
  const byRank = (a: string, b: string): number => (rank.get(a) ?? 0) - (rank.get(b) ?? 0)
  const edges = diagram.edges.filter((e) => e.from !== e.to && rank.has(e.from) && rank.has(e.to))
  const out = new Map<string, string[]>()
  for (const id of initial) out.set(id, [])
  for (const e of edges) out.get(e.from)?.push(e.to)
  for (const list of out.values()) list.sort(byRank)

  // 戻る線（輪を作る線）を、初めの順の深さ優先で見つけて、除く
  const back = new Set<string>()
  const state = new Map<string, 1 | 2>()
  const visit = (root: string): void => {
    const stack: { id: string; i: number }[] = [{ id: root, i: 0 }]
    state.set(root, 1)
    while (stack.length > 0) {
      const top = stack[stack.length - 1]
      if (!top) break
      const next = out.get(top.id)?.[top.i]
      if (next === undefined) {
        state.set(top.id, 2)
        stack.pop()
        continue
      }
      top.i++
      const s = state.get(next)
      if (s === 1) back.add(`${top.id}\n${next}`)
      else if (s === undefined) {
        state.set(next, 1)
        stack.push({ id: next, i: 0 })
      }
    }
  }
  const hasIn = new Set(edges.map((e) => e.to))
  for (const id of initial) if (!hasIn.has(id) && !state.has(id)) visit(id)
  for (const id of initial) if (!state.has(id)) visit(id)
  const forward = edges.filter((e) => !back.has(`${e.from}\n${e.to}`))

  // 層: いちばん長い道（前へ進む線だけ）
  const preds = new Map<string, string[]>()
  const succs = new Map<string, string[]>()
  for (const id of initial) {
    preds.set(id, [])
    succs.set(id, [])
  }
  for (const e of forward) {
    preds.get(e.to)?.push(e.from)
    succs.get(e.from)?.push(e.to)
  }
  const layer = new Map<string, number>()
  const indeg = new Map(initial.map((id) => [id, preds.get(id)?.length ?? 0]))
  const queue = initial.filter((id) => indeg.get(id) === 0)
  for (const id of queue) layer.set(id, 0)
  for (let k = 0; k < queue.length; k++) {
    const id = queue[k]
    if (id === undefined) continue
    for (const s of succs.get(id) ?? []) {
      layer.set(s, Math.max(layer.get(s) ?? 0, (layer.get(id) ?? 0) + 1))
      const d = (indeg.get(s) ?? 0) - 1
      indeg.set(s, d)
      if (d === 0) queue.push(s)
    }
  }
  for (const id of initial) if (!layer.has(id)) layer.set(id, 0)
  const layerCount = Math.max(0, ...layer.values()) + 1
  const layers: string[][] = Array.from({ length: layerCount }, () => [])
  for (const id of initial) layers[layer.get(id) ?? 0]?.push(id)

  // 層の中の順: 隣の層の、つながる記号の順の平均（同じなら、今の順）
  const pos = new Map<string, number>()
  const renumber = (): void => {
    for (const l of layers) l.forEach((id, i) => pos.set(id, i / Math.max(1, l.length - 1 || 1)))
  }
  renumber()
  const neighbours = (id: string, dir: "in" | "out"): string[] =>
    (dir === "in" ? preds.get(id) : succs.get(id)) ?? []
  for (let s = 0; s < SWEEPS; s++) {
    const down = s % 2 === 0
    const range = down
      ? layers.map((_, i) => i).slice(1)
      : layers
          .map((_, i) => i)
          .slice(0, -1)
          .reverse()
    for (const li of range) {
      const l = layers[li]
      if (!l) continue
      const key = new Map<string, number>()
      l.forEach((id, i) => {
        const ns = neighbours(id, down ? "in" : "out")
        const ps = ns.map((n) => pos.get(n)).filter((p): p is number => p !== undefined)
        key.set(id, ps.length > 0 ? ps.reduce((a, b) => a + b, 0) / ps.length : (pos.get(id) ?? i))
      })
      const index = new Map(l.map((id, i) => [id, i]))
      l.sort(
        (a, b) => (key.get(a) ?? 0) - (key.get(b) ?? 0) || (index.get(a) ?? 0) - (index.get(b) ?? 0)
      )
      l.forEach((id, i) => pos.set(id, i / Math.max(1, l.length - 1)))
    }
  }

  // 層の間の空き（その層から出る、文字のある線の文字の分）
  const gapAfter: number[] = layers.map(() => 0)
  for (const e of forward) {
    const shape = shapes.get(e.id)
    const li = layer.get(e.from) ?? 0
    if (!shape) continue
    const need = vertical ? edgeLabelGapRows(shape, unitHeight) : shape.cols
    gapAfter[li] = Math.max(gapAfter[li] ?? 0, need)
  }
  const layerStart: number[] = []
  let at = 0
  for (let i = 0; i < layerCount; i++) {
    layerStart.push(at)
    at += NODE_SPAN + (gapAfter[i] ?? 0)
  }

  // 層の中の位置: 入る元の位置の平均を望み、順を保って、重ならないように詰める
  const slot = NODE_SPAN + SLOT_GAP + (vertical ? 1 : 0)
  const place = new Map<string, number>()
  const nodeKind = new Map(diagram.nodes.map((n) => [n.id, n.kind]))
  for (const l of layers) {
    let prev = -Infinity
    l.forEach((id, i) => {
      const ps = (preds.get(id) ?? [])
        .map((p) => place.get(p))
        .filter((p): p is number => p !== undefined)
      // goals の先のバウンダリ（入る元が 1 つ）は、元の真横
      const single = nodeKind.get(id) === "boundary" && ps.length === 1
      let want = ps.length > 0 ? Math.round(ps.reduce((a, b) => a + b, 0) / ps.length) : i * slot
      if (single && ps[0] !== undefined) want = ps[0]
      const p = Math.max(want, prev + slot)
      place.set(id, p)
      prev = p
    })
  }
  const minPlace = Math.min(0, ...place.values())
  const cells = new Map<string, Cell>()
  const order: string[] = []
  for (const l of layers) {
    for (const id of l) {
      const a = layerStart[layer.get(id) ?? 0] ?? 0
      const b = (place.get(id) ?? 0) - minPlace
      cells.set(id, vertical ? [b, a] : [a, b])
      order.push(id)
    }
  }
  return { cells, order, layers: layerCount }
}
