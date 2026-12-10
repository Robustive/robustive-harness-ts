import {
  compareStrings,
  type Diagram,
  type DiagramEdge,
  type DiagramNode,
  type Direction,
  type NodeKind,
  type PlacementStep,
  type SceneDef,
  type UsecaseDef
} from "./model.js"

/** `@actor` の無い `ユーザは` のシーンのアクター（SPEC 4.2 節） */
export const DEFAULT_ACTOR = "ユーザ"

export interface BuildResult {
  readonly diagram: Diagram
  /** 標準エラーに出す警告（決まった順） */
  readonly warnings: readonly string[]
}

interface MutableEdge {
  from: string
  to: string
  labels: string[]
  basics: boolean
  arrow: boolean
}

/** シーンが、図のどの記号に当たるか */
interface SceneEnds {
  /** 入る線の先 */
  readonly entry: string
  /** 出る線の元 */
  readonly exit: string
  /** `ユーザは` のシーンのアクター */
  readonly actor: string | null
  /** goals のコントロールの先に置くバウンダリ（SPEC 4.6 節） */
  readonly goalBoundary: string | null
}

/** `@boundary` の無い goals の先に置くバウンダリの名前（SPEC 4.6 節） */
export const SAME_SCREEN = "（元の画面）"

function sceneLabel(scene: SceneDef): string {
  return `${scene.course}/${scene.key}`
}

/**
 * Scenes の定義から、記号と線の一覧を組み立てる（SPEC 4 節、5 節）。
 * つながりは、basics の並びと、`@from` だけから作る（behavior を読むのは T-2）。
 */
export function buildDiagram(usecase: UsecaseDef): BuildResult {
  const warnings: string[] = []
  const nodes = new Map<string, DiagramNode>()
  const edges = new Map<string, MutableEdge>()

  const addNode = (kind: NodeKind, name: string, label: string, idName = name): string => {
    const id = `${kind}:${idName}`
    if (!nodes.has(id)) nodes.set(id, { id, kind, label })
    return id
  }

  const addEdge = (
    from: string,
    to: string,
    label: string | null,
    basics: boolean,
    arrow = true
  ): void => {
    if (from === to) return
    const id = `${from}->${to}`
    const edge = edges.get(id)
    if (edge) {
      if (label !== null && !edge.labels.includes(label)) edge.labels.push(label)
      edge.basics = edge.basics || basics
      return
    }
    edges.set(id, { from, to, labels: label === null ? [] : [label], basics, arrow })
  }

  // シーンの鍵から、シーンを引く（`@from` のため）。同じ鍵が 2 つのコースにあれば、basics、alternatives、goals の順で先のもの
  const byKey = new Map<string, SceneDef>()
  for (const scene of usecase.scenes) if (!byKey.has(scene.key)) byKey.set(scene.key, scene)

  // 各シーンの入る所と出る所（`@from` の元が、あとのコースにあってもよいよう、先に全部決める）
  const basicsScenes = usecase.scenes.filter((s) => s.course === "basics")
  const sources = new Map<SceneDef, SceneDef[]>()
  for (const scene of usecase.scenes) {
    const found: SceneDef[] = []
    for (const key of scene.from) {
      const src = byKey.get(key)
      if (src) found.push(src)
      else warnings.push(`${sceneLabel(scene)}: @from のシーン「${key}」が見つからない`)
    }
    sources.set(scene, found)
  }
  const hasIncoming = (scene: SceneDef): boolean =>
    (scene.course === "basics" && basicsScenes.indexOf(scene) > 0) ||
    (sources.get(scene)?.length ?? 0) > 0

  const ends = new Map<SceneDef, SceneEnds>()
  for (const scene of usecase.scenes) {
    // 条件の文字は、入る線に出す。入る線が無ければ、条件ごと、記号や線の文字に出す（条件を落とさない）
    const shown = hasIncoming(scene) ? scene.body : scene.key
    if (scene.course === "goals") {
      // goals は、コントロールと、その先のバウンダリ。`@boundary` が無ければ、シーンごとの「（元の画面）」
      const id = addNode("control", scene.key, shown, `${scene.course}/${scene.key}`)
      const boundary =
        scene.boundary !== null
          ? addNode("boundary", scene.boundary, scene.boundary)
          : addNode("boundary", SAME_SCREEN, SAME_SCREEN, `${scene.course}/${scene.key}`)
      ends.set(scene, { entry: id, exit: id, actor: null, goalBoundary: boundary })
    } else if (scene.subject === "user") {
      const actor = addNode("actor", scene.actor ?? DEFAULT_ACTOR, scene.actor ?? DEFAULT_ACTOR)
      const name = scene.boundary ?? usecase.name
      const boundary = addNode("boundary", name, name)
      addEdge(actor, boundary, shown, scene.course === "basics")
      ends.set(scene, { entry: boundary, exit: boundary, actor, goalBoundary: null })
    } else {
      if (scene.subject === "unknown") {
        warnings.push(
          `${sceneLabel(scene)}: 主語（ユーザは、システムは、サービスは）が無いので、コントロールとして出す`
        )
      }
      const id = addNode("control", scene.key, shown, `${scene.course}/${scene.key}`)
      ends.set(scene, { entry: id, exit: id, actor: null, goalBoundary: null })
    }
  }
  const endsOf = (scene: SceneDef): SceneEnds => {
    const e = ends.get(scene)
    if (!e) throw new Error(`内部の誤り: ${sceneLabel(scene)} の記号が無い`)
    return e
  }

  // basics の並び（緑の線）
  for (let i = 1; i < basicsScenes.length; i++) {
    const prev = basicsScenes[i - 1]
    const cur = basicsScenes[i]
    if (!prev || !cur) continue
    addEdge(endsOf(prev).exit, endsOf(cur).entry, cur.condition, true)
  }

  // `@from`（黒の線）
  for (const scene of usecase.scenes) {
    for (const src of sources.get(scene) ?? []) {
      addEdge(endsOf(src).exit, endsOf(scene).entry, scene.condition, false)
    }
    if (scene.course !== "basics" && scene.from.length === 0) {
      warnings.push(`${sceneLabel(scene)}: @from が無いので、線なしで置く`)
    }
  }

  // goals のコントロールから、その先のバウンダリへ。文字は付けず、色は入る線に合わせる（緑が 1 本でもあれば緑）
  for (const scene of usecase.scenes) {
    const e = endsOf(scene)
    if (e.goalBoundary === null) continue
    const basics = [...edges.values()].some((x) => x.to === e.entry && x.basics)
    addEdge(e.entry, e.goalBoundary, null, basics)
  }

  // エンティティ（引数の `@entity`）。コントロールとだけ、つなぐ。
  // 記号と線は、ここでは作らない。同じ名前を共有するか分けるかは、置き方が決める（SPEC 4.5 節）
  const sceneEntities = new Map<SceneDef, string[]>()
  for (const scene of usecase.scenes) {
    for (const ref of scene.entities) {
      const e = endsOf(scene)
      const isControl = nodes.get(e.entry)?.kind === "control"
      if (!isControl) {
        warnings.push(
          `${sceneLabel(scene)}: 引数「${ref.param}」の @entity は、コントロールでないシーンなので出さない`
        )
        continue
      }
      const names = sceneEntities.get(scene) ?? []
      if (!names.includes(ref.name)) sceneEntities.set(scene, [...names, ref.name])
    }
  }

  const placementOrder = planPlacement(usecase, endsOf, sources, sceneEntities, nodes)

  const sortedNodes = [...nodes.values()].sort((a, b) => compareStrings(a.id, b.id))
  const sortedEdges: DiagramEdge[] = [...edges.entries()]
    .sort(([a], [b]) => compareStrings(a, b))
    .map(([id, e]) => ({
      id,
      from: e.from,
      to: e.to,
      labels: e.labels,
      basics: e.basics,
      arrow: e.arrow
    }))

  return {
    diagram: {
      usecase: usecase.name,
      nodes: sortedNodes,
      edges: sortedEdges,
      placementOrder
    },
    warnings
  }
}

/** 初めの置き方の順と、近くに置く記号を決める（SPEC 6.2 節） */
function planPlacement(
  usecase: UsecaseDef,
  endsOf: (scene: SceneDef) => SceneEnds,
  sources: ReadonlyMap<SceneDef, readonly SceneDef[]>,
  /** シーンが使うエンティティの名前（書かれた順、重なり無し） */
  sceneEntities: ReadonlyMap<SceneDef, readonly string[]>,
  nodes: ReadonlyMap<string, DiagramNode>
): PlacementStep[] {
  const steps: PlacementStep[] = []
  const planned = new Set<string>()
  const plan = (id: string, anchor: string | null, direction: Direction) => {
    if (planned.has(id)) return
    planned.add(id)
    steps.push({ kind: "node", id, anchor, direction })
  }

  /**
   * シーンの記号を置く。アクターは、初めて出るときに、バウンダリの左（前に何も無ければ）か下。
   * エンティティは、そのシーンのすぐあとに置く（あとで置くと、空いた升が遠くなる）
   */
  const planScene = (scene: SceneDef, anchor: string | null, direction: Direction) => {
    const e = endsOf(scene)
    if (e.actor !== null && !planned.has(e.actor)) {
      if (anchor === null) {
        plan(e.actor, null, "right")
        plan(e.entry, e.actor, "right")
      } else {
        plan(e.entry, anchor, direction)
        plan(e.actor, e.entry, "down")
      }
    } else {
      plan(e.entry, anchor, direction)
    }
    if (e.goalBoundary !== null) plan(e.goalBoundary, e.entry, "right")
    for (const name of sceneEntities.get(scene) ?? []) {
      steps.push({ kind: "entity", name, control: e.entry })
    }
  }

  // 基本コースを、1 つの行に、左から右へ
  let prevExit: string | null = null
  for (const scene of usecase.scenes) {
    if (scene.course !== "basics") continue
    planScene(scene, prevExit, "right")
    prevExit = endsOf(scene).exit
  }

  // 代替コースと goals: 元のシーンが置かれたものから。元が basics なら右下、そうでなければ右
  const pending = usecase.scenes.filter((s) => s.course !== "basics")
  const firstSource = (scene: SceneDef): SceneDef | null => sources.get(scene)?.[0] ?? null
  let progressed = true
  while (pending.length > 0 && progressed) {
    progressed = false
    for (let i = 0; i < pending.length; i++) {
      const scene = pending[i]
      if (!scene) continue
      const src = firstSource(scene)
      if (src === null || !planned.has(endsOf(src).exit)) continue
      const direction = scene.course === "goals" || src.course !== "basics" ? "right" : "rightDown"
      planScene(scene, endsOf(src).exit, direction)
      pending.splice(i, 1)
      i--
      progressed = true
    }
  }
  // 元の無いもの（と、元が置けないもの）は、下の行に
  for (const scene of pending) planScene(scene, null, "right")

  // 漏れ（無いはず）は、id の順で
  const rest = [...nodes.keys()].filter((id) => !planned.has(id)).sort(compareStrings)
  for (const id of rest) plan(id, null, "right")

  return steps
}
