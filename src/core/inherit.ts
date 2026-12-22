import type { PreviousLayout } from "./data.js"
import { compareStrings, type Diagram } from "./model.js"

/** 記号の id の、コース（`control:basics/…` の `basics`、`boundary:呼び出し箇所なし@alternatives/…` の `alternatives`） */
function courseOf(id: string): string | null {
  const m = /(?:^[a-z]+:|@)(basics|alternatives|goals)\//.exec(id)
  return m ? (m[1] ?? null) : null
}

/** 記号から出る線と、入る線（向こうの記号の id と、基本コースの線か） */
interface Link {
  readonly dir: "out" | "in"
  readonly other: string
  readonly basics: boolean
}

function linksOf(edges: readonly (readonly [string, string, boolean?])[]): Map<string, Link[]> {
  const out = new Map<string, Link[]>()
  const add = (id: string, link: Link): void => {
    const list = out.get(id) ?? []
    list.push(link)
    out.set(id, list)
  }
  for (const [from, to, basics] of edges) {
    if (from === to) continue
    add(from, { dir: "out", other: to, basics: basics === true })
    add(to, { dir: "in", other: from, basics: basics === true })
  }
  return out
}

/**
 * 入れ替わった記号（SPEC 6.3 節）: 今のファイルから無くなった記号と、新しい記号が、同じ種類で、つながる相手
 * （線の向こうの記号の id の組）が同じなら、同じ記号が名前を変えたものと見る。新しい id から、前の id。
 * 当てはまる組が 1 つに決まらないものは、入れない。相手が入れ替わったもの（シーンの名前を変えたときの、
 * goals の先の「（元の画面）」など）も見分けられるよう、見つかった組で、前の相手の id を読み替えて、繰り返す。
 * それでも決まらないもの（いくつものシーンの名前を、まとめて変えた並び）は、決まった組から、つながりをたどって
 * 広げる（specifications/layout.md の 2.1 節）。エンティティは見ない（withRenames が、持ち主のコントロールで継ぐ）
 */
export function renamedNodes(diagram: Diagram, previous: PreviousLayout): Map<string, string> {
  const renames = new Map<string, string>()
  const prevEdges = previous.edges ?? []
  if (prevEdges.length === 0) return renames
  const now = new Map(diagram.nodes.map((n) => [n.id, n.kind]))
  const added = diagram.nodes
    .filter((n) => n.kind !== "entity" && !previous.nodes.has(n.id))
    .map((n) => n.id)
    .sort(compareStrings)
  const gone = [...previous.nodes]
    .filter(([id, p]) => p.kind !== "entity" && !now.has(id))
    .map(([id]) => id)
    .sort(compareStrings)
  if (added.length === 0 || gone.length === 0) return renames

  const neighbors = (edges: readonly (readonly [string, string, boolean?])[]) => {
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
  const newEdges = diagram.edges.map((e) => [e.from, e.to, e.basics] as const)
  const newNeighbors = neighbors(newEdges)
  const oldNeighbors = neighbors(prevEdges)
  const newLinks = linksOf(newEdges)
  const oldLinks = linksOf(prevEdges)

  // 初めは、相手の組が同じものだけ。見つからなくなったら、まだ組の決まらない、入れ替わった相手どうし
  // （シーンの名前を変えた goals と、その先の「（元の画面）」）を、数だけ合わせて見る。それでも見つからなければ、
  // 決まった組から、つながりをたどる（向き、基本コースの線か、コースまで見る）
  let loose = false
  for (;;) {
    /** 前の id を、見つかった組で、新しい id に読み替える */
    const forward = new Map<string, string>()
    for (const [n, o] of renames) forward.set(o, n)
    const matched = new Set(renames.values())
    const openNew = new Set(added.filter((id) => !renames.has(id)))
    const openOld = new Set(gone.filter((id) => !matched.has(id)))
    if (openNew.size === 0 || openOld.size === 0) return renames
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
    if (!loose) {
      loose = true
      continue
    }
    // つながりをたどる: 決まった相手から、1 組だけ当てて、初めの見方に戻る
    const pair = traced(openNew, openOld, forward)
    if (pair === null) return renames
    renames.set(pair[0], pair[1])
    loose = false
  }

  /**
   * まとめて名前を変えたときの当て方（specifications/layout.md の 2.1 節）: 同じ種類、同じコース、組の決まった相手
   * （読み替えたあとの id）と、その線の向き、基本コースの線か、が同じ、組の決まっていない相手の数が、向きごとに同じ。
   * 決まった相手が 1 つも無いものは、当てない。当てはまる組が、ちょうど 1 つに決まるもののうち、新しい id の順で初めの組
   */
  function traced(
    openNew: ReadonlySet<string>,
    openOld: ReadonlySet<string>,
    forward: ReadonlyMap<string, string>
  ): [string, string] | null {
    const signature = (
      kind: string,
      id: string,
      links: readonly Link[] | undefined,
      open: ReadonlySet<string>,
      map: boolean
    ): string | null => {
      const known: string[] = []
      let unknownOut = 0
      let unknownIn = 0
      for (const link of links ?? []) {
        if (open.has(link.other)) {
          if (link.dir === "out") unknownOut++
          else unknownIn++
          continue
        }
        const other = map ? (forward.get(link.other) ?? link.other) : link.other
        known.push(`${link.dir}\t${link.basics ? "1" : "0"}\t${other}`)
      }
      if (known.length === 0) return null
      return [
        kind,
        courseOf(id) ?? "",
        String(unknownOut),
        String(unknownIn),
        ...known.sort(compareStrings)
      ].join("\n")
    }
    const byNew = new Map<string, string[]>()
    const keyOfNew = new Map<string, string>()
    for (const id of openNew) {
      const key = signature(now.get(id) ?? "", id, newLinks.get(id), openNew, false)
      if (key === null) continue
      keyOfNew.set(id, key)
      byNew.set(key, [...(byNew.get(key) ?? []), id])
    }
    const byOld = new Map<string, string[]>()
    for (const id of openOld) {
      const kind = previous.nodes.get(id)?.kind ?? ""
      const key = signature(kind, id, oldLinks.get(id), openOld, true)
      if (key !== null) byOld.set(key, [...(byOld.get(key) ?? []), id])
    }
    // 新しい id の順（openNew は、id の順に並べてある）
    for (const id of openNew) {
      const key = keyOfNew.get(id)
      if (key === undefined) continue
      const news = byNew.get(key) ?? []
      const olds = byOld.get(key) ?? []
      const o = olds[0]
      if (news.length === 1 && olds.length === 1 && o !== undefined) return [id, o]
    }
    return null
  }
}

/** エンティティの id（`entity:<名前>@<コース>/<シーンの鍵>`）の、名前と、持ち主のコントロールの id */
function entityOwnerOf(id: string): { name: string; owner: string } | null {
  const m = /^entity:(.*?)@((?:basics|alternatives|goals)\/.*)$/.exec(id)
  if (!m || m[1] === undefined || m[2] === undefined) return null
  return { name: m[1], owner: `control:${m[2]}` }
}

/**
 * `static authorizations` の鍵から作ったアクター（SPEC 4.12.1 節）の、前の位置を、新しい id で引けるようにした、引き継ぐ位置。
 * 新しい id が今のファイルに無く、前の決め方で付くはずだった id（diagram.formerIds）の記号が今のファイルにあり、新しい図に
 * 無ければ、その位置（升、名前の側）と、その記号の線の文字の t を継ぐ。同じ前の id を 2 つ以上の新しい記号が指すなら、
 * 初めの 1 つだけ。1 つの新しい記号に、前の id の候補が 2 つ以上あれば、今のファイルにある初めのもの
 */
export function withFormerIds(diagram: Diagram, previous: PreviousLayout): PreviousLayout {
  const pairs = diagram.formerIds ?? []
  if (pairs.length === 0) return previous
  const now = new Set(diagram.nodes.map((n) => n.id))
  /** 前の id から、新しい id */
  const forward = new Map<string, string>()
  const taken = new Set<string>()
  for (const [n, o] of pairs) {
    if (taken.has(n) || forward.has(o) || previous.nodes.has(n) || now.has(o)) continue
    if (previous.nodes.get(o)?.kind !== "actor") continue
    forward.set(o, n)
    taken.add(n)
  }
  if (forward.size === 0) return previous
  const re = (id: string): string => forward.get(id) ?? id
  const nodes = new Map([...previous.nodes].map(([id, p]) => [re(id), p] as const))
  const above = new Set([...previous.above].map(re))
  const sides = new Map([...previous.sides].map(([id, side]) => [re(id), side] as const))
  // 線の文字の id は `label:<元>-><先>`。アクターは、いつも線の元
  const t = new Map<string, number>()
  for (const [id, value] of previous.t) {
    let key = id
    for (const [o, n] of forward) {
      if (id.startsWith(`label:${o}->`)) key = `label:${n}->${id.slice(`label:${o}->`.length)}`
    }
    if (!t.has(key)) t.set(key, value)
  }
  const edges = previous.edges?.map(([from, to, basics]): readonly [string, string, boolean] => [
    re(from),
    re(to),
    basics === true
  ])
  return { ...previous, nodes, above, sides, t, ...(edges === undefined ? {} : { edges }) }
}

/** 入れ替わりを読み替えた、引き継ぐ位置と、当てた組（前の id と、新しい id。新しい id の順） */
export interface RenamedLayout {
  readonly previous: PreviousLayout
  readonly renames: readonly (readonly [string, string])[]
}

/**
 * 入れ替わった記号の、前の位置（升、名前の側）と、その線の文字の t を、新しい id で引けるようにした、引き継ぐ位置
 * （SPEC 6.3 節）。エンティティは、持ち主のコントロール（id の `@` の後ろ）の組が決まったものを、新しい持ち主の id
 * に読み替える（名前が同じもの）。入れ替わりが無ければ、そのまま
 */
export function withRenames(diagram: Diagram, given: PreviousLayout): RenamedLayout {
  const previous = withFormerIds(diagram, given)
  const renames = renamedNodes(diagram, previous)
  if (renames.size === 0) return { previous, renames: [] }
  const back = (id: string): string => renames.get(id) ?? id
  const forward = new Map<string, string>()
  for (const [n, o] of renames) forward.set(o, n)
  // エンティティ: 持ち主のコントロールが入れ替わったもの（読み替えた id が、前のファイルに無いときだけ）
  const all = new Map(renames)
  for (const id of [...previous.entities.keys()].sort(compareStrings)) {
    const e = entityOwnerOf(id)
    const owner = e === null ? undefined : forward.get(e.owner)
    if (e === null || owner === undefined || !previous.nodes.has(id)) continue
    const next = `entity:${e.name}@${owner.replace(/^control:/, "")}`
    if (previous.nodes.has(next) || all.has(next)) continue
    all.set(next, id)
  }
  const nodes = new Map(previous.nodes)
  const above = new Set(previous.above)
  const sides = new Map(previous.sides)
  for (const [n, o] of all) {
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
  const entityBack = new Map<string, string>()
  for (const [n, o] of all) if (o.startsWith("entity:")) entityBack.set(o, n)
  const entities = new Map<string, readonly string[]>()
  for (const [id, controls] of previous.entities) {
    entities.set(
      entityBack.get(id) ?? id,
      controls.map((c) => forward.get(c) ?? c)
    )
  }
  const pairs = [...all].map(([n, o]) => [o, n] as const).sort((a, b) => compareStrings(a[1], b[1]))
  return { previous: { ...previous, nodes, above, sides, t, entities }, renames: pairs }
}
