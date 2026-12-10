import { mkdtempSync, readdirSync, readFileSync, rmSync, unlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { run } from "../src/command.js"
import { buildToc, isToc, TOC_MARK, type TocSource } from "../src/core/toc.js"
import { DIAGRAMS_DIR, exampleFiles, ROOT, SCENES_DIR } from "./helpers.js"

const APP_DIAGRAMS = join(ROOT, "examples", "app", "diagrams")

const sourcesOf = (dir: string): TocSource[] =>
  readdirSync(dir)
    .filter((f) => f.endsWith(".robustive.svg"))
    .sort()
    .map((fileName) => ({ fileName, svg: readFileSync(join(dir, fileName), "utf8") }))

describe("buildToc（図の目次。SPEC 5.3 節）", () => {
  it("見本の目次は、フォルダの図から作ったものと、1 バイトも違わない", () => {
    expect(buildToc(sourcesOf(DIAGRAMS_DIR))).toBe(
      readFileSync(join(DIAGRAMS_DIR, "README.md"), "utf8")
    )
    expect(buildToc(sourcesOf(APP_DIAGRAMS))).toBe(
      readFileSync(join(APP_DIAGRAMS, "README.md"), "utf8")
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

  it("印の無い文は、目次でない", () => {
    expect(isToc("# 人の文書\n")).toBe(false)
    expect(isToc("")).toBe(false)
  })
})

describe("generate と check の目次（SPEC 5.3 節）", () => {
  const dir = mkdtempSync(join(tmpdir(), "robustive-d-toc-"))
  afterAll(() => rmSync(dir, { recursive: true, force: true }))
  const scenes = exampleFiles().map((f) => join(SCENES_DIR, f))
  const capture = (argv: string[]) => {
    const stdout: string[] = []
    const stderr: string[] = []
    const code = run(argv, { stdout: (t) => stdout.push(t), stderr: (t) => stderr.push(t) })
    return { code, stdout: stdout.join(""), stderr: stderr.join("") }
  }

  it("2 回流して同じ。check は目次も見る", () => {
    const out = join(dir, "twice")
    expect(capture(["generate", ...scenes, "--out", out]).code).toBe(0)
    const first = readFileSync(join(out, "README.md"), "utf8")
    expect(first).toBe(readFileSync(join(DIAGRAMS_DIR, "README.md"), "utf8"))
    expect(capture(["generate", ...scenes, "--out", out]).code).toBe(0)
    expect(readFileSync(join(out, "README.md"), "utf8")).toBe(first)
    const checked = capture(["check", ...scenes, "--out", out])
    expect(checked.code).toBe(0)
    expect(checked.stdout).toContain(`合っている: ${join(out, "README.md")}`)
  })

  it("一部のユースケースだけを作り直しても、目次は、フォルダの図の全部を並べる", () => {
    const out = join(dir, "partial")
    expect(capture(["generate", ...scenes, "--out", out]).code).toBe(0)
    const saveNote = scenes.filter((f) => f.endsWith("saveNote.ts"))
    expect(capture(["generate", ...saveNote, "--out", out]).code).toBe(0)
    expect(readFileSync(join(out, "README.md"), "utf8")).toBe(
      readFileSync(join(DIAGRAMS_DIR, "README.md"), "utf8")
    )
  })

  it("check は、目次が無い、違う、で落とす", () => {
    const out = join(dir, "check")
    expect(capture(["generate", ...scenes, "--out", out]).code).toBe(0)
    const path = join(out, "README.md")
    writeFileSync(path, `${TOC_MARK}\n# 古い目次\n`, "utf8")
    const differs = capture(["check", ...scenes, "--out", out])
    expect(differs.code).toBe(1)
    expect(differs.stderr).toContain(`誤り: ${path}: 目次が、今の図と違う`)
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
