import { readDiagramData } from "./data.js"
import { UNCALLED } from "./diagram.js"
import { compareStrings } from "./model.js"
import { FORMAT_VERSION } from "./svg.js"

/**
 * 図の目次（SPEC 5.3 節）。出力先のフォルダにある図のファイルの文から、Markdown の目次を作る。
 * 文の処理だけ（フォルダも、時刻も、git も読まない）。同じファイルの一覧からは、作った日時と元の行を除いて、
 * 1 バイトも違わない文になる
 */

/** 目次のファイルの名前 */
export const TOC_FILE = "README.md"

/** 目次の 1 行め（この印の無い README.md は、人の文書として、書き換えない） */
export const TOC_MARK = "<!-- robustive-d: この目次は、generate が作る。手で直さない -->"

/** 目次の文か（1 行めが印か） */
export function isToc(text: string): boolean {
  return text.split("\n")[0]?.replace(/\r$/, "") === TOC_MARK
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
 * 目次の、作った日時と元の行（SPEC 5.3 節）。値は、外から受ける（ここでは時刻も git も読まない）。
 * この 1 行だけは、流すたびに変わる（同じ入力から同じ出力、の決まりの外）
 */
export interface TocStamp {
  /** 日時の文（`formatStampTime` で作る。分まで、時差つき） */
  readonly time: string
  /** git の管理の外、または git が使えないときは null */
  readonly git: TocGit | null
}

const STAMP_HEAD = "作成: "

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

/** 作った日時と元の行 */
export function stampLine(stamp: TocStamp): string {
  const git = stamp.git
  if (git === null) return `${STAMP_HEAD}${stamp.time} / ブランチ: （git の管理の外）`
  const branch = git.branch ?? "（ブランチなし）"
  const dirty = git.dirty ? "（未コミットの変更あり）" : ""
  return `${STAMP_HEAD}${stamp.time} / ブランチ: ${branch} / コミット: ${git.hash}${dirty}`
}

/**
 * 目次の文から、作った日時と元の行（と、そのあとの空行）を除く。`check` と試験が、残りを比べるのに使う。
 * その行が無ければ、null
 */
export function withoutStamp(text: string): string | null {
  const lines = text.split("\n")
  // 印、見出し、空行、作成の行、空行
  if (!(lines[3] ?? "").startsWith(STAMP_HEAD) || lines[4] !== "") return null
  return [...lines.slice(0, 3), ...lines.slice(5)].join("\n")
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

const link = (text: string, fileName: string): string =>
  `[${escapeText(text)}](${encodeURIComponent(fileName)})`

/** 図のファイルの一覧から、目次の文を作る（SPEC 5.3 節） */
export function buildToc(sources: readonly TocSource[], stamp: TocStamp | null = null): string {
  const entries = sources
    .map(entryOf)
    .sort((a, b) => compareStrings(a.usecase, b.usecase) || compareStrings(a.fileName, b.fileName))
  const lines: string[] = [TOC_MARK, "# ロバストネス図", ""]
  if (stamp !== null) lines.push(stampLine(stamp), "")

  // 誤りのまとめ: 種類、ユースケース、シーンの順。1 つのシーンが 2 枚以上の図に出れば、リンクを並べる
  const summary: string[] = []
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
      const links = item.files.map((f) => link(f.name, f.fileName)).join("、")
      summary.push(
        `- **${heading}**: ${escapeText(item.usecase)}: ${escapeText(item.scene)} — ${links}`
      )
    }
  }
  if (summary.length === 0) {
    lines.push("## 誤りは、ありません", "")
  } else {
    lines.push(`## 誤り（${summary.length}）`, "", ...summary, "")
  }

  // ユースケースごとの節
  const usecases = [...new Set(entries.map((e) => e.usecase))]
  for (const usecase of usecases) {
    lines.push(`## ${escapeText(usecase)}`, "", "| 図 | 誤り |", "| --- | --- |")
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
      lines.push(`| ${link(e.name, e.fileName)} |${note === "" ? "" : ` ${note}`} |`)
    }
    lines.push("")
  }
  return lines.join("\n")
}
