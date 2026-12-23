import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { run } from "../src/command.js"
import { moveNode, readDiagramFile, toggleNode } from "../src/core/index.js"

const MEMO = `import { empty, withValues, type Scenes } from "@robustive/robustive-ts"

export const MemoScenes = {
  basics: {
    ユーザは保存ボタンを押す: empty,
    /**
     * @next 保存できない場合_システムは理由を伝える
     * @next システムは保存したことを知らせる
     */
    システムはメモを保存する: empty
  },
  alternatives: {
    保存できない場合_システムは理由を伝える: empty
  },
  goals: {
    システムは保存したことを知らせる: empty
  }
} satisfies Scenes
export type MemoScenes = typeof MemoScenes
`
const GOAL = "control:goals/システムは保存したことを知らせる"
const SAVE = "control:basics/システムはメモを保存する"
const REASON_EDGE = `${SAVE}->control:alternatives/保存できない場合_システムは理由を伝える`

const dir = mkdtempSync(join(tmpdir(), "robustive-commands-"))
afterAll(() => rmSync(dir, { recursive: true, force: true }))
let n = 0

function cli(argv: string[]) {
  const stdout: string[] = []
  const stderr: string[] = []
  const code = run(argv, { stdout: (t) => stdout.push(t), stderr: (t) => stderr.push(t) })
  return { code, stdout: stdout.join(""), stderr: stderr.join("") }
}

/** 見本の図を作る（定義のファイル、出力のフォルダ、図のファイル） */
function made(): { file: string; out: string; svg: string } {
  n++
  const file = join(dir, `memo${String(n)}.ts`)
  writeFileSync(file, MEMO, "utf8")
  const out = join(dir, `out${String(n)}`)
  expect(cli(["visualize", file, "--out", out]).code).toBe(0)
  return { file, out, svg: join(out, "memo.robustive.svg") }
}

interface ShowJson {
  file: string
  size: [number, number]
  nodes: { id: string; kind: string; at: [number, number]; name: string }[]
  edges: { id: string; label: { id: string; t: number } | null }[]
  warnings: {
    kind: string
    count: number
    items: string[]
    hint: string
    moves?: { id: string; at: [number, number] }[]
  }[]
}

const showJson = (svg: string): ShowJson => {
  const r = cli(["show", svg, "--json"])
  expect(r.code).toBe(0)
  const list = JSON.parse(r.stdout) as ShowJson[]
  expect(list).toHaveLength(1)
  return list[0] as ShowJson
}

describe("show（SPEC 8.1 節）", () => {
  it("大きさ、記号、線、警告を、シェルに貼れる id で出す。--json は、機械が読める形", () => {
    const a = made()
    const text = cli(["show", a.svg])
    expect(text.code).toBe(0)
    expect(text.stdout).toContain(`diagram: ${a.svg}`)
    expect(text.stdout).toMatch(/size: \d+ columns × \d+ rows/)
    expect(text.stdout).toContain(`'${SAVE}'  control`)
    expect(text.stdout).toContain(`'${REASON_EDGE}'  t=`)
    const json = showJson(a.svg)
    expect(json.nodes.map((x) => x.id)).toContain(GOAL)
    expect(json.edges.find((e) => e.id === REASON_EDGE)?.label?.id).toBe(`label:${REASON_EDGE}`)
    expect(json.warnings.filter((w) => w.kind === "far" || w.kind === "empty-rows")).toEqual([])
  })

  it("読めないファイルは 1。引数が無ければ 2", () => {
    const bad = join(dir, "bad.svg")
    writeFileSync(bad, "<svg/>", "utf8")
    expect(cli(["show", bad]).code).toBe(1)
    expect(cli(["show"]).code).toBe(2)
    expect(cli(["show", bad, "--nope"]).code).toBe(2)
  })
})

describe("遠い記号と、記号の無い行の警告（SPEC 8.1 節）", () => {
  it("遠くへ動かすと、show と check が出す。手がかりの move を流すと、消える", () => {
    const a = made()
    const far = cli(["move", a.svg, GOAL, "7,16"])
    expect(far.code).toBe(0)
    expect(far.stdout).toMatch(/\[INFO\]: warnings: \d+ → \d+ \(\d+ more\)/)
    const json = showJson(a.svg)
    const kinds = json.warnings.map((w) => w.kind)
    expect(kinds).toContain("far")
    expect(kinds).toContain("empty-rows")
    const farWarning = json.warnings.find((w) => w.kind === "far")
    expect(farWarning?.items).toContain(GOAL)
    expect(farWarning?.hint).toContain(`robustive move '${a.svg}' '${GOAL}' `)
    // check も、同じ警告を出す（落とさない）
    const check = cli(["check", a.file, "--out", a.out])
    expect(check.code).toBe(0)
    expect(check.stderr).toContain("symbols far from what they connect to")
    expect(check.stderr).toContain("runs of rows with no symbols inside the diagram")
    // 手がかりのとおりに動かす
    for (const m of farWarning?.moves ?? []) {
      expect(cli(["move", a.svg, m.id, `${String(m.at[0])},${String(m.at[1])}`]).code).toBe(0)
    }
    const after = showJson(a.svg).warnings.map((w) => w.kind)
    expect(after).not.toContain("far")
    expect(after).not.toContain("empty-rows")
  })

  it("位置を引き継いで作った図に、遠い記号があれば、update が知らせる", () => {
    const a = made()
    expect(cli(["move", a.svg, GOAL, "7,16"]).code).toBe(0)
    const g = cli(["update", a.file, "--out", a.out])
    expect(g.code).toBe(0)
    expect(g.stderr).toContain(`[WARN]: ${a.svg}: symbols far from what they connect to`)
    // --relayout なら、引き継がないので、知らせない
    const r = cli(["update", a.file, "--out", a.out, "--relayout"])
    expect(r.stderr).not.toContain("far from")
  })
})

describe("move、label、name（SPEC 8.1 節）", () => {
  it("move の結果は、エディタの moveNode と 1 バイトも違わない。update で作り直しても変わらず、check は 0", () => {
    const a = made()
    const before = readFileSync(a.svg, "utf8")
    const model = readDiagramFile(before)
    if (!model.ok) throw new Error(model.reason)
    const at = model.model.layout.at.get(GOAL) ?? [0, 0]
    const cell: [number, number] = [at[0], at[1] + 2]
    const editor = moveNode(model.model, GOAL, cell)
    if (!editor.ok) throw new Error(editor.reason)
    const r = cli(["move", a.svg, GOAL, `${String(cell[0])},${String(cell[1])}`])
    expect(r.code).toBe(0)
    expect(r.stdout).toContain(`[rewrite]: ${a.svg}`)
    const moved = readFileSync(a.svg, "utf8")
    expect(moved).toBe(editor.svg)
    expect(cli(["update", a.file, "--out", a.out]).code).toBe(0)
    expect(readFileSync(a.svg, "utf8")).toBe(moved)
    expect(cli(["check", a.file, "--out", a.out]).code).toBe(0)
  })

  it("置けないとき（重なり、図の外、無い id）は、書き換えずに 1。使い方の誤りは 2", () => {
    const a = made()
    const before = readFileSync(a.svg, "utf8")
    const save = showJson(a.svg).nodes.find((x) => x.id === SAVE)?.at ?? [0, 0]
    const overlap = cli(["move", a.svg, GOAL, `${String(save[0])},${String(save[1])}`])
    expect(overlap.code).toBe(1)
    expect(overlap.stderr).toContain("(file not changed)")
    expect(cli(["move", a.svg, GOAL, "-1,0"]).code).toBe(1)
    expect(cli(["move", a.svg, "control:無い", "0,0"]).stderr).toContain(
      "no such symbol in the diagram"
    )
    expect(cli(["label", a.svg, REASON_EDGE, "0.33"]).code).toBe(1)
    expect(readFileSync(a.svg, "utf8")).toBe(before)
    expect(cli(["move", a.svg, GOAL, "3"]).code).toBe(2)
    expect(cli(["move", a.svg, GOAL]).code).toBe(2)
    expect(cli(["label", a.svg, REASON_EDGE, "x"]).code).toBe(2)
    expect(cli(["name", a.svg, GOAL, "middle"]).code).toBe(2)
  })

  it("label は線の id（label: を付けても）で t を、name は名前の側を変える", () => {
    const a = made()
    expect(cli(["label", a.svg, REASON_EDGE, "0.4"]).code).toBe(0)
    expect(showJson(a.svg).edges.find((e) => e.id === REASON_EDGE)?.label?.t).toBe(0.4)
    expect(cli(["label", a.svg, `label:${REASON_EDGE}`, "0.6"]).code).toBe(0)
    expect(showJson(a.svg).edges.find((e) => e.id === REASON_EDGE)?.label?.t).toBe(0.6)
    const side = cli(["name", a.svg, GOAL, "above"])
    expect(side.code).toBe(0)
    expect(showJson(a.svg).nodes.find((x) => x.id === GOAL)?.name).toBe("above")
    expect(cli(["check", a.file, "--out", a.out]).code).toBe(0)
  })
})

describe("split、merge（SPEC 8.1 節）", () => {
  const END = `import { empty, withValues, type Scenes } from "@robustive/robustive-ts"

export const EndScenes = {
  basics: {
    ユーザは始める: empty,
    /** @next 確かめられない場合_システムはやり直す */
    システムは確かめる: empty,
    /** @next システムは終える */
    確かめられた場合_システムは進める: empty
  },
  alternatives: {
    /** @next システムは終える */
    確かめられない場合_システムはやり直す: empty
  },
  goals: {
    システムは終える: empty
  }
} satisfies Scenes
export type EndScenes = typeof EndScenes
`
  const END_ID = "control:goals/システムは終える"

  it("終わりのシーンを、まとめて、分ける。エディタの切り替えと 1 バイトも違わない。分けられない記号は 1", () => {
    n++
    const file = join(dir, `end${String(n)}.ts`)
    writeFileSync(file, END, "utf8")
    const out = join(dir, `endOut${String(n)}`)
    expect(cli(["visualize", file, "--out", out]).code).toBe(0)
    const svg = join(out, "end.robustive.svg")
    const ids = () => showJson(svg).nodes.map((x) => x.id)
    const wasSplit = ids().includes(`${END_ID}#2`)
    const first = wasSplit ? "merge" : "split"
    const second = wasSplit ? "split" : "merge"
    const step = (command: string): void => {
      const text = readFileSync(svg, "utf8")
      const model = readDiagramFile(text)
      if (!model.ok) throw new Error(model.reason)
      const editor = toggleNode(model.model, END_ID)
      if (!editor.ok) throw new Error(editor.reason)
      const r = cli([command, svg, END_ID])
      expect(r.code, r.stderr).toBe(0)
      expect(readFileSync(svg, "utf8")).toBe(editor.svg)
    }
    // 今の形と同じ向きは、断る
    expect(cli([second, svg, END_ID]).code).toBe(1)
    step(first)
    expect(ids().includes(`${END_ID}#2`)).toBe(!wasSplit)
    step(second)
    expect(ids().includes(`${END_ID}#2`)).toBe(wasSplit)
    expect(cli(["check", file, "--out", out]).code).toBe(0)
    expect(cli(["split", svg, "control:basics/システムは確かめる"]).stderr).toContain(
      "this symbol can be neither split nor merged"
    )
  })
})
