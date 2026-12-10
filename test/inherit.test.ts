import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { run } from "../src/command.js"
import { readDiagramData } from "../src/core/data.js"

const BASE = `type Empty = Record<string, never>

export type SaveNoteScenes = {
  basics: {
    /** @boundary メモの画面 */
    ユーザは保存ボタンを押す: { title: string; body: string }
    システムはメモを保存する: {
      /** @entity メモ */
      note: { title: string; body: string }
    }
  }
  alternatives: ALTERNATIVES
  goals: GOALS
}
`
const GOALS = `{
    /** @from システムはメモを保存する */
    システムは保存したことを知らせる: Empty
  }`
const ADDED = `{
    /** @from システムはメモを保存する */
    タイトルが空の場合_システムは入力を促す: Empty
  }`

function scenes(alternatives: string, goals: string): string {
  return BASE.replace("ALTERNATIVES", alternatives).replace("GOALS", goals)
}

const dir = mkdtempSync(join(tmpdir(), "robustive-d-inherit-"))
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
    const { file, out, svg } = setup(scenes("Empty", GOALS))
    expect(cli(["generate", file, "--out", out]).code).toBe(0)
    const first = readFileSync(svg, "utf8")
    expect(cli(["generate", file, "--out", out]).code).toBe(0)
    expect(readFileSync(svg, "utf8")).toBe(first)
    expect(cli(["check", file, "--out", out]).code).toBe(0)
  })

  it("手で直した、記号の升、名前の側、線の文字の t を保つ。--relayout で、全部を置き直す", () => {
    const { file, out, svg } = setup(scenes("Empty", GOALS))
    cli(["generate", file, "--out", out])
    const fresh = readFileSync(svg, "utf8")
    edit(svg, GOAL, (r) => (r.at = [7, 5]))
    edit(svg, SCREEN, (r) => (r.name = "above"))
    edit(svg, LABEL, (r) => (r.t = 0.55))
    const edited = dataRows(readFileSync(svg, "utf8"))
    const r = cli(["generate", file, "--out", out])
    expect(r.code).toBe(0)
    expect(r.stderr).not.toContain("置き直した")
    const after = dataRows(readFileSync(svg, "utf8"))
    for (const id of [GOAL, SCREEN, LABEL]) expect(after.get(id)).toBe(edited.get(id))
    expect(after.get(GOAL)).toContain(`"at":[7,5]`)
    expect(after.get(SCREEN)).toContain(`"name":"above"`)
    expect(after.get(LABEL)).toContain(`"t":0.55`)
    // ほかの記号も、動かない
    expect([...after]).toEqual([...edited])
    expect(cli(["check", file, "--out", out]).code).toBe(0)

    expect(cli(["generate", file, "--out", out, "--relayout"]).code).toBe(0)
    expect(readFileSync(svg, "utf8")).toBe(fresh)
  })

  it("手で横に出した名前（name: right）を保つ。重なる横の名前は、下に戻して知らせる。check は重なりを落とす", () => {
    const { file, out, svg } = setup(scenes("Empty", GOALS))
    cli(["generate", file, "--out", out])
    const END = "boundary:goals/システムは保存したことを知らせる"
    edit(svg, END, (r) => (r.name = "right"))
    expect(cli(["check", file, "--out", out]).code).toBe(0)
    expect(cli(["generate", file, "--out", out]).code).toBe(0)
    expect(dataRows(readFileSync(svg, "utf8")).get(END)).toContain(`"name":"right"`)
    // 画面の名前を左に出すと、アクターからの線の文字に重なる
    edit(svg, SCREEN, (r) => (r.name = "left"))
    const c = cli(["check", file, "--out", out])
    expect(c.code).toBe(1)
    expect(c.stderr).toContain("重なる")
    const g = cli(["generate", file, "--out", out])
    expect(g.stderr).toContain(`引き継いだ名前の側（横）が重なるので、下に戻した: ${SCREEN}`)
    expect(dataRows(readFileSync(svg, "utf8")).get(SCREEN)).not.toContain(`"name"`)
    expect(cli(["check", file, "--out", out]).code).toBe(0)
  })

  it("シーンを足すと、今ある記号は動かず、新しい記号は重ならずに置かれる。check は、作り直す前は 1", () => {
    const { file, out, svg } = setup(scenes("Empty", GOALS))
    cli(["generate", file, "--out", out])
    const before = dataRows(readFileSync(svg, "utf8"))
    writeFileSync(file, scenes(ADDED, GOALS), "utf8")
    const c = cli(["check", file, "--out", out])
    expect(c.code).toBe(1)
    expect(c.stderr).toContain(
      "図に足りない: control:alternatives/タイトルが空の場合_システムは入力を促す"
    )
    expect(c.stderr).toContain("直し方: robustive-d generate")
    expect(cli(["generate", file, "--out", out]).code).toBe(0)
    const after = dataRows(readFileSync(svg, "utf8"))
    for (const [id, row] of before) expect(after.get(id)).toBe(row)
    expect(after.has("control:alternatives/タイトルが空の場合_システムは入力を促す")).toBe(true)
    // 重ならない（check は、重なりを落とす）
    expect(cli(["check", file, "--out", out]).code).toBe(0)
  })

  it("シーンを消すと、その記号は消え、ほかは動かない（空いた列は詰めない）", () => {
    const { file, out, svg } = setup(scenes("Empty", GOALS))
    cli(["generate", file, "--out", out])
    const before = dataRows(readFileSync(svg, "utf8"))
    writeFileSync(file, scenes("Empty", "Empty"), "utf8")
    expect(cli(["check", file, "--out", out]).code).toBe(1)
    expect(cli(["generate", file, "--out", out]).code).toBe(0)
    const after = dataRows(readFileSync(svg, "utf8"))
    expect(after.has(GOAL)).toBe(false)
    for (const [id, row] of after) expect(row).toBe(before.get(id))
    expect(cli(["check", file, "--out", out]).code).toBe(0)
  })

  it("重なる位置に書き換えたファイルは、check が 1。generate は、そのものだけ置き直して、警告", () => {
    const { file, out, svg } = setup(scenes("Empty", GOALS))
    cli(["generate", file, "--out", out])
    const before = dataRows(readFileSync(svg, "utf8"))
    edit(svg, GOAL, (r) => (r.at = [5, 2]))
    const c = cli(["check", file, "--out", out])
    expect(c.code).toBe(1)
    expect(c.stderr).toContain("重なる")
    const g = cli(["generate", file, "--out", out])
    expect(g.code).toBe(0)
    expect(g.stderr).toContain(`引き継いだ位置が重なるので、置き直した: ${GOAL}`)
    const after = dataRows(readFileSync(svg, "utf8"))
    expect(after.get(GOAL)).not.toContain(`"at":[5,2]`)
    expect(after.get("control:basics/システムはメモを保存する")).toBe(
      before.get("control:basics/システムはメモを保存する")
    )
    expect(cli(["check", file, "--out", out]).code).toBe(0)
  })

  it("形の版が違うファイルは、引き継がずに置き直し、1 行で知らせる", () => {
    const { file, out, svg } = setup(scenes("Empty", GOALS))
    cli(["generate", file, "--out", out])
    const fresh = readFileSync(svg, "utf8")
    edit(svg, GOAL, (r) => (r.at = [7, 5]))
    writeFileSync(svg, readFileSync(svg, "utf8").replace(`{"format":2,`, `{"format":1,`), "utf8")
    expect(readDiagramData(readFileSync(svg, "utf8"))?.format).toBe(1)
    const g = cli(["generate", file, "--out", out])
    expect(g.stderr).toContain("図の形の版が違う")
    expect(readFileSync(svg, "utf8")).toBe(fresh)
  })
})

describe("check（SPEC 8 節）: データの行の中身（形の版 2）", () => {
  it("記号の名前や、線の行が、定義から作るものと違えば落とし、generate が書き直す", () => {
    const { file, out, svg } = setup(scenes("Empty", GOALS))
    cli(["generate", file, "--out", out])
    const fresh = readFileSync(svg, "utf8")
    edit(svg, SCREEN, (r) => (r.label = "古い名前"))
    const c = cli(["check", file, "--out", out])
    expect(c.code).toBe(1)
    expect(c.stderr).toContain("名前: 古い名前")
    expect(cli(["generate", file, "--out", out]).code).toBe(0)
    expect(readFileSync(svg, "utf8")).toBe(fresh)
    edit(svg, `${GOAL}->boundary:goals/システムは保存したことを知らせる`, (r) => (r.basics = false))
    expect(cli(["check", file, "--out", out]).code).toBe(1)
  })
})

describe("check（SPEC 8 節）", () => {
  it("図のファイルが無ければ、1", () => {
    const { file, out } = setup(scenes("Empty", GOALS))
    const c = cli(["check", file, "--out", out])
    expect(c.code).toBe(1)
    expect(c.stderr).toContain("図のファイルが無い")
  })

  it("位置だけを直した図は、0。ファイルは書き換えない", () => {
    const { file, out, svg } = setup(scenes("Empty", GOALS))
    cli(["generate", file, "--out", out])
    edit(svg, GOAL, (r) => (r.at = [7, 6]))
    const text = readFileSync(svg, "utf8")
    expect(cli(["check", file, "--out", out]).code).toBe(0)
    expect(readFileSync(svg, "utf8")).toBe(text)
  })

  it("図が 2 つ以上でも、全部を見てから、符号を決める", () => {
    const a = setup(scenes("Empty", GOALS))
    cli(["generate", a.file, "--out", a.out])
    const other = join(dir, "other.ts")
    writeFileSync(
      other,
      scenes("Empty", GOALS).replace("SaveNoteScenes", "WriteNoteScenes"),
      "utf8"
    )
    const c = cli(["check", other, a.file, "--out", a.out])
    expect(c.code).toBe(1)
    expect(c.stderr).toContain("writeNote.robustive.svg: 図のファイルが無い")
    expect(c.stdout).toContain("合っている:")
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
