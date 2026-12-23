/**
 * `init`（robustive 駆動開発を始める。SPEC 8.10 節、specifications/init.md）の、純粋な所: package.json の文の書き換え、
 * tsconfig と設定のファイルの文、CLAUDE.md の節の組み立てと差し込み、パッケージマネージャの見分け、言う文。
 * ファイルは読まない・書かない
 */

import { packageNameProblem } from "./contract/names.js"
import { compareStrings } from "./model.js"
import { COMMAND_NAME } from "./rules.js"
import { scaffoldFileLine, scaffoldLabel, type ScaffoldStyle } from "./scaffold.js"

/** Robustive-ts のパッケージの名前 */
export const ROBUSTIVE_TS_PACKAGE = "@robustive/robustive-ts"

/** 道具が確かめている、Robustive-ts の版の範囲（init.md の 3 節。ここ 1 か所だけで持つ） */
export const ROBUSTIVE_TS_RANGE = "^1.5.0"

/** 足す TypeScript の版の範囲（init.md の 3 節） */
export const TYPESCRIPT_RANGE = "^5.9.0"

/** init が作るユースケースの定義のフォルダ（init.md の 5 節、6 節） */
export const INIT_USECASES = "src/domain/usecases"

/** バックエンドの言語 */
export type InitBackend = "typescript" | "java"

/** 足した依存（名前と版の範囲） */
export interface AddedDependency {
  readonly name: string
  readonly range: string
}

/** package.json の書き換えの結果。読めなければ error（書かずに 2） */
export type PackageJsonEdit =
  | {
      readonly kind: "ok"
      readonly text: string | null
      readonly added: readonly AddedDependency[]
    }
  | { readonly kind: "error"; readonly message: string }

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v)

/** 頭の字下げ（`{` の次の、空白で始まる行の、頭の空白）。分からなければ、空白 2 つ */
function indentOf(text: string): string {
  const m = /\n([ \t]+)\S/.exec(text)
  return m?.[1] ?? "  "
}

/**
 * package.json に、要る依存を足す（init.md の 3 節の 1）。`dependencies` にも `devDependencies` にも無いときだけ足す。
 * もうあれば、版を含めて触らない。足したら、足した欄の鍵を名前の順に並べ直し、ファイル全体を、元の字下げと、終わりの改行 1 つで
 * 書く（text）。足すものが無ければ text は null（書かない）
 */
export function addDependencies(text: string): PackageJsonEdit {
  let json: unknown
  try {
    json = JSON.parse(text)
  } catch {
    return { kind: "error", message: "package.json is not valid JSON" }
  }
  if (!isObject(json)) return { kind: "error", message: "package.json is not a JSON object" }
  for (const field of ["dependencies", "devDependencies"] as const) {
    if (json[field] !== undefined && !isObject(json[field])) {
      return { kind: "error", message: `package.json: ${field} is not an object` }
    }
  }
  const has = (name: string): boolean =>
    [json.dependencies, json.devDependencies].some((d) => isObject(d) && name in d)
  const wanted: readonly (AddedDependency & { field: "dependencies" | "devDependencies" })[] = [
    { field: "dependencies", name: ROBUSTIVE_TS_PACKAGE, range: ROBUSTIVE_TS_RANGE },
    { field: "devDependencies", name: "typescript", range: TYPESCRIPT_RANGE }
  ]
  const added: AddedDependency[] = []
  for (const w of wanted) {
    if (has(w.name)) continue
    const current = json[w.field]
    const next: Record<string, unknown> = {
      ...(isObject(current) ? current : {}),
      [w.name]: w.range
    }
    json[w.field] = Object.fromEntries(
      Object.keys(next)
        .sort(compareStrings)
        .map((k) => [k, next[k]])
    )
    added.push({ name: w.name, range: w.range })
  }
  if (added.length === 0) return { kind: "ok", text: null, added }
  return { kind: "ok", text: `${JSON.stringify(json, null, indentOf(text))}\n`, added }
}

/** init が作る tsconfig.json（init.md の 4 節） */
export const INIT_TSCONFIG = `{
  "compilerOptions": {
    "target": "ES2022",
    "lib": ["ES2022", "DOM"],
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "strict": true,
    "noEmit": true,
    "skipLibCheck": true
  },
  "include": ["src", "robustive.config.ts"]
}
`

/** init が作る robustive.config.ts（init.md の 5 節）。Java なら、architecture、code、rules.paths.java を足す */
export function initConfigText(backend: InitBackend, basePackage: string | null): string {
  const lines = [
    `import { defineConfig } from "@robustive/robustive-harness-ts"`,
    "",
    "export default defineConfig({",
    `  usecases: "${INIT_USECASES}",`,
    `  source: ["src"],`,
    `  project: "tsconfig.json",`,
    `  out: "diagrams",`
  ]
  const tsPaths = `typescript: ["src/**/*.ts", "src/**/*.tsx", "src/**/*.vue"]`
  if (backend === "java") {
    lines.push(
      `  architecture: "client-server",`,
      `  code: { backend: "java", java: { basePackage: ${JSON.stringify(basePackage ?? "")} } },`,
      `  rules: {`,
      `    paths: {`,
      `      ${tsPaths},`,
      `      java: ["java/**/*.java"]`,
      `    }`,
      `  }`
    )
  } else {
    lines.push(`  rules: { paths: { ${tsPaths} } }`)
  }
  lines.push("})", "")
  return lines.join("\n")
}

/** `--base-package` と、訊いた答えの問題（Java のパッケージの名前。設定の code.java.basePackage と同じ見方） */
export const basePackageProblem = (name: string): string | undefined => packageNameProblem(name)

/** パッケージマネージャ（init.md の 9 節。言う文のためだけ） */
export type PackageManager = "npm" | "yarn" | "pnpm"

/**
 * パッケージマネージャを見分ける（init.md の 9 節）。package.json の `packageManager`（`yarn@…`、`pnpm@…`、`npm@…`）。
 * 無ければ（か、ほかの名前なら）、ロックのファイル（yarn.lock → yarn、pnpm-lock.yaml → pnpm、package-lock.json → npm の順に見る）。
 * どれも無ければ npm
 */
export function packageManagerOf(
  packageManagerField: unknown,
  locks: { readonly yarn: boolean; readonly pnpm: boolean; readonly npm: boolean }
): PackageManager {
  if (typeof packageManagerField === "string") {
    for (const pm of ["yarn", "pnpm", "npm"] as const) {
      if (packageManagerField.startsWith(`${pm}@`)) return pm
    }
  }
  if (locks.yarn) return "yarn"
  if (locks.pnpm) return "pnpm"
  return "npm"
}

/** 道具の命令を流す形（`yarn robustive`、`npx robustive`、`pnpm robustive`） */
export function toolCommandOf(pm: PackageManager): string {
  return pm === "npm" ? `npx ${COMMAND_NAME}` : `${pm} ${COMMAND_NAME}`
}

/** 依存を入れる命令 */
export const installCommandOf = (pm: PackageManager): string => `${pm} install`

/** スキルのフォルダ（SPEC 8.10 節。置くのは段 2。あるときだけ、CLAUDE.md の節がスキルを案内する） */
export const SKILL_DIR = ".claude/skills/robustive"

/** CLAUDE.md の節の始めの印（init.md の 8 節） */
export const CLAUDE_BEGIN = "<!-- robustive:begin -->"
/** CLAUDE.md の節の終わりの印 */
export const CLAUDE_END = "<!-- robustive:end -->"
/** CLAUDE.md のファイルの名前 */
export const CLAUDE_FILE = "CLAUDE.md"

/** 印が壊れているときの誤り（init.md の 8 節） */
export const CLAUDE_BROKEN_MESSAGE = `${CLAUDE_FILE}: the robustive markers are broken (expected one "${CLAUDE_BEGIN}" followed by one "${CLAUDE_END}")`

/** Java のときの、道具が持つ層と中立の形（触らないファイルとフォルダの形に出す） */
export interface ClaudeSectionJava {
  readonly contract: string
  readonly domainGenerated: string
  readonly implementationGenerated: string
  readonly implementationMain: string
}

/** CLAUDE.md の節の材料（設定から作る。道は、CLAUDE.md のあるフォルダ（設定のファイルのあるフォルダ）から見たもの） */
export interface ClaudeSectionInput {
  /** 道具の命令を流す形（toolCommandOf） */
  readonly command: string
  /** ユースケースの定義（設定の usecases。フォルダなら 1 つ、ファイルの並びなら、その全部） */
  readonly usecases: readonly string[]
  /** 図のフォルダ（設定の out） */
  readonly out: string
  readonly behaviors: string
  readonly frontendChoreographies: string
  /** バックエンドの choreography。Java なら null */
  readonly backendChoreographies: string | null
  /** バックエンドが Java のときの置き場。TypeScript なら null */
  readonly java: ClaudeSectionJava | null
  /** 規約の写しのファイル（言語の順） */
  readonly rules: readonly string[]
  /** スキルのフォルダ（あるときだけ。無ければ null で、スキルの行を出さない） */
  readonly skill: string | null
}

const code = (s: string): string => `\`${s}\``

/**
 * CLAUDE.md の節（印を含む。終わりの改行は含まない）。中身は、init.md の 8 節の項目に沿った、短い日本語。時刻は入れない
 */
export function claudeSection(input: ClaudeSectionInput): string {
  const run = (args: string): string => code(`${input.command} ${args}`)
  const rulesList = input.rules.map(code).join("、")
  const lines: string[] = [
    CLAUDE_BEGIN,
    `<!-- この節は、${code(`${COMMAND_NAME} init`)} と ${code(`${COMMAND_NAME} rules sync`)} が作る（生成物）。手で直さない。印の外は、自由に書いてよい -->`,
    "",
    "## robustive 駆動開発",
    "",
    "このプロダクトは、robustive 駆動開発で作る。ユースケースの定義（Robustive-ts の Scenes）が正。定義から、コードの雛形とロバストネス図を作り、" +
      `${run("check")} で、定義とコードが合っているかを確かめる。`,
    "",
    "### 流す命令",
    "",
    "| いつ | 命令 |",
    "| --- | --- |",
    `| 定義を足した・変えたとき | ${run("scaffold")} |`,
    `| 書き終えたとき | ${run("check")} |`,
    `| 図の無いユースケースの図を作るとき | ${run("visualize")} |`,
    `| 図を作り直すとき | ${run("update")} |`,
    `| robustive-harness-ts を上げたとき | ${run("rules sync")} |`,
    "",
    "### 触らないファイル（道具が作る）",
    "",
    `- ${code("*.generated.ts")}`,
    `- 図のファイル（${code(`${input.out}/**/*.robustive.svg`)}）の中身。位置は、${run("move")} などで直す`,
    `- 規約の写し（${rulesList}）`
  ]
  if (input.skill !== null) lines.push(`- スキル（${code(`${input.skill}/`)}）`)
  if (input.java !== null) {
    lines.push(
      `- Java の生成物のフォルダ（${code(`${input.java.domainGenerated}/`)}、${code(`${input.java.implementationGenerated}/`)}）と、中立の形（${code(input.java.contract)}）`
    )
  }
  lines.push(
    "- この節（印の間）",
    "",
    "### フォルダの形",
    "",
    "| 置くもの | 置き場 |",
    "| --- | --- |",
    `| ユースケースの定義 | ${input.usecases.map(code).join("、")} |`,
    `| behavior | ${code(input.behaviors)} |`,
    `| フロントの choreography | ${code(input.frontendChoreographies)} |`
  )
  if (input.backendChoreographies !== null) {
    lines.push(`| バックエンドの choreography | ${code(input.backendChoreographies)} |`)
  }
  if (input.java !== null) {
    lines.push(
      `| バックエンドの振る舞い（Java。手で書く） | ${code(input.java.implementationMain)} |`
    )
  }
  lines.push(`| 図 | ${code(input.out)} |`, "", "### 書き方と手順", "")
  if (input.skill !== null) {
    lines.push(
      `- 作業の手順（何を、どの順で行い、何を確かめるか）は、スキル（${code(`${input.skill}/`)}）にある。作業を始めるときに呼ぶ。`
    )
  }
  lines.push(
    `- 書き方の決まりは、規約の写し（${rulesList}）にある。合うファイルを触るときに読まれる。`,
    CLAUDE_END
  )
  return lines.join("\n")
}

/** 印の位置（行の始めと終わりの、文字の位置）。印が無ければ null。壊れていれば "broken" */
function markersOf(text: string): { start: number; end: number } | null | "broken" {
  const begins: { start: number; end: number }[] = []
  const ends: { start: number; end: number }[] = []
  let pos = 0
  while (pos <= text.length) {
    const nl = text.indexOf("\n", pos)
    const lineEnd = nl === -1 ? text.length : nl
    const line = text.slice(pos, lineEnd).replace(/\r$/, "")
    const where = { start: pos, end: pos + line.length }
    if (line === CLAUDE_BEGIN) begins.push(where)
    else if (line === CLAUDE_END) ends.push(where)
    if (nl === -1) break
    pos = nl + 1
  }
  if (begins.length === 0 && ends.length === 0) return null
  const [b] = begins
  const [e] = ends
  if (begins.length !== 1 || ends.length !== 1 || b === undefined || e === undefined) {
    return "broken"
  }
  if (b.start > e.start) return "broken"
  return { start: b.start, end: e.end }
}

/** CLAUDE.md に、節を差し込んだ結果 */
export type ClaudeMerge =
  { readonly kind: "ok"; readonly text: string } | { readonly kind: "broken" }

/**
 * CLAUDE.md に節を差し込む（init.md の 8 節）。無ければ（null）、節だけのファイル。あって、印が無ければ、終わりに、空行 1 つを
 * 置いて足す。印があれば、その間（印を含む）だけを置き換える。印の外は、1 バイトも変えない
 */
export function mergeClaudeSection(current: string | null, section: string): ClaudeMerge {
  if (current === null || current === "") return { kind: "ok", text: `${section}\n` }
  const m = markersOf(current)
  if (m === "broken") return { kind: "broken" }
  if (m === null) {
    const sep = current.endsWith("\n") ? "\n" : "\n\n"
    return { kind: "ok", text: `${current}${sep}${section}\n` }
  }
  return { kind: "ok", text: `${current.slice(0, m.start)}${section}${current.slice(m.end)}` }
}

/** CLAUDE.md の、印の状態（rules sync と check が使う。印が無ければ、見ない） */
export function claudeMarkersState(current: string): "none" | "broken" | "present" {
  const m = markersOf(current)
  return m === null ? "none" : m === "broken" ? "broken" : "present"
}

/** init の、置いたもの 1 つ（言う文の 1 行） */
export interface InitLine {
  readonly label: "gen" | "rewrite" | "exists"
  /** 流したフォルダから見た道（フォルダは、終わりに `/`） */
  readonly path: string
  /** 道のあとの括弧書き（package.json の、足した依存） */
  readonly note?: string
}

/** package.json の行の括弧書き（`added @robustive/robustive-ts ^1.5.0, typescript ^5.9.0`） */
export const addedNote = (added: readonly AddedDependency[]): string =>
  `added ${added.map((a) => `${a.name} ${a.range}`).join(", ")}`

/**
 * init の言う文（init.md の 10 節）。見出し、空行、置いたもの 1 つ 1 行、空行、数の行。依存を足したときだけ、入れる命令の案内
 */
export function formatInit(
  lines: readonly InitLine[],
  install: string | null,
  style: ScaffoldStyle = { color: false }
): string {
  const count = (label: InitLine["label"]): number => lines.filter((l) => l.label === label).length
  const out = ["# init", ""]
  for (const l of lines) {
    out.push(
      `${scaffoldFileLine(l.label, l.path, style)}${l.note === undefined ? "" : ` (${l.note})`}`
    )
  }
  if (lines.length > 0) out.push("")
  out.push(
    `${scaffoldLabel("gen", style)} ${count("gen")}, ${scaffoldLabel("rewrite", style)} ${count("rewrite")}, ${scaffoldLabel("exists", style)} ${count("exists")}`
  )
  if (install !== null) {
    out.push(`${scaffoldLabel("INFO", style)}: Run "${install}" to install the added dependencies`)
  }
  return `${out.join("\n")}\n`
}

/** 訊く文（init.md の 2 節。update の問いと同じに、終わりに空白 1 つ） */
export const INIT_QUESTIONS = {
  backend: "Backend language? [typescript/java] (typescript) ",
  basePackage: "Java base package? (e.g. com.example.app) ",
  example: "Add an example use case? [y/N] "
} as const

/** バックエンドの答え。空は既定（typescript）。読めなければ undefined */
export function backendAnswer(answer: string): InitBackend | undefined {
  const a = answer.trim().toLowerCase()
  if (a === "") return "typescript"
  return a === "typescript" || a === "java" ? a : undefined
}

/** 見本の答え。空は既定（置かない）。読めなければ undefined */
export function exampleAnswer(answer: string): boolean | undefined {
  const a = answer.trim().toLowerCase()
  if (a === "" || a === "n" || a === "no") return false
  if (a === "y" || a === "yes") return true
  return undefined
}
