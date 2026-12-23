import { sceneSources, startersOf } from "./diagram.js"
import { importSpecifier, type ScaffoldImports } from "./importPath.js"
import { NO_FACTS, type Course, type SceneDef, type UsecaseDef } from "./model.js"
import type { TextLanguage } from "./rules.js"
import { scaffoldWords, type ScaffoldWords } from "./scaffoldWords.js"

/**
 * 振る舞いの試験の骨組み（`<ユースケース>.behavior.spec.ts`。SPEC 8.9 節）の文と、試験の無い道筋。文の処理だけ
 * （ファイルを読まない・書かない）。形は docs/specifications/behavior-spec.md
 */

/** 骨組みを作る、1 つのユースケース */
export interface BehaviorSpecTarget {
  readonly domain: string
  readonly usecase: UsecaseDef
  /** 読み込みの道の材料（SPEC 8.6 節。設定の `code.imports`）。無ければ、別名（`@domain/usecases`）のまま */
  readonly imports?: ScaffoldImports
  /** 注釈と置き物の文の言葉（SPEC 8.10 節。設定の `language`）。省けば、日本語 */
  readonly language?: TextLanguage
}

/** 道筋の 1 つの要素（コースとシーンの名前） */
export interface PathStep {
  readonly course: Course
  readonly key: string
}

/** 道筋を置く `describe`（基本コースは Basics、ほかは Alternatives） */
export type PathGroup = "Basics" | "Alternatives"

/** 名前の付いた道筋 */
export interface MissingPath {
  /** 置く所 */
  readonly group: PathGroup
  /**
   * group の中の、入れ子の `describe` の名前の式（外から順に）。基本コースは、初めのシーンの `U.keys.basics.<シーン>` の 1 段。
   * ほかは、外れる前のシーン（基本コースの上で、外れるすぐ前のシーン）と、分岐のシーン（基本コースから初めて外れたシーン）の
   * `U.keys.<コース>.<シーン>` の 2 段
   */
  readonly describes: readonly string[]
  /**
   * `it` の名前の式（基本コースは `"should follow the basic course"`。ほかは `` `should reach ${U.keys.goals.<ゴール>}` ``。
   * 同じ中の `describe` の中で重なれば、2 つめから ` (2)`、` (3)`）
   */
  readonly name: string
  readonly steps: readonly PathStep[]
  /**
   * 基本コースの試験は、骨組みの置き物（終わりのゴールが `todo(…)`）のまま、ファイルにある（`it` を足さず、置き物を
   * 書き換えると言う。behavior-spec.md の 4 節）
   */
  readonly placeholder?: boolean
}

/** JavaScript の名前として書けるか（書けなければ、`X["…"]` で引く。behavior の雛形と同じ決まり） */
const isIdentifier = (name: string): boolean =>
  /^[\p{ID_Start}$_][\p{ID_Continue}$‌‍]*$/u.test(name)

const member = (obj: string, name: string): string =>
  isIdentifier(name) ? `${obj}.${name}` : `${obj}[${JSON.stringify(name)}]`

/** 期待の並びの要素と、名前に使う式（`U.keys.<コース>.<シーン>`） */
const keyExpression = (step: PathStep): string => member(`U.keys.${step.course}`, step.key)

/**
 * 知っているアクターの種別（定義の順）: 設定の `subjects.actors` の鍵（書いた順）のあとに、Scenario のクラスの
 * `static authorizations` の鍵（書いた順）。重なりは 1 つ
 */
function knownKinds(usecase: UsecaseDef): string[] {
  const kinds: string[] = []
  const add = (kind: string): void => {
    if (!kinds.includes(kind)) kinds.push(kind)
  }
  for (const [kind] of usecase.actorNames ?? []) add(kind)
  for (const c of usecase.scenarioClasses ?? []) for (const g of c.grants ?? []) add(g.kind)
  return kinds
}

/** そのシーンを始められる種別（`static authorizations` の並びにある種別。goals は、空） */
function grantedKinds(usecase: UsecaseDef, scene: PathStep): string[] {
  if (scene.course === "goals") return []
  const kinds: string[] = []
  for (const c of usecase.scenarioClasses ?? []) {
    for (const g of c.grants ?? []) {
      if (g[scene.course].includes(scene.key) && !kinds.includes(g.kind)) kinds.push(g.kind)
    }
  }
  return kinds
}

/**
 * 権限で断られる道筋か（SPEC 8.9 節。behavior-spec.md の 3 節）。定義だけから見分ける（behavior の `unauthorized` の表は、
 * 骨組みを作るときには、まだ注釈なので）: 道筋の終わりが、`static authorizations` の並びにあるシーン S からゴール G への線で、
 * S を始められない種別（知っている種別のうち、S の並びに無いもの）があり、G が「断りのゴール」のとき。断りのゴールは、
 * 始められない種別のある、並びのシーンの全部（2 つ以上）から、定義の線（basics の並びの次と `@next`）で進めるゴール
 * （`unauthorized` の表は、並びのシーンの全部を、同じゴールへ送る形なので）。並びのシーンが 1 つだけなら、ふつうの
 * ゴールと見分けが付かないので、見分けない。見分けたら、S と、S で断られる種別（定義の順）
 */
function refusalOf(
  usecase: UsecaseDef,
  steps: readonly PathStep[]
): { readonly scene: PathStep; readonly refused: readonly string[] } | null {
  const goal = steps[steps.length - 1]
  const scene = steps[steps.length - 2]
  if (goal === undefined || scene === undefined || goal.course !== "goals") return null
  const kinds = knownKinds(usecase)
  const refusedAt = (s: PathStep): string[] => {
    const granted = grantedKinds(usecase, s)
    return granted.length === 0 ? [] : kinds.filter((k) => !granted.includes(k))
  }
  const refused = refusedAt(scene)
  if (refused.length === 0) return null
  const checked = usecase.scenes.filter(
    (s) => s.course !== "goals" && refusedAt({ course: s.course, key: s.key }).length > 0
  )
  if (checked.length < 2) return null
  const lines = scenarioLines(usecase)
  const reaches = (from: string): boolean => lines.some((l) => l.from === from && l.to === goal.key)
  return checked.every((s) => reaches(s.key)) ? { scene, refused } : null
}

/**
 * アクターの置き物（SPEC 8.9 節）: その道筋を流せる人。ふつうの道筋は、初めのシーン（基本コースの初めのシーン）を始められる人
 * （`static authorizations` の鍵。図と同じ startersOf）のうち、定義の順で初めの 1 人の名前つき（`todo("アクター（member）")`）。
 * 権限で断られる道筋（refusalOf）は、断られる人: 初めのシーンで断られるなら、断られる種別の初めの 1 人。あとのシーンで
 * 断られるなら、初めのシーンを始められて、そのシーンで断られる人。いなければ、始められる人と、そのシーンで断られる種別を
 * 並べる（フロントではサインインしているのに、バックエンドでは切れている、など）。始められる人がいなければ `todo("アクター")`
 */
function actorPlaceholder(
  usecase: UsecaseDef,
  first: SceneDef,
  steps: readonly PathStep[] | null,
  words: ScaffoldWords
): string {
  const starters = startersOf(usecase, first) ?? []
  const refusal = steps === null ? null : refusalOf(usecase, steps)
  const say = (what: string): string => `todo(${JSON.stringify(what)})`
  if (refusal !== null) {
    const [refused] = refusal.refused
    if (refusal.scene.key === first.key && refusal.scene.course === first.course) {
      if (refused !== undefined) return say(words.actorOf(refused))
    } else {
      const both = starters.find((k) => refusal.refused.includes(k))
      if (both !== undefined) return say(words.actorOf(both))
      const [starter] = starters
      if (starter !== undefined && refused !== undefined) {
        return say(words.actorRefusedAt(starter, refusal.scene.key, refused))
      }
    }
  }
  const [kind] = starters
  return say(kind === undefined ? words.actor : words.actorOf(kind))
}

/**
 * 1 つの `it`（字下げなし。行の並び）。name は、`it` の名前の式。steps は、道筋（権限で断られる道筋かを見る。基本コースは
 * null: 見ない）
 */
function itLines(
  usecase: UsecaseDef,
  name: string,
  expected: readonly string[],
  steps: readonly PathStep[] | null,
  words: ScaffoldWords
): string[] {
  const first = usecase.scenes.find((s) => s.course === "basics")
  if (first === undefined) return []
  const call = `${member("U.basics", first.key)}(${first.takesValues === true ? `todo(${JSON.stringify(words.firstValues)})` : ""})`
  return [
    `it(${name}, async () => {`,
    `  const result = await scenario.run(`,
    `    ${call},`,
    `    ${actorPlaceholder(usecase, first, steps, words)}`,
    `  )`,
    `  expect(result.path).toEqual([`,
    ...expected.map((e, i) => `    ${e}${i < expected.length - 1 ? "," : ""}`),
    `  ])`,
    `})`
  ]
}

/** 基本コースの `it` の名前の式（`describe` の名前は、初めのシーンの keys） */
const BASICS_IT_NAME = JSON.stringify("should follow the basic course")

/** 1 つの `describe`（字下げなし。行の並び）。中は、字下げした body */
const describeLines = (name: string, body: readonly string[]): string[] => [
  `describe(${name}, () => {`,
  ...body.map((l) => `  ${l}`),
  `})`
]

/** 線（from のシーンの次が、to のシーン。鍵で指す） */
export interface SceneLine {
  readonly from: string
  readonly to: string
}

/**
 * 道筋を数える線（behavior-spec.md の 4 節）: 図と同じ足し合わせ（SPEC 4.2 節、4.3 節）。basics の並び（隣り合う 2 つ
 * ずつ）のあとに、定義の `@next` と、behavior から読んだつながり（transitions）を、図と同じ `sceneSources` で（行き先の
 * シーンの定義の順に、元のシーンを、`@next`、読んだ順で）。重なれば 1 つ。transitions が空なら、定義だけの線
 */
export function scenarioLines(
  usecase: UsecaseDef,
  transitions: readonly SceneLine[] = []
): SceneLine[] {
  const lines: SceneLine[] = []
  const add = (from: string, to: string): void => {
    if (from === to || lines.some((l) => l.from === from && l.to === to)) return
    lines.push({ from, to })
  }
  const basics = usecase.scenes.filter((s) => s.course === "basics")
  basics.forEach((scene, i) => {
    const prev = basics[i - 1]
    if (prev !== undefined) add(prev.key, scene.key)
  })
  for (const [scene, sources] of sceneSources(usecase, { ...NO_FACTS, transitions })) {
    for (const src of sources) add(src.key, scene.key)
  }
  return lines
}

/**
 * 骨組みの文（behavior-spec.md の 3 節）。support は、骨組みから見た、支えのファイルの読み込みの道（拡張子なし）。
 * basics にシーンが無ければ、流すシーンが無いので、`describe("Basics")` に `it.todo` だけの形。定義（basics の並びと
 * `@next`）から数えた道筋に、基本コースがあれば、期待の並びの終わりは、そのゴール。ほかの道筋があれば、
 * `describe("Alternatives")` を、試験の無い道筋を言う文と同じ形で書く
 */
export function behaviorSpecText(target: BehaviorSpecTarget, support: string): string {
  const { domain, usecase } = target
  const words = scaffoldWords(target.language)
  const usecases = JSON.stringify(
    importSpecifier("@domain/usecases", "behaviorSpec", target.imports)
  )
  const describeName = member(`${member("R", domain)}.keys`, usecase.name)
  const basics = usecase.scenes.filter((s) => s.course === "basics")
  const first = basics[0]
  if (first === undefined) {
    return [
      `import { describe, it } from "vitest"`,
      `import { R } from ${usecases}`,
      ``,
      `describe(${describeName}, () => {`,
      `  describe("Basics", () => {`,
      `    it.todo("Basics")`,
      `  })`,
      `})`,
      ``
    ].join("\n")
  }
  // 定義だけ（basics の並びと `@next`。behavior は読まない）から、4 節と同じ数え方で道筋を数える
  const named = namePaths(usecase, scenarioPaths(usecase, scenarioLines(usecase)))
  const base = named.find((p) => p.group === "Basics")
  const alternatives = named.filter((p) => p.group === "Alternatives")
  const goals = usecase.scenes.filter((s) => s.course === "goals")
  const goal = goals[0]
  const expected =
    base !== undefined
      ? base.steps.map(keyExpression)
      : [
          ...basics.map(keyExpression),
          goals.length === 1 && goal !== undefined
            ? keyExpression(goal)
            : `todo(${JSON.stringify(words.basicsGoal)})`
        ]
  const alternativeLines =
    alternatives.length === 0
      ? []
      : [
          ``,
          `  describe("Alternatives", () => {`,
          ...missingPathLines(usecase, alternatives, target.language).map((l) => `    ${l}`),
          `  })`
        ]
  return [
    `import { describe, expect, it } from "vitest"`,
    `import { R } from ${usecases}`,
    `import { todo, useScenarioRunner } from ${JSON.stringify(support)}`,
    ``,
    `describe(${describeName}, () => {`,
    `  const U = ${member(member("R", domain), usecase.name)}`,
    `  const scenario = useScenarioRunner()`,
    ``,
    `  describe("Basics", () => {`,
    ...describeLines(
      keyExpression(first),
      itLines(usecase, BASICS_IT_NAME, expected, null, words)
    ).map((l) => `    ${l}`),
    `  })`,
    ...alternativeLines,
    `})`,
    ``
  ].join("\n")
}

/**
 * 道筋（behavior-spec.md の 4 節）: 基本コースの初めのシーンから、読めた線（transitions。鍵で指す）をたどり、ゴール（goals の
 * シーン）に着くまでの並び。深さ優先で、線の並びの順。ゴールでないシーンで止まる枝（ガワだけのシーン、読めなかった式の先、
 * 出る線の無い basics／alternatives のシーン）は、道筋にしない。同じシーンを 2 度通らない（通ったシーンへ戻る線は、
 * たどらない）。線が 1 本も無い（behavior が、まだガワだけ）なら、空
 */
export function scenarioPaths(
  usecase: UsecaseDef,
  transitions: readonly SceneLine[]
): PathStep[][] {
  const first = usecase.scenes.find((s) => s.course === "basics")
  if (first === undefined) return []
  const courseOf = new Map<string, Course>()
  for (const s of usecase.scenes) if (!courseOf.has(s.key)) courseOf.set(s.key, s.course)
  const next = new Map<string, string[]>()
  for (const { from, to } of transitions) {
    if (!courseOf.has(from) || !courseOf.has(to)) continue
    const list = next.get(from) ?? []
    if (!list.includes(to)) list.push(to)
    next.set(from, list)
  }
  const paths: PathStep[][] = []
  const walk = (trail: string[]): void => {
    const here = trail[trail.length - 1] as string
    // ゴールに着いたら、道筋（ゴールでないシーンで止まる枝は、道筋にしない。書きかけの behavior の途中までを言わない）
    if (courseOf.get(here) === "goals") {
      paths.push(trail.map((key) => ({ course: courseOf.get(key) as Course, key })))
      return
    }
    for (const to of next.get(here) ?? []) {
      if (trail.includes(to)) continue
      walk([...trail, to])
    }
  }
  walk([first.key])
  return paths
}

const sameStep = (a: PathStep, b: PathStep): boolean => a.course === b.course && a.key === b.key

/**
 * 道筋の置く所と名前（behavior-spec.md の 4 節）。基本コース（basics の全部を順に通り、ゴールに着く、初めの道筋）は
 * Basics の、初めのシーンの keys の `describe` の、`it("should follow the basic course")`。ほかは Alternatives の、外れる
 * 前のシーンの keys の `describe` の中の、分岐のシーン（基本コース（無ければ、basics の並び）から初めて外れたシーン）の keys
 * の `describe` の、`` it(`should reach ${ゴール}`) ``。同じ中の `describe` の中で名前が重なれば、2 つめから、終わりに
 * ` (2)`、` (3)`。重なりは、渡した道筋の全部で決める
 */
export function namePaths(
  usecase: UsecaseDef,
  paths: readonly (readonly PathStep[])[]
): MissingPath[] {
  const basics: PathStep[] = usecase.scenes
    .filter((s) => s.course === "basics")
    .map((s) => ({ course: s.course, key: s.key }))
  const isBase = (p: readonly PathStep[]): boolean =>
    p.length === basics.length + 1 &&
    basics.every((b, i) => sameStep(b, p[i] as PathStep)) &&
    p[p.length - 1]?.course === "goals"
  const baseIndex = paths.findIndex(isBase)
  const reference = baseIndex >= 0 ? (paths[baseIndex] as readonly PathStep[]) : basics
  const used = new Map<string, number>()
  return paths.map((steps, i): MissingPath => {
    if (i === baseIndex) {
      return {
        group: "Basics",
        describes: [keyExpression(steps[0] as PathStep)],
        name: BASICS_IT_NAME,
        steps
      }
    }
    let at = 0
    while (
      at < steps.length - 1 &&
      at < reference.length &&
      sameStep(steps[at] as PathStep, reference[at] as PathStep)
    ) {
      at++
    }
    const describes = [
      keyExpression(steps[Math.max(at - 1, 0)] as PathStep),
      keyExpression(steps[at] as PathStep)
    ]
    const text = `should reach \${${keyExpression(steps[steps.length - 1] as PathStep)}}`
    const slot = [...describes, text].join("\n")
    const n = (used.get(slot) ?? 0) + 1
    used.set(slot, n)
    return {
      group: "Alternatives",
      describes,
      name: `\`${text}${n === 1 ? "" : ` (${n})`}\``,
      steps
    }
  })
}

/** ファイルの中の、配列の書き方の要素（`keys` からの取り出しは、コースつき。シーンの名前の文字は、コース無し） */
export interface ArrayElement {
  readonly course: Course | null
  readonly key: string
}

/** 道筋と、配列（要素の数と並び）が同じか */
const covers = (array: readonly ArrayElement[], steps: readonly PathStep[]): boolean =>
  array.length === steps.length &&
  array.every((e, i) => {
    const s = steps[i] as PathStep
    return e.key === s.key && (e.course === null || e.course === s.course)
  })

/**
 * 試験の無い道筋（置く所と名前つき。並びは、道筋の順）。数える線は、basics の並び、定義の `@next`、behavior から読んだ
 * つながり（transitions）の足し合わせ（scenarioLines）
 */
export function missingPaths(
  usecase: UsecaseDef,
  transitions: readonly SceneLine[],
  arrays: readonly (readonly ArrayElement[])[],
  /** 終わりの要素だけが置き物の配列の、置き物の前までの要素（readSpecArrays の placeholders） */
  placeholders: readonly (readonly ArrayElement[])[] = []
): MissingPath[] {
  return namePaths(usecase, scenarioPaths(usecase, scenarioLines(usecase, transitions)))
    .filter((p) => !arrays.some((a) => covers(a, p.steps)))
    .map((p) =>
      p.group === "Basics" && placeholders.some((a) => covers(a, p.steps.slice(0, -1)))
        ? { ...p, placeholder: true }
        : p
    )
}

/** 基本コースのゴールが置き物のままのときの、見出しと、書き換える先（字下げなし） */
export function placeholderLines(
  path: MissingPath,
  language?: TextLanguage
): { head: string; goal: string } {
  const goal = path.steps[path.steps.length - 1] as PathStep
  const placeholder = `todo(${JSON.stringify(scaffoldWords(language).basicsGoal)})`
  return {
    head: `the basics goal is still a placeholder (replace ${placeholder} with the line below):`,
    goal: keyExpression(goal)
  }
}

/** `[missing]` の見出しの、足す所 */
export const missingPathPlace = (group: PathGroup): string => `describe(${JSON.stringify(group)})`

/**
 * `[missing]` の下に出す、足す文（字下げなし）。paths は、1 つの足す所（Basics か Alternatives）の、試験の無い道筋。
 * 入れ子の `describe` ごとに、その中の `it` を、道筋の順に並べる。外の段は、シナリオの順。中の段は、初めに出た順
 */
export function missingPathLines(
  usecase: UsecaseDef,
  paths: readonly MissingPath[],
  language?: TextLanguage
): string[] {
  const words = scaffoldWords(language)
  const nest = (list: readonly MissingPath[], depth: number): string[] => {
    const order: string[] = []
    const byName = new Map<string, MissingPath[]>()
    const lines: string[] = []
    for (const p of list) {
      const name = p.describes[depth]
      if (name === undefined) continue
      const group = byName.get(name)
      if (group === undefined) {
        order.push(name)
        byName.set(name, [p])
      } else group.push(p)
    }
    for (const p of list) {
      if (p.describes[depth] === undefined) {
        // 基本コースの道筋は、断られる道筋と見ない（ふつうの道筋）
        const steps = p.group === "Basics" ? null : p.steps
        lines.push(...itLines(usecase, p.name, p.steps.map(keyExpression), steps, words))
      }
    }
    return [
      ...lines,
      ...order.flatMap((name) => describeLines(name, nest(byName.get(name) ?? [], depth + 1)))
    ]
  }
  // 外の describe は、シナリオの順（外れる前のシーンが、道筋の上で早いものから）。同じ所なら、道筋を数えた順のまま
  // （sort は安定）。中の describe と it は、道筋を数えた順で、初めに出た順（behavior-spec.md の 4 節の「並び」）
  const at = (p: MissingPath): number =>
    p.steps.findIndex((s) => keyExpression(s) === p.describes[0])
  return nest(
    [...paths].sort((a, b) => at(a) - at(b)),
    0
  )
}
