/**
 * 規約の写しの文を作る（SPEC 8.3 節）。ファイルは読まない・書かない（純粋な関数）
 */

/** 写しのファイルの名前（TypeScript の規約） */
export const RULES_FILE = "robustive-d-typescript.md"

/** 写し先の既定のフォルダ（設定のファイルのあるフォルダ、か、流したフォルダから見た道） */
export const DEFAULT_RULES_OUT = ".claude/rules"

/** 写しの元（パッケージの名前と版、規約の文） */
export interface RulesSource {
  readonly name: string
  readonly version: string
  readonly text: string
}

/** YAML の二重引用符の中に置く文字（`\` と `"` をエスケープする） */
const quoted = (path: string): string => `"${path.replace(/[\\"]/g, (c) => `\\${c}`)}"`

/**
 * 写しの文。頭に `paths:` の前書き（渡して、空でないときだけ）、次に生成物であることを言うコメント 1 行、
 * そのあとに、規約の文をそのまま。時刻は入れない（D-5）
 */
export function rulesCopy(source: RulesSource, paths?: readonly string[]): string {
  const head: string[] = []
  if (paths !== undefined && paths.length > 0) {
    head.push("---", "paths:", ...paths.map((p) => `  - ${quoted(p)}`), "---", "")
  }
  head.push(
    `<!-- ${source.name} ${source.version} の規約の写し（生成物）。手で直さない。直すときは、${source.name} の規約の文を直し、\`${source.name} rules sync\` を流す -->`,
    ""
  )
  return `${head.join("\n")}\n${source.text}`
}
