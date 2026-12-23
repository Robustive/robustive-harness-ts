import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { run } from "../src/command.js"
import { readDiagramData } from "../src/core/data.js"

const BASE = `import { empty, withValues, type Scenes } from "@robustive/robustive-ts"

export const SaveNoteScenes = {
  basics: {
    /** @boundary メモの画面 */
    ユーザは保存ボタンを押す: withValues<{ title: string; body: string }>(),
NEXT    システムはメモを保存する: withValues<{
      /** @entity メモ */
      note: { title: string; body: string }
    }>()
  },
  alternatives: ALTERNATIVES,
  goals: GOALS
} satisfies Scenes
export type SaveNoteScenes = typeof SaveNoteScenes
`
const GOALS = `{
    システムは保存したことを知らせる: empty
  }`
const ADDED = `{
    タイトルが空の場合_システムは入力を促す: empty
  }`

/** 定義を作る。メモを保存するシーンの次（`@next`）は、alternatives と goals に書いたシーン全部 */
function scenes(alternatives: string, goals: string): string {
  const next = [alternatives, goals].flatMap((t) =>
    [...t.matchAll(/^ {4}(\S+): empty/gm)].map((m) => m[1])
  )
  const doc =
    next.length === 0 ? "" : `    /**\n${next.map((k) => `     * @next ${k}\n`).join("")}     */\n`
  return BASE.replace("NEXT", doc).replace("ALTERNATIVES", alternatives).replace("GOALS", goals)
}

const dir = mkdtempSync(join(tmpdir(), "robustive-inherit-"))
afterAll(() => rmSync(dir, { recursive: true, force: true }))
let n = 0

/** 定義のファイルと、出力のフォルダを作る */
function setup(text: string): { file: string; out: string; svg: string } {
  n++
  const file = join(dir, `saveNote${String(n)}.ts`)
  writeFileSync(file, text, "utf8")
  const out = join(dir, `out${String(n)}`)
  return { file, out, svg: join(out, "saveNote.robustive.svg") }
}

function cli(argv: string[]) {
  const stdout: string[] = []
  const stderr: string[] = []
  const code = run(argv, { stdout: (t) => stdout.push(t), stderr: (t) => stderr.push(t) })
  return { code, stdout: stdout.join(""), stderr: stderr.join("") }
}

/** データの行（id から、行の文） */
function dataRows(svg: string): Map<string, string> {
  const m = /<metadata id="robustive-d">\n([\s\S]*?)\n\s*<\/metadata>/.exec(svg)
  const rows = new Map<string, string>()
  for (const line of (m?.[1] ?? "").split("\n").slice(1)) {
    rows.set((JSON.parse(line.replace(/&gt;/g, ">")) as { id: string }).id, line)
  }
  return rows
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

const GOAL = "control:goals/システムは保存したことを知らせる"
const SCREEN = "boundary:メモの画面"
const LABEL = "label:actor:ユーザ->boundary:メモの画面"

describe("位置の引き継ぎ（SPEC 6.3 節）", () => {
  it("何も変わっていなければ、2 回流しても、1 バイトも違わない", () => {
    const { file, out, svg } = setup(scenes("empty", GOALS))
    expect(cli(["visualize", file, "--out", out]).code).toBe(0)
    const first = readFileSync(svg, "utf8")
    expect(cli(["update", file, "--out", out]).code).toBe(0)
    expect(readFileSync(svg, "utf8")).toBe(first)
    expect(cli(["check", file, "--out", out]).code).toBe(0)
  })

  it("手で直した、記号の升、名前の側、線の文字の t を保つ。--relayout で、全部を置き直す", () => {
    const { file, out, svg } = setup(scenes("empty", GOALS))
    cli(["visualize", file, "--out", out])
    const fresh = readFileSync(svg, "utf8")
    edit(svg, GOAL, (r) => (r.at = [7, 5]))
    edit(svg, SCREEN, (r) => (r.name = "above"))
    edit(svg, LABEL, (r) => (r.t = 0.55))
    const edited = dataRows(readFileSync(svg, "utf8"))
    const r = cli(["update", file, "--out", out])
    expect(r.code).toBe(0)
    expect(r.stderr).not.toContain("placed again")
    const after = dataRows(readFileSync(svg, "utf8"))
    for (const id of [GOAL, SCREEN, LABEL]) expect(after.get(id)).toBe(edited.get(id))
    expect(after.get(GOAL)).toContain(`"at":[7,5]`)
    expect(after.get(SCREEN)).toContain(`"name":"above"`)
    expect(after.get(LABEL)).toContain(`"t":0.55`)
    // ほかの記号も、動かない
    expect([...after]).toEqual([...edited])
    expect(cli(["check", file, "--out", out]).code).toBe(0)

    expect(cli(["update", file, "--out", out, "--relayout"]).code).toBe(0)
    expect(readFileSync(svg, "utf8")).toBe(fresh)
  })

  it("手で横に出した名前（name: right）を保つ。重なる横の名前は、下に戻して知らせる。check は重なりを落とす", () => {
    const { file, out, svg } = setup(scenes("empty", GOALS))
    cli(["visualize", file, "--out", out])
    const END = "boundary:goals/システムは保存したことを知らせる"
    edit(svg, END, (r) => (r.name = "right"))
    expect(cli(["check", file, "--out", out]).code).toBe(0)
    expect(cli(["update", file, "--out", out]).code).toBe(0)
    expect(dataRows(readFileSync(svg, "utf8")).get(END)).toContain(`"name":"right"`)
    // 画面の名前を左に出すと、アクターからの線の文字に重なる
    edit(svg, SCREEN, (r) => (r.name = "left"))
    const c = cli(["check", file, "--out", out])
    expect(c.code).toBe(1)
    expect(c.stderr).toContain("overlaps")
    // 直し方は、効くもの（update。それでも残れば --relayout か move）
    expect(c.stderr).toContain(
      "[HINT]: run robustive update with the same arguments (it opens space where an edge label has no room); if overlaps remain, lay out again with --relayout, or move symbols with robustive move\n"
    )
    const g = cli(["update", file, "--out", out])
    expect(g.stderr).toContain(
      `kept name side (beside) overlaps, so it was moved back below: ${SCREEN}`
    )
    expect(dataRows(readFileSync(svg, "utf8")).get(SCREEN)).not.toContain(`"name"`)
    expect(cli(["check", file, "--out", out]).code).toBe(0)
  })

  it("シーンを足すと、今ある記号は動かず、新しい記号は重ならずに置かれる。check は、作り直す前は deviated（0）", () => {
    const { file, out, svg } = setup(scenes("empty", GOALS))
    cli(["visualize", file, "--out", out])
    const before = dataRows(readFileSync(svg, "utf8"))
    writeFileSync(file, scenes(ADDED, GOALS), "utf8")
    const c = cli(["check", file, "--out", out])
    expect(c.code).toBe(0)
    expect(c.stdout).toContain(
      "[deviated]: symbol added: control alternatives/タイトルが空の場合_システムは入力を促す\n"
    )
    expect(c.stdout).toContain('[INFO]: Run "robustive update"')
    expect(cli(["update", file, "--out", out]).code).toBe(0)
    const after = dataRows(readFileSync(svg, "utf8"))
    for (const [id, row] of before) expect(after.get(id)).toBe(row)
    expect(after.has("control:alternatives/タイトルが空の場合_システムは入力を促す")).toBe(true)
    // 重ならない（check は、重なりを落とす）
    expect(cli(["check", file, "--out", out]).code).toBe(0)
  })

  it("シーンを消すと、その記号は消え、ほかは動かない（空いた列は詰めない）", () => {
    const { file, out, svg } = setup(scenes("empty", GOALS))
    cli(["visualize", file, "--out", out])
    const before = dataRows(readFileSync(svg, "utf8"))
    writeFileSync(file, scenes("empty", "empty"), "utf8")
    const c = cli(["check", file, "--out", out])
    expect(c.code).toBe(0)
    expect(c.stdout).toContain("  └─ saveNote\n        [deviated]: ")
    expect(cli(["update", file, "--out", out]).code).toBe(0)
    const after = dataRows(readFileSync(svg, "utf8"))
    expect(after.has(GOAL)).toBe(false)
    for (const [id, row] of after) expect(row).toBe(before.get(id))
    expect(cli(["check", file, "--out", out]).code).toBe(0)
  })

  it("重なる位置に書き換えたファイルは、check が 1。visualize は、そのものだけ置き直して、警告", () => {
    const { file, out, svg } = setup(scenes("empty", GOALS))
    cli(["visualize", file, "--out", out])
    const before = dataRows(readFileSync(svg, "utf8"))
    edit(svg, GOAL, (r) => (r.at = [5, 2]))
    const c = cli(["check", file, "--out", out])
    expect(c.code).toBe(1)
    expect(c.stderr).toContain("overlaps")
    const g = cli(["update", file, "--out", out])
    expect(g.code).toBe(0)
    expect(g.stderr).toContain(`kept position overlaps, so it was placed again: ${GOAL}`)
    const after = dataRows(readFileSync(svg, "utf8"))
    expect(after.get(GOAL)).not.toContain(`"at":[5,2]`)
    expect(after.get("control:basics/システムはメモを保存する")).toBe(
      before.get("control:basics/システムはメモを保存する")
    )
    expect(cli(["check", file, "--out", out]).code).toBe(0)
  })

  it("形の版が違うファイルは、引き継がずに置き直し、1 行で知らせる", () => {
    const { file, out, svg } = setup(scenes("empty", GOALS))
    cli(["visualize", file, "--out", out])
    const fresh = readFileSync(svg, "utf8")
    edit(svg, GOAL, (r) => (r.at = [7, 5]))
    writeFileSync(svg, readFileSync(svg, "utf8").replace(`{"format":1,`, `{"format":2,`), "utf8")
    expect(readDiagramData(readFileSync(svg, "utf8"))?.format).toBe(2)
    const g = cli(["update", file, "--out", out])
    expect(g.stderr).toContain("the diagram format version differs")
    expect(readFileSync(svg, "utf8")).toBe(fresh)
  })
})

describe("check（SPEC 8 節）: データの行の中身（形の版 1）", () => {
  it("記号の名前や、線の行が、定義から作るものと違えば deviated と言い（落とさない）、visualize が書き直す", () => {
    const { file, out, svg } = setup(scenes("empty", GOALS))
    cli(["visualize", file, "--out", out])
    const fresh = readFileSync(svg, "utf8")
    edit(svg, SCREEN, (r) => (r.label = "古い名前"))
    const c = cli(["check", file, "--out", out])
    expect(c.code).toBe(0)
    expect(c.stdout).toContain("[deviated]: renamed: boundary 古い名前 → メモの画面\n")
    expect(cli(["update", file, "--out", out]).code).toBe(0)
    expect(readFileSync(svg, "utf8")).toBe(fresh)
    edit(svg, `${GOAL}->boundary:goals/システムは保存したことを知らせる`, (r) => (r.basics = false))
    const basics = cli(["check", file, "--out", out])
    expect(basics.code).toBe(0)
    expect(basics.stdout).toContain("now on the basic course")
  })
})

describe("check（SPEC 8 節）", () => {
  it("図のファイルが無ければ、deviated（落とさない。SPEC 8.4 節）", () => {
    const { file, out } = setup(scenes("empty", GOALS))
    const c = cli(["check", file, "--out", out])
    expect(c.code).toBe(0)
    expect(c.stdout).toBe(
      [
        "  └─ saveNote",
        "        [deviated]: no diagram yet",
        "",
        "[resolved] 0, [deviated] 1, [regressed] 0, [unchanged] 0",
        '[INFO]: Run "robustive update" with the same arguments to regenerate the diagrams',
        ""
      ].join("\n")
    )
  })

  it("位置だけを直した図は、0。ファイルは書き換えない", () => {
    const { file, out, svg } = setup(scenes("empty", GOALS))
    cli(["visualize", file, "--out", out])
    edit(svg, GOAL, (r) => (r.at = [7, 6]))
    const text = readFileSync(svg, "utf8")
    expect(cli(["check", file, "--out", out]).code).toBe(0)
    expect(readFileSync(svg, "utf8")).toBe(text)
  })

  it("図が 2 つ以上でも、全部を見てから、符号を決める。ユースケースの名前の順に言う", () => {
    const a = setup(scenes("empty", GOALS))
    cli(["visualize", a.file, "--out", a.out])
    const other = join(dir, "other.ts")
    writeFileSync(
      other,
      scenes("empty", GOALS).replace("SaveNoteScenes", "WriteNoteScenes"),
      "utf8"
    )
    const c = cli(["check", other, a.file, "--out", a.out])
    expect(c.code).toBe(0)
    expect(c.stdout).toContain(
      "  ├─ saveNote\n  │     [unchanged]\n  └─ writeNote\n        [deviated]: no diagram yet\n"
    )
    // 重なり（R2）は、どれか 1 つの図にあれば、全部を言ってから 1
    edit(a.svg, GOAL, (r) => (r.at = [5, 2]))
    const overlap = cli(["check", other, a.file, "--out", a.out])
    expect(overlap.code).toBe(1)
    expect(overlap.stderr).toContain("overlaps")
    expect(overlap.stdout).toContain("  └─ writeNote\n        [deviated]: ")
  })
})

describe("readDiagramData の名前の側", () => {
  it('"name" の "left"、"right" を読み、引き継ぐ位置に持つ', async () => {
    const { previousLayoutOf } = await import("../src/core/data.js")
    const svg = `<metadata id="robustive-d">
{"format":1,"usecase":"x","cell":[64,60]}
{"id":"control:a","kind":"control","at":[0,0],"name":"left"}
{"id":"control:b","kind":"control","at":[2,0],"name":"right"}
{"id":"control:c","kind":"control","at":[4,0],"name":"above"}
  </metadata>`
    const data = readDiagramData(svg)!
    expect(data.rows.map((r) => r.side ?? null)).toEqual(["left", "right", null])
    const prev = previousLayoutOf(data)
    expect([...prev.sides]).toEqual([
      ["control:a", "left"],
      ["control:b", "right"]
    ])
    expect([...prev.above]).toEqual(["control:c"])
  })
})

describe("入れ替わった記号と、新しい記号の置き方（SPEC 6.3 節）", () => {
  const MEMO = `import { empty, withValues, type Scenes } from "@robustive/robustive-ts"

export const MemoScenes = {
  basics: {
    ユーザは保存ボタンを押す: empty,
    /**
     * @next 保存できない場合_REASON
     * @next GOAL
     */
    システムはメモを保存する: empty
  },
  alternatives: {
    保存できない場合_REASON: empty
  },
  goals: {
    GOAL: empty
  }
} satisfies Scenes
export type MemoScenes = typeof MemoScenes
`
  const memo = (reason = "システムは理由を伝える", goal = "システムは保存したことを知らせる") =>
    MEMO.replaceAll("REASON", reason).replaceAll("GOAL", goal)
  const UNCALLED = "boundary:呼び出し箇所なし@basics/ユーザは保存ボタンを押す"
  const rowOf = (svg: string, id: string): Record<string, unknown> => {
    const line = dataRows(readFileSync(svg, "utf8")).get(id)
    expect(line, id).toBeDefined()
    return JSON.parse((line ?? "{}").replace(/&gt;/g, ">")) as Record<string, unknown>
  }
  const sizeOf = (svg: string): unknown =>
    (
      JSON.parse(
        /<metadata id="robustive-d">\n(.*)\n/.exec(readFileSync(svg, "utf8"))?.[1] ?? "{}"
      ) as { size: unknown }
    ).size

  function memoSetup(text: string): { file: string; out: string; svg: string; src: string } {
    n++
    const file = join(dir, `memo${String(n)}.ts`)
    writeFileSync(file, text, "utf8")
    const src = join(dir, `src${String(n)}`)
    mkdirSync(src)
    writeFileSync(join(src, "other.ts"), "export const nothing = 0\n", "utf8")
    const out = join(dir, `memoOut${String(n)}`)
    return { file, out, src, svg: join(out, "memo.robustive.svg") }
  }

  it("赤い「呼び出し箇所なし」が、画面のバウンダリに変わると、升と線の文字の t を継ぐ。図は広がらない", () => {
    const a = memoSetup(memo())
    const args = [a.file, "--source", a.src, "--out", a.out]
    expect(cli(["visualize", ...args]).code).toBe(0)
    const before = rowOf(a.svg, UNCALLED)
    const label = `label:actor:ユーザ->${UNCALLED}`
    edit(a.svg, label, (row) => (row.t = 0.4))
    const size = sizeOf(a.svg)
    // 画面に、始める呼び出しを足す
    writeFileSync(
      join(a.src, "Memo.tsx"),
      `void helpers.trigger(R.memo.memo.basics.ユーザは保存ボタンを押す())\n`,
      "utf8"
    )
    expect(cli(["update", ...args]).code).toBe(0)
    expect(rowOf(a.svg, "boundary:Memo").at).toEqual(before.at)
    expect(rowOf(a.svg, "label:actor:ユーザ->boundary:Memo").t).toBe(0.4)
    expect(sizeOf(a.svg)).toEqual(size)
    expect(cli(["check", ...args]).code).toBe(0)
  })

  it("シーンの名前を変える（つながりは同じ）と、そのコントロールと、goals の先の「（元の画面）」が、位置を継ぐ", () => {
    const a = memoSetup(memo())
    const args = [a.file, "--source", a.src, "--out", a.out]
    expect(cli(["visualize", ...args]).code).toBe(0)
    const reason = rowOf(a.svg, "control:alternatives/保存できない場合_システムは理由を伝える")
    const goal = rowOf(a.svg, "control:goals/システムは保存したことを知らせる")
    const goalScreen = rowOf(a.svg, "boundary:goals/システムは保存したことを知らせる")
    writeFileSync(a.file, memo("システムは原因を伝える", "システムは保存を知らせる"), "utf8")
    expect(cli(["update", ...args]).code).toBe(0)
    expect(rowOf(a.svg, "control:alternatives/保存できない場合_システムは原因を伝える").at).toEqual(
      reason.at
    )
    expect(rowOf(a.svg, "control:goals/システムは保存を知らせる").at).toEqual(goal.at)
    expect(rowOf(a.svg, "boundary:goals/システムは保存を知らせる").at).toEqual(goalScreen.at)
  })

  it("新しいシーンを 1 つ足すと、つながる相手の近くに置かれ、図は大きく広がらない", () => {
    const a = memoSetup(memo())
    const args = [a.file, "--source", a.src, "--out", a.out]
    expect(cli(["visualize", ...args]).code).toBe(0)
    const [cols, rows] = sizeOf(a.svg) as [number, number]
    writeFileSync(
      a.file,
      memo()
        .replace(
          "     */\n    システムはメモを保存する",
          "     * @next 混み合う場合_システムは待つように伝える\n     */\n    システムはメモを保存する"
        )
        .replace(
          "  goals: {",
          `  goals: {
    混み合う場合_システムは待つように伝える: empty,`
        ),
      "utf8"
    )
    expect(cli(["update", ...args]).code).toBe(0)
    const save = rowOf(a.svg, "control:basics/システムはメモを保存する").at as [number, number]
    const added = rowOf(a.svg, "control:goals/混み合う場合_システムは待つように伝える").at as [
      number,
      number
    ]
    const [cols2, rows2] = sizeOf(a.svg) as [number, number]
    // 図の範囲の外へは、1 列か 1 行ずつしか広げない（記号と、その先のバウンダリの分まで）
    expect(cols2).toBeLessThanOrEqual(cols + 4)
    expect(rows2).toBeLessThanOrEqual(rows + 4)
    expect(Math.abs(added[0] - save[0]) + Math.abs(added[1] - save[1])).toBeLessThanOrEqual(8)
  })

  it("文字のある線の間にバウンダリが増え、文字の置き場が無くなると、間をあける。今ある記号の並びは保ち、知らせる", () => {
    const text = `import { empty, type Scenes } from "@robustive/robustive-ts"

export const MemoScenes = {
  basics: {
    ユーザは保存ボタンを押す: empty,
    /** @next システムは保存したことを知らせる */
    システムはメモを保存する: empty
  },
  alternatives: {},
  goals: {
    システムは保存したことを知らせる: empty
  }
} satisfies Scenes
export type MemoScenes = typeof MemoScenes
`
    const a = memoSetup(text)
    const args = [a.file, "--source", a.src, "--out", a.out]
    // 画面でないファイルから始める: アクターから、コントロールへ、直に線（文字は、シーンの名前）
    const trigger = `void helpers.trigger(R.memo.memo.basics.ユーザは保存ボタンを押す())\n`
    writeFileSync(join(a.src, "start.ts"), trigger, "utf8")
    expect(cli(["visualize", ...args]).code).toBe(0)
    const ACTOR = "actor:ユーザ"
    const SAVE = "control:basics/システムはメモを保存する"
    const DONE = "control:goals/システムは保存したことを知らせる"
    const BACK = "boundary:goals/システムは保存したことを知らせる"
    // 人が直した位置: 1 行に並べ、アクターとコントロールの間に、バウンダリ 1 つ分だけの空きを残す
    const placed: [string, [number, number]][] = [
      [ACTOR, [0, 0]],
      [SAVE, [4, 0]],
      [DONE, [7, 0]],
      [BACK, [9, 0]]
    ]
    for (const [id, at] of placed) edit(a.svg, id, (r) => (r.at = at))
    expect(rowOf(a.svg, `label:${ACTOR}->${SAVE}`)).toBeDefined()
    expect(cli(["check", ...args]).code).toBe(0)

    // 始める所を、画面のファイルに移す: アクター → 画面のバウンダリ → コントロール
    rmSync(join(a.src, "start.ts"))
    writeFileSync(join(a.src, "Memo.tsx"), trigger, "utf8")
    const g = cli(["update", ...args])
    expect(g.code).toBe(0)
    expect(g.stderr).toContain(
      `no room for the edge label, so space was opened: label:${ACTOR}->boundary:Memo\n`
    )
    const at = (id: string): [number, number] => rowOf(a.svg, id).at as [number, number]
    // 左と上へは、ずらさない。今ある記号は、互いの並び（左から右、同じ行）を保つ
    expect(at(ACTOR)).toEqual([0, 0])
    const order = [ACTOR, "boundary:Memo", SAVE, DONE, BACK]
    for (let i = 1; i < order.length; i++) {
      expect(at(order[i] ?? "")[0]).toBeGreaterThan(at(order[i - 1] ?? "")[0])
    }
    for (const id of [SAVE, DONE, BACK]) expect(at(id)[1]).toBe(0)
    // あけた所から右の記号は、まとめて同じだけずれる
    const d = at(SAVE)[0] - 4
    expect(d).toBeGreaterThan(0)
    expect(at(DONE)[0]).toBe(7 + d)
    expect(at(BACK)[0]).toBe(9 + d)
    // 重なりは 0（check は、重なりを落とす）
    const c = cli(["check", ...args])
    expect(c.code).toBe(0)
    expect(c.stderr).not.toContain("overlaps")

    // もう 1 度流しても、1 バイトも違わない（あけるのは、置き場が無いときだけ）
    const first = readFileSync(a.svg, "utf8")
    const again = cli(["update", ...args])
    expect(again.code).toBe(0)
    expect(again.stderr).not.toContain("space was opened")
    expect(readFileSync(a.svg, "utf8")).toBe(first)
  })

  it("入れ替わりが 1 つに決まらなければ、継がない", async () => {
    const { renamedNodes } = await import("../src/core/inherit.js")
    const node = (id: string) => ({ id, kind: "control" as const, label: id })
    const edge = (from: string, to: string) => ({
      id: `${from}->${to}`,
      from,
      to,
      labels: [],
      basics: false,
      arrow: true
    })
    const diagram = {
      usecase: "x",
      nodes: [node("control:a"), node("control:new1"), node("control:new2")],
      edges: [edge("control:a", "control:new1"), edge("control:a", "control:new2")],
      placementOrder: []
    }
    const previous = {
      nodes: new Map([
        ["control:a", { kind: "control" as const, at: [0, 0] as const }],
        ["control:old1", { kind: "control" as const, at: [2, 0] as const }],
        ["control:old2", { kind: "control" as const, at: [4, 0] as const }]
      ]),
      above: new Set<string>(),
      sides: new Map(),
      t: new Map(),
      entities: new Map(),
      ends: { merged: new Set<string>(), copies: new Map<string, string>() },
      edges: [
        ["control:a", "control:old1"],
        ["control:a", "control:old2"]
      ] as const
    }
    expect([...renamedNodes(diagram, previous)]).toEqual([])
    // 1 つだけなら、継ぐ
    const one = { ...diagram, nodes: diagram.nodes.slice(0, 2), edges: diagram.edges.slice(0, 1) }
    const prevOne = { ...previous, edges: previous.edges.slice(0, 1) }
    prevOne.nodes.delete("control:old2")
    expect([...renamedNodes(one, prevOne)]).toEqual([["control:new1", "control:old1"]])
  })
})
