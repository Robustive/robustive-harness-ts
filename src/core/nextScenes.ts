import { scenarioLines } from "./behaviorSpec.js"
import { isOperation, sceneSources, scenesByKey, subjectActorOf } from "./diagram.js"
import {
  NO_FACTS,
  compareStrings,
  type Course,
  type SceneDef,
  type UsecaseDef,
  type UsecaseFacts
} from "./model.js"

/**
 * 定義とコードの、次のシーンの食い違い（SPEC 4.7 節）。シーンごとに、定義の側（basics の並びの次と `@next`）と、コードの
 * 側（そのシーンの処理から読めた線）の、次のシーンの集まりを比べる。文の処理だけ（ファイルを読まない）
 */

/** 1 つのユースケースの、比べる材料 */
export interface NextScenesInput {
  readonly usecase: UsecaseDef
  /** コードから読んだこと（environment と組ごと。つながりは、足し合わせる） */
  readonly facts: readonly UsecaseFacts[]
  /** まだガワ（`NotImplementedYet` の印。SPEC 8.4 節）のシーン（`<コース>/<シーン>`） */
  readonly pending: ReadonlySet<string>
  /** 読めなかった、シーンを作る式（SPEC 4.8 節）があるか */
  readonly unread: boolean
}

/**
 * 食い違いの 1 つ。missing: 定義にあるのに、コードに無い。extra: コードにあるのに、定義に無い
 */
export interface NextSceneMismatch {
  readonly kind: "missing" | "extra"
  readonly usecase: string
  readonly course: Course
  readonly scene: string
  /** 次のシーンの鍵 */
  readonly next: string
}

/** 定義の側の、1 つの行き先 */
export interface DefinedNext {
  /** 行き先のシーンの鍵 */
  readonly to: string
  /**
   * 求める線か。アクターの主語のシーンへ入る、basics の並びの線（`@next` に無いもの）は、求めない（進んでもよい。
   * 操作は、画面か入口が始める）
   */
  readonly required: boolean
}

/**
 * 定義の側の、次のシーン（SPEC 4.7 節）: 道筋を数える線（basics の並びの次と `@next`。誤りの `@next` は除く。
 * scenarioLines）を、元のシーンの鍵ごとに、線の順で。アクターの主語のシーンの見分けは、facts（どれか 1 つで、操作か、
 * アクターの主語）で
 */
export function definedNextScenes(
  usecase: UsecaseDef,
  facts: readonly UsecaseFacts[]
): Map<string, DefinedNext[]> {
  const nextPairs = new Set<string>()
  for (const [dst, srcs] of sceneSources(usecase, NO_FACTS)) {
    for (const src of srcs) nextPairs.add(`${src.key}\0${dst.key}`)
  }
  const basics = usecase.scenes.filter((s) => s.course === "basics")
  const optional = (from: string, to: string): boolean => {
    if (nextPairs.has(`${from}\0${to}`)) return false
    const i = basics.findIndex((s, n) => n > 0 && s.key === to && basics[n - 1]?.key === from)
    const scene = basics[i]
    if (scene === undefined) return false
    return facts.some((f) => isOperation(scene, f) || subjectActorOf(scene, f) !== null)
  }
  const defined = new Map<string, DefinedNext[]>()
  for (const { from, to } of scenarioLines(usecase)) {
    const list = defined.get(from) ?? []
    list.push({ to, required: !optional(from, to) })
    defined.set(from, list)
  }
  return defined
}

/**
 * 雛形のガワに注釈で書く、進む先（scaffold-typescript.md の 1 節、scaffold-java.md の 6 節）: 定義だけから（コードを
 * 読まない）、食い違いの検査が求める線（definedNextScenes の required）の行き先を、元のシーンの鍵ごとに、線の順で。
 * アクターの主語のシーンへ入る、basics の並びの線は、書かない（食い違いの検査と同じ見分け。コードの事実は無いので、
 * 入口のデータの無い見分け）。行き先は、定義のシーン（同じ鍵が 2 つのコースにあれば、先のもの）
 */
export function scaffoldNextScenes(usecase: UsecaseDef): Map<string, SceneDef[]> {
  const byKey = scenesByKey(usecase)
  const out = new Map<string, SceneDef[]>()
  for (const [from, list] of definedNextScenes(usecase, [NO_FACTS])) {
    const scenes = list
      .filter((d) => d.required)
      .map((d) => byKey.get(d.to))
      .filter((s): s is SceneDef => s !== undefined)
    if (scenes.length > 0) out.set(from, scenes)
  }
  return out
}

/**
 * 1 つのユースケースの、次のシーンの食い違い（シーンの定義の順。1 つのシーンの中は、missing、extra の順に、行き先の
 * シーンの定義の順）。言わない場合（SPEC 4.7 節）:
 * - コードから読めた線の無いシーン（behavior の無いユースケース、処理の無いシーン）
 * - まだガワのシーン（印が 1 つでもあれば、ほかの return があっても、そのシーンは比べない）
 * - 読めなかった式のあるユースケースの、missing のほう（どのシーンの式かは、決まらないので、ユースケースの全部）
 * - `ユーザは` のシーン（アクターの主語のシーン）へ入る、basics の並びの線は、定義の側に、求めない（コードが進んでも、
 *   食い違いにしない）
 * - 元と行き先が同じ線（図でも引かない）
 */
export function nextSceneMismatches(input: NextScenesInput): NextSceneMismatch[] {
  const { usecase, facts, pending, unread } = input
  const byKey = scenesByKey(usecase)
  const order = (key: string): number => {
    const scene = byKey.get(key)
    return scene === undefined ? -1 : usecase.scenes.indexOf(scene)
  }
  const byOrder = (a: string, b: string): number => order(a) - order(b) || compareStrings(a, b)

  // 定義の側: 道筋を数える線（basics の並びと `@next`。誤りの `@next` は除く）
  const defined = definedNextScenes(usecase, facts)

  // コードの側: 読めた線の足し合わせ
  const coded = new Map<string, string[]>()
  for (const f of facts) {
    for (const { from, to } of f.transitions) {
      if (from === to || !byKey.has(from) || !byKey.has(to)) continue
      const list = coded.get(from) ?? []
      if (!list.includes(to)) list.push(to)
      coded.set(from, list)
    }
  }

  const out: NextSceneMismatch[] = []
  for (const scene of usecase.scenes) {
    if (byKey.get(scene.key) !== scene) continue
    if (pending.has(`${scene.course}/${scene.key}`)) continue
    const code = coded.get(scene.key) ?? []
    if (code.length === 0) continue
    const def = defined.get(scene.key) ?? []
    const at = { usecase: usecase.name, course: scene.course, scene: scene.key }
    if (!unread) {
      const missing = def.filter((d) => d.required && !code.includes(d.to)).map((d) => d.to)
      for (const next of missing.sort(byOrder)) out.push({ kind: "missing", ...at, next })
    }
    const extra = code.filter((to) => !def.some((d) => d.to === to))
    for (const next of extra.sort(byOrder)) out.push({ kind: "extra", ...at, next })
  }
  return out
}

/** 食い違いの文（頭の `誤り: ` は除く。SPEC 4.7 節） */
export function nextSceneMismatchText(m: NextSceneMismatch): string {
  const place = `${m.usecase}: ${m.course}/${m.scene}`
  return m.kind === "missing"
    ? `${place}: the code does not go to the next scene "${m.next}" in the definition`
    : `${place}: the code goes to the next scene "${m.next}", which is not in the definition (write @next in the definition, or fix the code)`
}
