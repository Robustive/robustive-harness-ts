import type { DataRow } from "./data.js"
import {
  ACTOR_ROW_MARK,
  compareStrings,
  endBaseOf,
  type Diagram,
  type DiagramEdge,
  type DiagramNode,
  type PlacementStep
} from "./model.js"

/**
 * 何か所からも入る終わりのシーンを、入る元ごとの記号に分ける（SPEC 5.5 節）。図の組み立てのあとの、
 * 記号と線の付け替えだけ（文の処理。フォルダも何も読まない）。
 *
 * 終わりのシーン: 出る線が、先の無いバウンダリ（goals の先の画面）へだけか、出る線の無いコントロール。
 * 入る線が 2 本以上あれば、入る元ごとに、コントロールを 1 つずつ置き、先のバウンダリも、記号ごとに持つ。
 * 1 つめは、元の id のまま。2 つめからは `<id>#<n>`（アクターの分けた形と同じ考え方）
 */

/** 図のファイルにある、終わりのシーンの形（作り直しで引き継ぐ） */
export interface EndShape {
  /** まとめた形で持つ（入る線が 2 本以上あるのに、分けていない）コントロールの id */
  readonly merged: ReadonlySet<string>
  /** 分けた形の、入る元ごとの記号の id（`<1 つめのコントロールの id>\n<入る元の id>` から） */
  readonly copies: ReadonlyMap<string, string>
}

/** 何も引き継がない形（全部、分ける） */
export const NO_END_SHAPE: EndShape = { merged: new Set(), copies: new Map() }

/** 終わりのシーンの記号の、1 つの分け方 */
export interface EndGroup {
  /** 1 つめのコントロールの id */
  readonly control: string
  /** 先のバウンダリ（goals）。無ければ null */
  readonly boundary: string | null
  /** 入る元（記号の id） */
  readonly origins: readonly string[]
}

const sceneOf = (control: string): string => control.slice("control:".length)

/** 分けた記号の、n 番めのコントロールの id（n は 2 から） */
export function endCopyId(control: string, n: number): string {
  return `${control}${ACTOR_ROW_MARK}${String(n)}`
}

/** 分けた記号の、n 番めの先のバウンダリの id（n は 2 から）。endBaseOf で、元のバウンダリに戻る */
export function endBoundaryCopyId(control: string, boundary: string, n: number): string {
  const scene = sceneOf(control)
  const own = boundary === `boundary:${scene}`
  return `${boundary}${own ? "" : `@${scene}`}${ACTOR_ROW_MARK}${String(n)}`
}

/**
 * 図の、終わりのシーンのコントロールと、その入る元（分ける前の、まとめた形の図から。分けた記号は、
 * 1 つめに読み替えて数える）。入る元が 2 つ以上のものだけ。id の順
 */
export function endGroupsOf(diagram: Pick<Diagram, "nodes" | "edges">): EndGroup[] {
  const kind = new Map(diagram.nodes.map((n) => [n.id, n.kind]))
  const base = (id: string): string => endBaseOf(id) ?? id
  const out = new Map<string, string[]>()
  const inc = new Map<string, string[]>()
  for (const e of diagram.edges) {
    const from = base(e.from)
    const to = base(e.to)
    out.set(from, [...(out.get(from) ?? []), to])
    if (!(inc.get(to) ?? []).includes(e.from)) inc.set(to, [...(inc.get(to) ?? []), e.from])
  }
  const groups: EndGroup[] = []
  for (const node of diagram.nodes) {
    if (node.kind !== "control" || endBaseOf(node.id) !== null) continue
    const targets = [...new Set(out.get(node.id) ?? [])]
    // goals は、先のバウンダリへの 1 本だけ。代替コースは、出る線が無い（次のシーンへ進まない）
    const goal = sceneOf(node.id).startsWith("goals/")
    const target = targets[0]
    if (goal ? targets.length !== 1 || kind.get(target ?? "") !== "boundary" : targets.length > 0) {
      continue
    }
    // 入る元（分けた記号からの線も、元は元のまま）。分けた記号への線は、元の記号への線として数える
    const origins = [...new Set((inc.get(node.id) ?? []).map(base))].filter((o) => o !== node.id)
    if (origins.length < 2) continue
    groups.push({
      control: node.id,
      boundary: target ?? null,
      origins: origins.sort(compareStrings)
    })
  }
  return groups.sort((a, b) => compareStrings(a.control, b.control))
}

/** 図のファイルのデータの行から、終わりのシーンの形（どれをまとめ、どれを分けているか） */
export function endShapeOf(rows: readonly DataRow[]): EndShape {
  const nodes: DiagramNode[] = rows
    .filter((r) => r.kind === "control" || r.kind === "boundary")
    .map((r) => ({ id: r.id, kind: r.kind as "control" | "boundary", label: r.label ?? r.id }))
  const edges: DiagramEdge[] = rows.flatMap((r) =>
    r.kind === "edge" && r.from !== undefined && r.to !== undefined
      ? [{ id: r.id, from: r.from, to: r.to, labels: [], basics: false, arrow: true }]
      : []
  )
  const merged = new Set<string>()
  const copies = new Map<string, string>()
  const splitControls = new Set(
    rows.flatMap((r) => {
      const base = r.kind === "control" ? endBaseOf(r.id) : null
      return base === null ? [] : [base]
    })
  )
  for (const g of endGroupsOf({ nodes, edges })) {
    if (!splitControls.has(g.control)) merged.add(g.control)
  }
  // 分けた形の、入る元ごとの記号の割り当て（1 つめの記号への線も）
  for (const e of edges) {
    const target = endBaseOf(e.to) ?? e.to
    if (!splitControls.has(target)) continue
    copies.set(`${target}\n${e.from}`, e.to)
  }
  return { merged, copies }
}

/**
 * 終わりのシーンを、入る元ごとの記号に分ける（SPEC 5.5 節）。shape は、引き継ぐ形（まとめたもの、分けた記号の
 * id の割り当て）。割り当ての無い元は、1 つめを、先に置く元（置く順の早いもの）に、ほかを、置く順に、2 から
 */
export function splitEnds(diagram: Diagram, shape: EndShape = NO_END_SHAPE): Diagram {
  const groups = endGroupsOf(diagram).filter((g) => !shape.merged.has(g.control))
  if (groups.length === 0) return diagram
  const nodes = new Map(diagram.nodes.map((n) => [n.id, n]))
  const edges = new Map(diagram.edges.map((e) => [e.id, e]))
  const steps = [...diagram.placementOrder]
  const stepIndex = (id: string): number => steps.findIndex((s) => s.kind === "node" && s.id === id)
  for (const g of groups) {
    const control = nodes.get(g.control)
    if (!control) continue
    const order = (o: string): number => {
      const i = stepIndex(o)
      return i < 0 ? Number.MAX_SAFE_INTEGER : i
    }
    const origins = [...g.origins].sort((a, b) => order(a) - order(b) || compareStrings(a, b))
    // 引き継ぐ割り当て、なければ 1 つめから
    const assigned = new Map<string, string>()
    const used = new Set<string>()
    for (const o of origins) {
      const id = shape.copies.get(`${g.control}\n${o}`)
      if (id !== undefined && !used.has(id) && (id === g.control || endBaseOf(id) === g.control)) {
        assigned.set(o, id)
        used.add(id)
      }
    }
    let n = 2
    for (const o of origins) {
      if (assigned.has(o)) continue
      if (!used.has(g.control)) {
        assigned.set(o, g.control)
        used.add(g.control)
        continue
      }
      while (used.has(endCopyId(g.control, n))) n++
      const id = endCopyId(g.control, n)
      assigned.set(o, id)
      used.add(id)
    }
    const out = g.boundary === null ? null : edges.get(`${g.control}->${g.boundary}`)
    const boundary = g.boundary === null ? null : nodes.get(g.boundary)
    for (const o of origins) {
      const id = assigned.get(o)
      if (id === undefined || id === g.control) continue
      const n = Number(id.slice(id.lastIndexOf(ACTOR_ROW_MARK) + 1))
      const into = edges.get(`${o}->${g.control}`)
      if (!into) continue
      edges.delete(into.id)
      nodes.set(id, { id, kind: "control", label: control.label })
      edges.set(`${o}->${id}`, { ...into, id: `${o}->${id}`, to: id })
      let boundaryId: string | null = null
      if (out && boundary && g.boundary !== null) {
        boundaryId = endBoundaryCopyId(g.control, g.boundary, n)
        nodes.set(boundaryId, { ...boundary, id: boundaryId })
        edges.set(`${id}->${boundaryId}`, {
          ...out,
          id: `${id}->${boundaryId}`,
          from: id,
          to: boundaryId,
          basics: into.basics
        })
      }
      // 置く順: 元と、1 つめの記号の組の、どちらよりもあと。基本コースの並びは、飛ばす（並びの升を取らない）
      let at = Math.max(
        stepIndex(o),
        stepIndex(g.control),
        g.boundary === null ? -1 : stepIndex(g.boundary)
      )
      while (at + 1 < steps.length) {
        const next = steps[at + 1]
        if (next?.kind === "node" && next.main === true) at++
        else break
      }
      const course = sceneOf(g.control).split("/")[0]
      const originMain = steps.some((s) => s.kind === "node" && s.id === o && s.main === true)
      const added: PlacementStep[] = [
        {
          kind: "node",
          id,
          anchor: o,
          direction: course === "goals" || !originMain ? "right" : "rightDown"
        }
      ]
      if (boundaryId !== null) {
        added.push({ kind: "node", id: boundaryId, anchor: id, direction: "right" })
      }
      steps.splice(at + 1, 0, ...added)
    }
    // 1 つめの記号の、先への線の色は、残った入る線に合わせる
    if (out) {
      const kept = [...edges.values()].some((e) => e.to === g.control && e.basics)
      edges.set(out.id, { ...out, basics: kept })
    }
  }
  return {
    ...diagram,
    nodes: [...nodes.values()].sort((a, b) => compareStrings(a.id, b.id)),
    edges: [...edges.values()].sort((a, b) => compareStrings(a.id, b.id)),
    placementOrder: steps
  }
}
