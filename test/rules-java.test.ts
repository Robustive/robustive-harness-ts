import { readFileSync } from "node:fs"
import { basename, dirname, isAbsolute, join } from "node:path"
import { describe, expect, it } from "vitest"
import { javaNotImplementedMarks } from "../src/core/contract/javaMarks.js"
import { readJavaBehaviors, type JavaUnreadReason } from "../src/core/javaBehavior.js"
import { pendingMarks } from "../src/core/scaffold.js"
import { parseScenesSource } from "../src/read/scenes.js"
import { ROOT } from "./helpers.js"

/**
 * Java の規約の文（rules/java.md）の例を、Java の読み手に流す（SPEC 4.11 節、4.9 節。例と試験を 1 つの源に）。
 * 例のコードブロックの、すぐ前の行の印 `<!-- example: <例の名前> <good|bad|common> <ファイルの道> -->` を読む
 * （形は rules/typescript.md と同じ。docs/specifications/rules.md の 1）。common の Scenes の定義を読み、例ごとの
 * `.java` を、読み手（readJavaBehaviors）と、check と同じ印の数え方に流す
 */

const RULES = join(ROOT, "rules", "java.md")

type Kind = "good" | "bad" | "common"

interface Block {
  readonly name: string
  readonly kind: Kind
  readonly path: string
  readonly code: string
  readonly line: number
}

const MARK = /^<!-- example: (\S+) (good|bad|common) (\S+) -->$/

function extractBlocks(text: string): Block[] {
  const lines = text.split("\n")
  const blocks: Block[] = []
  for (let i = 0; i < lines.length; i++) {
    const m = MARK.exec(lines[i] ?? "")
    if (!m) continue
    const fence = /^(`{3,})\S*$/.exec(lines[i + 1] ?? "")
    if (!fence) throw new Error(`${RULES}:${i + 1}: 印のすぐ次の行が、コードブロックでない`)
    const body: string[] = []
    let j = i + 2
    for (; j < lines.length && lines[j] !== fence[1]; j++) body.push(lines[j] ?? "")
    if (j >= lines.length) throw new Error(`${RULES}:${i + 1}: コードブロックが閉じていない`)
    blocks.push({
      name: m[1] ?? "",
      kind: m[2] as Kind,
      path: m[3] ?? "",
      code: `${body.join("\n")}\n`,
      line: i + 1
    })
    i = j
  }
  return blocks
}

/** 例ごとの、望む結果。pending（check が数える印の数）は、書かなければ 0 */
type Expected = { readonly pending?: number } & (
  | {
      readonly kind: "good"
      /** 線（元のシーン、先のシーン）。読み手が読んだ線と、ちょうど同じ */
      readonly edges: readonly (readonly [string, string])[]
    }
  | {
      readonly kind: "bad"
      /** 読めなかった式の理由（出る順） */
      readonly unread?: readonly JavaUnreadReason[]
    }
)

const CHECK = "バックエンドは空きを確かめる"
const RECORD = "空いている場合_バックエンドは予約を記録する"
const SEARCH = "埋まっている場合_バックエンドは空いている部屋を探す"

const EXPECTED: Readonly<Record<string, Expected>> = {
  // 1. メソッドの名前は、シーンの名前のまま。4 つの欄の中に書く（2、3、4、6、8、11 のよい例を兼ねる）
  "scene-methods": {
    kind: "good",
    edges: [
      // 入口のメソッドは、そのシーンの処理。値が読めないときのゴールへの線（自分を作るのは、線にしない）
      [CHECK, "部屋が無い場合_フロントエンドは部屋が無いことを伝える"],
      // 権限の行き先のメソッドも、そのシーンの処理（だれでもない人のときだけ、サインインを求める。決まり 11）
      [CHECK, "サインインしていない場合_フロントエンドはサインインを求める"],
      [CHECK, RECORD],
      [CHECK, SEARCH],
      [RECORD, "フロントエンドは予約の完了を表示する"],
      [SEARCH, "部屋が無い場合_フロントエンドは部屋が無いことを伝える"],
      [SEARCH, "埋まっている場合_フロントエンドは空いている部屋を並べる"]
    ]
  },
  // 2. 手で書くクラスは、何も継がない（親のクラスで作るシーンは、振る舞いのクラスの外）
  "parent-between": { kind: "bad", unread: ["outside-behavior"] },
  // 3. シーンは、ユースケースとコースの名前を付けて作る（入れ子の record と、コースの型の import）
  "nested-record-import": { kind: "bad", unread: ["no-usecase-name", "no-usecase-name"] },
  // 4. シーンを作るのは、その振る舞いのクラスの中だけ
  "helper-class": { kind: "bad", unread: ["outside-behavior"] },
  "scene-in-constructor": { kind: "bad", unread: ["unreached-method"] },
  // 6. 手伝いは、外のクラスのメソッドで書く
  "field-lambda": { kind: "bad", unread: ["field-lambda"] },
  // 7. 雛形のガワは、次のシーンへの return に書き換える
  "shell-left": { kind: "bad", pending: 4 },
  "shell-mark-changed": { kind: "bad", pending: 0 }
}

const text = readFileSync(RULES, "utf8")
const blocks = extractBlocks(text)
const common = blocks.filter((b) => b.kind === "common")
const examples = new Map<string, Block[]>()
for (const b of blocks.filter((b) => b.kind !== "common")) {
  examples.set(b.name, [...(examples.get(b.name) ?? []), b])
}

/** 定義（common の Scenes のファイル）と、ドメイン（定義のファイルのあるフォルダの名前） */
const definitions = common
  .filter((b) => b.path.endsWith(".ts"))
  .flatMap((b) =>
    parseScenesSource(b.path, b.code).usecases.map((usecase) => ({
      domain: basename(dirname(b.path)),
      usecase
    }))
  )
const usecases = definitions.map((d) => d.usecase)

describe("Java の規約の文の印（rules/java.md）", () => {
  it("例の名前と、試験の表の名前が、過不足なく合う", () => {
    expect([...examples.keys()].sort()).toEqual(Object.keys(EXPECTED).sort())
  })

  it("1 つの例は、good か bad のどちらか。表の種類と合う", () => {
    for (const [name, list] of examples) {
      expect(new Set(list.map((b) => b.kind)), name).toEqual(new Set([EXPECTED[name]?.kind]))
    }
  })

  it("ファイルの道は、相対の道。1 つの例の中で、重ならない。例のファイルは .java", () => {
    for (const [name, list] of examples) {
      const paths = list.map((b) => b.path)
      expect(new Set(paths).size, name).toBe(paths.length)
      for (const p of paths) {
        expect(isAbsolute(p) || p.split("/").includes(".."), p).toBe(false)
        expect(p.endsWith(".java"), p).toBe(true)
      }
    }
  })

  it("印のあるコードは、略さない（… を含まない）。common の定義は、1 つのユースケース", () => {
    for (const b of blocks) {
      // 雛形が、次のシーンの注釈に書く `…`（`//` の行）は、略したコードでない
      const code = b.code
        .split("\n")
        .filter((l) => !l.trimStart().startsWith("//"))
        .join("\n")
      expect(code.includes("…"), `${RULES}:${b.line}`).toBe(false)
    }
    expect(usecases.map((u) => u.name)).toEqual(["bookRoom"])
  })
})

describe("Java の規約の文の例を、Java の読み手に流す", () => {
  for (const [name, list] of examples) {
    const expected = EXPECTED[name]
    if (expected === undefined) continue
    it(`${name}（${expected.kind}）`, () => {
      const files = list.map((b) => ({ file: b.path, text: b.code }))
      const r = readJavaBehaviors(files, usecases)
      const marks = files.flatMap((f) => javaNotImplementedMarks(f.file, f.text))
      expect(pendingMarks(marks, definitions).length, "まだ書いていない印の数").toBe(
        expected.pending ?? 0
      )
      expect(r.warnings).toEqual([])
      const edges = (r.transitions.get("bookRoom") ?? []).map((t) => [t.from, t.to])
      if (expected.kind === "good") {
        expect(r.unread).toEqual([])
        expect([...edges].sort()).toEqual([...expected.edges.map((e) => [...e])].sort())
      } else {
        expect(r.unread.map((u) => u.reason)).toEqual(expected.unread ?? [])
        // 悪い例の、読めなかった式は、線にならない
        for (const u of r.unread) expect(edges.some(([, to]) => to === u.scene)).toBe(false)
      }
    })
  }
})
