import ts from "typescript"
import { COURSES, type Course, type FactEntry, type UsecaseDef } from "../core/model.js"
import { collectSourceFiles, readSourceText } from "./source.js"

/** `--entry "<バウンダリ>=<アクター>:<ファイルかフォルダ>"` の 1 つ（SPEC 4.4.1 節） */
export interface EntrySpec {
  readonly boundary: string
  readonly actor: string
  readonly path: string
}

/** 入口のファイルの中で、入口として読んだ、シーンを作る式（例外の入口。SPEC 4.4.1 節） */
export interface EntrySceneCall {
  /** 入口を読んだときのファイルの道（collectSourceFiles が返したまま） */
  readonly file: string
  /** 1 から数える行 */
  readonly line: number
  readonly usecase: string
  readonly course: Course
  readonly scene: string
}

export interface EntriesResult {
  /** ユースケースの名前から、入口（読んだ順。重なり無し） */
  readonly entries: ReadonlyMap<string, readonly FactEntry[]>
  readonly warnings: readonly string[]
  /**
   * 入口として読んだ、シーンを作る式（定義にあるシーンのものだけ）。読めなかった式（SPEC 4.8 節）に数えない。
   * 読んだ順
   */
  readonly calls: readonly EntrySceneCall[]
}

const isCourse = (name: string): name is Course => (COURSES as readonly string[]).includes(name)

/** `(x)`、`x as T`、`x satisfies T`、`x!` を外す */
function unwrap(node: ts.Expression): ts.Expression {
  let n = node
  while (
    ts.isParenthesizedExpression(n) ||
    ts.isAsExpression(n) ||
    ts.isSatisfiesExpression(n) ||
    ts.isNonNullExpression(n) ||
    ts.isTypeAssertionExpression(n)
  ) {
    n = n.expression
  }
  return n
}

/** `--entry` の値を読む。形が違えば null */
export function parseEntrySpec(text: string): EntrySpec | null {
  const eq = text.indexOf("=")
  if (eq <= 0) return null
  const rest = text.slice(eq + 1)
  const colon = rest.indexOf(":")
  if (colon <= 0) return null
  const boundary = text.slice(0, eq).trim()
  const actor = rest.slice(0, colon).trim()
  const path = rest.slice(colon + 1).trim()
  if (boundary === "" || actor === "" || path === "") return null
  return { boundary, actor, path }
}

/** 名前から、値の式（関数の引数を、呼び出しの値に置き換えるため） */
type Env = ReadonlyMap<string, ts.Expression>

/** 読んだ 1 つのデータ（usecase、course、scene） */
interface RefValue {
  readonly usecase: string | null
  readonly course: Course | null
  readonly scene: string | null
  /** シーンを作る式（`R.<domain>.<usecase>.<コース>.<シーン>(…)`）から読んだものか */
  readonly call?: boolean
}

/**
 * 画面の外の入口のコード（`--entry`）から、入るシーンのデータ `{ usecase, course, scene }` を読む（SPEC 4.4.1 節）。
 * 入口のファイルの中の、シーンを作る式 `R.<domain>.<usecase>.<コース>.<シーン>(…)`（ユースケースが、式から分かるもの。
 * 別名を通したものを含む）も、同じに読む（例外の入口）。
 * 読むだけで、実行しない。定義に無いユースケースは、黙って飛ばす。定義にあるユースケースで、シーンが無いものは、警告する
 */
export function readEntries(
  specs: readonly EntrySpec[],
  usecases: readonly UsecaseDef[]
): EntriesResult {
  const warnings: string[] = []
  const byName = new Map(usecases.map((u) => [u.name, u]))
  const entries = new Map<string, FactEntry[]>()
  const calls: EntrySceneCall[] = []
  for (const spec of specs) {
    for (const file of collectSourceFiles([spec.path])) {
      const { text, kind } = readSourceText(file)
      const sourceFile = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, kind)
      const at = (node: ts.Node): string => {
        const { line } = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile))
        return `${file}:${line + 1}`
      }
      for (const { ref, node } of readFile(sourceFile)) {
        if (ref.usecase === null) continue
        const usecase = byName.get(ref.usecase)
        if (!usecase) continue
        if (ref.scene === null) {
          warnings.push(
            `${at(node)}: cannot read the scene of the entry (${spec.boundary}) of ${ref.usecase}`
          )
          continue
        }
        const scene = usecase.scenes.find(
          (s) => s.key === ref.scene && (ref.course === null || s.course === ref.course)
        )
        if (!scene) {
          const where = ref.course === null ? "" : `.${ref.course}`
          warnings.push(
            `${at(node)}: no scene "${ref.scene}" in ${ref.usecase}${where} (entry ${spec.boundary})`
          )
          continue
        }
        if (ref.call === true) {
          const { line } = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile))
          calls.push({
            file,
            line: line + 1,
            usecase: usecase.name,
            course: scene.course,
            scene: scene.key
          })
        }
        const list = entries.get(usecase.name) ?? []
        const entry: FactEntry = { scene: scene.key, boundary: spec.boundary, actor: spec.actor }
        if (
          !list.some(
            (e) =>
              e.scene === entry.scene && e.boundary === entry.boundary && e.actor === entry.actor
          )
        ) {
          list.push(entry)
        }
        entries.set(usecase.name, list)
      }
    }
  }
  return { entries, warnings, calls }
}

/** 1 つのファイルの、入るシーンのデータ（書かれた順。関数で組み立てる形は、呼び出しの順） */
function readFile(sourceFile: ts.SourceFile): { ref: RefValue; node: ts.Node }[] {
  // 別名: `const S = R.<domain>.<usecase>`、`const { basics: B } = R.<domain>.<usecase>.keys`
  const usecaseAliases = new Map<string, string>()
  // `const G = { personal: R.x.y, … }`: 名前から、プロパティの名前ごとの値（シーンを作る式を読むため。read/code.ts と同じ）
  const objectAliases = new Map<string, Map<string, ts.Expression>>()
  const keyAliases = new Map<string, { usecase: string; course: Course }>()
  /** `R.<domain>.<usecase>` か、ユースケースの別名から、ユースケースの名前 */
  const usecaseOf = (expr: ts.Expression): string | null => {
    const e = unwrap(expr)
    if (ts.isPropertyAccessExpression(e) && ts.isPropertyAccessExpression(unwrap(e.expression))) {
      return e.name.text
    }
    if (ts.isIdentifier(e)) return usecaseAliases.get(e.text) ?? null
    return null
  }
  const collectAliases = (node: ts.Node): void => {
    if (ts.isVariableDeclaration(node) && node.initializer) {
      const init = unwrap(node.initializer)
      if (
        ts.isIdentifier(node.name) &&
        ts.isPropertyAccessExpression(init) &&
        init.name.text !== "keys" &&
        ts.isPropertyAccessExpression(unwrap(init.expression))
      ) {
        usecaseAliases.set(node.name.text, init.name.text)
      } else if (ts.isIdentifier(node.name) && ts.isObjectLiteralExpression(init)) {
        const props = objectAliases.get(node.name.text) ?? new Map<string, ts.Expression>()
        for (const p of init.properties) {
          if (
            ts.isPropertyAssignment(p) &&
            (ts.isIdentifier(p.name) || ts.isStringLiteral(p.name))
          ) {
            if (!props.has(p.name.text)) props.set(p.name.text, p.initializer)
          } else if (ts.isShorthandPropertyAssignment(p) && !props.has(p.name.text)) {
            props.set(p.name.text, p.name)
          }
        }
        objectAliases.set(node.name.text, props)
      }
    }
    ts.forEachChild(node, collectAliases)
  }
  collectAliases(sourceFile)
  const collectKeys = (node: ts.Node): void => {
    if (
      ts.isVariableDeclaration(node) &&
      node.initializer &&
      ts.isObjectBindingPattern(node.name)
    ) {
      const init = unwrap(node.initializer)
      if (ts.isPropertyAccessExpression(init) && init.name.text === "keys") {
        const usecase = usecaseOf(init.expression)
        if (usecase !== null) {
          for (const el of node.name.elements) {
            if (!ts.isIdentifier(el.name)) continue
            const prop =
              el.propertyName && ts.isIdentifier(el.propertyName)
                ? el.propertyName.text
                : el.name.text
            if (isCourse(prop)) keyAliases.set(el.name.text, { usecase, course: prop })
          }
        }
      }
    }
    ts.forEachChild(node, collectKeys)
  }
  collectKeys(sourceFile)

  /** 名前のある関数（`const F = (…) => …`、`function F(…)`）の、呼び出し */
  const calls = new Map<string, ts.CallExpression[]>()
  const collectCalls = (node: ts.Node): void => {
    if (ts.isCallExpression(node)) {
      const callee = unwrap(node.expression)
      if (ts.isIdentifier(callee)) calls.set(callee.text, [...(calls.get(callee.text) ?? []), node])
    }
    ts.forEachChild(node, collectCalls)
  }
  collectCalls(sourceFile)

  /** 文字の値（文字の定数か、引数を通したもの） */
  const textOf = (expr: ts.Expression, env: Env): string | null => {
    const e = unwrap(expr)
    if (ts.isStringLiteralLike(e)) return e.text
    if (ts.isIdentifier(e)) {
      const bound = env.get(e.text)
      return bound === undefined ? null : textOf(bound, new Map())
    }
    return null
  }
  /** シーンの値: 文字か、`B.<鍵>`、`B["<鍵>"]`、`R.<domain>.<usecase>.keys.<コース>.<鍵>`（別名を通したもの） */
  const sceneOf = (
    expr: ts.Expression,
    env: Env
  ): { key: string; usecase: string | null; course: Course | null } | null => {
    const e = unwrap(expr)
    if (ts.isIdentifier(e)) {
      const bound = env.get(e.text)
      return bound === undefined ? null : sceneOf(bound, new Map())
    }
    if (ts.isStringLiteralLike(e)) return { key: e.text, usecase: null, course: null }
    let owner: ts.Expression | null = null
    let key: string | null = null
    if (ts.isPropertyAccessExpression(e)) {
      owner = unwrap(e.expression)
      key = e.name.text
    } else if (ts.isElementAccessExpression(e) && ts.isStringLiteralLike(e.argumentExpression)) {
      owner = unwrap(e.expression)
      key = e.argumentExpression.text
    }
    if (owner === null || key === null) return null
    if (ts.isIdentifier(owner)) {
      const alias = keyAliases.get(owner.text)
      return alias ? { key, ...alias } : null
    }
    // `<…>.keys.<コース>.<鍵>`
    if (ts.isPropertyAccessExpression(owner) && isCourse(owner.name.text)) {
      const keys = unwrap(owner.expression)
      if (ts.isPropertyAccessExpression(keys) && keys.name.text === "keys") {
        const usecase = usecaseOf(keys.expression)
        if (usecase !== null) return { key, usecase, course: owner.name.text }
      }
    }
    return null
  }
  const refOf = (obj: ts.ObjectLiteralExpression, env: Env): RefValue => {
    const prop = (name: string): ts.Expression | null => {
      for (const p of obj.properties) {
        if (ts.isPropertyAssignment(p) && (ts.isIdentifier(p.name) || ts.isStringLiteral(p.name))) {
          if (p.name.text === name) return p.initializer
        } else if (ts.isShorthandPropertyAssignment(p) && p.name.text === name) {
          return p.name
        }
      }
      return null
    }
    const usecaseExpr = prop("usecase")
    const courseExpr = prop("course")
    const sceneExpr = prop("scene")
    const scene = sceneExpr === null ? null : sceneOf(sceneExpr, env)
    const courseText = courseExpr === null ? null : textOf(courseExpr, env)
    const course =
      courseText !== null && isCourse(courseText) ? courseText : (scene?.course ?? null)
    return {
      usecase: (usecaseExpr === null ? null : textOf(usecaseExpr, env)) ?? scene?.usecase ?? null,
      course,
      scene: scene?.key ?? null
    }
  }
  /** 囲む関数（いちばん近いもの）と、その名前 */
  const enclosingFunction = (
    node: ts.Node
  ): { fn: ts.SignatureDeclaration; name: string | null } | null => {
    for (let p = node.parent; p !== undefined; p = p.parent) {
      if (ts.isArrowFunction(p) || ts.isFunctionExpression(p)) {
        const decl = p.parent
        const name =
          ts.isVariableDeclaration(decl) && ts.isIdentifier(decl.name) ? decl.name.text : null
        return { fn: p, name }
      }
      if (ts.isFunctionDeclaration(p) || ts.isMethodDeclaration(p)) {
        return { fn: p, name: ts.isFunctionDeclaration(p) && p.name ? p.name.text : null }
      }
    }
    return null
  }
  const usesParameter = (obj: ts.ObjectLiteralExpression, fn: ts.SignatureDeclaration): boolean => {
    const names = new Set(
      fn.parameters.flatMap((p) => (ts.isIdentifier(p.name) ? [p.name.text] : []))
    )
    return obj.properties.some((p) => {
      if (ts.isShorthandPropertyAssignment(p)) return names.has(p.name.text)
      if (!ts.isPropertyAssignment(p) || !ts.isIdentifier(p.name)) return false
      if (!["usecase", "course", "scene"].includes(p.name.text)) return false
      const v = unwrap(p.initializer)
      return ts.isIdentifier(v) && names.has(v.text)
    })
  }

  /** オブジェクトの別名のプロパティの値から、ユースケースの名前（`R.<domain>.<usecase>` か、ユースケースの別名） */
  const usecaseOfValue = (expr: ts.Expression): string | null => {
    const e = unwrap(expr)
    if (ts.isPropertyAccessExpression(e) && e.name.text !== "keys") return usecaseOf(e)
    if (ts.isIdentifier(e)) return usecaseAliases.get(e.text) ?? null
    return null
  }
  /**
   * シーンを作る式 `<何か>.(basics|alternatives|goals).<鍵>(…)` の、ユースケース、コース、鍵（read/code.ts の見分けに合わせる）。
   * `<何か>` が、`R.<domain>.<usecase>`（2 段以上のたどり）、ユースケースの別名、オブジェクトの値の別名のプロパティ、
   * `A.<usecase>`（領域の別名か、外の名前。定義に無いユースケースなら、あとで黙って飛ばす）のときだけ。
   * `scenario.basics.X(…)` のように、式からユースケースが分からないものは、読まない（null）
   */
  const sceneCallOf = (call: ts.CallExpression): RefValue | null => {
    const callee = unwrap(call.expression)
    if (!ts.isPropertyAccessExpression(callee)) return null
    const courseExpr = unwrap(callee.expression)
    if (!ts.isPropertyAccessExpression(courseExpr)) return null
    const course = courseExpr.name.text
    if (!isCourse(course)) return null
    const obj = unwrap(courseExpr.expression)
    let usecase: string | null = null
    if (ts.isPropertyAccessExpression(obj)) {
      const inner = unwrap(obj.expression)
      if (ts.isPropertyAccessExpression(inner)) {
        usecase = obj.name.text
      } else if (ts.isIdentifier(inner)) {
        const props = objectAliases.get(inner.text)
        const value = props?.get(obj.name.text)
        if (value !== undefined) usecase = usecaseOfValue(value)
        else if (props === undefined) usecase = obj.name.text
      }
    } else if (ts.isIdentifier(obj)) {
      usecase = usecaseAliases.get(obj.text) ?? null
    }
    if (usecase === null) return null
    return { usecase, course, scene: callee.name.text, call: true }
  }

  const out: { ref: RefValue; node: ts.Node }[] = []
  const visit = (node: ts.Node): void => {
    if (ts.isCallExpression(node)) {
      const ref = sceneCallOf(node)
      if (ref !== null) out.push({ ref, node })
    }
    if (ts.isObjectLiteralExpression(node) && isRefShape(node)) {
      const enclosing = enclosingFunction(node)
      if (enclosing !== null && usesParameter(node, enclosing.fn)) {
        // 同じファイルの関数が、引数から組み立てる形: その関数の呼び出しごとに、引数を当てはめる
        for (const call of enclosing.name === null ? [] : (calls.get(enclosing.name) ?? [])) {
          const env = new Map<string, ts.Expression>()
          enclosing.fn.parameters.forEach((p, i) => {
            const arg = call.arguments[i] ?? p.initializer
            if (ts.isIdentifier(p.name) && arg !== undefined) env.set(p.name.text, arg)
          })
          out.push({ ref: refOf(node, env), node: call })
        }
      } else {
        out.push({ ref: refOf(node, new Map()), node })
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(sourceFile)
  return out
}

/** `usecase` と `scene` のプロパティを持つオブジェクトか（`course` と `domain` は、あっても無くてもよい） */
function isRefShape(obj: ts.ObjectLiteralExpression): boolean {
  const names = new Set<string>()
  for (const p of obj.properties) {
    if (
      (ts.isPropertyAssignment(p) || ts.isShorthandPropertyAssignment(p)) &&
      (ts.isIdentifier(p.name) || ts.isStringLiteral(p.name))
    ) {
      names.add(p.name.text)
    }
  }
  return names.has("usecase") && names.has("scene")
}
