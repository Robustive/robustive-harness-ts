/**
 * 雛形の読み込みの道（SPEC 8.6 節。設定の `code.imports`）。別名（`@domain/…`）のまま出すか、出すファイルの置き場からの
 * 相対の道（`./`／`../`）に直すかを決める。文の処理だけ（`node:path` を使わない。区切りは `/`）
 */

/** 読み込みの書き方（設定の `code.imports`）。既定は相対の道 */
export type ImportStyle = "relative" | "alias"

/** 読み込みの書き方の、知っている値（設定の確かめに使う） */
export const IMPORT_STYLES: readonly ImportStyle[] = ["relative", "alias"]

/** 既定の読み込みの書き方 */
export const DEFAULT_IMPORT_STYLE: ImportStyle = "relative"

/**
 * 別名の根と、その既定の置き場（設定のファイルのあるフォルダから見た道）。prototype-boilerplate の作り。
 * 今は、設定で変えられない（固定の既定）
 */
export const ALIAS_ROOTS: Readonly<Record<string, string>> = {
  "@domain": "src/domain",
  "@shared": "src/implementation/shared",
  "@frontend-shared": "src/implementation/frontend-shared",
  "@backend": "src/implementation/backend"
}

/**
 * 道を、`/` 区切りにし、`.` と `..` を畳む（`\` も区切りと見る）。頭の `/`（絶対の道）は残す。根より上へ出る `..` は、
 * 相対の道なら頭に残し、絶対の道なら捨てる。空になれば `.`
 */
export function normalizePath(path: string): string {
  const absolute = /^[\\/]/.test(path)
  const out: string[] = []
  for (const part of path.split(/[\\/]+/)) {
    if (part === "" || part === ".") continue
    if (part === "..") {
      if (out.length > 0 && out[out.length - 1] !== "..") out.pop()
      else if (!absolute) out.push("..")
      continue
    }
    out.push(part)
  }
  const joined = out.join("/")
  if (absolute) return `/${joined}`
  return joined === "" ? "." : joined
}

/**
 * from のファイルから、to（読み込む先。拡張子を除いたファイルか、フォルダ）への、相対の読み込みの道。`./` か `../` で
 * 始め、区切りは `/`。2 つの道は、同じ根から見たもの（どちらも絶対の道か、どちらも同じフォルダから見た相対の道）
 */
export function relativeImport(fromFile: string, to: string): string {
  const fromParts = normalizePath(fromFile).split("/")
  fromParts.pop()
  const toParts = normalizePath(to).split("/")
  // 頭の `/`（絶対の道）は、空の要素になる。どちらも同じなので、そのまま比べてよい
  const fromDir = fromParts.filter((p, i) => p !== "." || i > 0)
  const target = toParts.filter((p, i) => p !== "." || i > 0)
  let common = 0
  while (common < fromDir.length && common < target.length && fromDir[common] === target[common]) {
    common++
  }
  const ups = fromDir.length - common
  const rest = target.slice(common)
  const head = ups === 0 ? ["."] : Array.from({ length: ups }, () => "..")
  return [...head, ...rest].join("/")
}

/** 雛形 1 つの、読み込みの道の材料（SPEC 8.6 節） */
export interface ScaffoldImports {
  readonly style: ImportStyle
  /** 別名の根（`@domain` など）の、実際の道。出すファイルの道と、同じ根から見たもの */
  readonly roots: Readonly<Record<string, string>>
  /**
   * 別名ごとの、実際の道（拡張子を除いたもの）。根より先に引く（定義のファイルは、設定の usecases から、behavior は、
   * 設定の code の置き場から）
   */
  readonly exact: Readonly<Record<string, string>>
  /** 出すファイルの道（種類ごと。ScaffoldKind の名前） */
  readonly files: Readonly<Record<string, string>>
}

/**
 * 読み込みの道を決める。imports が無いか、別名の形なら、別名のまま。相対の道の形なら、別名を実際の道に直し（exact、
 * なければ根）、kind のファイルの置き場からの相対の道にする。直せない別名と、置き場の無い kind は、別名のまま
 */
export function importSpecifier(
  alias: string,
  kind: string,
  imports: ScaffoldImports | undefined
): string {
  if (imports === undefined || imports.style === "alias") return alias
  const from = imports.files[kind]
  if (from === undefined) return alias
  const exact = imports.exact[alias]
  if (exact !== undefined) return relativeImport(from, exact)
  const slash = alias.indexOf("/")
  const root = imports.roots[slash < 0 ? alias : alias.slice(0, slash)]
  if (root === undefined) return alias
  return relativeImport(from, slash < 0 ? root : `${root}/${alias.slice(slash + 1)}`)
}
