import { compareStrings } from "./model.js"
import type { TextLanguage } from "./rules.js"
import { scaffoldFileLine, type ScaffoldStyle } from "./scaffold.js"
import { SCAFFOLD_WORDS, scaffoldWords } from "./scaffoldWords.js"

/**
 * 登録の表（SPEC 8.8 節。docs/specifications/registration-tables.md）の文を作る所。生成の表（ユースケースの表と、2 つの
 * choreography の表）の文と、標準出力の `# Registry` の節。文の処理だけ（ファイルを読まない・書かない）
 */

/** 生成の表の 1 行め（registration-tables.md の 4 節。日本語の文。言葉ごとの文は SCAFFOLD_WORDS） */
export const GENERATED_TS_HEAD = SCAFFOLD_WORDS.ja.generatedHead

/** ユースケースの表のファイルの名前（`<usecases>/requirements.generated.ts`） */
export const REQUIREMENTS_TABLE_FILE = "requirements.generated.ts"

/** サインインの対の表のファイルの名前（`<usecases>/signIn.generated.ts`。specifications/authorizations.md の 7.3 節） */
export const SIGN_IN_TABLE_FILE = "signIn.generated.ts"

/** choreography の表のファイルの名前（`<choreography のフォルダの親>/choreographies.generated.ts`） */
export const CHOREOGRAPHIES_TABLE_FILE = "choreographies.generated.ts"

const isIdentifier = (name: string): boolean =>
  /^[\p{ID_Start}$_][\p{ID_Continue}$‌‍]*$/u.test(name)

/** 物の鍵（名前として書けなければ、文字で書く） */
const key = (name: string): string => (isIdentifier(name) ? name : JSON.stringify(name))

/** `obj.name` か `obj["name"]` */
const member = (obj: string, name: string): string =>
  isIdentifier(name) ? `${obj}.${name}` : `${obj}[${JSON.stringify(name)}]`

const text = (lines: readonly string[]): string => `${lines.join("\n")}\n`

/** ドメインの名前の順、その中のユースケースの名前の順に並べ、ドメインごとに分ける */
function byDomain<T extends { readonly domain: string; readonly usecase: string }>(
  entries: readonly T[]
): { domain: string; entries: T[] }[] {
  const sorted = [...entries].sort(
    (a, b) => compareStrings(a.domain, b.domain) || compareStrings(a.usecase, b.usecase)
  )
  const out: { domain: string; entries: T[] }[] = []
  for (const e of sorted) {
    const last = out[out.length - 1]
    if (last !== undefined && last.domain === e.domain) last.entries.push(e)
    else out.push({ domain: e.domain, entries: [e] })
  }
  return out
}

/** ドメインごとの入れ子の物の行（`{` の行は含まない。indent は、ドメインの鍵の前） */
function nestedLines<T extends { readonly domain: string; readonly usecase: string }>(
  groups: readonly { domain: string; entries: T[] }[],
  indent: string,
  value: (entry: T) => string,
  separator: "," | ""
): string[] {
  const lines: string[] = []
  groups.forEach((g, i) => {
    lines.push(`${indent}${key(g.domain)}: {`)
    g.entries.forEach((e, j) => {
      const sep = j < g.entries.length - 1 ? separator : ""
      lines.push(`${indent}  ${key(e.usecase)}: ${value(e)}${sep}`)
    })
    lines.push(`${indent}}${i < groups.length - 1 ? separator : ""}`)
  })
  return lines
}

/** ユースケースの表の 1 つ */
export interface RequirementsEntry {
  readonly domain: string
  readonly usecase: string
  /** 定義のファイルの名前（拡張子を除く） */
  readonly module: string
  /** 定義のファイルが書き出す、Scenario を継ぐクラスの名前 */
  readonly className: string
}

/** ユースケースの表（`requirements.generated.ts`。registration-tables.md の 2 節） */
export function requirementsTableText(
  entries: readonly RequirementsEntry[],
  language?: TextLanguage
): string {
  const words = scaffoldWords(language)
  const groups = byDomain(entries)
  const imports = groups.flatMap((g) =>
    g.entries.map((e) => `import { ${e.className} } from "./${g.domain}/${e.module}"`)
  )
  const lines = [words.generatedHead, ...imports, ""]
  lines.push(words.requirementsDoc)
  if (groups.length === 0) lines.push("export const requirements = {}")
  else {
    lines.push(
      "export const requirements = {",
      ...nestedLines(groups, "  ", (e) => e.className, ","),
      "}"
    )
  }
  return text(lines)
}

/**
 * サインインの対の表（`signIn.generated.ts`。specifications/authorizations.md の 7.3 節）。鍵は、設定の表の順。先は、書いた順。
 * サインインしていない人がいなければ、空の表
 */
export function signInTableText(
  pairs: readonly (readonly [string, readonly string[]])[],
  language?: TextLanguage
): string {
  const words = scaffoldWords(language)
  const lines = [words.generatedHead, "", words.signInDoc]
  if (pairs.length === 0) lines.push("export const signIn = {} as const")
  else {
    lines.push(
      "export const signIn = {",
      ...pairs.map(
        ([from, to], i) =>
          `  ${key(from)}: [${to.map((t) => JSON.stringify(t)).join(", ")}]${i < pairs.length - 1 ? "," : ""}`
      ),
      "} as const"
    )
  }
  return text(lines)
}

/** choreography の表の 1 つ */
export interface ChoreographyEntry {
  readonly domain: string
  readonly usecase: string
  /** 作り手の関数の名前（`createFrontend<Usecase>Choreography`、`createBackend<Usecase>Choreography`） */
  readonly fn: string
  /** 作り手が、引数を 1 つ取るか（0 なら、引数なしで呼ぶ） */
  readonly takesArgument: boolean
}

/** 作り手の import（表のファイルから、choreography のフォルダへ。親へ上がらない） */
const choreographyImports = (
  folder: string,
  groups: readonly { domain: string; entries: ChoreographyEntry[] }[]
): string[] =>
  groups.flatMap((g) =>
    g.entries.map(
      (e) => `import { ${e.fn} } from "./${folder}/${g.domain}/${e.usecase}.choreography"`
    )
  )

/** 表の関数の本体（`return { … }`） */
const returnLines = (
  groups: readonly { domain: string; entries: ChoreographyEntry[] }[],
  call: (e: ChoreographyEntry) => string
): string[] =>
  groups.length === 0
    ? ["  return {}"]
    : ["  return {", ...nestedLines(groups, "    ", call, ","), "  }"]

/**
 * フロントの choreography の表（`createFrontendChoreographies`。registration-tables.md の 3 節）。folder は、choreography の
 * フォルダの名前（表のファイルのあるフォルダの、直下）
 */
export function frontendChoreographiesText(
  folder: string,
  entries: readonly ChoreographyEntry[],
  language?: TextLanguage
): string {
  const words = scaffoldWords(language)
  const groups = byDomain(entries)
  const lines = [words.generatedHead, ...choreographyImports(folder, groups), ""]
  // 引数を取る作り手のうち、並びの初めのものの、引数の型
  const first = groups.flatMap((g) => g.entries).find((e) => e.takesArgument)
  if (first !== undefined) {
    lines.push(
      words.frontendContextDoc,
      `export type FrontendChoreographyContext = Parameters<typeof ${first.fn}>[0]`,
      ""
    )
  }
  lines.push(
    words.choreographiesDoc,
    first === undefined
      ? "export function createFrontendChoreographies() {"
      : "export function createFrontendChoreographies(context: FrontendChoreographyContext) {",
    ...returnLines(groups, (e) => `${e.fn}(${e.takesArgument ? "context" : ""})`),
    "}"
  )
  return text(lines)
}

/** バックエンドの choreography の表（`createBackendChoreographies`。registration-tables.md の 3 節） */
export function backendChoreographiesText(
  folder: string,
  entries: readonly ChoreographyEntry[],
  language?: TextLanguage
): string {
  const words = scaffoldWords(language)
  const groups = byDomain(entries)
  const lines = [words.generatedHead, ...choreographyImports(folder, groups), ""]
  // 型に載るのは、引数を取る作り手だけ。1 つも無いドメインは、型に出さない
  const typed = groups
    .map((g) => ({ domain: g.domain, entries: g.entries.filter((e) => e.takesArgument) }))
    .filter((g) => g.entries.length > 0)
  if (typed.length > 0) {
    lines.push(
      words.backendDepsDoc,
      "export type BackendChoreographyDependencies = {",
      ...nestedLines(typed, "  ", (e) => `Parameters<typeof ${e.fn}>[0]`, ""),
      "}",
      ""
    )
  }
  lines.push(
    words.choreographiesDoc,
    typed.length === 0
      ? "export function createBackendChoreographies() {"
      : "export function createBackendChoreographies(deps: BackendChoreographyDependencies) {",
    ...returnLines(groups, (e) =>
      e.takesArgument ? `${e.fn}(${member(member("deps", e.domain), e.usecase)})` : `${e.fn}()`
    ),
    "}"
  )
  return text(lines)
}

// ---- 標準出力（registration-tables.md の 7 節） ----

/** `# Registry` の 1 つのファイル */
export interface RegistryLine {
  readonly label: "gen" | "rewrite" | "exists"
  readonly path: string
}

/** `# Registry` の節（前に空行を 1 つ。終わりに改行） */
export function formatRegistry(lines: readonly RegistryLine[], style: ScaffoldStyle): string {
  const out = ["", "# Registry", ""]
  for (const line of lines) out.push(scaffoldFileLine(line.label, line.path, style))
  return `${out.join("\n")}\n`
}
