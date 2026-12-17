import { compareStrings } from "./model.js"
import {
  scaffoldFileLine,
  scaffoldLabel,
  type ScaffoldLabel,
  type ScaffoldStyle
} from "./scaffold.js"

/**
 * 登録の表（SPEC 8.8 節。docs/specifications/registration-tables.md）の文を作る所。生成の表（ユースケースの表と、2 つの
 * choreography の表）の文、権限の表への差し込み、標準出力の `# Registry` の節。文の処理だけ（ファイルを読まない・書かない）
 */

/** 生成の表の 1 行め（registration-tables.md の 4 節） */
export const GENERATED_TS_HEAD = "// robustive scaffold が作る。手で直さない（作り直すと、消える）"

/** ユースケースの表のファイルの名前（`<usecases>/requirements.generated.ts`） */
export const REQUIREMENTS_TABLE_FILE = "requirements.generated.ts"

/** choreography の表のファイルの名前（`<choreography のフォルダの親>/choreographies.generated.ts`） */
export const CHOREOGRAPHIES_TABLE_FILE = "choreographies.generated.ts"

/** 権限の表に足した行の上の注釈（registration-tables.md の 5 節） */
export const AUTHORIZATION_TODO =
  "// TODO: だれが始められるかを決める（robustive scaffold が足した行。初めは、だれにも許さない）"

/** 行の幅（権限の表に足す行を、折るかどうか。Prettier の既定に寄せる） */
const MAX_WIDTH = 100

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
export function requirementsTableText(entries: readonly RequirementsEntry[]): string {
  const groups = byDomain(entries)
  const imports = groups.flatMap((g) =>
    g.entries.map((e) => `import { ${e.className} } from "./${g.domain}/${e.module}"`)
  )
  const lines = [GENERATED_TS_HEAD, ...imports, ""]
  lines.push("/** ドメインごとのユースケースの一覧（項目の値は、Scenario を継ぐクラス） */")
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
  entries: readonly ChoreographyEntry[]
): string {
  const groups = byDomain(entries)
  const lines = [GENERATED_TS_HEAD, ...choreographyImports(folder, groups), ""]
  // 引数を取る作り手のうち、並びの初めのものの、引数の型
  const first = groups.flatMap((g) => g.entries).find((e) => e.takesArgument)
  if (first !== undefined) {
    lines.push(
      "/** choreography の作り手に渡す値（作り手の引数の型） */",
      `export type FrontendChoreographyContext = Parameters<typeof ${first.fn}>[0]`,
      ""
    )
  }
  lines.push(
    "/** ドメインごとの、ユースケースの choreography の表（呼ぶたびに、新しく作る） */",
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
  entries: readonly ChoreographyEntry[]
): string {
  const groups = byDomain(entries)
  const lines = [GENERATED_TS_HEAD, ...choreographyImports(folder, groups), ""]
  // 型に載るのは、引数を取る作り手だけ。1 つも無いドメインは、型に出さない
  const typed = groups
    .map((g) => ({ domain: g.domain, entries: g.entries.filter((e) => e.takesArgument) }))
    .filter((g) => g.entries.length > 0)
  if (typed.length > 0) {
    lines.push(
      "/** ユースケースごとの、choreography の作り手に渡す依存（作り手の引数の型） */",
      "export type BackendChoreographyDependencies = {",
      ...nestedLines(typed, "  ", (e) => `Parameters<typeof ${e.fn}>[0]`, ""),
      "}",
      ""
    )
  }
  lines.push(
    "/** ドメインごとの、ユースケースの choreography の表（呼ぶたびに、新しく作る） */",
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

// ---- 権限の表（registration-tables.md の 5 節） ----

/** 物の書き方の、鍵と位置（位置は、ファイルの文字の中の UTF-16 の位置） */
export interface AuthorizationObject {
  /** 読めた鍵（書いた順） */
  readonly keys: readonly string[]
  /** `{` の位置 */
  readonly open: number
  /** `}` の位置 */
  readonly close: number
  /** 終わりの項目の終わり（注釈を含まない）。項目が無ければ null */
  readonly lastEnd: number | null
  /** 終わりの項目の始まり。項目が無ければ null */
  readonly lastStart: number | null
  /** 終わりの項目のあとに、カンマがあるか */
  readonly trailingComma: boolean
}

/** 読んだ権限の表のファイル */
export interface AuthorizationTable {
  /** ファイルの文字 */
  readonly text: string
  /** `ActorKind` の鍵（行の鍵の並び） */
  readonly kinds: readonly string[]
  /** `USECASE_AUTHORIZATION` の物。物の書き方で無ければ null */
  readonly table: AuthorizationObject | null
  /** 表のドメイン（書いた順）。値が物の書き方で無いドメインは、object が null */
  readonly domains: readonly {
    readonly name: string
    readonly object: AuthorizationObject | null
  }[]
  /** 差し込めない理由（無ければ null） */
  readonly problem: string | null
}

/** ドメインとユースケースの名前 */
export interface UsecaseName {
  readonly domain: string
  readonly usecase: string
}

const labelOf = (u: UsecaseName): string => `${u.domain}.${u.usecase}`

const byName = (a: UsecaseName, b: UsecaseName): number =>
  compareStrings(a.domain, b.domain) || compareStrings(a.usecase, b.usecase)

/** 表にある行（読めたもの） */
export function authorizationRows(table: AuthorizationTable): UsecaseName[] {
  return table.domains.flatMap((d) =>
    (d.object?.keys ?? []).map((usecase) => ({ domain: d.name, usecase }))
  )
}

/** 定義にあって、表に無い行（名前の順） */
export function missingAuthorizationRows(
  table: AuthorizationTable,
  defined: readonly UsecaseName[]
): UsecaseName[] {
  const rows = new Set(authorizationRows(table).map(labelOf))
  return defined.filter((u) => !rows.has(labelOf(u))).sort(byName)
}

/** 表にあって、定義に無い行（名前の順） */
export function unknownAuthorizationRows(
  table: AuthorizationTable,
  defined: readonly UsecaseName[]
): UsecaseName[] {
  const names = new Set(defined.map(labelOf))
  return authorizationRows(table)
    .filter((u) => !names.has(labelOf(u)))
    .sort(byName)
}

/** pos のある行の、頭の空白 */
function lineIndent(text: string, pos: number): string {
  const start = text.lastIndexOf("\n", pos - 1) + 1
  return /^[ \t]*/.exec(text.slice(start))?.[0] ?? ""
}

/** 足す 1 行（注釈と、行）。100 桁を超えるなら、種別ごとに 1 行に折る。comma は、あとに続く項目があるか */
function rowLines(
  indent: string,
  usecase: string,
  kinds: readonly string[],
  comma: boolean
): string[] {
  const tail = comma ? "," : ""
  const values = kinds.map((k) => `${key(k)}: false`)
  const one = `${indent}${key(usecase)}: ${values.length === 0 ? "{}" : `{ ${values.join(", ")} }`}${tail}`
  if (one.length <= MAX_WIDTH || values.length === 0) return [`${indent}${AUTHORIZATION_TODO}`, one]
  return [
    `${indent}${AUTHORIZATION_TODO}`,
    `${indent}${key(usecase)}: {`,
    ...values.map((v, i) => `${indent}  ${v}${i < values.length - 1 ? "," : ""}`),
    `${indent}}${tail}`
  ]
}

/** 1 つの差し込み（位置と、足す文字） */
interface Insertion {
  readonly at: number
  readonly text: string
}

/**
 * 物の終わりに、項目（各項目は、字下げ済みの行の並び。間のカンマは、呼ぶ側が付けてある）を足す差し込み。
 * 前の項目のあとにカンマを足し、前の項目の行の終わり（同じ行の注釈のあと）に、行を足す
 */
function appendTo(
  text: string,
  object: AuthorizationObject,
  lines: readonly string[]
): Insertion[] {
  const block = lines.join("\n")
  if (object.lastEnd === null) {
    const inner = text.slice(object.open + 1, object.close)
    if (inner.includes("\n")) {
      // 閉じる括弧の行の前（中の注釈や空白は、そのまま）
      return [{ at: text.lastIndexOf("\n", object.close - 1), text: `\n${block}` }]
    }
    return [{ at: object.close, text: `\n${block}\n${lineIndent(text, object.open)}` }]
  }
  let p = object.lastEnd
  const out: Insertion[] = []
  if (object.trailingComma) p = text.indexOf(",", p) + 1
  else out.push({ at: p, text: "," })
  // 同じ行の空白と注釈を越える
  let q = p
  for (;;) {
    while (text[q] === " " || text[q] === "\t") q++
    if (text.startsWith("//", q)) {
      const nl = text.indexOf("\n", q)
      q = nl < 0 ? text.length : nl
      break
    }
    if (text.startsWith("/*", q)) {
      const end = text.indexOf("*/", q + 2)
      if (end >= 0 && !text.slice(q, end).includes("\n")) {
        q = end + 2
        continue
      }
    }
    break
  }
  // 行の終わり（\r\n なら、\r の前）に置く。同じ行に、ほかの文字（閉じる括弧など）が続くなら、前の項目のすぐあと
  const at = text[q] === "\n" || text[q] === "\r" || q === text.length ? q : p
  out.push({ at, text: `\n${block}` })
  return out
}

/**
 * 権限の表に、足りない行を、全部 false で差し込んだ文字（registration-tables.md の 5 節）。足す所のほかは、1 バイトも
 * 変えない。差し込めない書き方（table.problem）なら null。足りない行が無ければ、元の文字
 */
export function insertAuthorizationRows(
  table: AuthorizationTable,
  missing: readonly UsecaseName[]
): string | null {
  if (missing.length === 0) return table.text
  if (table.problem !== null || table.table === null) return null
  const { text, kinds } = table
  const insertions: Insertion[] = []
  const groups = byDomain(missing)
  const added: { domain: string; entries: UsecaseName[] }[] = []
  for (const g of groups) {
    const found = table.domains.find((d) => d.name === g.domain)
    if (found === undefined) {
      added.push(g)
      continue
    }
    const object = found.object
    if (object === null) return null
    const indent =
      object.lastStart === null
        ? `${lineIndent(text, object.open)}  `
        : lineIndent(text, object.lastStart)
    const lines = g.entries.flatMap((e, i) =>
      rowLines(indent, e.usecase, kinds, i < g.entries.length - 1)
    )
    insertions.push(...appendTo(text, object, lines))
  }
  if (added.length > 0) {
    const object = table.table
    const indent =
      object.lastStart === null
        ? `${lineIndent(text, object.open)}  `
        : lineIndent(text, object.lastStart)
    const lines = added.flatMap((g, i) => [
      `${indent}${key(g.domain)}: {`,
      ...g.entries.flatMap((e, j) =>
        rowLines(`${indent}  `, e.usecase, kinds, j < g.entries.length - 1)
      ),
      `${indent}}${i < added.length - 1 ? "," : ""}`
    ])
    insertions.push(...appendTo(text, object, lines))
  }
  // 後ろから差し込む（同じ位置なら、先に作ったものを前に）
  const ordered = insertions
    .map((ins, i) => ({ ...ins, i }))
    .sort((a, b) => b.at - a.at || b.i - a.i)
  let out = text
  for (const ins of ordered) out = `${out.slice(0, ins.at)}${ins.text}${out.slice(ins.at)}`
  return out
}

// ---- 標準出力（registration-tables.md の 7 節） ----

/** `# Registry` の 1 つのファイル */
export type RegistryLine =
  | {
      readonly kind: "file"
      readonly label: "gen" | "rewrite" | "exists"
      readonly path: string
      /** ファイルの行の下に、空白 6 つで字下げする行（ラベルと文） */
      readonly notes: readonly { readonly label: ScaffoldLabel; readonly text: string }[]
    }
  | { readonly kind: "note"; readonly label: ScaffoldLabel; readonly text: string }

/** 権限の表に足した行の知らせ */
export const addedRowNote = (u: UsecaseName): string =>
  `${labelOf(u)}: 全部 false で足した。だれが始められるかを決めること`

/** 定義に無い行の知らせ */
export const unknownRowNote = (u: UsecaseName): string =>
  `定義に無いユースケースの行がある: ${labelOf(u)}`

/** 権限の表のファイルが無いときの知らせ */
export const noAuthorizationNote = (path: string): string => `権限の表のファイルが無い: ${path}`

/** `# Registry` の節（前に空行を 1 つ。終わりに改行） */
export function formatRegistry(lines: readonly RegistryLine[], style: ScaffoldStyle): string {
  const out = ["", "# Registry", ""]
  for (const line of lines) {
    if (line.kind === "note") {
      out.push(`${scaffoldLabel(line.label, style)}: ${line.text}`)
      continue
    }
    out.push(scaffoldFileLine(line.label, line.path, style))
    for (const n of line.notes) out.push(`      ${scaffoldLabel(n.label, style)}: ${n.text}`)
  }
  return `${out.join("\n")}\n`
}
