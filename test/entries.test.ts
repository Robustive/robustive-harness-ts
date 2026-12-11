import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { run } from "../src/command.js"
import { buildDiagram } from "../src/core/diagram.js"
import { NO_FACTS, type SceneDef, type UsecaseDef, type UsecaseFacts } from "../src/core/model.js"
import { splitSceneName } from "../src/core/sceneName.js"
import { planDiagrams, redScenesOf } from "../src/core/split.js"
import { parseEntrySpec, readEntries } from "../src/read/entries.js"

function scene(
  course: SceneDef["course"],
  key: string,
  extra: Partial<Pick<SceneDef, "boundary" | "from">> = {}
): SceneDef {
  return {
    course,
    key,
    ...splitSceneName(key),
    actor: null,
    boundary: extra.boundary ?? null,
    from: extra.from ?? [],
    entities: []
  }
}

const RESTOCK: UsecaseDef = {
  name: "restock",
  typeName: "RestockScenes",
  scenes: [
    scene("basics", "サービスは予定を確かめる"),
    scene("basics", "システムは在庫に足す"),
    scene("alternatives", "システムは一覧を読む"),
    scene("alternatives", "エージェントは数を直す"),
    scene("alternatives", "ユーザは数を直す", { boundary: "在庫" }),
    scene("alternatives", "PMOは数え直す"),
    scene("alternatives", "システムは保存する", {
      from: ["エージェントは数を直す", "ユーザは数を直す", "PMOは数え直す"]
    }),
    scene("goals", "システムは一覧を返す", { from: ["システムは一覧を読む"] }),
    scene("goals", "システムは記録する", { from: ["システムは在庫に足す", "システムは保存する"] })
  ]
}

const FACTS: UsecaseFacts = {
  ...NO_FACTS,
  sourceRead: true,
  entries: [
    { scene: "サービスは予定を確かめる", boundary: "Timer", actor: "サービス" },
    { scene: "システムは一覧を読む", boundary: "MCP", actor: "エージェント" },
    { scene: "エージェントは数を直す", boundary: "MCP", actor: "エージェント" },
    { scene: "ユーザは数を直す", boundary: "MCP", actor: "エージェント" }
  ]
}

const edgeOf = (d: ReturnType<typeof buildDiagram>["diagram"], id: string) =>
  d.edges.find((e) => e.id === id)

describe("--entry の値（SPEC 4.4.1 節）", () => {
  it("<バウンダリ>=<アクター>:<ファイルかフォルダ> を読む。形が違えば null", () => {
    expect(parseEntrySpec("MCP=エージェント:src/mcp/tools.ts")).toEqual({
      boundary: "MCP",
      actor: "エージェント",
      path: "src/mcp/tools.ts"
    })
    expect(parseEntrySpec("Timer=サービス:C:/x")).toEqual({
      boundary: "Timer",
      actor: "サービス",
      path: "C:/x"
    })
    expect(parseEntrySpec("MCP:src")).toBeNull()
    expect(parseEntrySpec("MCP=エージェント")).toBeNull()
    expect(parseEntrySpec("=エージェント:src")).toBeNull()
  })
})

describe("入口のコードを読む（SPEC 4.4.1 節）", () => {
  const dir = mkdtempSync(join(tmpdir(), "robustive-d-entries-"))
  afterAll(() => rmSync(dir, { recursive: true, force: true }))
  const usecases: UsecaseDef[] = [RESTOCK]

  it("定数、引数から組み立てる関数の呼び出し、鍵の表の別名、R.<領域>.<ユースケース>.keys の形を読む", () => {
    const tools = join(dir, "tools.ts")
    writeFileSync(
      tools,
      `type Ref = { domain: string; usecase: string; course: string; scene: string }
const BUILD = (scene: string, course: string): Ref => ({ domain: "shop", usecase: "restock", course, scene })
const FIX: Ref = { usecase: "restock", course: "alternatives", scene: "エージェントは数を直す" }
const OTHER: Ref = { domain: "x", usecase: "notGiven", course: "basics", scene: "システムは何か" }
export const tools = [BUILD("システムは一覧を読む", "alternatives"), FIX, OTHER, FIX]
`
    )
    const jobs = join(dir, "jobs")
    mkdirSync(jobs)
    writeFileSync(
      join(jobs, "job.ts"),
      `import { R } from "@domain/usecases"
const { basics: B } = R.shop.restock.keys
export const JOB = { domain: "shop", usecase: "restock", course: "basics", scene: B.サービスは予定を確かめる } as const
export const JOB2 = { usecase: "restock", scene: R.shop.restock.keys.basics.システムは在庫に足す }
`
    )
    const r = readEntries(
      [
        { boundary: "MCP", actor: "エージェント", path: tools },
        { boundary: "Timer", actor: "サービス", path: jobs }
      ],
      usecases
    )
    expect(r.warnings).toEqual([])
    expect(r.entries.get("restock")).toEqual([
      { scene: "システムは一覧を読む", boundary: "MCP", actor: "エージェント" },
      { scene: "エージェントは数を直す", boundary: "MCP", actor: "エージェント" },
      { scene: "サービスは予定を確かめる", boundary: "Timer", actor: "サービス" },
      { scene: "システムは在庫に足す", boundary: "Timer", actor: "サービス" }
    ])
  })

  it("定義にあるユースケースの、無いシーンと、違うコースは、警告する（渡していないユースケースは、黙って飛ばす）", () => {
    const file = join(dir, "bad.ts")
    writeFileSync(
      file,
      `export const A = { usecase: "restock", course: "basics", scene: "システムは無いシーン" }
export const B = { usecase: "restock", course: "goals", scene: "システムは一覧を読む" }
export const C = { usecase: "elsewhere", course: "basics", scene: "システムは無いシーン" }
`
    )
    const r = readEntries([{ boundary: "MCP", actor: "エージェント", path: file }], usecases)
    expect(r.entries.get("restock")).toBeUndefined()
    expect(r.warnings).toEqual([
      `${file}:1: restock の basics に、シーン「システムは無いシーン」が無い（入口 MCP）`,
      `${file}:2: restock の goals に、シーン「システムは一覧を読む」が無い（入口 MCP）`
    ])
  })
})

describe("入口を図に足す（SPEC 4.4.1 節）", () => {
  const built = buildDiagram(RESTOCK, FACTS)
  const d = built.diagram

  it("システムのシーンに入る: アクター → バウンダリ（線の文字なし）→ コントロール", () => {
    expect(edgeOf(d, "actor:エージェント->boundary:MCP")?.labels).toEqual([
      "エージェントは数を直す",
      "ユーザは数を直す"
    ])
    expect(edgeOf(d, "boundary:MCP->control:alternatives/システムは一覧を読む")).toBeDefined()
  })

  it("主語つきのシーンに入る: アクター →（シーンの名前）→ バウンダリ。システムでないシーンは、コントロールにしない", () => {
    expect(edgeOf(d, "actor:サービス->boundary:Timer")?.labels).toEqual([
      "サービスは予定を確かめる"
    ])
    expect(d.nodes.some((n) => n.id === "control:basics/サービスは予定を確かめる")).toBe(false)
    // basics の並びは、入口のバウンダリから続く（緑）
    const next = edgeOf(d, "boundary:Timer->control:basics/システムは在庫に足す")
    expect(next?.basics).toBe(true)
    expect(d.nodes.some((n) => n.id === "control:alternatives/エージェントは数を直す")).toBe(false)
    expect(edgeOf(d, "boundary:MCP->control:alternatives/システムは保存する")).toBeDefined()
  })

  it("同じシーンに、画面からも入口からも入るなら、両方を描く", () => {
    expect(edgeOf(d, "actor:ユーザ->boundary:在庫")?.labels).toEqual(["ユーザは数を直す"])
    expect(edgeOf(d, "boundary:在庫->control:alternatives/システムは保存する")).toBeDefined()
  })

  it("主語が「PMOは」のシーン: 主語をアクターとし、コントロールへ直に。警告しない。赤にしない", () => {
    expect(edgeOf(d, "actor:PMO->control:alternatives/PMOは数え直す")).toBeDefined()
    expect(built.warnings.filter((w) => w.includes("主語"))).toEqual([])
    expect(d.nodes.filter((n) => n.error === true)).toEqual([])
  })

  it("入口が無ければ: システムのシーンは、入る線なしで赤。「エージェントは」のシーンは、主語のアクターから直に", () => {
    const plain = buildDiagram(RESTOCK, { ...NO_FACTS, sourceRead: true }).diagram
    expect(plain.nodes.filter((n) => n.error === true).map((n) => n.id)).toEqual([
      "control:alternatives/システムは一覧を読む"
    ])
    expect(
      edgeOf(plain, "actor:エージェント->control:alternatives/エージェントは数を直す")
    ).toBeDefined()
    // `サービスは` は、今までどおりコントロール（SPEC 4.1 節）
    expect(plain.nodes.some((n) => n.id === "control:basics/サービスは予定を確かめる")).toBe(true)
  })

  it("図を分ける決まり（5.1 節）では、入口のバウンダリも、画面と同じに数える。入口のあるシーンは、赤の一覧に出ない", () => {
    const plan = planDiagrams(RESTOCK, FACTS)
    // MCP から、条件の無い線が 2 本以上出るので、始まりごとに分ける
    expect(plan.parts.map((p) => p.start)).toEqual([
      "basics/サービスは予定を確かめる",
      "alternatives/システムは一覧を読む",
      "alternatives/エージェントは数を直す",
      "alternatives/ユーザは数を直す",
      "alternatives/PMOは数え直す"
    ])
    expect(redScenesOf(RESTOCK, plan)).toEqual([])
  })
})

describe("CLI の --entry", () => {
  const dir = mkdtempSync(join(tmpdir(), "robustive-d-entry-cli-"))
  afterAll(() => rmSync(dir, { recursive: true, force: true }))

  it("形が違えば、使い方の誤り（2）", () => {
    const stderr: string[] = []
    const io = { stdout: () => undefined, stderr: (t: string) => stderr.push(t) }
    expect(run(["generate", "a.ts", "--entry", "MCP:src"], io)).toBe(2)
    expect(stderr.join("")).toContain("--entry の形が違う")
    expect(run(["generate", "a.ts", "--entry"], io)).toBe(2)
  })

  it("generate と check が、入口を読む（check は 0。入口を外すと、ずれで 1）", () => {
    const scenes = join(dir, "restock.ts")
    writeFileSync(
      scenes,
      `export type RestockScenes = {
  basics: { サービスは予定を確かめる: {}; システムは在庫に足す: {} }
  alternatives: {}
  goals: { システムは記録する: {} }
}
`
    )
    const job = join(dir, "job.ts")
    writeFileSync(
      job,
      `export const JOB = { usecase: "restock", course: "basics", scene: "サービスは予定を確かめる" }\n`
    )
    const out = join(dir, "out")
    const io = { stdout: () => undefined, stderr: () => undefined }
    const args = [scenes, "--entry", `Timer=サービス:${job}`, "--out", out]
    expect(run(["generate", ...args], io)).toBe(0)
    expect(run(["check", ...args], io)).toBe(0)
    expect(run(["check", scenes, "--out", out], io)).toBe(1)
  })
})
