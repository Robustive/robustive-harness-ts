import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { generateDiagrams, withoutStamps, type DiagramFile } from "../src/core/index.js"
import { run } from "../src/command.js"
import { DIAGRAMS_DIR, SCENES_DIR, exampleFiles, exampleUsecases, linkTool } from "./helpers.js"

const expectedFiles = readdirSync(DIAGRAMS_DIR)
  .filter((f) => f.endsWith(".robustive.svg"))
  .sort()

/** 見本のユースケースの図（分けた図を含む） */
const exampleDiagrams = (): DiagramFile[] =>
  exampleUsecases().flatMap((u) => generateDiagrams(u).files)

describe("見本の図（文の見本と、1 バイトも違わない）", () => {
  it("見本のユースケースから作る図と、図のファイルが、1 対 1", () => {
    expect(
      exampleDiagrams()
        .map((f) => f.fileName)
        .sort()
    ).toEqual(expectedFiles)
  })

  for (const { fileName, svg, start } of exampleDiagrams()) {
    const usecase = { name: fileName.slice(0, fileName.indexOf(".")) }
    it(`${fileName}: 作り直した結果が、examples/diagrams と同じ`, () => {
      expect(svg).toBe(readFileSync(join(DIAGRAMS_DIR, fileName), "utf8"))
    })

    it(`${fileName}: データは 1 要素 1 行、id の順。絵も id の順`, () => {
      const meta = /<metadata id="robustive-d">\n([\s\S]*?)\n {2}<\/metadata>/.exec(svg)
      expect(meta).not.toBeNull()
      const rows = meta![1]!.split("\n").map((l) => JSON.parse(l) as Record<string, unknown>)
      expect(rows[0]).toEqual({
        format: 1,
        usecase: usecase.name,
        ...(start === null ? {} : { start }),
        cell: expect.any(Array),
        size: expect.any(Array)
      })
      const ids = rows.slice(1).map((r) => r.id as string)
      expect([...ids].sort()).toEqual(ids)
      // 名前の側は、下（既定）でないときだけ持つ（SPEC 6.6 節）
      for (const row of rows.slice(1)) {
        if ("name" in row) expect(["above", "left", "right"]).toContain(row.name)
      }
      const drawn = [...svg.matchAll(/^ {2}<g data-id="([^"]*)" data-kind="(\w+)"/gm)]
      const edges = drawn.filter((m) => m[2] === "edge").map((m) => m[1]!)
      const nodes = drawn.filter((m) => m[2] !== "edge").map((m) => m[1]!)
      // 線の文字の行（kind: "label"）は、文字のある線の絵の中に描く
      const labels = rows.slice(1).filter((r) => r.kind === "label")
      const edgeRows = rows.slice(1).filter((r) => r.kind === "edge")
      expect(nodes).toEqual(
        rows
          .slice(1)
          .filter((r) => r.kind !== "label" && r.kind !== "edge")
          .map((r) => r.id as string)
      )
      // 線の行は、エンティティへの線を除く、全部の線（元と先を持つ。SPEC 9.1 節）
      const entities = new Set(nodes.filter((id) => id.startsWith("entity:")))
      expect(edgeRows.map((r) => r.id)).toEqual(
        edges.filter((id) => ![...entities].some((e) => id.endsWith(`-&gt;${e}`)))
      )
      for (const row of edgeRows)
        expect(row.id).toBe(`${row.from as string}-&gt;${row.to as string}`)
      for (const row of labels) expect(edges).toContain((row.id as string).slice("label:".length))
      expect([...edges].sort()).toEqual(edges)
      // 絵は、記号ごと、線ごとに 1 行
      expect(drawn.length).toBe(svg.split("\n").filter((l) => l.startsWith("  <g ")).length)
      // 環境で変わる値（絶対パス）を入れない
      expect(svg).not.toContain(SCENES_DIR)
    })
  }
})

describe("見本のエンティティ（共有と分割の両方が出る）", () => {
  const rows = exampleDiagrams().flatMap(({ svg }) => {
    return [...svg.matchAll(/^(\{"id":"entity:.*)$/gm)].map(
      (m) => JSON.parse(m[1]!) as { id: string; for: string[] }
    )
  })

  it("エンティティの行は、共有するコントロールの一覧（for）を、符号の順で持つ", () => {
    expect(rows.length).toBeGreaterThan(0)
    for (const row of rows) {
      expect(row.for.length).toBeGreaterThan(0)
      expect([...row.for].sort()).toEqual(row.for)
      // id は、組の初めのコントロール
      const first = row.id.slice(row.id.indexOf("@") + 1)
      expect(row.for).toContain(`control:${first}`)
    }
  })

  it("2 つのコントロールが共有する記号と、同じ名前で分けた記号の、両方がある", () => {
    expect(rows.some((r) => r.for.length >= 2)).toBe(true)
    const names = rows.map((r) => `${r.id.slice(0, r.id.indexOf("@"))}`)
    expect(names.some((n, i) => names.indexOf(n) !== i)).toBe(true)
  })
})

describe("visualize と update のコマンド", () => {
  const out = mkdtempSync(join(tmpdir(), "robustive-"))
  afterAll(() => rmSync(out, { recursive: true, force: true }))

  it("見本から作った図が、examples/diagrams と 1 バイトも違わない", () => {
    const stdout: string[] = []
    const stderr: string[] = []
    const code = run(
      ["visualize", ...exampleFiles().map((f) => join(SCENES_DIR, f)), "--out", out],
      {
        stdout: (t) => stdout.push(t),
        stderr: (t) => stderr.push(t)
      }
    )
    expect(code).toBe(0)
    expect(readdirSync(out).sort()).toEqual(["README.md", ...expectedFiles])
    for (const f of expectedFiles) {
      expect(readFileSync(join(out, f))).toEqual(readFileSync(join(DIAGRAMS_DIR, f)))
    }
    // 目次は、図の行の、作成、ブランチ、コミットの欄を除いて比べる（SPEC 5.3 節。その欄は、作り直した図で変わる）
    const toc = (dir: string) => withoutStamps(readFileSync(join(dir, "README.md"), "utf8"))
    expect(readFileSync(join(out, "README.md"), "utf8")).toContain(
      "| 図 | 誤り | 作成 | ブランチ | コミット |"
    )
    expect(toc(out)).toBe(toc(DIAGRAMS_DIR))
    // どの @next の行き先でもない代替コースは、実行の終わりの一覧に出す（SPEC 5.2 節）。`サービス` は、既定の一覧のアクター
    // なので、一覧に無い主語の警告は出ない。goals の主語は、システムの側なので、goals の主語の警告も出ない
    // （SPEC 4.10 節）
    expect(stderr.join("")).toBe(
      "scenes with no incoming edge (1):\n  placeOrder: alternatives/システムは注文の控えを送り直す — placeOrder.robustive.svg\n"
    )
  })

  it("update で流し直すと（今の図の位置を引き継いで）、1 バイトも変わらない。check は 0（SPEC 6.3 節、8 節）", () => {
    const args = [...exampleFiles().map((f) => join(SCENES_DIR, f)), "--out", out]
    const quiet = { stdout: () => undefined, stderr: () => undefined }
    expect(run(["update", ...args], quiet)).toBe(0)
    for (const f of expectedFiles) {
      expect(readFileSync(join(out, f))).toEqual(readFileSync(join(DIAGRAMS_DIR, f)))
    }
    expect(run(["check", ...args], quiet)).toBe(0)
  })

  it("check も、終わりに、赤くしたものの一覧を出す（終了の値は 0 のまま）", () => {
    const args = [...exampleFiles().map((f) => join(SCENES_DIR, f)), "--out", out]
    const stderr: string[] = []
    expect(
      run(["check", ...args], { stdout: () => undefined, stderr: (t) => stderr.push(t) })
    ).toBe(0)
    // 図ごとの警告（線が名前の上を通る、など）のあとに、一覧
    const lines = stderr.join("").split("\n")
    expect(lines.slice(lines.findIndex((l) => !l.startsWith("[WARN]: ")))).toEqual([
      "scenes with no incoming edge (1):",
      "  placeOrder: alternatives/システムは注文の控えを送り直す — placeOrder.robustive.svg",
      ""
    ])
  })

  it("赤くしたものが無ければ、何も出さない", () => {
    const files = exampleFiles().filter((f) => !f.startsWith("placeOrder"))
    const stderr: string[] = []
    const io = { stdout: () => undefined, stderr: (t: string) => stderr.push(t) }
    const args = [...files.map((f) => join(SCENES_DIR, f)), "--out", out]
    expect(run(["update", ...args], io)).toBe(0)
    expect(run(["check", ...args], io)).toBe(0)
    // 図ごとの警告のほかに、何も出さない
    expect(stderr.filter((t) => !t.startsWith("[WARN]: "))).toEqual([])
  })
})

describe("見本のアプリの図（コードから読む。文の見本と、1 バイトも違わない）", () => {
  const app = join(SCENES_DIR, "..", "app")
  const out = mkdtempSync(join(tmpdir(), "robustive-app-"))
  afterAll(() => rmSync(out, { recursive: true, force: true }))

  it("visualize --source --project --entry の結果が、examples/app/diagrams と同じ。標準エラーは、終わりの一覧（呼び出し箇所の無い操作）だけ", () => {
    const stderr: string[] = []
    const code = run(
      [
        "visualize",
        join(app, "src/domain/usecases/account/signIn.ts"),
        join(app, "src/domain/usecases/shop/placeOrder.ts"),
        join(app, "src/domain/usecases/shop/restock.ts"),
        "--source",
        join(app, "src"),
        "--project",
        join(app, "tsconfig.json"),
        // 画面の外の入口（SPEC 4.4.1 節）
        "--entry",
        `MCP=エージェント:${join(app, "src/agent/tools.ts")}`,
        "--entry",
        `Timer=サービス:${join(app, "src/jobs")}`,
        "--out",
        out
      ],
      { stdout: () => undefined, stderr: (t) => stderr.push(t) }
    )
    // 引数で流すと、主語の一覧に足せないので、一覧に無い主語の警告が出る（設定で流すと、出ない。test/config.test.ts）
    const restock = join(app, "src/domain/usecases/shop/restock.ts")
    const unlisted = (scene: string, subject: string): string =>
      `[WARN]: ${restock}: RestockScenes: ${scene}: the subject "${subject}" is not in the list; add it to subjects in the config\n`
    expect(stderr.join("")).toBe(
      unlisted("alternatives/エージェントは在庫の数を直す", "エージェント") +
        unlisted("alternatives/倉庫係は在庫を数え直す", "倉庫係") +
        "operations with no call site (1):\n  placeOrder: alternatives/ユーザは注文を取り消す — placeOrder.ユーザは注文を取り消す.robustive.svg\n"
    )
    expect(code).toBe(0)
    const expected = readdirSync(join(app, "diagrams")).sort()
    expect(readdirSync(out).sort()).toEqual(expected)
    for (const f of expected.filter((x) => x !== "README.md")) {
      expect(readFileSync(join(out, f))).toEqual(readFileSync(join(app, "diagrams", f)))
    }
    // 目次は、図の行の、作成、ブランチ、コミットの欄を除いて比べる（SPEC 5.3 節）
    const toc = (dir: string) => withoutStamps(readFileSync(join(dir, "README.md"), "utf8"))
    expect(toc(out)).toBe(toc(join(app, "diagrams")))
  })
})

describe("英語の見本のアプリの図（examples/app-en。SPEC 4.10 節。文の見本と、1 バイトも違わない）", () => {
  const en = join(SCENES_DIR, "..", "app-en")
  const work = mkdtempSync(join(tmpdir(), "robustive-app-en-"))
  afterAll(() => rmSync(work, { recursive: true, force: true }))

  it("設定のファイルで流した結果が、examples/app-en/diagrams と同じ。警告は出ない", () => {
    const app = join(work, "app-en")
    cpSync(en, app, { recursive: true, filter: (src) => !src.startsWith(join(en, "diagrams")) })
    const stderr: string[] = []
    const code = run(["visualize", "--config", join(app, "robustive.config.ts")], {
      stdout: () => undefined,
      stderr: (t) => stderr.push(t)
    })
    expect(stderr.join("")).toBe("")
    expect(code).toBe(0)
    const expected = readdirSync(join(en, "diagrams")).sort()
    expect(expected).toEqual(["README.md", "signIn.robustive.svg"])
    expect(readdirSync(join(app, "diagrams")).sort()).toEqual(expected)
    const svg = readFileSync(join(app, "diagrams", "signIn.robustive.svg"), "utf8")
    expect(svg).toBe(readFileSync(join(en, "diagrams", "signIn.robustive.svg"), "utf8"))
    const toc = (dir: string) => withoutStamps(readFileSync(join(dir, "README.md"), "utf8"))
    expect(toc(join(app, "diagrams"))).toBe(toc(join(en, "diagrams")))
    // 図の中の文字は、英語（道具の決まった文字も）
    const labels = [...svg.matchAll(/"label":"([^"]*)"/g)].map((m) => m[1])
    expect(labels).toContain("User")
    expect(labels).toContain("(same screen)")
    expect(labels).toContain("Backend verifies credentials")
    expect(svg).toContain('"labels":["Credentials are valid"]')
  })
})

describe("バックエンドが Java の見本のアプリの図（examples/app-java。SPEC 4.11 節。文の見本と、1 バイトも違わない）", () => {
  const java = join(SCENES_DIR, "..", "app-java")
  const work = mkdtempSync(join(tmpdir(), "robustive-app-java-"))
  afterAll(() => rmSync(work, { recursive: true, force: true }))

  /** フォルダの下の、全部のファイル（道 → 中身） */
  const filesOf = (root: string, dir = ""): Map<string, string> => {
    const out = new Map<string, string>()
    for (const e of readdirSync(join(root, dir), { withFileTypes: true })) {
      const rel = dir === "" ? e.name : `${dir}/${e.name}`
      if (e.isDirectory()) for (const [k, v] of filesOf(root, rel)) out.set(k, v)
      else out.set(rel, readFileSync(join(root, rel), "utf8"))
    }
    return out
  }

  it("設定のファイルで流した結果が、examples/app-java/diagrams と同じ。Java の振る舞いの線が、図に入る", () => {
    const app = join(work, "app-java")
    cpSync(java, app, {
      recursive: true,
      filter: (src) => !src.startsWith(join(java, "diagrams"))
    })
    linkTool(app)
    const stderr: string[] = []
    const code = run(["visualize", "--config", join(app, "robustive.config.ts")], {
      stdout: () => undefined,
      stderr: (t) => stderr.push(t)
    })
    expect(code).toBe(0)
    // 読めなかった式は無い（書き入れた振る舞いは、決まりのとおり）
    expect(stderr.join("")).not.toContain("unread scene expressions")
    const expected = filesOf(join(java, "diagrams"))
    const made = filesOf(join(app, "diagrams"))
    expect([...made.keys()].sort()).toEqual([...expected.keys()].sort())
    for (const [path, text] of expected) {
      if (path.endsWith(".svg")) expect(made.get(path), path).toBe(text)
      else expect(withoutStamps(made.get(path) ?? ""), path).toBe(withoutStamps(text))
    }
    // バックエンドのシーンの線は、Java から読んだもの（TypeScript の behavior は、onBackend で投げるだけ）
    const borrow = expected.get("lending/borrowBook.robustive.svg") ?? ""
    for (const id of [
      "control:basics/バックエンドは貸し出しを記録する-&gt;control:goals/フロントエンドは貸し出しを表示する",
      "control:basics/バックエンドは貸し出しを記録する-&gt;control:alternatives/貸し出し中の場合_バックエンドは予約を受け付ける",
      "control:alternatives/貸し出し中の場合_バックエンドは予約を受け付ける-&gt;control:goals/貸し出し中の場合_フロントエンドは予約の順番を表示する"
    ]) {
      expect(borrow, id).toContain(`"id":"${id}"`)
    }
    // 書き入れていないユースケース（returnBook）は、goals へ入る線が無いまま（赤）
    expect(expected.get("lending/README.md")).toContain(
      "**入る線の無いシーン**: returnBook: goals/フロントエンドは返却を表示する"
    )
  })
})

describe("つながらないシーンを、誤りとして赤で見せる（SPEC 5.2 節）", () => {
  const RED = `#c62828`
  const app = (f: string): string =>
    readFileSync(join(SCENES_DIR, "..", "app", "diagrams", f), "utf8")
  const line = (svg: string, id: string): string =>
    svg.split("\n").find((l) => l.startsWith(`  <g data-id="${id.replace(/>/g, "&gt;")}"`)) ?? ""

  it("画面から呼ばれていない操作: 「呼び出し箇所なし」の赤いバウンダリ。線は、ふつうの色", () => {
    const svg = app("placeOrder.ユーザは注文を取り消す.robustive.svg")
    const id = "boundary:呼び出し箇所なし@alternatives/ユーザは注文を取り消す"
    expect(svg).toMatch(
      new RegExp(
        `\\{"id":"${id}","kind":"boundary","at":\\[\\d+,\\d+\\],"label":"呼び出し箇所なし","error":true\\}`
      )
    )
    const g = line(svg, id)
    expect(g.match(new RegExp(RED, "g"))?.length).toBe(3)
    expect(g).toContain(">呼び出し箇所なし</tspan>")
    // 赤いのは、そのバウンダリだけ（アクターからの線も、コントロールへの線も、ふつうの黒）
    expect(svg.split("\n").filter((l) => l.includes(RED))).toEqual([g])
    expect(line(svg, `actor:ユーザ->${id}`)).toContain(`stroke="#222222"`)
    expect(line(svg, `${id}->control:alternatives/システムは注文を取り消す`)).toContain(
      `stroke="#222222"`
    )
  })

  it("入る線の無い代替コースのシーン: 記号と名前を赤で描き、データの行に error を持つ", () => {
    const svg = readFileSync(join(DIAGRAMS_DIR, "placeOrder.robustive.svg"), "utf8")
    const id = "control:alternatives/システムは注文の控えを送り直す"
    expect(svg).toMatch(
      new RegExp(
        `\\{"id":"${id}","kind":"control","at":\\[\\d+,\\d+\\],"label":"[^"]*","error":true\\}`
      )
    )
    const g = line(svg, id)
    expect(g).toContain(`<circle cx`)
    expect(g.match(new RegExp(RED, "g"))?.length).toBe(3)
    // ほかの記号は、赤くない
    expect(svg.split("\n").filter((l) => l.includes(RED))).toEqual([g])
  })
})
