import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, describe, expect, it, vi } from "vitest"
import { run } from "../src/command.js"
import type { DiagramData } from "../src/core/index.js"
import { renamedNodes, withRenames } from "../src/core/inherit.js"
import type { PreviousLayout } from "../src/core/data.js"
import type { Diagram, NodeKind } from "../src/core/model.js"

// まとめて名前を変えたときの、位置の引き継ぎ（SPEC 6.3 節、specifications/layout.md の 2.1 節）

/**
 * 作り直した図に、重なりが残る（update が書かない）ことにする図の始まり（null なら、本物の見方のまま）。
 * 位置の引き継ぎは、重なりを残さないように置くので、本物の入力では、この場合を作れない
 */
const forced = vi.hoisted(() => ({ overlapStart: null as string | null }))
vi.mock("../src/core/index.js", async (importOriginal) => {
  const real = await importOriginal<typeof import("../src/core/index.js")>()
  return {
    ...real,
    overlapErrorsOf: (data: DiagramData): string[] =>
      data.start !== null && data.start === forced.overlapStart
        ? ["重なる（1）: actor:ユーザ と label:actor:ユーザ->boundary:Memo"]
        : real.overlapErrorsOf(data)
  }
})

/**
 * メモのユースケース。SYS はシーンの主語（`システムは`）。まとめて名前を変えるときは、SYS を `システムはいま` にする。
 * DRAFT は、2 つめの操作（分けた図の始まり。図のファイルの名前になる）
 */
const MEMO = `import { empty, withValues, type Scenes } from "@robustive/robustive-ts"

export const MemoScenes = {
  basics: {
    ユーザは保存ボタンを押す: empty,
    /** @next 題が空の場合_SYS入力を促す */
    SYS題を確かめる: empty,
    /** @next SYS保存したことを知らせる */
    題がある場合_SYSメモを保存する: withValues<{
      /** @entity メモ */
      memo: string
    }>()
  },
  alternatives: {
    /** @next SYS入力を待つ */
    題が空の場合_SYS入力を促す: empty,
    /** @next SYS下書きを消す */
    DRAFT: empty,
    /** @next SYS捨てたことを知らせる */
    SYS下書きを消す: withValues<{
      /** @entity メモ */
      memo: string
    }>()
  },
  goals: {
    SYS保存したことを知らせる: empty,
    SYS捨てたことを知らせる: empty,
    SYS入力を待つ: empty
  }
} satisfies Scenes
export type MemoScenes = typeof MemoScenes
`
const memo = (
  s = "システムは",
  draft = "ユーザは下書きを捨てる",
  save = "ユーザは保存ボタンを押す"
) => MEMO.replaceAll("DRAFT", draft).replaceAll("SYS", s).replace("ユーザは保存ボタンを押す", save)
const screen = (draft = "ユーザは下書きを捨てる", save = "ユーザは保存ボタンを押す") =>
  `void helpers.trigger(R.memo.memo.basics.${save}())
void helpers.trigger(R.memo.memo.alternatives.${draft}())
`

const dir = mkdtempSync(join(tmpdir(), "robustive-rename-many-"))
afterAll(() => rmSync(dir, { recursive: true, force: true }))
let n = 0

function setup(): { file: string; src: string; out: string; args: string[] } {
  n++
  const file = join(dir, `memo${String(n)}.ts`)
  writeFileSync(file, memo(), "utf8")
  const src = join(dir, `src${String(n)}`)
  mkdirSync(src)
  writeFileSync(join(src, "Memo.tsx"), screen(), "utf8")
  const out = join(dir, `out${String(n)}`)
  return { file, src, out, args: [file, "--source", src, "--out", out] }
}

function cli(argv: string[]) {
  const stdout: string[] = []
  const stderr: string[] = []
  const code = run(argv, { stdout: (t) => stdout.push(t), stderr: (t) => stderr.push(t) })
  return { code, stdout: stdout.join(""), stderr: stderr.join("") }
}

type Row = Record<string, unknown> & { id: string }

/** データの行（id から、行） */
function rows(path: string): Map<string, Row> {
  const m = /<metadata id="robustive-d">\n([\s\S]*?)\n\s*<\/metadata>/.exec(
    readFileSync(path, "utf8")
  )
  const out = new Map<string, Row>()
  for (const line of (m?.[1] ?? "").split("\n").slice(1)) {
    const row = JSON.parse(line.replace(/&gt;/g, ">")) as Row
    out.set(row.id, row)
  }
  return out
}

/** データの行を、書き換える */
function edit(path: string, id: string, change: (row: Record<string, unknown>) => void): void {
  const text = readFileSync(path, "utf8")
  const lines = text.split("\n").map((line) => {
    if (!line.startsWith("{")) return line
    const row = JSON.parse(line.replace(/&gt;/g, ">")) as Record<string, unknown>
    if (row.id !== id) return line
    change(row)
    return JSON.stringify(row).replace(/>/g, "&gt;")
  })
  writeFileSync(path, lines.join("\n"), "utf8")
}

/** 位置の値（at、name、t、for）だけを、前の id を新しい id に読み替えて、比べられる形にする */
function positions(path: string, rename: (id: string) => string = (id) => id): string[] {
  return [...rows(path).values()]
    .filter((r) => r.kind !== "edge")
    .map((r) =>
      JSON.stringify({
        id: rename(r.id),
        at: r.at ?? null,
        name: r.name ?? null,
        t: r.t ?? null,
        for: Array.isArray(r.for) ? (r.for as string[]).map(rename) : null
      })
    )
    .sort()
}

const SAVE_FILE = "memo.ユーザは保存ボタンを押す.robustive.svg"
const DRAFT_FILE = "memo.ユーザは下書きを捨てる.robustive.svg"
const NOW = (id: string): string => id.replaceAll("システムは", "システムはいま")

describe("いくつものシーンの名前を、まとめて変える（SPEC 6.3 節）", () => {
  it("基本コースの並びの全部、分岐、goals と「（元の画面）」、エンティティが、位置を継ぎ、当てたことを言う", () => {
    const a = setup()
    expect(cli(["visualize", ...a.args]).code).toBe(0)
    const save = join(a.out, SAVE_FILE)
    const draft = join(a.out, DRAFT_FILE)
    // 人が直した位置（升、名前の側、線の文字の t）
    edit(save, "control:alternatives/題が空の場合_システムは入力を促す", (r) => (r.at = [8, 5]))
    edit(save, "boundary:goals/システムは保存したことを知らせる", (r) => (r.name = "above"))
    edit(
      save,
      "label:control:basics/システムは題を確かめる->control:alternatives/題が空の場合_システムは入力を促す",
      (r) => (r.t = 0.45)
    )
    edit(draft, "entity:メモ@alternatives/システムは下書きを消す", (r) => (r.at = [6, 0]))
    expect(cli(["check", ...a.args]).code).toBe(0)
    const before = { save: positions(save, NOW), draft: positions(draft, NOW) }

    writeFileSync(a.file, memo("システムはいま"), "utf8")
    const c = cli(["check", ...a.args])
    expect(c.stderr).not.toContain("treated as a rename")
    const u = cli(["update", ...a.args])
    expect(u.code).toBe(0)
    expect(positions(save)).toEqual(before.save)
    expect(positions(draft)).toEqual(before.draft)
    // 当てたことを、図ごとに、新しい id の順で言う
    const lines = u.stderr.split("\n").filter((l) => l.startsWith("[INFO]: treated as a rename"))
    expect(lines).toEqual([
      ...[
        "boundary:goals/システムは保存したことを知らせる",
        "boundary:goals/システムは入力を待つ",
        "control:alternatives/題が空の場合_システムは入力を促す",
        "control:basics/システムは題を確かめる",
        "control:basics/題がある場合_システムはメモを保存する",
        "control:goals/システムは保存したことを知らせる",
        "control:goals/システムは入力を待つ",
        "entity:メモ@basics/題がある場合_システムはメモを保存する"
      ].map((id) => `[INFO]: treated as a rename: ${save}: ${id} → ${NOW(id)}`),
      ...[
        "boundary:goals/システムは捨てたことを知らせる",
        "control:alternatives/システムは下書きを消す",
        "control:goals/システムは捨てたことを知らせる",
        "entity:メモ@alternatives/システムは下書きを消す"
      ].map((id) => `[INFO]: treated as a rename: ${draft}: ${id} → ${NOW(id)}`)
    ])
    expect(cli(["check", ...a.args]).code).toBe(0)

    // もう 1 度流しても、何も当てず、1 バイトも違わない
    const text = readFileSync(save, "utf8")
    const again = cli(["update", ...a.args])
    expect(again.stderr).not.toContain("treated as a rename")
    expect(readFileSync(save, "utf8")).toBe(text)
  })

  it("1 つだけの入れ替わりも、同じ行で言う。何も変わっていなければ、言わない", () => {
    const a = setup()
    cli(["visualize", ...a.args])
    const save = join(a.out, SAVE_FILE)
    const text = readFileSync(save, "utf8")
    const same = cli(["update", ...a.args])
    expect(same.stderr).not.toContain("treated as a rename")
    expect(readFileSync(save, "utf8")).toBe(text)
    writeFileSync(
      a.file,
      memo().replaceAll(
        "題がある場合_システムはメモを保存する",
        "題がある場合_システムはメモを書き込む"
      ),
      "utf8"
    )
    const u = cli(["update", ...a.args])
    expect(u.stderr).toContain(
      `[INFO]: treated as a rename: ${save}: control:basics/題がある場合_システムはメモを保存する → control:basics/題がある場合_システムはメモを書き込む\n`
    )
  })

  it("図のファイルの名前が変わるとき（無くなる図と、初めて作る図が、1 つずつ）は、前の図の位置を継ぐ", () => {
    const a = setup()
    cli(["visualize", ...a.args])
    const draft = join(a.out, DRAFT_FILE)
    edit(draft, "control:goals/システムは捨てたことを知らせる", (r) => (r.at = [6, 0]))
    edit(draft, "boundary:goals/システムは捨てたことを知らせる", (r) => (r.at = [8, 0]))
    expect(cli(["check", ...a.args]).code).toBe(0)
    const rename = (id: string): string =>
      NOW(id).replaceAll("ユーザは下書きを捨てる", "ユーザは下書きを破棄する")
    const before = positions(draft, rename)

    writeFileSync(a.file, memo("システムはいま", "ユーザは下書きを破棄する"), "utf8")
    writeFileSync(join(a.src, "Memo.tsx"), screen("ユーザは下書きを破棄する"), "utf8")
    expect(cli(["check", ...a.args]).stderr).not.toContain("treated as a rename")
    const u = cli(["update", ...a.args])
    expect(u.code).toBe(0)
    const renamed = join(a.out, "memo.ユーザは下書きを破棄する.robustive.svg")
    expect(existsSync(draft)).toBe(false)
    expect(u.stdout).toContain(`[delete]: ${draft}\n`)
    expect(positions(renamed)).toEqual(before)
    const lines = u.stderr.split("\n").filter((l) => l.includes(renamed))
    expect(lines[0]).toBe(`[INFO]: treated as a rename: ${draft} → ${renamed}`)
    expect(lines).toContain(
      `[INFO]: treated as a rename: ${renamed}: control:alternatives/システムは下書きを消す → control:alternatives/システムはいま下書きを消す`
    )
    expect(cli(["check", ...a.args]).code).toBe(0)
  })

  it("図のファイルの名前を継いだ新しい図を、重なりが残って書かないときは、前の図のファイルを消さない", () => {
    const a = setup()
    cli(["visualize", ...a.args])
    const draft = join(a.out, DRAFT_FILE)
    const text = readFileSync(draft, "utf8")
    writeFileSync(a.file, memo("システムは", "ユーザは下書きを破棄する"), "utf8")
    writeFileSync(join(a.src, "Memo.tsx"), screen("ユーザは下書きを破棄する"), "utf8")
    const renamed = join(a.out, "memo.ユーザは下書きを破棄する.robustive.svg")
    forced.overlapStart = "alternatives/ユーザは下書きを破棄する"
    try {
      const u = cli(["update", ...a.args])
      expect(u.code).toBe(1)
      expect(u.stderr).toContain(`[INFO]: treated as a rename: ${draft} → ${renamed}\n`)
      expect(u.stderr).toContain(
        `[ERROR]: ${renamed}: the regenerated diagram still has overlaps, so it was not written`
      )
      expect(existsSync(renamed)).toBe(false)
      expect(u.stdout).not.toContain(`[delete]: ${draft}`)
      expect(readFileSync(draft, "utf8")).toBe(text)
    } finally {
      forced.overlapStart = null
    }
    // 書ければ、前の図を消す
    const w = cli(["update", ...a.args])
    expect(w.code).toBe(0)
    expect(w.stdout).toContain(`[delete]: ${draft}\n`)
    expect(existsSync(renamed)).toBe(true)
  })

  it("図のファイルの名前が、2 つ変わるとき（数が 1 対 1 でない）は、継がない", () => {
    const a = setup()
    cli(["visualize", ...a.args])
    edit(join(a.out, DRAFT_FILE), "control:goals/システムは捨てたことを知らせる", (r) => {
      r.at = [6, 0]
    })
    const names = ["ユーザは下書きを破棄する", "ユーザは保存を押す"] as const
    writeFileSync(a.file, memo("システムは", ...names), "utf8")
    writeFileSync(join(a.src, "Memo.tsx"), screen(...names), "utf8")
    const u = cli(["update", ...a.args])
    expect(u.code).toBe(0)
    expect(u.stderr).not.toContain("treated as a rename")
    // 置き直した結果と同じ
    const files = [`memo.${names[0]}.robustive.svg`, `memo.${names[1]}.robustive.svg`]
    const made = files.map((f) => readFileSync(join(a.out, f), "utf8"))
    expect(cli(["update", ...a.args, "--relayout"]).code).toBe(0)
    expect(files.map((f) => readFileSync(join(a.out, f), "utf8"))).toEqual(made)
  })
})

describe("当て方（renamedNodes）", () => {
  const node = (id: string, kind: NodeKind = "control") => ({ id, kind, label: id })
  const edge = (from: string, to: string, basics = false) => ({
    id: `${from}->${to}`,
    from,
    to,
    labels: [],
    basics,
    arrow: true
  })
  const diagramOf = (
    nodes: readonly (readonly [string, NodeKind?])[],
    edges: readonly (readonly [string, string, boolean?])[]
  ): Diagram => ({
    usecase: "x",
    nodes: nodes.map(([id, kind]) => node(id, kind)),
    edges: edges.map(([a, b, basics]) => edge(a, b, basics)),
    placementOrder: []
  })
  const previousOf = (
    nodes: readonly (readonly [string, NodeKind?])[],
    edges: readonly (readonly [string, string, boolean?])[]
  ): PreviousLayout => ({
    nodes: new Map(
      nodes.map(([id, kind], i) => [id, { kind: kind ?? "control", at: [i * 2, 0] as const }])
    ),
    above: new Set<string>(),
    sides: new Map(),
    t: new Map(),
    entities: new Map(),
    ends: { merged: new Set<string>(), copies: new Map<string, string>() },
    edges
  })

  it("基本コースの線か、と、コースで、分岐の先を見分ける", () => {
    const prev = previousOf(
      [["boundary:B", "boundary"], ["control:basics/a"], ["control:basics/b"], ["control:goals/c"]],
      [
        ["boundary:B", "control:basics/a", true],
        ["control:basics/a", "control:basics/b", true],
        ["control:basics/a", "control:goals/c"]
      ]
    )
    const now = diagramOf(
      [
        ["boundary:B", "boundary"],
        ["control:basics/a2"],
        ["control:basics/b2"],
        ["control:goals/c2"]
      ],
      [
        ["boundary:B", "control:basics/a2", true],
        ["control:basics/a2", "control:basics/b2", true],
        ["control:basics/a2", "control:goals/c2"]
      ]
    )
    expect([...renamedNodes(now, prev)].sort()).toEqual([
      ["control:basics/a2", "control:basics/a"],
      ["control:basics/b2", "control:basics/b"],
      ["control:goals/c2", "control:goals/c"]
    ])
  })

  it("見分けのつかない兄弟（同じ種類、同じコース、同じ向きと線）は、継がない", () => {
    const prev = previousOf(
      [["boundary:B", "boundary"], ["control:basics/a"], ["control:goals/x"], ["control:goals/y"]],
      [
        ["boundary:B", "control:basics/a", true],
        ["control:basics/a", "control:goals/x"],
        ["control:basics/a", "control:goals/y"]
      ]
    )
    const now = diagramOf(
      [
        ["boundary:B", "boundary"],
        ["control:basics/a2"],
        ["control:goals/x2"],
        ["control:goals/y2"]
      ],
      [
        ["boundary:B", "control:basics/a2", true],
        ["control:basics/a2", "control:goals/x2"],
        ["control:basics/a2", "control:goals/y2"]
      ]
    )
    // 決まった相手のある a だけを当てる。x と y は、どちらにも当てない
    expect([...renamedNodes(now, prev)]).toEqual([["control:basics/a2", "control:basics/a"]])
  })

  it("決まった相手が 1 つも無い記号は、数が合っても、当てない", () => {
    const prev = previousOf(
      [["control:basics/a"], ["control:basics/b"]],
      [["control:basics/a", "control:basics/b", true]]
    )
    const now = diagramOf(
      [["control:basics/a2"], ["control:basics/b2"]],
      [["control:basics/a2", "control:basics/b2", true]]
    )
    expect(renamedNodes(now, prev).size).toBe(0)
  })

  it("エンティティは、持ち主のコントロールの組が決まれば、新しい持ち主の id で継ぐ", () => {
    const prev: PreviousLayout = {
      ...previousOf(
        [["boundary:B", "boundary"], ["control:basics/a"], ["entity:E@basics/a", "entity"]],
        [["boundary:B", "control:basics/a", true]]
      ),
      entities: new Map([["entity:E@basics/a", ["control:basics/a"]]]),
      above: new Set(["entity:E@basics/a"])
    }
    const now = diagramOf(
      [["boundary:B", "boundary"], ["control:basics/a2"]],
      [["boundary:B", "control:basics/a2", true]]
    )
    const r = withRenames(now, prev)
    expect(r.renames).toEqual([
      ["control:basics/a", "control:basics/a2"],
      ["entity:E@basics/a", "entity:E@basics/a2"]
    ])
    expect(r.previous.nodes.get("entity:E@basics/a2")?.at).toEqual(
      prev.nodes.get("entity:E@basics/a")?.at
    )
    expect([...r.previous.entities]).toEqual([["entity:E@basics/a2", ["control:basics/a2"]]])
    expect([...r.previous.above]).toEqual(["entity:E@basics/a2"])
  })
})
