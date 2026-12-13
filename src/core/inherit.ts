import type { PreviousLayout } from "./data.js"
import { compareStrings, type Diagram } from "./model.js"

/**
 * 入れ替わった記号（SPEC 6.3 節）: 今のファイルから無くなった記号と、新しい記号が、同じ種類で、つながる相手
 * （線の向こうの記号の id の組）が同じなら、同じ記号が名前を変えたものと見る。新しい id から、前の id。
 * 当てはまる組が 1 つに決まらないものは、入れない。相手が入れ替わったもの（シーンの名前を変えたときの、
 * goals の先の「（元の画面）」など）も見分けられるよう、見つかった組で、前の相手の id を読み替えて、繰り返す。
 * エンティティは見ない（コントロールの近くに置き直す）
 */
export function renamedNodes(diagram: Diagram, previous: PreviousLayout): Map<string, string> {
  const renames = new Map<string, string>()
  const prevEdges = previous.edges ?? []
  if (prevEdges.length === 0) return renames
  const now = new Map(diagram.nodes.map((n) => [n.id, n.kind]))
  const added = diagram.nodes
    .filter((n) => n.kind !== "entity" && !previous.nodes.has(n.id))
    .map((n) => n.id)
  const gone = [...previous.nodes]
    .filter(([id, p]) => p.kind !== "entity" && !now.has(id))
    .map(([id]) => id)
  if (added.length === 0 || gone.length === 0) return renames

  const neighbors = (edges: readonly (readonly [string, string])[]): Map<string, Set<string>> => {
    const out = new Map<string, Set<string>>()
    const link = (a: string, b: string): void => {
      const set = out.get(a) ?? new Set<string>()
      set.add(b)
      out.set(a, set)
    }
    for (const [a, b] of edges) {
      if (a === b) continue
      link(a, b)
      link(b, a)
    }
    return out
  }
  const newNeighbors = neighbors(diagram.edges.map((e) => [e.from, e.to] as const))
  const oldNeighbors = neighbors(prevEdges)

  // 初めは、相手の組が同じものだけ。見つからなくなったら、まだ組の決まらない、入れ替わった相手どうし
  // （シーンの名前を変えた goals と、その先の「（元の画面）」）を、数だけ合わせて見る
  let loose = false
  for (;;) {
    /** 前の id を、見つかった組で、新しい id に読み替える */
    const forward = new Map<string, string>()
    for (const [n, o] of renames) forward.set(o, n)
    const matched = new Set(renames.values())
    const openNew = new Set(added.filter((id) => !renames.has(id)))
    const openOld = new Set(gone.filter((id) => !matched.has(id)))
    const keyOf = (
      kind: string,
      set: ReadonlySet<string> | undefined,
      open: ReadonlySet<string>,
      map: boolean
    ): string | null => {
      if (!set || set.size === 0) return null
      const ids = [...set].map((id) => (map ? (forward.get(id) ?? id) : id))
      const known = loose ? ids.filter((id) => !open.has(id)) : ids
      const unknown = ids.length - known.length
      if (known.length === 0) return null
      return `${kind}\n${String(unknown)}\n${known.sort(compareStrings).join("\n")}`
    }
    const byKeyNew = new Map<string, string[]>()
    for (const id of openNew) {
      const key = keyOf(now.get(id) ?? "", newNeighbors.get(id), openNew, false)
      if (key !== null) byKeyNew.set(key, [...(byKeyNew.get(key) ?? []), id])
    }
    const byKeyOld = new Map<string, string[]>()
    for (const id of openOld) {
      const key = keyOf(previous.nodes.get(id)?.kind ?? "", oldNeighbors.get(id), openOld, true)
      if (key !== null) byKeyOld.set(key, [...(byKeyOld.get(key) ?? []), id])
    }
    let found = false
    for (const [key, news] of [...byKeyNew].sort((a, b) => compareStrings(a[0], b[0]))) {
      const olds = byKeyOld.get(key)
      const n = news[0]
      const o = olds?.[0]
      if (news.length !== 1 || olds?.length !== 1 || n === undefined || o === undefined) continue
      renames.set(n, o)
      found = true
      // 緩い見方で 1 組見つけたら、相手の組が同じものの見方に戻る
      if (loose) break
    }
    if (found) {
      loose = false
      continue
    }
    if (loose) return renames
    loose = true
  }
}

/**
 * 入れ替わった記号の、前の位置（升、名前の側）と、その線の文字の t を、新しい id で引けるようにした、引き継ぐ位置
 * （SPEC 6.3 節）。入れ替わりが無ければ、そのまま
 */
export function withRenames(diagram: Diagram, previous: PreviousLayout): PreviousLayout {
  const renames = renamedNodes(diagram, previous)
  if (renames.size === 0) return previous
  const back = (id: string): string => renames.get(id) ?? id
  const forward = new Map<string, string>()
  for (const [n, o] of renames) forward.set(o, n)
  const nodes = new Map(previous.nodes)
  const above = new Set(previous.above)
  const sides = new Map(previous.sides)
  for (const [n, o] of renames) {
    const p = previous.nodes.get(o)
    if (!p) continue
    nodes.delete(o)
    nodes.set(n, p)
    if (above.delete(o)) above.add(n)
    const side = sides.get(o)
    if (side !== undefined) {
      sides.delete(o)
      sides.set(n, side)
    }
  }
  const t = new Map(previous.t)
  for (const edge of diagram.edges) {
    const from = back(edge.from)
    const to = back(edge.to)
    if (from === edge.from && to === edge.to) continue
    const value = previous.t.get(`label:${from}->${to}`)
    const id = `label:${edge.id}`
    if (value !== undefined && !t.has(id)) t.set(id, value)
  }
  const entities = new Map<string, readonly string[]>()
  for (const [id, controls] of previous.entities) {
    entities.set(
      id,
      controls.map((c) => forward.get(c) ?? c)
    )
  }
  return { ...previous, nodes, above, sides, t, entities }
}
