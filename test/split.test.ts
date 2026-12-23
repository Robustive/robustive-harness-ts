import {
  copyFileSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  unlinkSync,
  writeFileSync
} from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { run } from "../src/command.js"
import { fileSafe, planDiagrams, redScenesOf, UNCONNECTED } from "../src/core/split.js"
import type { SceneDef, UsecaseDef, UsecaseFacts } from "../src/core/model.js"
import { splitSceneName } from "../src/core/sceneName.js"
import { SCENES_DIR } from "./helpers.js"

function scene(course: SceneDef["course"], key: string, next: string[] = []): SceneDef {
  return {
    course,
    key,
    ...splitSceneName(key),
    actor: null,
    boundary: null,
    next,
    entities: []
  }
}

/** 1 つの画面（組織）から、2 つの操作が始まる。もう 1 つの操作は、2 つの画面が始める */
const USECASE: UsecaseDef = {
  name: "subscribe",
  typeName: "SubscribeScenes",
  scenes: [
    scene("basics", "ユーザは解約を予約する"),
    scene("basics", "システムは解約を予約する", ["予約した"]),
    scene("basics", "ユーザは周期を切り替える"),
    scene("basics", "システムは周期を切り替える", [
      "切り替えた",
      "変えられない場合_システムは理由を伝える"
    ]),
    scene("basics", "ユーザは申し込む"),
    scene("basics", "システムは申し込みを受ける"),
    scene("alternatives", "システムは迷子"),
    scene("goals", "予約した"),
    scene("goals", "切り替えた"),
    scene("goals", "変えられない場合_システムは理由を伝える")
  ]
}
const FACTS: UsecaseFacts = {
  transitions: [
    { from: "ユーザは解約を予約する", to: "システムは解約を予約する" },
    { from: "ユーザは周期を切り替える", to: "システムは周期を切り替える" },
    { from: "ユーザは申し込む", to: "システムは申し込みを受ける" }
  ],
  triggers: [
    { scene: "ユーザは解約を予約する", boundary: "組織", screen: true, key: "Organization" },
    { scene: "ユーザは周期を切り替える", boundary: "組織", screen: true, key: "Organization" },
    { scene: "ユーザは申し込む", boundary: "組織", screen: true, key: "Organization" },
    { scene: "ユーザは申し込む", boundary: "プラン", screen: true, key: "Plan" }
  ],
  navigations: [],
  entities: []
}

describe("planDiagrams（図を、操作ごとに分ける。SPEC 5.1 節）", () => {
  const { parts, warnings } = planDiagrams(USECASE, FACTS)

  it("1 つのバウンダリから、条件の無い線が 2 本以上出れば、始まりの操作ごとに 1 枚。名前と始まり", () => {
    expect(parts.map((p) => [p.fileName, p.start])).toEqual([
      ["subscribe.ユーザは解約を予約する.robustive.svg", "basics/ユーザは解約を予約する"],
      ["subscribe.ユーザは周期を切り替える.robustive.svg", "basics/ユーザは周期を切り替える"],
      ["subscribe.ユーザは申し込む.robustive.svg", "basics/ユーザは申し込む"],
      [`subscribe.${UNCONNECTED}.robustive.svg`, UNCONNECTED]
    ])
  })

  it("1 枚には、アクター、操作を受けるバウンダリ、そこから着けるものだけ。線の文字は、その操作の文 1 つ", () => {
    const [cancel, cycle, apply] = parts
    expect(cancel!.diagram.nodes.map((n) => n.id)).toEqual([
      "actor:ユーザ",
      "boundary:Organization",
      "boundary:goals/予約した",
      "control:basics/システムは解約を予約する",
      "control:goals/予約した"
    ])
    expect(cancel!.diagram.edges.find((e) => e.from === "actor:ユーザ")!.labels).toEqual([
      "ユーザは解約を予約する"
    ])
    // 条件のある線（分岐）は、何本出てもよい
    expect(cycle!.diagram.nodes.map((n) => n.id)).toContain(
      "control:goals/変えられない場合_システムは理由を伝える"
    )
    // 同じ操作を 2 つの画面が始めるときは、1 つのバウンダリにまとめる
    const applyIds = apply!.diagram.nodes.map((n) => n.id)
    expect(applyIds).toContain("boundary:Plan+Organization")
    expect(applyIds).not.toContain("boundary:Organization")
    expect(applyIds).not.toContain("control:basics/システムは解約を予約する")
  })

  it("どの始まりからも着けないシーンは、まとめて 1 枚に出し、警告する", () => {
    expect(parts[3]!.diagram.nodes.map((n) => n.id)).toEqual([
      "control:alternatives/システムは迷子"
    ])
    expect(warnings).toContain(
      `scenes not reachable from any start (alternatives/システムは迷子) were put together in subscribe.${UNCONNECTED}.robustive.svg`
    )
  })

  it("どのバウンダリからも 1 本ずつなら、分けない（始まりが 2 つ以上でも）", () => {
    const facts: UsecaseFacts = {
      ...FACTS,
      triggers: [
        { scene: "ユーザは解約を予約する", boundary: "組織", screen: true, key: "Organization" },
        { scene: "ユーザは周期を切り替える", boundary: "周期", screen: true, key: "Cycle" }
      ]
    }
    const r = planDiagrams(USECASE, facts)
    expect(r.parts.map((p) => [p.fileName, p.start])).toEqual([["subscribe.robustive.svg", null]])
  })

  it("コントロールから、条件の無い線が 2 本以上出るときは、分けずに、警告する", () => {
    const usecase: UsecaseDef = {
      name: "fork",
      typeName: "ForkScenes",
      scenes: [
        scene("basics", "ユーザは押す"),
        scene("basics", "システムは確かめる", ["出した", "残した"]),
        scene("goals", "出した"),
        scene("goals", "残した")
      ]
    }
    const r = planDiagrams(usecase, { ...FACTS, transitions: [], triggers: [] })
    expect(r.parts).toHaveLength(1)
    expect(r.warnings).toEqual([
      "2 edges with no condition leave basics/システムは確かめる (control:goals/出した, control:goals/残した)"
    ])
  })

  it("ファイルの名前に使えない文字は _ に", () => {
    expect(fileSafe('a/b\\c:d*e?f"g<h>i|j')).toBe("a_b_c_d_e_f_g_h_i_j")
  })
})

describe("分けた図の visualize と check（見本のアプリ）", () => {
  const app = join(SCENES_DIR, "..", "app")
  const out = mkdtempSync(join(tmpdir(), "robustive-split-"))
  afterAll(() => rmSync(out, { recursive: true, force: true }))
  const args = [
    join(app, "src/domain/usecases/shop/placeOrder.ts"),
    "--source",
    join(app, "src"),
    "--project",
    join(app, "tsconfig.json"),
    "--out",
    out
  ]
  const capture = (argv: string[]) => {
    const stdout: string[] = []
    const stderr: string[] = []
    const code = run(argv, { stdout: (t) => stdout.push(t), stderr: (t) => stderr.push(t) })
    return { code, stdout: stdout.join(""), stderr: stderr.join("") }
  }
  const first = join(out, "placeOrder.ユーザは注文ボタンを押す.robustive.svg")
  const second = join(out, "placeOrder.ユーザは入荷の知らせを申し込む.robustive.svg")

  it("1 つの画面（カート）から 2 つの操作が始まるので、操作ごとに分ける。check は 0", () => {
    expect(capture(["visualize", ...args]).code).toBe(0)
    expect(readdirSync(out).sort()).toEqual([
      "README.md",
      "placeOrder.ユーザは入荷の知らせを申し込む.robustive.svg",
      // 画面から呼ばれていない操作も、始まり（その操作の 1 枚。SPEC 5.2 節）
      "placeOrder.ユーザは注文を取り消す.robustive.svg",
      "placeOrder.ユーザは注文ボタンを押す.robustive.svg"
    ])
    // 分けるかは、まとめる前の画面（カート）で決める。カートと品物が始める操作は、その 1 枚の中で 1 つのバウンダリ（カート / 品物）
    expect(readFileSync(second, "utf8")).toContain(`{"id":"boundary:cart+item","kind":"boundary"`)
    expect(capture(["check", ...args]).code).toBe(0)
  })

  it("要らなくなった図は、check は、ユースケースの分を合わせて比べるので、ファイルの増減だけなら言わない。update が消す（SPEC 8.4 節）", () => {
    const stale = join(out, "placeOrder.robustive.svg")
    copyFileSync(first, stale)
    const c = capture(["check", ...args])
    expect(c.code).toBe(0)
    expect(c.stdout).toContain("placeOrder\n        [unchanged]\n")
    const g = capture(["update", ...args])
    expect(g.code).toBe(0)
    expect(g.stdout).toContain(`[delete]: ${stale}\n`)
    expect(readdirSync(out)).not.toContain("placeOrder.robustive.svg")
    expect(readdirSync(out)).toContain("placeOrder.ユーザは注文ボタンを押す.robustive.svg")
  })

  it("分けた図の 1 枚が無い、始まりが違うときは、中身の違い（deviated）として言う。update は、始まりが違えば置き直す", () => {
    unlinkSync(second)
    const missing = capture(["check", ...args])
    expect(missing.code).toBe(0)
    expect(missing.stdout).toContain("placeOrder\n        [deviated]: ")
    expect(missing.stdout).toContain("[deviated]: symbol added: ")
    // 始まりの違う図（1 枚めの中身）を、2 枚めの名前で置く
    copyFileSync(first, second)
    const wrong = capture(["check", ...args])
    expect(wrong.code).toBe(0)
    expect(wrong.stdout).toBe(missing.stdout)
    const g = capture(["update", ...args])
    expect(g.stderr).toContain(
      `[INFO]: ${second}: the diagram start differs, so it was laid out again without keeping positions`
    )
    expect(capture(["check", ...args]).code).toBe(0)
  })

  it("分けない図に、start は書かない（データの 1 行め）", () => {
    const only = mkdtempSync(join(tmpdir(), "robustive-split1-"))
    try {
      const file = join(only, "x.ts")
      writeFileSync(
        file,
        "export const XScenes = { basics: { ユーザは押す: empty }, alternatives: empty, goals: empty } satisfies Scenes\n"
      )
      expect(capture(["visualize", file, "--out", only]).code).toBe(0)
      const svg = readdirSync(only).find((f) => f.endsWith(".svg"))!
      expect(svg).toBe("x.robustive.svg")
      expect(readFileSync(join(only, svg), "utf8")).toContain('{"format":1,"usecase":"x","cell":')
    } finally {
      rmSync(only, { recursive: true, force: true })
    }
  })
})

describe("redScenesOf（赤くしたものを、実行の終わりの一覧のために挙げる。SPEC 5.2 節）", () => {
  const usecase: UsecaseDef = {
    ...USECASE,
    scenes: [
      ...USECASE.scenes.slice(0, 7),
      scene("alternatives", "ユーザは取り消す", ["システムは取り消す"]),
      scene("alternatives", "システムは取り消す"),
      ...USECASE.scenes.slice(7)
    ]
  }
  const facts: UsecaseFacts = { ...FACTS, sourceRead: true }

  it("シーンの並びの順に、種類と、出る図のファイルの名前", () => {
    expect(redScenesOf(usecase, planDiagrams(usecase, facts))).toEqual([
      {
        kind: "unreached",
        scene: "alternatives/システムは迷子",
        files: [`subscribe.${UNCONNECTED}.robustive.svg`]
      },
      {
        kind: "uncalled",
        scene: "alternatives/ユーザは取り消す",
        files: ["subscribe.ユーザは取り消す.robustive.svg"]
      }
    ])
  })

  it("--source が無ければ、呼び出し箇所の無い操作は挙げない", () => {
    expect(redScenesOf(usecase, planDiagrams(usecase, FACTS)).map((r) => r.kind)).toEqual([
      "unreached"
    ])
  })
})
