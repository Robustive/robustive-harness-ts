import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { basename, dirname, isAbsolute, join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { run } from "../src/command.js"
import { readDiagramData, type DataRow } from "../src/core/data.js"
import { pendingMarks } from "../src/core/scaffold.js"
import type { UnreadReason } from "../src/read/code.js"
import { readNotImplementedMarks } from "../src/read/scaffold.js"
import { parseScenesSource } from "../src/read/scenes.js"
import { ROOT } from "./helpers.js"

/**
 * 規約の文（rules/typescript.md）の例を、読み手に流す（SPEC 4.9 節）。
 * 例のコードブロックの、すぐ前の行の印 `<!-- example: <例の名前> <good|bad|common> <ファイルの道> -->` を読み、
 * 例ごとに、common のファイルと合わせて、一時のフォルダに書き、`visualize` に流す
 */

const RULES = join(ROOT, "rules", "typescript.md")

type Kind = "good" | "bad" | "common"

interface Block {
  readonly name: string
  readonly kind: Kind
  readonly path: string
  readonly code: string
  /** 印の行（1 から数える） */
  readonly line: number
}

const MARK = /^<!-- example: (\S+) (good|bad|common) (\S+) -->$/

/** 印のあるコードブロックを、書かれた順に取り出す。印のすぐ次の行が、コードブロックの始まりでなければ、誤り */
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

/**
 * 例ごとの、望む結果。どの例も、`pending`（`check` が数える「まだ書いていない」の印の数。SPEC 8.4 節）を見る。
 * 書かなければ 0
 */
type Expected = { readonly pending?: number } & (
  | {
      readonly kind: "good"
      /** 線（元と先）。記号は `<種類>:<名前>`（名前は、図の名前か、シーンの鍵） */
      readonly edges?: readonly (readonly [string, string])[]
      /** 記号（`<種類>:<名前>`） */
      readonly nodes?: readonly string[]
    }
  | {
      readonly kind: "bad"
      /** 読めなかった式の理由（出る順） */
      readonly unread?: readonly UnreadReason[]
      /** 警告に含まれる文字 */
      readonly warning?: string
    }
)

/** 例の、Scenes のファイル（設定のファイルの無い例。無ければ、lendBook） */
const LEND_BOOK = "src/domain/usecases/library/lendBook.ts"

const EXPECTED: Readonly<Record<string, Expected & { readonly usecases?: readonly string[] }>> = {
  // 1. シーンを作るのは、処理の中か、そこから呼ぶ、同じファイルの関数の中だけ
  "handler-makes-scene": {
    kind: "good",
    edges: [
      [
        "control:システムは貸出の上限を確かめる",
        "control:上限に達していない場合_システムは貸出を記録する"
      ],
      [
        "control:システムは貸出の上限を確かめる",
        "control:上限に達している場合_システムは返却を促す"
      ],
      [
        "control:上限に達していない場合_システムは貸出を記録する",
        "control:システムは貸出の完了を表示する"
      ],
      [
        "control:上限に達している場合_システムは返却を促す",
        "control:システムは返却のお願いを表示する"
      ]
    ]
  },
  "scene-in-other-file": { kind: "bad", unread: ["no-table"] },
  "scene-in-default-argument": { kind: "bad", unread: ["unreached"] },
  "scene-in-call-result": { kind: "bad", unread: ["unreached"] },
  // 2. 処理の鍵は、keys の別名で書く
  "key-alias": {
    kind: "good",
    edges: [
      [
        "control:上限に達している場合_システムは返却を促す",
        "control:システムは返却のお願いを表示する"
      ]
    ]
  },
  "key-as-text": { kind: "bad", unread: ["unreadable-key"] },
  // 3. 処理の外でシーンを作ってよいのは、入口として渡したファイルの中だけ
  "entry-file-makes-scene": {
    kind: "good",
    nodes: ["actor:メールのサービス", "boundary:Mail"],
    edges: [["boundary:Mail", "control:システムは届かなかった知らせを記録する"]]
  },
  "scene-outside-entry": {
    kind: "bad",
    unread: ["no-table"],
    usecases: ["src/domain/usecases/library/remindOverdue.ts"]
  },
  // 6. 画面は、trigger(R.<領域>.<ユースケース>.<コース>.<シーン>(…)) で始める
  // 6 と 8（画面のファイルと、画面の一覧）
  "book-page": {
    kind: "good",
    edges: [["boundary:本の詳細", "control:システムは貸出の上限を確かめる"]]
  },
  "trigger-without-usecase": {
    kind: "bad",
    warning: "cannot tell the use case from the trigger argument"
  },
  // 7. goals で画面を移るときは、navigateTo(Boundaries.X)
  "navigate-to-boundary": {
    kind: "good",
    edges: [
      ["control:システムは貸出の完了を表示する", "boundary:貸出の完了"],
      ["control:システムは返却のお願いを表示する", "boundary:借りている本"]
    ]
  },
  // 9. 画面の外の入口は、入るシーンを、データで書き、入口として渡す
  "entry-data": {
    kind: "good",
    nodes: ["actor:サービス", "boundary:Timer"],
    edges: [["actor:サービス", "boundary:Timer"]]
  },
  "entry-scene-lookup": {
    kind: "bad",
    warning: "cannot read the scene of the entry (Timer) of remindOverdue"
  },
  // 10. 注記の使い方。分岐は、定義の @next で書く
  annotations: {
    kind: "good",
    usecases: ["src/domain/usecases/library/returnBook.ts"],
    nodes: ["actor:司書", "boundary:返却カウンター", "entity:本"],
    edges: [
      ["actor:司書", "boundary:返却カウンター"],
      ["control:システムは返却を記録する", "control:システムは返却の完了を表示する"]
    ]
  },
  "next-as-escape": {
    kind: "bad",
    usecases: ["src/domain/usecases/library/renewLoan.ts"],
    unread: ["no-table"]
  },
  // 11. 主語は、一覧にあるものを書く。goals の主語は、システムの側。英語の名前は、キャメルケースと _ で書く
  "subjects-in-config": {
    kind: "good",
    nodes: ["actor:司書"],
    edges: [
      ["actor:司書", "control:司書は本を棚に戻す"],
      ["control:司書は本を棚に戻す", "control:システムは本の場所を記録する"]
    ]
  },
  "english-scene-names": {
    kind: "good",
    usecases: ["src/domain/usecases/library/reserveBook.ts"],
    nodes: ["actor:User", "boundary:ReservePage", "boundary:(same screen)"],
    edges: [
      ["actor:User", "boundary:ReservePage"],
      ["boundary:ReservePage", "control:backendChecksQueue"],
      ["control:backendChecksQueue", "control:queueIsOpen_backendAddsReservation"],
      ["control:backendChecksQueue", "control:queueIsFull_backendRejectsReservation"]
    ]
  },
  "subject-not-listed": {
    kind: "bad",
    usecases: ["src/domain/usecases/library/renewCard.ts"],
    warning: 'the subject "ユーザー" is not in the list; add it to subjects in the config'
  },
  "goal-subject-actor": {
    kind: "bad",
    usecases: ["src/domain/usecases/library/expireHold.ts"],
    warning:
      'goals/サービスは取り置きを取り消す: the subject of a goals scene is an actor (サービス); change it to "バックエンドは" or "フロントエンドは"'
  },
  // 12. 雛形のガワは、次のシーンへの return に書き換える
  "shell-to-return": {
    kind: "good",
    edges: [
      [
        "control:システムは貸出の上限を確かめる",
        "control:上限に達していない場合_システムは貸出を記録する"
      ],
      [
        "control:システムは貸出の上限を確かめる",
        "control:上限に達している場合_システムは返却を促す"
      ],
      [
        "control:上限に達していない場合_システムは貸出を記録する",
        "control:システムは貸出の完了を表示する"
      ],
      [
        "control:上限に達している場合_システムは返却を促す",
        "control:システムは返却のお願いを表示する"
      ]
    ]
  },
  "shell-left": { kind: "bad", pending: 4 },
  "shell-mark-changed": { kind: "bad", pending: 0 },
  // 13. 全部の Scenario に、static authorizations を、物の書き方で、じかに書く
  "authorizations-in-scenario": {
    kind: "good",
    usecases: ["src/domain/usecases/library/holdBook.ts"]
  },
  "authorizations-missing": {
    kind: "bad",
    usecases: ["src/domain/usecases/library/holdBook.ts"],
    warning: "HoldBookScenario: no static authorizations"
  }
}

/** 画面の一覧が見つからない警告 */
const NO_VIEWS = 'the screen list "Views" is not found in --source'

const UNREAD_TEXT: Readonly<Record<UnreadReason, RegExp>> = {
  "no-table": /this file has no handler table for \S+$/,
  unreached: /inside a function that no handler reaches \(the file has a handler table\)$/,
  "unreadable-key": /inside a handler whose key cannot be read/,
  // Java の理由（rules/java.md の試験は test/rules-java.test.ts）
  "no-usecase-name": /the scene is made without the use case and course names/,
  "outside-behavior": /outside the behavior class \(\S+\)$/,
  "field-lambda": /inside a field \(a lambda, for example\) of the behavior class$/,
  "unreached-method": /inside the behavior class, but in a method that no scene method reaches$/
}

interface Outcome {
  readonly warnings: readonly string[]
  readonly unread: readonly UnreadReason[]
  readonly rows: readonly DataRow[]
  readonly code: number
  readonly stderr: string
  /** `check` が数える「まだ書いていない」の印の数（src の中。定義に合うものだけ） */
  readonly pending: number
}

/** 標準エラーの、読めなかった式の一覧から、理由を、出た順に */
function unreadOf(stderr: string): UnreadReason[] {
  const lines = stderr.split("\n")
  const start = lines.findIndex((l) => l.startsWith("unread scene expressions ("))
  if (start < 0) return []
  const reasons: UnreadReason[] = []
  for (const line of lines.slice(start + 1)) {
    if (!line.startsWith("  ")) break
    if (line.startsWith("    [HINT]:")) continue
    const reason = (Object.keys(UNREAD_TEXT) as UnreadReason[]).find((r) =>
      UNREAD_TEXT[r].test(line)
    )
    if (reason === undefined) throw new Error(`理由が読めない: ${line}`)
    reasons.push(reason)
  }
  return reasons
}

/** 例のファイルを書いて、visualize に流す */
function runExample(dir: string, files: readonly Block[], usecases: readonly string[]): Outcome {
  for (const f of files) {
    const path = join(dir, f.path)
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, f.code, "utf8")
  }
  const config = files.some((f) => f.path === "robustive.config.ts")
  const out = join(dir, "diagrams")
  const args = config
    ? ["visualize", "--config", join(dir, "robustive.config.ts")]
    : [
        "visualize",
        ...usecases.map((u) => join(dir, u)),
        "--source",
        join(dir, "src"),
        "--project",
        join(dir, "tsconfig.json"),
        "--out",
        out
      ]
  const stderr: string[] = []
  const code = run(args, {
    stdout: () => {},
    stderr: (t) => stderr.push(t),
    now: () => "2026-01-01 00:00",
    git: () => null,
    cwd: () => dir
  })
  const text = stderr.join("")
  // check と同じ数え方（SPEC 8.4 節）。ドメインは、定義のファイルのあるフォルダの名前
  const sources = files.filter((f) => /^src\/.*\.tsx?$/.test(f.path)).map((f) => join(dir, f.path))
  const pending = pendingMarks(
    readNotImplementedMarks(sources),
    usecases.flatMap((u) => {
      const path = join(dir, u)
      return parseScenesSource(path, readFileSync(path, "utf8")).usecases.map((usecase) => ({
        domain: basename(dirname(path)),
        usecase
      }))
    })
  ).length
  const rows = readdirSync(out)
    .filter((f) => f.endsWith(".robustive.svg"))
    .sort()
    .flatMap((f) => readDiagramData(readFileSync(join(out, f), "utf8"))?.rows ?? [])
  return {
    warnings: text.split("\n").filter((l) => l.startsWith("[WARN]: ")),
    unread: unreadOf(text),
    rows,
    code,
    stderr: text,
    pending
  }
}

/** 記号の名前（`<種類>:<図の名前>` と `<種類>:<id の名前>`） */
function namesOf(row: DataRow): string[] {
  const idName = row.id
    .slice(row.id.indexOf(":") + 1)
    .replace(/^[a-z]+\//, "")
    .replace(/@.*$/, "")
  return [`${row.kind}:${idName}`, ...(row.label === undefined ? [] : [`${row.kind}:${row.label}`])]
}

const text = readFileSync(RULES, "utf8")
const blocks = extractBlocks(text)
const common = blocks.filter((b) => b.kind === "common")
const examples = new Map<string, Block[]>()
for (const b of blocks.filter((b) => b.kind !== "common")) {
  examples.set(b.name, [...(examples.get(b.name) ?? []), b])
}

describe("規約の文の印（rules/typescript.md）", () => {
  it("例の名前と、試験の表の名前が、過不足なく合う", () => {
    expect([...examples.keys()].sort()).toEqual(Object.keys(EXPECTED).sort())
  })

  it("1 つの例は、good か bad のどちらか。表の種類と合う", () => {
    for (const [name, list] of examples) {
      expect(new Set(list.map((b) => b.kind)), name).toEqual(new Set([EXPECTED[name]?.kind]))
    }
  })

  it("ファイルの道は、根からの相対の道。1 つの例と common で、重ならない", () => {
    for (const [name, list] of examples) {
      const paths = [...common, ...list].map((b) => b.path)
      expect(new Set(paths).size, name).toBe(paths.length)
      for (const p of paths) expect(isAbsolute(p) || p.split("/").includes(".."), p).toBe(false)
    }
  })

  it("印のあるコードは、略さない（… を含まない）", () => {
    for (const b of blocks) {
      // 雛形が、次のシーンの注釈に書く `…`（`//` の行）は、略したコードでない
      const code = b.code
        .split("\n")
        .filter((l) => !l.trimStart().startsWith("//"))
        .join("\n")
      expect(code.includes("…"), `${RULES}:${b.line}`).toBe(false)
    }
  })
})

describe("規約の文の例を、読み手に流す", () => {
  const root = mkdtempSync(join(tmpdir(), "robustive-rules-"))
  afterAll(() => rmSync(root, { recursive: true, force: true }))

  for (const [name, list] of examples) {
    const expected = EXPECTED[name]
    if (expected === undefined) continue
    const dir = join(root, name)
    it(`${name}（${expected.kind}）`, () => {
      const r = runExample(dir, [...common, ...list], expected.usecases ?? [LEND_BOOK])
      expect(r.code, r.stderr).toBe(0)
      expect(r.pending, "まだ書いていない印の数").toBe(expected.pending ?? 0)
      if (expected.kind === "good") {
        expect(r.unread, r.stderr).toEqual([])
        // 画面の一覧を持たない例（画面の無い例）では、一覧が見つからない警告は、その例に関わらない
        const hasViews = list.some((b) => /\bconst Views\b/.test(b.code))
        const related = r.warnings.filter((w) => hasViews || !w.includes(NO_VIEWS))
        expect(related, r.stderr).toEqual([])
        const has = (n: string) => r.rows.some((row) => namesOf(row).includes(n))
        for (const n of expected.nodes ?? []) expect(has(n), n).toBe(true)
        for (const [from, to] of expected.edges ?? []) {
          const found = r.rows.some(
            (row) =>
              row.kind === "edge" &&
              r.rows.some((a) => a.id === row.from && namesOf(a).includes(from)) &&
              r.rows.some((b) => b.id === row.to && namesOf(b).includes(to))
          )
          expect(found, `${from} から ${to} へ`).toBe(true)
        }
      } else {
        expect(r.unread, r.stderr).toEqual(expected.unread ?? [])
        if (expected.warning !== undefined) {
          expect(
            r.warnings.some((w) => w.includes(expected.warning ?? "")),
            r.stderr
          ).toBe(true)
        }
      }
    })
  }
})
