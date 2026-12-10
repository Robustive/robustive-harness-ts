import ts from "typescript"
import { COURSES, type Course, type UsecaseDef, type UsecaseFacts } from "../core/model.js"
import type { Project } from "./project.js"
import { fileStem, readSourceText } from "./source.js"
import { readViews, type ScreenBoundary } from "./views.js"

export interface CodeOptions {
  /** 始める関数の名前（既定は `trigger`。SPEC 4.4 節） */
  readonly trigger: string
  /** 移る関数の名前（既定は `navigateTo`。SPEC 4.6 節） */
  readonly navigate: string
  /** `--project` の読み口。無ければ、型の検査器を使わない */
  readonly project: Project | null
  /** 画面の一覧の値の名前（既定は `Views`。SPEC 4.4 節） */
  readonly views: string
}

export interface CodeResult {
  /** ユースケースの名前から、読んだこと */
  readonly facts: ReadonlyMap<string, UsecaseFacts>
  readonly warnings: readonly string[]
}

interface MutableFacts {
  transitions: { from: string; to: string }[]
  triggers: { scene: string; boundary: string; screen: boolean; key?: string; order?: number }[]
  navigations: { goal: string; boundary: string }[]
}

/** シーンの鍵（`[B.X]`）の処理 */
interface Handler {
  readonly usecase: string
  readonly course: Course
  readonly key: string
  readonly body: ts.Node
}

const isCourse = (name: string): name is Course => (COURSES as readonly string[]).includes(name)

/** `(x)`、`x as T`、`x satisfies T`、`x!`、`await x` を外す */
function unwrap(node: ts.Expression): ts.Expression {
  let n = node
  for (;;) {
    if (ts.isParenthesizedExpression(n) || ts.isAsExpression(n) || ts.isSatisfiesExpression(n)) {
      n = n.expression
    } else if (ts.isNonNullExpression(n) || ts.isAwaitExpression(n)) {
      n = n.expression
    } else {
      return n
    }
  }
}

/**
 * 名前が、値として使われている所か（`a.f` の `f`、`{ f: … }` の鍵、宣言する名前、型の名前、ではない）
 */
function isValueReference(node: ts.Identifier): boolean {
  const parent = node.parent
  if (ts.isPropertyAccessExpression(parent) && parent.name === node) return false
  if (ts.isQualifiedName(parent)) return false
  if (ts.isTypeReferenceNode(parent) || ts.isExpressionWithTypeArguments(parent)) return false
  if (
    (ts.isPropertyAssignment(parent) ||
      ts.isMethodDeclaration(parent) ||
      ts.isPropertyDeclaration(parent) ||
      ts.isPropertySignature(parent) ||
      ts.isVariableDeclaration(parent) ||
      ts.isParameter(parent) ||
      ts.isFunctionDeclaration(parent) ||
      ts.isFunctionExpression(parent) ||
      ts.isBindingElement(parent)) &&
    parent.name === node
  ) {
    return false
  }
  return true
}

/** 呼ぶ関数の名前（`f(…)` か `a.b.f(…)` の `f`） */
function calleeName(call: ts.CallExpression): string | null {
  const callee = unwrap(call.expression)
  if (ts.isIdentifier(callee)) return callee.text
  if (ts.isPropertyAccessExpression(callee)) return callee.name.text
  return null
}

/**
 * `--source` のファイルを、構文として読み、ユースケースごとの、つながり、始める画面、goals の行き先を集める
 * （SPEC 4.3 節、4.4 節、4.6 節）。ファイルは、渡された順（collectSourceFiles の順）に読む。
 * ほかのユースケース（定義の無いもの）の呼び出しは、黙って飛ばす。定義にあるユースケースの、読めないものは、警告する。
 */
export function readCode(
  files: readonly string[],
  usecases: readonly UsecaseDef[],
  options: CodeOptions
): CodeResult {
  const warnings: string[] = []
  const known = new Map<string, Map<Course, Set<string>>>()
  for (const u of usecases) {
    const byCourse = new Map<Course, Set<string>>(COURSES.map((c) => [c, new Set<string>()]))
    for (const s of u.scenes) byCourse.get(s.course)?.add(s.key)
    known.set(u.name, byCourse)
  }
  const facts = new Map<string, MutableFacts>(
    usecases.map((u) => [u.name, { transitions: [], triggers: [], navigations: [] }])
  )
  const hasScene = (usecase: string, course: Course, key: string): boolean =>
    known.get(usecase)?.get(course)?.has(key) ?? false
  const views = readViews(files, options.project, options.views)
  warnings.push(...views.warnings)

  for (const file of files) {
    const fromProject = file.endsWith(".vue") ? null : (options.project?.find(file) ?? null)
    let sourceFile: ts.SourceFile
    if (fromProject) {
      sourceFile = fromProject.sourceFile
    } else {
      const { text, kind } = readSourceText(file)
      sourceFile = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, kind)
    }
    const checker = fromProject?.checker ?? null
    const at = (node: ts.Node): string => {
      const { line } = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile))
      return `${file}:${line + 1}`
    }
    readFile(sourceFile, checker, at, () => views.boundariesOf(file))
  }

  function readFile(
    sourceFile: ts.SourceFile,
    checker: ts.TypeChecker | null,
    at: (node: ts.Node) => string,
    boundariesOfFile: () => readonly ScreenBoundary[]
  ): void {
    // 1. 同じファイルの中の、名前のある関数と、別名（`const S = R.x.y`、`const { basics: B } = R.x.y.keys`）
    const functions = new Map<string, ts.Node[]>()
    const usecaseAliases = new Map<string, string>()
    const keyAliases = new Map<string, { usecase: string; course: Course }>()
    const addFunction = (name: string, body: ts.Node): void => {
      functions.set(name, [...(functions.get(name) ?? []), body])
    }
    const usecaseOf = (expr: ts.Expression): string | null => {
      const e = unwrap(expr)
      if (ts.isPropertyAccessExpression(e)) return e.name.text
      if (ts.isIdentifier(e)) return usecaseAliases.get(e.text) ?? null
      return null
    }
    const collectNames = (node: ts.Node): void => {
      if (ts.isFunctionDeclaration(node) && node.name && node.body) {
        addFunction(node.name.text, node.body)
      } else if (ts.isVariableDeclaration(node) && node.initializer) {
        const init = unwrap(node.initializer)
        if (ts.isIdentifier(node.name)) {
          if (ts.isArrowFunction(init) || ts.isFunctionExpression(init)) {
            addFunction(node.name.text, init.body)
          } else if (
            ts.isPropertyAccessExpression(init) &&
            init.name.text !== "keys" &&
            ts.isPropertyAccessExpression(unwrap(init.expression))
          ) {
            // `const S = R.<domain>.<usecase>`
            usecaseAliases.set(node.name.text, init.name.text)
          }
        }
      }
      ts.forEachChild(node, collectNames)
    }
    collectNames(sourceFile)
    // 鍵の別名は、ユースケースの別名を読んだあとで（`const { basics: B } = S.keys` のため）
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

    // 2. 処理の表（`[B.X]: …`）
    const handlers: Handler[] = []
    const collectHandlers = (node: ts.Node): void => {
      if (
        (ts.isPropertyAssignment(node) || ts.isMethodDeclaration(node)) &&
        ts.isComputedPropertyName(node.name)
      ) {
        const keyExpr = unwrap(node.name.expression)
        let alias: string | null = null
        let key: string | null = null
        if (ts.isPropertyAccessExpression(keyExpr) && ts.isIdentifier(keyExpr.expression)) {
          alias = keyExpr.expression.text
          key = keyExpr.name.text
        } else if (
          ts.isElementAccessExpression(keyExpr) &&
          ts.isIdentifier(keyExpr.expression) &&
          ts.isStringLiteralLike(keyExpr.argumentExpression)
        ) {
          alias = keyExpr.expression.text
          key = keyExpr.argumentExpression.text
        }
        const target = alias === null ? undefined : keyAliases.get(alias)
        if (target && key !== null && known.has(target.usecase)) {
          if (!hasScene(target.usecase, target.course, key)) {
            warnings.push(
              `${at(node)}: ${target.usecase} の ${target.course} に、シーン「${key}」が無い（処理の鍵）`
            )
          } else {
            const body = ts.isPropertyAssignment(node) ? node.initializer : node
            handlers.push({ ...target, key, body })
          }
        }
      }
      ts.forEachChild(node, collectHandlers)
    }
    collectHandlers(sourceFile)

    // 3. 処理の中の、次のシーンと、移る関数。同じファイルの中の関数は、たどる（1 度だけ。循環しない）
    for (const handler of handlers) {
      const f = facts.get(handler.usecase)
      if (!f) continue
      const visited = new Set<ts.Node>()
      const targets: { text: string; node: ts.Node }[] = []
      const walk = (node: ts.Node): void => {
        if (ts.isCallExpression(node)) {
          const scene = sceneCall(node)
          if (scene) {
            // `G.personal`（1 段）は、定義にあるユースケースの名前のときだけ、そのユースケース。`deps.scenario` などは、今のユースケース
            const weak =
              scene.weakOwner !== null && known.has(scene.weakOwner) ? scene.weakOwner : null
            const owner = scene.owner ?? weak ?? handler.usecase
            if (owner === handler.usecase) {
              if (hasScene(owner, scene.course, scene.key)) {
                addTransition(f, handler.key, scene.key)
              } else {
                warnings.push(
                  `${at(node)}: ${owner} の ${scene.course} に、シーン「${scene.key}」が無い`
                )
              }
            }
          }
          const name = calleeName(node)
          if (name === options.navigate && handler.course === "goals") {
            const arg = node.arguments[0]
            if (arg) targets.push({ text: boundaryName(arg, checker, sourceFile), node })
            else warnings.push(`${at(node)}: ${options.navigate} に引数が無い`)
          }
        }
        // 同じファイルの関数の名前が、値として出ていれば（呼ぶ `f(…)`、処理の値そのもの `[A.X]: f`、
        // 条件式の枝、引数として渡す `outcome(…, f)`）、その関数の中も、たどる（SPEC 4.3 節）。
        // 関数でない名前は、`functions` に無いので、たどらない。同じ関数は、2 度たどらない
        if (ts.isIdentifier(node) && isValueReference(node)) {
          for (const body of functions.get(node.text) ?? []) {
            if (visited.has(body)) continue
            visited.add(body)
            walk(body)
          }
        }
        ts.forEachChild(node, walk)
      }
      visited.add(handler.body)
      walk(handler.body)
      const first = targets[0]
      if (first && !f.navigations.some((n) => n.goal === handler.key)) {
        f.navigations.push({ goal: handler.key, boundary: first.text })
        const others = [...new Set(targets.map((t) => t.text))].filter((t) => t !== first.text)
        if (others.length > 0) {
          warnings.push(
            `${at(first.node)}: ${handler.usecase} の ${handler.key} は、移る先が 2 つ以上ある。初めの「${first.text}」を使う（ほか: ${others.join("、")}）`
          )
        }
      }
    }

    // 4. 始める呼び出し（`trigger(R.x.y.basics.X(…))`）
    // 画面のファイル（`.vue`、`.tsx`）か。画面でない所の始める呼び出しは、バウンダリにしない（SPEC 4.4 節）
    const screen = /\.(vue|tsx)$/.test(sourceFile.fileName)
    // 操作を受けるバウンダリ: 画面の一覧からたどった `Boundaries` の名前か、ファイルの名前（要るときに読む）
    let fileBoundaries: readonly ScreenBoundary[] | null = null
    const boundaries = (): readonly ScreenBoundary[] => {
      if (fileBoundaries === null) {
        fileBoundaries = screen
          ? boundariesOfFile()
          : [{ name: fileStem(sourceFile.fileName), key: null, order: null }]
      }
      return fileBoundaries
    }
    const collectTriggers = (node: ts.Node): void => {
      if (ts.isCallExpression(node) && calleeName(node) === options.trigger) {
        const arg = node.arguments[0]
        // 引数が `a ? X(…) : Y(…)` なら、両方を読む
        const calls: ts.Expression[] = []
        const branches = (e: ts.Expression): void => {
          const u = unwrap(e)
          if (ts.isConditionalExpression(u)) {
            branches(u.whenTrue)
            branches(u.whenFalse)
          } else {
            calls.push(u)
          }
        }
        if (arg !== undefined) branches(arg)
        if (calls.length === 0) calls.push(node)
        for (const call of calls) {
          const scene = ts.isCallExpression(call) ? sceneCall(call) : null
          const owner = scene === null ? null : (scene.owner ?? scene.weakOwner)
          if (scene === null || owner === null) {
            warnings.push(
              `${at(node)}: ${options.trigger} の引数から、ユースケースのシーンが読めない`
            )
          } else if (known.has(owner)) {
            const f = facts.get(owner)
            if (!hasScene(owner, scene.course, scene.key)) {
              warnings.push(
                `${at(node)}: ${owner} の ${scene.course} に、シーン「${scene.key}」が無い（始める呼び出し）`
              )
            } else if (f) {
              for (const b of boundaries()) {
                const same = f.triggers.some(
                  (t) => t.scene === scene.key && t.boundary === b.name && (t.key ?? null) === b.key
                )
                if (same) continue
                f.triggers.push(
                  b.key === null
                    ? { scene: scene.key, boundary: b.name, screen }
                    : {
                        scene: scene.key,
                        boundary: b.name,
                        screen,
                        key: b.key,
                        ...(b.order === null ? {} : { order: b.order })
                      }
                )
              }
            }
          }
        }
      }
      ts.forEachChild(node, collectTriggers)
    }
    collectTriggers(sourceFile)

    /**
     * `<何か>.(basics|alternatives|goals).<鍵>(…)` の呼び出し。
     * - owner: `<何か>` が、はっきりユースケースを指すときの名前（`R.x.signIn` の `signIn`、`const S = R.x.signIn` の `S`）
     * - weakOwner: `<何か>` が `G.personal` の形（1 段のたどり）のときの `personal`。`const G = R.agent` のような、
     *   領域の別名かもしれないし、`deps.scenario` かもしれない
     * - `scenario` のような、ただの名前は、どちらも null
     */
    function sceneCall(call: ts.CallExpression): {
      owner: string | null
      weakOwner: string | null
      course: Course
      key: string
    } | null {
      const callee = unwrap(call.expression)
      if (!ts.isPropertyAccessExpression(callee)) return null
      const courseExpr = unwrap(callee.expression)
      if (!ts.isPropertyAccessExpression(courseExpr) || !isCourse(courseExpr.name.text)) return null
      const obj = unwrap(courseExpr.expression)
      // `R.<domain>.<usecase>` の形（2 段以上のたどり）だけを、ユースケースと見る。`this.scenario` は、それではない
      let owner: string | null = null
      let weakOwner: string | null = null
      if (ts.isPropertyAccessExpression(obj)) {
        if (ts.isPropertyAccessExpression(unwrap(obj.expression))) owner = obj.name.text
        else if (ts.isIdentifier(unwrap(obj.expression))) weakOwner = obj.name.text
      } else if (ts.isIdentifier(obj)) {
        owner = usecaseAliases.get(obj.text) ?? null
      }
      return { owner, weakOwner, course: courseExpr.name.text, key: callee.name.text }
    }
  }

  const result = new Map<string, UsecaseFacts>()
  for (const [name, f] of facts) result.set(name, { ...f, entities: [] })
  return { facts: result, warnings }
}

function addTransition(f: MutableFacts, from: string, to: string): void {
  if (from === to) return
  if (!f.transitions.some((t) => t.from === from && t.to === to)) f.transitions.push({ from, to })
}

/**
 * 移る関数の引数から、画面の名前を読む（SPEC 4.6 節）。
 * 1. 文字の値（`"/orders"`）は、その文字
 * 2. 検査器があれば、値の型の `name` が文字の型（`as const`）なら、その文字。無ければ、宣言の初めの値の `name` の文字
 * 3. どれでもなければ、引数の文字をそのまま
 */
export function boundaryName(
  arg: ts.Expression,
  checker: ts.TypeChecker | null,
  sourceFile: ts.SourceFile
): string {
  const e = unwrap(arg)
  if (ts.isStringLiteralLike(e)) return e.text
  if (checker) {
    const type = checker.getTypeAtLocation(e)
    const prop = type.getProperty("name")
    if (prop) {
      const propType = checker.getTypeOfSymbolAtLocation(prop, e)
      if (propType.isStringLiteral()) return propType.value
    }
    let symbol = checker.getSymbolAtLocation(ts.isPropertyAccessExpression(e) ? e.name : e)
    if (symbol && symbol.flags & ts.SymbolFlags.Alias) symbol = checker.getAliasedSymbol(symbol)
    const decl = symbol?.valueDeclaration
    const init =
      decl && (ts.isPropertyAssignment(decl) || ts.isVariableDeclaration(decl))
        ? decl.initializer
        : undefined
    const literal = init ? unwrap(init) : undefined
    if (literal && ts.isObjectLiteralExpression(literal)) {
      for (const p of literal.properties) {
        if (
          ts.isPropertyAssignment(p) &&
          ts.isIdentifier(p.name) &&
          p.name.text === "name" &&
          ts.isStringLiteralLike(unwrap(p.initializer))
        ) {
          return (unwrap(p.initializer) as ts.StringLiteralLike).text
        }
      }
    }
  }
  return e.getText(sourceFile).replace(/\s+/g, " ")
}
