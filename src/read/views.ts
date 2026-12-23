import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import ts from "typescript"
import type { Project } from "./project.js"
import { fileStem, readSourceText } from "./source.js"

/** 操作を受けるバウンダリの 1 つ（SPEC 4.4 節）。key は `Boundaries` の鍵（記号の id に使う）。たどれなければ null */
export interface ScreenBoundary {
  readonly name: string
  readonly key: string | null
  /** `Boundaries` の鍵の並びでの順（一覧に書かれた順）。たどれなければ null */
  readonly order: number | null
}

/** 画面の一覧（`Views`）から読んだ、`Boundaries` の項目と、画面のファイルの対応 */
interface ViewEntry {
  readonly key: string
  readonly name: string
  /** 画面のファイル（絶対のパス） */
  readonly file: string
  /** `Boundaries` の鍵の並びでの順。`Boundaries` が分からなければ、一覧に書かれた順 */
  readonly order: number
}

export interface ViewsReader {
  /** 始める呼び出しのあるファイル（画面のファイル）の、操作を受けるバウンダリ。1 つ以上 */
  boundariesOf(file: string): readonly ScreenBoundary[]
  readonly warnings: readonly string[]
}

const compare = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0)

/** `(x)`、`x as T`、`x satisfies T` を外す */
function unwrap(node: ts.Expression): ts.Expression {
  let n = node
  while (ts.isParenthesizedExpression(n) || ts.isAsExpression(n) || ts.isSatisfiesExpression(n)) {
    n = n.expression
  }
  return n
}

/**
 * 画面の一覧を読み、始める呼び出しのあるファイルから、`Boundaries` の名前へたどる読み口を作る（SPEC 4.4 節）。
 * `--project` が無ければ、たどらない（ファイルの名前のまま）。import の逆向きのたどりは、`--source` のファイルの中だけ。
 */
export function readViews(
  sourceFiles: readonly string[],
  project: Project | null,
  viewsName: string
): ViewsReader {
  const warnings: string[] = []
  const fallback = (file: string): ScreenBoundary[] => [
    { name: fileStem(file), key: null, order: null }
  ]
  if (project === null) return { boundariesOf: fallback, warnings }

  const found = findViews(sourceFiles, project, viewsName, warnings)
  if (found === null) {
    warnings.push(
      `the screen list "${viewsName}" is not found in --source; boundaries that receive operations are named after their files`
    )
    return { boundariesOf: fallback, warnings }
  }
  const byFile = new Map<string, ViewEntry[]>()
  for (const e of found.entries) byFile.set(e.file, [...(byFile.get(e.file) ?? []), e])

  // import を逆にたどる表（読み込まれるファイルから、読み込むファイルへ）。要るときに 1 度だけ作る
  let importers: Map<string, string[]> | null = null
  const importersOf = (): Map<string, string[]> => {
    if (importers !== null) return importers
    const inSource = new Set(sourceFiles.map((f) => resolve(f)))
    const table = new Map<string, string[]>()
    for (const from of [...inSource].sort(compare)) {
      let text: string
      try {
        text = readSourceText(from).text
      } catch {
        continue
      }
      const info = ts.preProcessFile(text, true, true)
      for (const ref of info.importedFiles) {
        const to = project.resolveImport(ref.fileName, from)
        if (to === null || !inSource.has(to) || to === from) continue
        const list = table.get(to) ?? []
        if (!list.includes(from)) list.push(from)
        table.set(to, list)
      }
    }
    importers = table
    return table
  }

  const toBoundaries = (entries: readonly ViewEntry[]): ScreenBoundary[] => {
    const seen = new Set<string>()
    const out: ScreenBoundary[] = []
    for (const e of [...entries].sort((a, b) => compare(a.key, b.key))) {
      if (seen.has(e.key)) continue
      seen.add(e.key)
      out.push({ name: e.name, key: e.key, order: e.order })
    }
    return out
  }

  const memo = new Map<string, readonly ScreenBoundary[]>()
  return {
    warnings,
    boundariesOf(file) {
      const abs = resolve(file)
      const cached = memo.get(abs)
      if (cached) return cached
      let result: ScreenBoundary[]
      const own = byFile.get(abs)
      if (own) {
        // 2. 画面のファイル
        result = toBoundaries(own)
      } else {
        // 3. 部品のファイル: 読み込むファイルを、画面のファイルまで上る（画面のファイルより上へは行かない）
        const table = importersOf()
        const reached: ViewEntry[] = []
        const visited = new Set<string>([abs])
        let frontier = [abs]
        while (frontier.length > 0) {
          const next: string[] = []
          for (const f of frontier) {
            for (const up of table.get(f) ?? []) {
              if (visited.has(up)) continue
              visited.add(up)
              const views = byFile.get(up)
              if (views) reached.push(...views)
              else next.push(up)
            }
          }
          frontier = next.sort(compare)
        }
        // 全部の画面が使う枠は、ほかの画面にたどり着かないときだけ
        const inner = reached.filter((e) => !found.frames.has(e.key))
        const chosen = inner.length > 0 ? inner : reached
        // 4. どこにもたどり着かない: ファイルの名前
        result = chosen.length > 0 ? toBoundaries(chosen) : fallback(file)
      }
      memo.set(abs, result)
      return result
    }
  }
}

/** `--source` の中から、画面の一覧の宣言を探して読む。無ければ null */
function findViews(
  sourceFiles: readonly string[],
  project: Project,
  viewsName: string,
  warnings: string[]
): { entries: ViewEntry[]; frames: Set<string> } | null {
  const declared = new RegExp(`\\b(const|let|var)\\s+${viewsName.replace(/[$]/g, "\\$")}\\b`)
  for (const file of sourceFiles) {
    if (!/\.tsx?$/.test(file) || /\.d\.ts$/.test(file)) continue
    let text: string
    try {
      text = readFileSync(file, "utf8")
    } catch {
      continue
    }
    if (!declared.test(text)) continue
    const got = project.find(file)
    if (got === null) continue
    const { sourceFile, checker } = got
    let decl: ts.VariableDeclaration | null = null
    const visit = (node: ts.Node): void => {
      if (decl !== null) return
      if (
        ts.isVariableDeclaration(node) &&
        ts.isIdentifier(node.name) &&
        node.name.text === viewsName &&
        node.initializer
      ) {
        decl = node
        return
      }
      ts.forEachChild(node, visit)
    }
    visit(sourceFile)
    if (decl === null) continue
    const at = (node: ts.Node): string => {
      const { line } = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile))
      return `${file}:${line + 1}`
    }
    const entries = readEntries(
      (decl as ts.VariableDeclaration).initializer as ts.Expression,
      sourceFile,
      checker,
      project,
      at,
      warnings
    )
    const keys = new Set(entries.map((e) => e.key))
    const frames = new Set([...readFrames(sourceFile, viewsName)].filter((k) => keys.has(k)))
    return { entries, frames }
  }
  return null
}

/** 一覧の初めの値から、項目を読む（`defineViews(Boundaries, { … })`、`{ [PageId.X]: { … } }`、`[{ name: …, component }]`） */
function readEntries(
  init: ts.Expression,
  sourceFile: ts.SourceFile,
  checker: ts.TypeChecker,
  project: Project,
  at: (node: ts.Node) => string,
  warnings: string[]
): ViewEntry[] {
  const out: ViewEntry[] = []
  let table = unwrap(init)
  let boundaries: ts.Expression | null = null
  if (ts.isCallExpression(table)) {
    const args = table.arguments.map(unwrap)
    const last = args[args.length - 1]
    if (args.length >= 2) boundaries = args[0] ?? null
    if (last === undefined) return out
    table = last
  }
  /** `Boundaries` の項目の値（`Boundaries.SignIn`）の型から、`name` の文字 */
  const nameOfType = (type: ts.Type, node: ts.Node): string | null => {
    const prop = type.getProperty("name")
    if (!prop) return null
    const t = checker.getTypeOfSymbolAtLocation(prop, node)
    return t.isStringLiteral() ? t.value : null
  }
  /** `X.K.id`、`X.K`、`PageId.K`、`"K"` から、鍵と名前 */
  const keyOf = (expr: ts.Expression): { key: string; name: string | null } | null => {
    const e = unwrap(expr)
    if (ts.isPropertyAccessExpression(e) && e.name.text === "id") {
      const item = unwrap(e.expression)
      if (ts.isPropertyAccessExpression(item)) {
        return { key: item.name.text, name: nameOfType(checker.getTypeAtLocation(item), item) }
      }
    }
    if (ts.isStringLiteralLike(e)) return { key: e.text, name: null }
    const type = checker.getTypeAtLocation(e)
    if (type.isStringLiteral()) return { key: type.value, name: nameOfType(type, e) }
    const named = nameOfType(type, e)
    if (ts.isPropertyAccessExpression(e) && named !== null) return { key: e.name.text, name: named }
    return null
  }
  // `Boundaries` の鍵の並び（一覧に書かれた順。同じ操作を始める画面を、まとめるときの順）
  const boundaryKeys =
    boundaries === null
      ? []
      : checker.getPropertiesOfType(checker.getTypeAtLocation(boundaries)).map((p) => p.name)
  const nameFromBoundaries = (key: string, node: ts.Node): string | null => {
    if (boundaries === null) return null
    const prop = checker.getTypeAtLocation(boundaries).getProperty(key)
    if (!prop) return null
    return nameOfType(checker.getTypeOfSymbolAtLocation(prop, node), node)
  }
  const add = (
    key: string,
    name: string | null,
    value: ts.ObjectLiteralExpression,
    node: ts.Node
  ): void => {
    const component = propertyOf(value, "component")
    if (component === null) return
    const spec = componentSpec(component, sourceFile)
    const file = spec === null ? null : project.resolveImport(spec, sourceFile.fileName)
    if (file === null) {
      warnings.push(`${at(node)}: cannot read the screen file for "${key}" in the screen list`)
      return
    }
    const order = boundaryKeys.indexOf(key)
    out.push({
      key,
      name: name ?? nameFromBoundaries(key, node) ?? key,
      file,
      order: order >= 0 ? order : boundaryKeys.length + out.length
    })
  }

  if (ts.isObjectLiteralExpression(table)) {
    for (const p of table.properties) {
      if (!ts.isPropertyAssignment(p)) continue
      const value = unwrap(p.initializer)
      if (!ts.isObjectLiteralExpression(value)) continue
      let k: { key: string; name: string | null } | null = null
      if (ts.isIdentifier(p.name) || ts.isStringLiteralLike(p.name)) {
        k = { key: p.name.text, name: null }
      } else if (ts.isComputedPropertyName(p.name)) {
        k = keyOf(p.name.expression)
      }
      // 値の `name`（`Boundaries.X.id`）があれば、名前は、そちらから
      const inner = propertyOf(value, "name")
      const fromName = inner === null ? null : keyOf(inner)
      if (k === null) k = fromName
      if (k === null) continue
      add(k.key, k.name ?? fromName?.name ?? null, value, p)
    }
  } else if (ts.isArrayLiteralExpression(table)) {
    for (const el of table.elements) {
      const value = unwrap(el as ts.Expression)
      if (!ts.isObjectLiteralExpression(value)) continue
      const inner = propertyOf(value, "name")
      const k = inner === null ? null : keyOf(inner)
      if (k !== null) add(k.key, k.name, value, el)
    }
  }
  return out
}

function propertyOf(obj: ts.ObjectLiteralExpression, name: string): ts.Expression | null {
  for (const p of obj.properties) {
    if (ts.isPropertyAssignment(p) && ts.isIdentifier(p.name) && p.name.text === name) {
      return p.initializer
    }
    if (ts.isShorthandPropertyAssignment(p) && p.name.text === name) return p.name
  }
  return null
}

/** `component` の値から、import の指定（`SignIn` の import か、`() => import("…")`） */
function componentSpec(expr: ts.Expression, sourceFile: ts.SourceFile): string | null {
  const e = unwrap(expr)
  if (ts.isIdentifier(e)) {
    for (const st of sourceFile.statements) {
      if (!ts.isImportDeclaration(st) || !ts.isStringLiteral(st.moduleSpecifier)) continue
      const clause = st.importClause
      if (!clause) continue
      const named =
        clause.namedBindings && ts.isNamedImports(clause.namedBindings)
          ? clause.namedBindings.elements.map((x) => x.name.text)
          : []
      if (clause.name?.text === e.text || named.includes(e.text)) return st.moduleSpecifier.text
    }
    return null
  }
  let spec: string | null = null
  const visit = (node: ts.Node): void => {
    if (spec !== null) return
    if (
      ts.isCallExpression(node) &&
      node.expression.kind === ts.SyntaxKind.ImportKeyword &&
      node.arguments[0] &&
      ts.isStringLiteralLike(node.arguments[0])
    ) {
      spec = node.arguments[0].text
      return
    }
    ts.forEachChild(node, visit)
  }
  visit(e)
  return spec
}

/**
 * 全部の画面が使う枠（ほかの画面を子に持つ項目）の鍵。一覧と同じファイルの、`children` を持つ値
 * （`{ ...Views.Main, children: [Views.SignIn, …] }`、一覧の項目の `children`）を読む
 */
function readFrames(sourceFile: ts.SourceFile, viewsName: string): Set<string> {
  const frames = new Set<string>()
  const viewKey = (e: ts.Expression): string | null => {
    const u = unwrap(e)
    if (ts.isPropertyAccessExpression(u) && ts.isIdentifier(u.expression)) {
      if (u.expression.text === viewsName) return u.name.text
    }
    return null
  }
  const visit = (node: ts.Node): void => {
    if (ts.isObjectLiteralExpression(node)) {
      const children = propertyOf(node, "children")
      const list = children === null ? null : unwrap(children)
      if (list && ts.isArrayLiteralExpression(list) && list.elements.length > 0) {
        for (const p of node.properties) {
          if (ts.isSpreadAssignment(p)) {
            const k = viewKey(p.expression)
            if (k !== null) frames.add(k)
          }
        }
        // 一覧の中の項目（`Main: { …, children: […] }`）
        const parent = node.parent
        if (
          ts.isPropertyAssignment(parent) &&
          (ts.isIdentifier(parent.name) || ts.isStringLiteralLike(parent.name))
        ) {
          frames.add(parent.name.text)
        }
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(sourceFile)
  return frames
}
