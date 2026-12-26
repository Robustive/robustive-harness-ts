import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync
} from "node:fs"
import { tmpdir } from "node:os"
import { join, relative } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { run, type Io } from "../src/command.js"
import {
  addDependencies,
  CLAUDE_BEGIN,
  CLAUDE_BROKEN_MESSAGE,
  CLAUDE_END,
  claudeSection,
  INIT_QUESTIONS,
  INIT_TSCONFIG,
  mergeClaudeSection,
  packageManagerOf,
  addedNote,
  NPM_TEST_PLACEHOLDER,
  RULES_FILE,
  RULES_FILE_DEFINITIONS,
  RULES_FILE_JAVA,
  SKILL_DIR,
  SKILL_FILES,
  type ClaudeSectionInput,
  type RulesSource
} from "../src/core/index.js"
import { loadConfig } from "../src/read/config.js"

const dir = mkdtempSync(join(tmpdir(), "robustive-init-"))
afterAll(() => rmSync(dir, { recursive: true, force: true }))

let count = 0
function freshDir(): string {
  const d = join(dir, `case${++count}`)
  mkdirSync(d, { recursive: true })
  return d
}

function write(path: string, text: string): string {
  mkdirSync(join(path, ".."), { recursive: true })
  writeFileSync(path, text)
  return path
}

/** 試験の規約の文（実物の rules/*.md は、変わりうるので、差し替える） */
const SOURCE: RulesSource = {
  name: "@robustive/robustive-harness-ts",
  version: "9.9.9",
  text: "# 決まり\n\n- 1 つ目\n"
}

/** 端末のふり: 答えを順に返し、訊いた文を覚える */
function asker(answers: readonly (string | null)[]) {
  const asked: string[] = []
  let i = 0
  return { asked, ask: (q: string) => (asked.push(q), answers[i++] ?? null) }
}

/** real なら、規約の文を差し替えない（パッケージの中の実物を読む） */
function runIn(cwd: string, argv: string[], extra: Partial<Io> = {}, real = false) {
  const stdout: string[] = []
  const stderr: string[] = []
  const io: Io = {
    stdout: (t) => stdout.push(t),
    stderr: (t) => stderr.push(t),
    now: () => "2026-12-15 00:00 +09:00",
    git: () => null,
    cwd: () => cwd,
    ...(real ? {} : { rulesSource: () => SOURCE }),
    ...extra
  }
  const code = run(argv, io)
  return { code, stdout: stdout.join(""), stderr: stderr.join("") }
}

/** 流したフォルダから見た道を、出力の道（今のフォルダから見た道）にする */
const shown = (d: string, p: string): string => relative(process.cwd(), join(d, p))

/** フォルダの下の全部のファイル（道 → 中身） */
function snapshot(root: string): Map<string, string> {
  const out = new Map<string, string>()
  const walk = (d: string): void => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, e.name)
      if (e.isDirectory()) {
        out.set(`${relative(root, p)}/`, "")
        walk(p)
      } else out.set(relative(root, p), readFileSync(p, "utf8"))
    }
  }
  walk(root)
  return out
}

/** 試験の定義（このリポジトリのために書いた、小さなもの） */
const ORDER_SCENES = `export const OrderScenes = {
  basics: { ユーザは押す: empty, バックエンドは確かめる: empty },
  alternatives: {},
  goals: { フロントエンドは出す: empty }
} satisfies Scenes
export type OrderScenes = typeof OrderScenes
export class OrderScenario extends Scenario<OrderScenes, ResponseDirective> {
  static readonly scenes = OrderScenes
  static readonly authorizations = {
    authenticatedUser: { basics: ["ユーザは押す", "バックエンドは確かめる"] }
  }
}
`

/**
 * init のあと、定義を 1 つ置き、scaffold を流す（init の置いた登録の表があるので、check は、表の古さを見る。scaffold が
 * 作り直す）
 */
function addOrder(d: string): void {
  write(join(d, "src/domain/usecases/shop/order.ts"), ORDER_SCENES)
  expect(runIn(d, ["scaffold"]).code).toBe(0)
}

/** init が置く土台のファイル（init.md の 6 節の表の順。バックエンドが TypeScript のとき） */
const BASE_FILES_TS = [
  "src/domain/actors/index.ts",
  "src/domain/usecases/index.ts",
  "src/domain/usecases/directive.ts",
  "src/domain/usecases/requirements.generated.ts",
  "src/domain/usecases/signIn.generated.ts",
  "src/implementation/frontend-shared/choreographies.generated.ts",
  "src/implementation/backend/choreographies.generated.ts",
  "src/implementation/shared/scenarioDelegate.ts",
  "src/implementation/shared/handOverToBackend.ts",
  "src/implementation/shared/endpoints.ts",
  "src/implementation/frontend-shared/choreographies/context.ts",
  "src/implementation/frontend-shared/handOverToBackend.ts",
  "src/implementation/frontend-shared/service.ts",
  "src/implementation/backend/usecaseApi.ts",
  "src/implementation/backend/dependencies.ts",
  "src/implementation/test/support/scenario.ts"
]

/** フロントの届け口（バックエンドが Java のときだけ置く。java-usecase-api.md の 9 節） */
const HTTP_BACKEND_PORT = "src/implementation/frontend-shared/httpBackendPort.ts"

/** init と rules sync が置く、規約の写しとスキル（流したフォルダから見た道。TypeScript のとき） */
const COPIES_TS = [
  `.claude/rules/${RULES_FILE}`,
  `.claude/rules/${RULES_FILE_DEFINITIONS}`,
  ...SKILL_FILES.map((f) => `${SKILL_DIR}/${f}`)
]

/** バックエンドが Java のときの土台（バックエンドの表、口、依存の組み立て、試験の支えを置かない） */
const BASE_FILES_JAVA = BASE_FILES_TS.filter(
  (p) => !p.startsWith("src/implementation/backend/") && !p.includes("/test/")
)

const NPM_PACKAGE = `{
  "name": "app",
  "version": "1.0.0",
  "main": "index.js",
  "scripts": {
    "test": "echo \\"Error: no test specified\\" && exit 1"
  },
  "license": "ISC"
}
`

describe("init: まっさらの形（package.json だけ。init.md の 3 節、10 節）", () => {
  it("依存を足し、tsconfig、設定、フォルダ、規約の写し、CLAUDE.md を作る", () => {
    const d = freshDir()
    write(join(d, "package.json"), NPM_PACKAGE)
    const r = runIn(d, ["init"])
    expect(r.stderr).toBe("")
    expect(r.code).toBe(0)
    expect(r.stdout).toBe(
      [
        "# init",
        "",
        `[rewrite]: ${shown(d, "package.json")} (added @robustive/robustive-ts ^1.5.0, typescript ^5.9.0, vitest ^5.1.0; set scripts.test to "vitest run --passWithNoTests")`,
        `[gen]: ${shown(d, "tsconfig.json")}`,
        `[gen]: ${shown(d, "robustive.config.ts")}`,
        `[gen]: ${shown(d, "src/domain/usecases")}/`,
        ...BASE_FILES_TS.map((p) => `[gen]: ${shown(d, p)}`),
        ...COPIES_TS.map((p) => `[gen]: ${shown(d, p)}`),
        `[gen]: ${shown(d, "CLAUDE.md")}`,
        "",
        "[gen] 27, [rewrite] 1, [exists] 0",
        '[INFO]: Run "npm install" to install the added dependencies',
        ""
      ].join("\n")
    )
    const pkg = readFileSync(join(d, "package.json"), "utf8")
    expect(pkg).toBe(`{
  "name": "app",
  "version": "1.0.0",
  "main": "index.js",
  "scripts": {
    "test": "vitest run --passWithNoTests"
  },
  "license": "ISC",
  "dependencies": {
    "@robustive/robustive-ts": "^1.5.0"
  },
  "devDependencies": {
    "typescript": "^5.9.0",
    "vitest": "^5.1.0"
  }
}
`)
    expect(readFileSync(join(d, "tsconfig.json"), "utf8")).toBe(INIT_TSCONFIG)
    expect(statSync(join(d, "src/domain/usecases")).isDirectory()).toBe(true)
    const claude = readFileSync(join(d, "CLAUDE.md"), "utf8")
    expect(claude.startsWith(`${CLAUDE_BEGIN}\n`)).toBe(true)
    expect(claude.endsWith(`${CLAUDE_END}\n`)).toBe(true)
    expect(claude).toContain("`npx robustive check`")
    expect(claude).toContain(`.claude/rules/${RULES_FILE}`)
    // スキルは、init が置くので、いつも案内する
    expect(claude).toContain("`.claude/skills/robustive/`")
    // 規約の写しを、役目（ドメインと実装）で案内し、どの paths にも当たらない画面の側の .ts は、実装の規約へ（init.md の 8 節）
    expect(claude).toContain(
      `ドメイン（\`src/domain\`）と、リポジトリの実装（\`src/dependencies\`）の規約は \`.claude/rules/${RULES_FILE_DEFINITIONS}\`、実装の規約は \`.claude/rules/${RULES_FILE}\`。`
    )
    expect(claude).toContain("| リポジトリの実装（DB を読む・書くコード） | `src/dependencies` |\n")
    expect(claude).toContain(
      `- 画面の側の \`.ts\`（\`src/main.ts\`、ルーターなど。どの規約の \`paths\` にも当たらない）で、ユースケースを始める・画面を移るコードを書くときは、実装の規約の写し（\`.claude/rules/${RULES_FILE}\`）を読む。\n`
    )
    // 定義のための規約の写しは、rules.paths.definitions の前書きつき
    expect(
      readFileSync(join(d, ".claude/rules", RULES_FILE_DEFINITIONS), "utf8").startsWith(
        '---\npaths:\n  - "src/domain/**/*.ts"\n  - "src/dependencies/**/*.ts"\n---\n'
      )
    ).toBe(true)
    // スキルの入口は、前書きが初めの行で、その下に生成物のコメント
    const skill = readFileSync(join(d, SKILL_DIR, "SKILL.md"), "utf8")
    expect(skill.startsWith("---\nname: robustive\ndescription: ")).toBe(true)
    expect(skill).toContain("---\n\n<!-- @robustive/robustive-harness-ts ")
    // 写しは、設定の rules.paths の前書きつき
    const copy = readFileSync(join(d, ".claude/rules", RULES_FILE), "utf8")
    expect(
      copy.startsWith(
        '---\npaths:\n  - "src/implementation/**/*.ts"\n  - "src/presentation/**/*.ts"\n  - "src/**/*.tsx"\n  - "src/**/*.vue"\n---\n'
      )
    ).toBe(true)
  })

  it("作った robustive.config.ts を、道具の設定の読み手が読める", () => {
    const d = freshDir()
    write(join(d, "package.json"), NPM_PACKAGE)
    expect(runIn(d, ["init"]).code).toBe(0)
    const config = loadConfig(join(d, "robustive.config.ts"))
    expect(config).toEqual({
      usecases: "src/domain/usecases",
      source: ["src"],
      project: "tsconfig.json",
      out: "diagrams",
      architecture: "client-server",
      subjects: {
        actors: {
          nobody: { name: "ゲスト", signsInAs: "authenticatedUser" },
          authenticatedUser: "ユーザ"
        }
      },
      rules: {
        paths: {
          typescript: [
            "src/implementation/**/*.ts",
            "src/presentation/**/*.ts",
            "src/**/*.tsx",
            "src/**/*.vue"
          ],
          definitions: ["src/domain/**/*.ts", "src/dependencies/**/*.ts"]
        }
      }
    })
  })

  it("--lang en: 設定に language と英語のアクターの名前、CLAUDE.md の英語の節。規約は日本語のまま写すと言う", () => {
    const d = freshDir()
    write(join(d, "package.json"), NPM_PACKAGE)
    const r = runIn(d, ["init", "--lang", "en"])
    expect(r.stderr).toBe("")
    expect(r.code).toBe(0)
    expect(
      r.stdout.endsWith(
        [
          '[INFO]: Run "npm install" to install the added dependencies',
          `[INFO]: the implementation rules (${RULES_FILE}) are available in Japanese only for now`,
          ""
        ].join("\n")
      )
    ).toBe(true)
    expect(readFileSync(join(d, "robustive.config.ts"), "utf8"))
      .toBe(`import { defineConfig } from "@robustive/robustive-harness-ts"

export default defineConfig({
  language: "en",
  usecases: "src/domain/usecases",
  source: ["src"],
  project: "tsconfig.json",
  out: "diagrams",
  architecture: "client-server",
  subjects: { actors: { nobody: { name: "Guest", signsInAs: "authenticatedUser" }, authenticatedUser: "User" } },
  rules: {
    paths: {
      typescript: [
        "src/implementation/**/*.ts",
        "src/presentation/**/*.ts",
        "src/**/*.tsx",
        "src/**/*.vue"
      ],
      definitions: ["src/domain/**/*.ts", "src/dependencies/**/*.ts"]
    }
  }
})
`)
    expect(loadConfig(join(d, "robustive.config.ts")).language).toBe("en")
    const claude = readFileSync(join(d, "CLAUDE.md"), "utf8")
    expect(claude).toContain("\n## Robustive-driven development\n")
    expect(claude).not.toContain("robustive 駆動開発")
    expect(claude).toContain(
      `the rules for the domain (\`src/domain\`) and the repository implementations (\`src/dependencies\`) are \`.claude/rules/${RULES_FILE_DEFINITIONS}\``
    )
    expect(claude).toContain("in a screen-side `.ts` file (`src/main.ts`, the router and the like;")
    expect(claude.startsWith(`${CLAUDE_BEGIN}\n`)).toBe(true)
    expect(claude.endsWith(`${CLAUDE_END}\n`)).toBe(true)
    // 規約の写しは、日本語のまま（rules sync と同じもの）
    expect(readFileSync(join(d, ".claude/rules", RULES_FILE), "utf8")).toContain(SOURCE.text)
    // 定義のための規約と、スキルは、英語の版（生成物のコメントも英語）
    expect(readFileSync(join(d, ".claude/rules", RULES_FILE_DEFINITIONS), "utf8")).toContain(
      "<!-- A copy of the rules from @robustive/robustive-harness-ts 9.9.9 (generated)."
    )
    expect(readFileSync(join(d, SKILL_DIR, "SKILL.md"), "utf8")).toContain(
      "# Procedures for robustive-driven development"
    )
    // rules sync も、同じ知らせを言う。check は 0（英語の節も、古くない）
    const sync = runIn(d, ["rules", "sync"])
    expect(sync.code).toBe(0)
    expect(sync.stdout).toBe(
      [
        ...COPIES_TS.map((p) => `[exists]: ${shown(d, p)}`),
        `[exists]: ${shown(d, "CLAUDE.md")}`,
        `[INFO]: the implementation rules (${RULES_FILE}) are available in Japanese only for now`,
        ""
      ].join("\n")
    )
    expect(runIn(d, ["check"]).code).toBe(0)
    // 2 度めは、設定の language を使い、--lang を見ない
    expect(runIn(d, ["init", "--lang", "ja"]).stdout).toContain("Japanese only")
  })

  it("Java で en なら、知らせに 2 つの写しを並べる", () => {
    const d = freshDir()
    write(join(d, "package.json"), NPM_PACKAGE)
    const r = runIn(d, ["init", "--lang=en", "--backend", "java", "--base-package", "com.example"])
    expect(r.code).toBe(0)
    expect(r.stdout).toContain(
      `[INFO]: the implementation rules (${RULES_FILE}, ${RULES_FILE_JAVA}) are available in Japanese only for now\n`
    )
  })

  it("英語の節は、日本語の節と同じ項目（行の数が同じ。表の行、箇条の数も同じ）", () => {
    const input: ClaudeSectionInput = {
      command: "npx robustive",
      usecases: ["src/domain/usecases"],
      out: "diagrams",
      behaviors: "b",
      frontendChoreographies: "f",
      backendChoreographies: null,
      java: {
        contract: "contract/scenes.json",
        domainGenerated: "dg",
        implementationGenerated: "ig",
        implementationMain: "im",
        usecaseApi: null,
        buildRoot: null
      },
      actors: "src/domain/actors/index.ts",
      endpoints: "src/implementation/shared/endpoints.ts",
      httpBackendPort: "src/implementation/frontend-shared/httpBackendPort.ts",
      usecaseApi: "api.ts",
      actorResolver: "src/implementation/backend/actorResolver.ts",
      scenarioSupport: "support.ts",
      repositories: "src/dependencies",
      rules: [".claude/rules/a.md", ".claude/rules/b.md"],
      skill: ".claude/skills/robustive"
    }
    const ja = claudeSection(input).split("\n")
    const en = claudeSection({ ...input, language: "en" }).split("\n")
    expect(en.length).toBe(ja.length)
    const shape = (l: string): string =>
      l.startsWith("|")
        ? "|"
        : l.startsWith("- ")
          ? "-"
          : l.startsWith("#")
            ? l.replace(/[^#]/g, "")
            : l === ""
              ? ""
              : "x"
    expect(en.map(shape)).toEqual(ja.map(shape))
    // 道と命令は、どちらにも同じに出る
    for (const token of [
      "`npx robustive check`",
      "`dg/`",
      "`ig/`",
      "`contract/scenes.json`",
      "`im`",
      "`.claude/skills/robustive/`",
      "`.claude/rules/a.md`",
      "`src/domain/actors/index.ts`",
      "`src/implementation/shared/endpoints.ts`",
      "`api.ts`",
      "`support.ts`"
    ]) {
      expect(en.join("\n")).toContain(token)
    }
    // プロダクトの言語を、はっきり書く（init.md の 8 節）
    expect(ja).toContain("シーンの名前と、コードの注釈は、日本語で書く。")
    expect(en).toContain("Write scene names and code comments in English.")
  })

  it("2 度流しても同じ結果（2 度めは全部 [exists]、ファイルは 1 バイトも変わらない）", () => {
    const d = freshDir()
    write(join(d, "package.json"), NPM_PACKAGE)
    expect(runIn(d, ["init"]).code).toBe(0)
    const before = snapshot(d)
    const r = runIn(d, ["init"])
    expect(r.code).toBe(0)
    expect(r.stdout).toBe(
      [
        "# init",
        "",
        `[exists]: ${shown(d, "package.json")}`,
        `[exists]: ${shown(d, "tsconfig.json")}`,
        `[exists]: ${shown(d, "robustive.config.ts")}`,
        `[exists]: ${shown(d, "src/domain/usecases")}/`,
        ...BASE_FILES_TS.map((p) => `[exists]: ${shown(d, p)}`),
        ...COPIES_TS.map((p) => `[exists]: ${shown(d, p)}`),
        `[exists]: ${shown(d, "CLAUDE.md")}`,
        "",
        "[gen] 0, [rewrite] 0, [exists] 28",
        ""
      ].join("\n")
    )
    expect(snapshot(d)).toEqual(before)
  })

  it("init のあと: rules check は 0。check は、定義が 1 つも無くても、止めずに言い、0 で終わる（config-file.md の 2 節）", () => {
    const d = freshDir()
    write(join(d, "package.json"), NPM_PACKAGE)
    expect(runIn(d, ["init"]).code).toBe(0)
    const rc = runIn(d, ["rules", "check"])
    expect(rc.code).toBe(0)
    const oks = [
      `[ok]: ${shown(d, `.claude/rules/${RULES_FILE}`)}`,
      `[ok]: ${shown(d, `.claude/rules/${RULES_FILE_DEFINITIONS}`)}`,
      `[ok]: ${shown(d, SKILL_DIR)}/`,
      `[ok]: ${shown(d, "CLAUDE.md")}`
    ]
    expect(rc.stdout).toBe(`${oks.join("\n")}\n`)
    const c = runIn(d, ["check"])
    // 画面の一覧が無い、という警告も出さない（図を読まない）
    expect(c.stderr).toBe("")
    expect(c.stdout).toBe(
      [`[INFO]: no use case definitions yet (${shown(d, "src/domain/usecases")})`, ...oks, ""].join(
        "\n"
      )
    )
    expect(c.code).toBe(0)
    // 定義が無くても、規約の写しとスキルの古さは見る（1）
    write(join(d, SKILL_DIR, "diagram.md"), "x")
    const skill = runIn(d, ["check"])
    expect(skill.code).toBe(1)
    expect(skill.stderr).toBe(
      `[ERROR]: ${shown(d, `${SKILL_DIR}/diagram.md`)}: the skill copy differs from the current skill text\n[HINT]: run robustive rules sync\n`
    )
    expect(runIn(d, ["rules", "check"]).code).toBe(1)
    // 写し先にある、道具の知らないファイルは、rules sync が消さない
    write(join(d, SKILL_DIR, "mine.md"), "mine")
    expect(runIn(d, ["rules", "sync"]).stdout).toContain(
      `[gen]: ${shown(d, `${SKILL_DIR}/diagram.md`)}\n`
    )
    expect(readFileSync(join(d, SKILL_DIR, "mine.md"), "utf8")).toBe("mine")
    expect(runIn(d, ["check"]).code).toBe(0)
    rmSync(join(d, SKILL_DIR, "SKILL.md"))
    expect(runIn(d, ["check"]).stderr).toContain(`${SKILL_DIR}/SKILL.md: no skill copy`)
    write(join(d, ".claude/rules", RULES_FILE), "x")
    expect(runIn(d, ["check"]).code).toBe(1)
    // visualize と update も、check と同じ 1 行を言って 0（config-file.md の 2 節）
    for (const command of ["visualize", "update"]) {
      const v = runIn(d, [command])
      expect(v.code, command).toBe(0)
      expect(v.stderr, command).toBe("")
      expect(v.stdout, command).toBe(
        `[INFO]: no use case definitions yet (${shown(d, "src/domain/usecases")})\n`
      )
    }
  })

  it("init のあと、定義を 1 つ置き、scaffold を流せば、check が 0 で通る（実物の規約の文でも）", () => {
    for (const real of [false, true]) {
      const d = freshDir()
      write(join(d, "package.json"), NPM_PACKAGE)
      expect(runIn(d, ["init"], {}, real).code).toBe(0)
      write(join(d, "src/domain/usecases/shop/order.ts"), ORDER_SCENES)
      // 定義を置いただけでは、init の置いた登録の表が古い（check が言う）
      const stale = runIn(d, ["check"], {}, real)
      expect(stale.code).toBe(1)
      expect(stale.stderr).toContain("the registry table is out of date")
      expect(runIn(d, ["scaffold"], {}, real).code).toBe(0)
      const c = runIn(d, ["check"], {}, real)
      expect(c.stderr).not.toContain("[ERROR]")
      expect(c.code).toBe(0)
      expect(c.stdout).toContain(`[ok]: ${shown(d, `.claude/rules/${RULES_FILE}`)}\n`)
      expect(c.stdout).toContain(`[ok]: ${shown(d, "CLAUDE.md")}\n`)
    }
  })
})

describe("init: 見本のユースケース（init.md の 7 節）", () => {
  const EXAMPLE_TS = [
    "src/domain/usecases/notes/addNote.ts",
    "src/implementation/shared/behaviors/notes/addNote.behavior.ts",
    "src/implementation/backend/choreographies/notes/addNote.choreography.ts",
    "src/implementation/frontend-shared/choreographies/notes/addNote.choreography.ts",
    "src/implementation/test/behavior/notes/addNote.behavior.spec.ts"
  ]

  it("--example: 土台のあとに、見本のファイルを 1 つ 1 行で言う。登録の表は、見本を載せた形", () => {
    const d = freshDir()
    write(join(d, "package.json"), NPM_PACKAGE)
    const r = runIn(d, ["init", "--example"])
    expect(r.code).toBe(0)
    const lines = [...BASE_FILES_TS, ...EXAMPLE_TS].map((p) => `[gen]: ${shown(d, p)}`)
    expect(r.stdout).toContain(
      `${lines.join("\n")}\n[gen]: ${shown(d, `.claude/rules/${RULES_FILE}`)}`
    )
    expect(r.stdout).toContain("[gen] 32, [rewrite] 1, [exists] 0\n")
    expect(
      readFileSync(join(d, "src/domain/usecases/requirements.generated.ts"), "utf8")
    ).toContain('import { AddNoteScenario } from "./notes/addNote"')
    // init のあとの scaffold は、何も作らず、表も書き換えない
    const s = runIn(d, ["scaffold"])
    expect(s.code).toBe(0)
    expect(s.stdout).toContain("[gen] 0, [exists] 4, [missing] 0\n")
    expect(s.stdout).not.toContain("[rewrite]")
  })

  it("端末で y と答えれば、見本を置く。Java なら、定義、behavior、フロントの choreography だけ", () => {
    const d = freshDir()
    write(join(d, "package.json"), NPM_PACKAGE)
    const a = asker(["", "", "java", "com.example.app", "y"])
    const r = runIn(d, ["init"], { ask: a.ask })
    expect(r.code).toBe(0)
    for (const p of EXAMPLE_TS) {
      expect(existsSync(join(d, p)), p).toBe(!p.includes("/backend/") && !p.includes("/test/"))
    }
  })

  it("英語なら、見本のシーンの名前は英語（主語の決まり）", () => {
    const d = freshDir()
    write(join(d, "package.json"), NPM_PACKAGE)
    expect(runIn(d, ["init", "--lang", "en", "--example"]).code).toBe(0)
    const definition = readFileSync(join(d, "src/domain/usecases/notes/addNote.ts"), "utf8")
    expect(definition).toContain("    userWritesNote: withValues<{ text: string }>(),\n")
    expect(definition).toContain(
      'authenticatedUser: { basics: ["userWritesNote", "backendRecordsNote"] }'
    )
    expect(definition).not.toMatch(/[぀-ヿ一-鿿]/)
  })
})

describe("init: Vite に似た形（init.md の 3 節）", () => {
  it("もうある tsconfig と画面は触らない。もうある CLAUDE.md の終わりに、空行 1 つを置いて節を足す", () => {
    const d = freshDir()
    write(
      join(d, "package.json"),
      `{
    "name": "vite-app",
    "private": true,
    "type": "module",
    "packageManager": "yarn@4.12.0",
    "dependencies": {
        "vue": "^3.5.0"
    },
    "devDependencies": {
        "vite": "^8.0.0",
        "@vitejs/plugin-vue": "^6.0.0"
    }
}`
    )
    const tsconfig = '{ "files": [], "references": [{ "path": "./tsconfig.app.json" }] }\n'
    write(join(d, "tsconfig.json"), tsconfig)
    write(join(d, "src/App.vue"), "<template><div /></template>\n")
    const own = "# vite-app\n\nこのプロダクトの決まり。\n"
    write(join(d, "CLAUDE.md"), own)
    const r = runIn(d, ["init"])
    expect(r.stderr).toBe("")
    expect(r.code).toBe(0)
    expect(r.stdout).toContain(`[exists]: ${shown(d, "tsconfig.json")}\n`)
    expect(r.stdout).toContain(`[rewrite]: ${shown(d, "CLAUDE.md")}\n`)
    expect(r.stdout).toContain("[gen] 25, [rewrite] 2, [exists] 1\n")
    expect(r.stdout).toContain(
      '(added @robustive/robustive-ts ^1.5.0, typescript ^5.9.0, vitest ^5.1.0; set scripts.test to "vitest run --passWithNoTests")'
    )
    expect(r.stdout).toContain('[INFO]: Run "yarn install" to install the added dependencies\n')
    // 字下げは元の 4 つ。足した欄だけ、鍵を名前の順に並べ直す。ほかの欄の順と中身は、そのまま
    expect(readFileSync(join(d, "package.json"), "utf8")).toBe(`{
    "name": "vite-app",
    "private": true,
    "type": "module",
    "packageManager": "yarn@4.12.0",
    "dependencies": {
        "@robustive/robustive-ts": "^1.5.0",
        "vue": "^3.5.0"
    },
    "devDependencies": {
        "@vitejs/plugin-vue": "^6.0.0",
        "typescript": "^5.9.0",
        "vite": "^8.0.0",
        "vitest": "^5.1.0"
    },
    "scripts": {
        "test": "vitest run --passWithNoTests"
    }
}
`)
    expect(readFileSync(join(d, "tsconfig.json"), "utf8")).toBe(tsconfig)
    expect(readFileSync(join(d, "src/App.vue"), "utf8")).toBe("<template><div /></template>\n")
    const claude = readFileSync(join(d, "CLAUDE.md"), "utf8")
    expect(claude.startsWith(`${own}\n${CLAUDE_BEGIN}\n`)).toBe(true)
    expect(claude).toContain("`yarn robustive scaffold`")
  })

  it("依存がもうあれば、版を触らない（dependencies にも devDependencies にもあり、scripts.test があれば、package.json を書かない）", () => {
    const d = freshDir()
    const pkg = `{
  "name": "app",
  "scripts": { "test": "jest" },
  "dependencies": { "@robustive/robustive-ts": "1.4.0" },
  "devDependencies": { "typescript": "~5.8.0", "vitest": "^3.0.0" }
}
`
    write(join(d, "package.json"), pkg)
    const r = runIn(d, ["init"])
    expect(r.code).toBe(0)
    expect(r.stdout).toContain(`[exists]: ${shown(d, "package.json")}\n`)
    expect(r.stdout).not.toContain("[INFO]")
    expect(readFileSync(join(d, "package.json"), "utf8")).toBe(pkg)
  })

  it("typescript が dependencies にあれば、devDependencies に足さない", () => {
    const r = addDependencies('{"dependencies":{"typescript":"^5.0.0"},"scripts":{"test":"x"}}')
    expect(r).toEqual({
      kind: "ok",
      text: `{
  "dependencies": {
    "@robustive/robustive-ts": "^1.5.0",
    "typescript": "^5.0.0"
  },
  "scripts": {
    "test": "x"
  },
  "devDependencies": {
    "vitest": "^5.1.0"
  }
}
`,
      added: [
        { name: "@robustive/robustive-ts", range: "^1.5.0" },
        { name: "vitest", range: "^5.1.0" }
      ],
      testScript: false
    })
  })

  it("scripts.test: 無ければ足す（鍵を名前の順に）。npm init の置き物なら、その場で置き換える。ほかの中身は触らない", () => {
    const deps = `"dependencies":{"@robustive/robustive-ts":"1"},"devDependencies":{"typescript":"5","vitest":"5"}`
    const none = addDependencies(`{${deps}}`)
    expect(none.kind === "ok" && none.testScript).toBe(true)
    expect(none.kind === "ok" ? none.added : null).toEqual([])
    expect(none.kind === "ok" ? JSON.parse(none.text ?? "{}").scripts : null).toEqual({
      test: "vitest run --passWithNoTests"
    })
    const other = addDependencies(`{"scripts":{"z":"1","build":"tsc"},${deps}}`)
    expect(
      other.kind === "ok" ? Object.entries(JSON.parse(other.text ?? "{}").scripts) : null
    ).toEqual([
      ["build", "tsc"],
      ["test", "vitest run --passWithNoTests"],
      ["z", "1"]
    ])
    const placeholder = addDependencies(
      `{"scripts":{"z":"1","test":${JSON.stringify(NPM_TEST_PLACEHOLDER)},"a":"2"},${deps}}`
    )
    expect(
      placeholder.kind === "ok"
        ? Object.entries(JSON.parse(placeholder.text ?? "{}").scripts)
        : null
    ).toEqual([
      ["z", "1"],
      ["test", "vitest run --passWithNoTests"],
      ["a", "2"]
    ])
    expect(addDependencies(`{"scripts":{"test":"jest"},${deps}}`)).toEqual({
      kind: "ok",
      text: null,
      added: [],
      testScript: false
    })
    expect(addDependencies(`{"scripts":[],${deps}}`)).toEqual({
      kind: "error",
      message: "package.json: scripts is not an object"
    })
    // 言う文: scripts だけを変えたときは、それだけ
    expect(addedNote([], true)).toBe('set scripts.test to "vitest run --passWithNoTests"')
  })
})

describe("init: package.json が無い・読めない（init.md の 1 節、3 節）", () => {
  it("無ければ、何も書かずに 2", () => {
    const d = freshDir()
    const r = runIn(d, ["init"])
    expect(r.code).toBe(2)
    expect(r.stderr).toBe('[ERROR]: package.json not found (run "npm init" or "yarn init" first)\n')
    expect(readdirSync(d)).toEqual([])
  })

  it("JSON として読めなければ、何も書かずに 2", () => {
    const d = freshDir()
    write(join(d, "package.json"), "{ name: app }\n")
    const r = runIn(d, ["init"])
    expect(r.code).toBe(2)
    expect(r.stderr).toBe("[ERROR]: package.json is not valid JSON\n")
    expect(readdirSync(d)).toEqual(["package.json"])
  })

  it("dependencies が物でなければ、何も書かずに 2", () => {
    const d = freshDir()
    write(join(d, "package.json"), '{ "dependencies": [] }\n')
    const r = runIn(d, ["init"])
    expect(r.code).toBe(2)
    expect(r.stderr).toBe("[ERROR]: package.json: dependencies is not an object\n")
  })
})

describe("init: Java（init.md の 5 節）", () => {
  it("--backend java --base-package で、Java の設定と、Java の規約の写しを作る", () => {
    const d = freshDir()
    write(join(d, "package.json"), NPM_PACKAGE)
    const r = runIn(d, ["init", "--backend", "java", "--base-package", "com.example.app"])
    expect(r.stderr).toBe("")
    expect(r.code).toBe(0)
    expect(r.stdout).toContain(`[gen]: ${shown(d, `.claude/rules/${RULES_FILE_JAVA}`)}\n`)
    expect(r.stdout).toContain("[gen] 48, [rewrite] 1, [exists] 0\n")
    // 土台は、バックエンドの口、依存の組み立て、試験の支えを置かない（init.md の 6 節）
    for (const p of BASE_FILES_TS) {
      expect(existsSync(join(d, p)), p).toBe(BASE_FILES_JAVA.includes(p))
    }
    // フロントの届け口は、Java のときだけ置く（java-usecase-api.md の 9 節）
    expect(r.stdout).toContain(`[gen]: ${shown(d, HTTP_BACKEND_PORT)}\n`)
    expect(readFileSync(join(d, "robustive.config.ts"), "utf8"))
      .toBe(`import { defineConfig } from "@robustive/robustive-harness-ts"

export default defineConfig({
  usecases: "src/domain/usecases",
  source: ["src"],
  project: "tsconfig.json",
  out: "diagrams",
  architecture: "client-server",
  subjects: { actors: { nobody: { name: "ゲスト", signsInAs: "authenticatedUser" }, authenticatedUser: "ユーザ" } },
  code: { backend: "java", java: { basePackage: "com.example.app" } },
  rules: {
    paths: {
      typescript: [
        "src/implementation/**/*.ts",
        "src/presentation/**/*.ts",
        "src/**/*.tsx",
        "src/**/*.vue"
      ],
      java: ["java/**/*.java"],
      definitions: ["src/domain/**/*.ts", "src/dependencies/**/*.ts"]
    }
  }
})
`)
    expect(loadConfig(join(d, "robustive.config.ts")).code).toEqual({
      backend: "java",
      java: { basePackage: "com.example.app" }
    })
    const claude = readFileSync(join(d, "CLAUDE.md"), "utf8")
    expect(claude).toContain("java/implementation/src/main/java")
    expect(claude).toContain("contract/scenes.json")
    expect(claude).not.toContain("バックエンドの choreography")
    // 2 度めは、設定から Java と読む（引数が無くても、Java の写しを見る）
    const again = runIn(d, ["init"])
    expect(again.code).toBe(0)
    expect(again.stdout).toContain(`[exists]: ${shown(d, `.claude/rules/${RULES_FILE_JAVA}`)}\n`)
    expect(again.stdout).toContain("[gen] 0, [rewrite] 0, [exists] 49\n")
  })

  it("Java のときは、code.backendApi と code.actorResolver を書いても、口とアクターを決める所の行は出さない", () => {
    const d = freshDir()
    write(join(d, "package.json"), NPM_PACKAGE)
    expect(runIn(d, ["init", "--backend", "java", "--base-package", "com.example"]).code).toBe(0)
    const fresh = readFileSync(join(d, "CLAUDE.md"), "utf8")
    const configFile = join(d, "robustive.config.ts")
    write(
      configFile,
      readFileSync(configFile, "utf8").replace(
        'backend: "java",',
        'backend: "java", backendApi: "src/api", actorResolver: "src/actor.ts",'
      )
    )
    expect(runIn(d, ["rules", "check"]).code).toBe(0)
    expect(readFileSync(join(d, "CLAUDE.md"), "utf8")).toBe(fresh)
    expect(fresh).toContain("| アクター | `src/domain/actors/index.ts` |\n")
    expect(fresh).not.toContain("| バックエンドの口 |")
    expect(fresh).not.toContain("| 要求から、アクターを決める所 |")
  })

  it("--backend java で --base-package が無く、端末でなければ、使い方の誤り（2）", () => {
    const d = freshDir()
    write(join(d, "package.json"), NPM_PACKAGE)
    const r = runIn(d, ["init", "--backend", "java"])
    expect(r.code).toBe(2)
    expect(r.stderr).toMatch(
      /^\[ERROR\]: --backend java needs --base-package <Java package>\n\nUsage:/
    )
    expect(readdirSync(d)).toEqual(["package.json"])
  })
})

describe("init: 使い方の誤り（init.md の 1 節）", () => {
  const cases: [string[], string][] = [
    [["--bogus"], "unknown argument: --bogus"],
    [["--backend"], "--backend has no value"],
    [["--backend", "--example"], "--backend has no value"],
    [["--backend", "go"], "--backend must be typescript or java: go"],
    [["--lang", "fr"], "--lang must be ja or en: fr"],
    [["--lang"], "--lang has no value"],
    [["--lang", "en", "--lang=ja"], "--lang given twice"],
    [["--backend=java", "--backend=java"], "--backend given twice"],
    [["--base-package", "com.1x"], "--base-package com.1x: not a Java package name"],
    [
      ["--base-package", "com.class.app"],
      "--base-package com.class.app: contains a Java reserved word (class)"
    ],
    [
      ["--backend", "typescript", "--base-package", "com.example"],
      "--base-package goes only with --backend java"
    ],
    [["--base-package", "com.example"], "--base-package goes only with --backend java"],
    [["--example", "--no-example"], "--example and --no-example cannot go together"],
    [["--example", "--example"], "--example given twice"]
  ]
  for (const [args, message] of cases) {
    it(`${args.join(" ")} → 2`, () => {
      const d = freshDir()
      write(join(d, "package.json"), NPM_PACKAGE)
      const r = runIn(d, ["init", ...args])
      expect(r.code).toBe(2)
      expect(r.stderr.startsWith(`[ERROR]: ${message}\n\nUsage:`)).toBe(true)
      expect(readdirSync(d)).toEqual(["package.json"])
    })
  }

  it("--help の使い方の文に init がある", () => {
    const r = runIn(freshDir(), ["--help"])
    expect(r.stdout).toContain(
      "robustive init [--lang ja|en] [--backend typescript|java] [--base-package <Java package>]\n                   [--example|--no-example]"
    )
    expect(runIn(freshDir(), ["init", "--help"]).stdout).toBe(r.stdout)
  })
})

describe("init: 訊く所（init.md の 2 節）", () => {
  it("端末なら、言語、分けるか、バックエンド、見本を訊く（言語が初め）。空の答えは既定（日本語、TypeScript、置かない）", () => {
    const d = freshDir()
    write(join(d, "package.json"), NPM_PACKAGE)
    const a = asker(["", "", "", ""])
    const r = runIn(d, ["init"], { ask: a.ask })
    expect(r.code).toBe(0)
    expect(a.asked).toEqual([
      INIT_QUESTIONS.language,
      INIT_QUESTIONS.projects,
      INIT_QUESTIONS.backend,
      INIT_QUESTIONS.example
    ])
    expect(INIT_QUESTIONS).toEqual({
      language: "Language? [ja/en] (ja) ",
      backend: "Backend language? [typescript/java] (typescript) ",
      basePackage: "Java base package? (e.g. com.example.app) ",
      example: "Add an example use case? [y/N] ",
      projects: "Split into projects (frontend, backend, contract in their own folders)? [y/N] ",
      frontend: "Frontend folder(s), comma-separated? (frontend) ",
      backendDir: "Backend folder? (backend) ",
      contract: "Contract folder? (usecase-contract) "
    })
    expect(readFileSync(join(d, "robustive.config.ts"), "utf8")).not.toContain("java")
    expect(readFileSync(join(d, "robustive.config.ts"), "utf8")).not.toContain("language")
  })

  it("言語に EN と答えれば、英語（大文字と小文字を区別しない）", () => {
    const d = freshDir()
    write(join(d, "package.json"), NPM_PACKAGE)
    const a = asker(["EN", "", "", ""])
    expect(runIn(d, ["init"], { ask: a.ask }).code).toBe(0)
    expect(readFileSync(join(d, "robustive.config.ts"), "utf8")).toContain('language: "en"')
  })

  it("java と答えれば、パッケージの根を訊く", () => {
    const d = freshDir()
    write(join(d, "package.json"), NPM_PACKAGE)
    const a = asker(["ja", "n", "Java", "com.example.shop", "y"])
    const r = runIn(d, ["init"], { ask: a.ask })
    expect(r.stderr).toBe("")
    expect(r.code).toBe(0)
    expect(a.asked).toEqual([
      INIT_QUESTIONS.language,
      INIT_QUESTIONS.projects,
      INIT_QUESTIONS.backend,
      INIT_QUESTIONS.basePackage,
      INIT_QUESTIONS.example
    ])
    expect(readFileSync(join(d, "robustive.config.ts"), "utf8")).toContain(
      'basePackage: "com.example.shop"'
    )
  })

  it("読めない答えは、もう 1 度だけ訊く。2 度めも読めなければ、既定", () => {
    const d = freshDir()
    write(join(d, "package.json"), NPM_PACKAGE)
    const a = asker(["fr", "de", "", "kotlin", "go", "maybe", "perhaps"])
    const r = runIn(d, ["init"], { ask: a.ask })
    expect(r.code).toBe(0)
    expect(a.asked).toEqual([
      INIT_QUESTIONS.language,
      INIT_QUESTIONS.language,
      INIT_QUESTIONS.projects,
      INIT_QUESTIONS.backend,
      INIT_QUESTIONS.backend,
      INIT_QUESTIONS.example,
      INIT_QUESTIONS.example
    ])
    expect(readFileSync(join(d, "robustive.config.ts"), "utf8")).not.toContain("java")
  })

  it("読めない答えのあと、2 度めに読めれば、それを使う", () => {
    const d = freshDir()
    write(join(d, "package.json"), NPM_PACKAGE)
    const a = asker(["", "", "kotlin", "java", "com.example", "n"])
    expect(runIn(d, ["init"], { ask: a.ask }).code).toBe(0)
    expect(a.asked).toHaveLength(6)
    expect(readFileSync(join(d, "robustive.config.ts"), "utf8")).toContain("java")
  })

  it("パッケージの根が 2 度とも読めなければ、使い方の誤り（2）。何も書かない", () => {
    const d = freshDir()
    write(join(d, "package.json"), NPM_PACKAGE)
    const a = asker(["", "", "java", "", "com.class"])
    const r = runIn(d, ["init"], { ask: a.ask })
    expect(r.code).toBe(2)
    expect(a.asked).toEqual([
      INIT_QUESTIONS.language,
      INIT_QUESTIONS.projects,
      INIT_QUESTIONS.backend,
      INIT_QUESTIONS.basePackage,
      INIT_QUESTIONS.basePackage
    ])
    expect(
      r.stderr.startsWith("[ERROR]: no Java base package was given (e.g. com.example.app)\n")
    ).toBe(true)
    expect(readdirSync(d)).toEqual(["package.json"])
  })

  it("引数で渡したものは、訊かない。設定のファイルがもうあれば、言語とバックエンドを訊かない", () => {
    const d = freshDir()
    write(join(d, "package.json"), NPM_PACKAGE)
    const a = asker([])
    expect(
      runIn(d, ["init", "--lang", "ja", "--backend", "typescript", "--no-example"], { ask: a.ask })
        .code
    ).toBe(0)
    expect(a.asked).toEqual([])
    const b = asker([""])
    expect(runIn(d, ["init"], { ask: b.ask }).code).toBe(0)
    expect(b.asked).toEqual([INIT_QUESTIONS.example])
  })
})

describe("init: CLAUDE.md の節（init.md の 8 節）", () => {
  const input: ClaudeSectionInput = {
    command: "npx robustive",
    usecases: ["src/domain/usecases"],
    out: "diagrams",
    behaviors: "b",
    frontendChoreographies: "f",
    backendChoreographies: "k",
    java: null,
    actors: "src/domain/actors/index.ts",
    endpoints: "src/implementation/shared/endpoints.ts",
    httpBackendPort: null,
    usecaseApi: null,
    actorResolver: null,
    scenarioSupport: null,
    repositories: null,
    rules: [".claude/rules/robustive-typescript.md", ".claude/rules/robustive-definitions.md"],
    skill: ".claude/skills/robustive"
  }
  const section = claudeSection(input)

  it("無ければ、節だけのファイル", () => {
    expect(mergeClaudeSection(null, section)).toEqual({ kind: "ok", text: `${section}\n` })
  })

  it("印が無ければ、終わりに、空行 1 つを置いて足す（終わりに改行が無くても）", () => {
    expect(mergeClaudeSection("# A\n", section)).toEqual({
      kind: "ok",
      text: `# A\n\n${section}\n`
    })
    expect(mergeClaudeSection("# A", section)).toEqual({ kind: "ok", text: `# A\n\n${section}\n` })
  })

  it("印があれば、その間だけを置き換える。印の外は、1 バイトも変えない", () => {
    const current = `# A\r\n\r\n${CLAUDE_BEGIN}\r\nold\r\n${CLAUDE_END}\r\n\r\n## after\r\n`
    expect(mergeClaudeSection(current, section)).toEqual({
      kind: "ok",
      text: `# A\r\n\r\n${section}\r\n\r\n## after\r\n`
    })
  })

  it("壊れた印（終わりが無い、2 組、逆順）は broken", () => {
    for (const bad of [
      `${CLAUDE_BEGIN}\nx\n`,
      `${CLAUDE_END}\nx\n`,
      `${CLAUDE_BEGIN}\n${CLAUDE_END}\n${CLAUDE_BEGIN}\n${CLAUDE_END}\n`,
      `${CLAUDE_END}\nx\n${CLAUDE_BEGIN}\n`
    ]) {
      expect(mergeClaudeSection(bad, section)).toEqual({ kind: "broken" })
    }
  })

  it("init: 壊れた印なら、何も書かずに 1", () => {
    const d = freshDir()
    write(join(d, "package.json"), NPM_PACKAGE)
    write(join(d, "CLAUDE.md"), `# A\n${CLAUDE_BEGIN}\n`)
    const r = runIn(d, ["init"])
    expect(r.code).toBe(1)
    expect(r.stderr).toBe(`[ERROR]: ${CLAUDE_BROKEN_MESSAGE}\n`)
    expect(readdirSync(d).sort()).toEqual(["CLAUDE.md", "package.json"])
    expect(readFileSync(join(d, "package.json"), "utf8")).toBe(NPM_PACKAGE)
  })

  it("init: 印があれば、その間を置き換える（印の外は変えない）", () => {
    const d = freshDir()
    write(join(d, "package.json"), NPM_PACKAGE)
    write(join(d, "CLAUDE.md"), `# A\n\n${CLAUDE_BEGIN}\n古い節\n${CLAUDE_END}\n\n## B\n`)
    const r = runIn(d, ["init"])
    expect(r.code).toBe(0)
    expect(r.stdout).toContain(`[rewrite]: ${shown(d, "CLAUDE.md")}\n`)
    const text = readFileSync(join(d, "CLAUDE.md"), "utf8")
    expect(text.startsWith(`# A\n\n${CLAUDE_BEGIN}\n<!-- `)).toBe(true)
    expect(text.endsWith(`${CLAUDE_END}\n\n## B\n`)).toBe(true)
    expect(text).not.toContain("古い節")
  })

  it("スキルの行を、いつも出す（触らないファイルと、手順の案内。init と rules sync が置くので）", () => {
    expect(section).toContain("- スキル（`.claude/skills/robustive/`）\n")
    expect(section).toContain(
      "作業の手順（何を、どの順で行い、何を確かめるか）は、スキル（`.claude/skills/robustive/`）にある。"
    )
  })

  it("rules sync が、印があれば節を作り直す。印が無ければ触らない。壊れていれば 1", () => {
    const d = freshDir()
    write(join(d, "package.json"), NPM_PACKAGE)
    expect(runIn(d, ["init"]).code).toBe(0)
    const fresh = readFileSync(join(d, "CLAUDE.md"), "utf8")
    // 節の中を手で変える → rules sync が戻す
    write(join(d, "CLAUDE.md"), `# mine\n\n${fresh.replace("robustive 駆動開発", "手で変えた")}`)
    const r = runIn(d, ["rules", "sync"])
    expect(r.code).toBe(0)
    expect(r.stdout).toBe(
      `${COPIES_TS.map((p) => `[exists]: ${shown(d, p)}\n`).join("")}[rewrite]: ${shown(d, "CLAUDE.md")}\n`
    )
    expect(readFileSync(join(d, "CLAUDE.md"), "utf8")).toBe(`# mine\n\n${fresh}`)
    expect(runIn(d, ["rules", "sync"]).stdout).toContain(`[exists]: ${shown(d, "CLAUDE.md")}\n`)
    // 印が無い CLAUDE.md は、触らない
    write(join(d, "CLAUDE.md"), "# mine\n")
    const none = runIn(d, ["rules", "sync"])
    expect(none.code).toBe(0)
    expect(none.stdout).not.toContain("CLAUDE.md")
    expect(readFileSync(join(d, "CLAUDE.md"), "utf8")).toBe("# mine\n")
    // 壊れた印
    write(join(d, "CLAUDE.md"), `# mine\n${CLAUDE_END}\n`)
    const broken = runIn(d, ["rules", "sync"])
    expect(broken.code).toBe(1)
    expect(broken.stderr).toBe(`[ERROR]: ${CLAUDE_BROKEN_MESSAGE}\n`)
    expect(readFileSync(join(d, "CLAUDE.md"), "utf8")).toBe(`# mine\n${CLAUDE_END}\n`)
  })

  it("check と rules check が、節の古さを言う（1）。直し方は rules sync", () => {
    const d = freshDir()
    write(join(d, "package.json"), NPM_PACKAGE)
    expect(runIn(d, ["init"]).code).toBe(0)
    addOrder(d)
    const fresh = readFileSync(join(d, "CLAUDE.md"), "utf8")
    write(join(d, "CLAUDE.md"), fresh.replace("robustive 駆動開発", "手で変えた"))
    const expected = `[ERROR]: ${shown(d, "CLAUDE.md")}: the robustive section differs from what rules sync would write\n[HINT]: run robustive rules sync\n`
    const rc = runIn(d, ["rules", "check"])
    expect(rc.code).toBe(1)
    expect(rc.stderr).toBe(expected)
    const c = runIn(d, ["check"])
    expect(c.code).toBe(1)
    expect(c.stderr.endsWith(expected)).toBe(true)
    // パッケージマネージャが変われば（yarn.lock を置く）、節も古くなる
    write(join(d, "CLAUDE.md"), fresh)
    write(join(d, "yarn.lock"), "")
    expect(runIn(d, ["rules", "check"]).code).toBe(1)
    expect(runIn(d, ["rules", "sync"]).code).toBe(0)
    expect(readFileSync(join(d, "CLAUDE.md"), "utf8")).toContain("`yarn robustive check`")
    expect(runIn(d, ["check"]).code).toBe(0)
    // 壊れた印は、check も 1
    write(join(d, "CLAUDE.md"), `${CLAUDE_BEGIN}\n`)
    const b = runIn(d, ["check"])
    expect(b.code).toBe(1)
    expect(b.stderr).toContain(`[ERROR]: ${CLAUDE_BROKEN_MESSAGE}\n`)
  })

  it("土台の行は、そのファイルがあるときだけ。口の行の次に、アクターを決める所（書いたときだけ）", () => {
    const rows = (text: string): string[] => text.split("\n").filter((l) => l.startsWith("| "))
    const none = claudeSection({
      ...input,
      actors: null,
      endpoints: null,
      usecaseApi: null,
      scenarioSupport: null
    })
    expect(none).not.toContain("| アクター |")
    expect(none).not.toContain("| 入口（")
    expect(none).not.toContain("| バックエンドの口 |")
    expect(none).not.toContain("| 振る舞いの試験の支え |")
    expect(none).not.toContain("| 要求から、アクターを決める所 |")
    const all = rows(
      claudeSection({
        ...input,
        usecaseApi: "src/api",
        actorResolver: "src/api/actor.ts",
        scenarioSupport: "s.ts"
      })
    )
    const api = all.indexOf("| バックエンドの口 | `src/api` |")
    expect(api).toBeGreaterThan(-1)
    expect(all[api + 1]).toBe("| 要求から、アクターを決める所 | `src/api/actor.ts` |")
    expect(all[api + 2]).toBe("| 振る舞いの試験の支え | `s.ts` |")
    const en = claudeSection({ ...input, language: "en", actorResolver: "a.ts" })
    expect(en).toContain("| Actor resolver | `a.ts` |")
    // フロントの届け口（java-usecase-api.md の 9 節）: ファイルがあるときだけ。入口の型の次
    expect(none).not.toContain("フロントの届け口")
    const port = "src/implementation/frontend-shared/httpBackendPort.ts"
    const withPort = rows(claudeSection({ ...input, httpBackendPort: port }))
    const endpoints = withPort.findIndex((l) => l.startsWith("| 入口（"))
    expect(withPort[endpoints + 1]).toBe(
      `| フロントの届け口（HTTP で、バックエンドの Usecase API へ。init が置いた。プロダクトのもの） | \`${port}\` |`
    )
    expect(claudeSection({ ...input, language: "en", httpBackendPort: port })).toContain(
      `| Frontend delivery port (HTTP, to the backend Usecase API; placed by init, owned by the product) | \`${port}\` |`
    )
  })

  it("init のあとは、土台の行が全部出る。口のファイルを消せば古くなり、rules sync で行が消える。設定の code.backendApi と code.actorResolver の道が出る", () => {
    const d = freshDir()
    write(join(d, "package.json"), NPM_PACKAGE)
    expect(runIn(d, ["init"]).code).toBe(0)
    const claude = (): string => readFileSync(join(d, "CLAUDE.md"), "utf8")
    const fresh = claude()
    for (const row of [
      "| アクター | `src/domain/actors/index.ts` |",
      "| 入口（バックエンドが外から受けるシーン）の型 | `src/implementation/shared/endpoints.ts` |",
      "| バックエンドの口 | `src/implementation/backend/usecaseApi.ts` |",
      "| 振る舞いの試験の支え | `src/implementation/test/support/scenario.ts` |"
    ]) {
      expect(fresh).toContain(`${row}\n`)
    }
    expect(fresh).not.toContain("| 要求から、アクターを決める所 |")
    expect(runIn(d, ["rules", "check"]).code).toBe(0)

    // 口のファイルを消す → 節が古い（1）→ rules sync で、口の行が消える
    rmSync(join(d, "src/implementation/backend/usecaseApi.ts"))
    const stale = runIn(d, ["rules", "check"])
    expect(stale.code).toBe(1)
    expect(stale.stderr).toBe(
      `[ERROR]: ${shown(d, "CLAUDE.md")}: the robustive section differs from what rules sync would write\n[HINT]: run robustive rules sync\n`
    )
    expect(runIn(d, ["rules", "sync"]).code).toBe(0)
    expect(claude()).not.toContain("| バックエンドの口 |")
    expect(claude()).toBe(
      fresh.replace("| バックエンドの口 | `src/implementation/backend/usecaseApi.ts` |\n", "")
    )
    expect(runIn(d, ["rules", "check"]).code).toBe(0)

    // 設定に道を書く → 古い → rules sync で、その道が出る（口は、有り無しを見ない）
    const configFile = join(d, "robustive.config.ts")
    const config = readFileSync(configFile, "utf8")
    write(
      configFile,
      config.replace(
        "  rules: {",
        '  code: { backendApi: "src/implementation/backend/api", actorResolver: "src/implementation/backend/api/actor.ts" },\n  rules: {'
      )
    )
    expect(runIn(d, ["rules", "check"]).code).toBe(1)
    expect(runIn(d, ["rules", "sync"]).code).toBe(0)
    expect(claude()).toContain(
      "| バックエンドの口 | `src/implementation/backend/api` |\n| 要求から、アクターを決める所 | `src/implementation/backend/api/actor.ts` |\n| 振る舞いの試験の支え |"
    )
    expect(runIn(d, ["rules", "check"]).code).toBe(0)
  })

  it("印の無い CLAUDE.md は、check が見ない", () => {
    const d = freshDir()
    write(join(d, "package.json"), NPM_PACKAGE)
    expect(runIn(d, ["init"]).code).toBe(0)
    addOrder(d)
    write(join(d, "CLAUDE.md"), "# mine\n")
    const c = runIn(d, ["check"])
    expect(c.code).toBe(0)
    expect(c.stdout).not.toContain("CLAUDE.md")
  })
})

describe("init: パッケージマネージャの見分け（init.md の 9 節）", () => {
  it("packageManager が先、無ければロックのファイル、どれも無ければ npm", () => {
    const none = { yarn: false, pnpm: false, npm: false }
    expect(packageManagerOf("pnpm@9.0.0", { ...none, yarn: true })).toBe("pnpm")
    expect(packageManagerOf("npm@10.0.0", none)).toBe("npm")
    expect(packageManagerOf("bun@1.0.0", { ...none, pnpm: true })).toBe("pnpm")
    expect(packageManagerOf(undefined, { ...none, yarn: true, npm: true })).toBe("yarn")
    expect(packageManagerOf(undefined, { ...none, npm: true })).toBe("npm")
    expect(packageManagerOf(undefined, none)).toBe("npm")
  })

  it("pnpm-lock.yaml があれば、言う文と節は pnpm の形", () => {
    const d = freshDir()
    write(join(d, "package.json"), NPM_PACKAGE)
    write(join(d, "pnpm-lock.yaml"), "")
    const r = runIn(d, ["init"])
    expect(r.stdout).toContain('[INFO]: Run "pnpm install" to install the added dependencies\n')
    expect(readFileSync(join(d, "CLAUDE.md"), "utf8")).toContain("`pnpm robustive check`")
  })
})
