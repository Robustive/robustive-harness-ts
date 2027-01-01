import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs"
import { join, relative, resolve } from "node:path"
import { describe, expect, it } from "vitest"
import {
  backendSection,
  childCommandOf,
  coordinatorSection,
  frontendSection,
  PROJECT_RULES_PATHS,
  projectDefinitionsPaths,
  RULES_FILES,
  rulesCopy,
  SKILL_DIRS,
  SKILL_FILES_OF,
  skillCopy,
  type RulesLanguage,
  type SideSectionInput,
  type SkillRole
} from "../src/core/index.js"
import { ConfigError, expandProjects, validateConfig } from "../src/read/config.js"
import { packageRules, packageSkill } from "../src/read/rules.js"
import {
  filesOf,
  generate,
  MULTI,
  runAt,
  setupMulti,
  setupSplit,
  type Variant
} from "./projectsFixture.js"

/**
 * プロジェクトを分けた形の、エージェントが読むものの配り方（規約の写し、CLAUDE.md の節、スキル。projects.md の 9 節）、
 * `check --project`（10 節）、段 1 の残り（11 節）
 */

const JA: Variant = { imports: "alias", language: "ja" }
const EN: Variant = { imports: "alias", language: "en" }

/** CLAUDE.md の印の 2 行 */
const MARKERS = "<!-- robustive:begin -->\n<!-- robustive:end -->\n"

/** フォルダ（親から見た道）ごとに、印の 2 行だけの CLAUDE.md を置く */
function placeMarkers(d: string, folders: readonly string[]): void {
  for (const f of folders) writeFileSync(join(d, f, "CLAUDE.md"), MARKERS)
}

/** 写しのあるべき文（projects を書いた形の既定の paths:。ドメインの規約は、親から見た約束の根の src/domain） */
const expectedRules = (language: RulesLanguage, text: "ja" | "en"): string => {
  const source = packageRules(language, language === "definitions" ? text : "ja")
  const paths =
    language === "definitions"
      ? projectDefinitionsPaths("usecase-contract")
      : PROJECT_RULES_PATHS[language]
  return rulesCopy(source, paths, language === "definitions" ? text : "ja")
}

/** 設定のファイルに、欄を足す（`code:` の行の前） */
function addToConfig(d: string, field: string): void {
  const path = join(d, "robustive.config.ts")
  writeFileSync(path, readFileSync(path, "utf8").replace("  code: {", `${field}\n  code: {`))
}

describe("規約の写しを、役目ごとの根に（projects.md の 9.1 節）", () => {
  for (const v of [JA, EN]) {
    it(`language: ${v.language}、フロントが 1 つ: 実装の規約はフロント、Java の規約はバックエンド、ドメインの規約は親。約束の根には置かない`, () => {
      const d = setupSplit(v)
      const r = runAt(d, ["rules", "sync"])
      expect(r.code).toBe(0)
      expect(r.out.split("\n").filter((l) => l.includes(".claude/rules/"))).toEqual([
        "[gen]: frontend/.claude/rules/robustive-typescript.md",
        "[gen]: backend/.claude/rules/robustive-java.md",
        "[gen]: .claude/rules/robustive-definitions.md"
      ])
      expect(existsSync(join(d, "usecase-contract", ".claude"))).toBe(false)
      const read = (root: string, language: RulesLanguage) =>
        readFileSync(join(d, root, ".claude", "rules", RULES_FILES[language]), "utf8")
      expect(read("frontend", "typescript")).toBe(expectedRules("typescript", v.language))
      expect(read("backend", "java")).toBe(expectedRules("java", v.language))
      expect(read(".", "definitions")).toBe(expectedRules("definitions", v.language))
      // paths: は、写しのある根から見た道（既定。ドメインの規約は、親から見た約束の根の src/domain）
      expect(read("frontend", "typescript")).toMatch(
        /^---\npaths:\n {2}- "src\/implementation\/\*\*\/\*\.ts"\n {2}- "src\/presentation\/\*\*\/\*\.ts"\n {2}- "src\/\*\*\/\*\.tsx"\n {2}- "src\/\*\*\/\*\.vue"\n---\n/
      )
      expect(read("backend", "java")).toMatch(/^---\npaths:\n {2}- "\*\*\/\*\.java"\n---\n/)
      expect(read(".", "definitions")).toMatch(
        /^---\npaths:\n {2}- "usecase-contract\/src\/domain\/\*\*\/\*\.ts"\n---\n/
      )
      // 写しの中身（頭の注釈、本文）は、projects を書かない形と同じ（paths: のほか）
      const body = (text: string) => text.replace(/^---\n[\s\S]*?\n---\n\n/, "")
      expect(body(read("frontend", "typescript"))).toBe(
        rulesCopy(packageRules("typescript", "ja"), undefined, "ja")
      )
      // 2 度めは、書き換えない
      const before = filesOf(d)
      const again = runAt(d, ["rules", "sync"])
      expect(again.code).toBe(0)
      expect(again.out).not.toContain("[gen]")
      expect(filesOf(d)).toEqual(before)
    })
  }

  it("フロントが 2 つ以上: 実装の規約は、フロントごと（設定に書いた順）", () => {
    const d = setupMulti()
    const r = runAt(d, ["rules", "sync"])
    expect(r.code).toBe(0)
    expect(r.out.split("\n").filter((l) => l.includes(".claude/rules/"))).toEqual([
      `[gen]: ${MULTI.member}/.claude/rules/robustive-typescript.md`,
      `[gen]: ${MULTI.staff}/.claude/rules/robustive-typescript.md`,
      "[gen]: backend/.claude/rules/robustive-java.md",
      "[gen]: .claude/rules/robustive-definitions.md"
    ])
  })

  it("rules.paths を書けば、その並びを、その種類の根から見た道として、そのまま写す", () => {
    const d = setupSplit(JA)
    addToConfig(d, '  rules: { paths: { java: ["implementation/**/*.java"] } },')
    expect(runAt(d, ["rules", "sync"]).code).toBe(0)
    expect(
      readFileSync(join(d, "backend", ".claude", "rules", "robustive-java.md"), "utf8")
    ).toMatch(/^---\npaths:\n {2}- "implementation\/\*\*\/\*\.java"\n---\n/)
  })

  it("ドメインの規約の paths: は、rules.paths.definitions を書けば、その並びを、親から見た道として、そのまま写す", () => {
    const d = setupSplit(JA)
    addToConfig(
      d,
      '  rules: { paths: { definitions: ["usecase-contract/src/domain/**/*.ts", "frontend/src/dependencies/**/*.ts"] } },'
    )
    expect(runAt(d, ["rules", "sync"]).code).toBe(0)
    expect(readFileSync(join(d, ".claude", "rules", "robustive-definitions.md"), "utf8")).toMatch(
      /^---\npaths:\n {2}- "usecase-contract\/src\/domain\/\*\*\/\*\.ts"\n {2}- "frontend\/src\/dependencies\/\*\*\/\*\.ts"\n---\n/
    )
    expect(existsSync(join(d, "usecase-contract", ".claude"))).toBe(false)
  })

  it("ドメインの規約の paths: の既定は、親から見た約束の根の src/domain の下", () => {
    expect(projectDefinitionsPaths("usecase-contract")).toEqual([
      "usecase-contract/src/domain/**/*.ts"
    ])
    expect(projectDefinitionsPaths("apps/contract/")).toEqual(["apps/contract/src/domain/**/*.ts"])
    expect(projectDefinitionsPaths(".")).toEqual(["src/domain/**/*.ts"])
  })

  it("約束の根に残る、前の形のドメインの規約の写しは、見ない・消さない・知らせない", () => {
    const d = setupSplit(JA)
    const old = join(d, "usecase-contract", ".claude", "rules")
    mkdirSync(old, { recursive: true })
    writeFileSync(join(old, "robustive-definitions.md"), "x\n")
    const sync = runAt(d, ["rules", "sync"])
    expect(sync.code).toBe(0)
    expect(sync.out + sync.err).not.toContain("usecase-contract/.claude")
    const check = runAt(d, ["rules", "check"])
    expect(check.code).toBe(0)
    expect(check.out + check.err).not.toContain("usecase-contract/.claude")
    expect(readFileSync(join(old, "robustive-definitions.md"), "utf8")).toBe("x\n")
  })

  it("rules.out を書いたら、使い方の誤り（2）", () => {
    const base = {
      architecture: "client-server",
      code: { backend: "java" },
      projects: { frontend: "f", backend: "b", contract: "c" }
    }
    expect(() => validateConfig({ ...base, rules: { out: "x" } }, "c.ts")).toThrow(ConfigError)
    expect(() => validateConfig({ ...base, rules: { out: "x" } }, "c.ts")).toThrow(
      "c.ts: rules.out cannot be written with projects (the rules copies go to .claude/rules under the root of each project)"
    )
    expect(() =>
      validateConfig({ ...base, rules: { paths: { java: ["x"] } } }, "c.ts")
    ).not.toThrow()
    const d = setupSplit(JA)
    addToConfig(d, '  rules: { out: ".claude/rules" },')
    expect(runAt(d, ["rules", "sync"]).code).toBe(2)
    expect(runAt(d, ["check"]).code).toBe(2)
  })

  it("rules check と check は、全部の根の写しを見る。古い写しは、その根を名指しして 1", () => {
    const d = setupMulti()
    generate(d)
    expect(runAt(d, ["rules", "sync"]).code).toBe(0)
    const ok = runAt(d, ["rules", "check"])
    expect(ok.code).toBe(0)
    expect(ok.out).toContain(`[ok]: ${MULTI.staff}/.claude/rules/robustive-typescript.md\n`)
    expect(runAt(d, ["check"]).code).toBe(0)
    const stale = join(d, MULTI.staff, ".claude", "rules", "robustive-typescript.md")
    writeFileSync(stale, `${readFileSync(stale, "utf8")}x\n`)
    const line = `[ERROR]: ${MULTI.staff}/.claude/rules/robustive-typescript.md: the rules copy differs from the current rules text\n`
    for (const argv of [["rules", "check"], ["check"]]) {
      const r = runAt(d, argv)
      expect(r.code, argv.join(" ")).toBe(1)
      expect(r.err).toContain(line)
      expect(r.err).not.toContain(`${MULTI.member}/.claude/rules/robustive-typescript.md: the`)
    }
    // 流したフォルダから見た道で言う
    const child = runAt(join(d, MULTI.member), [
      "rules",
      "check",
      "--config",
      "../robustive.config.ts"
    ])
    expect(child.err).toContain(
      `[ERROR]: ../${MULTI.staff}/.claude/rules/robustive-typescript.md: the rules copy differs`
    )
  })

  it("親に残る、前の形の実装の規約の写しは、rules sync と rules check が、消すように 1 行で知らせる（消さない。符号は変えない。手で書いた規約と、ドメインの規約は言わない）", () => {
    const d = setupSplit(JA)
    const legacy = join(d, ".claude", "rules")
    mkdirSync(legacy, { recursive: true })
    writeFileSync(
      join(legacy, "robustive-typescript.md"),
      rulesCopy(packageRules("typescript", "ja"), undefined, "ja")
    )
    writeFileSync(
      join(legacy, "robustive-java.md"),
      rulesCopy(packageRules("java", "ja"), undefined, "ja")
    )
    writeFileSync(
      join(legacy, "robustive-definitions.md"),
      rulesCopy(packageRules("definitions", "en"), undefined, "en")
    )
    writeFileSync(join(legacy, "robustive-ts.md"), "# プロダクトの手書きの規約\n")
    const warn = (name: string) =>
      `[WARN]: .claude/rules/${name}: a rules copy from before projects remains; remove it (with projects, the rules copies are under the root of each project)\n`
    const sync = runAt(d, ["rules", "sync"])
    expect(sync.code).toBe(0)
    expect(sync.err).toBe(warn("robustive-java.md") + warn("robustive-typescript.md"))
    const check = runAt(d, ["rules", "check"])
    expect(check.code).toBe(0)
    expect(check.err).toBe(warn("robustive-java.md") + warn("robustive-typescript.md"))
    expect(existsSync(join(legacy, "robustive-typescript.md"))).toBe(true)
    expect(existsSync(join(legacy, "robustive-ts.md"))).toBe(true)
  })

  it("projects を書かない形は、今のまま（設定のフォルダの .claude/rules/ に写す）", () => {
    const d = setupSplit(JA)
    const config = join(d, "robustive.config.ts")
    writeFileSync(
      config,
      readFileSync(config, "utf8").replace(
        /projects: \{[^}]*\},/,
        'usecases: "usecase-contract/src/domain/usecases", source: ["frontend/src"], project: "frontend/tsconfig.json", out: "usecase-contract/diagrams",'
      )
    )
    const r = runAt(d, ["rules", "sync"])
    expect(r.code).toBe(0)
    expect(r.out.split("\n").filter((l) => l.includes("rules/"))).toEqual([
      "[gen]: .claude/rules/robustive-typescript.md",
      "[gen]: .claude/rules/robustive-java.md",
      "[gen]: .claude/rules/robustive-definitions.md"
    ])
    expect(r.out).toContain("[gen]: .claude/skills/robustive/SKILL.md\n")
    expect(r.out).not.toContain("robustive-frontend")
  })
})

describe("スキルを、役目ごとの根に（projects.md の 9.3 節）", () => {
  const ROLE_DIRS: readonly [string, SkillRole][] = [
    [".", "coordinator"],
    ["frontend", "frontend"],
    ["backend", "backend"]
  ]
  for (const v of [JA, EN]) {
    it(`language: ${v.language}: 親に robustive、フロントに robustive-frontend、バックエンドに robustive-backend。約束の根には置かない`, () => {
      const d = setupSplit(v)
      const r = runAt(d, ["rules", "sync"])
      expect(r.code).toBe(0)
      for (const [root, role] of ROLE_DIRS) {
        const source = packageSkill(v.language, role)
        for (const file of SKILL_FILES_OF[role]) {
          const path = join(d, root, SKILL_DIRS[role], file)
          expect(readFileSync(path, "utf8"), `${root}/${file}`).toBe(
            skillCopy(source, source.files[file] ?? "", v.language)
          )
          const shown = relative(d, path)
          expect(r.out).toContain(`[gen]: ${shown}\n`)
        }
      }
      expect(existsSync(join(d, "usecase-contract", ".claude", "skills"))).toBe(false)
      // 言う順: 規約の写し、スキル（親、フロント、バックエンド）
      const lines = r.out.split("\n")
      const at = (s: string) => lines.findIndex((l) => l.includes(s))
      expect(at("robustive-definitions.md")).toBeLessThan(at(".claude/skills/robustive/SKILL.md"))
      expect(at(".claude/skills/robustive/diagram.md")).toBeLessThan(
        at("frontend/.claude/skills/robustive-frontend/SKILL.md")
      )
      expect(at("robustive-frontend/fix-check.md")).toBeLessThan(
        at("backend/.claude/skills/robustive-backend/SKILL.md")
      )
    })
  }

  it("フロントが 2 つ以上: フロントごとに robustive-frontend。rules check と check が、全部の古さを見る", () => {
    const d = setupMulti()
    generate(d)
    expect(runAt(d, ["rules", "sync"]).code).toBe(0)
    for (const front of [MULTI.member, MULTI.staff]) {
      expect(existsSync(join(d, front, SKILL_DIRS.frontend, "SKILL.md"))).toBe(true)
    }
    const c = runAt(d, ["check"])
    expect(c.code).toBe(0)
    expect(c.out).toContain(`[ok]: ${MULTI.staff}/.claude/skills/robustive-frontend/\n`)
    const stale = join(d, MULTI.staff, SKILL_DIRS.frontend, "implement.md")
    writeFileSync(stale, "x\n")
    for (const argv of [["rules", "check"], ["check"]]) {
      const r = runAt(d, argv)
      expect(r.code).toBe(1)
      expect(r.err).toContain(
        `[ERROR]: ${MULTI.staff}/.claude/skills/robustive-frontend/implement.md: the skill copy differs from the current skill text\n`
      )
    }
  })
})

describe("CLAUDE.md の節を、役目ごとの根に（projects.md の 9.2 節）", () => {
  it("印のある CLAUDE.md だけを作り直す（親、フロント、バックエンド。約束の根と、印の無いものは触らない）。2 度めは書き換えない", () => {
    const d = setupSplit(JA)
    placeMarkers(d, [".", "frontend", "backend", "usecase-contract"])
    const r = runAt(d, ["rules", "sync"])
    expect(r.code).toBe(0)
    expect(r.out.split("\n").filter((l) => l.endsWith("CLAUDE.md"))).toEqual([
      "[rewrite]: CLAUDE.md",
      "[rewrite]: frontend/CLAUDE.md",
      "[rewrite]: backend/CLAUDE.md"
    ])
    expect(readFileSync(join(d, "usecase-contract", "CLAUDE.md"), "utf8")).toBe(MARKERS)
    expect(readFileSync(join(d, "CLAUDE.md"), "utf8")).toContain(
      "## robustive 駆動開発（プロジェクトを分けた形）"
    )
    expect(readFileSync(join(d, "frontend", "CLAUDE.md"), "utf8")).toContain(
      "## robustive 駆動開発（フロント `frontend`）"
    )
    expect(readFileSync(join(d, "backend", "CLAUDE.md"), "utf8")).toContain(
      "## robustive 駆動開発（バックエンド `backend`）"
    )
    const before = filesOf(d)
    const again = runAt(d, ["rules", "sync"])
    expect(again.out.split("\n").filter((l) => l.endsWith("CLAUDE.md"))).toEqual([
      "[exists]: CLAUDE.md",
      "[exists]: frontend/CLAUDE.md",
      "[exists]: backend/CLAUDE.md"
    ])
    expect(filesOf(d)).toEqual(before)
    // 印の無い CLAUDE.md は、触らない
    writeFileSync(join(d, "frontend", "CLAUDE.md"), "# 手書き\n")
    runAt(d, ["rules", "sync"])
    expect(readFileSync(join(d, "frontend", "CLAUDE.md"), "utf8")).toBe("# 手書き\n")
  })

  it("check と rules check は、印のある所の古さを見る。子の節が古い・印が壊れていれば、その道を言って 1", () => {
    const d = setupSplit(JA)
    generate(d)
    placeMarkers(d, [".", "frontend", "backend"])
    expect(runAt(d, ["rules", "sync"]).code).toBe(0)
    const c = runAt(d, ["check"])
    expect(c.code).toBe(0)
    expect(c.out).toContain("[ok]: CLAUDE.md\n[ok]: frontend/CLAUDE.md\n[ok]: backend/CLAUDE.md\n")
    const front = join(d, "frontend", "CLAUDE.md")
    writeFileSync(front, readFileSync(front, "utf8").replace("### 持ち場", "### もちば"))
    for (const argv of [["rules", "check"], ["check"]]) {
      const r = runAt(d, argv)
      expect(r.code).toBe(1)
      expect(r.err).toContain(
        "[ERROR]: frontend/CLAUDE.md: the robustive section differs from what rules sync would write\n"
      )
    }
    writeFileSync(join(d, "backend", "CLAUDE.md"), "<!-- robustive:begin -->\n")
    const broken = runAt(d, ["rules", "sync"])
    expect(broken.code).toBe(1)
    expect(broken.err).toContain(
      '[ERROR]: backend/CLAUDE.md: the robustive markers are broken (expected one "<!-- robustive:begin -->" followed by one "<!-- robustive:end -->")\n'
    )
  })

  it("親の節: プロジェクトの表（約束、フロント、バックエンドの順）、役目、命令、渡し方（子から流す命令）、触らないファイル、案内", () => {
    const d = setupMulti()
    placeMarkers(d, ["."])
    expect(runAt(d, ["rules", "sync"]).code).toBe(0)
    const text = readFileSync(join(d, "CLAUDE.md"), "utf8")
    for (const line of [
      "| `usecase-contract` | 定義（`src/domain`）、入口の型、中立の形、図 | コーディネーター | — |",
      `| \`${MULTI.member}\` | フロント（TypeScript。behavior、choreography、画面） | フロント | \`member\` |`,
      `| \`${MULTI.staff}\` | フロント（TypeScript。behavior、choreography、画面） | フロント | \`librarian\` |`,
      "| `backend` | バックエンド（Java） | バックエンド | — |",
      "- 定義（`usecase-contract/src/domain/usecases`）と、入口の型（定義の隣の `<ユースケース>.endpoints.ts`）を書く・変えるのは、コーディネーターだけ。",
      "| 定義を足した・変えたとき | `npx robustive scaffold` |",
      `| \`${MULTI.member}\` | \`npx --prefix .. robustive check --config ../robustive.config.ts --project ${MULTI.member}\` |`,
      "| `backend` | `npx --prefix .. robustive check --config ../robustive.config.ts --project backend` |",
      "- 中立の形（`usecase-contract/scenes.json`）と、Java の生成物のフォルダ（`backend/domain/src/generated/java/`、`backend/implementation/src/generated/java/`）",
      `- 規約の写し（\`.claude/rules/robustive-definitions.md\`、\`${MULTI.member}/.claude/rules/robustive-typescript.md\`、\`${MULTI.staff}/.claude/rules/robustive-typescript.md\`、\`backend/.claude/rules/robustive-java.md\`）`,
      `- 書き方の決まりは、規約の写しにある。合うファイルを触るときに読まれる: ドメイン（定義）の規約は、このフォルダの \`.claude/rules/robustive-definitions.md\`。実装の規約は、それぞれのフォルダの写し（フロントは \`${MULTI.member}/.claude/rules/robustive-typescript.md\`、\`${MULTI.staff}/.claude/rules/robustive-typescript.md\`、Java は \`backend/.claude/rules/robustive-java.md\`）。`,
      `- スキル（\`.claude/skills/robustive/\`、\`${MULTI.member}/.claude/skills/robustive-frontend/\`、\`${MULTI.staff}/.claude/skills/robustive-frontend/\`、\`backend/.claude/skills/robustive-backend/\`）`,
      "シーンの名前と、コードの注釈は、日本語で書く。"
    ]) {
      expect(text.split("\n"), line).toContain(line)
    }
  })

  it("フロントの節とバックエンドの節: 道は、その根から見た道。フロントが 2 つ以上なら、種別の行と、フロントごとの図のフォルダ", () => {
    const d = setupMulti()
    placeMarkers(d, [MULTI.member, "backend"])
    expect(runAt(d, ["rules", "sync"]).code).toBe(0)
    const front = readFileSync(join(d, MULTI.member, "CLAUDE.md"), "utf8").split("\n")
    for (const line of [
      "このフロントのアクターの種別は `member`。定義の `static authorizations` に、この種別が並ぶユースケースが、このフロントのもの。",
      `| 書く所を知るとき、書き終えたとき | \`npx --prefix .. robustive check --config ../robustive.config.ts --project ${MULTI.member}\` |`,
      "- 言う文の道は、このフォルダから見た道。",
      "- 定義と入口の型（`../usecase-contract/src/domain/usecases`）。変えたくなったら、コーディネーター（親で開いたエージェントか、人）に頼む。",
      "| behavior | `src/implementation/shared/behaviors` |",
      "| アクター | `../usecase-contract/src/domain/actors/index.ts` |",
      "| 入口の型の土台 | `src/implementation/shared/endpoints.ts` |",
      `| 図 | \`../usecase-contract/diagrams/${MULTI.member}\` |`,
      "- 書き方の決まりは、規約の写し（`.claude/rules/robustive-typescript.md`）にある。合うファイルを触るときに読まれる。定義の書き方は、親の規約（`../.claude/rules/robustive-definitions.md`）にある。"
    ]) {
      expect(front, line).toContain(line)
    }
    const back = readFileSync(join(d, "backend", "CLAUDE.md"), "utf8").split("\n")
    for (const line of [
      "| 書く所を知るとき、書き終えたとき | `npx --prefix .. robustive check --config ../robustive.config.ts --project backend` |",
      "- 手で書く層の振る舞い（`implementation/src/main/java`）と、その試験（`implementation/src/test/java`）。証拠の型の実装（`domain/src/main/java`）。",
      "- `domain/src/generated/java/`、`implementation/src/generated/java/`、`../usecase-contract/scenes.json`、`.claude/rules/robustive-java.md`、`.claude/skills/robustive-backend/`、この節（印の間）。",
      "| 図 | `../usecase-contract/diagrams` |",
      "- 書き方の決まりは、規約の写し（`.claude/rules/robustive-java.md`）にある。合うファイルを触るときに読まれる。定義の書き方は、親の規約（`../.claude/rules/robustive-definitions.md`）にある。"
    ]) {
      expect(back, line).toContain(line)
    }
    expect(back.join("\n")).not.toContain("アクターの種別は")
  })

  it("フロントが 1 つなら、種別の行は出さない。図のフォルダは分けない", () => {
    const d = setupSplit(JA)
    placeMarkers(d, ["frontend"])
    expect(runAt(d, ["rules", "sync"]).code).toBe(0)
    const text = readFileSync(join(d, "frontend", "CLAUDE.md"), "utf8")
    expect(text).not.toContain("アクターの種別は")
    expect(text).toContain("| 図 | `../usecase-contract/diagrams` |")
  })

  for (const [pm, field, command, base] of [
    [
      "yarn",
      "yarn@4.12.0",
      "yarn --cwd .. robustive check --project frontend",
      "- 言う文の道は、親のフォルダから見た道（命令が、親へ移って流れる）。"
    ],
    [
      "pnpm",
      "pnpm@10.0.0",
      "pnpm --dir .. robustive check --project frontend",
      "- 言う文の道は、親のフォルダから見た道（命令が、親へ移って流れる）。"
    ]
  ] as const) {
    it(`親のパッケージマネージャが ${pm} なら、子から流す命令は、その形`, () => {
      const d = setupSplit(JA)
      writeFileSync(
        join(d, "package.json"),
        `{ "name": "parent", "private": true, "packageManager": "${field}" }\n`
      )
      placeMarkers(d, [".", "frontend"])
      expect(runAt(d, ["rules", "sync"]).code).toBe(0)
      const front = readFileSync(join(d, "frontend", "CLAUDE.md"), "utf8").split("\n")
      expect(front).toContain(`| 書く所を知るとき、書き終えたとき | \`${command}\` |`)
      expect(front).toContain(base)
      expect(readFileSync(join(d, "CLAUDE.md"), "utf8")).toContain(`\`${pm} robustive scaffold\``)
    })
  }

  it("子から流す命令の形（childCommandOf）: 親への道は、子の根から見た相対の道", () => {
    expect(childCommandOf("npm", "../..", "robustive.config.ts", "web")).toEqual({
      command:
        "npx --prefix ../.. robustive check --config ../../robustive.config.ts --project web",
      base: "here"
    })
    expect(childCommandOf("yarn", "..", "robustive.config.ts", "server")).toEqual({
      command: "yarn --cwd .. robustive check --project server",
      base: "parent"
    })
    expect(childCommandOf("pnpm", "..", "robustive.config.ts", "server")).toEqual({
      command: "pnpm --dir .. robustive check --project server",
      base: "parent"
    })
  })

  it("入れ子の根（apps/web）は、親への道が ../..", () => {
    const d = setupSplit(JA)
    mkdirSync(join(d, "apps"))
    renameSync(join(d, "frontend"), join(d, "apps", "web"))
    const config = join(d, "robustive.config.ts")
    writeFileSync(
      config,
      readFileSync(config, "utf8").replace('frontend: "frontend"', 'frontend: "apps/web"')
    )
    placeMarkers(d, ["apps/web"])
    expect(runAt(d, ["rules", "sync"]).code).toBe(0)
    expect(readFileSync(join(d, "apps", "web", "CLAUDE.md"), "utf8")).toContain(
      "`npx --prefix ../.. robustive check --config ../../robustive.config.ts --project web`"
    )
  })

  it("英語の節は、日本語の節と同じ項目（行の数、表の行、箇条、見出しの形）。3 つの節とも", () => {
    const side: SideSectionInput = {
      name: "web",
      up: "..",
      kinds: ["member"],
      check: childCommandOf("npm", "..", "robustive.config.ts", "web"),
      usecases: ["../contract/src/domain/usecases"],
      layout: [
        { key: "usecases", paths: ["../contract/src/domain/usecases"] },
        { key: "behavior", paths: ["src/implementation/shared/behaviors"] },
        { key: "javaGenerated", paths: ["domain/src/generated/java", "x"] },
        { key: "diagrams", paths: ["../contract/diagrams/web"] }
      ],
      generated: ["*.generated.ts"],
      rules: ".claude/rules/robustive-typescript.md",
      definitionsRules: "../.claude/rules/robustive-definitions.md",
      skill: ".claude/skills/robustive-frontend"
    }
    const parent = {
      command: "npx robustive",
      projects: [
        { role: "contract" as const, folder: "contract", kinds: null },
        { role: "frontend" as const, folder: "web", kinds: ["member"] },
        { role: "frontend" as const, folder: "admin", kinds: null },
        { role: "backend" as const, folder: "server", kinds: null }
      ],
      usecases: ["contract/src/domain/usecases"],
      out: "contract/diagrams",
      contract: "contract/scenes.json",
      javaGenerated: [
        "server/domain/src/generated/java",
        "server/implementation/src/generated/java"
      ],
      children: [{ folder: "web", command: "x" }],
      rules: { definitions: "d.md", typescript: ["t.md"], java: "j.md" },
      skills: [".claude/skills/robustive", "web/.claude/skills/robustive-frontend"]
    }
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
    const pairs: [string, string][] = [
      [coordinatorSection(parent), coordinatorSection({ ...parent, language: "en" })],
      [frontendSection(side), frontendSection({ ...side, language: "en" })],
      [
        backendSection({ ...side, kinds: null }),
        backendSection({ ...side, kinds: null, language: "en" })
      ]
    ]
    for (const [ja, en] of pairs) {
      expect(en.split("\n").map(shape)).toEqual(ja.split("\n").map(shape))
      // 道と命令は、どちらにも同じに出る
      for (const token of ja.match(/`[^`]*[/.][^`]*`/g) ?? []) {
        if (/[ぁ-んァ-ン一-龥]/.test(token)) continue
        expect(en, token).toContain(token)
      }
    }
    expect(pairs[0]?.[1]).toContain("Write scene names and code comments in English.")
    expect(pairs[1]?.[0]).toContain("シーンの名前と、コードの注釈は、日本語で書く。")
  })

  it("language: en なら、3 つの節とも英語", () => {
    const d = setupSplit(EN)
    placeMarkers(d, [".", "frontend", "backend"])
    expect(runAt(d, ["rules", "sync"]).code).toBe(0)
    expect(readFileSync(join(d, "CLAUDE.md"), "utf8")).toContain(
      "## Robustive-driven development (split into projects)"
    )
    expect(readFileSync(join(d, "frontend", "CLAUDE.md"), "utf8")).toContain(
      "## Robustive-driven development (frontend `frontend`)"
    )
    expect(readFileSync(join(d, "backend", "CLAUDE.md"), "utf8")).toContain(
      "## Robustive-driven development (backend `backend`)"
    )
  })
})

describe("check --project <名前>（projects.md の 10 節）", () => {
  /** [pending] の行と、数の行の [pending] を除いた文 */
  const withoutPending = (text: string): string =>
    text
      .split("\n")
      .filter((l) => !l.includes("[pending]: "))
      .map((l) => l.replace(/, \[pending\] \d+$/, ""))
      .join("\n")
  /** [ok] の行のうち、その根（親から見た道）の下のものだけを残した文（ほかの根の検査は、言わない。10.1 節） */
  const okOnlyUnder = (text: string, root: string): string =>
    text
      .split("\n")
      .filter((l) => !l.startsWith("[ok]: ") || l.startsWith(`[ok]: ${root}/`))
      .join("\n")

  it("使い方の誤り（2）: projects の無い設定、--env と一緒、約束の根の名前、知らない名前、visualize と update", () => {
    const d = setupSplit(JA)
    const cases: [readonly string[], string][] = [
      [
        ["check", "--project", "frontend", "--env", "web"],
        "--project and --env cannot be passed together"
      ],
      [
        ["check", "--project", "usecase-contract"],
        "usecase-contract in --project is the contract project; pass a frontend or the backend (frontend, backend)"
      ],
      [
        ["check", "--project", "web"],
        "web in --project is not a frontend or the backend in robustive.config.ts (frontend, backend)"
      ],
      [["check", "--project"], "--project has no value"],
      [
        ["visualize", "--project", "frontend"],
        "--project cannot be passed when there is a config file"
      ],
      [
        ["update", "--project", "frontend"],
        "--project cannot be passed when there is a config file"
      ]
    ]
    for (const [argv, message] of cases) {
      const r = runAt(d, argv)
      expect(r.code, argv.join(" ")).toBe(2)
      expect(r.err, argv.join(" ")).toContain(message)
    }
    const config = join(d, "robustive.config.ts")
    writeFileSync(
      config,
      readFileSync(config, "utf8").replace(
        /projects: \{[^}]*\},/,
        'usecases: "usecase-contract/src/domain/usecases", source: ["frontend/src"], project: "frontend/tsconfig.json", out: "usecase-contract/diagrams",'
      )
    )
    const plain = runAt(d, ["check", "--project", "frontend"])
    expect(plain.code).toBe(2)
    expect(plain.err).toContain(
      "--project <name> goes with projects in the config (robustive.config.ts has no projects)"
    )
  })

  it("フロントの名前（フロントが 1 つ）: [pending] は、そのフロントの根の下のファイルのものだけ。比べの文と警告は、いつもの check と同じ（[ok] は、その根のものだけ）", () => {
    const d = setupSplit(JA)
    generate(d)
    const all = runAt(d, ["check"])
    const front = runAt(d, ["check", "--project", "frontend"])
    expect(front.code).toBe(all.code)
    expect(front.err).toBe(all.err)
    const pending = (text: string) => text.split("\n").filter((l) => l.includes("[pending]: "))
    expect(pending(all.out).some((l) => l.includes("(backend/"))).toBe(true)
    expect(pending(front.out).length).toBeGreaterThan(0)
    expect(pending(front.out).every((l) => l.includes("(frontend/"))).toBe(true)
    expect(pending(front.out)).toEqual(pending(all.out).filter((l) => l.includes("(frontend/")))
    expect(front.out).toContain(`, [pending] ${pending(front.out).length}\n`)
    expect(withoutPending(front.out)).toBe(okOnlyUnder(withoutPending(all.out), "frontend"))
  })

  it("フロントの名前（フロントが 2 つ以上）: そのフロントの流れだけ（--env と同じ見出し）", () => {
    const d = setupMulti()
    generate(d)
    const r = runAt(d, ["check", "--project", MULTI.staff])
    const env = runAt(d, ["check", "--env", MULTI.staff])
    expect(r.code).toBe(0)
    expect(r.out.split("\n").filter((l) => l.startsWith("# "))[0]).toBe(
      `# frontend: ${MULTI.staff}`
    )
    expect(r.out).not.toContain(`# frontend: ${MULTI.member}`)
    expect(withoutPending(r.out)).toBe(okOnlyUnder(withoutPending(env.out), MULTI.staff))
    const pending = r.out.split("\n").filter((l) => l.includes("[pending]: "))
    expect(pending.length).toBeGreaterThan(0)
    expect(pending.every((l) => l.includes(`(${MULTI.staff}/`))).toBe(true)
  })

  it("バックエンドの名前: 見出し、バックエンドの [pending] だけの木（ユースケースごとに 1 度）、数の行、バックエンドの持ち物の検査。図の違いの行と、ほかの検査の文は出さない", () => {
    const d = setupMulti()
    generate(d)
    placeMarkers(d, [".", MULTI.member, MULTI.staff, "backend"])
    expect(runAt(d, ["rules", "sync"]).code).toBe(0)
    const all = runAt(d, ["check"])
    const r = runAt(d, ["check", "--project", "backend"])
    expect(all.code).toBe(0)
    expect(r.code).toBe(0)
    expect(r.err).toBe("")
    const lines = r.out.split("\n")
    expect(lines.slice(0, 2)).toEqual(["# backend: backend", ""])
    const pending = lines.filter((l) => l.includes("[pending]: "))
    expect(pending.length).toBeGreaterThan(0)
    expect(pending.every((l) => l.includes("(backend/"))).toBe(true)
    // 同じユースケースが 2 つのフロントの流れに出ても、1 度
    expect(new Set(pending).size).toBe(pending.length)
    const backendInAll = new Set(
      all.out.split("\n").filter((l) => l.includes("[pending]: ") && l.includes("(backend/"))
    )
    expect(new Set(pending)).toEqual(backendInAll)
    expect(r.out).not.toContain("[unchanged]")
    expect(r.out).not.toContain("# frontend:")
    expect(r.out).toContain(
      `\n[pending] ${pending.length}\n` +
        "[ok]: usecase-contract/scenes.json, the Java layer owned by the tool, and the skeletons\n" +
        "[ok]: backend/.claude/rules/robustive-java.md\n" +
        "[ok]: backend/CLAUDE.md\n" +
        "[ok]: backend/.claude/skills/robustive-backend/\n"
    )
    expect(r.out).not.toContain("robustive-typescript.md")
    expect(r.out).not.toContain("[INFO]")
  })

  it("バックエンドの名前: 符号は、その側の検査だけ（10.1 節）。理由が、出したものの外にあれば、0 と、終わりに 1 行。中にあれば、その文を出す", () => {
    const d = setupSplit(JA)
    generate(d)
    expect(runAt(d, ["rules", "sync"]).code).toBe(0)
    // 図の違い（重なり）: バックエンドの外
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
    expect(runAt(d, ["check"]).code).toBe(1)
    const outside = runAt(d, ["check", "--project", "backend"])
    expect(outside.code).toBe(0)
    expect(outside.err).toBe("")
    expect(
      outside.out.endsWith(
        "[INFO]: problems outside this project do not fail it (the diagrams); run `robustive check` in the folder of robustive.config.ts\n"
      )
    ).toBe(true)
    // フロントの名前も、図の重なりは、番号に入れず、言わない
    const front = runAt(d, ["check", "--project", "frontend"])
    expect(front.code).toBe(0)
    expect(front.err).not.toContain("overlaps")
    writeFileSync(svg, original)
    // バックエンドの持ち物（Java の規約の写し）の古さ: 出したものの中にあるので、終わりの 1 行は無い
    const java = join(d, "backend", ".claude", "rules", "robustive-java.md")
    writeFileSync(java, "x\n")
    const inside = runAt(d, ["check", "--project", "backend"])
    expect(inside.code).toBe(1)
    expect(inside.err).toBe(
      "[ERROR]: backend/.claude/rules/robustive-java.md: the rules copy differs from the current rules text\n[HINT]: run robustive rules sync\n"
    )
    expect(inside.out).not.toContain("[INFO]")
  })

  it("[pending] を 1 つ埋めると、その側の一覧から消える", () => {
    const d = setupSplit(JA)
    generate(d)
    const before = runAt(d, ["check", "--project", "frontend"])
    const line = before.out.split("\n").find((l) => l.includes("[pending]: goals/"))
    expect(line).toBeDefined()
    const file = /\((frontend\/[^)]+)\)$/.exec(line ?? "")?.[1] ?? ""
    const scene = /\[pending\]: goals\/(\S+)/.exec(line ?? "")?.[1] ?? ""
    const path = join(d, file)
    const text = readFileSync(path, "utf8")
    const mark = new RegExp(
      `\\n\\s*throw new Error\\(\\s*"NotImplementedYet: [^"]*\\.goals\\.${scene}"\\s*\\)`
    )
    expect(text).toMatch(mark)
    writeFileSync(path, text.replace(mark, ""))
    const after = runAt(d, ["check", "--project", "frontend"])
    expect(after.out).not.toContain(line)
    const count = (t: string) => Number(/\[pending\] (\d+)\n/.exec(t)?.[1] ?? "0")
    expect(count(after.out)).toBe(count(before.out) - 1)
  })

  it("子のフォルダから流しても、同じ中身（道は、流したフォルダから見た道）", () => {
    const d = setupMulti()
    generate(d)
    for (const name of [MULTI.member, MULTI.staff, "backend"]) {
      const parent = runAt(d, ["check", "--project", name])
      const cwd = join(d, name)
      const child = runAt(cwd, ["check", "--config", "../robustive.config.ts", "--project", name])
      expect(child.code, name).toBe(parent.code)
      const normalized = (text: string) =>
        text.replace(/(?<![\w./-])((?:\.\.\/)*[\w.@-]+(?:\/[\w.@-]+)+)/g, (p: string) =>
          relative(d, resolve(cwd, p))
        )
      expect(normalized(child.out), name).toBe(parent.out)
      if (name === "backend") {
        expect(child.out).toContain("(implementation/src/main/java/")
      }
    }
  })
})

describe("段 1 の残り（projects.md の 11 節）", () => {
  it("environments があれば、頭の source の既定を足さない（書いた source は、そのまま）", () => {
    const base = {
      projects: { frontend: "web", backend: "server", contract: "contract" },
      architecture: "client-server",
      code: { backend: "java" }
    }
    const envs = { environments: { web: { source: ["web/src/a"] } } }
    expect(expandProjects(validateConfig({ ...base, ...envs }, "c.ts")).source).toEqual([])
    expect(expandProjects(validateConfig(base, "c.ts")).source).toEqual(["web/src"])
    expect(
      expandProjects(validateConfig({ ...base, ...envs, source: ["web/src/b"] }, "c.ts")).source
    ).toEqual(["web/src/b"])
  })

  it("どのユースケースにも当たらない <名前>.endpoints.ts は、中立の形の読みの誤り（止まる）", () => {
    const d = setupSplit(JA)
    generate(d)
    const lending = join(d, "usecase-contract", "src", "domain", "usecases", "lending")
    writeFileSync(
      join(lending, "borowBook.endpoints.ts"),
      readFileSync(join(lending, "borrowBook.endpoints.ts"), "utf8")
    )
    const contract = join(d, "usecase-contract", "scenes.json")
    const before = readFileSync(contract, "utf8")
    const message =
      "a file of entry point types that matches no use case; requirements has no lending.borowBook (if you renamed the use case or the domain, also align the file path)"
    const s = runAt(d, ["scaffold"])
    expect(s.code).toBe(1)
    expect(s.err).toContain(message)
    expect(readFileSync(contract, "utf8")).toBe(before)
    const c = runAt(d, ["check"])
    expect(c.code).toBe(1)
    expect(c.err).toContain(message)
  })
})
