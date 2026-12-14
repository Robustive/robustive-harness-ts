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

/**
 * 読めなかった、シーンを作る式の理由（SPEC 4.8 節）
 * - no-table: そのファイルに、そのユースケースの処理の表が無い（共通の手伝いのファイルなど）
 * - unreached: 処理の表はあるが、どの処理からも、たどれない関数の中にある
 * - unreadable-key: 鍵が読めない処理の中にある（鍵を、`keys` の別名でなく、文字で直に書いている、など）
 */
export type UnreadReason = "no-table" | "unreached" | "unreadable-key"

/** 読めなかった、シーンを作る式（`<ユースケース>.<コース>.<シーン>(…)`。SPEC 4.8 節） */
export interface UnreadSceneCall {
  readonly file: string
  /** 1 から数える行 */
  readonly line: number
  readonly usecase: string
  readonly course: Course
  /** 作っているシーンの鍵 */
  readonly scene: string
  readonly reason: UnreadReason
}

export interface CodeResult {
  /** ユースケースの名前から、読んだこと */
  readonly facts: ReadonlyMap<string, UsecaseFacts>
  readonly warnings: readonly string[]
  /** 読めなかった、シーンを作る式。作るシーンに `@from` の無いもの。ファイルを読む順、行の順 */
  readonly unread: readonly UnreadSceneCall[]
  /** 読めなかった式のうち、作るシーンに `@from` があるので、言わないもの。並びは unread と同じ */
  readonly excused: readonly UnreadSceneCall[]
  /**
   * 読めなかった式のうち、作るシーンに `@from` が無く、コードから読めた、入る線（4.3 節のつながり。どのファイルで
   * 読めたものでも）がもうあるので、言わないもの。並びは unread と同じ
   */
  readonly linked: readonly UnreadSceneCall[]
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
  // 読めなかった式のうち、`@from` の無いもの。全部のファイルを読み終えてから、unread と linked に分ける
  const pending: UnreadSceneCall[] = []
  const excused: UnreadSceneCall[] = []
  const known = new Map<string, Map<Course, Set<string>>>()
  // `@from` のあるシーン（`<ユースケース>\0<コース>\0<鍵>`）
  const withFrom = new Set<string>()
  for (const u of usecases) {
    const byCourse = new Map<Course, Set<string>>(COURSES.map((c) => [c, new Set<string>()]))
    for (const s of u.scenes) {
      byCourse.get(s.course)?.add(s.key)
      if (s.from.length > 0) withFrom.add(`${u.name}\0${s.course}\0${s.key}`)
    }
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
    readFile(file, sourceFile, checker, at, () => views.boundariesOf(file))
  }

  function readFile(
    file: string,
    sourceFile: ts.SourceFile,
    checker: ts.TypeChecker | null,
    at: (node: ts.Node) => string,
    boundariesOfFile: () => readonly ScreenBoundary[]
  ): void {
    // 線の先か、操作の始まりとして読めた、シーンを作る式（SPEC 4.8 節）
    const readCalls = new Set<ts.Node>()
    // 1. 同じファイルの中の、名前のある関数と、別名（`const S = R.x.y`、`const { basics: B } = R.x.y.keys`）
    const functions = new Map<string, ts.Node[]>()
    const usecaseAliases = new Map<string, string>()
    // `const G = { personal: R.x.y, … }`: 名前から、プロパティの名前ごとの値（ユースケースは、あとで読む）
    const objectAliases = new Map<string, Map<string, ts.Expression>>()
    // `const A = R.<domain>`（領域の別名）。`A.<usecase>` の `<usecase>` は、定義に無ければ、ほかのユースケース
    const domainAliases = new Set<string>()
    // このファイルで宣言した変数の名前（領域の別名を除き、`X.<名前>` の `X` が、これなら、ユースケースは分からない）
    const localNames = new Set<string>()
    const keyAliases = new Map<string, { usecase: string; course: Course }>()
    // 名前が出ていれば、関数の中のほかに、たどる所（SPEC 4.3 節の「関数でない名前も、たどる」）
    // - 関数の名前から、その関数の引数の位置と、既定値の式（関数の中と同じく、名前だけで引き当てる）。
    //   その位置の引数を渡している呼び出しからは、たどらない
    const defaults = new Map<string, { index: number; init: ts.Node }[]>()
    // - 呼び出しの結果を入れた変数の名前から、その宣言の届く範囲と、引数に渡した関数とオブジェクト。
    //   `result` のような、よくある名前が、ほかの処理の中の、別の変数に当たらないよう、範囲の中の名前だけを引き当てる
    const callResults = new Map<string, { scope: ts.Node; nodes: readonly ts.Node[] }[]>()
    const addFunction = (
      name: string,
      body: ts.Node,
      parameters: readonly ts.ParameterDeclaration[]
    ): void => {
      functions.set(name, [...(functions.get(name) ?? []), body])
      // `this` の型を書く引数（`function f(this: T, …)`）は、呼び出しの引数に数えない
      const inits = parameters
        .filter((p) => !(ts.isIdentifier(p.name) && p.name.text === "this"))
        .flatMap((p, index) => (p.initializer ? [{ index, init: p.initializer }] : []))
      if (inits.length > 0) defaults.set(name, [...(defaults.get(name) ?? []), ...inits])
    }
    /** 名前（値として使われている所）が指す、呼び出しの結果の変数の、たどる所。届く範囲の、最も内側の宣言だけ */
    const callResultOf = (id: ts.Identifier): readonly ts.Node[] => {
      let best: { scope: ts.Node; nodes: readonly ts.Node[] } | null = null
      for (const c of callResults.get(id.text) ?? []) {
        if (id.pos < c.scope.pos || id.end > c.scope.end) continue
        if (best === null || c.scope.pos >= best.scope.pos) best = c
      }
      return best?.nodes ?? []
    }
    /** オブジェクトの別名のプロパティの値から、ユースケースの名前（`R.<domain>.<usecase>` か、ユースケースの別名） */
    const usecaseOfValue = (expr: ts.Expression): string | null => {
      const e = unwrap(expr)
      if (
        ts.isPropertyAccessExpression(e) &&
        e.name.text !== "keys" &&
        ts.isPropertyAccessExpression(unwrap(e.expression))
      ) {
        return e.name.text
      }
      if (ts.isIdentifier(e)) return usecaseAliases.get(e.text) ?? null
      return null
    }
    const usecaseOf = (expr: ts.Expression): string | null => {
      const e = unwrap(expr)
      if (ts.isPropertyAccessExpression(e)) return e.name.text
      if (ts.isIdentifier(e)) return usecaseAliases.get(e.text) ?? null
      return null
    }
    const collectNames = (node: ts.Node): void => {
      if (ts.isFunctionDeclaration(node) && node.name && node.body) {
        addFunction(node.name.text, node.body, node.parameters)
      } else if (ts.isVariableDeclaration(node) && node.initializer) {
        const init = unwrap(node.initializer)
        if (ts.isIdentifier(node.name)) {
          const name = node.name.text
          localNames.add(name)
          if (ts.isArrowFunction(init) || ts.isFunctionExpression(init)) {
            addFunction(name, init.body, init.parameters)
          } else if (ts.isCallExpression(init)) {
            // `const h = create(backend, { goalsByStatus: { 401: (scenario) => … } })`: 引数に渡した関数と
            // オブジェクトの中（渡した設定の中の関数は、その変数を使う処理の中で、呼ばれうる）。ほかの引数は、見ない
            const nodes = init.arguments.filter((a) => {
              const u = unwrap(a)
              return (
                ts.isArrowFunction(u) ||
                ts.isFunctionExpression(u) ||
                ts.isObjectLiteralExpression(u)
              )
            })
            if (nodes.length > 0) {
              const scope = declarationScope(node)
              callResults.set(name, [...(callResults.get(name) ?? []), { scope, nodes }])
            }
          } else if (
            ts.isPropertyAccessExpression(init) &&
            init.name.text !== "keys" &&
            ts.isPropertyAccessExpression(unwrap(init.expression))
          ) {
            // `const S = R.<domain>.<usecase>`
            usecaseAliases.set(name, init.name.text)
          } else if (
            ts.isPropertyAccessExpression(init) &&
            ts.isIdentifier(unwrap(init.expression))
          ) {
            // `const A = R.<domain>`
            domainAliases.add(name)
          } else if (ts.isObjectLiteralExpression(init)) {
            // `const G = { personal: R.x.y, project: S }`。同じ名前が 2 度あれば、プロパティを足し合わせる
            const props = objectAliases.get(name) ?? new Map<string, ts.Expression>()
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
            objectAliases.set(name, props)
          }
        } else {
          for (const el of bindingNames(node.name)) localNames.add(el)
        }
      } else if (ts.isParameter(node)) {
        for (const el of bindingNames(node.name)) localNames.add(el)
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
    // 処理として読めた、鍵のある項目（`[B.X]: …` の全体）
    const handlerNodes = new Set<ts.Node>()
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
            handlerNodes.add(node)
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
                readCalls.add(node)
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
        // 関数の引数の既定値（その位置の引数を渡さない呼び出しと、名前だけが出ている所から）と、呼び出しの結果を
        // 入れた変数の、渡した関数とオブジェクトの中も、たどる。ほかの、関数でない名前は、たどらない。
        // 同じ所は、2 度たどらない（互いを指しても、止まる）。既定値は、引数ごとに、まだたどっていなければたどる
        if (ts.isIdentifier(node) && isValueReference(node)) {
          const call = callOf(node)
          for (const body of [
            ...(functions.get(node.text) ?? []),
            ...(defaults.get(node.text) ?? [])
              .filter((d) => call === null || !passes(call, d.index))
              .map((d) => d.init),
            ...callResultOf(node)
          ]) {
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
    /** 始める呼び出しの、1 つのシーン（`R.x.y.basics.X(…)`）を、事実に足す */
    const addTrigger = (node: ts.CallExpression, call: ts.CallExpression): void => {
      const scene = sceneCall(call)
      if (scene === null) {
        warnings.push(`${at(node)}: ${options.trigger} の引数から、ユースケースのシーンが読めない`)
        return
      }
      let owner = scene.owner
      if (owner === null && scene.weakOwner !== null) {
        // `X.<名前>.<コース>.<鍵>`。定義にある名前なら、そのユースケース。`X` が領域の別名か、このファイルの外の名前なら、
        // ほかのユースケース（黙って飛ばす）。このファイルの、ほかの変数なら、ユースケースが分からない（警告する）
        if (known.has(scene.weakOwner)) owner = scene.weakOwner
        else if (
          scene.base !== null &&
          localNames.has(scene.base) &&
          !domainAliases.has(scene.base)
        ) {
          warnings.push(
            `${at(node)}: ${options.trigger} の引数の、ユースケース（${scene.base}.${scene.weakOwner}）が分からない`
          )
          return
        } else return
      }
      if (owner === null) {
        warnings.push(`${at(node)}: ${options.trigger} の引数から、ユースケースが分からない`)
        return
      }
      if (!known.has(owner)) return
      const f = facts.get(owner)
      if (!hasScene(owner, scene.course, scene.key)) {
        warnings.push(
          `${at(node)}: ${owner} の ${scene.course} に、シーン「${scene.key}」が無い（始める呼び出し）`
        )
        return
      }
      readCalls.add(call)
      if (!f) return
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
    /**
     * 同じファイルの関数が返す、シーンを作る呼び出し（return と、矢印の関数の式。条件式の枝。返す値が、また同じファイルの
     * 関数の呼び出しなら、その中も。SPEC 4.4 節）。中の関数（入れ子の関数）の return は、見ない
     */
    const returnedScenes = (name: string, visited: Set<string>): ts.CallExpression[] => {
      if (visited.has(name)) return []
      visited.add(name)
      const found: ts.CallExpression[] = []
      const take = (e: ts.Expression): void => {
        for (const u of branchesOf(e)) {
          if (!ts.isCallExpression(u)) continue
          if (sceneCall(u) !== null) found.push(u)
          else {
            const callee = unwrap(u.expression)
            if (ts.isIdentifier(callee) && functions.has(callee.text)) {
              found.push(...returnedScenes(callee.text, visited))
            }
          }
        }
      }
      const walk = (node: ts.Node): void => {
        if (ts.isReturnStatement(node)) {
          if (node.expression) take(node.expression)
          return
        }
        if (ts.isFunctionLike(node)) return
        ts.forEachChild(node, walk)
      }
      for (const body of functions.get(name) ?? []) {
        if (ts.isBlock(body)) ts.forEachChild(body, walk)
        else if (ts.isExpression(body)) take(body)
      }
      return found
    }
    const collectTriggers = (node: ts.Node): void => {
      if (ts.isCallExpression(node) && calleeName(node) === options.trigger) {
        const arg = node.arguments[0]
        // 引数が `a ? X(…) : Y(…)` なら、両方を読む
        const calls = arg === undefined ? [] : branchesOf(arg)
        if (calls.length === 0) {
          warnings.push(
            `${at(node)}: ${options.trigger} の引数から、ユースケースのシーンが読めない`
          )
        }
        for (const call of calls) {
          // 関数の引数を、そのまま渡すだけの中継（`const trigger = (usecase) => helpers.trigger(usecase)`、仕組みの側）は、
          // 飛ばす。中継を通した呼び出しは、その呼び出しの所で読む
          if (ts.isIdentifier(call) && isParameterName(call)) continue
          if (ts.isCallExpression(call) && sceneCall(call) === null) {
            const callee = unwrap(call.expression)
            if (ts.isIdentifier(callee) && functions.has(callee.text)) {
              // `trigger(sceneFor(…))`: 同じファイルの関数が返すシーンの、全部
              const scenes = returnedScenes(callee.text, new Set())
              if (scenes.length === 0) {
                warnings.push(
                  `${at(node)}: ${options.trigger} の引数から、ユースケースのシーンが読めない`
                )
              }
              for (const s of scenes) addTrigger(node, s)
              continue
            }
          }
          if (ts.isCallExpression(call)) addTrigger(node, call)
          else {
            warnings.push(
              `${at(node)}: ${options.trigger} の引数から、ユースケースのシーンが読めない`
            )
          }
        }
      }
      ts.forEachChild(node, collectTriggers)
    }
    collectTriggers(sourceFile)

    // 5. 読めなかった、シーンを作る式（SPEC 4.8 節）。線の先にも、操作の始まりにもならなかったもの
    // このファイルに処理の表（読めた処理か、鍵の別名）があるユースケース
    const tableUsecases = new Set<string>([
      ...handlers.map((h) => h.usecase),
      ...[...keyAliases.values()].map((a) => a.usecase)
    ])
    /**
     * 作っているユースケース。定義にあり、シーンがその定義にあるときだけ（ほかは null。黙って飛ばす）。
     * `scenario.basics.X(…)` のように、式からユースケースが分からないものは、このファイルに処理の表のある
     * ユースケースのうち、そのシーンを持つものが 1 つだけなら、それ（4.3 節の読み方で、処理の中の式を、
     * その処理のユースケースと見るのに合わせる）
     */
    const usecaseOfCall = (scene: NonNullable<ReturnType<typeof sceneCall>>): string | null => {
      const named =
        scene.owner ??
        (scene.weakOwner !== null && known.has(scene.weakOwner) ? scene.weakOwner : null)
      if (named !== null) return hasScene(named, scene.course, scene.key) ? named : null
      const candidates = [...tableUsecases].filter((u) => hasScene(u, scene.course, scene.key))
      return candidates.length === 1 ? (candidates[0] ?? null) : null
    }
    /** 読めなかった理由。囲む項目のうち、鍵が読めない処理を先に見る */
    const reasonOf = (call: ts.CallExpression, usecase: string): UnreadReason => {
      const keysOfUsecase = known.get(usecase)
      for (let n: ts.Node = call.parent; n !== sourceFile; n = n.parent) {
        if (!ts.isPropertyAssignment(n) && !ts.isMethodDeclaration(n)) continue
        // 鍵の中の式は、処理の中ではない
        if (call.pos < n.name.end) continue
        if (handlerNodes.has(n)) break
        // 計算する鍵（`["X"]`、`[S.keys.basics.X]`、定義に無い鍵）は、読めなかった鍵
        if (ts.isComputedPropertyName(n.name)) return "unreadable-key"
        // 文字で直に書いた鍵（`X: …`、`"X": …`）が、そのユースケースのシーンの鍵
        const text = ts.isIdentifier(n.name) || ts.isStringLiteral(n.name) ? n.name.text : null
        if (text !== null && COURSES.some((c) => keysOfUsecase?.get(c)?.has(text) ?? false)) {
          return "unreadable-key"
        }
      }
      return tableUsecases.has(usecase) ? "unreached" : "no-table"
    }
    const collectUnread = (node: ts.Node): void => {
      if (ts.isCallExpression(node) && !readCalls.has(node)) {
        const scene = sceneCall(node)
        const usecase = scene === null ? null : usecaseOfCall(scene)
        if (scene !== null && usecase !== null) {
          const { line } = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile))
          const entry: UnreadSceneCall = {
            file,
            line: line + 1,
            usecase,
            course: scene.course,
            scene: scene.key,
            reason: reasonOf(node, usecase)
          }
          if (withFrom.has(`${usecase}\0${scene.course}\0${scene.key}`)) excused.push(entry)
          else pending.push(entry)
        }
      }
      ts.forEachChild(node, collectUnread)
    }
    collectUnread(sourceFile)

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
      /** `X.<名前>.<コース>.<鍵>` の `X`（それ以外の形は null） */
      base: string | null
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
      let base: string | null = null
      if (ts.isPropertyAccessExpression(obj)) {
        const inner = unwrap(obj.expression)
        if (ts.isPropertyAccessExpression(inner)) {
          owner = obj.name.text
        } else if (ts.isIdentifier(inner)) {
          base = inner.text
          const props = objectAliases.get(inner.text)
          // `G.personal` の `G` が、オブジェクトの値の別名なら、そのプロパティの値（`R.x.y` か、ユースケースの別名）
          const value = props?.get(obj.name.text)
          if (value !== undefined) owner = usecaseOfValue(value)
          else if (props === undefined) weakOwner = obj.name.text
        }
      } else if (ts.isIdentifier(obj)) {
        owner = usecaseAliases.get(obj.text) ?? null
      }
      return { owner, weakOwner, base, course: courseExpr.name.text, key: callee.name.text }
    }
  }

  // 作るシーンに、コードから読めた、入る線が、もうあれば、言わない（SPEC 4.8 節）。
  // 基本コースの並びの順の線と、`@from` の線は、ここの transitions に無いので、数えない
  const unread: UnreadSceneCall[] = []
  const linked: UnreadSceneCall[] = []
  for (const entry of pending) {
    const reached = facts.get(entry.usecase)?.transitions.some((t) => t.to === entry.scene) ?? false
    if (reached) linked.push(entry)
    else unread.push(entry)
  }

  const result = new Map<string, UsecaseFacts>()
  for (const [name, f] of facts) result.set(name, { ...f, entities: [] })
  return { facts: result, warnings, unread, excused, linked }
}

/** `a ? X : Y` の枝を、外して並べる */
function branchesOf(e: ts.Expression): ts.Expression[] {
  const u = unwrap(e)
  if (ts.isConditionalExpression(u)) return [...branchesOf(u.whenTrue), ...branchesOf(u.whenFalse)]
  return [u]
}

/**
 * 変数の宣言が届く範囲（囲む、最も内側のブロック、関数、ファイルなど）。`var` も、同じに見る（関数の中の、
 * ブロックをまたいで使う形は、たどれない）
 */
function declarationScope(decl: ts.VariableDeclaration): ts.Node {
  for (let n: ts.Node = decl.parent; ; n = n.parent) {
    if (
      ts.isBlock(n) ||
      ts.isSourceFile(n) ||
      ts.isModuleBlock(n) ||
      ts.isCaseBlock(n) ||
      ts.isForStatement(n) ||
      ts.isForInStatement(n) ||
      ts.isForOfStatement(n) ||
      ts.isFunctionLike(n)
    ) {
      return n
    }
  }
}

/**
 * 名前を、呼ぶ関数として出している呼び出し（`f(…)`、`(f as T)(…)`）。名前だけが出ている所（処理の値そのもの、
 * 引数として渡す、など）は null
 */
function callOf(id: ts.Identifier): ts.CallExpression | null {
  let n: ts.Node = id
  while (
    ts.isParenthesizedExpression(n.parent) ||
    ts.isAsExpression(n.parent) ||
    ts.isSatisfiesExpression(n.parent) ||
    ts.isNonNullExpression(n.parent)
  ) {
    n = n.parent
  }
  return ts.isCallExpression(n.parent) && n.parent.expression === n ? n.parent : null
}

/**
 * 呼び出しが、その位置（0 から数える）の引数を渡しているか（SPEC 4.3 節）。`undefined` と書いた引数は、渡していない。
 * 引数を広げて渡す形（`f(...args)`）があれば、どの位置も、渡していないと見る（既定値が使われうる）
 */
function passes(call: ts.CallExpression, index: number): boolean {
  if (call.arguments.some(ts.isSpreadElement)) return false
  const arg = call.arguments[index]
  if (arg === undefined) return false
  const u = unwrap(arg)
  return !(ts.isIdentifier(u) && u.text === "undefined")
}

/** 名前が、囲む関数の引数の名前か */
function isParameterName(id: ts.Identifier): boolean {
  for (let n: ts.Node | undefined = id.parent; n !== undefined; n = n.parent) {
    if (ts.isFunctionLike(n) && n.parameters.some((p) => bindingNames(p.name).includes(id.text))) {
      return true
    }
  }
  return false
}

/** 宣言する名前（`{ a, b: [c] }` の分解を含む） */
function bindingNames(name: ts.BindingName): string[] {
  if (ts.isIdentifier(name)) return [name.text]
  return name.elements.flatMap((el) => (ts.isOmittedExpression(el) ? [] : bindingNames(el.name)))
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
