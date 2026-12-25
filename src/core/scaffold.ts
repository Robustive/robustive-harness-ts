import {
  behaviorSpecText,
  missingPathLines,
  missingPathPlace,
  placeholderLines,
  type MissingPath
} from "./behaviorSpec.js"
import { importSpecifier, type ScaffoldImports } from "./importPath.js"
import { COURSES, compareStrings, type Course, type SceneDef, type UsecaseDef } from "./model.js"
import { scaffoldNextScenes } from "./nextScenes.js"
import type { TextLanguage } from "./rules.js"
import { isEnglishName, sceneSideOf } from "./sceneName.js"
import { scaffoldWords, SCAFFOLD_WORDS, type ScaffoldWords } from "./scaffoldWords.js"

/**
 * `scaffold`（SPEC 1.2 節、8.6 節）の、雛形の文と、標準出力の文を作る。文の処理だけ（ファイルを読まない・書かない）。
 * 雛形の文の形は docs/specifications/scaffold-typescript.md。決まった 1 つの形で出す（名前の長さで、折り方を変えない）
 */

/** 雛形を作る、1 つのユースケース */
export interface ScaffoldTarget {
  /** ドメイン（`usecases` のフォルダの直下のフォルダの名前） */
  readonly domain: string
  readonly usecase: UsecaseDef
  /** 定義のファイルの名前（拡張子を除く）。読み込む道（`@domain/usecases/<ドメイン>/<名前>`）に使う */
  readonly module: string
  /**
   * 読み込みの道の材料（SPEC 8.6 節。設定の `code.imports`）。無ければ、別名（`@domain/…`）のまま出す
   */
  readonly imports?: ScaffoldImports
  /** 注釈と置き物の文の言葉（SPEC 8.10 節。設定の `language`）。省けば、日本語 */
  readonly language?: TextLanguage
  /**
   * 入口の型を、定義の隣のファイル（`<usecases>/<ドメイン>/<ユースケース>.endpoints.ts`）に書くか（設定に projects があるとき。
   * projects.md の 7 節）。省けば、behavior に書く（今までの形）
   */
  readonly endpointsBeside?: boolean
  /**
   * バックエンド（Java）で動くシーン（`<コース>/<シーンの鍵>`。Java の骨組みにガワの出るシーン。バックエンドが Java の形
   * （分けた形と、1 つのフォルダの形）のときだけ。projects.md の 12 節）。渡せば、behavior の、このシーンのガワと、入口のガワの全部を、`RunsInBackend: …` の印で出す（「次の
   * シーン」の注釈は出さない）。省けば、今までどおり、全部を `NotImplementedYet: …` で出す
   */
  readonly backendScenes?: ReadonlySet<string>
}

/** 定義のファイルの別名（`@domain/usecases/<ドメイン>/<名前>`。相対の道のときは、ScaffoldImports の exact で引く） */
export const definitionAlias = (target: { readonly domain: string; readonly module: string }) =>
  `@domain/usecases/${target.domain}/${target.module}`

/** 入口の型のファイルの別名（`@domain/usecases/<ドメイン>/<ユースケース>.endpoints`。projects.md の 7 節） */
export const endpointsAlias = (target: { readonly domain: string; readonly usecase: UsecaseDef }) =>
  `@domain/usecases/${target.domain}/${target.usecase.name}.endpoints`

/** 約束の根の土台の、入口の型 `Endpoints` のファイルの別名（`<usecases>/endpoints.ts`。projects.md の 7 節） */
export const ENDPOINTS_BASE_ALIAS = "@domain/usecases/endpoints"

/** behavior のファイルの別名（`@shared/behaviors/<ドメイン>/<ユースケース>.behavior`） */
export const behaviorAlias = (target: { readonly domain: string; readonly usecase: UsecaseDef }) =>
  `@shared/behaviors/${target.domain}/${target.usecase.name}.behavior`

/** kind のファイルから見た、別名 alias の読み込みの道（設定の code.imports に従う） */
const from = (target: ScaffoldTarget, kind: ScaffoldKind, alias: string): string =>
  JSON.stringify(importSpecifier(alias, kind, target.imports))

/** 「まだ書いていない」の印の頭（SPEC 1.2 節） */
export const NOT_IMPLEMENTED = "NotImplementedYet"

/**
 * 印の文字: `NotImplementedYet: <ドメイン>.<ユースケース>.<コース>.<シーンの鍵>`（SPEC 1.2 節。Java の実行の仕組みが作る
 * 道と同じ形）
 */
export const notImplementedText = (
  domain: string,
  usecase: string,
  course: Course,
  key: string
): string => `${NOT_IMPLEMENTED}: ${domain}.${usecase}.${course}.${key}`

/**
 * バックエンド（Java）で動くシーンの印の頭（projects.md の 12 節）。`check` は数えない。形は `NotImplementedYet` の印と、頭の語の
 * ほかは同じ（`RunsInBackend: <ドメイン>.<ユースケース>.<コース>.<シーンの鍵>`。入口は `….endpoints.<コース>.<シーン>`）
 */
export const RUNS_IN_BACKEND = "RunsInBackend"

/** Java の入口の印の、コースの前に入る語（`<ドメイン>.<ユースケース>.endpoints.<コース>.<シーン>`。SPEC 8.7 節） */
export const ENDPOINTS_SEGMENT = "endpoints"

/** 鍵を取り出す別名（basics: B、alternatives: A、goals: G） */
const ALIAS: Readonly<Record<Course, string>> = { basics: "B", alternatives: "A", goals: "G" }

/** JavaScript の名前として書けるか（書けなければ、`X["…"]` で引く） */
const isIdentifier = (name: string): boolean =>
  /^[\p{ID_Start}$_][\p{ID_Continue}$‌‍]*$/u.test(name)

/** `obj.name` か `obj["name"]` */
const member = (obj: string, name: string): string =>
  isIdentifier(name) ? `${obj}.${name}` : `${obj}[${JSON.stringify(name)}]`

/** 型の名前から `Scenes` を取ったもの（`ViewPublicProfileScenes` → `ViewPublicProfile`） */
const stemOf = (usecase: UsecaseDef): string => usecase.typeName.replace(/Scenes$/, "")

const keysOf = (usecase: UsecaseDef, course: Course): string[] =>
  usecase.scenes.filter((s) => s.course === course).map((s) => s.key)

/** シーンのある、そのコースの並び（定義の順: basics、alternatives、goals） */
const coursesWithScenes = (usecase: UsecaseDef, courses: readonly Course[]): Course[] =>
  COURSES.filter((c) => courses.includes(c) && keysOf(usecase, c).length > 0)

/** 鍵を取り出す行（`const { basics: B, alternatives: A } = R.<d>.<u>.keys`） */
function keysLine(target: ScaffoldTarget, courses: readonly Course[]): string {
  const parts = courses.map((c) => `${c}: ${ALIAS[c]}`).join(", ")
  const path = member(member("R", target.domain), target.usecase.name)
  return `  const { ${parts} } = ${path}.keys`
}

/**
 * シーンごとのガワ（`[B.X]: () => { throw new Error("NotImplementedYet: …") }`）。indent は、`[` の前の空白。
 * 間は `,` でつなぎ、終わりには付けない。バックエンド（Java）で動くシーン（target.backendScenes）は、注釈 1 行と
 * `RunsInBackend: …` の印（projects.md の 12 節）
 */
function shellLines(
  target: ScaffoldTarget,
  scenes: readonly { readonly course: Course; readonly key: string }[],
  indent: string
): string[] {
  const nexts = scaffoldNextScenes(target.usecase)
  const words = scaffoldWords(target.language)
  return scenes.flatMap(({ course, key }, i) => {
    const backend = target.backendScenes?.has(`${course}/${key}`) === true
    const place = `${target.domain}.${target.usecase.name}.${course}.${key}`
    return [
      `${indent}[${member(ALIAS[course], key)}]: () => {`,
      ...(backend
        ? [`${indent}  ${words.runsInBackend}`]
        : nextSceneComment(target, key, nexts.get(key) ?? []).map((l) => `${indent}  ${l}`)),
      `${indent}  throw new Error(${JSON.stringify(backend ? `${RUNS_IN_BACKEND}: ${place}` : notImplementedText(target.domain, target.usecase.name, course, key))})`,
      `${indent}}${i < scenes.length - 1 ? "," : ""}`
    ]
  })
}

/** 進む先の注釈の見出し（1 つなら `次のシーン:`、2 つ以上なら、条件を書いてどれかへ進む。Java の骨組みと同じ） */
export const nextSceneHeading = (
  count: number,
  words: ScaffoldWords = SCAFFOLD_WORDS.ja
): string => (count === 1 ? words.nextOne : words.nextMany)

/**
 * ガワの、印の行の前に置く、進む先の注釈（scaffold-typescript.md の 1 節）。字下げなし。進む先が無ければ、空。
 * 式は、本物の書き方と同じ（`scenario.just(scenario.<コース>.<シーン>(…))`）。注釈は、100 桁を超えても折らない。
 * フロントからバックエンドへ渡す口を出すユースケースで、バックエンドでないシーンから、入口の候補へ進む先は、口へ渡す形
 * （`frontend.handOverToBackend(scenario.<コース>.<シーン>(…), scenario)`。SPEC 8.6 節）
 */
function nextSceneComment(
  target: ScaffoldTarget,
  key: string,
  nexts: readonly SceneDef[]
): string[] {
  if (nexts.length === 0) return []
  const from = target.usecase.scenes.find((s) => s.key === key)
  const entries = handsOverToBackend(target.usecase)
    ? endpointCandidates(target.usecase).map((e) => e.scene)
    : []
  const handOver = (s: SceneDef): boolean =>
    from !== undefined && from.subject !== "backend" && entries.includes(s)
  return [
    nextSceneHeading(nexts.length, scaffoldWords(target.language)),
    ...nexts.map((s) => {
      const scene = `${member(`scenario.${s.course}`, s.key)}(${s.takesValues === true ? "{ … }" : ""})`
      return handOver(s)
        ? `//   return frontend.handOverToBackend(${scene}, scenario)`
        : `//   return scenario.just(${scene})`
    })
  ]
}

/**
 * behavior の、終わりのガワのあとに置く、権限で断られたときの行き先の注釈（scaffold-typescript.md の 1 節。字下げなし）。
 * 載せるのは、Scenario のクラスの `static authorizations` で、どれかの種別の並びにあるシーンのうち、次のシーンの注釈と
 * 同じ線で、ゴールへ進むもの（コースは basics、alternatives の順、中は定義の順）。行き先の候補は、そのシーンから進む
 * ゴールの全部（定義の順）。載せるシーンが無い、クラスが無い、authorizations が無いか読めない、なら、空
 */
function unauthorizedComment(target: ScaffoldTarget): string[] {
  const usecase = target.usecase
  const grants = (usecase.scenarioClasses ?? []).flatMap((c) => c.grants ?? [])
  // 型で鍵を確かめるための、Scenario のクラス（`satisfies UnauthorizedGoals<typeof <クラス>.authorizations, …>`）
  const scenarioClass = grantedClass(usecase)
  if (grants.length === 0 || scenarioClass === undefined) return []
  // 入口のガワを出すなら、クラスは、もう読み込んである（`WithEndpoints` の 4 つめの型引数）
  const classImported = endpointCandidates(usecase).length > 0
  const words = scaffoldWords(target.language)
  const nexts = scaffoldNextScenes(usecase)
  const order = (scene: SceneDef): number => usecase.scenes.indexOf(scene)
  const blocks: string[][] = []
  for (const course of ["basics", "alternatives"] as const) {
    const granted = new Set(grants.flatMap((g) => g[course]))
    const entries = usecase.scenes
      .filter((s) => s.course === course && granted.has(s.key))
      .map((s) => ({
        key: s.key,
        goals: (nexts.get(s.key) ?? [])
          .filter((n) => n.course === "goals")
          .sort((a, b) => order(a) - order(b))
      }))
      .filter((e) => e.goals.length > 0)
    if (entries.length === 0) continue
    const lines = [`//   ${course}: {`]
    entries.forEach((e, i) => {
      // ゴールを返すだけ（アクターを受けない。scenario.just で包まない。prototype-boilerplate の形）
      const calls = e.goals.map(
        (g) => `${member("scenario.goals", g.key)}(${g.takesValues === true ? "{ … }" : ""})`
      )
      const head = `//     [${member(ALIAS[course], e.key)}]: () =>`
      const [only] = calls
      const entry =
        calls.length === 1 && only !== undefined
          ? [`${head} ${only}`]
          : [head, `//       ${words.unauthorizedGoals}`, ...calls.map((c) => `//       ${c}`)]
      if (i < entries.length - 1) entry[entry.length - 1] += ","
      lines.push(...entry)
    })
    lines.push("//   }")
    blocks.push(lines)
  }
  if (blocks.length === 0) return []
  const scenes = `${stemOf(usecase)}Scenes`
  return [
    classImported ? words.unauthorizedHeadingOne : words.unauthorizedHeading,
    ...(classImported
      ? []
      : [
          `//   import type { ${scenarioClass.name} } from ${from(target, "behavior", definitionAlias(target))}`
        ]),
    `//   import type { UnauthorizedGoals } from ${from(target, "behavior", "@shared/scenarioDelegate")}`,
    "// unauthorized: {",
    ...blocks.flatMap((b, i) => (i < blocks.length - 1 ? [...b.slice(0, -1), "//   },"] : b)),
    `// } satisfies UnauthorizedGoals<typeof ${scenarioClass.name}.authorizations, ${scenes}>`
  ]
}

/**
 * `static authorizations` を読めた、初めの Scenario のクラス（権限の行き先の注釈と、入口の `actor` の型を絞る
 * `WithEndpoints` の 4 つめの型引数 `typeof <クラス>.authorizations` が指す）。無ければ undefined
 */
const grantedClass = (usecase: UsecaseDef) =>
  (usecase.scenarioClasses ?? []).find((c) => (c.grants ?? []).length > 0)

/** 1 行が 100 桁を超えるなら、型引数を 1 つ 1 行に折る（Prettier と同じ折り方） */
const typeArgsLines = (head: string, args: readonly string[], tail: string): string[] => {
  const one = `${head}<${args.join(", ")}>${tail}`
  return one.length <= 100
    ? [one]
    : [`${head}<`, ...args.map((a, i) => `  ${a}${i < args.length - 1 ? "," : ""}`), `>${tail}`]
}

/** 入口の鍵を取り出す別名（basics: EB、alternatives: EA。SPEC 8.6 節） */
const ENTRY_ALIAS: Readonly<Record<"basics" | "alternatives", string>> = {
  basics: "EB",
  alternatives: "EA"
}

/**
 * 入口の候補（SPEC 1.2 節、8.6 節）: basics と alternatives のシーンのうち、主語がバックエンド（`バックエンド`／`backend` と、
 * 設定で足したバックエンドの主語）で、Scenario のクラスの `static authorizations` の、どれかの種別の並びにあるもの。
 * 並びは、定義の順（basics、alternatives）。アクターが主語のシーンは、主語から側が決まらないので、出さない
 */
export function endpointCandidates(
  usecase: UsecaseDef
): { readonly course: "basics" | "alternatives"; readonly scene: SceneDef }[] {
  const grants = (usecase.scenarioClasses ?? []).flatMap((c) => c.grants ?? [])
  return (["basics", "alternatives"] as const).flatMap((course) => {
    const granted = new Set(grants.flatMap((g) => g[course]))
    return usecase.scenes
      .filter((s) => s.course === course && s.subject === "backend" && granted.has(s.key))
      .map((scene) => ({ course, scene }))
  })
}

/**
 * バックエンド（Java）で動くシーン（`<コース>/<シーンの鍵>`。basics と alternatives の、定義の順）。Java の骨組みにガワの出る
 * シーンと同じ分け方（sceneSideOf。中立の形の読み手と同じ）で分ける。入口は、雛形が入口の型に書くもの（入口の候補）
 * （projects.md の 12 節。バックエンドが Java のときに、ScaffoldTarget の backendScenes に渡す）
 */
export function backendScenesOf(usecase: UsecaseDef): ReadonlySet<string> {
  const entries = new Set(endpointCandidates(usecase).map((e) => e.scene.key))
  return new Set(
    usecase.scenes
      .filter(
        (s) => s.course !== "goals" && sceneSideOf(s.subject, entries.has(s.key)) === "backend"
      )
      .map((s) => `${s.course}/${s.key}`)
  )
}

/**
 * フロントからバックエンドへ渡す口を、雛形に出すか（SPEC 8.6 節）: 入口の候補があり、フロントが関わるユースケース
 * （フロントが関わらないユースケースには、口へ渡すシーンが無い）
 */
export const handsOverToBackend = (usecase: UsecaseDef): boolean =>
  endpointCandidates(usecase).length > 0 && !isFrontendLess(usecase)

/** 入口の候補のあるコース（定義の順） */
const entryCourses = (candidates: ReturnType<typeof endpointCandidates>) =>
  (["basics", "alternatives"] as const).filter((c) => candidates.some((e) => e.course === c))

/**
 * 入口の型（`export type <Usecase>Endpoints = Endpoints<…>`。scaffold-typescript.md の 1 節）。値の形は、同じ名前のシーンの
 * 値の型から導く（`Pick<<Usecase>Scenes["basics"], typeof EB.<シーン>>`。コースが 2 つなら `&` でつなぐ）
 */
function endpointsTypeLines(
  target: ScaffoldTarget,
  candidates: ReturnType<typeof endpointCandidates>
): string[] {
  const stem = stemOf(target.usecase)
  const picks = entryCourses(candidates).map((course) => {
    const names = candidates
      .filter((e) => e.course === course)
      .map((e) => `typeof ${member(ENTRY_ALIAS[course], e.scene.key)}`)
      .join(" | ")
    return `Pick<${stem}Scenes[${JSON.stringify(course)}], ${names}>`
  })
  return [
    scaffoldWords(target.language).endpointsDoc,
    `export type ${stem}Endpoints = Endpoints<`,
    `  ${stem}Scenes,`,
    `  ${picks.join(" & ")}`,
    ">"
  ]
}

/**
 * 入口のガワ（`endpoints: { <コース>: { [EB.X]: async (_raw) => { … } } }`。scaffold-typescript.md の 1 節）。返す物の頭に置く。
 * 終わりの行に `,` を付ける（あとに、シーンのガワが続く）。target.backendScenes を渡したとき（バックエンドが Java）は、
 * 入口は全部 Java で動くので、注釈 1 行と `RunsInBackend: …` の印（projects.md の 12 節）
 */
function endpointShellLines(
  target: ScaffoldTarget,
  candidates: ReturnType<typeof endpointCandidates>
): string[] {
  const courses = entryCourses(candidates)
  const words = scaffoldWords(target.language)
  const lines = ["    endpoints: {"]
  courses.forEach((course, c) => {
    lines.push(`      ${course}: {`)
    const entries = candidates.filter((e) => e.course === course)
    const backend = target.backendScenes !== undefined
    entries.forEach(({ scene }, i) => {
      const place = `${target.domain}.${target.usecase.name}.${ENDPOINTS_SEGMENT}.${course}.${scene.key}`
      lines.push(
        `        [${member(ENTRY_ALIAS[course], scene.key)}]: async () => {`,
        ...(backend
          ? [`          ${words.runsInBackend}`]
          : [
              `          ${words.entryCheck}`,
              `          ${nextSceneHeading(1, words)}`,
              `          //   return scenario.just(${member(`scenario.${course}`, scene.key)}(${scene.takesValues === true ? "{ … }" : ""}))`
            ]),
        `          throw new Error(${JSON.stringify(`${backend ? RUNS_IN_BACKEND : NOT_IMPLEMENTED}: ${place}`)})`,
        `        }${i < entries.length - 1 ? "," : ""}`
      )
    })
    lines.push(`      }${c < courses.length - 1 ? "," : ""}`)
  })
  lines.push("    },")
  return lines
}

/**
 * 返す物の前に置く、シーンの本体でアクターの型を宣言で絞る形の注釈（SPEC 8.10 節。scaffold-typescript.md の 1 節）。
 * 初めの入口の候補のシーンで見せる。注釈だけ（読み込みを足さない。埋めない雛形が、使わない読み込みで止まらないように）。
 * 入口の候補が無ければ、空
 */
function narrowActorComment(
  target: ScaffoldTarget,
  candidates: ReturnType<typeof endpointCandidates>
): string[] {
  const [first] = candidates
  const scenarioClass = grantedClass(target.usecase)
  if (first === undefined || scenarioClass === undefined) return []
  const key = member(ALIAS[first.course], first.scene.key)
  return [
    `  ${scaffoldWords(target.language).narrowActor}`,
    `  //   if (!entrypointsOf(${scenarioClass.name}).${first.course}[${key}].canBeInteractedBy(actor)) return Promise.reject(entryRefusalOf(actor, ${key}))`
  ]
}

/** コースの並びの、全部のシーン（定義の順） */
const scenesOf = (usecase: UsecaseDef, courses: readonly Course[]) =>
  courses.flatMap((course) => keysOf(usecase, course).map((key) => ({ course, key })))

const text = (lines: readonly string[]): string => `${lines.join("\n")}\n`

/** 型だけの読み込み（名前は、文字の順。1 行が 100 桁を超えるなら、名前を 1 つ 1 行に折る。Prettier と同じ折り方） */
function importTypeLines(names: readonly string[], source: string): string[] {
  const sorted = [...names].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
  const one = `import type { ${sorted.join(", ")} } from ${source}`
  if (one.length <= 100 || sorted.length === 1) return [one]
  return [
    `import type {`,
    ...sorted.map((n, i) => `  ${n}${i < sorted.length - 1 ? "," : ""}`),
    `} from ${source}`
  ]
}

/** behavior の雛形（scaffold-typescript.md の 1 節） */
export function behaviorText(target: ScaffoldTarget): string {
  const stem = stemOf(target.usecase)
  const scenes = `${stem}Scenes`
  const deps = `${stem}Dependencies`
  const courses = coursesWithScenes(target.usecase, ["basics", "alternatives"])
  // 入口の候補が無ければ、入口の型もガワも出さない（今までの形。SPEC 8.6 節）
  const candidates = endpointCandidates(target.usecase)
  const entries = candidates.length > 0
  const handOver = handsOverToBackend(target.usecase)
  // 入口の候補は、宣言を読めたクラスがあるときだけなので、入口があれば、いつもある
  const scenarioClass = grantedClass(target.usecase)
  const entryKeys = entryCourses(candidates)
    .map((c) => `${c}: ${ENTRY_ALIAS[c]}`)
    .join(", ")
  // projects を書けば、入口の型は、定義の隣のファイルに書き、behavior は、そこから読み込む（projects.md の 7 節）
  const beside = target.endpointsBeside === true
  const lines = [
    `import type { Actor } from ${from(target, "behavior", "@domain/actors")}`,
    // シーンが 1 つも無ければ、鍵を取り出さないので、R を読み込まない
    ...(courses.length > 0
      ? [`import { R } from ${from(target, "behavior", "@domain/usecases")}`]
      : []),
    ...importTypeLines(
      // 入口のガワを出すなら、Scenario のクラスも読み込む（入口の `actor` の型を、宣言から絞る）
      [scenes, ...(entries && scenarioClass !== undefined ? [scenarioClass.name] : [])],
      from(target, "behavior", definitionAlias(target))
    ),
    ...(entries && beside
      ? [
          `import type { ${stem}Endpoints } from ${from(target, "behavior", endpointsAlias(target))}`,
          `import type { WithEndpoints } from ${from(target, "behavior", "@shared/endpoints")}`
        ]
      : entries
        ? [
            `import type { Endpoints, WithEndpoints } from ${from(target, "behavior", "@shared/endpoints")}`
          ]
        : []),
    ...(handOver
      ? [
          `import type { HandOverToBackend } from ${from(target, "behavior", "@shared/handOverToBackend")}`
        ]
      : []),
    `import type { Behavior, Scenario } from ${from(target, "behavior", "@shared/scenarioDelegate")}`,
    ``,
    ...(entries
      ? [
          `const { ${entryKeys} } = ${member(member("R", target.domain), target.usecase.name)}.keys`,
          ``,
          ...(beside ? [] : [...endpointsTypeLines(target, candidates), ``])
        ]
      : []),
    `export type ${deps} = {`,
    handOver
      ? `  frontend: { handOverToBackend: HandOverToBackend<${scenes}, ${stem}Endpoints> }`
      : `  frontend: Record<never, never>`,
    `  backend: Record<never, never>`,
    `}`,
    ``,
    `export function create${stem}Behavior(`,
    `  _dependencies: ${deps}`,
    `): (`,
    `  actor: Actor,`,
    `  scenario: Scenario<${scenes}>`,
    ...(entries
      ? typeArgsLines(
          ") => WithEndpoints",
          [
            `Behavior<${scenes}>`,
            scenes,
            `${stem}Endpoints`,
            `typeof ${scenarioClass?.name ?? ""}.authorizations`
          ],
          " {"
        )
      : [`) => Behavior<${scenes}> {`])
  ]
  const head = `  return (_actor: Actor, _scenario: Scenario<${scenes}>) => ({`
  if (courses.length === 0) {
    lines.push(`${head}})`)
  } else {
    lines.push(keysLine(target, courses), ``, ...narrowActorComment(target, candidates), head)
    if (entries) lines.push(...endpointShellLines(target, candidates))
    lines.push(...shellLines(target, scenesOf(target.usecase, courses), "    "))
    lines.push(...unauthorizedComment(target).map((l) => `    ${l}`))
    lines.push(`  })`)
  }
  lines.push(`}`)
  return text(lines)
}

/**
 * 入口の型のファイル（定義の隣。projects.md の 7 節）の雛形。入口の候補が無ければ、作らない（undefined）。読み込みは、いつも
 * 相対の道（約束の根の中だけで閉じる。別名は、フロントの tsconfig が決めるので、使わない）: 土台の `Endpoints`
 * （`<usecases>/endpoints.ts`）、一覧（`R`）、定義のファイル
 */
export function endpointsText(target: ScaffoldTarget): string | undefined {
  const candidates = endpointCandidates(target.usecase)
  if (candidates.length === 0) return undefined
  const relative = (alias: string, fallback: string): string =>
    JSON.stringify(
      target.imports === undefined
        ? fallback
        : importSpecifier(alias, "endpoints", { ...target.imports, style: "relative" })
    )
  const entryKeys = entryCourses(candidates)
    .map((c) => `${c}: ${ENTRY_ALIAS[c]}`)
    .join(", ")
  return text([
    `import type { Endpoints } from ${relative(ENDPOINTS_BASE_ALIAS, "../endpoints")}`,
    `import { R } from ${relative("@domain/usecases", "..")}`,
    `import type { ${stemOf(target.usecase)}Scenes } from ${relative(definitionAlias(target), `./${target.module}`)}`,
    ``,
    `const { ${entryKeys} } = ${member(member("R", target.domain), target.usecase.name)}.keys`,
    ``,
    ...endpointsTypeLines(target, candidates)
  ])
}

/** choreography が読み込む、behavior（2 つの名前なので、いつも名前ごとに行を分ける） */
const behaviorImport = (target: ScaffoldTarget, kind: ScaffoldKind): string[] => {
  const stem = stemOf(target.usecase)
  return [
    `import {`,
    `  create${stem}Behavior,`,
    `  type ${stem}Dependencies`,
    `} from ${from(target, kind, behaviorAlias(target))}`
  ]
}

/** choreography の返す型 */
const choreographyType = (target: ScaffoldTarget): string =>
  `Choreography<${JSON.stringify(target.domain)}, ${JSON.stringify(target.usecase.name)}, ${stemOf(target.usecase)}Scenes, ResponseDirective>`

/** バックエンドの choreography の関数の名前 */
export const backendChoreographyName = (usecase: UsecaseDef): string =>
  `createBackend${stemOf(usecase)}Choreography`

/** フロントの choreography の関数の名前 */
export const frontendChoreographyName = (usecase: UsecaseDef): string =>
  `createFrontend${stemOf(usecase)}Choreography`

/** バックエンドの choreography の雛形（scaffold-typescript.md の 2 節） */
export function backendChoreographyText(target: ScaffoldTarget): string {
  const stem = stemOf(target.usecase)
  const k: ScaffoldKind = "backendChoreography"
  return text([
    `import type { ${stem}Scenes } from ${from(target, k, definitionAlias(target))}`,
    `import type { ResponseDirective } from ${from(target, k, "@domain/usecases/directive")}`,
    ...behaviorImport(target, k),
    `import { notImplemented } from ${from(target, k, "@shared/handOverToBackend")}`,
    `import type { Choreography } from ${from(target, k, "@shared/scenarioDelegate")}`,
    ``,
    `export function ${backendChoreographyName(target.usecase)}(`,
    `  deps: ${stem}Dependencies["backend"]`,
    `): () => ${choreographyType(target)} {`,
    `  return () => ({`,
    `    behavior: create${stem}Behavior({`,
    `      frontend: notImplemented<${stem}Dependencies["frontend"]>(),`,
    `      backend: deps`,
    `    })`,
    `  })`,
    `}`
  ])
}

/**
 * フロントが関わらないユースケースか（SPEC 8.6 節）: どのコースにも、主語が ユーザ／user、フロントエンド／frontend、
 * システム／system、一覧に無い主語、読めない主語のシーンが、1 つも無い（残るのは、バックエンドと、ユーザのほかのアクター）。
 * 主語は、読む所が、設定の `subjects` を足した一覧で引いてある
 */
export const isFrontendLess = (usecase: UsecaseDef): boolean =>
  // シーンの無いユースケースは、見分ける材料が無いので、今までどおり（ふつうの形）
  usecase.scenes.length > 0 &&
  usecase.scenes.every((s) => s.subject === "backend" || s.subject === "actor")

/**
 * フロントが関わらないユースケースの、フロントの choreography の雛形（scaffold-typescript.md の 5 節）。ふつうの形（3 節）から、
 * `mutation` と `keys` の取り出しに要るものを除いたもの（behavior を返すだけ。表を埋める）
 */
function frontendLessChoreographyText(target: ScaffoldTarget): string {
  const stem = stemOf(target.usecase)
  const k: ScaffoldKind = "frontendChoreography"
  return text([
    `import type { ${stem}Scenes } from ${from(target, k, definitionAlias(target))}`,
    `import type { ResponseDirective } from ${from(target, k, "@domain/usecases/directive")}`,
    `import type { FrontendChoreographyContext } from ${from(target, k, "@frontend-shared/choreographies/context")}`,
    ...behaviorImport(target, k),
    `import { notImplemented } from ${from(target, k, "@shared/handOverToBackend")}`,
    `import type { Choreography } from ${from(target, k, "@shared/scenarioDelegate")}`,
    ``,
    `export function ${frontendChoreographyName(target.usecase)}(`,
    `  _context: FrontendChoreographyContext`,
    `): () => ${choreographyType(target)} {`,
    `  return () => ({`,
    `    behavior: create${stem}Behavior({`,
    `      frontend: {},`,
    `      backend: notImplemented<${stem}Dependencies["backend"]>()`,
    `    })`,
    `  })`,
    `}`
  ])
}

/** フロントの choreography の雛形（scaffold-typescript.md の 3 節。フロントが関わらないユースケースは、behavior を返すだけ） */
export function frontendChoreographyText(target: ScaffoldTarget): string {
  if (isFrontendLess(target.usecase)) return frontendLessChoreographyText(target)
  const stem = stemOf(target.usecase)
  const scenes = `${stem}Scenes`
  const courses = coursesWithScenes(target.usecase, ["goals"])
  const k: ScaffoldKind = "frontendChoreography"
  // 入口の候補があれば、口を作って behavior に渡す（SPEC 8.6 節。init の土台の createHandOverToBackend）
  const handOver = handsOverToBackend(target.usecase)
  const lines = [
    // goals のシーンが 1 つも無ければ、鍵を取り出さないので、R を読み込まない
    ...(courses.length > 0 ? [`import { R } from ${from(target, k, "@domain/usecases")}`] : []),
    `import type { ${scenes} } from ${from(target, k, definitionAlias(target))}`,
    `import type { ResponseDirective } from ${from(target, k, "@domain/usecases/directive")}`,
    `import type { FrontendChoreographyContext } from ${from(target, k, "@frontend-shared/choreographies/context")}`,
    ...behaviorImport(target, k),
    ...(handOver
      ? [
          `import { createHandOverToBackend } from ${from(target, k, "@frontend-shared/handOverToBackend")}`
        ]
      : []),
    `import { notImplemented } from ${from(target, k, "@shared/handOverToBackend")}`,
    `import type { Choreography, Mutation } from ${from(target, k, "@shared/scenarioDelegate")}`,
    ``,
    `export function ${frontendChoreographyName(target.usecase)}(`,
    `  ${handOver ? "context" : "_context"}: FrontendChoreographyContext`,
    `): () => ${choreographyType(target)} {`
  ]
  const head = `  const mutation = (): Mutation<${scenes}> => ({`
  if (courses.length === 0) {
    lines.push(`${head}})`)
  } else {
    lines.push(keysLine(target, courses), ``, head)
    lines.push(...shellLines(target, scenesOf(target.usecase, courses), "    "))
    lines.push(`  })`)
  }
  lines.push(
    ``,
    `  return () => ({`,
    `    behavior: create${stem}Behavior({`,
    handOver
      ? `      frontend: { handOverToBackend: createHandOverToBackend(context.backend) },`
      : `      frontend: {},`,
    `      backend: notImplemented<${stem}Dependencies["backend"]>()`,
    `    }),`,
    `    mutation`,
    `  })`,
    `}`
  )
  return text(lines)
}

/** シナリオの全部のシーンの名前が、英語の形か（SPEC 4.10 節。試験の文を英語にする） */
const isEnglishScenario = (usecase: UsecaseDef): boolean =>
  usecase.scenes.every((s) => isEnglishName(s.key))

/** 試験の雛形（scaffold-typescript.md の 4 節） */
function testText(target: ScaffoldTarget, title: (words: ScaffoldWords) => string): string {
  // 文の言葉は、設定の language が en なら英語。ja（既定）なら、今までどおり、シーンの名前の形で決める
  const english = target.language === "en" || isEnglishScenario(target.usecase)
  const words = SCAFFOLD_WORDS[english ? "en" : "ja"]
  const name = `${target.domain}.${target.usecase.name}`
  const todos = [words.basicsTodo, ...keysOf(target.usecase, "alternatives")]
  return text([
    `import { describe, it } from "vitest"`,
    ``,
    `describe(${JSON.stringify(`${title(words)}: ${name}`)}, () => {`,
    ...todos.map((t) => `  it.todo(${JSON.stringify(t)})`),
    `})`
  ])
}

/** バックエンドの試験の雛形 */
export const backendTestText = (target: ScaffoldTarget): string =>
  testText(target, () => "Usecase API")

/** フロントの試験の雛形 */
export const frontendTestText = (target: ScaffoldTarget): string =>
  testText(target, (words) => words.frontendTestTitle)

/**
 * 雛形のファイルの種類（SPEC 8.6 節の表の順。終わりに、振る舞いの試験の骨組み。SPEC 8.9 節）。
 * バックエンドが TypeScript なら、backendTest と frontendTest の代わりに behaviorSpec。頭の endpoints（入口の型の、定義の隣の
 * ファイル）は、設定に projects があるときだけ作る（projects.md の 7 節）
 */
export type ScaffoldKind =
  | "endpoints"
  | "behavior"
  | "backendChoreography"
  | "frontendChoreography"
  | "backendTest"
  | "frontendTest"
  | "behaviorSpec"

export const SCAFFOLD_KINDS: readonly ScaffoldKind[] = [
  "endpoints",
  "behavior",
  "backendChoreography",
  "frontendChoreography",
  "backendTest",
  "frontendTest",
  "behaviorSpec"
]

/**
 * 種類ごとの、雛形の文。support は、振る舞いの試験の骨組みから見た、支えの読み込みの道（behaviorSpec のときだけ使う）
 */
export function scaffoldText(kind: ScaffoldKind, target: ScaffoldTarget, support = ""): string {
  switch (kind) {
    case "behaviorSpec":
      return behaviorSpecText(target, support)
    case "endpoints":
      return endpointsText(target) ?? ""
    case "behavior":
      return behaviorText(target)
    case "backendChoreography":
      return backendChoreographyText(target)
    case "frontendChoreography":
      return frontendChoreographyText(target)
    case "backendTest":
      return backendTestText(target)
    case "frontendTest":
      return frontendTestText(target)
  }
}

/** もうあるファイルの中で、足りないガワを探すコース（behavior は basics と alternatives、フロントの choreography は goals） */
export const SHELL_COURSES: Readonly<Partial<Record<ScaffoldKind, readonly Course[]>>> = {
  behavior: ["basics", "alternatives"],
  frontendChoreography: ["goals"]
}

/** 足りないガワ（コースごと。コースは定義の順、シーンは定義の順） */
export interface MissingShells {
  readonly course: Course
  readonly keys: readonly string[]
}

/** found（`<コース>/<鍵>`）に無い、そのコースのシーン。足りないものの無いコースは、含めない */
export function missingShells(
  usecase: UsecaseDef,
  courses: readonly Course[],
  found: ReadonlySet<string>
): MissingShells[] {
  return coursesWithScenes(usecase, courses)
    .map((course) => ({
      course,
      keys: keysOf(usecase, course).filter((k) => !found.has(`${course}/${k}`))
    }))
    .filter((m) => m.keys.length > 0)
}

/** 1 つのファイルの結果 */
export type ScaffoldFileResult =
  | { readonly kind: ScaffoldKind; readonly path: string; readonly state: "created" }
  | {
      readonly kind: ScaffoldKind
      readonly path: string
      readonly state: "exists"
      /** 足りないガワ（見ないファイルと、足りないものが無いときは、空） */
      readonly missing: readonly MissingShells[]
      /** 鍵が読めず、足りないガワを言えない */
      readonly unreadable: boolean
      /** 試験の無い道筋（振る舞いの試験の骨組みだけ。SPEC 8.9 節） */
      readonly missingPaths?: readonly MissingPath[]
    }

/** 1 つのユースケースの結果 */
export interface ScaffoldUsecaseResult {
  readonly target: ScaffoldTarget
  /** SCAFFOLD_KINDS の順 */
  readonly files: readonly ScaffoldFileResult[]
}

/** 足りないガワの見出しの、足す所 */
const MISSING_PLACE: Readonly<Record<Course, string>> = {
  basics: "add to behavior",
  alternatives: "add to behavior",
  goals: "add to mutation"
}

/** 数のまとめ */
export interface ScaffoldCounts {
  readonly created: number
  readonly existing: number
  readonly missing: number
}

export function scaffoldCounts(results: readonly ScaffoldUsecaseResult[]): ScaffoldCounts {
  let created = 0
  let existing = 0
  let missing = 0
  for (const r of results) {
    for (const f of r.files) {
      if (f.state === "created") created++
      else {
        existing++
        for (const m of f.missing) missing += m.keys.length
        missing += f.missingPaths?.length ?? 0
      }
    }
  }
  return { created, existing, missing }
}

/** 標準出力の、色とリンク（scaffold-typescript.md の 5 節） */
export interface ScaffoldStyle {
  /** ラベルに色を付け、ファイルの道を端末のハイパーリンク（OSC 8）にするか。CLI は、標準出力が端末で、NO_COLOR が無いときに true */
  readonly color: boolean
  /** 道（流したフォルダから見たもの）から、押した先の URL（`file://` の絶対の道）を作る。無ければ、リンクにしない */
  readonly url?: (path: string) => string
}

/** 標準出力のラベル（scaffold-typescript.md の 5 節、scaffold-java.md の 4.3） */
export type ScaffoldLabel =
  "gen" | "exists" | "missing" | "required" | "INFO" | "scaffold" | "rewrite" | "delete"

/** ラベルの色（ANSI）: 緑、グレー（明るい黒）、赤、シアン、黄色 */
const LABEL_COLOR: Readonly<Record<ScaffoldLabel, string>> = {
  gen: "32",
  exists: "90",
  missing: "31",
  required: "31",
  INFO: "90",
  scaffold: "36",
  rewrite: "33",
  delete: "33"
}

/** 角括弧を含むラベルの文字（color なら、その文字だけに色を付ける） */
export function scaffoldLabel(label: ScaffoldLabel, style: ScaffoldStyle): string {
  const text = `[${label}]`
  return style.color ? `\u001b[${LABEL_COLOR[label]}m${text}\u001b[0m` : text
}

/** ファイルの道（color で、url があれば、OSC 8 のハイパーリンク。見える文字は、道のまま） */
export function scaffoldPath(path: string, style: ScaffoldStyle): string {
  if (!style.color || style.url === undefined) return path
  return `\u001b]8;;${style.url(path)}\u001b\\${path}\u001b]8;;\u001b\\`
}

/** `<ラベル>: <ファイルの道>` の 1 行（字下げを除く） */
export const scaffoldFileLine = (
  label: ScaffoldLabel,
  path: string,
  style: ScaffoldStyle
): string => `${scaffoldLabel(label, style)}: ${scaffoldPath(path, style)}`

/** ユースケースの下に付く行（足りないガワ、鍵の知らせ）の、ファイルの行からの字下げ */
const SUB_INDENT = "      "

/** 木の 1 つのユースケース（名前と、その下の行。行は、木の字下げを除いたもの） */
export interface TreeUsecase {
  /** ドメインの名前。ドメインの無いユースケースは null（木の 1 段めを省く。visualize-update-check.md の 1.1） */
  readonly domain: string | null
  readonly name: string
  readonly lines: readonly string[]
}

/**
 * ドメインごとの木（scaffold-typescript.md の 5 節）。ドメインは名前の順、ドメインの中のユースケースは名前の順。
 * ドメインとドメインの間に、空行を 1 つ。終わりでないユースケースは `  ├─ `、終わりは `  └─ `。ユースケースの下の行は、
 * `  │     `（終わりは、空白 8 つ）のあと。ドメインの無いユースケースは、ドメインの行を出さない（頭に並べる）
 */
export function treeLines(usecases: readonly TreeUsecase[]): string[] {
  const domains = [...new Set(usecases.map((u) => u.domain))].sort((a, b) =>
    a === null ? (b === null ? 0 : -1) : b === null ? 1 : compareStrings(a, b)
  )
  const lines: string[] = []
  domains.forEach((domain, d) => {
    if (d > 0) lines.push("")
    if (domain !== null) lines.push(domain)
    const inDomain = usecases
      .filter((u) => u.domain === domain)
      .sort((a, b) => compareStrings(a.name, b.name))
    inDomain.forEach((u, i) => {
      const last = i === inDomain.length - 1
      lines.push(`  ${last ? "└─" : "├─"} ${u.name}`)
      lines.push(...u.lines.map((l) => `${last ? "        " : "  │     "}${l}`))
    })
  })
  return lines
}

/** TypeScript の側の見出し（scaffold-typescript.md の 5 節）。バックエンドが Java なら `# frontend: TypeScript` */
export const typescriptHeading = (javaBackend: boolean): string =>
  javaBackend ? "# frontend: TypeScript" : "# TypeScript"

/**
 * 標準出力の文（scaffold-typescript.md の 5 節）。見出し、空行、ドメインごとの木（ファイルは SCAFFOLD_KINDS の順）。
 * ユースケースの下に、作ったファイル、もうあったファイル、足りないガワ。木のあとに空行と、数の行
 * （整形の案内は、出力の終わりに、formatNotice で出す）
 */
export function formatScaffold(
  results: readonly ScaffoldUsecaseResult[],
  style: ScaffoldStyle = { color: false },
  javaBackend = false,
  /** 振る舞いの試験の支えのファイルが無ければ、その道（数の行の前に言う。behavior-spec.md の 2 節） */
  missingSupport: string | null = null
): string {
  const tree = treeLines(
    results.map((r) => ({
      domain: r.target.domain,
      name: r.target.usecase.name,
      lines: usecaseLines(r, style)
    }))
  )
  const counts = scaffoldCounts(results)
  const lines = [typescriptHeading(javaBackend), "", ...(tree.length > 0 ? [...tree, ""] : [])]
  if (missingSupport !== null) {
    lines.push(
      `${scaffoldLabel("required", style)}: no behavior test support: ${scaffoldPath(missingSupport, style)} (export useScenarioRunner and todo; see the README for the form)`
    )
  }
  lines.push(
    `${scaffoldLabel("gen", style)} ${counts.created}, ${scaffoldLabel("exists", style)} ${counts.existing}, ${scaffoldLabel("missing", style)} ${counts.missing}`
  )
  return `${lines.join("\n")}\n`
}

/**
 * 整形の案内（scaffold-typescript.md の 5 節）。雛形を 1 つでも作ったときに、出力のいちばん終わりに、空行を 1 つ置いて出す
 * （空行を含む）。バックエンドが Java なら、生成物と中立の形を整形しないことを、2 行めに足す（`[INFO]: ` のあとに揃える）
 */
export function formatNotice(javaBackend: boolean, style: ScaffoldStyle): string {
  const lines = [
    `${scaffoldLabel("INFO", style)}: You may reformat the generated code with your project's formatter (e.g. Prettier). This is optional.`
  ]
  if (javaBackend) {
    lines.push(
      `${" ".repeat("[INFO]: ".length)}Do not reformat files under the generated folders or contract/scenes.json: \`robustive check\` compares them byte for byte.`
    )
  }
  return `\n${lines.join("\n")}\n`
}

/** 入口がまだ無いユースケース（scaffold-java.md の 4.2、4.3） */
export interface EndpointNotice {
  readonly domain: string
  readonly usecase: string
  /**
   * 入口の型を書くファイル（流したフォルダから見た道）。設定に projects があるときだけ（定義の隣。projects.md の 7 節）。
   * 無ければ、behavior に書く
   */
  readonly file?: string
}

/**
 * `# Usecase API Contract` の、知らせの木（scaffold-java.md の 4.3）。知らせのあるユースケースだけ。入口がまだ無い、の
 * 知らせは 2 行で、2 行めは、1 行めの `[INFO]: ` のあとの位置に揃える。知らせが無ければ、空
 */
export function contractNoticeLines(
  notices: readonly EndpointNotice[],
  style: ScaffoldStyle
): string[] {
  return treeLines(
    notices.map(({ domain, usecase, file }) => ({
      domain,
      name: usecase,
      lines: [
        `${scaffoldLabel("INFO", style)}: Endpoint Not Defined: write the endpoint definitions (${usecase.charAt(0).toUpperCase()}${usecase.slice(1)}Endpoints) in ${file ?? "the behavior"}, and WithEndpoints in the return type of create…Behavior, then run \`robustive scaffold\` again.`,
        `${" ".repeat("[INFO]: ".length)}Until then, the classes that check the argument types at the entry points and the entry point methods are not generated.`
      ]
    }))
  )
}

/** Java の 1 つのファイルの結果（scaffold-java.md の 4.3） */
export interface JavaFileReport {
  /** 流したフォルダから見た道 */
  readonly path: string
  /** gen: 生成物を書いた。exists: 変わらなかった（生成物か、もうあった骨組み）。scaffold: 骨組みを作った */
  readonly label: "gen" | "exists" | "scaffold"
  /** どのユースケースのものか。ユースケースに属さないものは null（`(shared)`） */
  readonly usecase: { readonly domain: string; readonly name: string } | null
  /**
   * もうあった骨組みに、足りないクラス（証拠の型の手書きのクラスの、`<型>Value`。SPEC 8.7.1 節）。shell は、足すときの形
   */
  readonly missing?: readonly { readonly name: string; readonly shell: readonly string[] }[]
}

/** ユースケースに属さないファイルと、消したファイルの、字下げ */
const GROUP_INDENT = "      "

/**
 * `# backend: Java` の、見出しより下（scaffold-java.md の 4.3）: `(shared)`、ドメインとユースケースの木（ユースケースの
 * 中は、files の順）、`(deleted)`、数の行。間に空行を 1 つ。空の `(shared)` と `(deleted)` は、出さない
 */
export function formatJavaBackend(
  files: readonly JavaFileReport[],
  deleted: readonly string[],
  style: ScaffoldStyle
): string[] {
  /** ファイルの行と、その下の、足りない実装（振る舞いの、足りないガワと同じ言い方） */
  const linesOf = (f: JavaFileReport): string[] => {
    const missing = f.missing ?? []
    if (missing.length === 0) return [scaffoldFileLine(f.label, f.path, style)]
    return [
      scaffoldFileLine(f.label, f.path, style),
      `${SUB_INDENT}${scaffoldLabel("missing", style)}: missing evidence implementations (add them to this class, with their factory functions):`,
      ...missing.flatMap((m) => m.shell.map((l) => (l === "" ? "" : `${SUB_INDENT}  ${l}`)))
    ]
  }
  const blocks: string[][] = []
  const shared = files.filter((f) => f.usecase === null)
  if (shared.length > 0) {
    blocks.push([
      "(shared)",
      ...shared.flatMap((f) => linesOf(f).map((l) => (l === "" ? "" : `${GROUP_INDENT}${l}`)))
    ])
  }
  const usecases = new Map<string, { domain: string; name: string; lines: string[] }>()
  for (const f of files) {
    if (f.usecase === null) continue
    const { domain, name } = f.usecase
    const key = `${domain}.${name}`
    const found = usecases.get(key) ?? { domain, name, lines: [] }
    found.lines.push(...linesOf(f))
    usecases.set(key, found)
  }
  const tree = treeLines([...usecases.values()])
  if (tree.length > 0) blocks.push(tree)
  if (deleted.length > 0) {
    blocks.push([
      "(deleted)",
      ...deleted.map((p) => `${GROUP_INDENT}${scaffoldFileLine("delete", p, style)}`)
    ])
  }
  const count = (label: JavaFileReport["label"]): number =>
    files.filter((f) => f.label === label).length
  // 足りない実装があるときだけ、数の行に足す（無ければ、前の形のまま）
  const missing = files.reduce((n, f) => n + (f.missing?.length ?? 0), 0)
  blocks.push([
    `${scaffoldLabel("gen", style)} ${count("gen")}, ${scaffoldLabel("exists", style)} ${count("exists")}, ${scaffoldLabel("delete", style)} ${deleted.length}, ${scaffoldLabel("scaffold", style)} ${count("scaffold")}${missing > 0 ? `, ${scaffoldLabel("missing", style)} ${missing}` : ""}`
  ])
  return blocks.flatMap((b, i) => (i === 0 ? b : ["", ...b]))
}

/** 1 つのユースケースの下の行（木の字下げを除く） */
function usecaseLines(r: ScaffoldUsecaseResult, style: ScaffoldStyle): string[] {
  const lines: string[] = []
  for (const f of r.files) {
    if (f.state === "created") {
      lines.push(scaffoldFileLine("gen", f.path, style))
      continue
    }
    lines.push(scaffoldFileLine("exists", f.path, style))
    if (f.unreadable) {
      lines.push(
        `${SUB_INDENT}${scaffoldLabel("INFO", style)}: cannot read the keys, so missing shells cannot be listed (write keys with the aliases taken from keys)`
      )
      continue
    }
    for (const m of f.missing) {
      lines.push(
        `${SUB_INDENT}${scaffoldLabel("missing", style)}: missing ${m.course} (${MISSING_PLACE[m.course]}):`
      )
      const scenes = m.keys.map((key) => ({ course: m.course, key }))
      lines.push(...shellLines(r.target, scenes, `${SUB_INDENT}  `))
    }
    // 試験の無い道筋は、足す所（Basics、Alternatives の順）ごとに、見出しと、describe ごとの it（behavior-spec.md の 4 節）
    // 基本コースのゴールが置き物のままなら、it を足さず、置き物を書き換えると言う（behavior-spec.md の 4 節）
    for (const p of (f.missingPaths ?? []).filter((m) => m.placeholder === true)) {
      const { head, goal } = placeholderLines(p, r.target.language)
      lines.push(
        `${SUB_INDENT}${scaffoldLabel("missing", style)}: ${head}`,
        `${SUB_INDENT}  ${goal}`
      )
    }
    for (const group of ["Basics", "Alternatives"] as const) {
      const paths = (f.missingPaths ?? []).filter(
        (p) => p.group === group && p.placeholder !== true
      )
      if (paths.length === 0) continue
      lines.push(
        `${SUB_INDENT}${scaffoldLabel("missing", style)}: untested paths (add to ${missingPathPlace(group)}):`
      )
      lines.push(
        ...missingPathLines(r.target.usecase, paths, r.target.language).map(
          (l) => `${SUB_INDENT}  ${l}`
        )
      )
    }
  }
  // 登録は、道具が作る（`# Registry` の節。SPEC 8.8 節）。前の「登録が要る」の行は、やめた
  return lines
}

/** 「まだ書いていない」の印の 1 つ（ファイルの中の、`throw new Error("NotImplementedYet: …")`） */
export interface NotImplementedMark {
  readonly file: string
  /** 1 から数える行 */
  readonly line: number
  /** Error に渡した文字 */
  readonly text: string
}

/** 印を数える、1 つのユースケース */
export interface MarkUsecase {
  readonly domain: string
  readonly usecase: UsecaseDef
}

/** 定義に合った印（SPEC 8.4 節） */
export interface PendingMark {
  readonly usecase: string
  readonly course: Course
  readonly scene: string
  /** Java の入口のメソッドの印（`<ドメイン>.<ユースケース>.endpoints.<コース>.<シーン>`） */
  readonly entry: boolean
  readonly file: string
  readonly line: number
}

/**
 * 印の文字の、`<ドメイン>.<ユースケース>.` の後ろ（`<コース>.<シーン>` か `endpoints.<コース>.<シーン>`）を読む。
 * コースが basics／alternatives／goals でなければ、null
 */
function markPlace(rest: string): { course: Course; scene: string; entry: boolean } | null {
  const entryPrefix = `${ENDPOINTS_SEGMENT}.`
  const entry = rest.startsWith(entryPrefix)
  const body = entry ? rest.slice(entryPrefix.length) : rest
  const dot = body.indexOf(".")
  if (dot < 0) return null
  const course = body.slice(0, dot)
  if (!(COURSES as readonly string[]).includes(course)) return null
  return { course: course as Course, scene: body.slice(dot + 1), entry }
}

/**
 * 印のうち、ドメイン、ユースケース、コース、シーンが、定義に合うもの（そのコースに、そのシーンがある）だけ
 * （scaffold-typescript.md の 7 節）。前の形（`<ドメイン>.<ユースケース>/<シーン>`）は、読まない。
 * 並びは、ユースケースの名前、シーンの定義の順、（同じシーンなら）入口が先、ファイル、行の順
 */
export function pendingMarks(
  marks: readonly NotImplementedMark[],
  usecases: readonly MarkUsecase[]
): PendingMark[] {
  const prefix = `${NOT_IMPLEMENTED}: `
  const found: (PendingMark & { order: number })[] = []
  for (const mark of marks) {
    if (!mark.text.startsWith(prefix)) continue
    const rest = mark.text.slice(prefix.length)
    for (const target of usecases) {
      const head = `${target.domain}.${target.usecase.name}.`
      if (!rest.startsWith(head)) continue
      const place = markPlace(rest.slice(head.length))
      if (place === null) continue
      const order = target.usecase.scenes.findIndex(
        (s) => s.course === place.course && s.key === place.scene
      )
      if (order < 0) continue
      found.push({
        usecase: target.usecase.name,
        course: place.course,
        scene: place.scene,
        entry: place.entry,
        file: mark.file,
        line: mark.line,
        order
      })
      break
    }
  }
  return found
    .sort(
      (a, b) =>
        compareStrings(a.usecase, b.usecase) ||
        a.order - b.order ||
        Number(b.entry) - Number(a.entry) ||
        compareStrings(a.file, b.file) ||
        a.line - b.line
    )
    .map((m) => ({
      usecase: m.usecase,
      course: m.course,
      scene: m.scene,
      entry: m.entry,
      file: m.file,
      line: m.line
    }))
}

/**
 * check の、ユースケースの下に出す「まだ書いていない」の印の文（ユースケースの名前ごと。並びは pendingMarks の順）。
 * `[pending]: ` のあとの部分（formatComparison が、ラベルを付ける）。入口の印は `entry of <コース>/<シーン>`
 */
export function pendingLines(marks: readonly PendingMark[]): Map<string, string[]> {
  const out = new Map<string, string[]>()
  for (const m of marks) {
    const list = out.get(m.usecase) ?? []
    list.push(`${m.entry ? "entry of " : ""}${m.course}/${m.scene} (${m.file})`)
    out.set(m.usecase, list)
  }
  return out
}
