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

export const DIAGRAM_USAGE = `        robustive show <diagram file…> [--json] [--max-width <n>]
        robustive move <diagram> <symbol id> <column>,<row>
        robustive label <diagram> <edge id> <t>
        robustive name <diagram> <symbol id> below|above|left|right
        robustive split <diagram> <symbol id>
        robustive merge <diagram> <symbol id>

  show                           Prints the diagram's content (size, symbols, edges, warnings with hints for fixing).
                                 --json for a machine-readable form
  move                           Moves a symbol to a cell (its top-left cell; counted from 0)
  label                          Moves an edge's label along the edge (t from 0.2 to 0.8, in steps of 0.05)
  name                           Changes the side of a symbol's name
  split / merge                  Splits or merges actors and end scenes (merge puts every symbol of the same name into
                                 the first one)
                                 The fixing commands rewrite the diagram file and print the warning count before and
                                 after. When a symbol cannot be placed, they leave the file as it is, say why, and exit 1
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
        throw new UsageError(`--max-width must be an integer of 0 or more: ${value ?? ""}`)
      }
      if (maxWidth !== null) throw new UsageError("--max-width given twice")
      maxWidth = Number(value)
    } else if (arg.startsWith("-") && !CELL.test(arg) && !NUMBER.test(arg)) {
      throw new UsageError(`unknown argument: ${arg}`)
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
  if (n < 0 && positional.length === 0) throw new UsageError("no diagram file given")
  if (n >= 0 && positional.length !== n) {
    throw new UsageError(`${command} takes ${String(n)} arguments (got ${positional.length})`)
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
      throw new UsageError(`a cell is <column>,<row> (e.g. 3,0): ${parsed.positional[2] ?? ""}`)
    }
    if (command === "label" && !NUMBER.test(parsed.positional[2] ?? "")) {
      throw new UsageError(`t must be a number (e.g. 0.4): ${parsed.positional[2] ?? ""}`)
    }
    if (command === "name" && !(SIDES as readonly string[]).includes(parsed.positional[2] ?? "")) {
      throw new UsageError(
        `the name side must be one of below, above, left, right: ${parsed.positional[2] ?? ""}`
      )
    }
  } catch (e) {
    if (e instanceof UsageError) {
      io.stderr(`[ERROR]: ${e.message}\n\n${usage}`)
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
    io.stderr(`[ERROR]: ${path}: cannot read (${(e as NodeJS.ErrnoException).code ?? String(e)})\n`)
    return null
  }
  const result = readDiagramFile(text)
  if (!result.ok) {
    io.stderr(`[ERROR]: ${path}: ${result.reason}\n`)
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
  actor: "actor",
  boundary: "boundary",
  control: "control",
  entity: "entity"
}
const SIDE: Record<NameSide, string> = {
  below: "below",
  above: "above",
  left: "left",
  right: "right"
}

/** show の文（1 つの図） */
function showText(path: string, model: DiagramFileModel, warnings: DiagramWarning[]): string {
  const { diagram, layout } = model
  const kindOf = new Map(diagram.nodes.map((n) => [n.id, n.kind]))
  const lines: string[] = [`diagram: ${path}`]
  lines.push(
    `  use case: ${diagram.usecase}${model.start === null ? "" : ` (start: ${model.start})`}`
  )
  lines.push(
    `  size: ${String(layout.size[0])} columns × ${String(layout.size[1])} rows (a cell is ${String(layout.cell[0])}×${String(layout.cell[1])} px; cells count from 0, and a symbol takes 2×2 cells from its top-left cell)`
  )
  lines.push(`  symbols (${diagram.nodes.length}): id, kind, cell (column,row), name side, name`)
  for (const node of diagram.nodes) {
    const at = layout.at.get(node.id) ?? [0, 0]
    const side = nameSide(model, node.id) ?? "below"
    lines.push(
      `    ${shellQuote(node.id)}  ${KIND[node.kind] ?? node.kind}${node.error === true ? " (red)" : ""}  ${String(at[0])},${String(at[1])}  ${SIDE[side]}  "${node.label}"`
    )
  }
  lines.push(`  edges (${diagram.edges.length}): id, label position t, label`)
  for (const edge of diagram.edges) {
    if (kindOf.get(edge.to) === "entity") {
      lines.push(`    ${shellQuote(edge.id)}  (edge to an entity; cannot be moved)`)
      continue
    }
    const t = edge.labels.length > 0 ? `t=${String(layout.t.get(edgeLabelId(edge)) ?? 0.5)}` : "-"
    const text = edge.labels.length > 0 ? `  "${edge.labels.join(" / ")}"` : ""
    lines.push(`    ${shellQuote(edge.id)}  ${t}${edge.basics ? "  basic course" : ""}${text}`)
  }
  if (warnings.length === 0) {
    lines.push("  warnings: none")
  } else {
    lines.push(`  warnings (${String(warningCount(warnings))}):`)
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
    io.stderr(`[ERROR]: ${path}: ${reason} (file not changed)\n`)
    return 1
  }
  const hasNode = model.diagram.nodes.some((n) => n.id === id)
  let result: MoveResult
  if (command === "label") {
    const labelId = id.startsWith("label:") ? id : `label:${id}`
    const edge = model.diagram.edges.find((e) => edgeLabelId(e) === labelId)
    if (!edge) return fail(`no such edge in the diagram: ${id}`)
    if (edge.labels.length === 0) return fail(`the edge has no label: ${id}`)
    result = moveLabel(model, labelId, Number(value), parsed.maxWidth)
  } else {
    if (!hasNode) return fail(`no such symbol in the diagram: ${id}`)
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
            ? "this symbol can be neither split nor merged (only actors with two or more operations, and end scenes entered from two or more places)"
            : command === "split"
              ? "the symbol is already split (use merge to merge it)"
              : "the symbol is already merged (use split to split it)"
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
      ? `${String(before - after)} fewer`
      : after > before
        ? `${String(after - before)} more`
        : "no change"
  io.stdout(
    `[rewrite]: ${path}\n[INFO]: warnings: ${String(before)} → ${String(after)} (${change})\n`
  )
  return 0
}
