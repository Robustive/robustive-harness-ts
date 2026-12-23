import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { run, type Io } from "../src/command.js"
import {
  buildDiagram,
  generateDiagrams,
  NO_FACTS,
  readDiagramData,
  type UsecaseDef,
  type UsecaseFacts
} from "../src/core/index.js"
import {
  architectureErrors,
  DEFAULT_SUBJECTS,
  englishText,
  goalActorScenes,
  sceneText,
  splitSceneName,
  subjectConflicts,
  subjectListOf,
  unlistedSubjects
} from "../src/core/sceneName.js"
import { wrapText } from "../src/core/text.js"
import { ConfigError, validateConfig } from "../src/read/config.js"
import { parseScenesSource } from "../src/read/scenes.js"
import { SCENES_DIR } from "./helpers.js"

/** 主語の一覧と、英語のシーンの名前（SPEC 4.10 節） */

const dir = mkdtempSync(join(tmpdir(), "robustive-subjects-"))
afterAll(() => rmSync(dir, { recursive: true, force: true }))
let count = 0
const freshDir = (): string => {
  const d = join(dir, `case${++count}`)
  mkdirSync(d, { recursive: true })
  return d
}
const write = (path: string, text: string): string => {
  mkdirSync(join(path, ".."), { recursive: true })
  writeFileSync(path, text)
  return path
}
const cli = (argv: string[], cwd?: string) => {
  const stdout: string[] = []
  const stderr: string[] = []
  const io: Io = {
    stdout: (t) => stdout.push(t),
    stderr: (t) => stderr.push(t),
    now: () => "2026-12-15 10:00 +09:00",
    git: () => null,
    ...(cwd === undefined ? {} : { cwd: () => cwd })
  }
  const code = run(argv, io)
  return { code, stdout: stdout.join(""), stderr: stderr.join("") }
}

const usecaseOf = (text: string, subjects = DEFAULT_SUBJECTS): UsecaseDef => {
  const u = parseScenesSource("x.ts", text, subjects).usecases[0]
  if (!u) throw new Error("定義が無い")
  return u
}
const nodesOf = (u: UsecaseDef, facts: UsecaseFacts = NO_FACTS) =>
  buildDiagram(u, facts).diagram.nodes
const edgeIds = (u: UsecaseDef, facts: UsecaseFacts = NO_FACTS) =>
  buildDiagram(u, facts).diagram.edges.map((e) => e.id)

describe("主語の一覧（SPEC 4.10 節）", () => {
  it("既定の一覧: アクター、フロントエンド、バックエンド、システム（日本語と英語）", () => {
    expect(DEFAULT_SUBJECTS).toEqual({
      actors: ["ユーザ", "user", "サービス", "service"],
      frontend: ["フロントエンド", "frontend"],
      backend: ["バックエンド", "backend"],
      system: ["システム", "system"]
    })
    expect(subjectListOf(undefined)).toEqual(DEFAULT_SUBJECTS)
  })

  it("設定の subjects は、既定のあとに足す（重なりは 1 つ。英語の形は、大文字と小文字を区別しない）", () => {
    expect(
      subjectListOf({
        actors: ["エージェント", "PMO", "ユーザ", "User", "サービス", "Service"],
        backend: ["サーバ"]
      })
    ).toEqual({
      actors: ["ユーザ", "user", "サービス", "service", "エージェント", "PMO"],
      frontend: ["フロントエンド", "frontend"],
      backend: ["バックエンド", "backend", "サーバ"],
      system: ["システム", "system"]
    })
  })

  it("同じ主語を、2 つの種類に書いたら、見つける（既定を含めて）", () => {
    expect(subjectConflicts(subjectListOf({ actors: ["X"], backend: ["X"] }))).toEqual([
      { subject: "X", kinds: ["actors", "backend"] }
    ])
    expect(subjectConflicts(subjectListOf({ actors: ["System"] }))).toEqual([
      { subject: "System", kinds: ["actors", "system"] }
    ])
    expect(subjectConflicts(subjectListOf({ actors: ["PMO"] }))).toEqual([])
  })

  it("日本語: `<主語>は` で引く。ユーザは user、ほかのアクター（既定のサービス、設定で足したもの）は actor", () => {
    const list = subjectListOf({ actors: ["エージェント"] })
    const of = (key: string) => {
      const s = splitSceneName(key, list)
      return [s.subject, s.subjectName]
    }
    expect(of("ユーザは押す")).toEqual(["user", "ユーザ"])
    expect(of("エージェントは直す")).toEqual(["actor", "エージェント"])
    expect(of("フロントエンドは出す")).toEqual(["frontend", "フロントエンド"])
    expect(of("在庫がある場合_バックエンドは確かめる")).toEqual(["backend", "バックエンド"])
    expect(of("システムは出す")).toEqual(["system", "システム"])
    expect(of("サービスは確かめる")).toEqual(["actor", "サービス"])
    // 一覧に無い主語
    expect(of("PMOは返事をする")).toEqual(["unknown", "PMO"])
    expect(of("名前に主語が無い")).toEqual(["unknown", null])
  })
})

describe("英語のシーンの名前（SPEC 4.10 節）", () => {
  it("主語は、条件を除いた名前の頭の語（大文字と小文字を区別しない）。条件は、初めの `_` の前", () => {
    const of = (key: string) => {
      const s = splitSceneName(key)
      return [s.condition, s.body, s.subject, s.subjectName]
    }
    expect(of("userClicksSignInButton")).toEqual([
      null,
      "User clicks sign in button",
      "user",
      "user"
    ])
    expect(of("accountExists_backendStartsSession")).toEqual([
      "Account exists",
      "Backend starts session",
      "backend",
      "backend"
    ])
    expect(of("FrontendShowsHome")).toEqual([null, "Frontend shows home", "frontend", "frontend"])
    expect(of("systemSavesNote")).toEqual([null, "System saves note", "system", "system"])
    expect(of("serviceChecksSchedule")).toEqual([
      null,
      "Service checks schedule",
      "actor",
      "service"
    ])
    // 一覧に無い主語
    expect(of("agentCallsMCPTool")).toEqual([null, "Agent calls MCP tool", "unknown", "agent"])
  })

  it("図に出す文字: 語に分けて空白でつなぐ。頭の語は頭を大文字、ほかは小文字。全部が大文字の語は、そのまま", () => {
    expect(englishText("userClicksSignInButton")).toBe("User clicks sign in button")
    expect(englishText("accountExists")).toBe("Account exists")
    expect(englishText("userEntersUserID")).toBe("User enters user ID")
    expect(englishText("agentCallsMCPTool")).toBe("Agent calls MCP tool")
    expect(englishText("userSelectsAFile")).toBe("User selects A file")
    expect(englishText("IDIsTaken")).toBe("ID is taken")
    // 入る線の無いシーンの記号の名前（条件を落とさない）
    expect(sceneText("accountExists_backendStartsSession")).toBe(
      "Account exists, backend starts session"
    )
    expect(sceneText("userClicksSignInButton")).toBe("User clicks sign in button")
    expect(sceneText("在庫がある場合_システムは確かめる")).toBe("在庫がある場合_システムは確かめる")
  })

  it("折り返しは、空白の所で切る（語の途中で切らない。行の終わりに空白を残さない）", () => {
    for (const text of [
      "User clicks sign in button",
      "Account exists, backend starts session",
      "User signs in with saved credentials"
    ]) {
      const lines = wrapText(text, 100, 12)
      expect(lines.length).toBeGreaterThan(1)
      expect(lines.join(" ")).toBe(text)
      for (const line of lines) expect(line).toBe(line.trim())
    }
  })
})

describe("種類ごとの扱い（SPEC 4.10 節）", () => {
  const SCENES = `export const WorkScenes = {
  basics: {
    userOpensPage: empty,
    frontendShowsForm: empty,
    backendSavesWork: empty
  },
  alternatives: { agentFixesWork: empty },
  goals: { systemShowsResult: empty }
} satisfies Scenes
export type WorkScenes = typeof WorkScenes
`

  it("英語: user はアクターの操作（アクターの名前は User）。frontend、backend、system はコントロール", () => {
    const u = usecaseOf(SCENES, subjectListOf({ actors: ["agent"] }))
    const ids = nodesOf(u).map((n) => n.id)
    expect(ids).toContain("actor:User")
    expect(ids).toContain("boundary:work")
    expect(ids).toContain("control:basics/frontendShowsForm")
    expect(ids).toContain("control:basics/backendSavesWork")
    expect(ids).toContain("control:goals/systemShowsResult")
    // 一覧にアクターとして書いた主語: 入口のデータに無ければ、アクターから、コントロールへ直に
    expect(ids).toContain("actor:Agent")
    expect(edgeIds(u)).toContain("actor:Agent->control:alternatives/agentFixesWork")
    expect(nodesOf(u).find((n) => n.id === "control:basics/backendSavesWork")?.label).toBe(
      "Backend saves work"
    )
  })

  it("一覧にアクターとして書いた主語: 入口のデータにあれば、アクター → バウンダリ → シーン", () => {
    const u = usecaseOf(SCENES, subjectListOf({ actors: ["agent"] }))
    const facts: UsecaseFacts = {
      ...NO_FACTS,
      entries: [{ scene: "agentFixesWork", boundary: "MCP", actor: "Agent" }]
    }
    const edges = buildDiagram(u, facts).diagram.edges
    const toMcp = edges.find((e) => e.id === "actor:Agent->boundary:MCP")
    expect(toMcp?.labels).toEqual(["Agent fixes work"])
    expect(edges.map((e) => e.id)).not.toContain("actor:Agent->control:alternatives/agentFixesWork")
  })

  it("日本語: 設定で足したアクターは、入口が無ければ直に、あれば入口から（今の PMOは と同じ形）。@actor があれば、そちら", () => {
    const text = `export const TalkScenes = {
  basics: { ユーザは話しかける: empty, システムは返事を考える: empty },
  alternatives: {
    PMOは返事を直す: empty,
    /** @actor 当番のPMO */
    PMOは返事を確かめる: empty
  },
  goals: { システムは返事を出す: empty }
} satisfies Scenes
export type TalkScenes = typeof TalkScenes
`
    const listed = usecaseOf(text, subjectListOf({ actors: ["PMO"] }))
    const unlisted = usecaseOf(text)
    // 一覧に無い（今まで）と、一覧にある（足した）で、@actor の無いシーンの形は同じ
    expect(edgeIds(listed)).toContain("actor:PMO->control:alternatives/PMOは返事を直す")
    expect(edgeIds(unlisted)).toContain("actor:PMO->control:alternatives/PMOは返事を直す")
    // @actor は、一覧にあるアクターの主語にだけ効く（一覧に無い主語は、今までどおり）
    expect(edgeIds(listed)).toContain("actor:当番のPMO->control:alternatives/PMOは返事を確かめる")
    expect(edgeIds(unlisted)).toContain("actor:PMO->control:alternatives/PMOは返事を確かめる")
    const facts: UsecaseFacts = {
      ...NO_FACTS,
      entries: [{ scene: "PMOは返事を直す", boundary: "Slack", actor: "PMO" }]
    }
    const withEntry = buildDiagram(listed, facts).diagram.edges
    expect(withEntry.find((e) => e.id === "actor:PMO->boundary:Slack")?.labels).toEqual([
      "PMOは返事を直す"
    ])
  })

  it("サービス（既定のアクター）: 入口のデータに無ければ、アクター「サービス」（英語は Service）から、コントロールへ直に。赤にしない。警告しない", () => {
    const ja = usecaseOf(`export const RestockScenes = {
  basics: { サービスは予定を確かめる: empty, システムは在庫に足す: empty },
  alternatives: {},
  goals: { システムは記録する: empty }
} satisfies Scenes
export type RestockScenes = typeof RestockScenes
`)
    const built = buildDiagram(ja, { ...NO_FACTS, sourceRead: true })
    const ids = built.diagram.nodes.map((n) => n.id)
    expect(ids).toContain("actor:サービス")
    expect(ids).toContain("control:basics/サービスは予定を確かめる")
    // 画面から操作する形（呼び出し箇所なしのバウンダリ）にならない
    expect(ids.filter((id) => id.includes("呼び出し箇所なし"))).toEqual([])
    expect(built.diagram.edges.map((e) => e.id)).toContain(
      "actor:サービス->control:basics/サービスは予定を確かめる"
    )
    // サービスのシーンは、入る線があるので、赤にしない（goals は、behavior が無いので、入る線が無く赤）
    expect(built.diagram.nodes.filter((n) => n.error === true).map((n) => n.id)).toEqual([
      "control:goals/システムは記録する"
    ])
    expect(built.warnings).toEqual([])
    expect(unlistedSubjects([ja])).toEqual([])

    const en = usecaseOf(`export const RestockScenes = {
  basics: { serviceChecksSchedule: empty, systemAddsStock: empty },
  alternatives: {},
  goals: { systemRecordsStock: empty }
} satisfies Scenes
export type RestockScenes = typeof RestockScenes
`)
    expect(edgeIds(en, { ...NO_FACTS, sourceRead: true })).toContain(
      "actor:Service->control:basics/serviceChecksSchedule"
    )
    expect(
      nodesOf(en).some((n) => n.id === "control:basics/serviceChecksSchedule" && n.error === true)
    ).toBe(false)
    expect(unlistedSubjects([en])).toEqual([])
  })

  it("サービス: 入口のデータにあれば、アクター → バウンダリ → シーン（直の線は無い）", () => {
    const u = usecaseOf(`export const RestockScenes = {
  basics: { サービスは予定を確かめる: empty, システムは在庫に足す: empty },
  alternatives: {},
  goals: { システムは記録する: empty }
} satisfies Scenes
export type RestockScenes = typeof RestockScenes
`)
    const facts: UsecaseFacts = {
      ...NO_FACTS,
      entries: [{ scene: "サービスは予定を確かめる", boundary: "Timer", actor: "サービス" }]
    }
    const edges = buildDiagram(u, facts).diagram.edges
    expect(edges.find((e) => e.id === "actor:サービス->boundary:Timer")?.labels).toEqual([
      "サービスは予定を確かめる"
    ])
    expect(edges.map((e) => e.id)).not.toContain(
      "actor:サービス->control:basics/サービスは予定を確かめる"
    )
  })

  it("フロントエンド、バックエンドは、入口から入っても、システムと同じ（バウンダリからコントロールへ）", () => {
    const u = usecaseOf(`export const JobScenes = {
  basics: { バックエンドは集計する: empty },
  alternatives: {},
  goals: { システムは記録する: empty }
} satisfies Scenes
export type JobScenes = typeof JobScenes
`)
    const facts: UsecaseFacts = {
      ...NO_FACTS,
      entries: [{ scene: "バックエンドは集計する", boundary: "Timer", actor: "サービス" }]
    }
    const ids = edgeIds(u, facts)
    expect(ids).toContain("actor:サービス->boundary:Timer")
    expect(ids).toContain("boundary:Timer->control:basics/バックエンドは集計する")
  })

  it("設定を書かないときの図は、今までと 1 バイトも違わない（見本の図: test/examples.test.ts。ここは、一覧を渡さない読み方と同じこと）", () => {
    const text = readFileSync(join(SCENES_DIR, "placeOrder.ts"), "utf8")
    const a = parseScenesSource("p.ts", text).usecases
    const b = parseScenesSource("p.ts", text, subjectListOf({})).usecases
    expect(b).toEqual(a)
    for (const u of a) {
      expect(generateDiagrams(u).files.map((f) => f.svg)).toEqual(
        generateDiagrams(b.find((x) => x.name === u.name)!).files.map((f) => f.svg)
      )
    }
  })
})

describe("一覧に無い主語の警告（SPEC 4.10 節）", () => {
  it("主語ごとに 1 度、初めて出た順。主語の形の無い名前は、含めない", () => {
    const u = usecaseOf(`export const XScenes = {
  basics: { 倉庫係は数える: empty, システムは記録する: empty, エージェントは直す: empty },
  alternatives: { 倉庫係は数え直す: empty, agentRetries: empty },
  goals: { 名前に主語が無い: empty }
} satisfies Scenes
export type XScenes = typeof XScenes
`)
    expect(unlistedSubjects([u]).map((x) => [x.subject, x.scene.key])).toEqual([
      ["倉庫係", "倉庫係は数える"],
      ["エージェント", "エージェントは直す"],
      ["agent", "agentRetries"]
    ])
  })

  it("visualize が、標準エラーに言う（日本語、英語）。設定の subjects に足せば、言わない", () => {
    const d = freshDir()
    const scenes = write(
      join(d, "uc", "stock.ts"),
      `export const StockScenes = {
  basics: { 倉庫係は数える: empty, システムは記録する: empty },
  alternatives: { 倉庫係は数え直す: empty },
  goals: { システムは出す: empty }
} satisfies Scenes
export type StockScenes = typeof StockScenes
export const ReportScenes = {
  basics: { clerkCountsStock: empty, backendSavesCount: empty },
  alternatives: {},
  goals: { frontendShowsCount: empty }
} satisfies Scenes
export type ReportScenes = typeof ReportScenes
`
    )
    const r = cli(["visualize", scenes, "--out", join(d, "out")])
    expect(r.code).toBe(0)
    expect(r.stderr.split("\n").filter((l) => l.includes("is not in the list"))).toEqual([
      `[WARN]: ${scenes}: StockScenes: basics/倉庫係は数える: the subject "倉庫係" is not in the list; add it to subjects in the config`,
      `[WARN]: ${scenes}: ReportScenes: basics/clerkCountsStock: the subject "clerk" is not in the list; add it to subjects in the config`
    ])
    write(
      join(d, "robustive.config.ts"),
      `import { defineConfig } from "@robustive/robustive-harness-ts"
export default defineConfig({
  usecases: ["uc/stock.ts"],
  out: "diagrams",
  subjects: { actors: ["倉庫係", "Clerk"] }
})
`
    )
    const c = cli(["visualize", "--config", join(d, "robustive.config.ts")])
    expect(c.code).toBe(0)
    expect(c.stderr).not.toContain("is not in the list")
    // 英語の主語のアクターの名前は、一覧に書いた文字の頭を大文字に
    const svg = readFileSync(join(d, "diagrams", "report.robustive.svg"), "utf8")
    expect(readDiagramData(svg)?.rows.map((x) => x.id)).toContain("actor:Clerk")
  })

  it("設定の subjects の誤りは、使い方の誤り（2）: 知らない鍵、型の違い、2 つの種類に書いた主語", () => {
    const base = { usecases: "uc", out: "out" }
    const fails = (subjects: unknown): string => {
      try {
        validateConfig({ ...base, subjects }, "c.ts")
      } catch (e) {
        if (e instanceof ConfigError) return e.message
        throw e
      }
      return ""
    }
    expect(fails({ systems: ["x"] })).toBe("c.ts: unknown field: subjects.systems")
    expect(fails(["x"])).toBe(
      "c.ts: subjects must be an object { actors, frontend, backend, system }"
    )
    expect(fails({ system: "アプリ" })).toBe(
      "c.ts: subjects.system must be a list of subjects (an array of strings)"
    )
    expect(fails({ system: ["フロントエンド"] })).toBe(
      'c.ts: the subject "フロントエンド" is in two kinds (frontend, system)'
    )
    expect(fails({ actors: ["アプリ"], system: ["アプリ"] })).toBe(
      'c.ts: the subject "アプリ" is in two kinds (actors, system)'
    )
    expect(fails({ system: ["アプリ"] })).toBe("")
    expect(fails({ actors: "PMO" })).toBe(
      'c.ts: subjects.actors must be a list of subjects (an array of strings) or a key → name table ({ member: "Member" })'
    )
    expect(fails({ frontend: [""] })).toBe(
      "c.ts: subjects.frontend must be a list of subjects (an array of strings)"
    )
    expect(fails({ actors: ["PMO"], backend: ["PMO"] })).toBe(
      'c.ts: the subject "PMO" is in two kinds (actors, backend)'
    )
    expect(fails({ actors: ["バックエンド"] })).toBe(
      'c.ts: the subject "バックエンド" is in two kinds (actors, backend)'
    )
    expect(fails({ actors: ["PMO"], frontend: [], backend: [] })).toBe("")

    const d = freshDir()
    write(
      join(d, "uc", "a.ts"),
      `export const AScenes = { basics: { ユーザは押す: empty } } satisfies Scenes
export type AScenes = typeof AScenes\n`
    )
    write(
      join(d, "robustive.config.ts"),
      `export default { usecases: "uc", out: "out", subjects: { actor: ["PMO"] } }\n`
    )
    const r = cli(["visualize", "--config", join(d, "robustive.config.ts")])
    expect(r.code).toBe(2)
    expect(r.stderr).toContain("unknown field: subjects.actor")
  })
})

describe("goals のシーンの主語が、アクターなら、警告（SPEC 4.10 節）", () => {
  const GOALS = `export const CloseScenes = {
  basics: { ユーザは閉じる: empty, サービスは期限を確かめる: empty, 倉庫係は数える: empty },
  alternatives: { サービスは知らせる: empty, システムは記録する: empty },
  goals: {
    サービスは注文を取り消す: empty,
    取り消せない場合_ユーザは結果を見る: empty,
    倉庫係は棚を閉じる: empty,
    バックエンドは注文を取り消す: empty,
    フロントエンドは結果を出す: empty,
    システムは結果を出す: empty,
    名前に主語が無い: empty
  }
} satisfies Scenes
export type CloseScenes = typeof CloseScenes
export const CloseEnScenes = {
  basics: { userClicksClose: empty, serviceChecksSchedule: empty },
  alternatives: { serviceNotifies: empty },
  goals: {
    serviceCancelsOrder: empty,
    userSeesResult: empty,
    failed_serviceRetries: empty,
    backendCancelsOrder: empty,
    frontendShowsResult: empty,
    systemShowsResult: empty
  }
} satisfies Scenes
export type CloseEnScenes = typeof CloseEnScenes
`
  const goalWarnings = (stderr: string): string[] =>
    stderr
      .split("\n")
      .filter((l) => l.includes("the subject of a goals scene is an actor"))
      // 設定で流すと、ファイルの道は、流したフォルダからの相対の道になる
      .map((l) => l.replace(/^\[WARN\]: \S*uc\/close\.ts: /, "[WARN]: uc/close.ts: "))

  it("シーンごとに、渡した順。basics／alternatives のアクターと、システムの側の goals は、含めない", () => {
    const list = subjectListOf({ actors: ["倉庫係"] })
    const us = parseScenesSource("c.ts", GOALS, list).usecases
    expect(goalActorScenes(us).map((x) => [x.subject, x.scene.key])).toEqual([
      ["サービス", "サービスは注文を取り消す"],
      ["ユーザ", "取り消せない場合_ユーザは結果を見る"],
      ["倉庫係", "倉庫係は棚を閉じる"],
      ["service", "serviceCancelsOrder"],
      ["user", "userSeesResult"],
      ["service", "failed_serviceRetries"]
    ])
    // 一覧に無い主語（倉庫係を足さないとき）は、一覧に無い主語の警告だけ
    const plain = parseScenesSource("c.ts", GOALS).usecases
    expect(goalActorScenes(plain).map((x) => x.scene.key)).not.toContain("倉庫係は棚を閉じる")
  })

  it("visualize が、標準エラーに言う。図は、今までどおり（コントロール）。check は 0 のまま", () => {
    const d = freshDir()
    write(join(d, "uc", "close.ts"), GOALS)
    const scenes = "uc/close.ts"
    write(
      join(d, "robustive.config.ts"),
      `import { defineConfig } from "@robustive/robustive-harness-ts"
export default defineConfig({
  usecases: ["uc/close.ts"],
  out: "diagrams",
  subjects: { actors: ["倉庫係"] }
})
`
    )
    const config = join(d, "robustive.config.ts")
    const g = cli(["visualize", "--config", config])
    expect(g.code).toBe(0)
    // architecture を書かない（standalone）ので、直す先は システムは
    const tail = 'change it to "システムは"'
    expect(goalWarnings(g.stderr)).toEqual([
      `[WARN]: ${scenes}: CloseScenes: goals/サービスは注文を取り消す: the subject of a goals scene is an actor (サービス); ${tail}`,
      `[WARN]: ${scenes}: CloseScenes: goals/取り消せない場合_ユーザは結果を見る: the subject of a goals scene is an actor (ユーザ); ${tail}`,
      `[WARN]: ${scenes}: CloseScenes: goals/倉庫係は棚を閉じる: the subject of a goals scene is an actor (倉庫係); ${tail}`,
      `[WARN]: ${scenes}: CloseEnScenes: goals/serviceCancelsOrder: the subject of a goals scene is an actor (service); ${tail}`,
      `[WARN]: ${scenes}: CloseEnScenes: goals/userSeesResult: the subject of a goals scene is an actor (user); ${tail}`,
      `[WARN]: ${scenes}: CloseEnScenes: goals/failed_serviceRetries: the subject of a goals scene is an actor (service); ${tail}`
    ])
    const ids = readDiagramData(
      readFileSync(join(d, "diagrams", "close.robustive.svg"), "utf8")
    )?.rows.map((x) => x.id)
    expect(ids).toContain("control:goals/サービスは注文を取り消す")
    expect(ids).toContain("control:goals/倉庫係は棚を閉じる")
    expect(ids).not.toContain("actor:倉庫係->control:goals/倉庫係は棚を閉じる")

    // client-server と、設定のファイルを使わない流し方では、直す先は バックエンドは／フロントエンドは
    const split = 'change it to "バックエンドは" or "フロントエンドは"'
    write(
      config,
      `export default { usecases: ["uc/close.ts"], out: "diagrams", architecture: "client-server", subjects: { actors: ["倉庫係"] } }\n`
    )
    const cs = goalWarnings(cli(["check", "--config", config]).stderr)
    expect(cs).toHaveLength(6)
    expect(cs.every((l) => l.endsWith(`; ${split}`))).toBe(true)
    const plain = goalWarnings(
      cli(["visualize", join(d, "uc", "close.ts"), "--out", join(d, "plain")]).stderr
    )
    // 引数だけでは、倉庫係は一覧に無い（アクターでない）ので、5 つ
    expect(plain).toHaveLength(5)
    expect(plain.every((l) => l.endsWith(`; ${split}`))).toBe(true)
    write(
      config,
      `export default { usecases: ["uc/close.ts"], out: "diagrams", subjects: { actors: ["倉庫係"] } }\n`
    )

    // 見本は、どの主語も混ぜて書くので、architecture（standalone）と合わないシーン（フロントエンド、バックエンド）で 1。
    // goals の主語の警告は、落とさない（誤りの行は、architecture の 2 行だけ）
    const c = cli(["check", "--config", config])
    expect(c.code).toBe(1)
    expect(goalWarnings(c.stderr)).toHaveLength(6)
    expect(c.stdout).toContain("  ├─ close\n  │     [unchanged]\n")
    expect(
      c.stderr.split("\n").filter((l) => l.startsWith("[ERROR]: ") || l.startsWith("[HINT]: "))
    ).toEqual([
      "[ERROR]: some scenes have a subject that does not match the architecture in the config (4; see the warnings above)",
      "[HINT]: fix the subject in the scene name (or fix the architecture in the config)"
    ])
  })

  it("一覧に無い主語の goals は、一覧に無い主語の警告だけ", () => {
    const d = freshDir()
    const scenes = write(join(d, "uc", "close.ts"), GOALS)
    const r = cli(["visualize", scenes, "--out", join(d, "out")])
    expect(r.code).toBe(0)
    expect(goalWarnings(r.stderr).some((l) => l.includes("倉庫係"))).toBe(false)
    expect(r.stderr).toContain('the subject "倉庫係" is not in the list')
  })
})

describe("道具が図に書く、決まった文字（SPEC 4.10 節）", () => {
  const scene = (key: string): string => `${key}: empty`
  const usecase = (basics: string[], alternatives: string[], goals: string[]): UsecaseDef =>
    usecaseOf(`export const FlowScenes = {
  basics: { ${basics.map((k) => scene(k)).join(", ")} },
  alternatives: { ${alternatives.map((k) => scene(k)).join(", ")} },
  goals: { ${goals.map((k) => scene(k)).join(", ")} }
} satisfies Scenes
`)
  const read: UsecaseFacts = {
    ...NO_FACTS,
    sourceRead: true,
    transitions: [{ from: "userCancels", to: "backendCancels" }]
  }

  it("シーンの名前が全部英語の形なら、英語: No call site、(same screen)。id は今の形のまま", () => {
    const u = usecase(
      ["userClicksButton", "backendChecks"],
      ["userCancels", "backendCancels"],
      ["frontendShowsResult"]
    )
    const nodes = nodesOf(u, read)
    expect(nodes.find((n) => n.id === "boundary:呼び出し箇所なし@basics/userClicksButton")).toEqual(
      {
        id: "boundary:呼び出し箇所なし@basics/userClicksButton",
        kind: "boundary",
        label: "No call site",
        error: true
      }
    )
    expect(nodes.find((n) => n.id === "boundary:goals/frontendShowsResult")?.label).toBe(
      "(same screen)"
    )
  })

  it("日本語と英語のシーンが混ざったシナリオは、日本語の文字のまま", () => {
    const u = usecase(
      ["userClicksButton", "backendChecks"],
      ["userCancels", "backendCancels"],
      ["システムは結果を出す"]
    )
    const nodes = nodesOf(u, read)
    expect(
      nodes.find((n) => n.id === "boundary:呼び出し箇所なし@basics/userClicksButton")?.label
    ).toBe("呼び出し箇所なし")
    expect(nodes.find((n) => n.id === "boundary:goals/システムは結果を出す")?.label).toBe(
      "（元の画面）"
    )
  })
})

describe("英語のシナリオの check（SPEC 8.4 節。日本語のときと同じに分かれる）", () => {
  // 定義の @next は、behavior の分岐と合わせる（次のシーンの食い違いを、check が落とすので。SPEC 4.7 節）
  const ORDER = `import { empty, withValues, type Scenes } from "@robustive/robustive-ts"
export const OrderScenes = {
  basics: {
    userClicksOrder: empty,
    /**
     * @next frontendShowsDone
     * @next outOfStock_backendRejects
     */
    backendChecksStock: empty
  },
  alternatives: {
    outOfStock_backendRejects: empty,
    /** @next backendCancels */
    userCancels: empty,
    backendCancels: empty
  },
  goals: { frontendShowsDone: empty }
} satisfies Scenes
export type OrderScenes = typeof OrderScenes
`
  const BEHAVIOR = `const { basics: B, alternatives: A } = R.shop.order.keys
export const behavior = {
  [B.userClicksOrder]: () => scenario.just(scenario.basics.backendChecksStock()),
  [B.backendChecksStock]: () =>
    ok
      ? scenario.just(scenario.goals.frontendShowsDone())
      : scenario.just(scenario.alternatives.outOfStock_backendRejects()),
  [A.userCancels]: () => scenario.just(scenario.alternatives.backendCancels())
}
`
  const SUMMARY = (r: number, d: number, g: number, u: number) =>
    `[resolved] ${r}, [deviated] ${d}, [regressed] ${g}, [unchanged] ${u}\n`
  const product = () => {
    const d = freshDir()
    write(join(d, "order.ts"), ORDER)
    write(join(d, "src", "order.behavior.ts"), BEHAVIOR)
    write(join(d, "src", "Order.tsx"), "trigger(R.shop.order.basics.userClicksOrder())\n")
    const args = [join(d, "order.ts"), "--source", join(d, "src"), "--out", join(d, "diagrams")]
    expect(cli(["visualize", ...args]).code).toBe(0)
    return {
      d,
      args,
      write: (f: string, t: string) => write(join(d, "src", f), t),
      writeScenes: (t: string) => write(join(d, "order.ts"), t)
    }
  }

  it("作ったばかりなら unchanged。図には、英語の No call site", () => {
    const p = product()
    const r = cli(["check", ...p.args])
    expect(r.code).toBe(0)
    expect(r.stdout).toBe(`  └─ order\n        [unchanged]\n\n${SUMMARY(0, 0, 0, 1)}`)
    const svg = readFileSync(join(p.d, "diagrams", "order.robustive.svg"), "utf8")
    expect(svg).toContain(`"label":"No call site","error":true`)
    expect(svg).toContain(`"label":"(same screen)"`)
  })

  it("呼び出し箇所なしが画面に置き換わると resolved。線の増減は deviated。新しい赤は regressed", () => {
    const resolved = product()
    resolved.write("Cancel.tsx", "trigger(R.shop.order.alternatives.userCancels())\n")
    const r1 = cli(["check", ...resolved.args])
    expect(r1.code).toBe(0)
    expect(r1.stdout).toContain(
      "  └─ order\n        [resolved]: operation with no call site: alternatives/userCancels\n"
    )

    // 線は、定義の @next で足す（断るシーンには、処理が無いので、コードとの食い違いにはならない。SPEC 4.7 節）
    const deviated = product()
    deviated.writeScenes(
      ORDER.replace(
        "    outOfStock_backendRejects: empty,",
        "    /** @next frontendShowsDone */\n    outOfStock_backendRejects: empty,"
      )
    )
    const r2 = cli(["check", ...deviated.args])
    expect(r2.code).toBe(0)
    expect(r2.stdout).toContain(
      "  └─ order\n        [deviated]: edge added: outOfStock_backendRejects → frontendShowsDone\n"
    )

    const regressed = product()
    regressed.write("Order.tsx", "\n")
    const r3 = cli(["check", ...regressed.args])
    expect(r3.code).toBe(1)
    expect(r3.stdout).toBe(
      [
        "  └─ order",
        "        [regressed]: operation with no call site: basics/userClicksOrder",
        "",
        SUMMARY(0, 0, 1, 0)
      ].join("\n")
    )
  })

  it("（same screen）が、画面に置き換わると resolved（仮のバウンダリを、英語の名前でも見分ける）", () => {
    const p = product()
    p.write(
      "order.mutation.ts",
      `const { goals: G } = R.shop.order.keys
export const mutation = { [G.frontendShowsDone]: () => navigateTo(Boundaries.done) }
`
    )
    p.write("boundaries.ts", `export const Boundaries = { done: { name: "Done" } } as const\n`)
    const r = cli(["check", ...p.args])
    expect(r.code).toBe(0)
    expect(r.stdout).toContain(
      "[resolved]: placeholder boundary replaced by a screen: (same screen) (goals/frontendShowsDone) → "
    )
  })
})

describe("設定の architecture と、システムの主語（SPEC 4.10 節）", () => {
  const MIXED = `export const MixScenes = {
  basics: { ユーザは押す: empty, システムは確かめる: empty, バックエンドは記録する: empty },
  alternatives: { 無い場合_フロントエンドは断る: empty, アプリは数える: empty, 倉庫係は数える: empty },
  goals: { サービスは知らせる: empty, 名前に主語が無い: empty }
} satisfies Scenes
export type MixScenes = typeof MixScenes
export const MixEnScenes = {
  basics: { userClicks: empty, systemChecks: empty },
  alternatives: { failed_backendRejects: empty },
  goals: { frontendShows: empty }
} satisfies Scenes
export type MixEnScenes = typeof MixEnScenes
`
  const usecases = (system: string[] = []) =>
    parseScenesSource("m.ts", MIXED, subjectListOf({ system })).usecases
  const CS =
    ' cannot be used in a product whose architecture is client-server (change it to "フロントエンドは…" or "バックエンドは…")'
  const SA =
    ' cannot be used in a product whose architecture is standalone (write architecture: "client-server" in the config, or change it to "システムは…")'

  it("client-server では、システムの主語が誤り。standalone では、フロントエンドとバックエンドの主語が誤り。アクターと、読めない主語は言わない", () => {
    const [ja, en] = usecases()
    if (!ja || !en) throw new Error("定義が無い")
    expect(architectureErrors(ja, "client-server")).toEqual([
      `basics/システムは確かめる: the subject "システム"${CS}`
    ])
    expect(architectureErrors(ja, "standalone")).toEqual([
      `basics/バックエンドは記録する: the subject "バックエンド"${SA}`,
      `alternatives/無い場合_フロントエンドは断る: the subject "フロントエンド"${SA}`
    ])
    // 英語は、名前に書かれた頭の語
    expect(architectureErrors(en, "client-server")).toEqual([
      `basics/systemChecks: the subject "system"${CS}`
    ])
    expect(architectureErrors(en, "standalone")).toEqual([
      `alternatives/failed_backendRejects: the subject "backend"${SA}`,
      `goals/frontendShows: the subject "frontend"${SA}`
    ])
  })

  it("subjects.system で足した主語は、システムの主語（client-server では誤り）", () => {
    const [ja] = usecases(["アプリ"])
    if (!ja) throw new Error("定義が無い")
    expect(architectureErrors(ja, "client-server")).toEqual([
      `basics/システムは確かめる: the subject "システム"${CS}`,
      `alternatives/アプリは数える: the subject "アプリ"${CS}`
    ])
    expect(architectureErrors(ja, "standalone")).toHaveLength(2)
  })

  it("設定の誤り: 知らない値。code.backend が java なら、client-server を書かせる", () => {
    const fails = (value: Record<string, unknown>): string => {
      try {
        validateConfig({ usecases: "uc", out: "out", ...value }, "c.ts")
      } catch (e) {
        if (e instanceof ConfigError) return e.message
        throw e
      }
      return ""
    }
    expect(fails({ architecture: "split" })).toBe(
      'c.ts: architecture must be "client-server" or "standalone"'
    )
    expect(fails({ architecture: "client-server" })).toBe("")
    expect(fails({ architecture: "standalone" })).toBe("")
    const java = { project: "t.json", code: { backend: "java" } }
    expect(fails(java)).toBe(
      'c.ts: code.backend "java" needs architecture: "client-server" (architecture is missing)'
    )
    expect(fails({ ...java, architecture: "standalone" })).toBe(
      'c.ts: code.backend "java" needs architecture: "client-server" (architecture is "standalone")'
    )
    expect(fails({ ...java, architecture: "client-server" })).toBe("")
  })

  const ONE = `export const OrderScenes = {
  basics: { ユーザは注文する: empty, システムは在庫を確かめる: empty },
  alternatives: {},
  goals: { フロントエンドは注文を見せる: empty }
} satisfies Scenes
export type OrderScenes = typeof OrderScenes
export class OrderScenario extends Scenario<OrderScenes, ResponseDirective> {}
`
  const product = (config: string): string => {
    const d = freshDir()
    write(join(d, "uc", "shop", "order.ts"), ONE)
    write(
      join(d, "robustive.config.ts"),
      `export default { usecases: "uc", out: "diagrams"${config} }\n`
    )
    return d
  }
  const archLines = (stderr: string): string[] =>
    stderr
      .split("\n")
      .filter((l) => l.includes("architecture"))
      .map((l) => l.replace(/^\[WARN\]: \S*uc\/shop\/order\.ts: /, "[WARN]: uc/shop/order.ts: "))
  const TAIL = [
    "[ERROR]: some scenes have a subject that does not match the architecture in the config (1; see the warnings above)",
    "[HINT]: fix the subject in the scene name (or fix the architecture in the config)"
  ]

  it("visualize、update、check が言う。check は 1（--strict でなくても）。図は作る。違いの数には入れない", () => {
    const d = product(`, architecture: "client-server"`)
    const config = join(d, "robustive.config.ts")
    const warn = `[WARN]: uc/shop/order.ts: OrderScenes: basics/システムは在庫を確かめる: the subject "システム"${CS}`
    const v = cli(["visualize", "--config", config])
    expect(v.code).toBe(0)
    expect(archLines(v.stderr)).toEqual([warn])
    expect(readFileSync(join(d, "diagrams", "shop", "order.robustive.svg"), "utf8")).toContain(
      "システムは在庫を確かめる"
    )
    const u = cli(["update", "--config", config])
    expect(u.code).toBe(0)
    expect(archLines(u.stderr)).toEqual([warn])
    const c = cli(["check", "--config", config])
    expect(c.code).toBe(1)
    expect(c.stdout).toContain("  └─ order\n        [unchanged]\n")
    expect(archLines(c.stderr)).toEqual([warn, ...TAIL])
  })

  it("書かなければ standalone（フロントエンドは… が誤り）", () => {
    const d = product("")
    const c = cli(["check", "--config", join(d, "robustive.config.ts")])
    expect(archLines(c.stderr)).toEqual([
      `[WARN]: uc/shop/order.ts: OrderScenes: goals/フロントエンドは注文を見せる: the subject "フロントエンド"${SA}`,
      ...TAIL
    ])
  })

  it("設定のファイルを使わない流し方（引数だけ）では、見ない", () => {
    const d = product("")
    const args = [join(d, "uc", "shop", "order.ts"), "--out", join(d, "out")]
    const v = cli(["visualize", ...args])
    expect(v.code).toBe(0)
    const c = cli(["check", ...args])
    expect(c.code).toBe(0)
    expect(c.stderr).not.toContain("architecture")
  })

  it("environment をまたいで、同じ警告は 1 度だけ", () => {
    const d = product(`, architecture: "client-server", environments: { web: {}, mobile: {} }`)
    const config = join(d, "robustive.config.ts")
    expect(cli(["visualize", "--config", config]).code).toBe(0)
    const c = cli(["check", "--config", config])
    expect(c.code).toBe(1)
    expect(archLines(c.stderr)).toHaveLength(3)
  })

  it("scaffold も言う。終わりの符号は変えない", () => {
    const d = product(`, architecture: "client-server"`)
    const s = cli(["scaffold", "--config", join(d, "robustive.config.ts")])
    expect(s.code).toBe(0)
    expect(archLines(s.stderr)).toEqual([
      `[WARN]: uc/shop/order.ts: OrderScenes: basics/システムは在庫を確かめる: the subject "システム"${CS}`
    ])
  })
})
