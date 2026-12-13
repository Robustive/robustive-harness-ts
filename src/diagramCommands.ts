import { readFileSync, writeFileSync } from "node:fs"
import {
  DEFAULT_MAX_WIDTH,
  diagramWarnings,
  edgeLabelId,
  moveLabel,
  moveNode,
  moveTrier,
  nameSide,
  readDiagramFile,
  setNameSide,
  shellQuote,
  toggleNode,
  toggleOf,
  warningCount,
  warningLine,
  warningHint,
  type DiagramFileModel,
  type DiagramWarning,
  type MoveResult,
  type NameSide
} from "./core/index.js"
import type { Io } from "./command.js"

/**
 * 図を見る・直すコマンド（SPEC 8.1 節）。図のファイルだけを読む（定義とコードは、読まない）。
 * 直すのは、エディタと同じ関数（src/core/edit.ts）を通すので、エディタで同じ操作をした結果と、1 バイトも違わない
 */

export const DIAGRAM_COMMANDS = ["show", "move", "label", "name", "split", "merge"] as const
export type DiagramCommand = (typeof DIAGRAM_COMMANDS)[number]

export const DIAGRAM_USAGE = `        robustive-d show <図のファイル…> [--json] [--max-width <数>]
        robustive-d move <図> <記号の id> <列>,<行>
        robustive-d label <図> <線の id> <t>
        robustive-d name <図> <記号の id> below|above|left|right
        robustive-d split <図> <記号の id>
        robustive-d merge <図> <記号の id>

  show                           図の中身（大きさ、記号、線、警告と直し方の手がかり）を出す。--json で、機械が読める形
  move                           記号を、升（左上。0 から）へ動かす
  label                          線の文字を、線に沿って動かす（t は 0.2 から 0.8、0.05 刻み）
  name                           記号の名前の側を変える
  split / merge                  アクター、終わりのシーンを、分ける／まとめる（まとめるのは、同じ名前の全部を 1 つめへ）
                                 直すコマンドは、図のファイルを書き換え、警告の数の前と後を出す。置けないときは、
                                 書き換えずに、理由を出して 1
`

class UsageError extends Error {}

const SIDES: readonly NameSide[] = ["below", "above", "left", "right"]
const CELL = /^-?\d+,-?\d+$/
const NUMBER = /^-?\d+(\.\d+)?$/

interface Parsed {
  readonly positional: readonly string[]
  readonly json: boolean
  readonly maxWidth: number
}

function parse(command: DiagramCommand, args: readonly string[]): Parsed {
  const positional: string[] = []
  let json = false
  let maxWidth: number | null = null
  for (let i = 0; i < args.length; i++) {
    const arg = args[i] ?? ""
    if (arg === "--json" && command === "show") {
      json = true
    } else if (arg === "--max-width" || arg.startsWith("--max-width=")) {
      const value = arg.includes("=") ? arg.slice(arg.indexOf("=") + 1) : args[++i]
      if (value === undefined || !/^\d+$/.test(value)) {
        throw new UsageError(`--max-width は、0 以上の整数: ${value ?? ""}`)
      }
      if (maxWidth !== null) throw new UsageError("--max-width が 2 つある")
      maxWidth = Number(value)
    } else if (arg.startsWith("-") && !CELL.test(arg) && !NUMBER.test(arg)) {
      throw new UsageError(`知らない引数: ${arg}`)
    } else {
      positional.push(arg)
    }
  }
  const want: Record<DiagramCommand, number> = {
    show: -1,
    move: 3,
    label: 3,
    name: 3,
    split: 2,
    merge: 2
  }
  const n = want[command]
  if (n < 0 && positional.length === 0) throw new UsageError("図のファイルが無い")
  if (n >= 0 && positional.length !== n) {
    throw new UsageError(`${command} の引数は ${String(n)} つ（${positional.length} つある）`)
  }
  return { positional, json, maxWidth: maxWidth ?? DEFAULT_MAX_WIDTH }
}

/** 図を見る・直すコマンドの本体。終わりの符号（0: できた、1: 読めない・置けない、2: 使い方の誤り） */
export function runDiagramCommand(
  command: DiagramCommand,
  args: readonly string[],
  io: Io,
  usage: string
): number {
  let parsed: Parsed
  try {
    parsed = parse(command, args)
    if (command === "move" && !CELL.test(parsed.positional[2] ?? "")) {
      throw new UsageError(`升は <列>,<行>（例: 3,0）: ${parsed.positional[2] ?? ""}`)
    }
    if (command === "label" && !NUMBER.test(parsed.positional[2] ?? "")) {
      throw new UsageError(`t は数（例: 0.4）: ${parsed.positional[2] ?? ""}`)
    }
    if (command === "name" && !(SIDES as readonly string[]).includes(parsed.positional[2] ?? "")) {
      throw new UsageError(
        `名前の側は below、above、left、right のどれか: ${parsed.positional[2] ?? ""}`
      )
    }
  } catch (e) {
    if (e instanceof UsageError) {
      io.stderr(`誤り: ${e.message}\n\n${usage}`)
      return 2
    }
    throw e
  }
  if (command === "show") return show(parsed, io)
  return edit(command, parsed, io)
}

/** 図のファイルを読む。読めなければ null（誤りは、標準エラーに出してある） */
function load(path: string, io: Io): DiagramFileModel | null {
  let text: string
  try {
    text = readFileSync(path, "utf8")
  } catch (e) {
    io.stderr(`誤り: ${path}: 読めない（${(e as NodeJS.ErrnoException).code ?? String(e)}）\n`)
    return null
  }
  const result = readDiagramFile(text)
  if (!result.ok) {
    io.stderr(`誤り: ${path}: ${result.reason}\n`)
    return null
  }
  return result.model
}

/** 図の警告。suggest なら、遠い記号の動かす先の案を、本当に動かせるか確かめる（show） */
const warningsOf = (model: DiagramFileModel, maxWidth: number, suggest = false): DiagramWarning[] =>
  diagramWarnings(
    model.diagram,
    model.layout,
    maxWidth,
    suggest ? moveTrier(model, maxWidth) : undefined
  )

const KIND: Record<string, string> = {
  actor: "アクター",
  boundary: "バウンダリ",
  control: "コントロール",
  entity: "エンティティ"
}
const SIDE: Record<NameSide, string> = { below: "下", above: "上", left: "左", right: "右" }

/** show の文（1 つの図） */
function showText(path: string, model: DiagramFileModel, warnings: DiagramWarning[]): string {
  const { diagram, layout } = model
  const kindOf = new Map(diagram.nodes.map((n) => [n.id, n.kind]))
  const lines: string[] = [`図: ${path}`]
  lines.push(
    `  ユースケース: ${diagram.usecase}${model.start === null ? "" : `（始まり: ${model.start}）`}`
  )
  lines.push(
    `  大きさ: ${String(layout.size[0])} 列 × ${String(layout.size[1])} 行（1 升は ${String(layout.cell[0])}×${String(layout.cell[1])} px。升は 0 から数え、記号は左上の升から 2×2 升を占める）`
  )
  lines.push(`  記号（${diagram.nodes.length}）: id、種類、升（列,行）、名前の側、名前`)
  for (const node of diagram.nodes) {
    const at = layout.at.get(node.id) ?? [0, 0]
    const side = nameSide(model, node.id) ?? "below"
    lines.push(
      `    ${shellQuote(node.id)}  ${KIND[node.kind] ?? node.kind}${node.error === true ? "（赤）" : ""}  ${String(at[0])},${String(at[1])}  ${SIDE[side]}  「${node.label}」`
    )
  }
  lines.push(`  線（${diagram.edges.length}）: id、文字の位置 t、文字`)
  for (const edge of diagram.edges) {
    if (kindOf.get(edge.to) === "entity") {
      lines.push(`    ${shellQuote(edge.id)}  （エンティティへの線。動かせない）`)
      continue
    }
    const t = edge.labels.length > 0 ? `t=${String(layout.t.get(edgeLabelId(edge)) ?? 0.5)}` : "-"
    const text = edge.labels.length > 0 ? `  「${edge.labels.join(" / ")}」` : ""
    lines.push(`    ${shellQuote(edge.id)}  ${t}${edge.basics ? "  基本コース" : ""}${text}`)
  }
  if (warnings.length === 0) {
    lines.push("  警告: なし")
  } else {
    lines.push(`  警告（${String(warningCount(warnings))}）:`)
    for (const w of warnings) lines.push(`    - ${warningLine(w, path)}`)
  }
  return `${lines.join("\n")}\n`
}

/** show の --json の形（1 つの図） */
function showJson(path: string, model: DiagramFileModel, warnings: DiagramWarning[]): unknown {
  const { diagram, layout } = model
  const kindOf = new Map(diagram.nodes.map((n) => [n.id, n.kind]))
  return {
    file: path,
    usecase: diagram.usecase,
    start: model.start,
    size: layout.size,
    cell: layout.cell,
    nodes: diagram.nodes.map((n) => ({
      id: n.id,
      kind: n.kind,
      label: n.label,
      at: layout.at.get(n.id) ?? null,
      name: nameSide(model, n.id) ?? "below",
      ...(n.error === true ? { error: true } : {})
    })),
    edges: diagram.edges.map((e) => ({
      id: e.id,
      from: e.from,
      to: e.to,
      labels: e.labels,
      basics: e.basics,
      ...(kindOf.get(e.to) === "entity" ? { entity: true } : {}),
      label:
        e.labels.length > 0 ? { id: edgeLabelId(e), t: layout.t.get(edgeLabelId(e)) ?? 0.5 } : null
    })),
    warnings: warnings.map((w) => ({
      kind: w.kind,
      count: w.items.length,
      items: w.items,
      text: w.text,
      hint: warningHint(w, path),
      ...(w.moves ? { moves: w.moves.map((m) => ({ id: m.id, at: m.cell })) } : {})
    }))
  }
}

function show(parsed: Parsed, io: Io): number {
  let failed = false
  const out: unknown[] = []
  for (const path of parsed.positional) {
    const model = load(path, io)
    if (model === null) {
      failed = true
      continue
    }
    const warnings = warningsOf(model, parsed.maxWidth, true)
    if (parsed.json) out.push(showJson(path, model, warnings))
    else io.stdout(showText(path, model, warnings))
  }
  if (parsed.json) io.stdout(`${JSON.stringify(out, null, 2)}\n`)
  return failed ? 1 : 0
}

function edit(command: Exclude<DiagramCommand, "show">, parsed: Parsed, io: Io): number {
  const [path = "", id = "", value = ""] = parsed.positional
  const model = load(path, io)
  if (model === null) return 1
  const fail = (reason: string): number => {
    io.stderr(`誤り: ${path}: ${reason}（書き換えていない）\n`)
    return 1
  }
  const hasNode = model.diagram.nodes.some((n) => n.id === id)
  let result: MoveResult
  if (command === "label") {
    const labelId = id.startsWith("label:") ? id : `label:${id}`
    const edge = model.diagram.edges.find((e) => edgeLabelId(e) === labelId)
    if (!edge) return fail(`図に無い線: ${id}`)
    if (edge.labels.length === 0) return fail(`文字の無い線: ${id}`)
    result = moveLabel(model, labelId, Number(value), parsed.maxWidth)
  } else {
    if (!hasNode) return fail(`図に無い記号: ${id}`)
    if (command === "move") {
      const [c = 0, r = 0] = value.split(",").map(Number)
      result = moveNode(model, id, [c, r], parsed.maxWidth)
    } else if (command === "name") {
      result = setNameSide(model, id, value as NameSide, parsed.maxWidth)
    } else {
      const toggle = toggleOf(model, id)
      if (toggle !== command) {
        return fail(
          toggle === null
            ? "分けることも、まとめることもできない記号（行の操作が 2 つ以上のアクターか、入る元が 2 つ以上の終わりのシーンだけ）"
            : command === "split"
              ? "分けた形の記号（merge でまとめる）"
              : "まとめた形の記号（split で分ける）"
        )
      }
      result = toggleNode(model, id, parsed.maxWidth)
    }
  }
  if (!result.ok) return fail(result.reason)
  const before = warningCount(warningsOf(model, parsed.maxWidth))
  const after = warningCount(warningsOf(result.model, parsed.maxWidth))
  writeFileSync(path, result.svg, "utf8")
  const change =
    after < before
      ? `${String(before - after)} 減った`
      : after > before
        ? `${String(after - before)} 増えた`
        : "変わらない"
  io.stdout(`直した: ${path}\n警告: ${String(before)} → ${String(after)}（${change}）\n`)
  return 0
}
