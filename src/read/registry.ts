import ts from "typescript"
import { readSourceText } from "./source.js"

/**
 * 登録の表（SPEC 8.8 節。docs/specifications/registration-tables.md）のために、プロダクトのコードを読む所。
 * 定義のファイルの `Scenario` を継ぐクラスと、choreography の作り手の引数の数
 */

function sourceOf(path: string): ts.SourceFile {
  const { text, kind } = readSourceText(path)
  return ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, kind)
}

const isExported = (node: ts.Node): boolean =>
  ts.canHaveModifiers(node) &&
  (ts.getModifiers(node) ?? []).some((m) => m.kind === ts.SyntaxKind.ExportKeyword)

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

/**
 * 定義のファイルが書き出す、`Scenario` を継ぐクラスの名前（registration-tables.md の 2 節）。`export class X extends
 * Scenario<…>`（`extends` の式が、名前 `Scenario`）。並びは、ファイルの順
 */
export function readScenarioClasses(path: string): string[] {
  const source = sourceOf(path)
  const names: string[] = []
  for (const statement of source.statements) {
    if (!ts.isClassDeclaration(statement) || !isExported(statement) || !statement.name) continue
    const extended = (statement.heritageClauses ?? [])
      .filter((h) => h.token === ts.SyntaxKind.ExtendsKeyword)
      .flatMap((h) => h.types)
    if (extended.some((t) => ts.isIdentifier(t.expression) && t.expression.text === "Scenario")) {
      names.push(statement.name.text)
    }
  }
  return names
}

/**
 * choreography のファイルの、その名前の、書き出した関数の引数の数（registration-tables.md の 3 節）。
 * `export function <名前>(…)` か、`export const <名前> = (…) => …`（関数の式も）。見つからなければ null
 */
export function readExportedArity(path: string, name: string): number | null {
  const source = sourceOf(path)
  for (const statement of source.statements) {
    if (
      ts.isFunctionDeclaration(statement) &&
      isExported(statement) &&
      statement.name?.text === name &&
      statement.body !== undefined
    ) {
      return statement.parameters.length
    }
    if (ts.isVariableStatement(statement) && isExported(statement)) {
      for (const declaration of statement.declarationList.declarations) {
        if (!ts.isIdentifier(declaration.name) || declaration.name.text !== name) continue
        if (declaration.initializer === undefined) return null
        const init = unwrap(declaration.initializer)
        if (ts.isArrowFunction(init) || ts.isFunctionExpression(init)) {
          return init.parameters.length
        }
        return null
      }
    }
  }
  return null
}
