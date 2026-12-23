import {
  ACTOR_ROW_MARK,
  COURSES,
  compareStrings,
  type Diagram,
  type DiagramEdge,
  type DiagramNode,
  type Direction,
  type FactEntry,
  type NodeKind,
  type PlacementStep,
  type SceneDef,
  type UsecaseDef,
  type UsecaseFacts,
  NO_FACTS
} from "./model.js"
import { actorNameOf, isEnglishName, sceneText, subjectNameOf } from "./sceneName.js"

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
  /**
   * 操作のシーンの、アクターとバウンダリの組（画面からと、画面の外の入口から。SPEC 4.4.1 節）。
   * 初めの組のアクターが actor
   */
  readonly pairs: readonly (readonly [string, string])[]
  /**
   * 操作でないシーンへ入る、ほかのアクター（入口のバウンダリの手前のアクターと、主語のアクター）と、
   * その近くに置く記号（入口のバウンダリか、そのシーンのコントロール）
   */
  readonly starterActors: readonly (readonly [string, string])[]
}

/** 同じ操作を始める画面をまとめたバウンダリの、名前のつなぎ（SPEC 5.1 節） */
export const BOUNDARY_JOIN = " / "

/** 画面から呼ばれていない操作の、操作を受けるバウンダリの名前（SPEC 5.2 節） */
export const UNCALLED = "呼び出し箇所なし"

/** `@boundary` も移る先も無い goals の先に置くバウンダリの名前（SPEC 4.6 節） */
export const SAME_SCREEN = "（元の画面）"

/** 英語のシナリオの「呼び出し箇所なし」（SPEC 4.10 節。記号の id は、日本語の形のまま） */
export const UNCALLED_EN = "No call site"

/** 英語のシナリオの「（元の画面）」（SPEC 4.10 節） */
export const SAME_SCREEN_EN = "(same screen)"

/** 「呼び出し箇所なし」の名前か（日本語と英語） */
export const isUncalledLabel = (label: string): boolean =>
  label === UNCALLED || label === UNCALLED_EN

/** 「（元の画面）」の名前か（日本語と英語） */
export const isSameScreenLabel = (label: string): boolean =>
  label === SAME_SCREEN || label === SAME_SCREEN_EN

/**
 * 道具が図に書く、決まった文字（SPEC 4.10 節）。シナリオのシーンの名前が、全部、英語の形なら、英語。
 * ほか（日本語と英語が混ざったものを含む）は、日本語
 */
export function fixedTextOf(usecase: UsecaseDef): { uncalled: string; sameScreen: string } {
  const english = usecase.scenes.length > 0 && usecase.scenes.every((s) => isEnglishName(s.key))
  return english
    ? { uncalled: UNCALLED_EN, sameScreen: SAME_SCREEN_EN }
    : { uncalled: UNCALLED, sameScreen: SAME_SCREEN }
}

/** 主語がコントロールになる種類（SPEC 4.10 節。動く側ごとには、描き分けない） */
const isControlSubject = (scene: SceneDef): boolean =>
  scene.subject === "system" || scene.subject === "frontend" || scene.subject === "backend"

/** 操作のアクターの名前（`@actor`、一覧に書いた主語の名前、「ユーザ」の順。SPEC 4.2 節、4.10 節） */
function userActorOf(scene: SceneDef): string {
  if (scene.actor !== null) return scene.actor
  return scene.subjectName ? actorNameOf(scene.subjectName) : DEFAULT_ACTOR
}

function sceneLabel(scene: SceneDef): string {
  return `${scene.course}/${scene.key}`
}

/** シーンへの、画面の外の入口（SPEC 4.4.1 節。読んだ順。バウンダリとアクターの組で重なり無し） */
export function entriesOf(facts: UsecaseFacts, scene: SceneDef): FactEntry[] {
  const out: FactEntry[] = []
  for (const e of facts.entries ?? []) {
    if (e.scene !== scene.key) continue
    if (out.some((o) => o.boundary === e.boundary && o.actor === e.actor)) continue
    out.push(e)
  }
  return out
}

/**
 * 操作（アクターからバウンダリへの線になるシーン）か: `ユーザは` のシーンと、画面の外の入口から入る、
 * システム（フロントエンド、バックエンドを含む）でない、goals でないシーン（`サービスは…`、`エージェントは…`。
 * SPEC 4.4.1 節、4.10 節）
 */
export function isOperation(scene: SceneDef, facts: UsecaseFacts): boolean {
  if (scene.subject === "user") return true
  return !isControlSubject(scene) && scene.course !== "goals" && entriesOf(facts, scene).length > 0
}

/**
 * 主語の名前を、アクターとして出すシーンなら、その名前（SPEC 4.4.1 節、4.10 節）: 主語が、`ユーザ` でない
 * アクター（`サービス`、設定で足したもの。`@actor` があれば、そちら）か、一覧に無い主語（`PMOは…`）で、
 * goals でも、入口のデータにも無いシーン。アクターから、コントロールへ、直に線を引く。英語の形の主語は、頭を大文字に
 */
export function subjectActorOf(scene: SceneDef, facts: UsecaseFacts): string | null {
  if (scene.subject !== "unknown" && scene.subject !== "actor") return null
  if (scene.course === "goals" || entriesOf(facts, scene).length > 0) return null
  if (scene.subject === "actor" && scene.actor !== null) return scene.actor
  const name = scene.subjectName === undefined ? subjectNameOf(scene.body) : scene.subjectName
  return name === null ? null : actorNameOf(name)
}

/**
 * 画面から呼ばれていない操作か（SPEC 5.2 節。図で、名前を「呼び出し箇所なし」とした、赤いバウンダリになるもの）: コード
 * （--source）を読んだのに、`ユーザは` の、goals でないシーンで、`@boundary` が無く、始める呼び出し（画面からも、画面で
 * ない所からも）が 1 つも無く、入口（entries）にも無いもの。図の組み立て（buildDiagram）と、だれも始められないシーンの
 * 場合分け（SPEC 4.12.1 節）が、この 1 つの判定を使う
 */
export function isUncalledOperation(scene: SceneDef, facts: UsecaseFacts): boolean {
  return (
    facts.sourceRead === true &&
    scene.subject === "user" &&
    scene.course !== "goals" &&
    scene.boundary === null &&
    !facts.triggers.some((t) => t.scene === scene.key) &&
    entriesOf(facts, scene).length === 0
  )
}

/** シーンの鍵から、シーンを引く表。同じ鍵が 2 つのコースにあれば、basics、alternatives、goals の順で先のもの */
export function scenesByKey(usecase: UsecaseDef): Map<string, SceneDef> {
  const byKey = new Map<string, SceneDef>()
  for (const scene of usecase.scenes) if (!byKey.has(scene.key)) byKey.set(scene.key, scene)
  return byKey
}

/** 同じ名前のシーンの、定義の誤りの文の頭（check が、@next の誤りと分けて数える） */
export const TWIN_SCENE_MARK = "a scene with the same name is also in "

/**
 * 定義の `@next` を読む（SPEC 4.7 節）。元のシーンごとの行き先（見つかったもの。書いた順）と、定義の誤り（シーンの順）。
 * 誤りは 4 つ: 同じ名前のシーン（先のコースにもある。線は、先のコースのシーンで引く）、見つからないシーンを指す `@next`、
 * goals のシーンに書いた `@next`、やめた `@from`。誤りの所は、読まない
 */
function readNexts(
  usecase: UsecaseDef,
  byKey: ReadonlyMap<string, SceneDef>
): { nexts: Map<SceneDef, SceneDef[]>; errors: string[] } {
  const errors: string[] = []
  const nexts = new Map<SceneDef, SceneDef[]>()
  for (const scene of usecase.scenes) {
    // 同じ名前のシーン（SPEC 4.7 節。decisions/042）: 先のコース（basics、alternatives、goals の順）にもあれば、あとのほうで言う
    const rank = COURSES.indexOf(scene.course)
    const earlier = COURSES.find(
      (c, i) =>
        i < rank && usecase.scenes.some((other) => other.course === c && other.key === scene.key)
    )
    if (earlier !== undefined) {
      errors.push(
        `${sceneLabel(scene)}: ${TWIN_SCENE_MARK}${earlier} (a scene name is unique across the scenario; if the processing differs, give them different names)`
      )
    }
    for (const key of scene.from ?? []) {
      errors.push(
        `${sceneLabel(scene)}: @from is no longer supported (write @next ${scene.key} on the source scene "${key}")`
      )
    }
    if (scene.next.length === 0) continue
    if (scene.course === "goals") {
      errors.push(`${sceneLabel(scene)}: @next cannot be written on a goals scene`)
      continue
    }
    const found: SceneDef[] = []
    for (const key of scene.next) {
      const dst = byKey.get(key)
      if (dst) found.push(dst)
      else errors.push(`${sceneLabel(scene)}: the @next scene "${key}" is not found`)
    }
    nexts.set(scene, found)
  }
  return { nexts, errors }
}

/**
 * 定義の誤り（SPEC 4.7 節。`@next` の誤りと、同じ名前のシーン。`<コース>/<シーン>: <文>`。シーンの順）。どの命令も、定義を読んだら言い、
 * check は落とす。図の組み立て（sceneSources）と、同じ見分け
 */
export function definitionErrors(usecase: UsecaseDef): string[] {
  return readNexts(usecase, scenesByKey(usecase)).errors
}

/**
 * 定義の、`static authorizations` の無い Scenario のクラス（SPEC 4.12 節。`<クラスの名前>: <文>`。ファイルの順）。どの命令も、
 * 定義を読んだら言い、check は落とす。クラスの無い定義は、見ない
 */
export function authorizationErrors(usecase: UsecaseDef): string[] {
  return (usecase.scenarioClasses ?? [])
    .filter((c) => !c.authorizations)
    .map(
      (c) =>
        `${c.name}: no static authorizations (write who can start it on the Scenario class; Robustive-ts 1.5.0)`
    )
}

/**
 * 定義の、`static authorizations` の中身を読めない Scenario のクラス（SPEC 4.12 節。`<クラスの名前>: <文>`。ファイルの順）。
 * どの命令も、定義を読んだら言う。check は、落とさない（中身は、無いものとして扱う）
 */
export function authorizationWarnings(usecase: UsecaseDef): string[] {
  return (usecase.scenarioClasses ?? [])
    .filter((c) => c.unreadable === true)
    .map(
      (c) =>
        `${c.name}: cannot read static authorizations (write them directly as an object literal)`
    )
}

/** `static authorizations` の鍵から作るアクターの、名前のつなぎ（SPEC 4.12.1 節） */
export const ACTOR_JOIN = " / "

/** 中身を読めた `static authorizations` のある Scenario のクラス（SPEC 4.12.1 節。ファイルの順） */
const grantedClassesOf = (usecase: UsecaseDef) =>
  (usecase.scenarioClasses ?? []).filter((c) => c.grants !== undefined)

/**
 * そのシーンを始められる人（`static authorizations` の鍵。SPEC 4.12.1 節）: そのシーンのコースの並びに、そのシーンの名前が
 * ある鍵。順は、書いた順（クラスが 2 つ以上あれば、クラスの順に、初めて出た順）。中身を読めた `authorizations` が無ければ
 * null（今までどおり）。goals のシーンは、並びに書けないので、いつも空
 */
export function startersOf(usecase: UsecaseDef, scene: SceneDef): string[] | null {
  const classes = grantedClassesOf(usecase)
  if (classes.length === 0) return null
  const out: string[] = []
  if (scene.course === "goals") return out
  for (const c of classes) {
    for (const g of c.grants ?? []) {
      const list = scene.course === "basics" ? g.basics : g.alternatives
      if (list.includes(scene.key) && !out.includes(g.kind)) out.push(g.kind)
    }
  }
  return out
}

/**
 * 図で、アクターを出すシーンか（SPEC 4.12.1 節。4.4 節、4.4.1 節）: goals でない、画面から操作するシーン（操作）、
 * 入口のあるシーン、アクターの主語のシーン
 */
export function showsActor(scene: SceneDef, facts: UsecaseFacts): boolean {
  if (scene.course === "goals") return false
  return (
    isOperation(scene, facts) ||
    entriesOf(facts, scene).length > 0 ||
    subjectActorOf(scene, facts) !== null
  )
}

/**
 * `static authorizations` の鍵から作る、そのシーンのアクターの記号（名前と、id の名前。SPEC 4.12.1 節）。名前は、鍵ごとの
 * 名前（設定の表。無ければ鍵）を ` / ` で、id は、鍵を `+` でつなぐ。中身を読めた `authorizations` が無いか、だれも
 * 始められないシーンなら null（今までどおりのアクター）
 */
export function grantedActorOf(
  usecase: UsecaseDef,
  scene: SceneDef
): { label: string; idName: string } | null {
  const kinds = startersOf(usecase, scene)
  if (kinds === null || kinds.length === 0) return null
  const names = new Map(usecase.actorNames ?? [])
  return {
    label: kinds.map((k) => names.get(k) ?? k).join(ACTOR_JOIN),
    idName: kinds.join("+")
  }
}

/**
 * だれも始められないシーン（SPEC 4.12.1 節）の、定義の誤り（`<コース>/<シーン>: <文>`。シーンの順）: 中身を読めた
 * `authorizations` のある定義で、アクターを出すシーンなのに、どの鍵の並びにも無いもの。ただし、呼び出す所も無いもの
 * （isUncalledOperation）は、警告（unstartableWarnings）にとどめる。入口を見るので、コードから読んだこと（facts）が要る。
 * どの命令も言い、check は落とす
 */
export function unstartableErrors(usecase: UsecaseDef, facts: UsecaseFacts): string[] {
  return unstartableScenes(usecase, facts)
    .filter((scene) => !isUncalledOperation(scene, facts))
    .map(
      (scene) =>
        `${sceneLabel(scene)}: an actor starts this scene, but it is in no list of static authorizations (nobody can start it)`
    )
}

/**
 * だれも始められないシーンのうち、呼び出す所も無いもの（SPEC 4.12.1 節）の警告（`<コース>/<シーン>: <文>`。シーンの順）:
 * 図で、赤い「呼び出し箇所なし」のバウンダリになる操作（isUncalledOperation）。まだ実行されないので、check は落とさない
 */
export function unstartableWarnings(usecase: UsecaseDef, facts: UsecaseFacts): string[] {
  return unstartableScenes(usecase, facts)
    .filter((scene) => isUncalledOperation(scene, facts))
    .map(
      (scene) =>
        `${sceneLabel(scene)}: in no list of static authorizations (nothing calls it either; add it to a list when you build the screen)`
    )
}

/** 中身を読めた `authorizations` のある定義で、アクターを出すシーンなのに、どの鍵の並びにも無いもの（SPEC 4.12.1 節。シーンの順） */
function unstartableScenes(usecase: UsecaseDef, facts: UsecaseFacts): SceneDef[] {
  if (grantedClassesOf(usecase).length === 0) return []
  return usecase.scenes.filter(
    (scene) => showsActor(scene, facts) && startersOf(usecase, scene)?.length === 0
  )
}

/**
 * 中身を読めた `authorizations` のある定義の、`@actor` の警告（SPEC 4.12.1 節。`<コース>/<シーン>: <文>`。シーンの順）。
 * check は、落とさない
 */
export function actorAnnotationWarnings(usecase: UsecaseDef): string[] {
  if (grantedClassesOf(usecase).length === 0) return []
  return usecase.scenes
    .filter((scene) => scene.actor !== null)
    .map(
      (scene) =>
        `${sceneLabel(scene)}: @actor is not used in a definition with static authorizations (actors come from the authorizations keys)`
    )
}

/**
 * 各シーンへ入る元: `@next`（元のシーンの、定義の順）と、behavior から読んだつながり（読んだ順）。重なれば 1 つ。
 * シーンの鍵から、シーンを引く。同じ鍵が 2 つのコースにあれば、basics、alternatives、goals の順で先のもの。
 * 定義の誤り（definitionErrors）は、warnings に入れて、読まない（SPEC 4.7 節）
 */
export function sceneSources(
  usecase: UsecaseDef,
  facts: UsecaseFacts,
  warnings: string[] | null = null
): Map<SceneDef, SceneDef[]> {
  const byKey = scenesByKey(usecase)
  const { nexts, errors } = readNexts(usecase, byKey)
  warnings?.push(...errors)
  const sources = new Map<SceneDef, SceneDef[]>()
  for (const scene of usecase.scenes) {
    const found: SceneDef[] = []
    for (const [src, dsts] of nexts) if (dsts.includes(scene)) found.push(src)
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
 * つながりは、basics の並び、`@next`、behavior から読んだつながり。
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
  const fixed = fixedTextOf(usecase)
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
  const operation = (scene: SceneDef): boolean => isOperation(scene, facts)
  // 入る線があるか（操作でないシーンを始める画面と、入口と、主語のアクターからの線も、入る線）
  const hasIncoming = (scene: SceneDef): boolean =>
    (scene.course === "basics" && basicsScenes.indexOf(scene) > 0 && !operation(scene)) ||
    (sources.get(scene)?.length ?? 0) > 0 ||
    (!operation(scene) &&
      (triggersOf(scene).length > 0 ||
        entriesOf(facts, scene).length > 0 ||
        subjectActorOf(scene, facts) !== null))

  /**
   * 操作のシーンの、画面のバウンダリと、そのアクターの名前（`@boundary`、始める画面、呼び出し箇所なし、
   * ユースケースの名前の順）。画面の外の入口だけから入るなら、画面のバウンダリは無い
   */
  const screensOf = (
    scene: SceneDef
  ): { actor: string; list: { name: string; idName: string; error: boolean }[] } => {
    const entries = entriesOf(facts, scene)
    const actor = scene.subject === "user" ? userActorOf(scene) : (entries[0]?.actor ?? "")
    if (scene.boundary !== null) {
      return { actor, list: [{ name: scene.boundary, idName: scene.boundary, error: false }] }
    }
    const triggers = triggersOf(scene)
    if (triggers.length > 0) return { actor, list: triggers.map((t) => ({ ...t, error: false })) }
    // 入口から入るものと、画面でない所から始めるもの（SPEC 4.4 節。アクターから直に）は、画面のバウンダリを出さない
    if (entries.length > 0 || scene.subject !== "user" || startedElsewhere(scene)) {
      return { actor, list: [] }
    }
    // 画面から呼ばれていない操作: 名前を「呼び出し箇所なし」とした、赤いバウンダリ（SPEC 5.2 節）
    if (isUncalledOperation(scene, facts)) {
      return {
        actor,
        list: [{ name: fixed.uncalled, idName: `${UNCALLED}@${sceneLabel(scene)}`, error: true }]
      }
    }
    return { actor, list: [{ name: usecase.name, idName: usecase.name, error: false }] }
  }
  /**
   * 操作のシーンの、前の決め方（主語、`@actor`、入口）のアクターの名前（画面のアクター、入口のアクターの順。重なり無し）
   */
  const legacyActorNamesOf = (scene: SceneDef): string[] => {
    const screens = screensOf(scene)
    const names = screens.list.length > 0 || startedElsewhere(scene) ? [screens.actor] : []
    for (const e of entriesOf(facts, scene)) if (!names.includes(e.actor)) names.push(e.actor)
    return names
  }
  /** 操作のシーンの、アクターの記号の id の名前（`authorizations` の鍵から作れれば、その 1 つ。SPEC 4.12.1 節） */
  const actorIdNamesOf = (scene: SceneDef): string[] => {
    const legacy = legacyActorNamesOf(scene)
    const granted = grantedActorOf(usecase, scene)
    return granted === null || legacy.length === 0 ? legacy : [granted.idName]
  }

  /** 基本コースの、図に入れる操作（行。SPEC 6.2 節） */
  const operations = basicsScenes.filter((s) => operation(s) && inc(s))
  /** アクターの記号の id の名前。分けた形では、2 つめからの行は `<名前>#<n>` */
  const rowIdName = (
    scene: SceneDef,
    name: string,
    namesOf: (scene: SceneDef) => string[]
  ): string => {
    const index = operations.indexOf(scene)
    if (!splitActors || index < 0) return name
    const n = operations.slice(0, index).filter((s) => namesOf(s).includes(name)).length + 1
    return n >= 2 ? `${name}${ACTOR_ROW_MARK}${String(n)}` : name
  }
  /** 新しいアクターの id と、前の決め方で付くはずだった id（足した順。位置の引き継ぎに使う。SPEC 4.12.1 節） */
  const formerIds: [string, string][] = []
  /**
   * アクターの記号を足して、id を返す。`authorizations` の鍵から作れれば、その組の記号（SPEC 4.12.1 節）。作れなければ、
   * 前の決め方の名前（legacyName）。rowed なら、分けた形の行の番号を付ける（操作のシーンのアクター）
   */
  const addActor = (scene: SceneDef, legacyName: string, rowed: boolean): string => {
    const legacyIdName = rowed ? rowIdName(scene, legacyName, legacyActorNamesOf) : legacyName
    const granted = grantedActorOf(usecase, scene)
    if (granted === null) return addNode("actor", legacyName, legacyName, legacyIdName)
    const idName = rowed ? rowIdName(scene, granted.idName, actorIdNamesOf) : granted.idName
    const id = addNode("actor", granted.label, granted.label, idName)
    const former = `actor:${legacyIdName}`
    if (!formerIds.some(([n, o]) => n === id && o === former)) formerIds.push([id, former])
    return id
  }

  const ends = new Map<SceneDef, SceneEnds>()
  for (const scene of usecase.scenes) {
    if (!inc(scene)) continue
    // 条件の文字は、入る線に出す。入る線が無ければ、条件ごと、記号や線の文字に出す（条件を落とさない）
    const shown = hasIncoming(scene) ? scene.body : sceneText(scene.key)
    const entryList = entriesOf(facts, scene)
    const basicsLine = scene.course === "basics"
    if (operation(scene) && scene.course !== "goals") {
      const screens = screensOf(scene)
      if (
        scene.subject === "user" &&
        screens.list.length === 0 &&
        entryList.length === 0 &&
        startedElsewhere(scene)
      ) {
        // 画面でない所からだけ始めている: バウンダリを出さず、アクターから直に（SPEC 4.4 節）
        const actor = addActor(scene, screens.actor, true)
        ends.set(scene, {
          entries: [actor],
          exits: [actor],
          actor,
          goalBoundary: null,
          starters: [],
          direct: shown,
          pairs: [],
          starterActors: []
        })
        continue
      }
      // 操作を受けるバウンダリ: 画面（`@boundary`、始める画面、呼び出し箇所なし、ユースケースの名前）と、
      // 画面の外の入口（SPEC 4.4.1 節）。画面の呼び出し箇所なしは、1 つずつの警告を出さない（実行の終わりの一覧に出る）
      const pairs: [string, string][] = []
      const named = [
        ...screens.list.map((b) => ({ ...b, actor: screens.actor })),
        ...entryList.map((e) => ({
          name: e.boundary,
          idName: e.boundary,
          error: false,
          actor: e.actor
        }))
      ]
      for (const b of named) {
        const boundary = addNode("boundary", b.name, b.name, b.idName)
        if (b.error) errorNodes.add(boundary)
        const actor = addActor(scene, b.actor, true)
        addEdge(actor, boundary, shown, basicsLine)
        if (!pairs.some(([a, x]) => a === actor && x === boundary)) pairs.push([actor, boundary])
      }
      const boundaries = pairs.map(([, b]) => b).filter((b, i, all) => all.indexOf(b) === i)
      ends.set(scene, {
        entries: boundaries,
        exits: boundaries,
        actor: pairs[0]?.[0] ?? null,
        goalBoundary: null,
        starters: [],
        direct: null,
        pairs,
        starterActors: []
      })
      continue
    }
    const subjectActor = subjectActorOf(scene, facts)
    // 主語の無いシーン（`は` が無い）だけ、警告する（`PMOは…` は、主語のアクター。SPEC 4.4.1 節）
    if (
      scene.subject === "unknown" &&
      scene.course !== "goals" &&
      subjectActor === null &&
      entryList.length === 0
    ) {
      warnings.push(
        `${sceneLabel(scene)}: no subject (a leading "◯◯は" such as "ユーザは" or "システムは"), so it is shown as a control`
      )
    }
    const id = addNode("control", scene.key, shown, `${scene.course}/${scene.key}`)
    // `ユーザは` でないシーンを、画面が始めていれば、その画面から、コントロールへ線を引く
    const starters = triggersOf(scene).map((b) => addNode("boundary", b.name, b.name, b.idName))
    for (const b of starters) addEdge(b, id, scene.condition, false)
    // 画面の外の入口から、システムのシーンに直に入る: アクター → 入口のバウンダリ → コントロール（SPEC 4.4.1 節）
    const starterActors: [string, string][] = []
    for (const e of entryList) {
      const boundary = addNode("boundary", e.boundary, e.boundary)
      const actor = addActor(scene, e.actor, false)
      addEdge(actor, boundary, null, basicsLine)
      addEdge(boundary, id, scene.condition, basicsLine)
      if (!starters.includes(boundary)) starters.push(boundary)
      if (!starterActors.some(([a, b]) => a === actor && b === boundary)) {
        starterActors.push([actor, boundary])
      }
    }
    // 主語のアクター（`PMOは…`）から、コントロールへ、直に（SPEC 4.4.1 節）
    if (subjectActor !== null) {
      const actor = addActor(scene, subjectActor, false)
      addEdge(actor, id, scene.condition, basicsLine)
      starterActors.push([actor, id])
    }
    let goalBoundary: string | null = null
    if (scene.course === "goals") {
      // goals の先のバウンダリ: `@boundary`、移る先の画面、シーンごとの「（元の画面）」の順
      const navigated = facts.navigations.find((n) => n.goal === scene.key)?.boundary ?? null
      const name = scene.boundary ?? navigated
      goalBoundary =
        name !== null
          ? addNode("boundary", name, name)
          : addNode("boundary", fixed.sameScreen, fixed.sameScreen, `${scene.course}/${scene.key}`)
    }
    ends.set(scene, {
      entries: [id],
      exits: [id],
      actor: null,
      goalBoundary,
      starters,
      direct: null,
      pairs: [],
      starterActors
    })
  }
  const endsOf = (scene: SceneDef): SceneEnds => {
    const e = ends.get(scene)
    if (!e) throw new Error(`internal error: no symbol for ${sceneLabel(scene)}`)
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
    if (!prev || !cur || operation(cur)) continue
    connect(prev, cur, cur.condition, true)
  }

  // `@next` とコードから読んだつながり（黒。ただし、基本コースの最後から、条件の無い goals へは緑。SPEC 4.6 節）
  for (const scene of usecase.scenes) {
    for (const src of sources.get(scene) ?? []) {
      const basics = src === lastBasics && scene.course === "goals" && scene.condition === null
      connect(src, scene, scene.condition, basics)
    }
    // 画面が始める `ユーザは` のシーンは、アクターから始まるので、入る線が無くてよい
    const startedByCode =
      operation(scene) &&
      (triggersOf(scene).length > 0 ||
        startedElsewhere(scene) ||
        entriesOf(facts, scene).length > 0)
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
      if (!operation(scene)) {
        for (const id of endsOf(scene).entries) errorNodes.add(id)
      } else {
        warnings.push(
          `${sceneLabel(scene)}: no incoming edge (neither in the code nor by @next), so it is placed without edges`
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
          `${sceneLabel(scene)}: @entity on the argument "${ref.param}" is not shown, because the scene is not a control`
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
      placementOrder,
      ...(formerIds.length > 0 ? { formerIds } : {})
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
    // 同じシーンを始める、ほかの画面（と入口）は、初めの画面の下に。そのアクターは、その左に
    for (const other of others) plan(other, first, "down")
    for (const [actor, boundary] of e.pairs) plan(actor, boundary, "left")
    for (const starter of e.starters) plan(starter, first, "left")
    // 入口のバウンダリの手前のアクターと、主語のアクターは、その左に
    for (const [actor, near] of e.starterActors) plan(actor, near, "left")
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
    if (e.actor !== null) {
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
