/**
 * 規約の写しと、スキルの写しの文を作る（SPEC 8.3 節、8.10 節）。ファイルは読まない・書かない（純粋な関数）
 */

/** 命令の名前（利用者が打つ。文の中で、命令を言うときに使う。パッケージの名前とは別） */
export const COMMAND_NAME = "robustive"

/**
 * 写しのファイルの名前（TypeScript の規約）。古い名前（`robustive-d-typescript.md`）の写しは、読まない・消さない
 */
export const RULES_FILE = "robustive-typescript.md"

/** 写しのファイルの名前（Java の規約。設定の code.backend が "java" のときだけ写す。SPEC 8.3 節、4.11 節） */
export const RULES_FILE_JAVA = "robustive-java.md"

/** 写しのファイルの名前（定義のための規約。SPEC 8.10 節。いつも写す） */
export const RULES_FILE_DEFINITIONS = "robustive-definitions.md"

/**
 * 規約の種類（設定の rules.paths の鍵）。実装の書き方の 2 つ（`typescript`、`java`）と、定義のための規約（`definitions`）
 */
export type RulesLanguage = "typescript" | "java" | "definitions"

/** 規約の種類の並び（写す・見る・言う順） */
export const RULES_LANGUAGES: readonly RulesLanguage[] = ["typescript", "java", "definitions"]

/** 種類ごとの、写しのファイルの名前 */
export const RULES_FILES: Readonly<Record<RulesLanguage, string>> = {
  typescript: RULES_FILE,
  java: RULES_FILE_JAVA,
  definitions: RULES_FILE_DEFINITIONS
}

/** 文の言語（設定の language。規約の文と、スキルの文の版を選ぶ） */
export type TextLanguage = "ja" | "en"

/**
 * パッケージの中の、規約の文のファイルの名前（`rules/` の下）。定義のための規約だけ、英語の版（`definitions.en.md`）を持つ。
 * 実装の書き方の 2 つは、日本語だけ（英語を選んでも、日本語のまま写す。SPEC 8.10 節）
 */
export function rulesSourceFile(language: RulesLanguage, text: TextLanguage = "ja"): string {
  return language === "definitions" && text === "en" ? "definitions.en.md" : `${language}.md`
}

/** その種類の規約の、写す文の言語（英語の版があるのは、定義のための規約だけ） */
export const rulesTextLanguage = (language: RulesLanguage, text: TextLanguage): TextLanguage =>
  language === "definitions" ? text : "ja"

/**
 * projects を書いた形の、実装の規約の写しの `paths:` の既定（projects.md の 9.1 節。写しのある根から見た道）。実装の規約は、
 * `init` の書くものと同じ。Java の規約は、`init --backend java` の書く glob から、根までの頭（`java/`）を除いたもの。ドメインの
 * 規約は、projectDefinitionsPaths
 */
export const PROJECT_RULES_PATHS: Readonly<Record<"typescript" | "java", readonly string[]>> = {
  typescript: [
    "src/implementation/**/*.ts",
    "src/presentation/**/*.ts",
    "src/**/*.tsx",
    "src/**/*.vue"
  ],
  java: ["**/*.java"]
}

/**
 * projects を書いた形の、ドメインの規約の写し（親に置く）の `paths:` の既定（projects.md の 9.1 節）。親から見た、約束の根の
 * `src/domain` の下。contract は、親から見た約束の根の道（`/` 区切り。親そのものなら `.` か空）
 */
export function projectDefinitionsPaths(contract: string): readonly string[] {
  const folder = contract.replace(/\/+$/, "")
  return [folder === "" || folder === "." ? "src/domain/**/*.ts" : `${folder}/src/domain/**/*.ts`]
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

/** 生成物であることを言うコメント（規約の写しと、スキルの写し。文の言語で） */
function generatedComment(
  source: { readonly name: string; readonly version: string },
  what: "rules" | "skill",
  text: TextLanguage
): string {
  const sync = `\`${COMMAND_NAME} rules sync\``
  if (text === "en") {
    return `<!-- A copy of the ${what} from ${source.name} ${source.version} (generated). Do not edit it by hand. To change it, change the ${what} text in ${source.name} and run ${sync} -->`
  }
  const name = what === "rules" ? "規約" : "スキル"
  return `<!-- ${source.name} ${source.version} の${name}の写し（生成物）。手で直さない。直すときは、${source.name} の${name}の文を直し、${sync} を流す -->`
}

/**
 * 規約の写し（道具が書いたもの）の文か（projects.md の 9.1 節。親に残る、前の形の写しを見分ける）: 生成物であることを言う
 * コメントの行（言語に依らない）があるか。プロダクトが手で書いた、似た名前の規約（`robustive-ts.md` など）は、写しでない
 */
export const isRulesCopyText = (text: string): boolean =>
  /^<!-- \S+ \S+ の規約の写し（生成物）。/m.test(text) ||
  /^<!-- A copy of the rules from /m.test(text)

/**
 * 写しの文。頭に `paths:` の前書き（渡して、空でないときだけ）、次に生成物であることを言うコメント 1 行、
 * そのあとに、規約の文をそのまま。時刻は入れない（D-5）。コメントの言語は、規約の文の言語（text。既定は日本語）
 */
export function rulesCopy(
  source: RulesSource,
  paths?: readonly string[],
  text: TextLanguage = "ja"
): string {
  const head: string[] = []
  if (paths !== undefined && paths.length > 0) {
    head.push("---", "paths:", ...paths.map((p) => `  - ${quoted(p)}`), "---", "")
  }
  head.push(generatedComment(source, "rules", text), "")
  return `${head.join("\n")}\n${source.text}`
}

/** スキルのフォルダ（SPEC 8.10 節。設定のファイルのあるフォルダ（無ければ、流したフォルダ）から見た道。決まった置き場） */
export const SKILL_DIR = ".claude/skills/robustive"

/**
 * スキルのファイル（入口と、手順ごとのファイル。写す・見る・言う順）。パッケージの中の `skills/robustive/<言語>/` に、同じ名前で持つ
 */
export const SKILL_FILES = [
  "SKILL.md",
  "add-usecase.md",
  "change-usecase.md",
  "fix-check.md",
  "diagram.md"
] as const

/**
 * スキルの役目（projects.md の 9.3 節）。`single` は、`projects` を書かない形の、今のスキル（`skills/robustive/<言語>/`）。
 * ほかの 3 つは、`projects` を書いた形の、役目ごとのスキル（`skills/projects/<言語>/<役目>/`）
 */
export type SkillRole = "single" | "coordinator" | "frontend" | "backend"

/** 役目ごとの、スキルのフォルダ（その根から見た道。projects.md の 9.3 節。名前を分けて、1 人で全部を読んでもぶつからない） */
export const SKILL_DIRS: Readonly<Record<SkillRole, string>> = {
  single: SKILL_DIR,
  coordinator: SKILL_DIR,
  frontend: ".claude/skills/robustive-frontend",
  backend: ".claude/skills/robustive-backend"
}

/** 役目ごとの、スキルのファイル（入口と、手順ごとのファイル。写す・見る・言う順） */
export const SKILL_FILES_OF: Readonly<Record<SkillRole, readonly string[]>> = {
  single: SKILL_FILES,
  coordinator: ["SKILL.md", "add-usecase.md", "change-usecase.md", "fix-check.md", "diagram.md"],
  frontend: ["SKILL.md", "implement.md", "fix-check.md"],
  backend: ["SKILL.md", "implement.md", "fix-check.md"]
}

/** スキルの元（パッケージの名前と版、ファイルごとの文） */
export interface SkillSource {
  readonly name: string
  readonly version: string
  /** ファイルの名前（SKILL_FILES_OF の役目の並び）ごとの文 */
  readonly files: Readonly<Record<string, string>>
}

/**
 * スキルのファイル 1 つの写しの文。生成物であることを言うコメントを、前書き（`---` で囲んだ頭）があれば、その下に置く（前書きを
 * 壊さない。Claude Code は、初めの行が `---` のときだけ、前書きと読む）。前書きが無ければ、頭に置く。時刻は入れない（D-5）
 */
export function skillCopy(
  source: { readonly name: string; readonly version: string },
  text: string,
  language: TextLanguage
): string {
  const comment = generatedComment(source, "skill", language)
  if (text.startsWith("---\n")) {
    const end = text.indexOf("\n---\n", 3)
    if (end >= 0) {
      const front = text.slice(0, end + "\n---\n".length)
      const rest = text.slice(end + "\n---\n".length).replace(/^\n+/, "")
      return `${front}\n${comment}\n\n${rest}`
    }
  }
  return `${comment}\n\n${text}`
}
