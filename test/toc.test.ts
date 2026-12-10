import { mkdtempSync, readdirSync, readFileSync, rmSync, unlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { run } from "../src/command.js"
import {
  buildToc,
  formatStampTime,
  isToc,
  stampLine,
  withoutStamp,
  TOC_MARK,
  type TocSource,
  type TocStamp
} from "../src/core/toc.js"
import { DIAGRAMS_DIR, exampleFiles, ROOT, SCENES_DIR } from "./helpers.js"

const APP_DIAGRAMS = join(ROOT, "examples", "app", "diagrams")

const sourcesOf = (dir: string): TocSource[] =>
  readdirSync(dir)
    .filter((f) => f.endsWith(".robustive.svg"))
    .sort()
    .map((fileName) => ({ fileName, svg: readFileSync(join(dir, fileName), "utf8") }))

describe("buildToc（図の目次。SPEC 5.3 節）", () => {
  it("見本の目次は、作った日時と元の行を除いて、フォルダの図から作ったものと、1 バイトも違わない", () => {
    expect(buildToc(sourcesOf(DIAGRAMS_DIR))).toBe(
      withoutStamp(readFileSync(join(DIAGRAMS_DIR, "README.md"), "utf8"))
    )
    expect(buildToc(sourcesOf(APP_DIAGRAMS))).toBe(
      withoutStamp(readFileSync(join(APP_DIAGRAMS, "README.md"), "utf8"))
    )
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
      `| [ユーザは注文を取り消す](${cancel}) | NG: 呼び出し箇所の無い操作: alternatives/ユーザは注文を取り消す |`
    )
    // 分けない図は、ユースケースの名前。誤りの無い図は、空の欄
    expect(lines).toContain("| [signIn](signIn.robustive.svg) | |")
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
      "## old\n\n| 図 | 誤り |\n| --- | --- |\n| [old.robustive.svg](old.robustive.svg) | 作り直しが要る（図の形の版が違うか、データが読めない） |\n"
    )
  })

  it("作った日時と元の行は、見出しのすぐ下。渡した値だけから作る", () => {
    const stamp: TocStamp = {
      time: "2026-12-10 21:30 +09:00",
      git: { branch: "main", hash: "53a68ee", dirty: true }
    }
    const text = buildToc(sourcesOf(DIAGRAMS_DIR), stamp)
    expect(text.split("\n").slice(0, 5)).toEqual([
      TOC_MARK,
      "# ロバストネス図",
      "",
      "作成: 2026-12-10 21:30 +09:00 / ブランチ: main / コミット: 53a68ee（未コミットの変更あり）",
      ""
    ])
    expect(withoutStamp(text)).toBe(buildToc(sourcesOf(DIAGRAMS_DIR)))
    // 行の無い目次は、null
    expect(withoutStamp(buildToc(sourcesOf(DIAGRAMS_DIR)))).toBeNull()
  })

  it("ブランチなし、変更なし、git の管理の外", () => {
    const time = "2026-12-10 21:30 +09:00"
    expect(stampLine({ time, git: { branch: null, hash: "abc1234", dirty: false } })).toBe(
      "作成: 2026-12-10 21:30 +09:00 / ブランチ: （ブランチなし） / コミット: abc1234"
    )
    expect(stampLine({ time, git: null })).toBe(
      "作成: 2026-12-10 21:30 +09:00 / ブランチ: （git の管理の外）"
    )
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
})

describe("generate と check の目次（SPEC 5.3 節）", () => {
  const dir = mkdtempSync(join(tmpdir(), "robustive-d-toc-"))
  afterAll(() => rmSync(dir, { recursive: true, force: true }))
  const scenes = exampleFiles().map((f) => join(SCENES_DIR, f))
  // 時刻と git は、外から渡す（試験が、実際の時刻や、このリポジトリのブランチに寄らない）
  let runs = 0
  const asked: string[] = []
  const stamp = (scenesFile: string): TocStamp => {
    asked.push(scenesFile)
    runs++
    return {
      time: `2026-12-10 21:${String(runs).padStart(2, "0")} +09:00`,
      git: { branch: "main", hash: "abc1234", dirty: false }
    }
  }
  const capture = (argv: string[]) => {
    const stdout: string[] = []
    const stderr: string[] = []
    const code = run(argv, {
      stdout: (t) => stdout.push(t),
      stderr: (t) => stderr.push(t),
      stamp
    })
    return { code, stdout: stdout.join(""), stderr: stderr.join("") }
  }
  const expected = buildToc(sourcesOf(DIAGRAMS_DIR))

  it("流すたびに、作った日時と元の行だけが変わる。値は、初めの Scenes のファイルについて訊く。check は、その行を比べない", () => {
    const out = join(dir, "twice")
    asked.length = 0
    expect(capture(["generate", ...scenes, "--out", out]).code).toBe(0)
    expect(asked).toEqual([scenes[0]])
    const first = readFileSync(join(out, "README.md"), "utf8")
    expect(first.split("\n")[3]).toBe(
      `作成: 2026-12-10 21:${String(runs).padStart(2, "0")} +09:00 / ブランチ: main / コミット: abc1234`
    )
    expect(withoutStamp(first)).toBe(expected)
    expect(capture(["generate", ...scenes, "--out", out]).code).toBe(0)
    const second = readFileSync(join(out, "README.md"), "utf8")
    expect(second).not.toBe(first)
    expect(withoutStamp(second)).toBe(withoutStamp(first))
    const checked = capture(["check", ...scenes, "--out", out])
    expect(checked.code).toBe(0)
    expect(checked.stdout).toContain(`合っている: ${join(out, "README.md")}`)
  })

  it("一部のユースケースだけを作り直しても、目次は、フォルダの図の全部を並べる", () => {
    const out = join(dir, "partial")
    expect(capture(["generate", ...scenes, "--out", out]).code).toBe(0)
    const saveNote = scenes.filter((f) => f.endsWith("saveNote.ts"))
    expect(capture(["generate", ...saveNote, "--out", out]).code).toBe(0)
    expect(withoutStamp(readFileSync(join(out, "README.md"), "utf8"))).toBe(expected)
  })

  it("check は、目次が無い、違う、で落とす", () => {
    const out = join(dir, "check")
    expect(capture(["generate", ...scenes, "--out", out]).code).toBe(0)
    const path = join(out, "README.md")
    writeFileSync(path, `${TOC_MARK}\n# 古い目次\n`, "utf8")
    const differs = capture(["check", ...scenes, "--out", out])
    expect(differs.code).toBe(1)
    expect(differs.stderr).toContain(`誤り: ${path}: 目次が、今の図と違う`)
    // 作った日時と元の行の無い、古い目次も、違うとする
    writeFileSync(path, expected, "utf8")
    expect(capture(["check", ...scenes, "--out", out]).code).toBe(1)
    unlinkSync(path)
    const missing = capture(["check", ...scenes, "--out", out])
    expect(missing.code).toBe(1)
    expect(missing.stderr).toContain(`誤り: ${path}: 目次が無い`)
  })

  it("印の無い README.md は、書き換えずに警告する。check も、警告だけ", () => {
    const out = join(dir, "human")
    expect(capture(["generate", ...scenes, "--out", out]).code).toBe(0)
    const path = join(out, "README.md")
    const human = "# 人が書いた文書\n\n消さないでください。\n"
    writeFileSync(path, human, "utf8")
    const made = capture(["generate", ...scenes, "--out", out])
    expect(made.code).toBe(0)
    expect(made.stderr).toContain(
      `警告: ${path}: 目次の印の無い README.md があるので、目次を書かない`
    )
    expect(readFileSync(path, "utf8")).toBe(human)
    const checked = capture(["check", ...scenes, "--out", out])
    expect(checked.code).toBe(0)
    expect(checked.stderr).toContain(`警告: ${path}: 目次の印の無い README.md なので、目次を見ない`)
  })
})
