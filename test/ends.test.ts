import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { run } from "../src/command.js"
import {
  buildDiagram,
  checkDiagram,
  endBaseOf,
  endGroupsOf,
  endShapeOf,
  endToggle,
  generateDiagrams,
  mergeEnd,
  mergeOnto,
  mergeTargetAt,
  NO_FACTS,
  planDiagrams,
  previousLayoutOf,
  readDiagramData,
  readDiagramFile,
  splitEnd,
  splitEnds,
  toggleOf,
  type DiagramFileModel,
  type UsecaseDef
} from "../src/core/index.js"
import { countClick, drop, startDrag } from "../editor/src/drag.js"
import { DIAGRAMS_DIR, SCENES_DIR, exampleUsecases } from "./helpers.js"

/** 何か所からも入る終わりのシーンを、入る元ごとの記号に分ける（SPEC 5.5 節） */

const GOAL = "control:goals/つながらない場合_システムはエラーを通知する"
const GOAL_BOUNDARY = "boundary:goals/つながらない場合_システムはエラーを通知する"
const ORIGINS = [
  "control:alternatives/システムは入荷の知らせを登録する",
  "control:alternatives/システムは支払いをやり直す",
  "control:basics/システムは在庫を確かめる"
]

const placeOrder = (): UsecaseDef => {
  const u = exampleUsecases().find((x) => x.name === "placeOrder")
  if (!u) throw new Error("見本の placeOrder が無い")
  return u
}
const fileOf = (u: UsecaseDef): string => {
  const [file] = generateDiagrams(u).files
  if (!file) throw new Error("図が無い")
  return file.svg
}
const model = (svg: string): DiagramFileModel => {
  const r = readDiagramFile(svg)
  if (!r.ok) throw new Error(r.reason)
  return r.model
}
/** 記号の行の id（prefix で始まるもの） */
const idsOf = (svg: string, prefix: string): string[] =>
  (readDiagramData(svg)?.rows ?? [])
    .filter((r) => r.kind === "control" || r.kind === "boundary")
    .map((r) => r.id)
    .filter((id) => id.startsWith(prefix))
const regenerate = (u: UsecaseDef, current: string): string => {
  const data = readDiagramData(current)
  const [file] = generateDiagrams(u, undefined, undefined, () =>
    data ? previousLayoutOf(data) : undefined
  ).files
  return file?.svg ?? ""
}

const quiet = { stdout: () => undefined, stderr: () => undefined }
const dir = mkdtempSync(join(tmpdir(), "robustive-d-ends-"))
afterAll(() => rmSync(dir, { recursive: true, force: true }))

describe("終わりのシーンの見つけ方と、分けた形の id（SPEC 5.5 節）", () => {
  const built = buildDiagram(placeOrder()).diagram

  it("終わりのシーン（goals と、次へ進まない代替コース）のうち、2 つ以上の元から入るものだけ", () => {
    expect(endGroupsOf(built)).toEqual([
      { control: GOAL, boundary: GOAL_BOUNDARY, origins: ORIGINS }
    ])
  })

  it("1 つめは元の id のまま、2 つめからは `#<n>`。先のバウンダリも、記号ごとに持つ。名前は同じ", () => {
    const split = splitEnds(built)
    const ids = split.nodes.map((n) => n.id)
    expect(ids.filter((id) => id.startsWith(GOAL))).toEqual([GOAL, `${GOAL}#2`, `${GOAL}#3`])
    expect(ids.filter((id) => id.startsWith(GOAL_BOUNDARY))).toEqual([
      GOAL_BOUNDARY,
      `${GOAL_BOUNDARY}#2`,
      `${GOAL_BOUNDARY}#3`
    ])
    expect(new Set(split.nodes.filter((n) => n.id.startsWith(GOAL)).map((n) => n.label)).size).toBe(
      1
    )
    // 1 つめは、先に置く元（基本コースの在庫を確かめる）から
    expect(
      split.edges.filter((e) => e.to.startsWith(GOAL)).map((e) => `${e.from} -> ${e.to}`)
    ).toEqual([
      `${ORIGINS[0]} -> ${GOAL}#2`,
      `${ORIGINS[1]} -> ${GOAL}#3`,
      `${ORIGINS[2]} -> ${GOAL}`
    ])
    // 置く順にも、足してある
    const steps = split.placementOrder.flatMap((s) => (s.kind === "node" ? [s.id] : []))
    expect(steps).toContain(`${GOAL}#2`)
    expect(steps).toContain(`${GOAL_BOUNDARY}#3`)
  })

  it("1 つめに戻す id: 名前で分け合うバウンダリは `@<シーン>` も外す。1 つめと、ほかの記号は null", () => {
    expect(endBaseOf(`${GOAL}#2`)).toBe(GOAL)
    expect(endBaseOf(`${GOAL_BOUNDARY}#3`)).toBe(GOAL_BOUNDARY)
    expect(endBaseOf("boundary:ツリー@goals/X#2")).toBe("boundary:ツリー")
    expect(endBaseOf(GOAL)).toBeNull()
    expect(endBaseOf(`${GOAL}#1`)).toBeNull()
    expect(endBaseOf("actor:ユーザ#2")).toBeNull()
  })

  it("まとめた形を引き継ぐときは、分けない", () => {
    const shape = { merged: new Set([GOAL]), copies: new Map<string, string>() }
    expect(splitEnds(built, shape)).toEqual(built)
  })
})

describe("作り直しと check（SPEC 5.5 節）", () => {
  const split = fileOf(placeOrder())
  const merged = (() => {
    const r = mergeEnd(model(split), `${GOAL}#2`)
    if (!r.ok) throw new Error(r.reason)
    return r.svg
  })()

  it("位置を引き継がない新しい図は、分けた形", () => {
    expect(idsOf(split, "control:goals/つながらない")).toEqual([GOAL, `${GOAL}#2`, `${GOAL}#3`])
    expect(readFileSync(join(DIAGRAMS_DIR, "placeOrder.robustive.svg"), "utf8")).toBe(split)
  })

  it("ファイルの形（まとめた・分けた）を、作り直しで引き継ぐ（1 バイトも変わらない）", () => {
    expect(idsOf(merged, "control:goals/つながらない")).toEqual([GOAL])
    expect(endShapeOf(readDiagramData(merged)!.rows).merged).toEqual(new Set([GOAL]))
    expect(regenerate(placeOrder(), merged)).toBe(merged)
    expect(regenerate(placeOrder(), split)).toBe(split)
  })

  it("check は、どちらの形でも、合っているとする（CLI でも）", () => {
    for (const svg of [split, merged]) {
      const data = readDiagramData(svg)!
      const [part] = planDiagrams(placeOrder(), NO_FACTS, () => endShapeOf(data.rows)).parts
      expect(checkDiagram(part!, 1200, data).errors).toEqual([])
    }
    const out = join(dir, "check")
    const args = [join(SCENES_DIR, "placeOrder.ts"), "--out", out]
    expect(run(["generate", ...args], quiet)).toBe(0)
    writeFileSync(join(out, "placeOrder.robustive.svg"), merged, "utf8")
    expect(run(["check", ...args], quiet)).toBe(0)
    expect(run(["generate", ...args], quiet)).toBe(0)
    expect(readFileSync(join(out, "placeOrder.robustive.svg"), "utf8")).toBe(merged)
    // --relayout は、位置も形も引き継がない（分けた形に戻る）
    expect(run(["generate", ...args, "--relayout"], quiet)).toBe(0)
    expect(readFileSync(join(out, "placeOrder.robustive.svg"), "utf8")).toBe(split)
  })
})

describe("エディタで、終わりのシーンを分ける・まとめる（SPEC 5.5 節、9.1 節）", () => {
  const split = fileOf(placeOrder())
  const m = model(split)

  it("切り替えの向き: 分けた形の記号は、どれもまとめる。まとめた形で 2 つ以上の元があれば、分ける", () => {
    expect(toggleOf(m, GOAL)).toBe("merge")
    expect(toggleOf(m, `${GOAL}#3`)).toBe("merge")
    expect(endToggle(m, "control:basics/システムは在庫を確かめる")).toBeNull()
    expect(toggleOf(m, `${GOAL_BOUNDARY}#2`)).toBeNull()
    const merged = mergeEnd(m, GOAL)
    if (!merged.ok) throw new Error(merged.reason)
    expect(toggleOf(merged.model, GOAL)).toBe("split")
  })

  it("まとめると、先のバウンダリもまとまる。分けると、元ごとに、先のバウンダリも、いっしょに分かれる", () => {
    const merged = mergeEnd(m, `${GOAL}#3`)
    if (!merged.ok) throw new Error(merged.reason)
    expect(idsOf(merged.svg, GOAL_BOUNDARY)).toEqual([GOAL_BOUNDARY])
    expect(merged.model.diagram.edges.filter((e) => e.to === GOAL).map((e) => e.from)).toEqual(
      ORIGINS
    )
    const again = splitEnd(merged.model, GOAL)
    if (!again.ok) throw new Error(again.reason)
    expect(idsOf(again.svg, "control:goals/つながらない")).toEqual([GOAL, `${GOAL}#2`, `${GOAL}#3`])
    expect(idsOf(again.svg, GOAL_BOUNDARY)).toEqual([
      GOAL_BOUNDARY,
      `${GOAL_BOUNDARY}#2`,
      `${GOAL_BOUNDARY}#3`
    ])
    for (const id of [`${GOAL}#2`, `${GOAL}#3`]) {
      expect(again.model.diagram.edges.filter((e) => e.to === id)).toHaveLength(1)
      expect(again.model.diagram.edges.filter((e) => e.from === id)).toHaveLength(1)
    }
    // エディタで分けたものも、CLI が、そのまま引き継ぐ。check も 0
    const out = join(dir, "editor")
    const args = [join(SCENES_DIR, "placeOrder.ts"), "--out", out]
    expect(run(["generate", ...args], quiet)).toBe(0)
    writeFileSync(join(out, "placeOrder.robustive.svg"), again.svg, "utf8")
    expect(run(["check", ...args], quiet)).toBe(0)
    expect(run(["generate", ...args], quiet)).toBe(0)
    expect(readFileSync(join(out, "placeOrder.robustive.svg"), "utf8")).toBe(again.svg)
  })

  it("同じ名前の記号に重ねて放すと、まとまる。残るのは 1 つめで、升は、重ねられた側の升", () => {
    const cell = m.layout.at.get(GOAL)!
    expect(mergeTargetAt(m, `${GOAL}#2`, cell)).toBe(GOAL)
    expect(mergeTargetAt(m, `${GOAL}#2`, m.layout.at.get(ORIGINS[0]!)!)).toBeNull()
    const state = startDrag(m, `${GOAL}#2`, { x: 0, y: 0 })!
    const [w, h] = m.layout.cell
    const result = drop(m, state, { x: cell[0] * w + state.grab.x, y: cell[1] * h + state.grab.y })
    if (result.kind !== "merged") throw new Error(`まとまらない: ${result.kind}`)
    expect(idsOf(result.svg, "control:goals/つながらない")).toEqual([GOAL])
    expect(result.model.layout.at.get(GOAL)).toEqual(cell)
    const onto = mergeOnto(m, GOAL, `${GOAL}#3`)
    if (!onto.ok) throw new Error(onto.reason)
    expect(onto.model.layout.at.get(GOAL)).toEqual(m.layout.at.get(`${GOAL}#3`))
    // ダブルクリックの数え方は、アクターと同じ
    const click = { id: GOAL, point: { x: 1, y: 1 }, time: 0 }
    expect(countClick(countClick(null, click).last, { ...click, time: 300 }).double).toBe(true)
  })
})
