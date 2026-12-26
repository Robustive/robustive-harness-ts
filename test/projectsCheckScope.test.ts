import { chmodSync, copyFileSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import {
  BEHAVIORS,
  CHOREOGRAPHIES,
  generate,
  MULTI,
  runAt,
  setupMono,
  setupMulti,
  setupSplit,
  TABLE,
  type Variant
} from "./projectsFixture.js"

/**
 * `check --project <名前>` の終わりの番号は、その側の検査だけで決める（docs/specifications/projects.md の 10.1 節）。表の行ごとに、
 * 番号に入る・入らないを確かめる。入らない理由は、終わりの [INFO] の 1 行で言うだけ。引数なしの check は、変わらない
 */

const JA: Variant = { imports: "alias", language: "ja" }

/** 番号に入れなかった理由の 1 行（種類は、決まった順） */
const notice = (kinds: string): string =>
  `[INFO]: problems outside this project do not fail it (${kinds}); run \`robustive check\` in the folder of robustive.config.ts\n`

/** 分けた形を作り、生成物と規約の写しを置く（どの見方も 0） */
function ready(): string {
  const d = setupSplit(JA)
  generate(d)
  expect(runAt(d, ["rules", "sync"]).code).toBe(0)
  return d
}

/** ファイルの文を、置き換える（置き換える所が無ければ、試験の誤り） */
function edit(path: string, from: string, to: string): void {
  const text = readFileSync(path, "utf8")
  expect(text, path).toContain(from)
  writeFileSync(path, text.replace(from, to))
}

/** 3 つの見方（引数なし、フロント、バックエンド）の結果 */
function views(d: string, extra: readonly string[] = []) {
  return {
    all: runAt(d, ["check", ...extra]),
    front: runAt(d, ["check", "--project", "frontend", ...extra]),
    back: runAt(d, ["check", "--project", "backend", ...extra])
  }
}

const FRONT_BEHAVIOR = (d: string): string =>
  join(d, "frontend", BEHAVIORS, "lending", "borrowBook.behavior.ts")
const BACK_BEHAVIOR = (d: string): string =>
  join(
    d,
    "backend",
    "implementation/src/main/java/example/library/implementation/behaviors/lending/BorrowBookBehavior.java"
  )

describe("check --project: 終わりの番号は、その側の検査だけ（projects.md の 10.1 節）", () => {
  it("どれも合っていれば、どの見方も 0。[INFO] の行は無い", () => {
    const d = ready()
    const v = views(d)
    expect([v.all.code, v.front.code, v.back.code]).toEqual([0, 0, 0])
    expect(v.front.out).not.toContain("[INFO]: problems outside")
    expect(v.back.out).not.toContain("[INFO]: problems outside")
  })

  it("読めない（フロントの tsconfig が無い）: どの見方も 1。バックエンドの見方も、理由の行を出す", () => {
    const d = ready()
    rmSync(join(d, "frontend", "tsconfig.json"))
    const v = views(d)
    expect([v.all.code, v.front.code, v.back.code]).toEqual([1, 1, 1])
    expect(v.back.err).toContain("[ERROR]: cannot read tsconfig")
  })

  it("読めない組（定義のファイルが読めない）: どの見方も 1。バックエンドの見方も、理由の行を出す", () => {
    const d = ready()
    const file = join(
      d,
      "usecase-contract",
      "src",
      "domain",
      "usecases",
      "lending",
      "borrowBook.ts"
    )
    chmodSync(file, 0)
    try {
      const v = views(d)
      expect([v.all.code, v.front.code, v.back.code]).toEqual([1, 1, 1])
      expect(v.back.err).toContain("borrowBook.ts: cannot read (")
    } finally {
      chmodSync(file, 0o644)
    }
  })

  it("定義の誤り（@next）: どの見方も 1。バックエンドの見方も、警告の行と誤りの行を出す", () => {
    const d = ready()
    edit(
      join(d, "usecase-contract", "src", "domain", "usecases", "lending", "borrowBook.ts"),
      "@next フロントエンドは貸し出しを表示する",
      "@next 無いシーン"
    )
    const v = views(d)
    expect([v.all.code, v.front.code, v.back.code]).toEqual([1, 1, 1])
    for (const r of [v.front, v.back]) {
      expect(r.err).toContain(
        "[ERROR]: the definitions have @next errors (1; see the warnings above)"
      )
      expect(r.err).toContain("無いシーン")
    }
  })

  it("次のシーンの食い違い（フロントで動くシーン）: フロントの見方は 1、バックエンドの見方は 0 と [INFO]", () => {
    const d = ready()
    edit(
      FRONT_BEHAVIOR(d),
      'scenario.basics.バックエンドは貸し出しを記録する({ bookId: "" })',
      "scenario.goals.フロントエンドは貸し出しを表示する({ loan: {} as never })"
    )
    const v = views(d)
    expect([v.all.code, v.front.code, v.back.code]).toEqual([1, 1, 0])
    expect(v.front.err).toContain("[ERROR]: borrowBook: basics/ユーザは本を借りる: ")
    expect(v.front.err).toContain("[ERROR]: the definitions and the code disagree on next scenes")
    expect(v.back.err).not.toContain("disagree")
    expect(v.back.out.endsWith(notice("the frontend frontend"))).toBe(true)
  })

  it("次のシーンの食い違い（バックエンドで動くシーン）: バックエンドの見方は 1（行つき）、フロントの見方は 0 と [INFO]", () => {
    const d = ready()
    edit(
      BACK_BEHAVIOR(d),
      "new BorrowBook.Goals.フロントエンドは貸し出しを表示する(loan)",
      "new BorrowBook.Goals.貸し出し中の場合_フロントエンドは予約の順番を表示する(null)"
    )
    const v = views(d)
    expect([v.all.code, v.front.code, v.back.code]).toEqual([1, 0, 1])
    expect(v.back.err).toContain("[ERROR]: borrowBook: basics/バックエンドは貸し出しを記録する: ")
    expect(v.back.err).toContain("[ERROR]: the definitions and the code disagree on next scenes")
    expect(v.front.err).not.toContain("disagree")
    expect(v.front.out.endsWith(notice("the backend"))).toBe(true)
  })

  it("登録の表: フロントの根の表はフロントの見方だけ 1。約束の根の表は、どちらの見方も 0 と [INFO]", () => {
    const d = ready()
    const table = join(d, "frontend", TABLE)
    const original = readFileSync(table, "utf8")
    writeFileSync(table, `${original}// x\n`)
    let v = views(d)
    expect([v.all.code, v.front.code, v.back.code]).toEqual([1, 1, 0])
    expect(v.front.err).toContain(`[ERROR]: frontend/${TABLE}: the registry table is out of date`)
    expect(v.back.out.endsWith(notice("the frontend frontend"))).toBe(true)
    writeFileSync(table, original)
    const requirements = join(
      d,
      "usecase-contract",
      "src",
      "domain",
      "usecases",
      "requirements.generated.ts"
    )
    writeFileSync(requirements, `${readFileSync(requirements, "utf8")}// x\n`)
    v = views(d)
    expect([v.all.code, v.front.code, v.back.code]).toEqual([1, 0, 0])
    expect(v.front.err).not.toContain("registry table")
    expect(v.front.out.endsWith(notice("the contract"))).toBe(true)
    expect(v.back.out.endsWith(notice("the contract"))).toBe(true)
  })

  it("Java の層が、約束の根の scenes.json と合わない（バックエンドが古い）: バックエンドの見方は 1、フロントの見方は 0 と [INFO]", () => {
    const d = ready()
    const r = join(d, "backend", "domain/src/generated/java/example/library/domain/usecases/R.java")
    writeFileSync(r, `${readFileSync(r, "utf8")}// x\n`)
    const v = views(d)
    expect([v.all.code, v.front.code, v.back.code]).toEqual([1, 0, 1])
    expect(v.back.err).toContain(
      "[ERROR]: the Java layer owned by the tool differs from the current definitions:"
    )
    expect(v.front.err).not.toContain("Java layer")
    expect(v.front.out.endsWith(notice("the backend"))).toBe(true)
  })

  it("中立の形そのものの古さは、どちらの見方も 0 と [INFO]。中立の形が無ければ、バックエンドの見方は 1（作れない）", () => {
    const d = ready()
    const contract = join(d, "usecase-contract", "scenes.json")
    const original = readFileSync(contract, "utf8")
    writeFileSync(contract, `${original}\n`)
    let v = views(d)
    expect([v.all.code, v.front.code, v.back.code]).toEqual([1, 0, 0])
    expect(v.back.out).toContain(
      "[ok]: usecase-contract/scenes.json, the Java layer owned by the tool, and the skeletons\n"
    )
    expect(v.back.out.endsWith(notice("the contract"))).toBe(true)
    expect(v.front.out.endsWith(notice("the contract"))).toBe(true)
    rmSync(contract)
    v = views(d)
    expect([v.all.code, v.front.code, v.back.code]).toEqual([1, 0, 1])
    expect(v.back.err).toContain("[ERROR]: usecase-contract/scenes.json: no neutral contract\n")
    expect(v.front.out.endsWith(notice("the contract"))).toBe(true)
  })

  it("中立の形を作る読みが、フロントのファイルを誤りと言う: フロントの見方は 1（その行）、バックエンドの見方は 0 と [INFO]", () => {
    const d = ready()
    const dir = join(d, "frontend", BEHAVIORS, "lending")
    copyFileSync(join(dir, "borrowBook.behavior.ts"), join(dir, "ghostBook.behavior.ts"))
    edit(join(dir, "ghostBook.behavior.ts"), "createBorrowBookBehavior", "createGhostBookBehavior")
    const v = views(d)
    expect(v.all.code).toBe(1)
    expect(v.front.code).toBe(1)
    expect(v.front.err).toContain(
      "[ERROR]: types that cannot be turned into Java, or name problems (1):\n"
    )
    expect(v.front.err).toContain("ghostBook.behavior.ts")
    expect(v.back.code).toBe(0)
    expect(v.back.out.endsWith(notice("the frontend frontend"))).toBe(true)
  })

  it("規約の写し: その側の根のものだけ 1。親の写しは、どちらの見方も 0 と [INFO]", () => {
    const cases: readonly [string, readonly [number, number, number], string, string][] = [
      ["frontend/.claude/rules/robustive-typescript.md", [1, 1, 0], "", "the frontend frontend"],
      ["backend/.claude/rules/robustive-java.md", [1, 0, 1], "the backend", ""],
      [".claude/rules/robustive-definitions.md", [1, 0, 0], "the parent", "the parent"]
    ]
    for (const [file, codes, frontInfo, backInfo] of cases) {
      const d = ready()
      writeFileSync(join(d, file), "x\n")
      const v = views(d)
      expect([v.all.code, v.front.code, v.back.code], file).toEqual(codes)
      const own = codes[1] === 1 ? v.front : v.back
      if (codes[1] === 1 || codes[2] === 1) {
        expect(own.err, file).toContain(`[ERROR]: ${file}: the rules copy differs`)
      }
      if (frontInfo !== "") expect(v.front.out.endsWith(notice(frontInfo)), file).toBe(true)
      else expect(v.front.out, file).not.toContain("[INFO]: problems outside")
      if (backInfo !== "") expect(v.back.out.endsWith(notice(backInfo)), file).toBe(true)
      else expect(v.back.out, file).not.toContain("[INFO]: problems outside")
      expect(v.front.err, file).not.toContain(codes[1] === 1 ? "backend/.claude" : file)
    }
  })

  it("新しい読めなかった式: 式のあるファイルの根の見方だけ 1（[regressed] の行）。ほかの見方は 0 と [INFO]", () => {
    const d = ready()
    const path = FRONT_BEHAVIOR(d)
    writeFileSync(
      path,
      `${readFileSync(path, "utf8")}
export function unusedHelper(scenario: Scenario<BorrowBookScenes>) {
  return scenario.just(scenario.goals.フロントエンドは貸し出しを表示する({ loan: {} as never }))
}
`
    )
    const v = views(d)
    expect([v.all.code, v.front.code, v.back.code]).toEqual([1, 1, 0])
    expect(v.front.out).toContain(
      "[regressed]: unread scene expression: goals/フロントエンドは貸し出しを表示する"
    )
    expect(v.back.out).not.toContain("[regressed]")
    expect(v.back.out.endsWith(notice("the frontend frontend"))).toBe(true)
  })

  it("図の違い（重なり）: どの見方も 0 と [INFO]（重なりの行は出さない）。引数なしは 1", () => {
    const d = ready()
    const svg = join(d, "usecase-contract", "diagrams", "lending", "borrowBook.robustive.svg")
    const original = readFileSync(svg, "utf8")
    const at = /"id":"(actor:[^"]+)","kind":"actor","at":\[\d+,\d+\]/.exec(original)
    const boundary = /"id":"boundary:[^"]+","kind":"boundary","at":\[(\d+),(\d+)\]/.exec(original)
    expect(at).not.toBeNull()
    expect(boundary).not.toBeNull()
    writeFileSync(
      svg,
      original.replace(
        at?.[0] ?? "",
        `"id":"${at?.[1] ?? ""}","kind":"actor","at":[${boundary?.[1] ?? 0},${boundary?.[2] ?? 0}]`
      )
    )
    const v = views(d)
    expect([v.all.code, v.front.code, v.back.code]).toEqual([1, 0, 0])
    expect(v.all.err).toContain("overlaps")
    expect(v.front.err).not.toContain("overlaps")
    expect(v.back.err).toBe("")
    expect(v.front.out.endsWith(notice("the diagrams"))).toBe(true)
    expect(v.back.out.endsWith(notice("the diagrams"))).toBe(true)
  })

  it("--strict: [pending] は、その側の根の下の数だけ（バックエンドの見方でも、誤りの行を出す）。図の違いは、番号に入れない", () => {
    const d = ready()
    const v = views(d, ["--strict"])
    expect([v.all.code, v.front.code, v.back.code]).toEqual([1, 1, 1])
    expect(v.front.err).toContain(
      '[ERROR]: --strict: "not written yet" marks (NotImplementedYet) remain (5)\n'
    )
    expect(v.back.err).toBe(
      '[ERROR]: --strict: "not written yet" marks (NotImplementedYet) remain (1)\n' +
        "[HINT]: write the parts not written yet, and remove the throws of the marks\n"
    )
    expect(v.back.out).not.toContain("[INFO]: problems outside")
    // バックエンドの印を埋め、図を 1 つ消す（no diagram yet。目次も違う）: バックエンドの見方は 0 と [INFO]
    const returnBook = join(
      d,
      "backend",
      "implementation/src/main/java/example/library/implementation/behaviors/lending/ReturnBookBehavior.java"
    )
    writeFileSync(
      returnBook,
      readFileSync(returnBook, "utf8").replace(
        /throw new NotImplementedYet\("[^"]*"\);/g,
        'throw new IllegalStateException("x");'
      )
    )
    rmSync(join(d, "usecase-contract", "diagrams", "lending", "borrowBook.robustive.svg"))
    const after = views(d, ["--strict"])
    expect(after.all.code).toBe(1)
    expect(after.all.err).toContain("some results are not unchanged")
    expect(after.back.code).toBe(0)
    expect(after.back.err).toBe("")
    expect(after.back.out.endsWith(notice("the diagrams"))).toBe(true)
    expect(after.front.code).toBe(1)
    expect(after.front.err).not.toContain("some results are not unchanged")
    expect(after.front.out.endsWith(notice("the diagrams"))).toBe(true)
    // --strict なしなら、deviated は、どの見方も落とさない（[INFO] も無い）
    const plain = views(d)
    expect([plain.all.code, plain.front.code, plain.back.code]).toEqual([0, 0, 0])
    expect(plain.back.out).not.toContain("[INFO]: problems outside")
    // --project の見方では、update を案内しない（図を作り直すのは、親のコーディネーター）。引数なしは、今までどおり
    const hint = '[INFO]: Run "robustive update" with the same arguments to regenerate the diagrams'
    expect(plain.all.out).toContain(hint)
    expect(plain.front.out).not.toContain(hint)
    expect(plain.back.out).not.toContain(hint)
  })

  it("[INFO] の種類は、決まった順（the contract, the diagrams, the backend, the frontend <名前>, the parent）", () => {
    const d = ready()
    const contract = join(d, "usecase-contract", "scenes.json")
    writeFileSync(contract, `${readFileSync(contract, "utf8")}\n`)
    writeFileSync(join(d, ".claude/rules/robustive-definitions.md"), "x\n")
    writeFileSync(join(d, "frontend/.claude/rules/robustive-typescript.md"), "x\n")
    rmSync(join(d, "usecase-contract", "diagrams", "lending", "borrowBook.robustive.svg"))
    const back = runAt(d, ["check", "--project", "backend", "--strict"])
    expect(
      back.out.endsWith(notice("the contract, the diagrams, the frontend frontend, the parent"))
    ).toBe(true)
    expect(
      back.out.split("\n").filter((l) => l.startsWith("[INFO]: problems outside")).length
    ).toBe(1)
  })

  it("相手の側が古い: フロントが古い（表と、フロントのシーンの食い違い）→ バックエンドの見方は 0。バックエンドが古い → フロントの見方は 0", () => {
    const d = ready()
    writeFileSync(
      join(d, "frontend", TABLE),
      `${readFileSync(join(d, "frontend", TABLE), "utf8")}// x\n`
    )
    edit(
      FRONT_BEHAVIOR(d),
      'scenario.basics.バックエンドは貸し出しを記録する({ bookId: "" })',
      "scenario.goals.フロントエンドは貸し出しを表示する({ loan: {} as never })"
    )
    let v = views(d)
    expect([v.all.code, v.front.code, v.back.code]).toEqual([1, 1, 0])
    const e = ready()
    edit(
      BACK_BEHAVIOR(e),
      "new BorrowBook.Goals.フロントエンドは貸し出しを表示する(loan)",
      "new BorrowBook.Goals.貸し出し中の場合_フロントエンドは予約の順番を表示する(null)"
    )
    const r = join(e, "backend", "domain/src/generated/java/example/library/domain/usecases/R.java")
    writeFileSync(r, `${readFileSync(r, "utf8")}// x\n`)
    v = views(e)
    expect([v.all.code, v.front.code, v.back.code]).toEqual([1, 0, 1])
    expect(v.front.out.endsWith(notice("the backend"))).toBe(true)
  })

  it("フロントが 2 つ以上: ほかのフロントの根のもの（表）は、番号に入れない", () => {
    const d = setupMulti()
    generate(d)
    const table = join(d, MULTI.staff, TABLE)
    writeFileSync(table, `${readFileSync(table, "utf8")}// x\n`)
    expect(runAt(d, ["check"]).code).toBe(1)
    const member = runAt(d, ["check", "--project", MULTI.member])
    expect(member.code).toBe(0)
    expect(member.out.endsWith(notice(`the frontend ${MULTI.staff}`))).toBe(true)
    const staff = runAt(d, ["check", "--project", MULTI.staff])
    expect(staff.code).toBe(1)
    expect(staff.err).toContain(
      `[ERROR]: ${MULTI.staff}/${TABLE}: the registry table is out of date`
    )
    expect(runAt(d, ["check", "--project", "backend"]).code).toBe(0)
  })

  it("フロントが 2 つ以上: --strict の数は、ファイルと印ごとに 1 度だけ（Java の印を、流れの数だけ重ねない）", () => {
    const d = setupMulti()
    generate(d)
    // 両方のフロントが始める、借りる（borrowBook）の Java の振る舞いに、印を 1 つ置く
    edit(
      join(
        d,
        MULTI.backend,
        "implementation/src/main/java/example/library/implementation/behaviors/lending/BorrowBookBehavior.java"
      ),
      "return reserved(deps.loans().reserve(bookId, member.memberId()));",
      'throw new NotImplementedYet("lending.borrowBook.alternatives.貸し出し中の場合_バックエンドは予約を受け付ける");'
    )
    /** [pending] の行（道と行の組。同じ印は 1 つ） */
    const marksOf = (out: string): Set<string> =>
      new Set(
        out
          .split("\n")
          .filter((l) => l.includes("[pending]: "))
          .map((l) => l.replace(/^.*\[pending\]: /, ""))
      )
    const remain = (err: string): number =>
      Number(/marks \(NotImplementedYet\) remain \((\d+)\)/.exec(err)?.[1] ?? "-1")
    const back = runAt(d, ["check", "--project", "backend", "--strict"])
    const count = Number(/\[pending\] (\d+)\n/.exec(back.out)?.[1] ?? "-1")
    expect(count).toBeGreaterThan(0)
    expect(remain(back.err)).toBe(count)
    // 引数なし: 2 つのフロントの流れに、同じ Java の印が出ても、数は、重ならない印の数
    const all = runAt(d, ["check", "--strict"])
    const listed = marksOf(all.out)
    expect(listed.size).toBeGreaterThan(count)
    expect(remain(all.err)).toBe(listed.size)
  })

  it("フロントが 2 つ以上: フロントの見方の、choreography のファイル（ほかのフロントの根）を消しても、0", () => {
    const d = setupMulti()
    generate(d)
    rmSync(join(d, MULTI.staff, CHOREOGRAPHIES, "lending", "borrowBook.choreography.ts"))
    const member = runAt(d, ["check", "--project", MULTI.member])
    expect(member.code).toBe(0)
  })

  it("種別を並べたフロント: 始められるユースケースの choreography が無ければ、引数なしとそのフロントの見方は 1。ほかの見方は 0（projects.md の 6 節）", () => {
    const d = setupMulti()
    generate(d)
    // 司書のフロントも借りる（borrowBook）を始められる。そのファイルを消し、表は、1 つの定義の scaffold で作り直す（表を新しく）
    rmSync(join(d, MULTI.staff, CHOREOGRAPHIES, "lending", "borrowBook.choreography.ts"))
    const s = runAt(d, [
      "scaffold",
      join(MULTI.contract, "src", "domain", "usecases", "catalog", "searchBooks.ts")
    ])
    expect(s.code).toBe(0)
    const line = `[ERROR]: ${MULTI.staff}/${CHOREOGRAPHIES}/lending/borrowBook.choreography.ts: the frontend choreography of lending.borrowBook is missing (robustive scaffold generates it)\n`
    const all = runAt(d, ["check"])
    expect(all.code).toBe(1)
    expect(all.err).toContain(line)
    expect(all.err).not.toContain("the registry table is out of date")
    const staff = runAt(d, ["check", "--project", MULTI.staff])
    expect(staff.code).toBe(1)
    expect(staff.err).toContain(line)
    const member = runAt(d, ["check", "--project", MULTI.member])
    expect(member.code).toBe(0)
    expect(member.err).not.toContain("is missing")
    expect(member.out.endsWith(notice(`the frontend ${MULTI.staff}`))).toBe(true)
    const back = runAt(d, ["check", "--project", MULTI.backend])
    expect(back.code).toBe(0)
    expect(back.err).not.toContain("is missing")
  })

  it("種別を言わないフロント（文字 1 つ）と、projects を書かない形では、choreography が無くても、その行は出ない", () => {
    const split = ready()
    rmSync(join(split, "frontend", CHOREOGRAPHIES, "lending", "borrowBook.choreography.ts"))
    expect(runAt(split, ["check"]).err).not.toContain("is missing")
    const mono = setupMono(JA)
    generate(mono)
    rmSync(join(mono, CHOREOGRAPHIES, "lending", "borrowBook.choreography.ts"))
    expect(runAt(mono, ["check"]).err).not.toContain("is missing")
  })
})
