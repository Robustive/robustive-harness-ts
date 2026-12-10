import { readdirSync, readFileSync, statSync } from "node:fs"
import { basename, extname, join } from "node:path"
import ts from "typescript"

/** 読むファイルの拡張子（SPEC 8 節の `--source`） */
const EXTENSIONS = [".ts", ".tsx", ".vue"]
/** 下へ降りないフォルダ */
const SKIP_DIRS = new Set(["node_modules", "dist"])

/** 読まないファイル: 型の宣言、試験 */
function isSkippedFile(name: string): boolean {
  return name.endsWith(".d.ts") || /\.(spec|test)\.[^.]+$/.test(name)
}

function isSourceFile(name: string): boolean {
  return EXTENSIONS.includes(extname(name)) && !isSkippedFile(name)
}

/**
 * `--source` に渡されたフォルダかファイルから、読むファイルを集める。
 * 並びは、パスの文字の順（UTF-16 の符号の順。環境に寄らない）。重なりは除く。
 * 直に渡されたファイルは、拡張子が合えば、試験のファイルでも読む（渡した人の意図を優先する）。
 */
export function collectSourceFiles(paths: readonly string[]): string[] {
  const found: string[] = []
  const walk = (dir: string): void => {
    const entries = readdirSync(dir, { withFileTypes: true })
      .map((e) => ({ name: e.name, dir: e.isDirectory(), file: e.isFile() }))
      .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
    for (const e of entries) {
      const path = join(dir, e.name)
      if (e.dir) {
        if (!SKIP_DIRS.has(e.name) && !e.name.startsWith(".")) walk(path)
      } else if (e.file && isSourceFile(e.name)) {
        found.push(path)
      }
    }
  }
  for (const p of paths) {
    if (statSync(p).isDirectory()) walk(p)
    else if (EXTENSIONS.includes(extname(p))) found.push(p)
  }
  return [...new Set(found)].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
}

export interface SourceText {
  /** TypeScript として読む文。`.vue` は `<script>` の外を空白にしたもの（行の番号が、元のファイルと合う） */
  readonly text: string
  readonly kind: ts.ScriptKind
}

/**
 * `.vue` の `<script …>` から `</script>` までだけを残し、ほかを空白にする（改行は残す）。
 * Vue のコンパイラは使わない。`lang="tsx"` か `lang="jsx"` があれば TSX として読む。
 */
export function vueScript(text: string): SourceText {
  const out = text.replace(/[^\n]/g, " ").split("")
  let tsx = false
  for (const m of text.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/g)) {
    const attrs = m[1] ?? ""
    const body = m[2] ?? ""
    if (/\blang\s*=\s*["']?(tsx|jsx)\b/.test(attrs)) tsx = true
    const start = (m.index ?? 0) + m[0].indexOf(">") + 1
    for (let i = 0; i < body.length; i++) out[start + i] = body[i] ?? " "
  }
  return { text: out.join(""), kind: tsx ? ts.ScriptKind.TSX : ts.ScriptKind.TS }
}

export function readSourceText(path: string): SourceText {
  const text = readFileSync(path, "utf8")
  const ext = extname(path)
  if (ext === ".vue") return vueScript(text)
  return { text, kind: ext === ".tsx" ? ts.ScriptKind.TSX : ts.ScriptKind.TS }
}

/** バウンダリの名前にする、ファイルの名前（拡張子を除く。SPEC 4.4 節） */
export function fileStem(path: string): string {
  return basename(path, extname(path))
}
