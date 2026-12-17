import ts from "typescript"
import type { ArrayElement } from "../core/behaviorSpec.js"
import { COURSES, type Course } from "../core/model.js"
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

/** シーンの名前（`…keys.<コース>.<シーン>` か `…keys.<コース>["<シーン>"]` の終わり） */
function keysElement(e: ts.Expression): ArrayElement | null {
  let key: string
  let rest: ts.Expression
  if (ts.isPropertyAccessExpression(e)) {
    key = e.name.text
    rest = unwrap(e.expression)
  } else if (ts.isElementAccessExpression(e) && ts.isStringLiteralLike(e.argumentExpression)) {
    key = e.argumentExpression.text
    rest = unwrap(e.expression)
  } else {
    return null
  }
  if (!ts.isPropertyAccessExpression(rest) || !isCourse(rest.name.text)) return null
  const keys = unwrap(rest.expression)
  const keysName = ts.isPropertyAccessExpression(keys)
    ? keys.name.text
    : ts.isIdentifier(keys)
      ? keys.text
      : null
  if (keysName !== "keys") return null
  return { course: rest.name.text, key }
}

/**
 * 骨組みのファイルの中の、配列の書き方（`[…]`。behavior-spec.md の 4 節）。要素が全部、`keys` からの取り出しか、
 * シーンの名前の文字（埋め込みの無いテンプレートの文字も）のもの。ほかの式の入った配列と、空の配列は、含めない。
 * 別に、終わりの要素だけが置き物の配列（骨組みの基本コースのまま）の、置き物の前までを返す。並びは、ファイルの順
 */
export function readSpecArrays(path: string): {
  /** 要素が全部、keys の取り出しかシーンの名前の文字の配列 */
  readonly arrays: ArrayElement[][]
  /** 終わりの要素だけが置き物（`todo(…)` の呼び出し）の配列の、置き物の前までの要素 */
  readonly placeholders: ArrayElement[][]
} {
  const { text, kind } = readSourceText(path)
  const source = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, kind)
  const arrays: ArrayElement[][] = []
  const placeholders: ArrayElement[][] = []
  const walk = (node: ts.Node): void => {
    if (ts.isArrayLiteralExpression(node) && node.elements.length > 0) {
      const elements: ArrayElement[] = []
      for (const raw of node.elements) {
        const e = ts.isSpreadElement(raw) ? null : unwrap(raw)
        const element =
          e === null
            ? null
            : ts.isStringLiteral(e) || ts.isNoSubstitutionTemplateLiteral(e)
              ? { course: null, key: e.text }
              : keysElement(e)
        if (element === null) break
        elements.push(element)
      }
      if (elements.length === node.elements.length) arrays.push(elements)
      else if (
        elements.length === node.elements.length - 1 &&
        isPlaceholder(node.elements[elements.length] as ts.Expression)
      ) {
        placeholders.push(elements)
      }
    }
    ts.forEachChild(node, walk)
  }
  walk(source)
  return { arrays, placeholders }
}

/** 置き物（`todo(…)` の呼び出し） */
function isPlaceholder(node: ts.Expression): boolean {
  const e = unwrap(node)
  return ts.isCallExpression(e) && ts.isIdentifier(e.expression) && e.expression.text === "todo"
}
