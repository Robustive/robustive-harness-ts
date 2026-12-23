import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync
} from "node:fs"
import { tmpdir } from "node:os"
import { join, relative, sep } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { run, type Io } from "../src/command.js"
import { linkTool, ROOT } from "./helpers.js"

/**
 * バックエンドが Java のとき、visualize／update／check が、Java の振る舞いを読み、TypeScript の線と足し合わせる
 * （SPEC 4.11 節）。見本のアプリ（examples/app-java）を、作業用のフォルダに写して流す
 */

const EXAMPLE = join(ROOT, "examples", "app-java")
const MAIN = "java/implementation/src/main/java/example/library/implementation/behaviors"
const BEHAVIORS = "src/implementation/shared/behaviors"

const dir = mkdtempSync(join(tmpdir(), "robustive-java-code-"))
afterAll(() => rmSync(dir, { recursive: true, force: true }))
let count = 0

/** 見本を写す（diagrams を写すかは、選ぶ） */
function setup(withDiagrams = false): string {
  const d = join(dir, `case${++count}`)
  cpSync(EXAMPLE, d, {
    recursive: true,
    filter: (src) => withDiagrams || !relative(EXAMPLE, src).startsWith("diagrams")
  })
  linkTool(d)
  return d
}

function ioOf(cwd: string) {
  const stdout: string[] = []
  const stderr: string[] = []
  const io: Io = {
    stdout: (t) => stdout.push(t),
    stderr: (t) => stderr.push(t),
    now: () => "2026-12-15 00:00 +09:00",
    git: () => null,
    cwd: () => cwd
  }
  return { io, out: () => stdout.join(""), err: () => stderr.join("") }
}

function edit(path: string, from: string, to: string): void {
  const text = readFileSync(path, "utf8")
  if (!text.includes(from)) throw new Error(`置き換える所が無い: ${from}`)
  writeFileSync(path, text.replace(from, to))
}

/** 図の線の id（データの行から） */
function edgesOf(svg: string): string[] {
  return [...svg.matchAll(/^\{"id":"([^"]*)","kind":"edge"/gm)].map((m) => m[1] as string)
}

/** diagrams の下の、全部のファイル（道 → 中身） */
function filesOf(root: string, sub = ""): Map<string, string> {
  const out = new Map<string, string>()
  if (!existsSync(join(root, sub))) return out
  for (const e of readdirSync(join(root, sub), { withFileTypes: true })) {
    const rel = sub === "" ? e.name : `${sub}/${e.name}`
    if (e.isDirectory()) for (const [k, v] of filesOf(root, rel)) out.set(k, v)
    else out.set(rel, readFileSync(join(root, rel), "utf8"))
  }
  return out
}

const RECORD_TO_SHOW =
  "control:basics/バックエンドは貸し出しを記録する-&gt;control:goals/フロントエンドは貸し出しを表示する"

/** 見本の定義から、記録する → 表示する の @next を消す（その線を、コードだけから来るものにする） */
function withoutRecordToShowNext(d: string): void {
  edit(
    join(d, "src/domain/usecases/lending/borrowBook.ts"),
    "     * @next フロントエンドは貸し出しを表示する\n",
    ""
  )
}

describe("TypeScript の線と、Java の線を、足し合わせる（SPEC 4.11 節）", () => {
  it("TypeScript から読んだ線（フロントのシーン）と、Java から読んだ線（バックエンドのシーン）が、1 つの図に入る", () => {
    const d = setup()
    withoutRecordToShowNext(d)
    expect(run(["visualize"], ioOf(d).io)).toBe(0)
    const svg = readFileSync(join(d, "diagrams/lending/borrowBook.robustive.svg"), "utf8")
    const edges = edgesOf(svg)
    // TypeScript の behavior の `[B.ユーザは本を借りる]` が作る線は、画面が無いので、呼び出し箇所なしのバウンダリを通る
    expect(edges.some((e) => e.endsWith("control:basics/バックエンドは貸し出しを記録する"))).toBe(
      true
    )
    expect(edges).toContain(RECORD_TO_SHOW)
  })

  it("同じ線を、TypeScript と Java の両方が読んでも、線は 1 本", () => {
    const d = setup()
    withoutRecordToShowNext(d)
    // TypeScript の behavior にも、同じ線（記録する → 表示する）を書く
    edit(
      join(d, BEHAVIORS, "lending/borrowBook.behavior.ts"),
      "    [B.バックエンドは貸し出しを記録する]: onBackend,",
      `    [B.バックエンドは貸し出しを記録する]: () =>
      scenario.just(
        scenario.goals.フロントエンドは貸し出しを表示する({
          loan: { bookId: "", memberId: "", dueDate: "" }
        })
      ),`
    )
    expect(run(["visualize"], ioOf(d).io)).toBe(0)
    const both = readFileSync(join(d, "diagrams/lending/borrowBook.robustive.svg"), "utf8")
    expect(edgesOf(both).filter((e) => e === RECORD_TO_SHOW)).toHaveLength(1)
    // Java の側を消しても、線は残る（TypeScript から読む）
    const e = setup()
    withoutRecordToShowNext(e)
    edit(
      join(e, BEHAVIORS, "lending/borrowBook.behavior.ts"),
      "    [B.バックエンドは貸し出しを記録する]: onBackend,",
      `    [B.バックエンドは貸し出しを記録する]: () =>
      scenario.just(
        scenario.goals.フロントエンドは貸し出しを表示する({
          loan: { bookId: "", memberId: "", dueDate: "" }
        })
      ),`
    )
    rmSync(join(e, "java"), { recursive: true })
    expect(run(["visualize"], ioOf(e).io)).toBe(0)
    const tsOnly = readFileSync(join(e, "diagrams/lending/borrowBook.robustive.svg"), "utf8")
    expect(edgesOf(tsOnly)).toContain(RECORD_TO_SHOW)
  })

  it('code.backend が "typescript"（既定）なら、Java を読まない（Java のフォルダがあっても、無くても、同じ図）', () => {
    const asTypescript = (d: string): void =>
      edit(
        join(d, "robustive.config.ts"),
        `  code: {
    backend: "java",
    java: { basePackage: "example.library" }
  }`,
        `  code: { backend: "typescript" }`
      )
    const a = setup()
    withoutRecordToShowNext(a)
    asTypescript(a)
    const b = setup()
    withoutRecordToShowNext(b)
    asTypescript(b)
    rmSync(join(b, "java"), { recursive: true })
    // Java の、読めない書き方も、言わない
    writeFileSync(
      join(a, MAIN, "lending/LoanReplies.java"),
      "class LoanReplies { Object x() { return new BorrowBook.Goals.フロントエンドは貸し出しを表示する(null); } }\n"
    )
    const ra = ioOf(a)
    const rb = ioOf(b)
    expect(run(["visualize"], ra.io)).toBe(0)
    expect(run(["visualize"], rb.io)).toBe(0)
    expect(ra.err()).toBe(rb.err())
    expect(ra.err()).not.toContain("unread scene expressions")
    const fa = filesOf(join(a, "diagrams"))
    const fb = filesOf(join(b, "diagrams"))
    expect([...fa.keys()]).toEqual([...fb.keys()])
    for (const [path, text] of fa) expect(text, path).toBe(fb.get(path))
    expect(edgesOf(fa.get("lending/borrowBook.robustive.svg") ?? "")).not.toContain(RECORD_TO_SHOW)
  })

  it("同じ入力からは、別のフォルダでも、1 バイトも違わない（図と目次）", () => {
    const a = setup()
    const b = setup()
    expect(run(["visualize"], ioOf(a).io)).toBe(0)
    expect(run(["visualize"], ioOf(b).io)).toBe(0)
    expect(filesOf(join(a, "diagrams"))).toEqual(filesOf(join(b, "diagrams")))
  })
})

describe("Java の、読めなかった式（SPEC 4.11 節、4.8 節）", () => {
  it("一覧に出し（直し方つき）、目次の基準に入る。check は、基準に無いものを regressed と言って 1", () => {
    const d = setup(true)
    // 見本の図と目次が基準。まず、合っていることを確かめる（Java の生成物も合っている）
    expect(run(["check"], ioOf(d).io)).toBe(0)
    // 振る舞いのクラスの外で、シーンを作る
    mkdirSync(join(d, MAIN, "lending"), { recursive: true })
    writeFileSync(
      join(d, MAIN, "lending/LoanReplies.java"),
      `package example.library.implementation.behaviors.lending;

import example.library.domain.usecases.lending.BorrowBookUsecase.BorrowBook;

/** 共通の手伝い（決まりに反して、シーンを作る） */
final class LoanReplies {
  static BorrowBook shown(example.library.domain.models.Loan loan) {
    return new BorrowBook.Goals.フロントエンドは貸し出しを表示する(loan);
  }
}
`
    )
    const r = ioOf(d)
    expect(run(["check"], r.io)).toBe(1)
    expect(r.out()).toContain(
      `[regressed]: unread scene expression: goals/フロントエンドは貸し出しを表示する — ${relative(
        process.cwd(),
        join(d, MAIN, "lending/LoanReplies.java")
      )
        .split(sep)
        .join("/")} (outside the behavior class)`
    )
    expect(r.err()).toContain(
      `unread scene expressions (1):\n  ${relative(process.cwd(), join(d, MAIN, "lending/LoanReplies.java"))}:8: borrowBook: goals/フロントエンドは貸し出しを表示する — outside the behavior class (BorrowBookBehavior)\n    [HINT]: move it into a scene method in a field of BorrowBookBehavior (scenes, for example), or into a BorrowBookBehavior method called from one\n`
    )
    // update --accept-regressed で、基準（目次）に入れれば、check は 0。目次の道は、リンク
    expect(run(["update", "--accept-regressed"], ioOf(d).io)).toBe(0)
    const JAVA_PATH =
      "../../java/implementation/src/main/java/example/library/implementation/behaviors/lending/LoanReplies.java"
    expect(readFileSync(join(d, "diagrams/lending/README.md"), "utf8")).toContain(
      `goals/フロントエンドは貸し出しを表示する — [${JAVA_PATH}](${JAVA_PATH})（振る舞いのクラスの外）\n`
    )
    expect(run(["check"], ioOf(d).io)).toBe(0)
    // 直せば、resolved
    rmSync(join(d, MAIN, "lending/LoanReplies.java"))
    const fixed = ioOf(d)
    expect(run(["check"], fixed.io)).toBe(0)
    expect(fixed.out()).toContain("[resolved]: unread scene expression: ")
  })

  it("environments の exclude で外したユースケースの振る舞いが、同じ名前のシーンを作っても、その environment のほかのユースケースの、読めなかった式にしない", () => {
    const d = setup()
    // borrowBook と同じ名前のシーンを持つ、borrowBookOnMobile（定義と、Java の振る舞い）
    const DOMAIN = "src/domain/usecases/lending"
    writeFileSync(
      join(d, DOMAIN, "borrowBookOnMobile.ts"),
      readFileSync(join(d, DOMAIN, "borrowBook.ts"), "utf8").replaceAll(
        "BorrowBook",
        "BorrowBookOnMobile"
      )
    )
    writeFileSync(
      join(d, MAIN, "lending/BorrowBookOnMobileBehavior.java"),
      readFileSync(join(d, MAIN, "lending/BorrowBookBehavior.java"), "utf8").replaceAll(
        "BorrowBook",
        "BorrowBookOnMobile"
      )
    )
    // web は borrowBookOnMobile を外し、mobile は borrowBook を外す
    edit(
      join(d, "robustive.config.ts"),
      `  code: {`,
      `  environments: {
    web: { exclude: ["lending/borrowBookOnMobile"] },
    mobile: { exclude: ["lending/borrowBook"] }
  },
  code: {`
    )
    expect(run(["scaffold"], ioOf(d).io)).toBe(0)
    const u = ioOf(d)
    expect(run(["update"], u.io)).toBe(0)
    expect(u.err()).not.toContain("unread scene expressions")
    const r = ioOf(d)
    expect(run(["check"], r.io)).toBe(0)
    expect(r.err()).not.toContain("unread scene expressions")
    expect(r.out()).not.toContain("unread scene expression")
    // それぞれの environment の図に、Java の線（記録する → 表示する）が入る
    for (const env of ["web/lending/borrowBook", "mobile/lending/borrowBookOnMobile"]) {
      const svg = readFileSync(join(d, `diagrams/${env}.robustive.svg`), "utf8")
      expect(edgesOf(svg), env).toContain(RECORD_TO_SHOW)
    }
    // 外したユースケースの振る舞いの中の、名前を付けずに作る式（new Goals.<シーン>(）も、web は読まない。言うのは、mobile
    edit(
      join(d, MAIN, "lending/BorrowBookOnMobileBehavior.java"),
      "return just(new BorrowBookOnMobile.Goals.フロントエンドは貸し出しを表示する(loan));",
      "return just(new Goals.フロントエンドは貸し出しを表示する(loan));"
    )
    const web = ioOf(d)
    expect(run(["check", "--env", "web"], web.io)).toBe(0)
    expect(web.err()).not.toContain("without the use case and course names")
    expect(web.err()).not.toContain("unread scene expressions")
    const mobile = ioOf(d)
    run(["check", "--env", "mobile"], mobile.io)
    expect(mobile.err()).toContain(
      "borrowBookOnMobile: goals/フロントエンドは貸し出しを表示する — the scene is made without the use case and course names"
    )
  })

  it("名前を付けずに作るシーン（コースの型だけ）の直し方は、ユースケースとコースの名前を付けること", () => {
    const d = setup()
    edit(
      join(d, MAIN, "lending/RemindOverdueLoansBehavior.java"),
      "return just(new RemindOverdueLoans.Goals.バックエンドは送った督促の数を返す(sent));",
      "return just(new Goals.バックエンドは送った督促の数を返す(sent));"
    )
    const r = ioOf(d)
    expect(run(["visualize"], r.io)).toBe(0)
    expect(r.err()).toContain(
      "remindOverdueLoans: goals/バックエンドは送った督促の数を返す — the scene is made without the use case and course names (not written as new RemindOverdueLoans.<course>.<scene>(…))\n    [HINT]: make it with the use case and course names: new RemindOverdueLoans.Goals.バックエンドは送った督促の数を返す(…)\n"
    )
  })
})

describe("Java の振る舞いの線も、定義の次のシーンと比べる（SPEC 4.7 節、4.11 節）", () => {
  it("定義に合えば言わない。Java が定義と違う所へ進めば、2 種類を言って 1", () => {
    const d = setup(true)
    // 見本の定義の @next は、Java の分岐と合っている
    const ok = ioOf(d)
    expect(run(["check"], ok.io)).toBe(0)
    expect(ok.err()).not.toContain("next scene")
    // Java の振る舞いを、定義と違う所へ進める
    edit(
      join(d, MAIN, "lending/RemindOverdueLoansBehavior.java"),
      "return just(new RemindOverdueLoans.Goals.バックエンドは送った督促の数を返す(sent));",
      'return just(new RemindOverdueLoans.Goals.延滞が無い場合_バックエンドは確かめた日を返す(""));'
    )
    const r = ioOf(d)
    expect(run(["check"], r.io)).toBe(1)
    expect(r.err()).toContain(
      '[ERROR]: remindOverdueLoans: basics/バックエンドは督促を送る: the code does not go to the next scene "バックエンドは送った督促の数を返す" in the definition\n' +
        '[ERROR]: remindOverdueLoans: basics/バックエンドは督促を送る: the code goes to the next scene "延滞が無い場合_バックエンドは確かめた日を返す", which is not in the definition (write @next in the definition, or fix the code)\n'
    )
  })
})
