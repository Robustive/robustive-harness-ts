/**
 * 規約の写しの文を作る（SPEC 8.3 節）。ファイルは読まない・書かない（純粋な関数）
 */

/** 命令の名前（利用者が打つ。文の中で、命令を言うときに使う。パッケージの名前とは別） */
export const COMMAND_NAME = "robustive"

/**
 * 写しのファイルの名前（TypeScript の規約）。古い名前（`robustive-d-typescript.md`）の写しは、読まない・消さない
 */
export const RULES_FILE = "robustive-typescript.md"

/** 写しのファイルの名前（Java の規約。設定の code.backend が "java" のときだけ写す。SPEC 8.3 節、4.11 節） */
export const RULES_FILE_JAVA = "robustive-java.md"

/** 規約の文の言語（設定の rules.paths の鍵。パッケージの中の `rules/<言語>.md`） */
export type RulesLanguage = "typescript" | "java"

/** 言語ごとの、写しのファイルの名前 */
export const RULES_FILES: Readonly<Record<RulesLanguage, string>> = {
  typescript: RULES_FILE,
  java: RULES_FILE_JAVA
}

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
    `<!-- ${source.name} ${source.version} の規約の写し（生成物）。手で直さない。直すときは、${source.name} の規約の文を直し、\`${COMMAND_NAME} rules sync\` を流す -->`,
    ""
  )
  return `${head.join("\n")}\n${source.text}`
}
