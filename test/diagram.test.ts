import { describe, expect, it } from "vitest"
import { buildDiagram } from "../src/core/diagram.js"
import {
  compareStrings,
  NO_FACTS,
  type SceneDef,
  type UsecaseDef,
  type UsecaseFacts
} from "../src/core/model.js"
import { splitSceneName } from "../src/core/sceneName.js"

function scene(
  course: SceneDef["course"],
  key: string,
  extra: Partial<Pick<SceneDef, "actor" | "boundary" | "next" | "from" | "entities">> = {}
): SceneDef {
  return {
    course,
    key,
    ...splitSceneName(key),
    actor: extra.actor ?? null,
    boundary: extra.boundary ?? null,
    next: extra.next ?? [],
    ...(extra.from ? { from: extra.from } : {}),
    entities: extra.entities ?? []
  }
}

const USECASE: UsecaseDef = {
  name: "signIn",
  typeName: "SignInScenes",
  scenes: [
    scene("basics", "ユーザはボタンを押す", { boundary: "サインイン" }),
    scene("basics", "システムは確かめる", {
      entities: [{ name: "アカウント", param: "a" }],
      next: ["NGの場合_システムは断る"]
    }),
    scene("basics", "OKの場合_システムは通す", { next: ["システムはトップを出す"] }),
    scene("basics", "ユーザは次へ進む"),
    scene("alternatives", "NGの場合_システムは断る", {
      next: ["失敗した場合_システムは理由を出す", "無いシーン"]
    }),
    scene("alternatives", "システムは迷子"),
    scene("goals", "システムはトップを出す"),
    scene("goals", "失敗した場合_システムは理由を出す", { boundary: "エラー" })
  ]
}

describe("buildDiagram", () => {
  const { diagram, warnings } = buildDiagram(USECASE)

  it("記号の id と種類と名前を、id の順で作る", () => {
    const expected: [string, string, string][] = [
      ["actor:ユーザ", "actor", "ユーザ"],
      ["boundary:goals/システムはトップを出す", "boundary", "（元の画面）"],
      ["boundary:signIn", "boundary", "signIn"],
      ["boundary:エラー", "boundary", "エラー"],
      ["boundary:サインイン", "boundary", "サインイン"],
      ["control:alternatives/NGの場合_システムは断る", "control", "システムは断る"],
      ["control:alternatives/システムは迷子", "control", "システムは迷子"],
      ["control:basics/OKの場合_システムは通す", "control", "システムは通す"],
      ["control:basics/システムは確かめる", "control", "システムは確かめる"],
      ["control:goals/システムはトップを出す", "control", "システムはトップを出す"],
      ["control:goals/失敗した場合_システムは理由を出す", "control", "システムは理由を出す"]
    ]
    expect(diagram.nodes.map((n) => [n.id, n.kind, n.label])).toEqual(
      expected.sort((a, b) => compareStrings(a[0], b[0]))
    )
  })

  it("basics の並びは緑、@next は黒。条件は、入る線に出す", () => {
    const e = new Map(diagram.edges.map((x) => [x.id, x]))
    const pick = (id: string) => {
      const x = e.get(id)
      return x ? [x.labels, x.basics, x.arrow] : undefined
    }
    expect(pick("actor:ユーザ->boundary:サインイン")).toEqual([
      ["ユーザはボタンを押す"],
      true,
      true
    ])
    expect(pick("boundary:サインイン->control:basics/システムは確かめる")).toEqual([[], true, true])
    expect(
      pick("control:basics/システムは確かめる->control:basics/OKの場合_システムは通す")
    ).toEqual([["OKの場合"], true, true])
    // @boundary の無い ユーザは のシーンは、ユースケースの名前のバウンダリ。
    // ユーザは のシーンへは、basics の並びの順では、線を引かない（SPEC 5.2 節）
    expect(pick("control:basics/OKの場合_システムは通す->boundary:signIn")).toBeUndefined()
    expect(pick("actor:ユーザ->boundary:signIn")).toEqual([["ユーザは次へ進む"], true, true])
    expect(
      pick("control:basics/システムは確かめる->control:alternatives/NGの場合_システムは断る")
    ).toEqual([["NGの場合"], false, true])
  })

  it("goals は、コントロールと、その先のバウンダリ（SPEC 4.6 節）", () => {
    const e = new Map(diagram.edges.map((x) => [x.id, x]))
    const pick = (id: string) => {
      const x = e.get(id)
      return x ? [x.labels, x.basics, x.arrow] : undefined
    }
    // 条件の文字は、goals のコントロールへ入る線に出す
    expect(
      pick(
        "control:alternatives/NGの場合_システムは断る->control:goals/失敗した場合_システムは理由を出す"
      )
    ).toEqual([["失敗した場合"], false, true])
    // @boundary があれば、その名前のバウンダリへ。線に文字は無い
    expect(pick("control:goals/失敗した場合_システムは理由を出す->boundary:エラー")).toEqual([
      [],
      false,
      true
    ])
    // @boundary が無ければ、シーンごとの「（元の画面）」
    expect(
      pick("control:basics/OKの場合_システムは通す->control:goals/システムはトップを出す")
    ).toEqual([[], false, true])
    expect(
      pick("control:goals/システムはトップを出す->boundary:goals/システムはトップを出す")
    ).toEqual([[], false, true])
  })

  it("（元の画面）は、goals のシーンごとに別の記号。@boundary が同じなら、1 つにつなぐ", () => {
    const { diagram: d } = buildDiagram({
      name: "x",
      typeName: "XScenes",
      scenes: [
        scene("basics", "システムは始める", {
          next: ["システムはAを出す", "システムはBを出す", "システムはCへ移る", "システムはDへ移る"]
        }),
        scene("goals", "システムはAを出す"),
        scene("goals", "システムはBを出す"),
        scene("goals", "システムはCへ移る", { boundary: "画面C" }),
        scene("goals", "システムはDへ移る", {
          boundary: "画面C",
          entities: [{ name: "記録", param: "r" }]
        })
      ]
    })
    expect(d.nodes.filter((n) => n.kind === "boundary").map((n) => [n.id, n.label])).toEqual([
      ["boundary:goals/システムはAを出す", "（元の画面）"],
      ["boundary:goals/システムはBを出す", "（元の画面）"],
      ["boundary:画面C", "画面C"]
    ])
    // goals の引数の @entity は、エンティティとして出す（組み分けは置き方で決まるので、ここでは使う印だけ）
    expect(d.placementOrder).toContainEqual({
      kind: "entity",
      name: "記録",
      control: "control:goals/システムはDへ移る"
    })
    // バウンダリは、goals のコントロールの右に置く
    const step = d.placementOrder.find(
      (s) => s.kind === "node" && s.id === "boundary:goals/システムはAを出す"
    )
    expect(step).toEqual({
      kind: "node",
      id: "boundary:goals/システムはAを出す",
      anchor: "control:goals/システムはAを出す",
      direction: "right"
    })
  })

  it("線は id の順で、ほかの線は無い", () => {
    const ids = diagram.edges.map((x) => x.id)
    expect([...ids].sort()).toEqual(ids)
    expect(ids).toHaveLength(9)
  })

  it("入る線の無い代替コースのシーンは、誤り（赤）の印を持つ。ほかは持たない（SPEC 5.2 節）", () => {
    const errors = diagram.nodes.filter((n) => n.error === true).map((n) => n.id)
    expect(errors).toEqual(["control:alternatives/システムは迷子"])
  })

  it("見つからない @next を、警告する。入る線の無い代替コースは、赤くするだけ（警告は、実行の終わりの一覧）", () => {
    expect(warnings).toEqual([
      'alternatives/NGの場合_システムは断る: the @next scene "無いシーン" is not found'
    ])
  })

  it("goals の @next と、やめた @from は、警告して、線を引かない（SPEC 4.7 節）", () => {
    const built = buildDiagram({
      name: "x",
      typeName: "XScenes",
      scenes: [
        scene("basics", "システムは始める", { next: ["システムは終える", "システムは終える"] }),
        scene("alternatives", "NGの場合_システムは断る", { from: ["システムは始める"] }),
        scene("goals", "システムは終える", { next: ["NGの場合_システムは断る"] })
      ]
    })
    expect(built.warnings).toEqual([
      'alternatives/NGの場合_システムは断る: @from is no longer supported (write @next NGの場合_システムは断る on the source scene "システムは始める")',
      "goals/システムは終える: @next cannot be written on a goals scene"
    ])
    expect(built.diagram.edges.map((e) => e.id)).toEqual([
      "control:basics/システムは始める->control:goals/システムは終える",
      "control:goals/システムは終える->boundary:goals/システムは終える"
    ])
  })

  it("入る線が無い、条件付きのシーンは、条件ごと名前に出す", () => {
    const { diagram: d } = buildDiagram({
      name: "x",
      typeName: "XScenes",
      scenes: [scene("alternatives", "NGの場合_システムは断る")]
    })
    expect(d.nodes[0]?.label).toBe("NGの場合_システムは断る")
  })

  it("エンティティは、組み立ての段では記号にせず、使うコントロールの印を、シーンのすぐあとに置く", () => {
    expect(diagram.nodes.some((n) => n.kind === "entity")).toBe(false)
    const order = diagram.placementOrder
    const at = order.findIndex((s) => s.kind === "entity")
    expect(order[at]).toEqual({
      kind: "entity",
      name: "アカウント",
      control: "control:basics/システムは確かめる"
    })
    expect(order[at - 1]).toMatchObject({ kind: "node", id: "control:basics/システムは確かめる" })
  })

  it("置く順に、すべての記号が 1 度ずつ出る", () => {
    const ids = diagram.placementOrder.flatMap((s) => (s.kind === "node" ? [s.id] : []))
    expect([...ids].sort()).toEqual(diagram.nodes.map((n) => n.id))
  })
})

describe("buildDiagram（コードから読んだこと）", () => {
  const usecase: UsecaseDef = {
    name: "order",
    typeName: "OrderScenes",
    scenes: [
      scene("basics", "ユーザは押す"),
      scene("basics", "システムは確かめる"),
      scene("basics", "システムは確定する", { next: ["システムは画面を移らない"] }),
      scene("alternatives", "NGの場合_システムは断る"),
      scene("alternatives", "システムは内側で始まる"),
      scene("alternatives", "システムは画面から始まる"),
      scene("goals", "システムは完了を出す"),
      scene("goals", "失敗した場合_システムは理由を出す"),
      scene("goals", "システムは注記で移る", { boundary: "注記の画面" }),
      scene("goals", "システムは画面を移らない")
    ]
  }
  const facts: UsecaseFacts = {
    transitions: [
      { from: "ユーザは押す", to: "システムは確かめる" },
      { from: "ユーザは押す", to: "システムは確定する" },
      { from: "システムは確かめる", to: "NGの場合_システムは断る" },
      { from: "システムは確定する", to: "システムは完了を出す" },
      { from: "システムは確定する", to: "失敗した場合_システムは理由を出す" },
      { from: "NGの場合_システムは断る", to: "システムは注記で移る" },
      // @next と重なるもの（1 本になる）
      { from: "システムは確定する", to: "システムは画面を移らない" }
    ],
    triggers: [
      { scene: "ユーザは押す", boundary: "CartPage", screen: true },
      { scene: "ユーザは押す", boundary: "QuickOrder", screen: true },
      // 画面でない所からも始めている: 画面の分だけ、バウンダリを出す
      { scene: "ユーザは押す", boundary: "main", screen: false },
      { scene: "システムは画面から始まる", boundary: "Panel", screen: true },
      // 画面でない所から始める `システムは` のシーンには、何も足さない
      { scene: "システムは内側で始まる", boundary: "main", screen: false }
    ],
    navigations: [
      { goal: "システムは完了を出す", boundary: "完了の画面" },
      { goal: "システムは注記で移る", boundary: "読んだ画面" }
    ],
    entities: [{ scene: "システムは確定する", entity: { name: "注文", param: "order" } }]
  }
  const { diagram, warnings } = buildDiagram(usecase, facts)
  const edge = (id: string) => {
    const x = diagram.edges.find((e) => e.id === id)
    return x ? [x.labels, x.basics] : undefined
  }

  it("同じシーンを始める画面が 2 つあれば、1 つのバウンダリにまとめる（名前は ` / `、id は `+` でつなぐ。SPEC 5.1 節）", () => {
    expect(diagram.nodes.find((n) => n.id === "boundary:CartPage+QuickOrder")?.label).toBe(
      "CartPage / QuickOrder"
    )
    expect(edge("actor:ユーザ->boundary:CartPage+QuickOrder")).toEqual([["ユーザは押す"], true])
    expect(edge("boundary:CartPage+QuickOrder->control:basics/システムは確かめる")).toEqual([
      [],
      true
    ])
    expect(diagram.nodes.some((n) => n.id === "boundary:CartPage")).toBe(false)
  })

  it("ユーザは でないシーンを始める画面は、そのコントロールへの線にする", () => {
    expect(edge("boundary:Panel->control:alternatives/システムは画面から始まる")).toEqual([
      [],
      false
    ])
  })

  it("画面でない所（.vue でも .tsx でもないファイル）は、バウンダリにしない（SPEC 4.4 節）", () => {
    expect(diagram.nodes.some((n) => n.id === "boundary:main")).toBe(false)
    expect(diagram.edges.some((e) => e.to === "control:alternatives/システムは内側で始まる")).toBe(
      false
    )
  })

  it("basics の飛び越しは黒。隣り合う並びは緑のまま", () => {
    expect(edge("boundary:CartPage+QuickOrder->control:basics/システムは確定する")).toEqual([
      [],
      false
    ])
    expect(
      edge("control:basics/システムは確かめる->control:alternatives/NGの場合_システムは断る")
    ).toEqual([["NGの場合"], false])
  })

  it("基本コースの最後から、条件の無い goals へは緑。その先のバウンダリへも緑。条件付きは黒", () => {
    expect(edge("control:basics/システムは確定する->control:goals/システムは完了を出す")).toEqual([
      [],
      true
    ])
    expect(edge("control:goals/システムは完了を出す->boundary:完了の画面")).toEqual([[], true])
    expect(
      edge("control:basics/システムは確定する->control:goals/失敗した場合_システムは理由を出す")
    ).toEqual([["失敗した場合"], false])
    expect(
      edge(
        "control:goals/失敗した場合_システムは理由を出す->boundary:goals/失敗した場合_システムは理由を出す"
      )
    ).toEqual([[], false])
  })

  it("goals の行き先: @boundary が、読んだ名前より先。読んだ名前が無ければ（元の画面）", () => {
    expect(edge("control:goals/システムは注記で移る->boundary:注記の画面")).toBeDefined()
    expect(diagram.nodes.some((n) => n.id === "boundary:読んだ画面")).toBe(false)
    expect(
      edge("control:goals/システムは画面を移らない->boundary:goals/システムは画面を移らない")
    ).toEqual([[], true])
  })

  it("@next と、コードから読んだつながりは、重なれば 1 本", () => {
    const ids = diagram.edges.map((e) => e.id)
    expect(
      ids.filter(
        (id) => id === "control:basics/システムは確定する->control:goals/システムは画面を移らない"
      )
    ).toHaveLength(1)
  })

  it("型から読んだエンティティを、コントロールの印にする", () => {
    expect(diagram.placementOrder).toContainEqual({
      kind: "entity",
      name: "注文",
      control: "control:basics/システムは確定する"
    })
    // 画面でない所から始める `システムは` のシーンは、入る線が無いまま（赤。警告は、実行の終わりの一覧）
    expect(warnings).toEqual([])
    expect(
      diagram.nodes.find((n) => n.id === "control:alternatives/システムは内側で始まる")?.error
    ).toBe(true)
  })
})

describe("buildDiagram（画面でない所から始める `ユーザは` のシーン。SPEC 4.4 節）", () => {
  const usecase: UsecaseDef = {
    name: "boot",
    typeName: "BootScenes",
    scenes: [
      scene("basics", "ユーザはサイトを開く"),
      scene("basics", "システムは確かめる"),
      scene("alternatives", "ユーザは入り直す"),
      scene("alternatives", "ユーザは注記の画面で押す", { boundary: "注記の画面" }),
      scene("alternatives", "Xの場合_システムは続ける")
    ]
  }
  const facts: UsecaseFacts = {
    transitions: [
      { from: "ユーザは入り直す", to: "Xの場合_システムは続ける" },
      { from: "ユーザは注記の画面で押す", to: "Xの場合_システムは続ける" }
    ],
    triggers: [
      { scene: "ユーザはサイトを開く", boundary: "main", screen: false },
      { scene: "ユーザは入り直す", boundary: "startup", screen: false },
      { scene: "ユーザは注記の画面で押す", boundary: "startup", screen: false }
    ],
    navigations: [],
    entities: []
  }
  const { diagram, warnings } = buildDiagram(usecase, facts)
  const edge = (id: string) => {
    const x = diagram.edges.find((e) => e.id === id)
    return x ? [x.labels, x.basics] : undefined
  }

  it("アクターから、次のシーンのコントロールへ、直に線を引く。文字はシーンの名前、basics なら緑", () => {
    expect(diagram.nodes.some((n) => n.kind === "boundary")).toBe(true)
    expect(diagram.nodes.some((n) => n.id === "boundary:main")).toBe(false)
    expect(edge("actor:ユーザ->control:basics/システムは確かめる")).toEqual([
      ["ユーザはサイトを開く"],
      true
    ])
  })

  it("次のシーンに条件があれば、線の文字に、シーンの名前と条件を出す。代替コースは黒", () => {
    expect(edge("actor:ユーザ->control:alternatives/Xの場合_システムは続ける")).toEqual([
      ["ユーザは入り直す", "Xの場合"],
      false
    ])
  })

  it("@boundary があれば、今までどおり、その名前のバウンダリを出す", () => {
    expect(edge("actor:ユーザ->boundary:注記の画面")).toEqual([["ユーザは注記の画面で押す"], false])
    expect(edge("boundary:注記の画面->control:alternatives/Xの場合_システムは続ける")).toEqual([
      ["Xの場合"],
      false
    ])
    expect(warnings).toEqual([])
  })
})

describe("buildDiagram（Boundaries の鍵でたどれた、操作を受けるバウンダリ。SPEC 4.4 節）", () => {
  const usecase: UsecaseDef = {
    name: "signOut",
    typeName: "SignOutScenes",
    scenes: [
      scene("basics", "ユーザは押す"),
      scene("basics", "システムは終える", { next: ["システムはサインインを出す"] }),
      scene("goals", "システムはサインインを出す")
    ]
  }
  const facts: UsecaseFacts = {
    transitions: [{ from: "ユーザは押す", to: "システムは終える" }],
    triggers: [
      { scene: "ユーザは押す", boundary: "個人設定", screen: true, key: "Profile", order: 2 },
      { scene: "ユーザは押す", boundary: "サインイン", screen: true, key: "SignIn", order: 1 },
      { scene: "ユーザは押す", boundary: "サインイン", screen: true, key: "SignIn", order: 1 },
      // たどれずファイルの名前になった画面は、後ろに、名前の順で
      { scene: "ユーザは押す", boundary: "Zeta", screen: true },
      { scene: "ユーザは押す", boundary: "Alpha", screen: true }
    ],
    navigations: [{ goal: "システムはサインインを出す", boundary: "サインイン" }],
    entities: []
  }
  const { diagram } = buildDiagram(usecase, facts)

  it("記号の id は鍵を + でつなぎ、名前は Boundaries の名前を ` / ` でつなぐ。順は鍵の並び、たどれない画面は後ろ", () => {
    const id = "boundary:SignIn+Profile+Alpha+Zeta"
    const starters = diagram.nodes.filter((n) => n.id === id)
    expect(starters).toEqual([
      { id, kind: "boundary", label: "サインイン / 個人設定 / Alpha / Zeta" }
    ])
    expect(diagram.nodes.some((n) => n.id === "boundary:Profile")).toBe(false)
  })

  it("goals の行き先が同じ画面でも、記号は分けたまま（goals の側の id は、名前のまま）", () => {
    expect(diagram.nodes.some((n) => n.id === "boundary:サインイン")).toBe(true)
    expect(
      diagram.edges.some((e) => e.id === "actor:ユーザ->boundary:SignIn+Profile+Alpha+Zeta")
    ).toBe(true)
    expect(
      diagram.edges.some(
        (e) => e.id === "control:goals/システムはサインインを出す->boundary:サインイン"
      )
    ).toBe(true)
  })
})

describe("画面から呼ばれていない操作（SPEC 5.2 節）", () => {
  const usecase: UsecaseDef = {
    name: "join",
    typeName: "JoinScenes",
    scenes: [
      scene("basics", "ユーザは一覧を開く"),
      scene("basics", "システムは一覧を出す"),
      scene("basics", "ユーザは自分を加える"),
      scene("basics", "システムは加える")
    ]
  }
  const facts = {
    ...NO_FACTS,
    sourceRead: true,
    triggers: [{ scene: "ユーザは一覧を開く", boundary: "一覧", screen: true, key: "List" }]
  }
  const { diagram, warnings } = buildDiagram(usecase, facts)
  const UNCALLED = "boundary:呼び出し箇所なし@basics/ユーザは自分を加える"

  it("名前を「呼び出し箇所なし」とした、赤い（誤りの印の）バウンダリを置く", () => {
    expect(diagram.nodes.find((n) => n.id === UNCALLED)).toEqual({
      id: UNCALLED,
      kind: "boundary",
      label: "呼び出し箇所なし",
      error: true
    })
    expect(diagram.nodes.some((n) => n.id === "boundary:join")).toBe(false)
    // 誤りの印は、そのバウンダリだけ
    expect(diagram.nodes.filter((n) => n.error === true).map((n) => n.id)).toEqual([UNCALLED])
  })

  it("線は、ふつうの線（アクターから、操作の文つき。バウンダリから次のシーンへ。基本コースなら緑）", () => {
    const pick = (id: string) => diagram.edges.find((e) => e.id === id)
    expect(pick(`actor:ユーザ->${UNCALLED}`)).toEqual({
      id: `actor:ユーザ->${UNCALLED}`,
      from: "actor:ユーザ",
      to: UNCALLED,
      labels: ["ユーザは自分を加える"],
      basics: true,
      arrow: true
    })
    expect(pick(`${UNCALLED}->control:basics/システムは加える`)).toMatchObject({ basics: true })
  })

  it("前のシーンからは、並びの順の線を引かない", () => {
    expect(diagram.edges.some((e) => e.from === "control:basics/システムは一覧を出す")).toBe(false)
  })

  it("1 つずつの警告は出さない（実行の終わりの一覧に出る）", () => {
    expect(warnings).toEqual([])
  })

  it("--source が無いときは、今までどおり、ユースケースの名前のバウンダリ（誤りにしない）", () => {
    const { diagram: d, warnings: w } = buildDiagram(usecase, { ...facts, sourceRead: false })
    expect(d.nodes.some((n) => n.error === true)).toBe(false)
    expect(d.edges.some((e) => e.id === "actor:ユーザ->boundary:join")).toBe(true)
    expect(d.edges.some((e) => e.id === "boundary:join->control:basics/システムは加える")).toBe(
      true
    )
    expect(w).toEqual([])
  })
})
