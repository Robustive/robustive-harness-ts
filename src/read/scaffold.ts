import ts from "typescript"
import { COURSES, type Course } from "../core/model.js"
import { NOT_IMPLEMENTED, type NotImplementedMark } from "../core/scaffold.js"
import { readSourceText } from "./source.js"

const isCourse = (name: string): name is Course => (COURSES as readonly string[]).includes(name)

/** `(x)`、`x as T`、`x satisfies T`、`x!` を外す */
function unwrap(node: ts.Expression): ts.Expression {
  let n = node
  while (
    ts.isParenthesizedExpression(n) ||
    ts.isAsExpression(n) ||
    ts.isSatisfiesExpression(n) ||
    ts.isNonNullExpression(n)
  ) {
    n = n.expression
  }
  return n
}

function sourceOf(path: string): ts.SourceFile {
  const { text, kind } = readSourceText(path)
  return ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, kind)
}

/**
 * もうあるファイルの中の、そのユースケースの鍵（`<コース>/<鍵>`）を読む（SPEC 8.6 節。scaffold-typescript.md の 6 節）。
 * 読み方は、図の読み手（SPEC 4.3 節）と同じ: `const { basics: B } = R.<d>.<u>.keys`（`const S = R.<d>.<u>` の別名を
 * 通したものも）で取り出した別名の、`[B.X]` と `[B["X"]]`。
 * 鍵が読めない書き方のファイル（そのユースケースの鍵の別名が無い。シーンの鍵を、文字で直に書いている）は、null
 */
export function readHandlerKeys(
  path: string,
  usecase: string,
  sceneKeys: ReadonlySet<string>
): Set<string> | null {
  const source = sourceOf(path)
  const usecaseAliases = new Map<string, string>()
  const collectUsecases = (node: ts.Node): void => {
    if (ts.isVariableDeclaration(node) && node.initializer && ts.isIdentifier(node.name)) {
      const init = unwrap(node.initializer)
      if (
        ts.isPropertyAccessExpression(init) &&
        init.name.text !== "keys" &&
        ts.isPropertyAccessExpression(unwrap(init.expression))
      ) {
        usecaseAliases.set(node.name.text, init.name.text)
      }
    }
    ts.forEachChild(node, collectUsecases)
  }
  collectUsecases(source)
  const usecaseOf = (expr: ts.Expression): string | null => {
    const e = unwrap(expr)
    if (ts.isPropertyAccessExpression(e)) return e.name.text
    if (ts.isIdentifier(e)) return usecaseAliases.get(e.text) ?? null
    return null
  }
  const keyAliases = new Map<string, Course>()
  const collectKeys = (node: ts.Node): void => {
    if (
      ts.isVariableDeclaration(node) &&
      node.initializer &&
      ts.isObjectBindingPattern(node.name)
    ) {
      const init = unwrap(node.initializer)
      if (
        ts.isPropertyAccessExpression(init) &&
        init.name.text === "keys" &&
        usecaseOf(init.expression) === usecase
      ) {
        for (const el of node.name.elements) {
          if (!ts.isIdentifier(el.name)) continue
          const prop =
            el.propertyName && ts.isIdentifier(el.propertyName)
              ? el.propertyName.text
              : el.name.text
          if (isCourse(prop)) keyAliases.set(el.name.text, prop)
        }
      }
    }
    ts.forEachChild(node, collectKeys)
  }
  collectKeys(source)

  const found = new Set<string>()
  let literalKey = false
  const collectHandlers = (node: ts.Node): void => {
    if (ts.isPropertyAssignment(node) || ts.isMethodDeclaration(node)) {
      const name = node.name
      if (ts.isComputedPropertyName(name)) {
        const keyExpr = unwrap(name.expression)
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
        } else if (ts.isStringLiteralLike(keyExpr) && sceneKeys.has(keyExpr.text)) {
          literalKey = true
        }
        const course = alias === null ? undefined : keyAliases.get(alias)
        if (course !== undefined && key !== null) found.add(`${course}/${key}`)
      } else if ((ts.isIdentifier(name) || ts.isStringLiteral(name)) && sceneKeys.has(name.text)) {
        literalKey = true
      }
    }
    ts.forEachChild(node, collectHandlers)
  }
  collectHandlers(source)
  if (keyAliases.size === 0 || literalKey) return null
  return found
}

/**
 * ファイルの中の「まだ書いていない」の印（SPEC 8.4 節。scaffold-typescript.md の 7 節）:
 * `throw new Error("NotImplementedYet: …")`。引数は、文字のリテラル 1 つ（埋め込みの無いテンプレートの文字も読む）。
 * 名前が定義に合うかは、見ない（pendingMarks が見る）。並びは、ファイルの順、行の順
 */
export function readNotImplementedMarks(files: readonly string[]): NotImplementedMark[] {
  const marks: NotImplementedMark[] = []
  for (const file of files) {
    const source = sourceOf(file)
    const walk = (node: ts.Node): void => {
      if (ts.isThrowStatement(node)) {
        const e = unwrap(node.expression)
        const arg = ts.isNewExpression(e) ? e.arguments?.[0] : undefined
        if (
          ts.isNewExpression(e) &&
          ts.isIdentifier(e.expression) &&
          e.expression.text === "Error" &&
          e.arguments?.length === 1 &&
          arg !== undefined &&
          (ts.isStringLiteral(arg) || ts.isNoSubstitutionTemplateLiteral(arg)) &&
          arg.text.startsWith(`${NOT_IMPLEMENTED}: `)
        ) {
          const { line } = source.getLineAndCharacterOfPosition(node.getStart(source))
          marks.push({ file, line: line + 1, text: arg.text })
        }
      }
      ts.forEachChild(node, walk)
    }
    walk(source)
  }
  return marks
}
