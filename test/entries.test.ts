import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { run } from "../src/command.js"
import { readDiagramData } from "../src/core/data.js"
import { buildDiagram } from "../src/core/diagram.js"
import { NO_FACTS, type SceneDef, type UsecaseDef, type UsecaseFacts } from "../src/core/model.js"
import { splitSceneName } from "../src/core/sceneName.js"
import { planDiagrams, redScenesOf } from "../src/core/split.js"
import { parseEntrySpec, readEntries } from "../src/read/entries.js"

function scene(
  course: SceneDef["course"],
  key: string,
  extra: Partial<Pick<SceneDef, "boundary" | "next">> = {}
): SceneDef {
  return {
    course,
    key,
    ...splitSceneName(key),
    actor: null,
    boundary: extra.boundary ?? null,
    next: extra.next ?? [],
    entities: []
  }
}

const RESTOCK: UsecaseDef = {
  name: "restock",
  typeName: "RestockScenes",
  scenes: [
    scene("basics", "サービスは予定を確かめる"),
    scene("basics", "システムは在庫に足す", { next: ["システムは記録する"] }),
    scene("alternatives", "システムは一覧を読む", { next: ["システムは一覧を返す"] }),
    scene("alternatives", "エージェントは数を直す", { next: ["システムは保存する"] }),
    scene("alternatives", "ユーザは数を直す", { boundary: "在庫", next: ["システムは保存する"] }),
    scene("alternatives", "PMOは数え直す", { next: ["システムは保存する"] }),
    scene("alternatives", "システムは保存する", { next: ["システムは記録する"] }),
    scene("goals", "システムは一覧を返す"),
    scene("goals", "システムは記録する")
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
  const dir = mkdtempSync(join(tmpdir(), "robustive-entries-"))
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
      `${file}:1: no scene "システムは無いシーン" in restock.basics (entry MCP)`,
      `${file}:2: no scene "システムは一覧を読む" in restock.goals (entry MCP)`
    ])
  })
})

describe("例外の入口: 入口のファイルの中の、シーンを作る式（SPEC 4.4.1 節）", () => {
  const dir = mkdtempSync(join(tmpdir(), "robustive-entry-calls-"))
  afterAll(() => rmSync(dir, { recursive: true, force: true }))

  it("R.<領域>.<ユースケース>.<コース>.<シーン>(…) と、別名を通した式を、入口のデータと同じに読む", () => {
    const file = join(dir, "handler.ts")
    writeFileSync(
      file,
      `import { R } from "@domain/usecases"
const S = R.shop.restock
const G = { stock: R.shop.restock }
export const handle = async () => {
  await R.shop.restock.alternatives.システムは一覧を読む().interactedBy(actor)
  await S.basics.システムは在庫に足す().interactedBy(actor)
  await G.stock.goals.システムは記録する().interactedBy(actor)
  await R.shop.elsewhere.basics.システムは何か().interactedBy(actor)
  await scenario.basics.システムは在庫に足す()
}
`
    )
    const r = readEntries([{ boundary: "OAuth", actor: "Google", path: file }], [RESTOCK])
    expect(r.warnings).toEqual([])
    expect(r.entries.get("restock")).toEqual([
      { scene: "システムは一覧を読む", boundary: "OAuth", actor: "Google" },
      { scene: "システムは在庫に足す", boundary: "OAuth", actor: "Google" },
      { scene: "システムは記録する", boundary: "OAuth", actor: "Google" }
    ])
    expect(r.calls).toEqual([
      { file, line: 5, usecase: "restock", course: "alternatives", scene: "システムは一覧を読む" },
      { file, line: 6, usecase: "restock", course: "basics", scene: "システムは在庫に足す" },
      { file, line: 7, usecase: "restock", course: "goals", scene: "システムは記録する" }
    ])
  })

  it("定義に無いシーンは、警告する。データの形と重ねても、入口は 1 つ", () => {
    const file = join(dir, "both.ts")
    writeFileSync(
      file,
      `export const JOB = { usecase: "restock", course: "basics", scene: "サービスは予定を確かめる" }
export const run = () => R.shop.restock.basics.サービスは予定を確かめる()
export const bad = () => R.shop.restock.basics.システムは無いシーン()
`
    )
    const r = readEntries([{ boundary: "Timer", actor: "サービス", path: file }], [RESTOCK])
    expect(r.entries.get("restock")).toEqual([
      { scene: "サービスは予定を確かめる", boundary: "Timer", actor: "サービス" }
    ])
    expect(r.warnings).toEqual([
      `${file}:3: no scene "システムは無いシーン" in restock.basics (entry Timer)`
    ])
  })

  it("CLI: 入口のファイルの中の式は、図に入口として出て、読めなかった式に数えない。入口でないファイルの同じ式は、言う", () => {
    const scenes = join(dir, "signIn.ts")
    writeFileSync(
      scenes,
      `export const SignInScenes = {
  basics: { ユーザはサインインする: empty, システムはアカウントを確かめる: empty },
  alternatives: {},
  goals: { システムはサインインを終える: empty }
} satisfies Scenes
export type SignInScenes = typeof SignInScenes
`
    )
    const src = join(dir, "src")
    mkdirSync(src)
    const handler = join(src, "oauthHandler.ts")
    const code = `import { R } from "@domain/usecases"
export const go = () => R.auth.signIn.basics.システムはアカウントを確かめる()
`
    writeFileSync(handler, code)
    writeFileSync(join(src, "helper.ts"), code)
    const out = join(dir, "out")
    const stderr: string[] = []
    const io = { stdout: () => undefined, stderr: (t: string) => stderr.push(t) }
    const args = [scenes, "--source", src, "--out", out]
    // 入口として渡さなければ、両方のファイルの式を言う
    expect(run(["visualize", ...args], io)).toBe(0)
    expect(stderr.join("")).toContain("unread scene expressions (2)")
    stderr.length = 0
    // 入口として渡せば（--source にも入っている）、そのファイルの式だけ、言わない
    const entry = ["--entry", `OAuthコールバック=Google:${handler}`]
    expect(run(["update", ...args, "--relayout", ...entry], io)).toBe(0)
    const err = stderr.join("")
    expect(err).toContain("unread scene expressions (1)")
    expect(err).toContain(
      `${join(src, "helper.ts")}:2: signIn: basics/システムはアカウントを確かめる`
    )
    expect(err).not.toContain(`${handler}:2`)
    const made = readdirSync(out).filter((f) => f.endsWith(".robustive.svg"))
    expect(made).toEqual(["signIn.robustive.svg"])
    const svg = readFileSync(join(out, "signIn.robustive.svg"), "utf8")
    const data = readDiagramData(svg)
    const ids = data?.rows.map((r) => r.id) ?? []
    expect(ids).toContain("actor:Google")
    expect(ids).toContain("boundary:OAuthコールバック")
    expect(ids).toContain("actor:Google->boundary:OAuthコールバック")
    expect(
      ids.some((id) =>
        id.startsWith("boundary:OAuthコールバック->control:basics/システムはアカウントを確かめる")
      )
    ).toBe(true)
    expect(run(["check", ...args, ...entry], io)).toBe(0)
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

  it("入口が無ければ: システムのシーンは、入る線なしで赤。「エージェントは」「サービスは」のシーンは、主語のアクターから直に", () => {
    const plain = buildDiagram(RESTOCK, { ...NO_FACTS, sourceRead: true }).diagram
    expect(plain.nodes.filter((n) => n.error === true).map((n) => n.id)).toEqual([
      "control:alternatives/システムは一覧を読む"
    ])
    expect(
      edgeOf(plain, "actor:エージェント->control:alternatives/エージェントは数を直す")
    ).toBeDefined()
    // `サービスは` も、既定のアクター「サービス」から直に（SPEC 4.10 節）
    expect(edgeOf(plain, "actor:サービス->control:basics/サービスは予定を確かめる")).toBeDefined()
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
  const dir = mkdtempSync(join(tmpdir(), "robustive-entry-cli-"))
  afterAll(() => rmSync(dir, { recursive: true, force: true }))

  it("形が違えば、使い方の誤り（2）", () => {
    const stderr: string[] = []
    const io = { stdout: () => undefined, stderr: (t: string) => stderr.push(t) }
    expect(run(["visualize", "a.ts", "--entry", "MCP:src"], io)).toBe(2)
    expect(stderr.join("")).toContain("--entry does not match the form")
    expect(run(["update", "a.ts", "--entry"], io)).toBe(2)
  })

  it("visualize と check が、入口を読む（check は 0。入口を外すと、ずれ（deviated）を言う。落とさない）", () => {
    const scenes = join(dir, "restock.ts")
    writeFileSync(
      scenes,
      `export const RestockScenes = {
  basics: { サービスは予定を確かめる: empty, システムは在庫に足す: empty },
  alternatives: {},
  goals: { システムは記録する: empty }
} satisfies Scenes
export type RestockScenes = typeof RestockScenes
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
    expect(run(["visualize", ...args], io)).toBe(0)
    expect(run(["check", ...args], io)).toBe(0)
    const stdout: string[] = []
    expect(run(["check", scenes, "--out", out], { ...io, stdout: (t) => stdout.push(t) })).toBe(0)
    expect(stdout.join("")).toContain("restock\n        [deviated]: ")
    expect(stdout.join("")).toContain("[deviated]: symbol removed: boundary Timer\n")
  })
})
