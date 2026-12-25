import type { DiagramData } from "./data.js"
import { isSameScreenLabel, isUncalledLabel, UNCALLED } from "./diagram.js"
import { compareStrings, copyBaseOf, type NodeKind } from "./model.js"
import { treeLines } from "./scaffold.js"

/**
 * 基準（コミットされた図と目次）と、今の定義とコードから作った図の中身を、ユースケースごとに比べ、違いを種類に分ける
 * （SPEC 1.5 節、8.4 節）。文の処理だけ（ファイルも、端末も読まない）。
 * 比べるのは、図の中身（記号、線、エンティティの組。データの行）と、赤と、警告（読めなかった式）。位置と絵の文は、比べない。
 * 分けた図のファイル（SPEC 5.1 節）は、ユースケースの分を合わせてから比べる（分け方の違いそのものは、違いにしない）。
 * 違いの文は、英語（SPEC 8 節。コンソールに出す文）。定義とコードから来る名前は、そのまま
 */

/** 違いの種類（SPEC 1.5 節の表） */
export type DiffLabel = "regressed" | "deviated" | "resolved" | "unchanged"

/** ユースケースの行のラベルを決める、重さの順（重いものから） */
export const DIFF_WEIGHT: readonly DiffLabel[] = ["regressed", "deviated", "resolved", "unchanged"]

/** 1 つのユースケースの違いの行の、並びの順（SPEC 8.4 節の例の順） */
const LINE_ORDER: readonly DiffLabel[] = ["regressed", "resolved", "deviated", "unchanged"]

/** まとめの行の、ラベルの順（SPEC 8.4 節の例の順） */
const SUMMARY_ORDER: readonly DiffLabel[] = ["resolved", "deviated", "regressed", "unchanged"]

/** 1 つのユースケースの、基準と今 */
export interface BaselineInput {
  readonly usecase: string
  /** 基準の図のデータ（そのユースケースの、読めた図の全部）。基準の図が無ければ null */
  readonly baseline: readonly DiagramData[] | null
  /** 基準の図に、読めないファイルがあるか（あれば、図の中身と赤は、比べない。読めないことは、呼ぶ側が言う） */
  readonly unreadable?: boolean
  /** 今の定義とコードから作った図のデータ。定義が無くなったユースケースは null */
  readonly current: readonly DiagramData[] | null
  /** 基準の目次にある、そのユースケースの警告（1 件 1 文。同じ文が 2 つあれば、2 件） */
  readonly baselineWarnings: readonly string[]
  /** 今の警告（同じ形の文） */
  readonly currentWarnings: readonly string[]
  /** 定義が無くなったユースケースの、残っている図のファイルの名前（current が null のときに言う） */
  readonly files?: readonly string[]
}

/** 違いの 1 行 */
export interface Difference {
  readonly label: Exclude<DiffLabel, "unchanged">
  /** 何が、どう変わったか */
  readonly text: string
}

/** 1 つのユースケースの結果 */
export interface UsecaseComparison {
  readonly usecase: string
  /** 違いのうち、いちばん重いもの。違いが無ければ unchanged */
  readonly label: DiffLabel
  /** 違いの行（ラベル、違いの種類、id の順） */
  readonly differences: readonly Difference[]
}

interface NodeInfo {
  readonly kind: NodeKind
  readonly label: string
  readonly error: boolean
}

interface EdgeInfo {
  readonly from: string
  readonly to: string
  /** 線の文字（重なり無し。符号の順） */
  readonly labels: readonly string[]
  readonly basics: boolean
}

/** ユースケースの図の中身（分けた図を合わせ、分けた記号は 1 つめの id に読み替えたもの） */
interface Content {
  /** 記号（エンティティを除く）。id から */
  readonly nodes: ReadonlyMap<string, NodeInfo>
  /** 線（エンティティへの線を除く）。`<元>-><先>` から */
  readonly edges: ReadonlyMap<string, EdgeInfo>
  /** エンティティの組（コントロールと、エンティティの名前）。`<コントロール>\0<名前>` から */
  readonly links: ReadonlyMap<string, { readonly control: string; readonly entity: string }>
}

const baseId = (id: string): string => copyBaseOf(id) ?? id
const edgeKey = (from: string, to: string): string => `${from}->${to}`

function contentOf(list: readonly DiagramData[]): Content {
  const nodes = new Map<string, NodeInfo>()
  const edges = new Map<string, EdgeInfo>()
  const links = new Map<string, { control: string; entity: string }>()
  for (const data of list) {
    for (const row of data.rows) {
      if (row.kind === "label") continue
      if (row.kind === "entity") {
        for (const control of row.for ?? []) {
          const entity = row.label ?? row.id
          links.set(`${baseId(control)}\0${entity}`, { control: baseId(control), entity })
        }
        continue
      }
      if (row.kind === "edge") {
        if (row.from === undefined || row.to === undefined) continue
        const from = baseId(row.from)
        const to = baseId(row.to)
        const key = edgeKey(from, to)
        const before = edges.get(key)
        const labels = new Set([...(before?.labels ?? []), ...(row.labels ?? [])])
        edges.set(key, {
          from,
          to,
          labels: [...labels].sort(compareStrings),
          basics: (before?.basics ?? false) || row.basics === true
        })
        continue
      }
      const id = baseId(row.id)
      const before = nodes.get(id)
      nodes.set(id, {
        kind: row.kind,
        label: before?.label ?? row.label ?? id,
        error: (before?.error ?? false) || row.error === true
      })
    }
  }
  return { nodes, edges, links }
}

type RedKind = "uncalled" | "unreached"

const RED_HEADING: Readonly<Record<RedKind, string>> = {
  uncalled: "operation with no call site",
  unreached: "scene with no incoming edge"
}

const UNCALLED_PREFIX = `boundary:${UNCALLED}@`

/** 赤（SPEC 5.2 節）。`<種類>\0<シーン>` から、種類、シーン、記号の id */
function redOf(content: Content): Map<string, { kind: RedKind; scene: string; id: string }> {
  const out = new Map<string, { kind: RedKind; scene: string; id: string }>()
  for (const [id, node] of content.nodes) {
    if (!node.error) continue
    if (node.kind === "boundary" && id.startsWith(UNCALLED_PREFIX)) {
      const scene = id.slice(UNCALLED_PREFIX.length)
      out.set(`uncalled\0${scene}`, { kind: "uncalled", scene, id })
    } else if (node.kind === "control" && id.startsWith("control:")) {
      const scene = id.slice("control:".length)
      out.set(`unreached\0${scene}`, { kind: "unreached", scene, id })
    }
  }
  return out
}

/** 仮のバウンダリ（「呼び出し箇所なし」と「（元の画面）」。英語のシナリオの形も。SPEC 4.10 節）か */
const isProvisional = (node: NodeInfo): boolean =>
  node.kind === "boundary" && (isUncalledLabel(node.label) || isSameScreenLabel(node.label))

const KIND_NAME: Readonly<Record<string, string>> = {
  actor: "actor",
  boundary: "boundary",
  control: "control",
  entity: "entity"
}

/** 記号の、線の端としての名前（コントロールは、シーンの鍵。ほかは、記号の名前。仮のバウンダリには、シーンを添える） */
function endName(id: string, node: NodeInfo | undefined): string {
  if (node === undefined) return id
  if (node.kind === "control") return id.slice(id.indexOf("/") + 1)
  return isProvisional(node) ? `${node.label} (${provisionalScene(id)})` : node.label
}

/** 記号の、1 つの記号としての名前（コントロールは、`<コース>/<シーンの鍵>`） */
function nodeName(id: string, node: NodeInfo): string {
  const name = node.kind === "control" ? id.slice("control:".length) : endName(id, node)
  return `${KIND_NAME[node.kind] ?? node.kind} ${name}`
}

/** 仮のバウンダリの id から、シーン（`boundary:呼び出し箇所なし@<シーン>`、`boundary:<シーン>`） */
function provisionalScene(id: string): string {
  const at = id.indexOf("@")
  return at >= 0 ? id.slice(at + 1) : id.slice("boundary:".length)
}

const sameList = (a: readonly string[], b: readonly string[]): boolean =>
  a.length === b.length && a.every((x, i) => x === b[i])

/** 違いの行（並べる前）。kind は、違いの種類の順。id は、その中の順 */
interface Line extends Difference {
  readonly kind: number
  readonly id: string
}

/**
 * before にあって after に無い、仮のバウンダリ p と、after の、名前のあるバウンダリ n の組で、p につながる線の全部を、
 * n につなぎ替えたものが、after で、新しくできた（か、その線の文字を新しく持つ）もの。言い終えた線は doneEdges に、
 * 組の p と、before に無い n は doneNodes に足す
 */
function replacements(
  before: Content,
  after: Content,
  doneNodes: Set<string>,
  doneEdges: Set<string>
): { p: string; n: string }[] {
  const out: { p: string; n: string }[] = []
  const provisional = [...before.nodes]
    .filter(([id, node]) => isProvisional(node) && !after.nodes.has(id))
    .sort(([a], [b]) => compareStrings(a, b))
  const named = [...after.nodes]
    .filter(([, node]) => node.kind === "boundary" && !isProvisional(node))
    .sort(([a], [b]) => compareStrings(a, b))
  for (const [p] of provisional) {
    const touching = [...before.edges.values()].filter((e) => e.from === p || e.to === p)
    if (touching.length === 0) continue
    const swap = (e: EdgeInfo, n: string): string =>
      edgeKey(e.from === p ? n : e.from, e.to === p ? n : e.to)
    /** つなぎ替えた線が、after で、その線の文字を新しく持つか */
    const gained = (e: EdgeInfo, n: string): boolean => {
      const a = after.edges.get(swap(e, n))
      if (a === undefined || !e.labels.every((l) => a.labels.includes(l))) return false
      const b = before.edges.get(swap(e, n))
      return (
        b === undefined || (e.labels.length > 0 && e.labels.every((l) => !b.labels.includes(l)))
      )
    }
    const found = named.find(([n]) => touching.every((e) => gained(e, n)))
    if (found === undefined) continue
    const [n] = found
    doneNodes.add(p)
    if (!before.nodes.has(n)) doneNodes.add(n)
    for (const e of touching) {
      doneEdges.add(edgeKey(e.from, e.to))
      const key = swap(e, n)
      const b = before.edges.get(key)
      const a = after.edges.get(key)
      const merged = [...new Set([...(b?.labels ?? []), ...e.labels])].sort(compareStrings)
      if (b === undefined || (a !== undefined && sameList(a.labels, merged))) doneEdges.add(key)
    }
    out.push({ p, n })
  }
  return out
}

/** 図の中身と、赤の違い */
function contentLines(base: Content, cur: Content): Line[] {
  const lines: Line[] = []
  /** 言い終えた記号と線（同じものを、2 度言わない） */
  const doneNodes = new Set<string>()
  const doneEdges = new Set<string>()
  const nodeOf = (id: string): NodeInfo | undefined => cur.nodes.get(id) ?? base.nodes.get(id)
  const edgeName = (e: EdgeInfo): string =>
    `${endName(e.from, nodeOf(e.from))} → ${endName(e.to, nodeOf(e.to))}`

  // 仮のバウンダリが、名前のあるバウンダリに置き換わった（それにつながる線の入れ替わりを含む）。逆向き（名前のある
  // バウンダリが、仮のバウンダリに置き換わった）も、1 つの違いとして言う
  for (const forward of [true, false]) {
    const [before, after] = forward ? [base, cur] : [cur, base]
    for (const { p, n } of replacements(before, after, doneNodes, doneEdges)) {
      const pNode = before.nodes.get(p)
      const nNode = after.nodes.get(n)
      if (pNode === undefined || nNode === undefined) continue
      // 呼び出し箇所なしは、赤の増減として言う（下）
      if (!isSameScreenLabel(pNode.label)) continue
      lines.push(
        forward
          ? {
              label: "resolved",
              kind: 2,
              id: p,
              text: `placeholder boundary replaced by a screen: ${endName(p, pNode)} → ${nNode.label}`
            }
          : {
              label: "deviated",
              kind: 2,
              id: p,
              text: `screen replaced by a placeholder boundary: ${nNode.label} → ${endName(p, pNode)}`
            }
      )
    }
  }

  // 赤の増減（呼び出し箇所の無い操作、入る線の無いシーン。SPEC 5.2 節）
  const baseRed = redOf(base)
  const curRed = redOf(cur)
  for (const [key, red] of curRed) {
    if (baseRed.has(key)) continue
    lines.push({
      label: "regressed",
      kind: red.kind === "uncalled" ? 0 : 1,
      id: red.id,
      text: `${RED_HEADING[red.kind]}: ${red.scene}`
    })
    doneNodes.add(red.id)
    for (const [k, e] of cur.edges) {
      // 呼び出し箇所なしにつながる、増えた線。入る線の無いシーンへ入っていた、減った線
      if (red.kind === "uncalled" && (e.from === red.id || e.to === red.id) && !base.edges.has(k))
        doneEdges.add(k)
    }
    if (red.kind === "unreached") {
      for (const [k, e] of base.edges) if (e.to === red.id && !cur.edges.has(k)) doneEdges.add(k)
    }
  }
  for (const [key, red] of baseRed) {
    if (curRed.has(key)) continue
    lines.push({
      label: "resolved",
      kind: red.kind === "uncalled" ? 0 : 1,
      id: red.id,
      text: `${RED_HEADING[red.kind]}: ${red.scene}`
    })
    if (red.kind === "uncalled") {
      // 呼び出し箇所なしの記号は、赤そのもの（つながる線は、置き換わったときだけ、上で言い終えている）
      doneNodes.add(red.id)
    } else if (cur.nodes.has(red.id)) {
      // 入る線の無かったシーンに、線が入った（その線は、埋まったこととして言う）
      doneNodes.add(red.id)
      for (const [k, e] of cur.edges) if (e.to === red.id && !base.edges.has(k)) doneEdges.add(k)
    }
  }

  // 残りの、記号の違い
  const nodeIds = [...new Set([...base.nodes.keys(), ...cur.nodes.keys()])].sort(compareStrings)
  for (const id of nodeIds) {
    if (doneNodes.has(id)) continue
    const b = base.nodes.get(id)
    const c = cur.nodes.get(id)
    if (b === undefined && c !== undefined) {
      lines.push({ label: "deviated", kind: 3, id, text: `symbol added: ${nodeName(id, c)}` })
    } else if (c === undefined && b !== undefined) {
      lines.push({ label: "deviated", kind: 3, id, text: `symbol removed: ${nodeName(id, b)}` })
    } else if (b !== undefined && c !== undefined && b.label !== c.label) {
      lines.push({
        label: "deviated",
        kind: 3,
        id,
        text: `renamed: ${KIND_NAME[c.kind] ?? c.kind} ${b.label} → ${c.label}`
      })
    }
  }

  // 残りの、線の違い
  const edgeKeys = [...new Set([...base.edges.keys(), ...cur.edges.keys()])].sort(compareStrings)
  for (const key of edgeKeys) {
    if (doneEdges.has(key)) continue
    const b = base.edges.get(key)
    const c = cur.edges.get(key)
    if (b === undefined && c !== undefined) {
      lines.push({ label: "deviated", kind: 4, id: key, text: `edge added: ${edgeName(c)}` })
    } else if (c === undefined && b !== undefined) {
      lines.push({ label: "deviated", kind: 4, id: key, text: `edge removed: ${edgeName(b)}` })
    } else if (b !== undefined && c !== undefined) {
      if (sameList(b.labels, c.labels) && b.basics === c.basics) continue
      const what: string[] = []
      if (!sameList(b.labels, c.labels)) {
        const text = (l: readonly string[]): string => (l.length === 0 ? "none" : l.join(" / "))
        what.push(`label: ${text(b.labels)} → ${text(c.labels)}`)
      }
      if (b.basics !== c.basics) {
        what.push(c.basics ? "now on the basic course" : "no longer on the basic course")
      }
      lines.push({
        label: "deviated",
        kind: 4,
        id: key,
        text: `edge changed: ${edgeName(c)} (${what.join("; ")})`
      })
    }
  }

  // エンティティの組の違い
  const linkKeys = [...new Set([...base.links.keys(), ...cur.links.keys()])].sort(compareStrings)
  for (const key of linkKeys) {
    const b = base.links.get(key)
    const c = cur.links.get(key)
    if (b !== undefined && c !== undefined) continue
    const link = c ?? b
    if (link === undefined) continue
    const name = `${endName(link.control, nodeOf(link.control))} → ${link.entity}`
    lines.push({
      label: "deviated",
      kind: 5,
      id: key,
      text: `${c !== undefined ? "entity edge added" : "entity edge removed"}: ${name}`
    })
  }
  return lines
}

/** 警告の増減（同じ文は、数で比べる）。比べるのと並べるのは、目次の文で。出す文だけを、shown で変える */
function warningLines(
  base: readonly string[],
  cur: readonly string[],
  shown: (warning: string) => string
): Line[] {
  const count = (list: readonly string[]): Map<string, number> => {
    const m = new Map<string, number>()
    for (const w of list) m.set(w, (m.get(w) ?? 0) + 1)
    return m
  }
  const b = count(base)
  const c = count(cur)
  const lines: Line[] = []
  for (const text of [...new Set([...b.keys(), ...c.keys()])].sort(compareStrings)) {
    const diff = (c.get(text) ?? 0) - (b.get(text) ?? 0)
    for (let i = 0; i < Math.abs(diff); i++) {
      lines.push({
        label: diff > 0 ? "regressed" : "resolved",
        kind: 6,
        id: text,
        text: `unread scene expression: ${shown(text)}`
      })
    }
  }
  return lines
}

/** 1 つのユースケースを比べる */
function compareUsecase(
  input: BaselineInput,
  shown: (warning: string) => string
): UsecaseComparison {
  const lines: Line[] = []
  if (input.current === null) {
    const files = input.files ?? []
    lines.push({
      label: "deviated",
      kind: 8,
      id: "",
      text: `diagram remains for a use case with no definition${files.length === 0 ? "" : `: ${files.join(", ")}`}`
    })
  } else if (input.baseline === null) {
    lines.push({ label: "deviated", kind: 7, id: "", text: "no diagram yet" })
  } else if (input.unreadable !== true) {
    lines.push(...contentLines(contentOf(input.baseline), contentOf(input.current)))
  }
  lines.push(...warningLines(input.baselineWarnings, input.currentWarnings, shown))
  lines.sort(
    (a, b) =>
      LINE_ORDER.indexOf(a.label) - LINE_ORDER.indexOf(b.label) ||
      a.kind - b.kind ||
      compareStrings(a.id, b.id) ||
      compareStrings(a.text, b.text)
  )
  const label = DIFF_WEIGHT.find((l) => lines.some((x) => x.label === l)) ?? "unchanged"
  return {
    usecase: input.usecase,
    label,
    differences: lines.map(({ label: l, text }) => ({ label: l, text }))
  }
}

/**
 * ユースケースごとに比べる（ユースケースの名前の順。D-5）。shown は、警告の違いの行に出す文（目次の文から）。比べる中身と
 * ラベルは変えない。既定は、目次の文のまま
 */
export function compareBaseline(
  inputs: readonly BaselineInput[],
  shown: (warning: string) => string = (warning) => warning
): UsecaseComparison[] {
  return inputs
    .map((input) => compareUsecase(input, shown))
    .sort((a, b) => compareStrings(a.usecase, b.usecase))
}

/** ラベルごとの、ユースケースの数 */
export function comparisonCounts(list: readonly UsecaseComparison[]): Record<DiffLabel, number> {
  const counts: Record<DiffLabel, number> = {
    regressed: 0,
    deviated: 0,
    resolved: 0,
    unchanged: 0
  }
  for (const u of list) counts[u.label]++
  return counts
}

/** ラベルの色（ANSI。SPEC 1.5 節: resolved 緑、deviated 黄、regressed 赤、unchanged 水色） */
const COLOR: Readonly<Record<DiffLabel, string>> = {
  resolved: "32",
  deviated: "33",
  regressed: "31",
  unchanged: "36"
}

/** 角括弧を含むラベルの文字（`[deviated]` など。color なら、その文字だけに色を付ける。scaffold のラベルと同じ） */
export function paintLabel(label: DiffLabel, color: boolean): string {
  return color ? `\u001b[${COLOR[label]}m[${label}]\u001b[0m` : `[${label}]`
}

/** 比べの文の、1 つのユースケース（ドメインと、比べた結果と、「まだ書いていない」の印の行） */
export interface ComparisonReport {
  /** ドメインの名前。ドメインの無い流し方では null（木の 1 段めを省く） */
  readonly domain: string | null
  readonly comparison: UsecaseComparison
  /** 「まだ書いていない」の印の、`[pending]: ` のあとの文（SPEC 8.4 節。check だけが渡す。pendingLines が作る） */
  readonly pending?: readonly string[]
  /**
   * check --project <バックエンド> の木に出す、その側の根の下のファイルの、新しい読めなかった式の違いの文（`[regressed]: ` の
   * あと。projects.md の 10.1 節）。formatPendingOnly だけが使う
   */
  readonly regressedInView?: readonly string[]
}

/** 「まだ書いていない」の印の行と、数の行のラベル */
const PENDING_LABEL = "[pending]"

/** check の直し方の 1 行（SPEC 8.4 節。resolved か deviated があるとき、数の行のあとに） */
export const UPDATE_HINT =
  '[INFO]: Run "robustive update" with the same arguments to regenerate the diagrams'

/**
 * check --project <バックエンド> の文（projects.md の 10 節）: ドメインの木に、[pending] の行（と、バックエンドの根の下の、新しい
 * 読めなかった式の [regressed] の行。10.1 節）のあるユースケースだけを、1 度ずつ
 * （同じドメインとユースケースが、いくつかの組に出ても、初めの 1 つ）。違いの行は、出さない。木のあとに空行と、数の行
 * `[pending] <数>`（木が無ければ、数の行だけ）
 */
export function formatPendingOnly(reports: readonly ComparisonReport[]): string {
  const seen = new Set<string>()
  const usecases: { domain: string | null; name: string; lines: string[] }[] = []
  let marks = 0
  for (const { domain, comparison, pending = [], regressedInView = [] } of reports) {
    const key = `${domain ?? ""}\0${comparison.usecase}`
    if ((pending.length === 0 && regressedInView.length === 0) || seen.has(key)) continue
    seen.add(key)
    marks += pending.length
    usecases.push({
      domain,
      name: comparison.usecase,
      lines: [
        ...regressedInView.map((r) => `${paintLabel("regressed", false)}: ${r}`),
        ...pending.map((p) => `${PENDING_LABEL}: ${p}`)
      ]
    })
  }
  const tree = treeLines(usecases)
  return `${[...(tree.length > 0 ? [...tree, ""] : []), `${PENDING_LABEL} ${marks}`].join("\n")}\n`
}

/**
 * 比べの文（SPEC 8.4 節の出し方）。形は scaffold と同じ: ドメインごとの木に、ユースケースを並べ、その下に、違いを 1 つ
 * 1 行（`[<ラベル>]: <文>`）。違いの無いユースケースは `[unchanged]` の 1 行。そのあとに、「まだ書いていない」の印の行
 * （`[pending]: <文>`）。木のあとに空行と、数の行（`[resolved] <数>, [deviated] <数>, [regressed] <数>, [unchanged] <数>`。
 * ユースケースの数。印が 1 つでもあれば、`, [pending] <数>` を足す）。ユースケースが無ければ、数の行から。
 * color なら、ラベルの文字だけに色を付ける（[pending] には、付けない）
 */
export function formatComparison(reports: readonly ComparisonReport[], color: boolean): string {
  let marks = 0
  const tree = treeLines(
    reports.map(({ domain, comparison: u, pending = [] }) => {
      marks += pending.length
      return {
        domain,
        name: u.usecase,
        lines: [
          ...(u.differences.length === 0
            ? [paintLabel("unchanged", color)]
            : u.differences.map((d) => `${paintLabel(d.label, color)}: ${d.text}`)),
          ...pending.map((p) => `${PENDING_LABEL}: ${p}`)
        ]
      }
    })
  )
  const counts = comparisonCounts(reports.map((r) => r.comparison))
  const summary = SUMMARY_ORDER.map((l) => `${paintLabel(l, color)} ${counts[l]}`)
  if (marks > 0) summary.push(`${PENDING_LABEL} ${marks}`)
  const lines = [...(tree.length > 0 ? [...tree, ""] : []), summary.join(", ")]
  return `${lines.join("\n")}\n`
}
