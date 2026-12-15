/**
 * Java の振る舞い（`<Usecase>Behavior`）から、シーンのつながりを読む（SPEC 4.11 節。細かい所は
 * docs/specifications/reading-java.md）。構文木は作らず、字句（javaTokens.ts）と、括弧の対応だけで読む。実行も、コンパイルも
 * しない。注釈と、文字のリテラルの中は、読まない。文の処理だけ（Node にも、コンパイラにも寄らない）
 */
import { isJavaName, isJavaPunct, javaTokens, type JavaToken } from "./contract/javaTokens.js"
import { COURSES, type Course, type UsecaseDef } from "./model.js"

/**
 * 読めなかった、シーンを作る式の、Java の理由（SPEC 4.11 節、4.8 節）
 * - no-usecase-name: ユースケースの名前を付けずに、シーンを作っている（`new <シーン>(…)`。入れ子の record を import している）
 * - outside-behavior: 振る舞いのクラス（`<Usecase>Behavior extends <Usecase>BehaviorBase`）の外で、シーンを作っている
 * - field-lambda: 振る舞いのクラスの、フィールド（ラムダなど、フィールドの初めの値）の中で、シーンを作っている
 * - unreached-method: 振る舞いのクラスの中だが、どのシーンのメソッドからも、たどれないメソッドの中で、作っている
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
  /** ユースケースの名前から、読んだつながり（X のメソッドが、Y を作る）。読んだ順、重なり無し。読んだものだけ */
  readonly transitions: ReadonlyMap<
    string,
    readonly { readonly from: string; readonly to: string }[]
  >
  /** 読めなかった、シーンを作る式。ファイルを渡した順、行の順 */
  readonly unread: readonly JavaUnreadCall[]
  readonly warnings: readonly string[]
}

/** 入口のメソッドの名前の頭（`入口_<シーン>`） */
export const JAVA_ENTRY_PREFIX = "入口_"

/** ユースケースの名前から、Java のクラスの名前（`borrowBook` → `BorrowBook`）。雛形（javaText.ts）と同じ */
export function javaUsecaseClassName(usecase: string): string {
  return usecase.charAt(0).toUpperCase() + usecase.slice(1)
}

/** 振る舞いのクラス（本体の `{` と `}` の字句の位置） */
interface BehaviorClass {
  readonly usecase: string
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
  | { readonly kind: "field" | "other"; readonly start: number; readonly end: number }

/** `new` で作るもの（`new a.b.C(` の `a.b.C`） */
interface Creation {
  /** `new` の字句の位置 */
  readonly at: number
  readonly line: number
  /** 名前の並び（`BorrowBook.X` なら `["BorrowBook", "X"]`） */
  readonly chain: readonly string[]
}

/**
 * Java の振る舞いを読む。files は、決まった順（道の順）で渡す。定義（usecases）にあるユースケースとシーンだけを見る
 * （ほかは、黙って飛ばす）
 */
export function readJavaBehaviors(
  files: readonly JavaSource[],
  usecases: readonly UsecaseDef[]
): JavaBehaviorResult {
  const byClass = new Map<string, UsecaseDef>()
  const scenesOf = new Map<string, Map<string, Course>>()
  for (const u of usecases) {
    byClass.set(javaUsecaseClassName(u.name), u)
    const scenes = new Map<string, Course>()
    for (const c of COURSES) {
      for (const s of u.scenes) if (s.course === c && !scenes.has(s.key)) scenes.set(s.key, c)
    }
    scenesOf.set(u.name, scenes)
  }
  const transitions = new Map<string, { from: string; to: string }[]>()
  const unread: JavaUnreadCall[] = []
  const warnings: string[] = []

  for (const { file, text } of files) {
    const tokens = javaTokens(text)
    const pair = matchBrackets(tokens)
    const creations = findCreations(tokens)
    const classes = findBehaviorClasses(tokens, pair, byClass)
    /** 読めた（線になった、か、自分へ戻る）`new` の位置 */
    const read = new Set<number>()
    /** 名前の付いたシーンの、無いシーンを言った位置 */
    const warned = new Set<number>()
    /** 字句の位置を含む、振る舞いのクラスと、その中のメンバーの所 */
    const regionsOf = new Map<BehaviorClass, Region[]>()

    for (const cls of classes) {
      const className = javaUsecaseClassName(cls.usecase)
      const scenes = scenesOf.get(cls.usecase) ?? new Map<string, Course>()
      const regions = memberRegions(tokens, pair, cls)
      regionsOf.set(cls, regions)
      const methods = new Map<string, { open: number; close: number }[]>()
      for (const r of regions) {
        if (r.kind !== "method") continue
        methods.set(r.name, [...(methods.get(r.name) ?? []), { open: r.open, close: r.close }])
      }
      const behaviorName = `${className}Behavior`
      // シーンのメソッド（名前が、シーンの名前のまま）と、入口のメソッド（`入口_<シーン>`）。書かれた順
      for (const r of regions) {
        if (r.kind !== "method") continue
        const scene = r.name.startsWith(JAVA_ENTRY_PREFIX)
          ? r.name.slice(JAVA_ENTRY_PREFIX.length)
          : r.name
        if (!scenes.has(scene)) continue
        const visited = new Set<number>([r.open])
        const walk = (open: number, close: number): void => {
          for (let i = open + 1; i < close; i++) {
            const t = tokens[i]
            if (t === undefined || t.kind !== "name") continue
            if (t.text === "new") {
              const c = creations.get(i)
              if (c === undefined) continue
              const [owner, to] = c.chain.slice(-2)
              if (c.chain.length < 2 || owner !== className || to === undefined) continue
              if (!scenes.has(to)) {
                if (!warned.has(i)) {
                  warned.add(i)
                  warnings.push(
                    `${file}:${c.line}: ${cls.usecase} の定義に、シーン「${to}」が無い（new ${className}.${to}(…)）`
                  )
                }
                continue
              }
              read.add(i)
              addTransition(transitions, cls.usecase, scene, to)
              continue
            }
            // 同じクラスのメソッドの名前が出ていれば、その中も、たどる: 呼び出し（`f(…)`、`this.f(…)`）と、
            // メソッドの参照（`this::f`、`<クラス>::f`）。同じメソッドは、2 度たどらない（輪でも止まる）
            const bodies = methods.get(t.text)
            if (bodies === undefined || !refersToMethod(tokens, i, behaviorName)) continue
            for (const b of bodies) {
              if (visited.has(b.open)) continue
              visited.add(b.open)
              walk(b.open, b.close)
            }
          }
        }
        walk(r.open, r.close)
      }
    }

    // 読めなかった、シーンを作る式（SPEC 4.8 節、4.11 節）
    for (const c of [...creations.values()].sort((a, b) => a.at - b.at)) {
      if (read.has(c.at) || warned.has(c.at)) continue
      const qualified = c.chain.length >= 2
      const scene = c.chain[c.chain.length - 1] as string
      const enclosing = classes.filter((k) => k.open < c.at && c.at < k.close)
      let usecase: string | null = null
      if (qualified) {
        const owner = byClass.get(c.chain[c.chain.length - 2] as string)
        if (owner !== undefined && scenesOf.get(owner.name)?.has(scene)) usecase = owner.name
      } else {
        // 名前を付けずに作る `new <シーン>(`: 囲む振る舞いのクラスのユースケースにあれば、それ。無ければ、そのシーンを
        // 持つユースケースが 1 つだけのとき、それ
        const inside = enclosing.find((k) => scenesOf.get(k.usecase)?.has(scene))
        if (inside !== undefined) usecase = inside.usecase
        else {
          const candidates = usecases.filter((u) => scenesOf.get(u.name)?.has(scene))
          if (candidates.length === 1) usecase = candidates[0]?.name ?? null
        }
      }
      if (usecase === null) continue
      const own = enclosing.find((k) => k.usecase === usecase)
      let reason: JavaUnreadReason
      if (own === undefined) reason = "outside-behavior"
      else if (!qualified) reason = "no-usecase-name"
      else {
        const region = (regionsOf.get(own) ?? []).find((r) =>
          r.kind === "method" ? r.open < c.at && c.at < r.close : r.start <= c.at && c.at <= r.end
        )
        reason = region?.kind === "field" ? "field-lambda" : "unreached-method"
      }
      unread.push({
        file,
        line: c.line,
        usecase,
        course: scenesOf.get(usecase)?.get(scene) ?? "basics",
        scene,
        reason
      })
    }
  }
  return { transitions, unread, warnings }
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

/** `new a.b.C(` の全部（`new` の位置から） */
function findCreations(tokens: readonly JavaToken[]): Map<number, Creation> {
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
    out.set(i, { at: i, line: t.line, chain })
  }
  return out
}

/**
 * 振る舞いのクラス: `class <Usecase>Behavior extends <Usecase>BehaviorBase`（`<Usecase>` は、定義にあるユースケース）。
 * 親は、パッケージを付けた形でもよい。間に、ほかの親を挟んだもの（`extends MyBase`）は、振る舞いのクラスと見ない
 */
function findBehaviorClasses(
  tokens: readonly JavaToken[],
  pair: ReadonlyMap<number, number>,
  byClass: ReadonlyMap<string, UsecaseDef>
): BehaviorClass[] {
  const out: BehaviorClass[] = []
  for (let i = 0; i < tokens.length; i++) {
    if (!isJavaName(tokens[i], "class") || isJavaPunct(tokens[i - 1], ".")) continue
    const nameToken = tokens[i + 1]
    if (nameToken === undefined || nameToken.kind !== "name") continue
    let j = i + 2
    if (isJavaPunct(tokens[j], "<")) j = skipAngles(tokens, j)
    if (!isJavaName(tokens[j], "extends")) continue
    j++
    let base: string | null = null
    while (isJavaName(tokens[j])) {
      base = (tokens[j] as { text: string }).text
      if (isJavaPunct(tokens[j + 1], ".") && isJavaName(tokens[j + 2])) j += 2
      else break
    }
    j++
    // 本体の `{`（implements などを飛ばす）
    while (j < tokens.length && !isJavaPunct(tokens[j], "{") && !isJavaPunct(tokens[j], ";")) j++
    const close = pair.get(j)
    if (!isJavaPunct(tokens[j], "{") || close === undefined) continue
    const name = nameToken.text
    if (!name.endsWith("Behavior")) continue
    const usecaseClass = name.slice(0, -"Behavior".length)
    const usecase = byClass.get(usecaseClass)
    if (usecase === undefined || base !== `${usecaseClass}BehaviorBase`) continue
    out.push({ usecase: usecase.name, open: j, close })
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
 * クラスの本体の、すぐ下のメンバーを分ける: メソッド（名前と本体）、フィールド（`=` のある宣言。初めの値の所）、
 * ほか（入れ子の型、初めの処理のブロック）。注釈（`@X(…)`）は、飛ばす
 */
function memberRegions(
  tokens: readonly JavaToken[],
  pair: ReadonlyMap<number, number>,
  cls: BehaviorClass
): Region[] {
  const out: Region[] = []
  let start = cls.open + 1
  let i = start
  /** このメンバーで、上の深さに出た `=`、型の言葉、初めの `(` の前の名前 */
  let assigned = false
  let typeKeyword = false
  let methodName: string | null = null
  const reset = (next: number): void => {
    start = next
    assigned = false
    typeKeyword = false
    methodName = null
  }
  while (i < cls.close) {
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
      if (assigned) out.push({ kind: "field", start, end: i })
      i++
      reset(i)
      continue
    }
    if (t.kind === "punct" && t.text === "=") assigned = true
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
      const close = pair.get(i) ?? cls.close
      if (t.text === "[" || assigned) {
        // フィールドの初めの値の中の括弧（ラムダの本体、配列）。フィールドは、`;` で終わる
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
 * 位置 i の名前が、同じクラスのメソッドを指す形か: `f(`（前が `.` でない）、`this.f(`、`this::f`、`<クラス>::f`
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
