import {
  mkdirSync,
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
import {
  buildRootToc,
  buildToc,
  formatStampTime,
  isToc,
  previousRowStamps,
  rowStamp,
  withoutStamps,
  withCurrentMark,
  TOC_MARK,
  UNKNOWN_STAMP,
  type TocGit,
  type TocSource
} from "../src/core/toc.js"
import { DIAGRAMS_DIR, exampleFiles, ROOT, SCENES_DIR } from "./helpers.js"

/** 古い印（道具の名前を改める前のものと、命令の名前を generate から visualize に改める前のもの） */
const LEGACY_MARKS = [
  "<!-- robustive-d: この目次は、generate が作る。手で直さない -->",
  "<!-- robustive: この目次は、generate と update が作る。手で直さない -->"
]

/** 1 行めを、古い印にした文 */
const withLegacyMark = (text: string, mark: string): string => text.replace(TOC_MARK, mark)

const APP_DIAGRAMS = join(ROOT, "examples", "app", "diagrams")

const sourcesOf = (dir: string): TocSource[] =>
  readdirSync(dir)
    .filter((f) => f.endsWith(".robustive.svg"))
    .sort()
    .map((fileName) => ({ fileName, svg: readFileSync(join(dir, fileName), "utf8") }))

describe("buildToc（図の目次。SPEC 5.3 節）", () => {
  it("見本の目次は、図の行の、作成、ブランチ、コミットの欄を除いて、フォルダの図から作ったものと、1 バイトも違わない", () => {
    for (const dir of [DIAGRAMS_DIR, APP_DIAGRAMS]) {
      const readme = readFileSync(join(dir, "README.md"), "utf8")
      expect(withoutStamps(buildToc(sourcesOf(dir)))).toBe(withoutStamps(readme))
      // 今の目次を渡せば、欄の値も引き継いで、1 バイトも違わない
      expect(buildToc(sourcesOf(dir), readme)).toBe(readme)
    }
  })

  it("1 行めは印。誤りのまとめと、図の行の NG。分けた図は始まりのシーンの名前、リンクは URL の形", () => {
    const text = buildToc(sourcesOf(APP_DIAGRAMS))
    const lines = text.split("\n")
    expect(lines[0]).toBe(TOC_MARK)
    expect(isToc(text)).toBe(true)
    const cancel = encodeURIComponent("placeOrder.ユーザは注文を取り消す.robustive.svg")
    expect(lines).toContain("## 誤り（1）")
    expect(lines).toContain(
      `- **呼び出し箇所の無い操作**: placeOrder: alternatives/ユーザは注文を取り消す — [ユーザは注文を取り消す](${cancel})`
    )
    expect(lines).toContain(
      `| [ユーザは注文を取り消す](${cancel}) | NG: 呼び出し箇所の無い操作: alternatives/ユーザは注文を取り消す | — | — | — |`
    )
    // 分けない図は、ユースケースの名前。誤りの無い図は、空の欄。前の値が分からない図は「—」
    expect(lines).toContain("| [signIn](signIn.robustive.svg) | | — | — | — |")
    // 日付や時刻を書かない
    expect(text).not.toMatch(/\d{4}-\d{2}-\d{2}|\d{1,2}:\d{2}/)
  })

  it("入る線の無いシーンも、まとめと行に出る。誤りが無ければ「誤りは、ありません」", () => {
    const text = buildToc(sourcesOf(DIAGRAMS_DIR))
    expect(text).toContain(
      "- **入る線の無いシーン**: placeOrder: alternatives/システムは注文の控えを送り直す — [placeOrder](placeOrder.robustive.svg)"
    )
    const clean = sourcesOf(DIAGRAMS_DIR).filter((s) => !s.fileName.startsWith("placeOrder"))
    expect(buildToc(clean)).toContain("\n## 誤りは、ありません\n")
  })

  it("渡す順に寄らない。形の版が違う図は、名前だけを「作り直しが要る」として並べる", () => {
    const sources = sourcesOf(DIAGRAMS_DIR)
    expect(buildToc([...sources].reverse())).toBe(buildToc(sources))
    const old = { fileName: "old.robustive.svg", svg: "<svg></svg>" }
    expect(buildToc([...sources, old])).toContain(
      "## old\n\n| 図 | 誤り | 作成 | ブランチ | コミット |\n| --- | --- | --- | --- | --- |\n| [old.robustive.svg](old.robustive.svg) | 作り直しが要る（図の形の版が違うか、データが読めない） | — | — | — |\n"
    )
  })

  it("図の行の欄は、変わった図は渡した値、ほかは今の目次の値、どちらにも無ければ「—」", () => {
    const sources = sourcesOf(APP_DIAGRAMS)
    const stamp = rowStamp("2026-12-10 21:30 +09:00", {
      branch: "main",
      hash: "53a68ee",
      dirty: true
    })
    const first = buildToc(sources, null, new Map(sources.map((s) => [s.fileName, stamp])))
    expect(first).toContain(
      "| [signIn](signIn.robustive.svg) | | 2026-12-10 21:30 +09:00 | main | 53a68ee+ |"
    )
    // signIn だけが変わった。ほかの図の行は、今の目次の値のまま
    const later = rowStamp("2026-12-11 09:05 +09:00", {
      branch: "feat/x",
      hash: "abc1234",
      dirty: false
    })
    const second = buildToc(sources, first, new Map([["signIn.robustive.svg", later]]))
    const changed = first
      .split("\n")
      .map((l, i) => [l, second.split("\n")[i]])
      .filter(([a, b]) => a !== b)
    expect(changed).toEqual([
      [
        "| [signIn](signIn.robustive.svg) | | 2026-12-10 21:30 +09:00 | main | 53a68ee+ |",
        "| [signIn](signIn.robustive.svg) | | 2026-12-11 09:05 +09:00 | feat/x | abc1234 |"
      ]
    ])
    expect(withoutStamps(second)).toBe(withoutStamps(buildToc(sources)))
    expect(previousRowStamps(second).get("signIn.robustive.svg")).toEqual(later)
    expect(
      previousRowStamps(second).get("placeOrder.ユーザは注文を取り消す.robustive.svg")
    ).toEqual(stamp)
  })

  it("欄の値は、表の区切りを含んでも、読み戻せる。目次でない文と、欄の無い古い目次からは、読まない", () => {
    const sources = sourcesOf(APP_DIAGRAMS)
    const odd = rowStamp("t", { branch: "a|b", hash: "abc", dirty: false })
    const text = buildToc(sources, null, new Map([["signIn.robustive.svg", odd]]))
    expect(text).toContain("| a\\|b |")
    expect(previousRowStamps(text).get("signIn.robustive.svg")).toEqual(odd)
    expect(previousRowStamps("# 人の文書\n| [x](x.robustive.svg) | | a | b | c |\n").size).toBe(0)
    expect(
      previousRowStamps(`${TOC_MARK}\n| 図 | 誤り |\n| --- | --- |\n| [x](x.robustive.svg) | |\n`)
        .size
    ).toBe(0)
    expect(previousRowStamps(null).size).toBe(0)
  })

  it("ブランチなし、変更なし、git の管理の外", () => {
    const time = "2026-12-10 21:30 +09:00"
    expect(rowStamp(time, { branch: null, hash: "abc1234", dirty: false })).toEqual({
      time,
      branch: "（ブランチなし）",
      commit: "abc1234"
    })
    expect(rowStamp(time, null)).toEqual({ time, branch: "—", commit: "—" })
    expect(UNKNOWN_STAMP).toEqual({ time: "—", branch: "—", commit: "—" })
  })

  it("日時の文は、分まで、時差つき（機械の時刻と時差に寄らず、渡した値から）", () => {
    const at = Date.UTC(2026, 11, 10, 12, 30, 59)
    expect(formatStampTime(at, 540)).toBe("2026-12-10 21:30 +09:00")
    expect(formatStampTime(at, 0)).toBe("2026-12-10 12:30 +00:00")
    expect(formatStampTime(at, -330)).toBe("2026-12-10 07:00 -05:30")
    expect(formatStampTime(Date.UTC(2026, 11, 31, 20, 5), 240)).toBe("2027-01-01 00:05 +04:00")
  })

  it("印の無い文は、目次でない", () => {
    expect(isToc("# 人の文書\n")).toBe(false)
    expect(isToc("")).toBe(false)
  })

  it("印は visualize と update の名前で書く", () => {
    expect(TOC_MARK).toBe(
      "<!-- robustive: この目次は、visualize と update が作る。手で直さない -->"
    )
  })

  it.each(LEGACY_MARKS)(
    "古い印（%s）の文も、目次。withCurrentMark は、古い印だけを、新しい印に置き換える",
    (mark) => {
      const text = buildToc(sourcesOf(DIAGRAMS_DIR))
      const legacy = withLegacyMark(text, mark)
      expect(legacy.split("\n")[0]).toBe(mark)
      expect(isToc(legacy)).toBe(true)
      expect(isToc(`${mark}\r\n# 目次\r\n`)).toBe(true)
      expect(withCurrentMark(legacy)).toBe(text)
      expect(withCurrentMark(text)).toBe(text)
      expect(withCurrentMark("# 人の文書\n")).toBe("# 人の文書\n")
      // 古い印の目次からも、欄の値を引き継ぐ
      const readme = readFileSync(join(DIAGRAMS_DIR, "README.md"), "utf8")
      expect(buildToc(sourcesOf(DIAGRAMS_DIR), withLegacyMark(readme, mark))).toBe(readme)
    }
  )
})

describe("visualize と check の目次（SPEC 5.3 節）", () => {
  const dir = mkdtempSync(join(tmpdir(), "robustive-toc-"))
  afterAll(() => rmSync(dir, { recursive: true, force: true }))
  const scenes = exampleFiles().map((f) => join(SCENES_DIR, f))
  // 時刻と git は、外から渡す（試験が、実際の時刻や、このリポジトリのブランチに寄らない）
  let runs = 0
  const asked: string[] = []
  const now = (): string => {
    runs++
    return `2026-12-10 21:${String(runs).padStart(2, "0")} +09:00`
  }
  const git = (dir: string): TocGit => {
    asked.push(dir)
    return { branch: "main", hash: "abc1234", dirty: false }
  }
  const capture = (argv: string[]) => {
    const stdout: string[] = []
    const stderr: string[] = []
    const code = run(argv, {
      stdout: (t) => stdout.push(t),
      stderr: (t) => stderr.push(t),
      now,
      git
    })
    return { code, stdout: stdout.join(""), stderr: stderr.join("") }
  }
  const expected = withoutStamps(buildToc(sourcesOf(DIAGRAMS_DIR)))
  const rowsOf = (text: string) => text.split("\n").filter((l) => l.startsWith("| ["))

  it("新しい図の行は、今の値。何も変わらなければ、流しても、目次は 1 バイトも変わらない。git は、定義のフォルダごとに 1 度", () => {
    const out = join(dir, "twice")
    asked.length = 0
    expect(capture(["visualize", ...scenes, "--out", out]).code).toBe(0)
    expect(asked).toEqual([SCENES_DIR])
    const first = readFileSync(join(out, "README.md"), "utf8")
    const time = `2026-12-10 21:${String(runs).padStart(2, "0")} +09:00`
    for (const row of rowsOf(first))
      expect(row.endsWith(` | ${time} | main | abc1234 |`)).toBe(true)
    expect(withoutStamps(first)).toBe(expected)
    expect(capture(["update", ...scenes, "--out", out]).code).toBe(0)
    expect(readFileSync(join(out, "README.md"), "utf8")).toBe(first)
    const checked = capture(["check", ...scenes, "--out", out])
    expect(checked.code).toBe(0)
    expect(checked.stderr).not.toContain("README.md")
  })

  it("1 つのユースケースだけを作り直すと、中身の変わった図の行だけが変わる。目次は、フォルダの図の全部を並べる", () => {
    const out = join(dir, "partial")
    expect(capture(["visualize", ...scenes, "--out", out]).code).toBe(0)
    const first = readFileSync(join(out, "README.md"), "utf8")
    // saveNote の図を消して、saveNote だけを作る（図の無いシナリオなので、visualize で作れる。新しくできた図になる）
    unlinkSync(join(out, "saveNote.robustive.svg"))
    const saveNote = scenes.filter((f) => f.endsWith("saveNote.ts"))
    expect(capture(["visualize", ...saveNote, "--out", out]).code).toBe(0)
    const second = readFileSync(join(out, "README.md"), "utf8")
    expect(withoutStamps(second)).toBe(expected)
    const before = rowsOf(first)
    const after = rowsOf(second)
    const diff = after.filter((row, i) => row !== before[i])
    expect(diff).toHaveLength(1)
    expect(diff[0]).toMatch(/^\| \[saveNote\]/)
    expect(diff[0]).toContain(`| 2026-12-10 21:${String(runs).padStart(2, "0")} +09:00 |`)
    expect(capture(["check", ...scenes, "--out", out]).code).toBe(0)
  })

  it("check は、目次が無い、違う、を 1 行で言う（落とさない。SPEC 8.4 節）。欄の値は、比べない", () => {
    const out = join(dir, "check")
    expect(capture(["visualize", ...scenes, "--out", out]).code).toBe(0)
    const path = join(out, "README.md")
    const made = readFileSync(path, "utf8")
    writeFileSync(path, made.replaceAll("abc1234", "fff0000"), "utf8")
    expect(capture(["check", ...scenes, "--out", out]).stderr).not.toContain(path)
    writeFileSync(path, `${TOC_MARK}\n# 古い目次\n`, "utf8")
    const differs = capture(["check", ...scenes, "--out", out])
    expect(differs.code).toBe(0)
    expect(differs.stderr).toContain(
      `[INFO]: ${path}: the table of contents differs from the current diagrams`
    )
    // 欄の無い、古い目次も、違うとする
    writeFileSync(path, made.replace(/ \| [^|]* \| [^|]* \| [^|]* \|$/gm, " |"), "utf8")
    expect(capture(["check", ...scenes, "--out", out]).stderr).toContain(
      `[INFO]: ${path}: the table of contents differs from the current diagrams`
    )
    unlinkSync(path)
    const missing = capture(["check", ...scenes, "--out", out])
    expect(missing.code).toBe(0)
    expect(missing.stderr).toContain(`[INFO]: ${path}: no table of contents`)
  })

  it.each(LEGACY_MARKS.map((mark, i) => [i, mark] as const))(
    "古い印 %i の目次は、印の違いだけでは、check が違うと言わず、update も書き換えない。ほかに書く理由があれば、新しい印で書く",
    (i, mark) => {
      const out = join(dir, `legacy${i}`)
      expect(capture(["visualize", ...scenes, "--out", out]).code).toBe(0)
      const path = join(out, "README.md")
      const legacy = withLegacyMark(readFileSync(path, "utf8"), mark)
      writeFileSync(path, legacy, "utf8")
      const checked = capture(["check", ...scenes, "--out", out, "--strict"])
      expect(checked.code).toBe(0)
      expect(checked.stderr).not.toContain("README.md")
      const same = capture(["update", ...scenes, "--out", out])
      expect(same.code).toBe(0)
      expect(same.stdout).not.toContain(path)
      expect(readFileSync(path, "utf8")).toBe(legacy)
      // 図の 1 つが変われば（消して作り直す）、目次を、新しい印で書く
      unlinkSync(join(out, "saveNote.robustive.svg"))
      const saveNote = scenes.filter((f) => f.endsWith("saveNote.ts"))
      expect(capture(["visualize", ...saveNote, "--out", out]).code).toBe(0)
      const written = readFileSync(path, "utf8")
      expect(written.split("\n")[0]).toBe(TOC_MARK)
      expect(written).not.toContain(mark)
    }
  )

  it("印の無い README.md は、書き換えずに警告する。check も、警告だけ", () => {
    const out = join(dir, "human")
    expect(capture(["visualize", ...scenes, "--out", out]).code).toBe(0)
    const path = join(out, "README.md")
    const human = "# 人が書いた文書\n\n消さないでください。\n"
    writeFileSync(path, human, "utf8")
    const made = capture(["update", ...scenes, "--out", out])
    expect(made.code).toBe(0)
    expect(made.stderr).toContain(
      `[WARN]: ${path}: a README.md without the table of contents mark exists, so the table of contents is not written`
    )
    expect(readFileSync(path, "utf8")).toBe(human)
    const checked = capture(["check", ...scenes, "--out", out])
    expect(checked.code).toBe(0)
    expect(checked.stderr).toContain(
      `[WARN]: ${path}: a README.md without the table of contents mark, so the table of contents is not checked`
    )
  })
})

describe("全体の目次（--root。SPEC 5.4 節）", () => {
  const dir = mkdtempSync(join(tmpdir(), "robustive-root-"))
  afterAll(() => rmSync(dir, { recursive: true, force: true }))
  const scenes = exampleFiles().map((f) => join(SCENES_DIR, f))
  const io = { stdout: () => undefined, stderr: () => undefined }
  const capture = (argv: string[]) => {
    const stderr: string[] = []
    const code = run(argv, { ...io, stderr: (t) => stderr.push(t) })
    return { code, stderr: stderr.join("") }
  }

  it("フォルダごとの表と、全部のフォルダの誤りのまとめ。日時は書かない。渡す順に寄らない", () => {
    const folders = [
      { folder: "shop", sources: sourcesOf(DIAGRAMS_DIR) },
      { folder: "app", sources: sourcesOf(APP_DIAGRAMS) }
    ]
    const text = buildRootToc(folders)
    expect(buildRootToc([...folders].reverse())).toBe(text)
    expect(isToc(text)).toBe(true)
    expect(text).not.toMatch(/\d{4}-\d{2}-\d{2}|\d{1,2}:\d{2}/)
    const lines = text.split("\n")
    expect(lines).toContain("## 誤り（2）")
    // 種類ごとに、フォルダの順。リンクは、フォルダからの相対
    const cancel = encodeURIComponent("placeOrder.ユーザは注文を取り消す.robustive.svg")
    expect(lines).toContain(
      `- **呼び出し箇所の無い操作**: app / placeOrder: alternatives/ユーザは注文を取り消す — [ユーザは注文を取り消す](app/${cancel})`
    )
    expect(lines).toContain(
      "- **入る線の無いシーン**: shop / placeOrder: alternatives/システムは注文の控えを送り直す — [placeOrder](shop/placeOrder.robustive.svg)"
    )
    expect(lines.slice(lines.indexOf("## フォルダ"))).toEqual([
      "## フォルダ",
      "",
      "| フォルダ | ユースケース | 図 | 誤り |",
      "| --- | --- | --- | --- |",
      "| [app](app/README.md) | 3 | 8 | 1 |",
      `| [shop](shop/README.md) | ${new Set(sourcesOf(DIAGRAMS_DIR).map((s) => s.fileName.split(".")[0])).size} | ${sourcesOf(DIAGRAMS_DIR).length} | 1 |`,
      ""
    ])
    expect(buildRootToc([])).toBe(
      `${TOC_MARK}\n# ロバストネス図\n\n## 誤りは、ありません\n\n## フォルダ\n\n| フォルダ | ユースケース | 図 | 誤り |\n| --- | --- | --- | --- |\n`
    )
  })

  it("visualize は、根のすぐ下の、目次のあるフォルダの全部から作る。check は、それも比べる（違いは、落とさずに言う）", () => {
    const root = join(dir, "docs")
    const saveNote = scenes.filter((f) => f.endsWith("saveNote.ts"))
    const placeOrder = scenes.filter((f) => f.endsWith("placeOrder.ts"))
    expect(
      capture(["visualize", ...saveNote, "--out", join(root, "notes"), "--root", root]).code
    ).toBe(0)
    expect(
      capture(["visualize", ...placeOrder, "--out", join(root, "shop"), "--root", root]).code
    ).toBe(0)
    // 目次の無いフォルダは、並べない
    mkdirSync(join(root, "old"))
    writeFileSync(join(root, "old", "README.md"), "# 手描きの図\n", "utf8")
    expect(
      capture(["update", ...saveNote, "--out", join(root, "notes"), "--root", root]).code
    ).toBe(0)
    const text = readFileSync(join(root, "README.md"), "utf8")
    expect(text).toContain("| [notes](notes/README.md) | 1 | 1 | 0 |")
    expect(text).toContain("| [shop](shop/README.md) | 2 | 2 | 1 |")
    expect(text).not.toContain("old")
    // 流し直しても、1 バイトも変わらない
    expect(
      capture(["update", ...saveNote, "--out", join(root, "notes"), "--root", root]).code
    ).toBe(0)
    expect(readFileSync(join(root, "README.md"), "utf8")).toBe(text)
    const args = ["check", ...saveNote, "--out", join(root, "notes"), "--root", root]
    expect(capture(args).code).toBe(0)
    writeFileSync(join(root, "README.md"), text.replace("| 1 | 1 | 0 |", "| 1 | 2 | 0 |"), "utf8")
    const differs = capture(args)
    expect(differs.code).toBe(0)
    expect(differs.stderr).toContain(
      `[INFO]: ${join(root, "README.md")}: the overall table of contents differs from the current diagrams`
    )
    rmSync(join(root, "README.md"))
    expect(capture(args).stderr).toContain(
      `[INFO]: ${join(root, "README.md")}: no overall table of contents`
    )
  })

  it.each(LEGACY_MARKS.map((mark, i) => [i, mark] as const))(
    "古い印 %i の目次（フォルダと全体）も、目次として読む。印の違いだけでは、違うと言わず、書き換えない",
    (i, mark) => {
      const root = join(dir, `legacy${i}`)
      const saveNote = scenes.filter((f) => f.endsWith("saveNote.ts"))
      const args = ["--out", join(root, "notes"), "--root", root]
      expect(capture(["visualize", ...saveNote, ...args]).code).toBe(0)
      const rootPath = join(root, "README.md")
      const folderPath = join(root, "notes", "README.md")
      const rootText = readFileSync(rootPath, "utf8")
      writeFileSync(rootPath, withLegacyMark(rootText, mark), "utf8")
      writeFileSync(folderPath, withLegacyMark(readFileSync(folderPath, "utf8"), mark), "utf8")
      const checked = capture(["check", ...saveNote, ...args, "--strict"])
      expect(checked.code).toBe(0)
      expect(checked.stderr).not.toContain("README.md")
      expect(capture(["update", ...saveNote, ...args]).code).toBe(0)
      expect(readFileSync(rootPath, "utf8")).toBe(withLegacyMark(rootText, mark))
      expect(readFileSync(rootPath, "utf8")).toContain("| [notes](notes/README.md) | 1 | 1 | 0 |")
    }
  )

  it("--out が、根のすぐ下でなければ、止まる。印の無い根の README.md は、書き換えない", () => {
    const root = join(dir, "strict")
    const saveNote = scenes.filter((f) => f.endsWith("saveNote.ts"))
    const deep = capture(["visualize", ...saveNote, "--out", join(root, "a", "b"), "--root", root])
    expect(deep.code).toBe(2)
    expect(deep.stderr).toContain("is not a folder directly under --root")
    expect(capture(["visualize", ...saveNote, "--out", root, "--root", root]).code).toBe(2)
    mkdirSync(root, { recursive: true })
    const human = "# 人が書いた文書\n"
    writeFileSync(join(root, "README.md"), human, "utf8")
    const made = capture(["visualize", ...saveNote, "--out", join(root, "a"), "--root", root])
    expect(made.code).toBe(0)
    expect(made.stderr).toContain(
      "a README.md without the table of contents mark exists, so the overall table of contents is not written"
    )
    expect(readFileSync(join(root, "README.md"), "utf8")).toBe(human)
    expect(capture(["check", ...saveNote, "--out", join(root, "a"), "--root", root]).code).toBe(0)
  })
})
