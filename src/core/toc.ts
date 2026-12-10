import { readDiagramData } from "./data.js"
import { UNCALLED } from "./diagram.js"
import { compareStrings } from "./model.js"
import { FORMAT_VERSION } from "./svg.js"

/**
 * 図の目次（SPEC 5.3 節）。出力先のフォルダにある図のファイルの文から、Markdown の目次を作る。
 * 文の処理だけ（フォルダは読まない）。同じファイルの一覧からは、1 バイトも違わない文になる
 */

/** 目次のファイルの名前 */
export const TOC_FILE = "README.md"

/** 目次の 1 行め（この印の無い README.md は、人の文書として、書き換えない） */
export const TOC_MARK = "<!-- robustive-d: この目次は、generate が作る。手で直さない -->"

/** 目次の文か（1 行めが印か） */
export function isToc(text: string): boolean {
  return text.split("\n")[0]?.replace(/\r$/, "") === TOC_MARK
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
export function buildToc(sources: readonly TocSource[]): string {
  const entries = sources
    .map(entryOf)
    .sort((a, b) => compareStrings(a.usecase, b.usecase) || compareStrings(a.fileName, b.fileName))
  const lines: string[] = [TOC_MARK, "# ロバストネス図", ""]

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
