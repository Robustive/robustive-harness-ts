import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs"
import { writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, relative } from "node:path"
import { runInNewContext } from "node:vm"
import { build } from "esbuild"
import { afterAll, describe, expect, it } from "vitest"
import { run } from "../src/command.js"
import {
  canPlace,
  moveNode,
  readDiagramFile,
  writeDiagramFile,
  type DiagramFileModel
} from "../src/core/index.js"
import { dragTo, drop, startDrag } from "../editor/src/drag.js"
import { extensionOptions, webviewOptions } from "../editor/esbuild.config.mjs"
import { DIAGRAMS_DIR, ROOT } from "./helpers.js"

const APP_DIAGRAMS = join(ROOT, "examples", "app", "diagrams")

const svgFiles = (dir: string): string[] =>
  readdirSync(dir)
    .filter((f) => f.endsWith(".robustive.svg"))
    .sort()
    .map((f) => join(dir, f))

const ALL = [...svgFiles(DIAGRAMS_DIR), ...svgFiles(APP_DIAGRAMS)]

function modelOf(path: string): DiagramFileModel {
  const read = readDiagramFile(readFileSync(path, "utf8"))
  if (!read.ok) throw new Error(read.reason)
  return read.model
}

/** 2 つの文の、違う行（後の文の側） */
function changedLines(before: string, after: string): string[] {
  const a = new Set(before.split("\n"))
  return after.split("\n").filter((l) => !a.has(l))
}

const SAVE_NOTE = join(DIAGRAMS_DIR, "saveNote.robustive.svg")
const GOAL_SCREEN = "boundary:goals/システムは保存したことを知らせる"
const GOAL = "control:goals/システムは保存したことを知らせる"

describe("図のファイルだけから描き直す（SPEC 9.1 節）", () => {
  for (const path of ALL) {
    it(`${relative(ROOT, path)}: 読んで、そのまま書くと、1 バイトも違わない`, () => {
      const text = readFileSync(path, "utf8")
      expect(writeDiagramFile(modelOf(path))).toBe(text)
    })

    it(`${relative(ROOT, path)}: 記号を今の升に置き直しても（作り直しと同じ道）、1 バイトも違わない`, () => {
      const text = readFileSync(path, "utf8")
      const model = modelOf(path)
      for (const [id, cell] of model.layout.at) {
        const moved = moveNode(model, id, cell)
        expect(moved.ok && moved.svg).toBe(text)
      }
    })
  }

  it("古い形の版のファイルは、読まずに、作り直しを促す", () => {
    const text = readFileSync(SAVE_NOTE, "utf8").replace(`{"format":2,`, `{"format":1,`)
    const read = readDiagramFile(text)
    expect(read.ok).toBe(false)
    expect(!read.ok && read.reason).toContain("generate で作り直す")
    expect(readDiagramFile("<svg/>").ok).toBe(false)
  })
})

describe("記号を動かす（SPEC 9.1 節）", () => {
  const text = readFileSync(SAVE_NOTE, "utf8")
  const model = modelOf(SAVE_NOTE)

  it("動かすと、その記号の at の行と、つながる線の絵、記号の絵だけが変わる（図は下へ広がる）", () => {
    const moved = moveNode(model, GOAL_SCREEN, [9, 4])
    expect(moved.ok).toBe(true)
    if (!moved.ok) return
    const changed = changedLines(text, moved.svg)
    const escaped = (id: string): string => id.replace(/>/g, "&gt;")
    const edge = escaped(`${GOAL}->${GOAL_SCREEN}`)
    expect(changed.length).toBe(6)
    expect(changed).toContain(
      `{"id":"${GOAL_SCREEN}","kind":"boundary","at":[9,4],"label":"（元の画面）"}`
    )
    expect(changed.some((l) => l.startsWith(`  <g data-id="${edge}" data-kind="edge"`))).toBe(true)
    expect(changed.some((l) => l.startsWith(`  <g data-id="${GOAL_SCREEN}"`))).toBe(true)
    // 図の大きさ（1 行め、データの頭、下地）
    expect(changed.filter((l) => l.includes("360")).length).toBe(2)
    expect(changed).toContain(`{"format":2,"usecase":"saveNote","cell":[64,60],"size":[11,6]}`)
  })

  it("動かして、元の升へ戻すと、1 バイトも違わない", () => {
    const there = moveNode(model, GOAL_SCREEN, [9, 4])
    expect(there.ok).toBe(true)
    if (!there.ok) return
    const back = moveNode(there.model, GOAL_SCREEN, [9, 2])
    expect(back.ok && back.svg).toBe(text)
  })

  it("ほかの記号や名前と重なる升、図の左と上にはみ出す升は、断る", () => {
    const onto = canPlace(model, GOAL_SCREEN, [7, 2])
    expect(onto.ok).toBe(false)
    expect(!onto.ok && onto.with).toContain(GOAL)
    expect(moveNode(model, GOAL_SCREEN, [7, 2]).ok).toBe(false)
    expect(canPlace(model, GOAL_SCREEN, [-1, 2]).ok).toBe(false)
    expect(canPlace(model, GOAL_SCREEN, [9, -1]).ok).toBe(false)
    // 右と下へは、広げて置ける
    expect(canPlace(model, GOAL_SCREEN, [20, 9]).ok).toBe(true)
  })

  it("掴んで動かす操作: 升に吸い付き、置けない升は赤（check が ok でない）、放すと元へ戻す", () => {
    const [w, h] = model.layout.cell
    const at = model.layout.at.get(GOAL_SCREEN)!
    const grab = { x: at[0] * w + 70, y: at[1] * h + 40 }
    const state = startDrag(model, GOAL_SCREEN, grab)!
    // 半升より少しだけ動かすと、元の升のまま
    expect(dragTo(model, state, { x: grab.x + w * 0.4, y: grab.y }).cell).toEqual(at)
    expect(drop(model, state, { x: grab.x + w * 0.4, y: grab.y })).toEqual({ kind: "none" })
    // 2 升下へ
    const down = { x: grab.x, y: grab.y + h * 2.2 }
    const view = dragTo(model, state, down)
    expect(view.cell).toEqual([9, 4])
    expect(view.check.ok).toBe(true)
    expect(view.model.layout.at.get(GOAL_SCREEN)).toEqual([9, 4])
    const result = drop(model, state, down)
    expect(result.kind).toBe("moved")
    // 左のコントロールの上へ
    const onto = { x: grab.x - w * 2, y: grab.y }
    expect(dragTo(model, state, onto).check.ok).toBe(false)
    expect(drop(model, state, onto).kind).toBe("refused")
  })
})

describe("エディタで動かした図は、CLI の check を通り、generate を流しても変わらない", () => {
  const dir = mkdtempSync(join(tmpdir(), "robustive-d-editor-"))
  afterAll(() => rmSync(dir, { recursive: true, force: true }))
  const offsets: [number, number][] = [
    [1, 0],
    [0, 1],
    [2, 1],
    [0, 3],
    [3, 0],
    [-1, 0],
    [0, -1]
  ]
  /** 各図の、id の順に k 番めの記号を、置ける升へ動かす（決まった順で試す） */
  const moveAll = (out: string, k: number): number => {
    let moved = 0
    for (const path of svgFiles(out)) {
      const model = modelOf(path)
      const ids = [...model.layout.at.keys()].sort()
      const id = ids[(k * 5) % ids.length]!
      const [c, r] = model.layout.at.get(id)!
      for (const [dc, dr] of offsets) {
        const result = moveNode(model, id, [c + dc, r + dr])
        if (result.ok) {
          writeFileSync(path, result.svg, "utf8")
          moved++
          break
        }
      }
    }
    return moved
  }
  const cli = (argv: string[]): number =>
    run(argv, { stdout: () => undefined, stderr: () => undefined })

  const cases = [
    {
      name: "見本の定義",
      from: DIAGRAMS_DIR,
      args: ["saveNote.ts", "placeOrder.ts", "registerLongNames.ts"].map((f) =>
        join(ROOT, "examples", "scenes", f)
      )
    },
    {
      name: "見本のアプリ",
      from: APP_DIAGRAMS,
      args: [
        join(ROOT, "examples/app/src/domain/usecases/account/signIn.ts"),
        join(ROOT, "examples/app/src/domain/usecases/shop/placeOrder.ts"),
        "--source",
        join(ROOT, "examples/app/src"),
        "--project",
        join(ROOT, "examples/app/tsconfig.json")
      ]
    }
  ]
  for (const c of cases) {
    it(c.name, () => {
      const out = join(dir, c.name)
      mkdirSync(out, { recursive: true })
      for (const path of svgFiles(c.from)) copyFileSync(path, join(out, path.split("/").pop()!))
      for (const k of [1, 2, 3]) {
        expect(moveAll(out, k)).toBeGreaterThan(0)
        const before = svgFiles(out).map((p) => readFileSync(p, "utf8"))
        expect(cli(["check", ...c.args, "--out", out])).toBe(0)
        expect(cli(["generate", ...c.args, "--out", out])).toBe(0)
        expect(svgFiles(out).map((p) => readFileSync(p, "utf8"))).toEqual(before)
      }
    })
  }

  it("見えない記号（画面から呼ばれていない操作の行き先。SPEC 5.2 節）も動かせ、check と generate に合う", () => {
    const c = cases[1]!
    const out = join(dir, "見えない記号")
    mkdirSync(out, { recursive: true })
    for (const path of svgFiles(c.from)) copyFileSync(path, join(out, path.split("/").pop()!))
    const path = join(out, "placeOrder.ユーザは注文を取り消す.robustive.svg")
    const model = modelOf(path)
    const id = "missing:alternatives/ユーザは注文を取り消す"
    const [col, row] = model.layout.at.get(id)!
    const moved = moveNode(model, id, [col, row + 2])
    expect(moved.ok).toBe(true)
    if (!moved.ok) return
    expect(moved.svg).toContain(
      `{"id":"${id}","kind":"missing","at":[${col},${row + 2}],"label":""}`
    )
    writeFileSync(path, moved.svg, "utf8")
    expect(cli(["check", ...c.args, "--out", out])).toBe(0)
    expect(cli(["generate", ...c.args, "--out", out])).toBe(0)
    expect(readFileSync(path, "utf8")).toBe(moved.svg)
  })
})

describe("エディタの束（esbuild）", () => {
  it("画面の側の束は、src/core と editor/src だけ。node: と typescript と vscode を含まない", async () => {
    const result = await build({ ...webviewOptions, write: false, metafile: true })
    const inputs = Object.keys(result.metafile.inputs)
    expect(inputs.length).toBeGreaterThan(0)
    for (const input of inputs) expect(input).toMatch(/^(src\/core|editor\/src)\//)
    const code = result.outputFiles[0]!.text
    expect(code).not.toMatch(/\brequire\(/)
    expect(code).not.toContain("node:")
  })

  it("拡張の側の束は、vscode だけを外に置く（typescript を含まない）", async () => {
    const result = await build({ ...extensionOptions, write: false, metafile: true })
    const inputs = Object.keys(result.metafile.inputs)
    for (const input of inputs) expect(input).not.toContain("node_modules/typescript")
    const imports = Object.values(result.metafile.outputs).flatMap((o) =>
      o.imports.filter((i) => i.external).map((i) => i.path)
    )
    expect([...new Set(imports)].sort()).toEqual(["node:crypto", "vscode"])
  })

  it("画面の側の束は、DOM の無い所でも読み込め、届いた文を、描き直して出す", async () => {
    const result = await build({ ...webviewOptions, write: false })
    const code = result.outputFiles[0]!.text
    const posted: unknown[] = []
    const listeners = new Map<string, (e: unknown) => void>()
    const element = () => ({
      innerHTML: "",
      textContent: "",
      className: "",
      classList: { add: () => undefined, remove: () => undefined },
      addEventListener: () => undefined,
      // DOM が無いので、描いた SVG は見つからない（点線の枠と、行き先の印は、出さない）
      querySelector: () => null
    })
    const elements = { status: element(), diagram: element() }
    runInNewContext(code, {
      acquireVsCodeApi: () => ({ postMessage: (m: unknown) => posted.push(m) }),
      document: { getElementById: (id: "status" | "diagram") => elements[id] },
      window: {
        addEventListener: (type: string, f: (e: unknown) => void) => listeners.set(type, f)
      },
      Intl
    })
    expect(posted).toEqual([{ type: "ready" }])
    const text = readFileSync(SAVE_NOTE, "utf8")
    listeners.get("message")!({ data: { type: "update", text } })
    expect(elements.diagram.innerHTML).toBe(text)
    listeners.get("message")!({ data: { type: "update", text: "<svg/>" } })
    expect(elements.diagram.innerHTML).toBe("")
    expect(elements.status.className).toBe("error")
  })
})
