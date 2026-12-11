import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { run } from "../src/command.js"
import {
  actorToggle,
  buildDiagram,
  checkDiagram,
  generateDiagrams,
  layoutActors,
  NO_FACTS,
  mergeActor,
  mergeActorOnto,
  mergeTargetAt,
  nodeAt,
  planDiagrams,
  previousLayoutOf,
  readDiagramData,
  readDiagramFile,
  splitActor,
  type Diagram,
  type SceneDef,
  type UsecaseDef
} from "../src/core/index.js"
import { splitSceneName } from "../src/core/sceneName.js"
import { DIAGRAMS_DIR, SCENES_DIR, exampleUsecases } from "./helpers.js"
import { countClick, dragTo, drop, movedEnough, startDrag } from "../editor/src/drag.js"

/** 同じアクターが 2 つ以上の行の操作をするとき（SPEC 6.2 節、9.1 節。T-3.23） */

const scene = (key: string, extra: Partial<SceneDef> = {}): SceneDef => ({
  course: "basics",
  key,
  ...splitSceneName(key),
  actor: null,
  boundary: null,
  from: [],
  entities: [],
  ...extra
})

const reserveSeat = (): UsecaseDef => {
  const u = exampleUsecases().find((x) => x.name === "reserveSeat")
  if (!u) throw new Error("見本の reserveSeat が無い")
  return u
}
const fileOf = (u: UsecaseDef): string => {
  const [file] = generateDiagrams(u).files
  if (!file) throw new Error("図が無い")
  return file.svg
}
const actorsOf = (svg: string): string[] =>
  (readDiagramData(svg)?.rows ?? []).filter((r) => r.kind === "actor").map((r) => r.id)

const quiet = { stdout: () => undefined, stderr: () => undefined }
const dir = mkdtempSync(join(tmpdir(), "robustive-d-actors-"))
afterAll(() => rmSync(dir, { recursive: true, force: true }))

describe("分けた形の id（SPEC 6.2 節）", () => {
  const ops = (actor2: string | null, actor3: string | null): UsecaseDef => ({
    name: "x",
    typeName: "XScenes",
    scenes: [
      scene("ユーザは申し込む", { boundary: "申し込みの画面" }),
      scene("システムは受け付ける"),
      scene("ユーザは確かめる", { boundary: "確かめの画面", actor: actor2 }),
      scene("システムは一覧を出す"),
      scene("ユーザは取り下げる", { boundary: "取り下げの画面", actor: actor3 }),
      scene("システムは取り下げる")
    ]
  })

  it("2 つめからの行のアクターは `actor:<名前>#<n>`（そのアクターの何番めの行か）。名前は同じ", () => {
    const { diagram } = buildDiagram(ops("管理者", null), undefined, null, true, true)
    const actors = diagram.nodes.filter((n) => n.kind === "actor")
    expect(actors.map((n) => n.id)).toEqual(["actor:ユーザ", "actor:ユーザ#2", "actor:管理者"])
    expect(actors.map((n) => n.label)).toEqual(["ユーザ", "ユーザ", "管理者"])
    expect(diagram.edges.map((e) => e.id)).toContain("actor:ユーザ#2->boundary:取り下げの画面")
  })

  it("まとめた形（既定）は、アクターが 1 つ。分けるアクターが無ければ、分けた形は null", () => {
    const { diagram } = buildDiagram(ops(null, null))
    expect(diagram.nodes.filter((n) => n.kind === "actor").map((n) => n.id)).toEqual([
      "actor:ユーザ"
    ])
    const [part] = planDiagrams(ops(null, null), NO_FACTS).parts
    expect(part?.split?.nodes.filter((n) => n.kind === "actor").map((n) => n.id)).toEqual([
      "actor:ユーザ",
      "actor:ユーザ#2",
      "actor:ユーザ#3"
    ])
    const [other] = planDiagrams(ops("管理者", "監査役"), NO_FACTS).parts
    expect(other?.split).toBeNull()
  })
})

describe("自動の選び方（SPEC 6.2 節）", () => {
  it("まとめた形の点数がどれも 0 なら、まとめた形のまま（見本の reserveSeat）", () => {
    expect(actorsOf(fileOf(reserveSeat()))).toEqual(["actor:ユーザ"])
  })

  /** 線が必ず交わる図（K3,3）と、交わらない図 */
  const k33: Diagram = (() => {
    const left = ["a", "b", "c"].map((k) => `control:basics/${k}`)
    const right = ["d", "e", "f"].map((k) => `control:basics/${k}`)
    const nodes = [...left, ...right].map((id) => ({
      id,
      kind: "control" as const,
      label: id.slice(-1)
    }))
    const edges = left.flatMap((from) =>
      right.map((to) => ({
        id: `${from}->${to}`,
        from,
        to,
        labels: [],
        basics: false,
        arrow: true
      }))
    )
    return {
      usecase: "x",
      nodes,
      edges,
      placementOrder: nodes.map((n) => ({
        kind: "node" as const,
        id: n.id,
        anchor: null,
        direction: "right" as const
      }))
    }
  })()
  const simple: Diagram = {
    usecase: "x",
    nodes: [{ id: "control:basics/a", kind: "control", label: "a" }],
    edges: [],
    placementOrder: [{ kind: "node", id: "control:basics/a", anchor: null, direction: "right" }]
  }

  it("まとめた形に交わりがあり、分けた形がどれも悪くせず良くするなら、分けた形を採る", () => {
    const { diagram } = layoutActors(k33, simple)
    expect(diagram.nodes.map((n) => n.id)).toEqual(["control:basics/a"])
  })

  it("分けた形が良くしないなら、まとめた形のまま", () => {
    const { diagram } = layoutActors(k33, k33)
    expect(diagram.nodes).toHaveLength(6)
    const kept = layoutActors(simple, k33)
    expect(kept.diagram.nodes).toHaveLength(1)
  })
})

describe("位置の引き継ぎと、check（SPEC 6.2 節、6.3 節、8 節）", () => {
  const merged = fileOf(reserveSeat())
  const splitRes = (() => {
    const r = readDiagramFile(merged)
    if (!r.ok) throw new Error(r.reason)
    const s = splitActor(r.model, "actor:ユーザ")
    if (!s.ok) throw new Error(s.reason)
    return s.svg
  })()
  const regenerate = (u: UsecaseDef, current: string): string => {
    const data = readDiagramData(current)
    const [file] = generateDiagrams(u, undefined, undefined, () =>
      data ? previousLayoutOf(data) : undefined
    ).files
    return file?.svg ?? ""
  }

  it("今のファイルが分けた形なら、分けた形を保つ。まとめた形なら、まとめた形を保つ（1 バイトも変わらない）", () => {
    expect(actorsOf(splitRes)).toEqual(["actor:ユーザ", "actor:ユーザ#2"])
    expect(regenerate(reserveSeat(), splitRes)).toBe(splitRes)
    expect(regenerate(reserveSeat(), merged)).toBe(merged)
  })

  it("--relayout では、選び直す（reserveSeat は、まとめた形に戻る）", () => {
    const args = [join(SCENES_DIR, "reserveSeat.ts"), "--out", dir]
    expect(run(["generate", ...args, "--relayout"], quiet)).toBe(0)
    writeFileSync(join(dir, "reserveSeat.robustive.svg"), splitRes, "utf8")
    expect(run(["check", ...args], quiet)).toBe(0)
    expect(run(["generate", ...args], quiet)).toBe(0)
    expect(readFileSync(join(dir, "reserveSeat.robustive.svg"), "utf8")).toBe(splitRes)
    expect(run(["generate", ...args, "--relayout"], quiet)).toBe(0)
    expect(readFileSync(join(dir, "reserveSeat.robustive.svg"), "utf8")).toBe(merged)
  })

  it("check は、どちらの形でも、合っているとする", () => {
    const [part] = planDiagrams(reserveSeat(), NO_FACTS).parts
    if (!part) throw new Error("図が無い")
    for (const svg of [merged, splitRes]) {
      const data = readDiagramData(svg)
      if (!data) throw new Error("データが無い")
      expect(checkDiagram(part, 1200, data).errors).toEqual([])
    }
  })

  it("定義が変わって、その行の操作が無くなったら、`#<n>` は消える", () => {
    const u = reserveSeat()
    const second = u.scenes.findIndex((s) => s.key.startsWith("ユーザは支払い"))
    const fewer: UsecaseDef = {
      ...u,
      scenes: u.scenes.map((s, i) => (i === second ? { ...s, subject: "system" as const } : s))
    }
    expect(actorsOf(regenerate(fewer, splitRes))).toEqual(["actor:ユーザ"])
  })
})

describe("エディタで、アクターを分ける・まとめる（SPEC 9.1 節）", () => {
  const merged = fileOf(reserveSeat())
  const model = (svg: string) => {
    const r = readDiagramFile(svg)
    if (!r.ok) throw new Error(r.reason)
    return r.model
  }

  it("切り替えの向き: まとめた形の、2 つ以上の行の操作をするアクターは分ける。行が 1 つなら、切り替えない", () => {
    expect(actorToggle(model(merged), "actor:ユーザ")).toBe("split")
    expect(actorToggle(model(merged), "boundary:支払いの画面")).toBeNull()
    const single = model(readFileSync(join(DIAGRAMS_DIR, "registerMember.robustive.svg"), "utf8"))
    expect(actorToggle(single, "actor:ユーザ")).toBeNull()
    expect(actorToggle(single, "actor:組織の管理者")).toBeNull()
    expect(splitActor(single, "actor:ユーザ").ok).toBe(false)
  })

  it("分けると、2 つめの行のバウンダリの左に `#2` のアクター。分けた形のどちらのアクターからも、まとめられる", () => {
    const m = model(merged)
    const s = splitActor(m, "actor:ユーザ")
    if (!s.ok) throw new Error(s.reason)
    const at = s.model.layout.at
    const actor2 = at.get("actor:ユーザ#2")!
    const boundary = at.get("boundary:支払いの画面")!
    expect(actor2[0]).toBeLessThan(boundary[0])
    expect(s.model.diagram.edges.map((e) => e.id)).toContain(
      "actor:ユーザ#2->boundary:支払いの画面"
    )
    expect(actorToggle(s.model, "actor:ユーザ")).toBe("merge")
    expect(actorToggle(s.model, "actor:ユーザ#2")).toBe("merge")
    // 分けて、まとめると、元と 1 バイトも違わない（どちらのアクターから、まとめても）
    for (const id of ["actor:ユーザ", "actor:ユーザ#2"]) {
      const back = mergeActor(s.model, id)
      if (!back.ok) throw new Error(back.reason)
      expect(back.svg).toBe(merged)
    }
  })

  it("点にある記号（ダブルクリックの先）", () => {
    const m = model(merged)
    const [x, y] = m.layout.at.get("actor:ユーザ")!
    const [w, h] = m.layout.cell
    expect(nodeAt(m, { x: (x + 1) * w, y: (y + 1) * h })).toBe("actor:ユーザ")
    expect(nodeAt(m, { x: -10, y: -10 })).toBeNull()
  })
})

describe("ダブルクリックを自分で数える、重ねて放してまとめる（T-4.8。SPEC 9.1 節）", () => {
  const merged = fileOf(reserveSeat())
  const model = (svg: string) => {
    const r = readDiagramFile(svg)
    if (!r.ok) throw new Error(r.reason)
    return r.model
  }
  const split = (() => {
    const s = splitActor(model(merged), "actor:ユーザ")
    if (!s.ok) throw new Error(s.reason)
    return s
  })()

  it("同じ記号への 2 回のクリックが、400ms と 6px の中なら、ダブルクリック。3 回めは、新しい 1 回め", () => {
    const a = { id: "actor:ユーザ", point: { x: 10, y: 10 }, time: 1000 }
    const first = countClick(null, a)
    expect(first.double).toBe(false)
    const second = countClick(first.last, { ...a, point: { x: 13, y: 12 }, time: 1350 })
    expect(second.double).toBe(true)
    expect(second.last).toBeNull()
    expect(countClick(second.last, { ...a, time: 1500 }).double).toBe(false)
    // 遅い、遠い、別の記号、記号の外は、ダブルクリックでない
    expect(countClick(a, { ...a, time: 1401 }).double).toBe(false)
    expect(countClick(a, { ...a, point: { x: 20, y: 10 }, time: 1100 }).double).toBe(false)
    expect(countClick(a, { ...a, id: "actor:ユーザ#2", time: 1100 }).double).toBe(false)
    expect(countClick({ ...a, id: null }, { ...a, id: null, time: 1100 }).double).toBe(false)
  })

  it("掴んでから 4px 動くまでは、動かす操作にしない", () => {
    expect(movedEnough({ x: 0, y: 0 }, { x: 2, y: 3 })).toBe(false)
    expect(movedEnough({ x: 0, y: 0 }, { x: 3, y: 3 })).toBe(true)
  })

  it("分けたアクターを、同じ名前のアクターに重ねている間は、まとめる相手を示す（置ける）", () => {
    const m = split.model
    const target = m.layout.at.get("actor:ユーザ")!
    expect(mergeTargetAt(m, "actor:ユーザ#2", target)).toBe("actor:ユーザ")
    expect(mergeTargetAt(m, "actor:ユーザ", m.layout.at.get("actor:ユーザ#2")!)).toBe(
      "actor:ユーザ#2"
    )
    // まとめた形のアクターや、ほかの記号の上は、まとめない
    expect(mergeTargetAt(model(merged), "actor:ユーザ", [0, 0])).toBeNull()
    const boundary = m.layout.at.get("boundary:支払いの画面")!
    expect(mergeTargetAt(m, "actor:ユーザ#2", boundary)).toBeNull()
    const state = startDrag(m, "actor:ユーザ#2", { x: 0, y: 0 })!
    const [w, h] = m.layout.cell
    const over = {
      x: target[0] * w + state.grab.x,
      y: target[1] * h + state.grab.y
    }
    const view = dragTo(m, state, over)
    expect(view.merge).toBe("actor:ユーザ")
    expect(view.check.ok).toBe(true)
  })

  it("放すと、まとめる。残るのは 1 つめで、升は、重ねられた側の升。CLI と往復する", () => {
    const m = split.model
    for (const [moving, onto] of [
      ["actor:ユーザ#2", "actor:ユーザ"],
      ["actor:ユーザ", "actor:ユーザ#2"]
    ] as const) {
      const cell = m.layout.at.get(onto)!
      const state = startDrag(m, moving, { x: 0, y: 0 })!
      const [w, h] = m.layout.cell
      const result = drop(m, state, {
        x: cell[0] * w + state.grab.x,
        y: cell[1] * h + state.grab.y
      })
      if (result.kind !== "merged") throw new Error(`まとまらない: ${result.kind}`)
      expect(actorsOf(result.svg)).toEqual(["actor:ユーザ"])
      expect(result.model.layout.at.get("actor:ユーザ")).toEqual(cell)
      // check が 0、generate（--relayout なし）で変わらない
      const out = join(dir, `onto-${onto.replace(/[:#]/g, "_")}`)
      const args = [join(SCENES_DIR, "reserveSeat.ts"), "--out", out]
      expect(run(["generate", ...args, "--relayout"], quiet)).toBe(0)
      writeFileSync(join(out, "reserveSeat.robustive.svg"), result.svg, "utf8")
      expect(run(["check", ...args], quiet)).toBe(0)
      expect(run(["generate", ...args], quiet)).toBe(0)
      expect(readFileSync(join(out, "reserveSeat.robustive.svg"), "utf8")).toBe(result.svg)
    }
    // 重ねられた側が 1 つめなら、ダブルクリックでまとめたのと同じ（元のまとめた形と、1 バイトも違わない）
    const onto = mergeActorOnto(m, "actor:ユーザ#2", "actor:ユーザ")
    if (!onto.ok) throw new Error(onto.reason)
    expect(onto.svg).toBe(merged)
  })
})
