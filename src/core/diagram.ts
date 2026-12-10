import {
  ACTOR_ROW_MARK,
  compareStrings,
  type Diagram,
  type DiagramEdge,
  type DiagramNode,
  type Direction,
  type NodeKind,
  type PlacementStep,
  type SceneDef,
  type UsecaseDef,
  type UsecaseFacts,
  NO_FACTS
} from "./model.js"

/** `@actor` の無い `ユーザは` のシーンのアクター（SPEC 4.2 節） */
export const DEFAULT_ACTOR = "ユーザ"

export interface BuildResult {
  readonly diagram: Diagram
  /** 標準エラーに出す警告（決まった順） */
  readonly warnings: readonly string[]
  /** シーン（`<コース>/<鍵>`）の、入る線の先の記号（2 つ以上の画面が始める `ユーザは` のシーンは、2 つ以上） */
  readonly entries: ReadonlyMap<string, readonly string[]>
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
  /** 入る線の先（`ユーザは` のシーンを、2 つ以上の画面が始めていれば、2 つ以上） */
  readonly entries: readonly string[]
  /** 出る線の元 */
  readonly exits: readonly string[]
  /** `ユーザは` のシーンのアクター */
  readonly actor: string | null
  /** goals のコントロールの先に置くバウンダリ（SPEC 4.6 節） */
  readonly goalBoundary: string | null
  /** `ユーザは` でないシーンを始める画面（コントロールの前に置く） */
  readonly starters: readonly string[]
  /**
   * 画面でない所から始める `ユーザは` のシーン（SPEC 4.4 節）。バウンダリを出さず、アクターから、
   * 次のシーンのコントロールへ、直に線を引く。この値は、その線の文字（シーンの名前）
   */
  readonly direct: string | null
}

/** 同じ操作を始める画面をまとめたバウンダリの、名前のつなぎ（SPEC 5.1 節） */
export const BOUNDARY_JOIN = " / "

/** 画面から呼ばれていない操作の、操作を受けるバウンダリの名前（SPEC 5.2 節） */
export const UNCALLED = "呼び出し箇所なし"

/** `@boundary` も移る先も無い goals の先に置くバウンダリの名前（SPEC 4.6 節） */
export const SAME_SCREEN = "（元の画面）"

function sceneLabel(scene: SceneDef): string {
  return `${scene.course}/${scene.key}`
}

/**
 * 各シーンへ入る元: `@from`（書かれた順）と、behavior から読んだつながり（読んだ順）。重なれば 1 つ。
 * シーンの鍵から、シーンを引く。同じ鍵が 2 つのコースにあれば、basics、alternatives、goals の順で先のもの
 */
export function sceneSources(
  usecase: UsecaseDef,
  facts: UsecaseFacts,
  warnings: string[] | null = null
): Map<SceneDef, SceneDef[]> {
  const byKey = new Map<string, SceneDef>()
  for (const scene of usecase.scenes) if (!byKey.has(scene.key)) byKey.set(scene.key, scene)
  const sources = new Map<SceneDef, SceneDef[]>()
  for (const scene of usecase.scenes) {
    const found: SceneDef[] = []
    for (const key of scene.from) {
      const src = byKey.get(key)
      if (src) found.push(src)
      else warnings?.push(`${sceneLabel(scene)}: @from のシーン「${key}」が見つからない`)
    }
    for (const t of facts.transitions) {
      if (t.to !== scene.key) continue
      const src = byKey.get(t.from)
      if (src) found.push(src)
    }
    sources.set(
      scene,
      found.filter((s, i) => found.indexOf(s) === i)
    )
  }
  return sources
}

/**
 * Scenes の定義と、コードから読んだこと（facts）から、記号と線の一覧を組み立てる（SPEC 4 節、5 節）。
 * つながりは、basics の並び、`@from`、behavior から読んだつながり。
 */
export function buildDiagram(
  usecase: UsecaseDef,
  facts: UsecaseFacts = NO_FACTS,
  /** 分けた図（SPEC 5.1 節）のとき、図に入れるシーン。null なら全部 */
  only: ReadonlySet<SceneDef> | null = null,
  /** 同じ操作を始める画面を、1 つにまとめるか（SPEC 5.1 節。分けるかを決めるときだけ、まとめずに見る） */
  mergeScreens = true,
  /**
   * 同じアクターが 2 つ以上の行の操作をするとき、行ごとにアクターを出すか（分けた形。SPEC 6.2 節）。
   * 2 つめからの行のアクターの id は `actor:<名前>#<n>`（そのアクターの何番めの行か）
   */
  splitActors = false
): BuildResult {
  const warnings: string[] = []
  const inc = (scene: SceneDef): boolean => only === null || only.has(scene)
  const nodes = new Map<string, DiagramNode>()
  const edges = new Map<string, MutableEdge>()
  /** 誤りとして赤で描く記号（入る線の無いシーンと、呼び出し箇所の無いバウンダリ。SPEC 5.2 節） */
  const errorNodes = new Set<string>()

  const addNode = (kind: NodeKind, name: string, label: string, idName = name): string => {
    const id = `${kind}:${idName}`
    if (!nodes.has(id)) nodes.set(id, { id, kind, label })
    return id
  }

  const addEdge = (from: string, to: string, label: string | null, basics: boolean): void => {
    if (from === to) return
    const id = `${from}->${to}`
    const edge = edges.get(id)
    if (edge) {
      if (label !== null && !edge.labels.includes(label)) edge.labels.push(label)
      edge.basics = edge.basics || basics
      return
    }
    edges.set(id, { from, to, labels: label === null ? [] : [label], basics, arrow: true })
  }

  const basicsScenes = usecase.scenes.filter((s) => s.course === "basics")
  const lastBasics = basicsScenes[basicsScenes.length - 1] ?? null
  const sources = sceneSources(usecase, facts, warnings)
  // 画面のファイルの始める呼び出し（バウンダリになる）と、画面でない所の始める呼び出し（SPEC 4.4 節）
  // 同じシーンを 2 つ以上の画面が始めるときは、1 つのバウンダリにまとめる（SPEC 5.1 節）。
  // 名前は ` / ` で、id は `+` でつなぐ。順は `Boundaries` の鍵の並び、たどれない画面は後ろに名前の順
  const triggersOf = (scene: SceneDef): { name: string; idName: string }[] => {
    const screens: { name: string; idName: string; order: number | null }[] = []
    for (const t of facts.triggers) {
      if (t.scene !== scene.key || !t.screen) continue
      const idName = t.key ?? t.boundary
      if (screens.some((o) => o.idName === idName)) continue
      screens.push({
        name: t.boundary,
        idName,
        order: t.key === undefined ? null : (t.order ?? null)
      })
    }
    if (screens.length <= 1 || !mergeScreens) {
      return screens.map(({ name, idName }) => ({ name, idName }))
    }
    screens.sort((a, b) => {
      if (a.order !== null && b.order !== null) {
        return a.order - b.order || compareStrings(a.idName, b.idName)
      }
      if (a.order !== null) return -1
      if (b.order !== null) return 1
      return compareStrings(a.name, b.name) || compareStrings(a.idName, b.idName)
    })
    return [
      {
        name: screens.map((x) => x.name).join(BOUNDARY_JOIN),
        idName: screens.map((x) => x.idName).join("+")
      }
    ]
  }
  const startedElsewhere = (scene: SceneDef): boolean =>
    facts.triggers.some((t) => t.scene === scene.key && !t.screen)
  // 入る線があるか（`ユーザは` でないシーンを始める画面からの線も、入る線）。
  // `ユーザは` のシーンへは、basics の並びの順では、線を引かない（いつも始まり。SPEC 5.2 節）
  const hasIncoming = (scene: SceneDef): boolean =>
    (scene.course === "basics" && basicsScenes.indexOf(scene) > 0 && scene.subject !== "user") ||
    (sources.get(scene)?.length ?? 0) > 0 ||
    (scene.subject !== "user" && triggersOf(scene).length > 0)

  /** 基本コースの、図に入れる操作（行。SPEC 6.2 節） */
  const operations = basicsScenes.filter((s) => s.subject === "user" && inc(s))
  /** アクターの記号の id の名前。分けた形では、2 つめからの行は `<名前>#<n>` */
  const actorIdName = (scene: SceneDef, name: string): string => {
    const index = operations.indexOf(scene)
    if (!splitActors || index < 0) return name
    const n =
      operations.slice(0, index).filter((s) => (s.actor ?? DEFAULT_ACTOR) === name).length + 1
    return n >= 2 ? `${name}${ACTOR_ROW_MARK}${String(n)}` : name
  }

  const ends = new Map<SceneDef, SceneEnds>()
  for (const scene of usecase.scenes) {
    if (!inc(scene)) continue
    // 条件の文字は、入る線に出す。入る線が無ければ、条件ごと、記号や線の文字に出す（条件を落とさない）
    const shown = hasIncoming(scene) ? scene.body : scene.key
    if (scene.subject === "user" && scene.course !== "goals") {
      // 操作を受けるバウンダリ: `@boundary`、始める画面（それぞれ）、ユースケースの名前の順
      const actorName = scene.actor ?? DEFAULT_ACTOR
      const actor = addNode("actor", actorName, actorName, actorIdName(scene, actorName))
      if (scene.boundary === null && triggersOf(scene).length === 0 && startedElsewhere(scene)) {
        // 画面でない所からだけ始めている: バウンダリを出さず、アクターから直に（SPEC 4.4 節）
        ends.set(scene, {
          entries: [actor],
          exits: [actor],
          actor,
          goalBoundary: null,
          starters: [],
          direct: shown
        })
        continue
      }
      // 画面から呼ばれていない操作: 名前を「呼び出し箇所なし」とした、赤いバウンダリ（SPEC 5.2 節）。
      // 1 つずつの警告は出さない（実行の終わりの一覧に出る）
      const uncalled =
        facts.sourceRead === true && scene.boundary === null && triggersOf(scene).length === 0
      const names =
        scene.boundary !== null
          ? [{ name: scene.boundary, idName: scene.boundary }]
          : triggersOf(scene).length > 0
            ? triggersOf(scene)
            : uncalled
              ? [{ name: UNCALLED, idName: `${UNCALLED}@${sceneLabel(scene)}` }]
              : [{ name: usecase.name, idName: usecase.name }]
      const boundaries = names.map((b) => addNode("boundary", b.name, b.name, b.idName))
      if (uncalled) for (const b of boundaries) errorNodes.add(b)
      for (const b of boundaries) addEdge(actor, b, shown, scene.course === "basics")
      ends.set(scene, {
        entries: boundaries,
        exits: boundaries,
        actor,
        goalBoundary: null,
        starters: [],
        direct: null
      })
      continue
    }
    if (scene.subject === "unknown" && scene.course !== "goals") {
      warnings.push(
        `${sceneLabel(scene)}: 主語（ユーザは、システムは、サービスは）が無いので、コントロールとして出す`
      )
    }
    const id = addNode("control", scene.key, shown, `${scene.course}/${scene.key}`)
    // `ユーザは` でないシーンを、画面が始めていれば、その画面から、コントロールへ線を引く
    const starters = triggersOf(scene).map((b) => addNode("boundary", b.name, b.name, b.idName))
    for (const b of starters) addEdge(b, id, scene.condition, false)
    let goalBoundary: string | null = null
    if (scene.course === "goals") {
      // goals の先のバウンダリ: `@boundary`、移る先の画面、シーンごとの「（元の画面）」の順
      const navigated = facts.navigations.find((n) => n.goal === scene.key)?.boundary ?? null
      const name = scene.boundary ?? navigated
      goalBoundary =
        name !== null
          ? addNode("boundary", name, name)
          : addNode("boundary", SAME_SCREEN, SAME_SCREEN, `${scene.course}/${scene.key}`)
    }
    ends.set(scene, {
      entries: [id],
      exits: [id],
      actor: null,
      goalBoundary,
      starters,
      direct: null
    })
  }
  const endsOf = (scene: SceneDef): SceneEnds => {
    const e = ends.get(scene)
    if (!e) throw new Error(`内部の誤り: ${sceneLabel(scene)} の記号が無い`)
    return e
  }
  const connect = (src: SceneDef, dst: SceneDef, label: string | null, basics: boolean) => {
    if (!inc(src) || !inc(dst)) return
    const s = endsOf(src)
    const d = endsOf(dst)
    // アクターから直に始めるシーンへは、線を引かない（アクターへ入る線は出さない）
    if (d.direct !== null) return
    for (const from of s.exits) {
      for (const to of d.entries) {
        // アクターから直に引く線の文字は、始めるシーンの名前（次のシーンの条件があれば、それも）
        if (s.direct !== null) addEdge(from, to, s.direct, basics)
        addEdge(from, to, label, basics)
      }
    }
  }

  // basics の並び（緑の線）。`ユーザは` のシーンへは、引かない（SPEC 5.2 節）
  for (let i = 1; i < basicsScenes.length; i++) {
    const prev = basicsScenes[i - 1]
    const cur = basicsScenes[i]
    if (!prev || !cur || cur.subject === "user") continue
    connect(prev, cur, cur.condition, true)
  }

  // `@from` とコードから読んだつながり（黒。ただし、基本コースの最後から、条件の無い goals へは緑。SPEC 4.6 節）
  for (const scene of usecase.scenes) {
    for (const src of sources.get(scene) ?? []) {
      const basics = src === lastBasics && scene.course === "goals" && scene.condition === null
      connect(src, scene, scene.condition, basics)
    }
    // 画面が始める `ユーザは` のシーンは、アクターから始まるので、入る線が無くてよい
    const startedByCode =
      scene.subject === "user" && (triggersOf(scene).length > 0 || startedElsewhere(scene))
    const uncalled = inc(scene) && endsOf(scene).entries.some((id) => errorNodes.has(id))
    if (
      inc(scene) &&
      scene.course !== "basics" &&
      !hasIncoming(scene) &&
      !startedByCode &&
      !uncalled
    ) {
      // `ユーザは` でないシーンの記号と名前を、誤りとして赤で描く（SPEC 5.2 節）。
      // 赤くしたものは、1 つずつの警告を出さない（実行の終わりの一覧に出る）
      if (scene.subject !== "user") {
        for (const id of endsOf(scene).entries) errorNodes.add(id)
      } else {
        warnings.push(
          `${sceneLabel(scene)}: 入る線が（コードにも @from にも）無いので、線なしで置く`
        )
      }
    }
  }

  // goals のコントロールから、その先のバウンダリへ。文字は付けず、色は入る線に合わせる（緑が 1 本でもあれば緑）
  for (const scene of usecase.scenes) {
    if (!inc(scene)) continue
    const e = endsOf(scene)
    if (e.goalBoundary === null) continue
    for (const entry of e.entries) {
      const basics = [...edges.values()].some((x) => x.to === entry && x.basics)
      addEdge(entry, e.goalBoundary, null, basics)
    }
  }

  // エンティティ（引数の `@entity` と、型の宣言の `@entity`）。コントロールとだけ、つなぐ。
  // 記号と線は、ここでは作らない。同じ名前を共有するか分けるかは、置き方が決める（SPEC 4.5 節）
  const sceneEntities = new Map<SceneDef, string[]>()
  for (const scene of usecase.scenes) {
    if (!inc(scene)) continue
    const refs = [
      ...scene.entities,
      ...facts.entities.filter((x) => x.scene === scene.key).map((x) => x.entity)
    ]
    for (const ref of refs) {
      const entry = endsOf(scene).entries[0]
      const isControl = entry !== undefined && nodes.get(entry)?.kind === "control"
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

  const placedSources = new Map<SceneDef, SceneDef[]>()
  for (const [scene, list] of sources) if (inc(scene)) placedSources.set(scene, list.filter(inc))
  const placementOrder = planPlacement(
    { ...usecase, scenes: usecase.scenes.filter(inc) },
    endsOf,
    placedSources,
    sceneEntities,
    nodes
  )

  const sortedNodes = [...nodes.values()]
    .map((n) => (errorNodes.has(n.id) ? { ...n, error: true } : n))
    .sort((a, b) => compareStrings(a.id, b.id))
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
    warnings,
    entries: new Map([...ends].map(([scene, e]) => [sceneLabel(scene), e.entries]))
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
  /** 次に置く、基本コースの並びの記号から、新しい行を始めるか */
  let newRow = false
  const plan = (id: string, anchor: string | null, direction: Direction, main = false) => {
    if (planned.has(id)) return
    planned.add(id)
    if (main && newRow) {
      newRow = false
      steps.push({ kind: "node", id, anchor, direction, main, row: true })
      return
    }
    steps.push(
      main ? { kind: "node", id, anchor, direction, main } : { kind: "node", id, anchor, direction }
    )
  }

  /**
   * シーンの記号を置く。アクターは、初めて出るときに、バウンダリの左（前に何も無ければ）か下。
   * エンティティは、そのシーンのすぐあとに置く（あとで置くと、空いた升が遠くなる）
   */
  const planScene = (
    scene: SceneDef,
    anchor: string | null,
    direction: Direction,
    main = false
  ) => {
    const e = endsOf(scene)
    const [first, ...others] = e.entries
    if (first === undefined) return
    if (e.actor !== null && !planned.has(e.actor)) {
      if (anchor === null) {
        plan(e.actor, null, "right", main)
        plan(first, e.actor, "right", main)
      } else {
        plan(first, anchor, direction, main)
        plan(e.actor, first, "down")
      }
    } else {
      plan(first, anchor, direction, main)
    }
    // 同じシーンを始める、ほかの画面は、初めの画面の下に
    for (const other of others) plan(other, first, "down")
    for (const starter of e.starters) plan(starter, first, "left")
    if (e.goalBoundary !== null) plan(e.goalBoundary, first, "right")
    for (const name of sceneEntities.get(scene) ?? []) {
      steps.push({ kind: "entity", name, control: first })
    }
  }

  // 代替コースと goals: 元のシーン（初めの元）を置いたら、すぐあとに、その先を置く（深さ優先）。
  // 先のうち、goals を先に置く（goals とその先のバウンダリが、元の近くの升を取れるように）。
  // 元が basics なら右下、そうでなければ右
  const rest = usecase.scenes.filter((s) => s.course !== "basics")
  const firstSource = (scene: SceneDef): SceneDef | null => sources.get(scene)?.[0] ?? null
  const done = new Set<SceneDef>(usecase.scenes.filter((s) => s.course === "basics"))
  const placeOne = (src: SceneDef, scene: SceneDef): boolean => {
    if (done.has(scene)) return false
    const srcExit = endsOf(src).exits[0]
    if (srcExit === undefined || !planned.has(srcExit)) return false
    const direction = scene.course === "goals" || src.course !== "basics" ? "right" : "rightDown"
    planScene(scene, srcExit, direction)
    done.add(scene)
    return true
  }
  /** シーンの先（初めの元がこのシーンのもの）。goals を先に、ほかは定義の順 */
  const nextOf = (src: SceneDef): SceneDef[] => {
    const next = rest.filter((s) => !done.has(s) && firstSource(s) === src)
    return [
      ...next.filter((s) => s.course === "goals"),
      ...next.filter((s) => s.course !== "goals")
    ]
  }
  const placeAfter = (src: SceneDef): void => {
    for (const scene of nextOf(src)) if (placeOne(src, scene)) placeAfter(scene)
  }
  // 基本コースを、1 つの行に、左から右へ。アクターの操作（`ユーザは`）の 2 つめからは、新しい行を、
  // 左から始める（SPEC 6.2 節）。行を始める前に、前の行の代替コースと goals を置く（行は、その下）
  let prevExit: string | null = null
  const rowScenes: SceneDef[] = []
  let operations = 0
  for (const scene of usecase.scenes) {
    if (scene.course !== "basics") continue
    const e = endsOf(scene)
    if (scene.subject === "user" && e.actor !== null) {
      operations++
      if (operations >= 2) {
        for (const prior of rowScenes) placeAfter(prior)
        newRow = true
        // 同じアクターが、もう置いてあれば、そのアクターから、新しい行のバウンダリへ
        prevExit = planned.has(e.actor) ? e.actor : null
      }
    }
    planScene(scene, prevExit, "right", true)
    rowScenes.push(scene)
    prevExit = e.exits[0] ?? prevExit
  }
  for (const scene of usecase.scenes) if (scene.course === "basics") placeAfter(scene)

  // 元を置けないシーン（入る線が無いか、元も置けない）: 先（そのシーンから進むシーン）が置かれていれば、
  // 先の手前（左）の近くに。先も無ければ、図の下の端に、まとめて（横に並べて）置く
  let bottom: string | null = null
  for (;;) {
    const scene = rest.find((s) => !done.has(s))
    if (scene === undefined) break
    const placedNext = rest
      .concat(usecase.scenes.filter((s) => s.course === "basics"))
      .find((s) => (sources.get(s) ?? []).includes(scene) && done.has(s))
    const nextEntry = placedNext === undefined ? undefined : endsOf(placedNext).entries[0]
    if (nextEntry !== undefined && planned.has(nextEntry)) {
      planScene(scene, nextEntry, "left")
    } else {
      planScene(scene, bottom, "right")
      bottom = endsOf(scene).exits[0] ?? bottom
    }
    done.add(scene)
    placeAfter(scene)
  }

  // 漏れ（無いはず）は、id の順で
  const leftover = [...nodes.keys()].filter((id) => !planned.has(id)).sort(compareStrings)
  for (const id of leftover) plan(id, null, "right")

  return steps
}
