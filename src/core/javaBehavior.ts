/**
 * Java の振る舞い（`<Usecase>Behavior`）から、シーンのつながりを読む（SPEC 4.11 節。細かい所は
 * docs/specifications/reading-java.md）。構文木は作らず、字句（javaTokens.ts）と、括弧の対応だけで読む。実行も、コンパイルも
 * しない。注釈と、文字のリテラルの中は、読まない。文の処理だけ（Node にも、コンパイラにも寄らない）
 */
import { isJavaName, isJavaPunct, javaTokens, type JavaToken } from "./contract/javaTokens.js"
import { COURSES, type Course, type UsecaseDef } from "./model.js"

/**
 * 読めなかった、シーンを作る式の、Java の理由（SPEC 4.11 節、4.8 節）
 * - no-usecase-name: ユースケースとコースの名前を付けずに、シーンを作っている（`new <シーン>(…)`、`new Basics.<シーン>(…)`、
 *   前の形の `new <Usecase>.<シーン>(…)`。入れ子の record や、コースの型を import している）
 * - outside-behavior: 振る舞いのクラス（`class <Usecase>Behavior`）の外で、シーンを作っている
 * - field-lambda: 振る舞いのクラスの、フィールドの初めの値の中の、シーンの処理でない所（3 つの欄のほかのフィールド、
 *   3 つの欄の中でも、欄の入れ物の外のラムダなど）で、シーンを作っている
 * - unreached-method: 振る舞いのクラスの中だが、どのシーンの処理からも、たどれない所（コンストラクタ、使わないメソッドなど）で、
 *   作っている
 */
export type JavaUnreadReason =
  "no-usecase-name" | "outside-behavior" | "field-lambda" | "unreached-method"

/** 読む Java のファイル（道と、中身） */
export interface JavaSource {
  readonly file: string
  readonly text: string
}

/** 読めなかった、シーンを作る式（TypeScript の UnreadSceneCall と同じ形） */
export interface JavaUnreadCall {
  readonly file: string
  /** 1 から数える行（`new` の行） */
  readonly line: number
  readonly usecase: string
  readonly course: Course
  readonly scene: string
  readonly reason: JavaUnreadReason
}

export interface JavaBehaviorResult {
  /** ユースケースの名前から、読んだつながり（X の処理が、Y を作る）。読んだ順、重なり無し。読んだものだけ */
  readonly transitions: ReadonlyMap<
    string,
    readonly { readonly from: string; readonly to: string }[]
  >
  /** 読めなかった、シーンを作る式。ファイルを渡した順、行の順 */
  readonly unread: readonly JavaUnreadCall[]
  readonly warnings: readonly string[]
}

/** ユースケースの名前から、Java のクラスの名前（`borrowBook` → `BorrowBook`）。雛形（javaText.ts）と同じ */
export function javaUsecaseClassName(usecase: string): string {
  return usecase.charAt(0).toUpperCase() + usecase.slice(1)
}

/** コースの、Java の型の名前（シーンの型の `<Usecase>.<コース>`） */
export function javaCourseTypeName(course: Course): string {
  return course.charAt(0).toUpperCase() + course.slice(1)
}

/** コースの型の名前から、コース（`Basics` → basics） */
const COURSE_OF_TYPE: ReadonlyMap<string, Course> = new Map(
  COURSES.map((c) => [javaCourseTypeName(c), c])
)

/**
 * シーンの処理を書く、3 つの欄の名前と、その入れ物の型の名前（SPEC 4.11 節。`new Scenes() {…}` など）。コースで分けない
 * （decisions/042）
 */
const BEHAVIOR_FIELDS: ReadonlyMap<string, string> = new Map([
  ["endpoints", "Endpoints"],
  ["unauthorized", "Unauthorized"],
  ["scenes", "Scenes"]
])

/** 前の形の、コースごとの欄（decisions/041。読まずに、書き直すように言う） */
const OLD_COURSE_FIELDS: ReadonlySet<string> = new Set(["basics", "alternatives"])

/** 振る舞いのクラス（本体の `{` と `}` の字句の位置） */
interface BehaviorClass {
  readonly usecase: string
  readonly open: number
  readonly close: number
}

/** 本体（`{` と `}` の字句の位置） */
interface Body {
  readonly open: number
  readonly close: number
}

/** クラスの本体の、メンバーの所 */
type Region =
  | {
      readonly kind: "method"
      readonly name: string
      readonly open: number
      readonly close: number
    }
  | {
      readonly kind: "field"
      /** 初めの値の `=` の前の名前（読めなければ null） */
      readonly name: string | null
      readonly start: number
      readonly end: number
    }
  | { readonly kind: "other"; readonly start: number; readonly end: number }

/** `new` で作るもの（`new a.b.C(` の `a.b.C`） */
interface Creation {
  /** `new` の字句の位置 */
  readonly at: number
  readonly line: number
  /** 名前の並び（`BorrowBook.Basics.X` なら `["BorrowBook", "Basics", "X"]`） */
  readonly chain: readonly string[]
  /** その場で書くクラス（`new X() { … }`）なら、その本体 */
  readonly body: Body | null
}

/** 欄の入れ物（3 つの欄の、`new Scenes() { … }`、`new Endpoints() { … }`、`new Unauthorized() { … }`） */
interface Container {
  readonly body: Body
  /** 入れ物の中のメソッド（名前から、本体） */
  readonly methods: ReadonlyMap<string, readonly Body[]>
}

/**
 * Java の振る舞いを読む。files は、決まった順（道の順）で渡す。定義（usecases）にあるユースケースとシーンだけを見る
 * （ほかは、黙って飛ばす）。excluded は、設定にはあるが、今の environment に無いユースケース（exclude で外したもの）の
 * 名前。その振る舞いのクラスの中の式は、名前を付けていなくても、読まずに飛ばす（SPEC 4.11 節）
 */
export function readJavaBehaviors(
  files: readonly JavaSource[],
  usecases: readonly UsecaseDef[],
  excluded: readonly string[] = []
): JavaBehaviorResult {
  const byClass = new Map<string, UsecaseDef>()
  /** ユースケースから、コースごとのシーンの名前 */
  const scenesOf = new Map<string, Map<Course, Set<string>>>()
  for (const u of usecases) {
    byClass.set(javaUsecaseClassName(u.name), u)
    const courses = new Map<Course, Set<string>>(COURSES.map((c) => [c, new Set<string>()]))
    for (const s of u.scenes) courses.get(s.course)?.add(s.key)
    scenesOf.set(u.name, courses)
  }
  /** 外したユースケースの、振る舞いのクラスの名前（今のユースケースと同じ名前なら、今のほう） */
  const excludedClasses = new Set(
    excluded.map(javaUsecaseClassName).filter((name) => !byClass.has(name))
  )
  const hasScene = (usecase: string, course: Course, scene: string): boolean =>
    scenesOf.get(usecase)?.get(course)?.has(scene) ?? false
  /** 名前だけから引く、シーンのコース（定義で、その名前を持つ初めのコース） */
  const courseOf = (usecase: string, scene: string): Course | null =>
    COURSES.find((c) => hasScene(usecase, c, scene)) ?? null

  const transitions = new Map<string, { from: string; to: string }[]>()
  const unread: JavaUnreadCall[] = []
  const warnings: string[] = []

  for (const { file, text } of files) {
    const tokens = javaTokens(text)
    const pair = matchBrackets(tokens)
    const creations = findCreations(tokens, pair)
    const classes = findBehaviorClasses(tokens, pair, byClass)
    /** 外したユースケースの、振る舞いのクラスの本体 */
    const skipped = findClassBodies(tokens, pair, (name) =>
      excludedClasses.has(name.slice(0, -"Behavior".length))
    )
    /** 読めた（線になった、か、自分へ戻る）`new` の位置 */
    const read = new Set<number>()
    /** 名前の付いたシーンの、無いシーンを言った位置 */
    const warned = new Set<number>()
    /** 振る舞いのクラスごとの、メンバーの所と、欄の入れ物 */
    const shapeOf = new Map<BehaviorClass, { regions: Region[]; containers: Container[] }>()

    for (const cls of classes) {
      const className = javaUsecaseClassName(cls.usecase)
      const behaviorName = `${className}Behavior`
      const regions = memberRegions(tokens, pair, cls)
      const outer = methodsOf(regions)
      // 欄の入れ物: 3 つの欄の初めの値の中の、その場で書くクラスで、名前の並びの終わりが、欄の型の名前（`scenes` なら
      // Scenes）。前の形（コースごとの欄 basics／alternatives、`new Endpoints(new Endpoints.Basics() {…})`）は、読まずに、
      // 書き直すように言う（中のシーンを作る式は、読めなかった式になる）
      const containers: Container[] = []
      for (const r of regions) {
        if (r.kind !== "field" || r.name === null) continue
        const type = BEHAVIOR_FIELDS.get(r.name)
        const old =
          OLD_COURSE_FIELDS.has(r.name) ||
          (type !== undefined &&
            [...creations.values()].some(
              (c) =>
                c.at >= r.start &&
                c.at <= r.end &&
                c.body !== null &&
                COURSE_OF_TYPE.has(c.chain[c.chain.length - 1] as string)
            ))
        if (old) {
          const line = tokens[r.start]?.line ?? 0
          warnings.push(
            `${file}:${line}: the field "${r.name}" of ${behaviorName} is in the old form (one field per course); the fields are endpoints, unauthorized and scenes, not split by course (put the scene methods of basics and alternatives in scenes = new Scenes() {…}; rule 1 of rules/java.md)`
          )
          continue
        }
        if (type === undefined) continue
        for (const c of creations.values()) {
          if (c.at < r.start || c.at > r.end || c.body === null) continue
          if (c.chain[c.chain.length - 1] !== type) continue
          containers.push({
            body: c.body,
            methods: methodsOf(memberRegions(tokens, pair, c.body))
          })
        }
      }
      containers.sort((a, b) => a.body.open - b.body.open)
      shapeOf.set(cls, { regions, containers })

      // シーンの処理: 入れ物の中の、名前が、basics か alternatives のシーンの名前のメソッド（コースは、定義から、名前で
      // 引く）。書かれた順
      for (const box of containers) {
        const handlers = [...box.methods]
          .flatMap(([name, bodies]) => bodies.map((b) => ({ name, ...b })))
          .filter((m) => {
            const course = courseOf(cls.usecase, m.name)
            return course === "basics" || course === "alternatives"
          })
          .sort((a, b) => a.open - b.open)
        for (const handler of handlers) {
          const scene = handler.name
          const visited = new Set<number>([handler.open])
          const walk = (open: number, close: number): void => {
            for (let i = open + 1; i < close; i++) {
              const t = tokens[i]
              if (t === undefined || t.kind !== "name") continue
              if (t.text === "new") {
                const c = creations.get(i)
                if (c === undefined) continue
                const named = fullyNamed(c.chain)
                if (named === null || named.usecaseClass !== className) continue
                if (!hasScene(cls.usecase, named.course, named.scene)) {
                  if (!warned.has(i)) {
                    warned.add(i)
                    warnings.push(
                      `${file}:${c.line}: ${cls.usecase} has no scene "${named.scene}" in ${named.course} (new ${className}.${javaCourseTypeName(named.course)}.${named.scene}(…))`
                    )
                  }
                  continue
                }
                read.add(i)
                addTransition(transitions, cls.usecase, scene, named.scene)
                continue
              }
              // 外のクラスのメソッドと、同じ入れ物の中のメソッドの名前が出ていれば、その中も、たどる: 呼び出し
              // （`f(…)`、`this.f(…)`、`<クラス>.this.f(…)`）と、メソッドの参照（`this::f`、`<クラス>::f`）。
              // 同じメソッドは、2 度たどらない（輪でも止まる）
              const bodies = [...(outer.get(t.text) ?? []), ...(box.methods.get(t.text) ?? [])]
              if (bodies.length === 0 || !refersToMethod(tokens, i, behaviorName)) continue
              for (const b of bodies) {
                if (visited.has(b.open)) continue
                visited.add(b.open)
                walk(b.open, b.close)
              }
            }
          }
          walk(handler.open, handler.close)
        }
      }
    }

    // 読めなかった、シーンを作る式（SPEC 4.8 節、4.11 節）
    for (const c of [...creations.values()].sort((a, b) => a.at - b.at)) {
      if (read.has(c.at) || warned.has(c.at)) continue
      // 外したユースケースの、振る舞いのクラスの中: 名前を付けていなくても、読まない（ほかのユースケースを当てない）
      if (skipped.some((b) => b.open < c.at && c.at < b.close)) continue
      const enclosing = classes.filter((k) => k.open < c.at && c.at < k.close)
      /** 名前を付けずに作るシーン: 囲む振る舞いのクラスのユースケースにあれば、それ。無ければ、そのシーンを持つユースケースが 1 つだけのとき、それ */
      const guess = (scene: string, course: Course | null): string | null => {
        const has = (u: string): boolean =>
          course === null ? courseOf(u, scene) !== null : hasScene(u, course, scene)
        const inside = enclosing.find((k) => has(k.usecase))
        if (inside !== undefined) return inside.usecase
        const candidates = usecases.filter((u) => has(u.name))
        return candidates.length === 1 ? (candidates[0]?.name ?? null) : null
      }
      const n = c.chain.length
      const scene = c.chain[n - 1] as string
      const named = fullyNamed(c.chain)
      let usecase: string | null = null
      let course: Course | null = null
      let full = false
      // ユースケースの名前を付けて作っているのに、そのユースケースが、今読んでいる定義に無い（environments の exclude で
      // 外したものなど）: 別のユースケースのシーンなので、読まない（同じ名前のシーンを持つ、ほかのユースケースに結ばない）
      if (named !== null && !byClass.has(named.usecaseClass)) continue
      if (named !== null) {
        // `new <Usecase>.<コース>.<シーン>(`: そのコースに、そのシーンがあるときだけ
        const owner = byClass.get(named.usecaseClass) as UsecaseDef
        if (!hasScene(owner.name, named.course, scene)) continue
        usecase = owner.name
        course = named.course
        full = true
      } else if (n >= 2 && COURSE_OF_TYPE.has(c.chain[n - 2] as string)) {
        // `new Basics.<シーン>(`（コースの型を import している）
        course = COURSE_OF_TYPE.get(c.chain[n - 2] as string) as Course
        usecase = guess(scene, course)
      } else if (n >= 2) {
        // 前の形 `new <Usecase>.<シーン>(`。終わりの前が、ユースケースでなければ（シーンの引数の、入れ子の record）、飛ばす
        const owner = byClass.get(c.chain[n - 2] as string)
        if (owner === undefined || courseOf(owner.name, scene) === null) continue
        usecase = owner.name
      } else {
        usecase = guess(scene, null)
      }
      if (usecase === null) continue
      course ??= courseOf(usecase, scene)
      if (course === null) continue
      const own = enclosing.find((k) => k.usecase === usecase)
      let reason: JavaUnreadReason
      if (own === undefined) reason = "outside-behavior"
      else if (!full) reason = "no-usecase-name"
      else {
        const shape = shapeOf.get(own)
        const field = shape?.regions.find(
          (r) => r.kind === "field" && r.start <= c.at && c.at <= r.end
        )
        // フィールドの初めの値の中でも、入れ物の中のメソッドの中（どのシーンの処理からも、たどれない）は、たどれない所
        const inBoxMethod = (shape?.containers ?? []).some((box) =>
          [...box.methods.values()].some((bodies) =>
            bodies.some((b) => b.open < c.at && c.at < b.close)
          )
        )
        reason = field !== undefined && !inBoxMethod ? "field-lambda" : "unreached-method"
      }
      unread.push({ file, line: c.line, usecase, course, scene, reason })
    }
  }
  return { transitions, unread, warnings }
}

/** `<…>.<Usecase>.<コース>.<シーン>` の形なら、その 3 つ（コースは Basics／Alternatives／Goals） */
function fullyNamed(
  chain: readonly string[]
): { usecaseClass: string; course: Course; scene: string } | null {
  const n = chain.length
  if (n < 3) return null
  const course = COURSE_OF_TYPE.get(chain[n - 2] as string)
  if (course === undefined) return null
  return { usecaseClass: chain[n - 3] as string, course, scene: chain[n - 1] as string }
}

function addTransition(
  all: Map<string, { from: string; to: string }[]>,
  usecase: string,
  from: string,
  to: string
): void {
  if (from === to) return
  const list = all.get(usecase) ?? []
  if (!list.some((t) => t.from === from && t.to === to)) list.push({ from, to })
  all.set(usecase, list)
}

/** メンバーの所から、メソッドの名前ごとの本体（重ね定義は、全部） */
function methodsOf(regions: readonly Region[]): Map<string, Body[]> {
  const out = new Map<string, Body[]>()
  for (const r of regions) {
    if (r.kind !== "method") continue
    out.set(r.name, [...(out.get(r.name) ?? []), { open: r.open, close: r.close }])
  }
  return out
}

/** 括弧（`(`、`{`、`[`）の対応。開きの位置から、閉じの位置へ。合わない所は、持たない */
function matchBrackets(tokens: readonly JavaToken[]): Map<number, number> {
  const pair = new Map<number, number>()
  const stack: { at: number; ch: string }[] = []
  const closer: Readonly<Record<string, string>> = { ")": "(", "}": "{", "]": "[" }
  tokens.forEach((t, i) => {
    if (t.kind !== "punct") return
    if (t.text === "(" || t.text === "{" || t.text === "[") stack.push({ at: i, ch: t.text })
    else if (t.text in closer) {
      // 合わない閉じは、合う開きまで戻る（読み違いを、ファイルの終わりまで引きずらない）
      const want = closer[t.text]
      const k = stack.map((s) => s.ch).lastIndexOf(want as string)
      if (k < 0) return
      const open = stack[k] as { at: number }
      stack.length = k
      pair.set(open.at, i)
    }
  })
  return pair
}

/** `new a.b.C(` の全部（`new` の位置から）。`new a.b.C(…) { … }`（その場で書くクラス）なら、その本体も */
function findCreations(
  tokens: readonly JavaToken[],
  pair: ReadonlyMap<number, number>
): Map<number, Creation> {
  const out = new Map<number, Creation>()
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i]
    if (t === undefined || !isJavaName(t, "new")) continue
    // `a.new B()`（内側のクラス）は、見ない
    if (isJavaPunct(tokens[i - 1], ".")) continue
    const chain: string[] = []
    let j = i + 1
    for (;;) {
      const name = tokens[j]
      if (name === undefined || name.kind !== "name") break
      chain.push(name.text)
      if (isJavaPunct(tokens[j + 1], ".") && isJavaName(tokens[j + 2])) j += 2
      else break
    }
    if (chain.length === 0 || !isJavaPunct(tokens[j + 1], "(")) continue
    const argsClose = pair.get(j + 1)
    let body: Body | null = null
    if (argsClose !== undefined && isJavaPunct(tokens[argsClose + 1], "{")) {
      const close = pair.get(argsClose + 1)
      if (close !== undefined) body = { open: argsClose + 1, close }
    }
    out.set(i, { at: i, line: t.line, chain, body })
  }
  return out
}

/**
 * 振る舞いのクラス: `class <Usecase>Behavior`（`<Usecase>` は、定義にあるユースケース）。何も継がない形が決まりだが、
 * `extends`、`implements` が付いていても、読む（親は、手がかりにしない）
 */
function findBehaviorClasses(
  tokens: readonly JavaToken[],
  pair: ReadonlyMap<number, number>,
  byClass: ReadonlyMap<string, UsecaseDef>
): BehaviorClass[] {
  const out: BehaviorClass[] = []
  for (const { name, open, close } of classBodies(tokens, pair)) {
    if (!name.endsWith("Behavior")) continue
    const usecase = byClass.get(name.slice(0, -"Behavior".length))
    if (usecase === undefined) continue
    out.push({ usecase: usecase.name, open, close })
  }
  return out
}

/** 名前が `…Behavior` で、wanted に合うクラスの本体 */
function findClassBodies(
  tokens: readonly JavaToken[],
  pair: ReadonlyMap<number, number>,
  wanted: (name: string) => boolean
): Body[] {
  return classBodies(tokens, pair)
    .filter((c) => c.name.endsWith("Behavior") && wanted(c.name))
    .map(({ open, close }) => ({ open, close }))
}

/** `class <名前> … { … }` の全部（名前と、本体の `{` と `}` の位置） */
function classBodies(
  tokens: readonly JavaToken[],
  pair: ReadonlyMap<number, number>
): { name: string; open: number; close: number }[] {
  const out: { name: string; open: number; close: number }[] = []
  for (let i = 0; i < tokens.length; i++) {
    if (!isJavaName(tokens[i], "class") || isJavaPunct(tokens[i - 1], ".")) continue
    const nameToken = tokens[i + 1]
    if (nameToken === undefined || nameToken.kind !== "name") continue
    let j = i + 2
    if (isJavaPunct(tokens[j], "<")) j = skipAngles(tokens, j)
    // 本体の `{`（extends、implements などを飛ばす）
    while (j < tokens.length && !isJavaPunct(tokens[j], "{") && !isJavaPunct(tokens[j], ";")) j++
    const close = pair.get(j)
    if (!isJavaPunct(tokens[j], "{") || close === undefined) continue
    out.push({ name: nameToken.text, open: j, close })
  }
  return out
}

/** `<…>` を飛ばす（入れ子も）。閉じの次の位置を返す */
function skipAngles(tokens: readonly JavaToken[], open: number): number {
  let depth = 0
  for (let j = open; j < tokens.length; j++) {
    if (isJavaPunct(tokens[j], "<")) depth++
    else if (isJavaPunct(tokens[j], ">")) {
      depth--
      if (depth === 0) return j + 1
    } else if (isJavaPunct(tokens[j], "{") || isJavaPunct(tokens[j], ";")) return j
  }
  return tokens.length
}

const TYPE_KEYWORDS = new Set(["class", "interface", "enum", "record"])

/**
 * クラスの本体（その場で書くクラスの本体も）の、すぐ下のメンバーを分ける: メソッド（名前と本体）、フィールド（`=` のある
 * 宣言。初めの値の所と、`=` の前の名前）、ほか（入れ子の型、初めの処理のブロック）。注釈（`@X(…)`）は、飛ばす
 */
function memberRegions(
  tokens: readonly JavaToken[],
  pair: ReadonlyMap<number, number>,
  body: Body
): Region[] {
  const out: Region[] = []
  let start = body.open + 1
  let i = start
  /** このメンバーで、上の深さに出た `=`（と、その前の名前）、型の言葉、初めの `(` の前の名前 */
  let assigned = false
  let fieldName: string | null = null
  let typeKeyword = false
  let methodName: string | null = null
  const reset = (next: number): void => {
    start = next
    assigned = false
    fieldName = null
    typeKeyword = false
    methodName = null
  }
  while (i < body.close) {
    const t = tokens[i] as JavaToken
    if (t.kind === "punct" && t.text === "@" && !isJavaName(tokens[i + 1], "interface")) {
      // 注釈: 名前の並びと、引数を飛ばす
      let j = i + 1
      while (isJavaName(tokens[j]) && isJavaPunct(tokens[j + 1], ".")) j += 2
      j++
      if (isJavaPunct(tokens[j], "(")) j = (pair.get(j) ?? j) + 1
      i = j
      continue
    }
    if (t.kind === "punct" && t.text === ";") {
      if (assigned) out.push({ kind: "field", name: fieldName, start, end: i })
      i++
      reset(i)
      continue
    }
    if (t.kind === "punct" && t.text === "=" && !assigned) {
      assigned = true
      const before = tokens[i - 1]
      fieldName = before !== undefined && before.kind === "name" ? before.text : null
    }
    if (t.kind === "name" && TYPE_KEYWORDS.has(t.text) && !assigned) typeKeyword = true
    if (t.kind === "punct" && t.text === "(") {
      if (!assigned && !typeKeyword && methodName === null) {
        const before = tokens[i - 1]
        if (before !== undefined && before.kind === "name") methodName = before.text
      }
      i = (pair.get(i) ?? i) + 1
      continue
    }
    if (t.kind === "punct" && (t.text === "{" || t.text === "[")) {
      const close = pair.get(i) ?? body.close
      if (t.text === "[" || assigned) {
        // フィールドの初めの値の中の括弧（ラムダの本体、配列、その場で書くクラス）。フィールドは、`;` で終わる
        i = close + 1
        continue
      }
      if (typeKeyword || methodName === null) out.push({ kind: "other", start, end: close })
      else out.push({ kind: "method", name: methodName, open: i, close })
      i = close + 1
      reset(i)
      continue
    }
    i++
  }
  return out
}

/**
 * 位置 i の名前が、メソッドを指す形か: `f(`（前が `.` でない）、`this.f(`（`<クラス>.this.f(` も）、`this::f`、`<クラス>::f`
 */
function refersToMethod(tokens: readonly JavaToken[], i: number, behaviorName: string): boolean {
  const prev = tokens[i - 1]
  if (isJavaPunct(prev, ":") && isJavaPunct(tokens[i - 2], ":")) {
    const owner = tokens[i - 3]
    return isJavaName(owner, "this") || isJavaName(owner, behaviorName)
  }
  if (!isJavaPunct(tokens[i + 1], "(")) return false
  if (isJavaPunct(prev, ".")) return isJavaName(tokens[i - 2], "this")
  return true
}
