/**
 * `visualize` と、environment の見出しの、標準出力の文（visualize-update-check.md の 1.1、config-file.md の environment の節）。
 * 形は `scaffold` と同じ（木、ラベル、色、数の行。scaffold-typescript.md の 5 節）
 */
import { scaffoldFileLine, scaffoldLabel, treeLines, type ScaffoldStyle } from "./scaffold.js"

/** 1 つのシナリオの結果（作ったか、図がもうあって飛ばしたか） */
export interface VisualizeUsecaseReport {
  /** ドメインの名前。ドメインの無い流し方では null（木の 1 段めを省く） */
  readonly domain: string | null
  /** ユースケースの名前 */
  readonly usecase: string
  /** gen: 図を作った。exists: 図がもうあるので、作らなかった */
  readonly label: "gen" | "exists"
  /** 図のファイルの道（作った図か、今ある図。操作ごとに分かれた図は、図の数だけ） */
  readonly paths: readonly string[]
}

/** 図がもうあるシナリオを飛ばしたときの、案内の文 */
export const VISUALIZE_EXISTS_NOTICE =
  'Scenarios that already have diagrams were left as they are (run "robustive update" to regenerate them)'

/**
 * `visualize` の言う文（visualize-update-check.md の 1.1）: ドメインごとの木（その下に、図のファイルごとの
 * `[gen]: <道>` か `[exists]: <道>`）、空行、数の行（`[gen] <数>, [exists] <数>`。ファイルの数）。`[exists]` が 1 つでも
 * あれば、その下に 1 度だけ `[INFO]: …`。シナリオが 1 つも無ければ、数の行から
 */
export function formatVisualize(
  reports: readonly VisualizeUsecaseReport[],
  style: ScaffoldStyle = { color: false }
): string {
  const tree = treeLines(
    reports.map((r) => ({
      domain: r.domain,
      name: r.usecase,
      lines: r.paths.map((p) => scaffoldFileLine(r.label, p, style))
    }))
  )
  const count = (label: VisualizeUsecaseReport["label"]): number =>
    reports.filter((r) => r.label === label).reduce((n, r) => n + r.paths.length, 0)
  const exists = count("exists")
  const lines = [
    ...(tree.length > 0 ? [...tree, ""] : []),
    `${scaffoldLabel("gen", style)} ${count("gen")}, ${scaffoldLabel("exists", style)} ${exists}`
  ]
  if (exists > 0) lines.push(`${scaffoldLabel("INFO", style)}: ${VISUALIZE_EXISTS_NOTICE}`)
  return `${lines.join("\n")}\n`
}

/**
 * environment の見出し（config-file.md の environment の節）。`scaffold` の `# backend: Java` と同じ形: 見出しのあとに空行。
 * 2 つめからの見出し（first でない）は、前にも空行
 */
export const environmentHeading = (name: string, first: boolean): string =>
  `${first ? "" : "\n"}# environment: ${name}\n\n`

/**
 * フロントが 2 つ以上のときの、フロント（`# frontend: <名前>`）とバックエンド（`# backend: <名前>`）の見出し
 * （projects.md の 8 節）。environment の見出しと同じ形
 */
export const projectHeading = (
  side: "frontend" | "backend",
  name: string,
  first: boolean
): string => `${first ? "" : "\n"}# ${side}: ${name}\n\n`
