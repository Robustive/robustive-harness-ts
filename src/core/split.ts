import {
  buildDiagram,
  entriesOf,
  isOperation,
  sceneSources,
  subjectActorOf,
  UNCALLED,
  type BuildResult
} from "./diagram.js"
import { NO_END_SHAPE, splitEnds, type EndShape } from "./ends.js"
import {
  actorBaseOf,
  compareStrings,
  type Diagram,
  type NodeKind,
  type SceneDef,
  type UsecaseDef,
  type UsecaseFacts
} from "./model.js"

/** どの始まりからも着けないシーンを、まとめて出す図の名前の部分（SPEC 5.1 節） */
export const UNCONNECTED = "つながりの無いシーン"

/** 図のファイル 1 枚分（置く前） */
export interface DiagramPart {
  /** `<ユースケース>.robustive.svg` か、`<ユースケース>.<始まりのシーンの鍵>.robustive.svg` */
  readonly fileName: string
  /**
   * データの 1 行めに持つ、始まりのシーン（`<コース>/<シーンの鍵>`）。分けないときは null。
   * つながりの無いシーンの図は、UNCONNECTED
   */
  readonly start: string | null
  /** 組み立てた図（同じアクターの操作の行は、1 つのアクターにまとめた形） */
  readonly diagram: Diagram
  /**
   * 同じアクターが 2 つ以上の行の操作をするとき、行ごとにアクターを出した形（SPEC 6.2 節）。
   * そういうアクターが無ければ null
   */
  readonly split: Diagram | null
}

export interface PlanResult {
  /** 始まりの順（定義の順）。つながりの無いシーンの図は、終わりに */
  readonly parts: readonly DiagramPart[]
  readonly warnings: readonly string[]
}

/** ファイルの名前に使えない文字を `_` に */
export function fileSafe(name: string): string {
  return name.replace(/[/\\:*?"<>|]/g, "_")
}

const sceneLabel = (scene: SceneDef): string => `${scene.course}/${scene.key}`

/**
 * 1 つのユースケースの図を、何枚に分けるかを決めて、それぞれを組み立てる（SPEC 5.1 節）。
 * 条件の文字の無い流れの線が、1 つのバウンダリから 2 本以上出るなら、始まりの操作ごとに 1 枚。
 * コントロールから 2 本以上出るのは、分けずに、警告する
 */
/**
 * 条件の文字の無い流れの線（バウンダリかコントロールから、バウンダリかコントロールへ）を、元ごとに、先の組にまとめる。
 * 同じシーンの入る先（同じ操作を始める 2 つ以上の画面）への線は、1 つの組（1 本と数える）
 */
function flowGroups(built: BuildResult): {
  kindOf: Map<string, NodeKind>
  groups: Map<string, string[][]>
} {
  const kindOf = new Map<string, NodeKind>(built.diagram.nodes.map((n) => [n.id, n.kind]))
  const flowOut = new Map<string, string[]>()
  for (const e of built.diagram.edges) {
    if (e.labels.length > 0) continue
    const from = kindOf.get(e.from)
    const to = kindOf.get(e.to)
    if ((from !== "boundary" && from !== "control") || (to !== "boundary" && to !== "control")) {
      continue
    }
    flowOut.set(e.from, [...(flowOut.get(e.from) ?? []), e.to])
  }
  const scenesOfEntry = new Map<string, string[]>()
  for (const [scene, entries] of built.entries) {
    for (const id of entries) scenesOfEntry.set(id, [...(scenesOfEntry.get(id) ?? []), scene])
  }
  const groups = new Map<string, string[][]>()
  for (const [from, targets] of flowOut) {
    const list: { ids: string[]; scenes: Set<string> }[] = []
    for (const to of targets) {
      const merged = { ids: [to], scenes: new Set(scenesOfEntry.get(to) ?? [to]) }
      for (const g of list.filter((g) => [...merged.scenes].some((x) => g.scenes.has(x)))) {
        merged.ids.unshift(...g.ids)
        for (const x of g.scenes) merged.scenes.add(x)
        list.splice(list.indexOf(g), 1)
      }
      list.push(merged)
    }
    groups.set(
      from,
      list.map((g) => g.ids)
    )
  }
  return { kindOf, groups }
}

/** コントロールから、条件の無い線が 2 本以上出る所（SPEC 5.1 節。分けずに、警告する） */
function controlWarnings(built: BuildResult): string[] {
  const { kindOf, groups } = flowGroups(built)
  const out: string[] = []
  for (const from of [...groups.keys()].sort(compareStrings)) {
    const list = groups.get(from) ?? []
    if (kindOf.get(from) !== "control" || list.length < 2) continue
    const to = list.map((g) => g.join(" and ")).join(", ")
    out.push(
      `${list.length} edges with no condition leave ${from.slice("control:".length)} (${to})`
    )
  }
  return out
}

/** 行ごとにアクターを出した形（SPEC 6.2 節）。分けるアクターが無ければ null */
function splitOf(
  usecase: UsecaseDef,
  facts: UsecaseFacts,
  only: ReadonlySet<SceneDef> | null
): Diagram | null {
  const { diagram } = buildDiagram(usecase, facts, only, true, true)
  return diagram.nodes.some((n) => actorBaseOf(n.id) !== null) ? diagram : null
}

/**
 * 1 つのユースケースの図を、何枚に分けるかを決めて、それぞれを組み立てる（SPEC 5.1 節）。
 * 条件の文字の無い流れの線が、1 つのバウンダリから 2 本以上出るなら、始まりの操作ごとに 1 枚。
 * バウンダリは、同じ操作を始める画面をまとめる前の、画面ごとに見る（まとめるのは、それぞれの図の中）。
 * コントロールから 2 本以上出るのは、分けずに、警告する（分けたときは、分けた図ごとに見る）
 */
export function planDiagrams(
  usecase: UsecaseDef,
  facts: UsecaseFacts,
  /**
   * 図のファイルにある、終わりのシーンの形（SPEC 5.5 節。どれをまとめ、どれを分けているか）。ファイルの名前と
   * 始まりから。無ければ、全部を、入る元ごとに分ける
   */
  shapeOf: (fileName: string, start: string | null) => EndShape = () => NO_END_SHAPE
): PlanResult {
  /** 図の 1 枚（終わりのシーンを、ファイルの形のとおりに分ける） */
  const partOf = (
    fileName: string,
    start: string | null,
    diagram: Diagram,
    only: ReadonlySet<SceneDef> | null
  ): DiagramPart => {
    const shape = shapeOf(fileName, start)
    const split = splitOf(usecase, facts, only)
    return {
      fileName,
      start,
      diagram: splitEnds(diagram, shape),
      split: split === null ? null : splitEnds(split, shape)
    }
  }
  const full = buildDiagram(usecase, facts)
  const warnings = [...full.warnings]
  const single: PlanResult = {
    parts: [partOf(`${usecase.name}.robustive.svg`, null, full.diagram, null)],
    warnings: [...warnings, ...controlWarnings(full)]
  }
  // 分けるかどうかは、まとめる前の、画面ごとに決める（SPEC 5.1 節）
  const { kindOf, groups } = flowGroups(buildDiagram(usecase, facts, null, false))
  const split = [...groups].some(
    ([from, list]) => kindOf.get(from) === "boundary" && list.length >= 2
  )
  if (!split) return single

  // シーンの流れ（basics の並びと、入る元の逆）
  const sources = sceneSources(usecase, facts)
  const basics = usecase.scenes.filter((s) => s.course === "basics")
  const next = new Map<SceneDef, SceneDef[]>(usecase.scenes.map((s) => [s, []]))
  for (let i = 1; i < basics.length; i++) {
    const prev = basics[i - 1]
    const cur = basics[i]
    // `ユーザは` のシーンへは、並びの順では進まない（いつも始まり。SPEC 5.2 節）
    if (prev && cur && !isOperation(cur, facts)) next.get(prev)?.push(cur)
  }
  for (const scene of usecase.scenes) {
    for (const src of sources.get(scene) ?? []) {
      const list = next.get(src)
      if (list && !list.includes(scene)) list.push(scene)
    }
  }
  // 画面の外の入口（SPEC 4.4.1 節）も、画面と同じに数える
  const triggered = (scene: SceneDef, screenOnly: boolean): boolean =>
    facts.triggers.some((t) => t.scene === scene.key && (t.screen || !screenOnly)) ||
    entriesOf(facts, scene).length > 0
  const incoming = (scene: SceneDef): boolean =>
    (scene.course === "basics" && basics.indexOf(scene) > 0 && !isOperation(scene, facts)) ||
    (sources.get(scene)?.length ?? 0) > 0
  // 始まり: 始める呼び出しがあるか、どこからも線が入らない操作のシーン。画面と入口が始める、ほかのシーンも。
  // 主語のアクターから入るシーン（`PMOは…`）は、ほかに入る線が無ければ、始まり
  const starts = usecase.scenes.filter(
    (s) =>
      s.course !== "goals" &&
      (isOperation(s, facts)
        ? triggered(s, false) || !incoming(s)
        : triggered(s, true) || (subjectActorOf(s, facts) !== null && !incoming(s)))
  )
  if (starts.length === 0) return single
  const startSet = new Set(starts)

  const parts: DiagramPart[] = []
  const covered = new Set<SceneDef>()
  const used = new Set<string>()
  const nameFor = (part: string): string => {
    let name = `${usecase.name}.${fileSafe(part)}.robustive.svg`
    for (let i = 2; used.has(name); i++)
      name = `${usecase.name}.${fileSafe(part)}_${i}.robustive.svg`
    used.add(name)
    return name
  }
  for (const start of starts) {
    const reach = new Set<SceneDef>([start])
    const queue = [start]
    for (let scene = queue.shift(); scene !== undefined; scene = queue.shift()) {
      for (const n of next.get(scene) ?? []) {
        // ほかの始まりには入らない（その操作は、自分の 1 枚に出る）
        if (reach.has(n) || startSet.has(n)) continue
        reach.add(n)
        queue.push(n)
      }
    }
    for (const s of reach) covered.add(s)
    const built = buildDiagram(usecase, facts, reach)
    for (const w of controlWarnings(built)) if (!warnings.includes(w)) warnings.push(w)
    parts.push(partOf(nameFor(start.key), sceneLabel(start), built.diagram, reach))
  }
  const rest = new Set(usecase.scenes.filter((s) => !covered.has(s)))
  if (rest.size > 0) {
    const fileName = nameFor(UNCONNECTED)
    warnings.push(
      `scenes not reachable from any start (${[...rest].map(sceneLabel).join(", ")}) were put together in ${fileName}`
    )
    const built = buildDiagram(usecase, facts, rest)
    for (const w of controlWarnings(built)) if (!warnings.includes(w)) warnings.push(w)
    parts.push(partOf(fileName, UNCONNECTED, built.diagram, rest))
  }
  return { parts, warnings }
}

/** 赤くしたもの（SPEC 5.2 節）: 呼び出し箇所の無い操作と、入る線の無いシーン */
export type RedKind = "uncalled" | "unreached"

export interface RedScene {
  readonly kind: RedKind
  /** `<コース>/<シーンの鍵>` */
  readonly scene: string
  /** そのシーンが赤く出る図のファイルの名前（分けた図の順） */
  readonly files: readonly string[]
}

/**
 * 分け方の結果から、赤くしたシーンを、シーンの並びの順で挙げる（実行の終わりの一覧に使う。SPEC 5.2 節）。
 * 呼び出し箇所の無い操作は、`boundary:呼び出し箇所なし@<シーン>`、入る線の無いシーンは、そのコントロール
 */
export function redScenesOf(usecase: UsecaseDef, plan: PlanResult): RedScene[] {
  const out: RedScene[] = []
  for (const scene of usecase.scenes) {
    const label = sceneLabel(scene)
    const kinds: [RedKind, string][] = [
      ["uncalled", `boundary:${UNCALLED}@${label}`],
      ["unreached", `control:${label}`]
    ]
    for (const [kind, id] of kinds) {
      const files = plan.parts
        .filter((p) => p.diagram.nodes.some((n) => n.id === id && n.error === true))
        .map((p) => p.fileName)
      if (files.length > 0) out.push({ kind, scene: label, files })
    }
  }
  return out
}
