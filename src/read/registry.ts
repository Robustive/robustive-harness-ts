import ts from "typescript"
import type { AuthorizationTable, AuthorizationObject } from "../core/registry.js"
import { readSourceText } from "./source.js"

/**
 * 登録の表（SPEC 8.8 節。docs/specifications/registration-tables.md）のために、プロダクトのコードを読む所。
 * 定義のファイルの `Scenario` を継ぐクラス、choreography の作り手の引数の数、権限の表の構文木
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

/** 鍵の名前（名前、文字、数）。計算した鍵は null */
function keyOf(name: ts.PropertyName): string | null {
  if (ts.isIdentifier(name) || ts.isStringLiteral(name) || ts.isNumericLiteral(name)) {
    return name.text
  }
  if (ts.isNoSubstitutionTemplateLiteral(name)) return name.text
  return null
}

/** `export const <名前> = { … }`（宣言の初めの値。as const、satisfies は外す）。無ければ undefined */
function initializerOf(source: ts.SourceFile, name: string): ts.Expression | null | undefined {
  for (const statement of source.statements) {
    if (!ts.isVariableStatement(statement)) continue
    for (const declaration of statement.declarationList.declarations) {
      if (!ts.isIdentifier(declaration.name) || declaration.name.text !== name) continue
      return declaration.initializer === undefined ? null : unwrap(declaration.initializer)
    }
  }
  return undefined
}

/** 物の書き方の、鍵と位置。広げる書き方や計算した鍵があれば、problem に理由 */
function objectOf(
  source: ts.SourceFile,
  literal: ts.ObjectLiteralExpression,
  label: string
): { object: AuthorizationObject; problem: string | null } {
  const keys: string[] = []
  let problem: string | null = null
  for (const property of literal.properties) {
    if (ts.isSpreadAssignment(property)) {
      problem ??= `${label} に、広げる書き方（...）がある`
      continue
    }
    const key = property.name === undefined ? null : keyOf(property.name)
    if (key === null) {
      problem ??= `${label} に、計算した鍵がある`
      continue
    }
    keys.push(key)
  }
  const last = literal.properties[literal.properties.length - 1]
  return {
    object: {
      keys,
      open: literal.getStart(source),
      close: literal.getEnd() - 1,
      lastEnd: last === undefined ? null : last.getEnd(),
      lastStart: last === undefined ? null : last.getStart(source),
      trailingComma: literal.properties.hasTrailingComma
    },
    problem
  }
}

/**
 * 権限の表のファイル（`ActorKind` と `USECASE_AUTHORIZATION`）を読む（registration-tables.md の 5 節）。差し込めない書き方
 * なら、problem に理由（読めた所までの行は、rows に入れる）
 */
export function readAuthorizationTable(path: string): AuthorizationTable {
  const { text } = readSourceText(path)
  const source = sourceOf(path)
  const problems: string[] = []
  const kinds: string[] = []
  const kindInit = initializerOf(source, "ActorKind")
  if (kindInit === undefined || kindInit === null || !ts.isObjectLiteralExpression(kindInit)) {
    problems.push("ActorKind が、物の書き方で無い")
  } else {
    const { object, problem } = objectOf(source, kindInit, "ActorKind")
    if (problem !== null) problems.push(problem)
    kinds.push(...object.keys)
  }
  const tableInit = initializerOf(source, "USECASE_AUTHORIZATION")
  if (tableInit === undefined || tableInit === null || !ts.isObjectLiteralExpression(tableInit)) {
    problems.push("USECASE_AUTHORIZATION が、物の書き方で無い")
    return { text, kinds, table: null, domains: [], problem: problems[0] ?? null }
  }
  const table = objectOf(source, tableInit, "USECASE_AUTHORIZATION")
  if (table.problem !== null) problems.push(table.problem)
  const domains: AuthorizationTable["domains"][number][] = []
  for (const property of tableInit.properties) {
    if (ts.isSpreadAssignment(property) || property.name === undefined) continue
    const name = keyOf(property.name)
    if (name === null) continue
    const value = ts.isPropertyAssignment(property) ? unwrap(property.initializer) : null
    if (value === null || !ts.isObjectLiteralExpression(value)) {
      problems.push(`ドメイン ${name} の値が、物の書き方で無い`)
      domains.push({ name, object: null })
      continue
    }
    const domain = objectOf(source, value, `ドメイン ${name}`)
    if (domain.problem !== null) problems.push(domain.problem)
    domains.push({ name, object: domain.object })
  }
  return { text, kinds, table: table.object, domains, problem: problems[0] ?? null }
}
