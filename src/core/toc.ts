import { readDiagramData } from "./data.js"
import { UNCALLED } from "./diagram.js"
import { compareStrings } from "./model.js"
import { FORMAT_VERSION } from "./svg.js"

/**
 * 図の目次（SPEC 5.3 節）。出力先のフォルダにある図のファイルの文から、Markdown の目次を作る。
 * 文の処理だけ（フォルダも、時刻も、git も読まない）。同じファイルの一覧からは、図の行の、作成、ブランチ、コミットの
 * 欄を除いて、1 バイトも違わない文になる
 */

/** 目次のファイルの名前 */
export const TOC_FILE = "README.md"

/** 目次の 1 行め（この印の無い README.md は、人の文書として、書き換えない） */
export const TOC_MARK = "<!-- robustive: この目次は、visualize と update が作る。手で直さない -->"

/**
 * 古い印（道具の名前を改める前のものと、命令の名前を generate から visualize に改める前のもの）。目次として読むが、
 * 書くときは、新しい印にする
 */
const LEGACY_TOC_MARKS: readonly string[] = [
  "<!-- robustive-d: この目次は、generate が作る。手で直さない -->",
  "<!-- robustive: この目次は、generate と update が作る。手で直さない -->"
]

/** 1 行めの印（新しいか、古いもの）の長さ。印でなければ null */
function markLength(text: string): number | null {
  const first = text.split("\n")[0]?.replace(/\r$/, "") ?? ""
  return first === TOC_MARK || LEGACY_TOC_MARKS.includes(first) ? first.length : null
}

/** 目次の文か（1 行めが印か。古い印も、目次とする） */
export function isToc(text: string): boolean {
  return markLength(text) !== null
}

/**
 * 1 行めの古い印を、新しい印に置き換えた文（目次でなければ、そのまま）。印の違いだけでは、目次が違うとしない
 * （check が比べる前と、update が書くかどうかを決める前に、今の目次に当てる）
 */
export function withCurrentMark(text: string): string {
  const length = markLength(text)
  return length === null ? text : `${TOC_MARK}${text.slice(length)}`
}

/** 元になったリポジトリの、ブランチとハッシュ（git に訊いた結果） */
export interface TocGit {
  /** ブランチの名前。ブランチの上に居ないときは null */
  readonly branch: string | null
  /** 短い形のハッシュ */
  readonly hash: string
  /** 作業の木に、コミットしていない変更があるか */
  readonly dirty: boolean
}

/**
 * 図の行の、作成、ブランチ、コミットの欄（SPEC 5.3 節。文のまま）。値は、外から受ける（ここでは時刻も git も読まない）。
 * この 3 つの欄だけは、同じ入力から同じ出力、の決まりの外
 */
export interface TocRowStamp {
  /** 日時の文（`formatStampTime` で作る。分まで、時差つき） */
  readonly time: string
  /** ブランチの名前。ブランチの上に居なければ「（ブランチなし）」。git の管理の外は「—」 */
  readonly branch: string
  /** 短い形のハッシュ。コミットしていない変更があれば「+」を添える。git の管理の外は「—」 */
  readonly commit: string
}

/** 前の値が分からない図の欄 */
export const UNKNOWN_STAMP: TocRowStamp = { time: "—", branch: "—", commit: "—" }

/** 時刻と git の値から、図の行の欄を作る。git の管理の外（null）は、ブランチとコミットが「—」 */
export function rowStamp(time: string, git: TocGit | null): TocRowStamp {
  if (git === null) return { time, branch: "—", commit: "—" }
  return {
    time,
    branch: git.branch ?? "（ブランチなし）",
    commit: `${git.hash}${git.dirty ? "+" : ""}`
  }
}

const pad2 = (n: number): string => String(n).padStart(2, "0")

/**
 * 日時の文（`2026-12-10 21:30 +09:00`）。`offsetMinutes` は、UTC からの時差（分。東へ正。
 * `Date#getTimezoneOffset` の符号を逆にしたもの）
 */
export function formatStampTime(epochMs: number, offsetMinutes: number): string {
  const d = new Date(epochMs + offsetMinutes * 60_000)
  const sign = offsetMinutes < 0 ? "-" : "+"
  const abs = Math.abs(offsetMinutes)
  const date = `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`
  const time = `${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())}`
  return `${date} ${time} ${sign}${pad2(Math.floor(abs / 60))}:${pad2(abs % 60)}`
}

/** 表の行の、区切りの `|` の位置（`\|` は、区切りでない） */
function pipesOf(line: string): number[] {
  const at: number[] = []
  for (let i = 0; i < line.length; i++) {
    if (line[i] === "\\") i++
    else if (line[i] === "|") at.push(i)
  }
  return at
}

/** 表の行（区切りが 6 つ、欄が 5 つ）の、欄の文（前後の空白を除く）。表の行でなければ null */
function cellsOf(line: string): string[] | null {
  if (!line.startsWith("|")) return null
  const at = pipesOf(line)
  if (at.length !== 6 || at[5] !== line.length - 1) return null
  return at.slice(0, 5).map((p, i) => line.slice(p + 1, at[i + 1]).trim())
}

const unescapeText = (text: string): string => text.replace(/\\(.)/g, "$1")

/**
 * 今の目次の文から、図ごとの、作成、ブランチ、コミットの欄（図のファイルの名前から）。
 * 目次でない文、欄の無い古い目次からは、空
 */
export function previousRowStamps(text: string | null): Map<string, TocRowStamp> {
  const result = new Map<string, TocRowStamp>()
  if (text === null || !isToc(text)) return result
  for (const raw of text.split("\n")) {
    const cells = cellsOf(raw.replace(/\r$/, ""))
    if (cells === null) continue
    // `[名前](ファイル)`。名前の `]` は `\]` にしてあるので、終わりの `](` が、リンクの所
    const first = cells[0] ?? ""
    const open = first.lastIndexOf("](")
    if (open < 0 || !first.endsWith(")")) continue
    let fileName: string
    try {
      fileName = decodeURIComponent(first.slice(open + 2, -1))
    } catch {
      continue
    }
    result.set(fileName, {
      time: unescapeText(cells[2] ?? "—"),
      branch: unescapeText(cells[3] ?? "—"),
      commit: unescapeText(cells[4] ?? "—")
    })
  }
  return result
}

/**
 * 目次の文から、図の表の、作成、ブランチ、コミットの 3 つの欄の値を除く（「…」に置き換える）。`check` と試験が、
 * 残りを比べるのに使う（欄の無い古い目次は、そのまま残るので、今の目次とは違う）
 */
export function withoutStamps(text: string): string {
  return text
    .split("\n")
    .map((line) => {
      if (!line.startsWith("|")) return line
      const at = pipesOf(line)
      if (at.length !== 6 || at[5] !== line.length - 1) return line
      return `${line.slice(0, (at[2] ?? 0) + 1)} … | … | … |`
    })
    .join("\n")
}

/** 目次の警告の 1 件（SPEC 5.3 節。読めなかった、シーンを作る式） */
export interface TocWarning {
  readonly usecase: string
  /** `<コース>/<シーン> — <ファイル>（<理由>）`。行の番号は、入れない */
  readonly text: string
}

/** 目次に書く警告（今回作り直したユースケースの分。ほかのユースケースの分は、今の目次から引き継ぐ） */
export interface TocWarnings {
  /** 今回作り直したユースケース（今の目次の、その分の警告は、捨てる） */
  readonly regenerated: ReadonlySet<string>
  /** 今回の警告 */
  readonly lines: readonly TocWarning[]
}

const WARNING_HEADING = /^## 警告（\d+）$/
const UNREAD_ITEM = "- **読めなかった式**: "

/**
 * 目次の文から、警告の一覧（節「警告（数）」の、読めなかった式の行）を読む。目次でない文と、節の無い目次からは、空
 */
export function tocWarnings(text: string | null): TocWarning[] {
  if (text === null || !isToc(text)) return []
  const out: TocWarning[] = []
  let inside = false
  for (const raw of text.split("\n")) {
    const line = raw.replace(/\r$/, "")
    if (line.startsWith("## ")) {
      inside = WARNING_HEADING.test(line)
      continue
    }
    if (!inside || !line.startsWith(UNREAD_ITEM)) continue
    const rest = line.slice(UNREAD_ITEM.length)
    const sep = rest.indexOf(": ")
    if (sep < 0) continue
    out.push({
      usecase: unescapeText(rest.slice(0, sep)),
      text: warningTextOf(rest.slice(sep + 2))
    })
  }
  return out
}

/** 警告の文の、ファイルの道の前の区切り */
const FILE_SEP = " — "

/**
 * 警告の文（`<コース>/<シーン> — <ファイル>（<理由>）`）を、目次の 1 行の文にする（docs/specifications/toc.md の 1.5）。
 * ファイルの道は、Markdown のリンク（`[<道>](<道>)`。道に空白か丸括弧があれば、先を `<…>` で囲む）。
 * 形が読めなければ、リンクにせず、文字を外すだけ
 */
function warningLineOf(text: string): string {
  const at = text.indexOf(FILE_SEP)
  const open = text.lastIndexOf("（")
  if (at < 0 || !text.endsWith("）") || open <= at + FILE_SEP.length) return escapeText(text)
  const file = text.slice(at + FILE_SEP.length, open)
  const target = /[\s()]/.test(file) ? `<${file}>` : file
  return `${escapeText(text.slice(0, at + FILE_SEP.length))}[${escapeText(file)}](${target})${escapeText(text.slice(open))}`
}

/** 位置 from から、文字を外していない c の位置。無ければ -1 */
function unescapedIndexOf(text: string, c: string, from: number): number {
  for (let i = from; i < text.length; i++) {
    if (text[i] === "\\") i++
    else if (text[i] === c) return i
  }
  return -1
}

/**
 * 目次の 1 行の文から、警告の文（リンクの無い、今までの文）を読む。リンクがあれば、外す（見える文字を、道にする）。
 * リンクの無い、前の形の文も、同じに読む
 */
function warningTextOf(line: string): string {
  const at = line.indexOf(`${FILE_SEP}[`)
  if (at < 0) return unescapeText(line)
  const start = at + FILE_SEP.length + 1
  const close = unescapedIndexOf(line, "]", start)
  if (close < 0 || line[close + 1] !== "(") return unescapeText(line)
  const end =
    line[close + 2] === "<" ? line.indexOf(">)", close + 3) + 2 : line.indexOf(")", close + 2) + 1
  if (end <= 1) return unescapeText(line)
  return `${unescapeText(line.slice(0, at + FILE_SEP.length))}${unescapeText(line.slice(start, close))}${unescapeText(line.slice(end))}`
}

/** 図のファイル（名前と文） */
export interface TocSource {
  readonly fileName: string
  readonly svg: string
}

type ErrorKind = "uncalled" | "unreached"

const KIND_NAMES: readonly [ErrorKind, string][] = [
  ["uncalled", "呼び出し箇所の無い操作"],
  ["unreached", "入る線の無いシーン"]
]

interface TocEntry {
  readonly fileName: string
  readonly usecase: string
  /** 行の名前（分けた図は、始まりのシーンの名前。分けない図は、ユースケースの名前） */
  readonly name: string
  /** 形の版が違うか、データが読めない */
  readonly stale: boolean
  /** 誤り（種類と `<コース>/<シーンの鍵>`。符号の順） */
  readonly errors: readonly { readonly kind: ErrorKind; readonly scene: string }[]
}

const UNCALLED_PREFIX = `boundary:${UNCALLED}@`

function entryOf(source: TocSource): TocEntry {
  const data = readDiagramData(source.svg)
  if (data === null || data.format !== FORMAT_VERSION) {
    const usecase = data?.usecase ?? source.fileName.split(".")[0] ?? source.fileName
    return { fileName: source.fileName, usecase, name: source.fileName, stale: true, errors: [] }
  }
  const start = data.start
  const name =
    start === null
      ? data.usecase
      : start.includes("/")
        ? start.slice(start.indexOf("/") + 1)
        : start
  const errors: { kind: ErrorKind; scene: string }[] = []
  for (const row of data.rows) {
    if (row.error !== true) continue
    if (row.kind === "boundary" && row.id.startsWith(UNCALLED_PREFIX)) {
      errors.push({ kind: "uncalled", scene: row.id.slice(UNCALLED_PREFIX.length) })
    } else if (row.kind === "control" && row.id.startsWith("control:")) {
      errors.push({ kind: "unreached", scene: row.id.slice("control:".length) })
    }
  }
  errors.sort((a, b) => compareStrings(a.kind, b.kind) || compareStrings(a.scene, b.scene))
  return { fileName: source.fileName, usecase: data.usecase, name, stale: false, errors }
}

/** Markdown の文の中で、意味を持つ文字を外す（表の区切り、リンクの括弧） */
const escapeText = (text: string): string => text.replace(/[\\|[\]]/g, (c) => `\\${c}`)

const link = (text: string, fileName: string, folder = ""): string =>
  `[${escapeText(text)}](${folder === "" ? "" : `${encodeURIComponent(folder)}/`}${encodeURIComponent(fileName)})`

/**
 * 誤りのまとめの行（種類、ユースケース、シーンの順。1 つのシーンが 2 枚以上の図に出れば、リンクを並べる）。
 * folder は、全体の目次で、リンクとユースケースの前に付けるフォルダの名前（フォルダの目次では、空）
 */
function summaryLines(entries: readonly TocEntry[], folder: string): string[] {
  const out: string[] = []
  for (const [kind, heading] of KIND_NAMES) {
    const byScene = new Map<string, { usecase: string; scene: string; files: TocEntry[] }>()
    for (const e of entries) {
      for (const err of e.errors) {
        if (err.kind !== kind) continue
        const key = `${e.usecase}\n${err.scene}`
        const item = byScene.get(key) ?? { usecase: e.usecase, scene: err.scene, files: [] }
        item.files.push(e)
        byScene.set(key, item)
      }
    }
    const items = [...byScene.values()].sort(
      (a, b) => compareStrings(a.usecase, b.usecase) || compareStrings(a.scene, b.scene)
    )
    for (const item of items) {
      const links = item.files.map((f) => link(f.name, f.fileName, folder)).join("、")
      const where = folder === "" ? "" : `${escapeText(folder)} / `
      out.push(
        `- **${heading}**: ${where}${escapeText(item.usecase)}: ${escapeText(item.scene)} — ${links}`
      )
    }
  }
  return out
}

/** 全体の目次の、1 つのフォルダ（根のすぐ下。SPEC 5.4 節） */
export interface RootTocFolder {
  /** フォルダの名前（根からの相対。区切りを含まない） */
  readonly folder: string
  /** そのフォルダの図のファイル */
  readonly sources: readonly TocSource[]
}

/**
 * 全体の目次（根の README.md。SPEC 5.4 節）。フォルダごとの図から作る。日時、ブランチ、コミットは書かない
 * （同じ図からは、1 バイトも違わない）。誤りのまとめ（全部のフォルダの分。種類ごとに、フォルダの順）と、
 * フォルダごとの表（フォルダの目次へのリンク、ユースケースの数、図の枚数、誤りの数）
 */
export function buildRootToc(folders: readonly RootTocFolder[]): string {
  const sorted = [...folders].sort((a, b) => compareStrings(a.folder, b.folder))
  const perFolder = sorted.map((f) => {
    const entries = f.sources
      .map(entryOf)
      .sort(
        (a, b) => compareStrings(a.usecase, b.usecase) || compareStrings(a.fileName, b.fileName)
      )
    return { folder: f.folder, entries, summary: summaryLines(entries, f.folder) }
  })
  const lines: string[] = [TOC_MARK, "# ロバストネス図", ""]
  // 種類ごとに、フォルダの順（フォルダの中は、ユースケース、シーンの順）
  const summary: string[] = []
  for (const [, heading] of KIND_NAMES) {
    for (const f of perFolder) {
      summary.push(...f.summary.filter((l) => l.startsWith(`- **${heading}**: `)))
    }
  }
  if (summary.length === 0) {
    lines.push("## 誤りは、ありません", "")
  } else {
    lines.push(`## 誤り（${summary.length}）`, "", ...summary, "")
  }
  lines.push(
    "## フォルダ",
    "",
    "| フォルダ | ユースケース | 図 | 誤り |",
    "| --- | --- | --- | --- |"
  )
  for (const f of perFolder) {
    const usecases = new Set(f.entries.map((e) => e.usecase)).size
    lines.push(
      `| ${link(f.folder, TOC_FILE, f.folder)} | ${usecases} | ${f.entries.length} | ${f.summary.length} |`
    )
  }
  lines.push("")
  return lines.join("\n")
}

/**
 * まとめの目次（environment のあるときの `<out>/README.md`。SPEC 8.2.1 節）。印、見出し、environment ごとに、その全体の
 * 目次へのリンクを 1 行（渡した順。設定に書いた順）。日時などは書かない（同じ設定からは、1 バイトも違わない）
 */
export function buildEnvironmentsToc(environments: readonly string[]): string {
  const lines: string[] = [TOC_MARK, "# ロバストネス図", ""]
  for (const name of environments) lines.push(`- ${link(name, TOC_FILE, name)}`)
  lines.push("")
  return lines.join("\n")
}

/** 何も作り直さない（警告は、全部を、今の目次から引き継ぐ） */
const KEEP_WARNINGS: TocWarnings = { regenerated: new Set(), lines: [] }

/**
 * 図のファイルの一覧から、目次の文を作る（SPEC 5.3 節）。図の行の、作成、ブランチ、コミットは、`changed`（今回の実行で
 * 中身が変わった図。ファイルの名前から）にあれば、その値。無ければ、`previous`（今の目次の文）の、その図の行の値。
 * どちらにも無ければ「—」。
 * 警告の節は、`warnings` の今回の分と、`previous` の、今回作り直さなかったユースケースの分。並びは、ユースケース、文の順。
 * 1 件も無ければ、節を書かない
 */
export function buildToc(
  sources: readonly TocSource[],
  previous: string | null = null,
  changed: ReadonlyMap<string, TocRowStamp> = new Map(),
  warnings: TocWarnings = KEEP_WARNINGS
): string {
  const before = previousRowStamps(previous)
  const entries = sources
    .map(entryOf)
    .sort((a, b) => compareStrings(a.usecase, b.usecase) || compareStrings(a.fileName, b.fileName))
  const lines: string[] = [TOC_MARK, "# ロバストネス図", ""]

  // 誤りのまとめ: 種類、ユースケース、シーンの順。1 つのシーンが 2 枚以上の図に出れば、リンクを並べる
  const summary = summaryLines(entries, "")
  if (summary.length === 0) {
    lines.push("## 誤りは、ありません", "")
  } else {
    lines.push(`## 誤り（${summary.length}）`, "", ...summary, "")
  }

  // 警告（SPEC 5.3 節。読めなかった式）。行の番号は書かない
  const warningList = [
    ...tocWarnings(previous).filter((w) => !warnings.regenerated.has(w.usecase)),
    ...warnings.lines
  ].sort((a, b) => compareStrings(a.usecase, b.usecase) || compareStrings(a.text, b.text))
  if (warningList.length > 0) {
    lines.push(
      `## 警告（${warningList.length}）`,
      "",
      ...warningList.map((w) => `${UNREAD_ITEM}${escapeText(w.usecase)}: ${warningLineOf(w.text)}`),
      ""
    )
  }

  // ユースケースごとの節
  const usecases = [...new Set(entries.map((e) => e.usecase))]
  for (const usecase of usecases) {
    lines.push(
      `## ${escapeText(usecase)}`,
      "",
      "| 図 | 誤り | 作成 | ブランチ | コミット |",
      "| --- | --- | --- | --- | --- |"
    )
    for (const e of entries.filter((x) => x.usecase === usecase)) {
      const note = e.stale
        ? "作り直しが要る（図の形の版が違うか、データが読めない）"
        : e.errors.length === 0
          ? ""
          : `NG: ${KIND_NAMES.flatMap(([kind, heading]) => {
              const scenes = e.errors.filter((x) => x.kind === kind).map((x) => x.scene)
              return scenes.length === 0 ? [] : [`${heading}: ${scenes.join("、")}`]
            })
              .map(escapeText)
              .join("。")}`
      const stamp = changed.get(e.fileName) ?? before.get(e.fileName) ?? UNKNOWN_STAMP
      const stampCells = [stamp.time, stamp.branch, stamp.commit].map(escapeText).join(" | ")
      lines.push(
        `| ${link(e.name, e.fileName)} |${note === "" ? "" : ` ${note}`} | ${stampCells} |`
      )
    }
    lines.push("")
  }
  return lines.join("\n")
}
