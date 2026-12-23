import { execFile } from "node:child_process"
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { promisify } from "node:util"
import {
  empty,
  ReservedDomainName,
  Robustive,
  Scenario,
  type Scenes,
  UnknownScene
} from "@robustive/robustive-ts"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { run, type Io } from "../src/command.js"
import { linkModules, ROOT } from "./helpers.js"

/*
 * 定義のための規約（rules/definitions.md と、英語の版 rules/definitions.en.md。SPEC 8.10 節）の例を、本物の Robustive-ts と、
 * init の土台に当てて確かめる。言語ごとに、`init --lang <言語> --example` を流したプロダクトを 1 つ作り（node_modules は、
 * このリポジトリのものへのリンク）、例ごとに写して、例のファイルを書き、`scaffold`（登録の表を作り直す）、型の検査（tsc）、
 * `check` を流す。よい例は、どれも通る。悪い例は、表の「止まる所」で止まる。規約の印の形は、rules/typescript.md と同じ
 * （specifications/rules.md の 1 節）
 */

const execFileAsync = promisify(execFile)

const LANGUAGES = ["ja", "en"] as const
type Language = (typeof LANGUAGES)[number]

const FILES: Readonly<Record<Language, string>> = {
  ja: join(ROOT, "rules", "definitions.md"),
  en: join(ROOT, "rules", "definitions.en.md")
}

type Kind = "good" | "bad" | "common"

interface Block {
  readonly name: string
  readonly kind: Kind
  readonly path: string
  readonly code: string
}

const MARK = /^<!-- example: (\S+) (good|bad|common) (\S+) -->$/

/**
 * 実装の規約（rules/typescript.md）のうち、init の土台に当てる例の印（決まり 14〜18。メモの題材。specifications/rules.md の
 * 1 節）。rules.test.ts の印（図書館の題材。読み手に流す）とは、別の印
 */
const INIT_MARK = /^<!-- example-init: (\S+) (good|bad) (\S+) -->$/

/** 印のあるコードブロックを、書かれた順に取り出す（rules.test.ts と同じ読み方） */
function extractBlocks(file: string, mark: RegExp = MARK): Block[] {
  const lines = readFileSync(file, "utf8").split("\n")
  const blocks: Block[] = []
  for (let i = 0; i < lines.length; i++) {
    const m = mark.exec(lines[i] ?? "")
    if (!m) continue
    const fence = /^(`{3,})\S*$/.exec(lines[i + 1] ?? "")
    if (!fence) throw new Error(`${file}:${i + 1}: 印のすぐ次の行が、コードブロックでない`)
    const body: string[] = []
    let j = i + 2
    for (; j < lines.length && lines[j] !== fence[1]; j++) body.push(lines[j] ?? "")
    if (j >= lines.length) throw new Error(`${file}:${i + 1}: コードブロックが閉じていない`)
    blocks.push({
      name: m[1] ?? "",
      kind: m[2] as Kind,
      path: m[3] ?? "",
      code: `${body.join("\n")}\n`
    })
    i = j
  }
  return blocks
}

/**
 * 例ごとの、望む結果。よい例: scaffold、型の検査、check が、どれも 0。悪い例: 止まる所（type は型の検査、check は check）が、
 * 誤りで止まり、出力に error の文字がある
 */
type Expected =
  | { readonly kind: "good" }
  | { readonly kind: "bad"; readonly stops: "type" | "check"; readonly error: string }

const EXPECTED: Readonly<Record<string, Expected>> = {
  // 1. 値で書く
  "scenes-as-type": { kind: "bad", stops: "check", error: "definitions in the type form" },
  // 4. @next
  "delete-note": { kind: "good" },
  "next-not-found": { kind: "bad", stops: "check", error: "is not found" },
  // 5. static authorizations
  "goal-in-authorizations": {
    kind: "bad",
    stops: "type",
    error: "src/domain/usecases/notes/deleteNote.ts("
  },
  "authorizations-missing": {
    kind: "bad",
    stops: "type",
    error: "static authorizations is missing in notes.deleteNote"
  },
  // 6. アクターを足す
  "actor-kind-added": { kind: "good" },
  // 9. 入口
  "add-note-behavior": { kind: "good" },
  // 11. 証拠の型（バックエンドが TypeScript なので、型の検査だけが見る）
  "note-evidence": { kind: "good" },
  // 12. @entity
  "entity-type": { kind: "good" },
  // 13. 画面の一覧
  boundaries: { kind: "good" }
  // 14. DB の事実から作る証拠は、決まり 11 の例（note-evidence）に、ファイルを足して確かめる
}

/** 実装の規約の、init の土台に当てる例（日本語の版だけ。実装の規約は、日本語だけ） */
const TYPESCRIPT_FILE = join(ROOT, "rules", "typescript.md")
const EXPECTED_INIT: Readonly<Record<string, Expected>> = {
  // 14. 証拠を作る関数は、絞った型のアクターを受ける
  "account-evidence": { kind: "good" },
  // 15. 認証の違いは、口の手前でアクターに揃える
  "actor-of": { kind: "good" },
  // 17. 委譲は ScenarioDelegateWrapper を継いで足す
  "logged-delegate": { kind: "good" }
}

const TSC = join(ROOT, "node_modules", "typescript", "bin", "tsc")

const dir = mkdtempSync(join(tmpdir(), "robustive-rules-definitions-"))
afterAll(() => rmSync(dir, { recursive: true, force: true }))

/** 命令を、そのフォルダで流す（規約の文とスキルは、パッケージの中の実物） */
function cli(d: string, argv: readonly string[]) {
  const stdout: string[] = []
  const stderr: string[] = []
  const io: Io = {
    stdout: (t) => stdout.push(t),
    stderr: (t) => stderr.push(t),
    now: () => "2026-12-24 00:00 +09:00",
    git: () => null,
    cwd: () => d
  }
  const code = run(argv, io)
  return { code, out: `${stdout.join("")}${stderr.join("")}` }
}

/** 型の検査（init の作る tsconfig.json）。符号と出力 */
async function typeCheck(d: string): Promise<{ code: number; out: string }> {
  try {
    const r = await execFileAsync(process.execPath, [TSC, "-p", "tsconfig.json"], { cwd: d })
    return { code: 0, out: `${r.stdout}${r.stderr}` }
  } catch (e) {
    const x = e as { code?: number; stdout?: string; stderr?: string }
    return {
      code: typeof x.code === "number" ? x.code : 1,
      out: `${x.stdout ?? ""}${x.stderr ?? ""}`
    }
  }
}

interface Outcome {
  readonly base: string
  readonly scaffold: { code: number; out: string }
  readonly tsc: { code: number; out: string }
  readonly check: { code: number; out: string }
}

/** 言語ごとの、例の名前 → 結果。common の例と、init の見本の文の比べに使う、土台のフォルダ */
const outcomes = new Map<string, Outcome>()
const bases = new Map<Language, string>()

const key = (language: Language, name: string): string => `${language}:${name}`

beforeAll(async () => {
  const pending: Promise<void>[] = []
  /** 土台を写したフォルダに、例のファイルを書き、scaffold、型の検査、check を流す */
  const runIn = (base: string, d: string, files: readonly Block[], id: string): void => {
    cpSync(base, d, { recursive: true, verbatimSymlinks: true })
    for (const b of files) {
      mkdirSync(dirname(join(d, b.path)), { recursive: true })
      writeFileSync(join(d, b.path), b.code)
    }
    const scaffold = cli(d, ["scaffold"])
    pending.push(
      typeCheck(d).then((tsc) => {
        outcomes.set(id, { base, scaffold, tsc, check: cli(d, ["check"]) })
      })
    )
  }
  for (const language of LANGUAGES) {
    const base = join(dir, `base-${language}`)
    mkdirSync(base, { recursive: true })
    writeFileSync(
      join(base, "package.json"),
      '{ "name": "app", "private": true, "type": "module" }\n'
    )
    const init = cli(base, ["init", "--lang", language, "--example"])
    if (init.code !== 0) throw new Error(init.out)
    linkModules(base)
    bases.set(language, base)
    const blocks = extractBlocks(FILES[language])
    const common = blocks.filter((b) => b.kind === "common")
    const names = [...new Set(blocks.filter((b) => b.kind !== "common").map((b) => b.name))]
    for (const name of names) {
      const own = blocks.filter((b) => b.name === name)
      const files = [...common.filter((c) => !own.some((o) => o.path === c.path)), ...own]
      runIn(base, join(dir, `${language}-${name}`), files, key(language, name))
    }
    if (language === "ja") {
      const ts = extractBlocks(TYPESCRIPT_FILE, INIT_MARK)
      for (const name of new Set(ts.map((b) => b.name))) {
        runIn(
          base,
          join(dir, `ts-${name}`),
          ts.filter((b) => b.name === name),
          `ts:${name}`
        )
      }
    }
  }
  await Promise.all(pending)
}, 300_000)

describe("定義のための規約の例（本物の Robustive-ts と、init の土台に当てる。SPEC 8.10 節）", () => {
  for (const language of LANGUAGES) {
    const blocks = extractBlocks(FILES[language])

    it(`${language}: 規約の例の名前と、試験の表の名前が、過不足なく合う`, () => {
      const names = new Set(blocks.filter((b) => b.kind !== "common").map((b) => b.name))
      expect([...names].sort()).toEqual(Object.keys(EXPECTED).sort())
      for (const b of blocks) {
        if (b.kind !== "common") expect(b.kind, b.name).toBe(EXPECTED[b.name]?.kind)
      }
    })

    it(`${language}: 例の題材は、init --example の見本と同じ文（定義と behavior）`, () => {
      const base = bases.get(language) ?? ""
      const same = blocks.filter((b) => b.kind === "common" || b.name === "add-note-behavior")
      expect(same.map((b) => b.path)).toEqual([
        "src/domain/usecases/notes/addNote.ts",
        "src/implementation/shared/behaviors/notes/addNote.behavior.ts"
      ])
      for (const b of same) expect(b.code, b.path).toBe(readFileSync(join(base, b.path), "utf8"))
    })

    for (const [name, expected] of Object.entries(EXPECTED)) {
      it(`${language}: ${name}（${expected.kind === "good" ? "通る" : `${expected.stops} で止まる`}）`, () => {
        const o = outcomes.get(key(language, name))
        expect(o).toBeDefined()
        if (o === undefined) return
        if (expected.kind === "good") {
          expect(o.scaffold.code, o.scaffold.out).toBe(0)
          expect(o.tsc.out).toBe("")
          expect(o.tsc.code).toBe(0)
          expect(o.check.out).not.toContain("[ERROR]")
          expect(o.check.code, o.check.out).toBe(0)
        } else if (expected.stops === "type") {
          expect(o.tsc.code).not.toBe(0)
          expect(o.tsc.out).toContain(expected.error)
        } else {
          expect(o.check.code).not.toBe(0)
          expect(o.check.out).toContain(expected.error)
        }
      })
    }
  }

  const tsBlocks = extractBlocks(TYPESCRIPT_FILE, INIT_MARK)

  it("実装の規約の、土台に当てる例の名前と、試験の表の名前が、過不足なく合う", () => {
    expect([...new Set(tsBlocks.map((b) => b.name))].sort()).toEqual(
      Object.keys(EXPECTED_INIT).sort()
    )
    for (const b of tsBlocks) expect(b.kind, b.name).toBe(EXPECTED_INIT[b.name]?.kind)
  })

  for (const name of Object.keys(EXPECTED_INIT)) {
    it(`実装の規約: ${name}（通る）`, () => {
      const o = outcomes.get(`ts:${name}`)
      expect(o).toBeDefined()
      if (o === undefined) return
      expect(o.scaffold.code, o.scaffold.out).toBe(0)
      expect(o.tsc.out).toBe("")
      expect(o.tsc.code).toBe(0)
      expect(o.check.out).not.toContain("[ERROR]")
      expect(o.check.code, o.check.out).toBe(0)
    })
  }

  it("入口の表の抜けは、型で止まる（規約の決まり 9 の「見る検査」。よい例から、入口を外して確かめる）", async () => {
    const base = bases.get("ja") ?? ""
    const d = join(dir, "ja-endpoint-missing")
    cpSync(base, d, { recursive: true, verbatimSymlinks: true })
    const path = join(d, "src/implementation/shared/behaviors/notes/addNote.behavior.ts")
    const text = readFileSync(path, "utf8")
    const cut = text.replace(
      / {4}endpoints: \{[\s\S]*?\n {4}\},\n/,
      "    endpoints: { basics: {} },\n"
    )
    expect(cut).not.toBe(text)
    writeFileSync(path, cut)
    const r = await typeCheck(d)
    expect(r.code).not.toBe(0)
    expect(r.out).toContain("addNote.behavior.ts")
    // unauthorized の鍵の不足も、型で止まる
    writeFileSync(path, text.replace(/ {8}\[B\.ユーザはメモを書く\]: \(\) =>[^\n]*\n/, ""))
    const u = await typeCheck(d)
    expect(u.code).not.toBe(0)
    expect(u.out).toContain("addNote.behavior.ts")
  }, 120_000)
})

describe("2 つの言葉の版が、ずれない（SPEC 8.10 節）", () => {
  /** 見出し（`#` の数と、決まりの番号）、表の行の数、コードの例の数、印の並び */
  function shape(file: string) {
    const lines = readFileSync(file, "utf8").split("\n")
    let inCode = false
    const headings: string[] = []
    let rows = 0
    let fences = 0
    for (const line of lines) {
      if (/^`{3,}/.test(line)) {
        inCode = !inCode
        fences++
        continue
      }
      if (inCode) continue
      const h = /^(#{1,6}) (\d+\.)?/.exec(line)
      if (h) headings.push(`${h[1]}${h[2] ?? ""}`)
      if (line.startsWith("|")) rows++
    }
    const marks = lines.filter((l) => MARK.test(l))
    return { headings, rows, codes: fences / 2, marks }
  }

  it("見出しの数と並び（決まりの番号）、表の行の数、コードの例の数、例の印が同じ", () => {
    expect(shape(FILES.en)).toEqual(shape(FILES.ja))
    expect(shape(FILES.ja).headings.filter((h) => /\d/.test(h))).toEqual(
      Array.from({ length: 15 }, (_, i) => `##${i + 1}.`)
    )
  })
})

describe("規約の決まり 10 の落とし穴は、今の Robustive-ts で、本当にそうなる", () => {
  const S = {
    basics: { ユーザは押す: empty },
    alternatives: empty,
    goals: { フロントエンドは出す: empty }
  } satisfies Scenes
  class PressScenario extends Scenario<typeof S> {
    static readonly scenes = S
    static readonly authorizations = { nobody: { basics: ["ユーザは押す"] } } as const
  }
  const R = new Robustive({ shop: { press: PressScenario } })

  it("keys、シナリオのファクトリ、scenario.basics を JSON.stringify に渡すと、UnknownScene", () => {
    expect(() => JSON.stringify(R.shop.press.keys.basics)).toThrow(UnknownScene)
    expect(() => JSON.stringify(R.shop.press.basics)).toThrow(UnknownScene)
    expect(() => JSON.stringify(new PressScenario("shop", "press", "id").basics)).toThrow(
      UnknownScene
    )
  })

  it("keys を await、Promise.resolve に渡すと、UnknownScene", async () => {
    const keys: unknown = R.shop.press.keys.basics
    await expect((async () => await keys)()).rejects.toThrow(UnknownScene)
    await expect(Promise.resolve(keys)).rejects.toThrow(UnknownScene)
  })

  it("keys を toEqual で比べると、例外になる。名前の文字は、比べられる", () => {
    expect(() =>
      expect(R.shop.press.keys.basics).toEqual({ ユーザは押す: "ユーザは押す" })
    ).toThrow()
    expect(R.shop.press.keys.basics.ユーザは押す).toBe("ユーザは押す")
  })

  it("ドメインの名前に keys、typeGuards、usecaseFrom を使うと、ReservedDomainName", () => {
    for (const name of ["keys", "typeGuards", "usecaseFrom"]) {
      expect(() => new Robustive({ [name]: { press: PressScenario } } as never)).toThrow(
        ReservedDomainName
      )
    }
  })
})
