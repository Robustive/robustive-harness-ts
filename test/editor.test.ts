import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs"
import { writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, relative } from "node:path"
import { runInNewContext } from "node:vm"
import { build } from "esbuild"
import { afterAll, describe, expect, it } from "vitest"
import { run } from "../src/command.js"
import {
  canMoveLabel,
  canPlace,
  canSetNameSide,
  labelT,
  labelTAt,
  moveLabel,
  moveNode,
  nameSide,
  nameSideAt,
  previewLabel,
  readDiagramFile,
  setNameSide,
  snapT,
  writeDiagramFile,
  type DiagramFileModel
} from "../src/core/index.js"
import {
  dragTo,
  drop,
  dropLabel,
  dropName,
  labelDragTo,
  nameDragTo,
  startDrag,
  startLabelDrag,
  startNameDrag
} from "../editor/src/drag.js"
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
    const text = readFileSync(SAVE_NOTE, "utf8").replace(`{"format":1,`, `{"format":2,`)
    const read = readDiagramFile(text)
    expect(read.ok).toBe(false)
    expect(!read.ok && read.reason).toContain("regenerate it with robustive update")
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
    expect(changed).toContain(`{"format":1,"usecase":"saveNote","cell":[64,60],"size":[11,6]}`)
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

describe("エディタで動かした図は、CLI の check を通り、update を流しても変わらない", () => {
  const dir = mkdtempSync(join(tmpdir(), "robustive-editor-"))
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
      args: ["saveNote.ts", "placeOrder.ts", "registerLongNames.ts", "reserveSeat.ts"].map((f) =>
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
      // 目次は、位置に寄らない（動かしても、check は目次を落とさない）
      copyFileSync(join(c.from, "README.md"), join(out, "README.md"))
      for (const k of [1, 2, 3]) {
        expect(moveAll(out, k)).toBeGreaterThan(0)
        const before = svgFiles(out).map((p) => readFileSync(p, "utf8"))
        expect(cli(["check", ...c.args, "--out", out])).toBe(0)
        expect(cli(["update", ...c.args, "--out", out])).toBe(0)
        expect(svgFiles(out).map((p) => readFileSync(p, "utf8"))).toEqual(before)
      }
    })
  }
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

describe("線の文字の位置（t）と、名前の側を動かす（T-4.7）", () => {
  const dir = mkdtempSync(join(tmpdir(), "robustive-editor-label-"))
  afterAll(() => rmSync(dir, { recursive: true, force: true }))
  const labelIdsOf = (model: DiagramFileModel): string[] =>
    model.diagram.edges.filter((e) => e.labels.length > 0).map((e) => `label:${e.id}`)
  const escaped = (id: string): string => id.replace(/>/g, "&gt;")

  for (const path of ALL) {
    it(`${relative(ROOT, path)}: 今の t と今の側に置き直しても、1 バイトも違わない`, () => {
      const text = readFileSync(path, "utf8")
      const model = modelOf(path)
      for (const id of labelIdsOf(model)) {
        const result = moveLabel(model, id, labelT(model, id)!)
        expect(result.ok && result.svg).toBe(text)
      }
      for (const node of model.diagram.nodes) {
        const result = setNameSide(model, node.id, nameSide(model, node.id)!)
        expect(result.ok && result.svg).toBe(text)
      }
    })
  }

  /** 見本の図のうち、t を動かせる、初めの線の文字と t（決まった順で探す） */
  const firstMovable = (): { path: string; id: string; t: number } => {
    for (const path of ALL) {
      const model = modelOf(path)
      for (const id of labelIdsOf(model)) {
        const cur = labelT(model, id)!
        for (const t of [0.3, 0.35, 0.4, 0.6, 0.65, 0.7]) {
          if (t !== cur && canMoveLabel(model, id, t).ok) return { path, id, t }
        }
      }
    }
    throw new Error("動かせる線の文字が無い")
  }

  it("線の文字を動かすと、その t の行と、その線の絵だけが変わる。元へ戻すと、1 バイトも違わない", () => {
    const { path, id, t } = firstMovable()
    const text = readFileSync(path, "utf8")
    const model = modelOf(path)
    const before = labelT(model, id)!
    const moved = moveLabel(model, id, t)
    expect(moved.ok).toBe(true)
    if (!moved.ok) return
    const changed = changedLines(text, moved.svg)
    expect(changed).toEqual(
      expect.arrayContaining([`{"id":"${escaped(id)}","kind":"label","t":${t}}`])
    )
    const edgeId = escaped(id.slice("label:".length))
    expect(
      changed
        .filter((l) => !l.startsWith("{"))
        .every((l) => l.startsWith(`  <g data-id="${edgeId}"`))
    ).toBe(true)
    expect(changed.length).toBe(2)
    const back = moveLabel(moved.model, id, before)
    expect(back.ok && back.svg).toBe(text)
  })

  it("線の文字は、範囲の外（0.2 から 0.8）と、刻みに合わない t、重なる t を、断る", () => {
    const model = modelOf(SAVE_NOTE)
    const id = labelIdsOf(model)[0]!
    expect(canMoveLabel(model, id, 0.9).ok).toBe(false)
    expect(canMoveLabel(model, id, 0.52).ok).toBe(false)
    expect(snapT(0.52)).toBe(0.5)
    expect(snapT(0.99)).toBe(0.8)
    expect(snapT(0.01)).toBe(0.2)
    // 見本のどこかに、重なる t がある。それは、断る
    let refused = 0
    for (const path of ALL) {
      const m = modelOf(path)
      for (const l of labelIdsOf(m)) {
        for (const t of [0.2, 0.25, 0.3, 0.7, 0.75, 0.8]) {
          const check = canMoveLabel(m, l, t)
          if (check.ok) continue
          refused++
          expect(moveLabel(m, l, t).ok).toBe(false)
        }
      }
    }
    expect(refused).toBeGreaterThan(0)
  })

  it("掴んで動かす操作: 線の上の、いちばん近い t（0.05 刻み）に吸い付く", () => {
    const { path, id, t } = firstMovable()
    const model = modelOf(path)
    const state = startLabelDrag(model, id)!
    expect(state.origin).toBe(labelT(model, id))
    const target = previewLabel(model, id, t)
    const label = target.diagram.edges.find((e) => `label:${e.id}` === id)!
    // 置いた t の、文字の真ん中を指す
    const route = labelTAt(target, id, { x: 0, y: 0 })
    expect(route).not.toBeNull()
    const center = (() => {
      // t の点を、線の上で探す（0 から 1 を細かく見て、labelTAt が t になる点）
      for (let x = 0; x <= target.layout.size[0] * 64; x += 4) {
        for (let y = 0; y <= target.layout.size[1] * 60; y += 4) {
          if (labelTAt(target, id, { x, y }) === t) return { x, y }
        }
      }
      return null
    })()
    expect(center).not.toBeNull()
    expect(label).toBeDefined()
    const view = labelDragTo(model, state, center!)
    expect(view.t).toBe(t)
    expect(view.check.ok).toBe(true)
    expect(dropLabel(model, state, center!).kind).toBe("moved")
  })

  it("名前を横に出すと、その記号の name の行と、記号の絵だけが変わる。元へ戻すと、1 バイトも違わない", () => {
    for (const path of ALL) {
      const text = readFileSync(path, "utf8")
      const model = modelOf(path)
      for (const node of model.diagram.nodes) {
        if (nameSide(model, node.id) !== "below") continue
        for (const side of ["right", "left"] as const) {
          if (!canSetNameSide(model, node.id, side).ok) continue
          const moved = setNameSide(model, node.id, side)
          if (!moved.ok) continue
          const changed = changedLines(text, moved.svg).filter(
            (l) => !l.startsWith("<svg") && !l.startsWith("  <rect") && !l.includes('"format":1')
          )
          expect(changed.length).toBe(2)
          expect(changed.some((l) => l.includes(`"name":"${side}"`))).toBe(true)
          expect(changed.some((l) => l.startsWith(`  <g data-id="${escaped(node.id)}"`))).toBe(true)
          const back = setNameSide(moved.model, node.id, "below")
          expect(back.ok && back.svg).toBe(text)
          return
        }
      }
    }
    throw new Error("名前を横に出せる記号が無い")
  })

  it("名前の側は、記号の中心から見た向きで決まる。図の左か上にはみ出す側、重なる側は、断る", () => {
    const model = modelOf(SAVE_NOTE)
    const actor = model.diagram.nodes.find((n) => n.kind === "actor")!
    const at = model.layout.at.get(actor.id)!
    const [w, h] = model.layout.cell
    const cx = at[0] * w + w
    const cy = at[1] * h + 40
    expect(nameSideAt(model, actor.id, { x: cx + 50, y: cy + 5 })).toBe("right")
    expect(nameSideAt(model, actor.id, { x: cx - 50, y: cy })).toBe("left")
    expect(nameSideAt(model, actor.id, { x: cx + 3, y: cy - 40 })).toBe("above")
    expect(nameSideAt(model, actor.id, { x: cx, y: cy + 40 })).toBe("below")
    // アクターは図の左の端にあるので、左に出すと、はみ出す
    expect(at[0]).toBe(0)
    const left = canSetNameSide(model, actor.id, "left")
    expect(!left.ok && left.reason).toBe("sticks out to the left or top of the diagram")
    expect(setNameSide(model, actor.id, "left").ok).toBe(false)
    // 掴んで放す操作も、断る
    const state = startNameDrag(model, actor.id)!
    expect(nameDragTo(model, state, { x: cx - 50, y: cy }).check.ok).toBe(false)
    expect(dropName(model, state, { x: cx - 50, y: cy }).kind).toBe("refused")
    expect(dropName(model, state, { x: cx, y: cy + 40 })).toEqual({ kind: "none" })
    // 見本のどこかに、重なる側がある。それは、断る
    let refused = 0
    for (const path of ALL) {
      const m = modelOf(path)
      for (const node of m.diagram.nodes) {
        for (const side of ["above", "right", "left"] as const) {
          const check = canSetNameSide(m, node.id, side)
          if (check.ok || check.reason !== "overlaps something else") continue
          refused++
          expect(setNameSide(m, node.id, side).ok).toBe(false)
        }
      }
    }
    expect(refused).toBeGreaterThan(0)
  })

  it("動かした t と側は、CLI の check を通り、update（--relayout なし）で 1 バイトも変わらない", () => {
    const out = join(dir, "cli")
    mkdirSync(out, { recursive: true })
    for (const path of svgFiles(DIAGRAMS_DIR)) copyFileSync(path, join(out, path.split("/").pop()!))
    copyFileSync(join(DIAGRAMS_DIR, "README.md"), join(out, "README.md"))
    let edits = 0
    for (const path of svgFiles(out)) {
      let model = modelOf(path)
      for (const id of labelIdsOf(model)) {
        const cur = labelT(model, id)!
        const t = [0.4, 0.6, 0.35, 0.65].find((x) => x !== cur && canMoveLabel(model, id, x).ok)
        if (t === undefined) continue
        const r = moveLabel(model, id, t)
        if (!r.ok) continue
        model = r.model
        edits++
        break
      }
      for (const node of model.diagram.nodes) {
        const side = (["right", "above", "left"] as const).find(
          (s) => s !== nameSide(model, node.id) && canSetNameSide(model, node.id, s).ok
        )
        if (side === undefined) continue
        const r = setNameSide(model, node.id, side)
        if (!r.ok) continue
        model = r.model
        edits++
        break
      }
      writeFileSync(path, writeDiagramFile(model), "utf8")
    }
    expect(edits).toBeGreaterThan(2)
    const args = ["saveNote.ts", "placeOrder.ts", "registerLongNames.ts", "reserveSeat.ts"].map(
      (f) => join(ROOT, "examples", "scenes", f)
    )
    const quiet = { stdout: () => undefined, stderr: () => undefined }
    const before = svgFiles(out).map((p) => readFileSync(p, "utf8"))
    expect(run(["check", ...args, "--out", out], quiet)).toBe(0)
    expect(run(["update", ...args, "--out", out], quiet)).toBe(0)
    expect(svgFiles(out).map((p) => readFileSync(p, "utf8"))).toEqual(before)
  })
})
