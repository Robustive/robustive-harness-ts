import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { run, type Io } from "../src/command.js"
import {
  exampleFiles,
  initBaseFiles,
  SKILL_FILES,
  SKILL_FILES_OF,
  skillCopy,
  type SkillRole
} from "../src/core/index.js"
import { packageSkill } from "../src/read/rules.js"
import { ROOT } from "./helpers.js"

/*
 * スキル（skills/robustive/<言語>/。SPEC 8.10 節）の文を確かめる: ファイルの組、前書き、2 つの言葉の版のずれ、書いた命令と引数が
 * 本当にあること、写しの形
 */

const LANGUAGES = ["ja", "en"] as const
const dirOf = (language: string): string => join(ROOT, "skills", "robustive", language)
const read = (language: string, file: string): string =>
  readFileSync(join(dirOf(language), file), "utf8")

/** 命令の出力（使い方の文、終わりの符号） */
function cli(argv: readonly string[]): { code: number; out: string } {
  const out: string[] = []
  const io: Io = { stdout: (t) => out.push(t), stderr: (t) => out.push(t), cwd: () => ROOT }
  return { code: run(argv, io), out: out.join("") }
}

/** 文の形: 見出し（`#` の数）、番号つきの手順の数、箇条の数、表の行の数、コードのかたまりの数、手順のファイルへの案内 */
function shape(text: string) {
  const lines = text.split("\n")
  let inCode = false
  const headings: string[] = []
  let steps = 0
  let rows = 0
  let fences = 0
  for (const line of lines) {
    if (/^`{3,}/.test(line)) {
      inCode = !inCode
      fences++
      continue
    }
    if (inCode) continue
    const h = /^(#{1,6}) /.exec(line)
    if (h) headings.push(h[1] ?? "")
    if (/^\d+\. /.test(line)) steps++
    if (line.startsWith("|")) rows++
  }
  const links = [...text.matchAll(/\]\(([^)]+\.md)\)/g)].map((m) => m[1])
  return { headings, steps, rows, codes: fences / 2, links }
}

/** 文の中の、`…` で囲んだ所（コードのかたまりの中の行も） */
function codeSpans(text: string): string[] {
  const spans = [...text.matchAll(/`([^`\n]+)`/g)].map((m) => m[1] ?? "")
  const blocks = [...text.matchAll(/```[^\n]*\n([\s\S]*?)```/g)].flatMap((m) =>
    (m[1] ?? "").split("\n")
  )
  return [...spans, ...blocks]
}

describe("スキルの文（SPEC 8.10 節）", () => {
  it("どちらの言葉も、同じファイルの組（SKILL_FILES）を持つ。余りのファイルは無い", () => {
    for (const language of LANGUAGES) {
      expect(readdirSync(dirOf(language)).sort()).toEqual([...SKILL_FILES].sort())
    }
  })

  it("SKILL.md は、初めの行から前書き（name: robustive と、description）。description は短く、山括弧を含まない", () => {
    for (const language of LANGUAGES) {
      const text = read(language, "SKILL.md")
      const m = /^---\nname: robustive\ndescription: ([^\n]+)\n---\n\n# /.exec(text)
      expect(m, language).not.toBeNull()
      const description = m?.[1] ?? ""
      expect(description.length).toBeLessThan(400)
      expect(description).not.toMatch(/[<>]/)
    }
  })

  it("SKILL.md は、手順のファイルの全部を案内する。手順のファイルは、「手順」と「確かめること」を持つ", () => {
    for (const language of LANGUAGES) {
      const links = shape(read(language, "SKILL.md")).links
      expect(new Set(links)).toEqual(new Set(SKILL_FILES.filter((f) => f !== "SKILL.md")))
      for (const file of SKILL_FILES.filter((f) => f !== "SKILL.md")) {
        const s = shape(read(language, file))
        expect(s.steps, `${language}/${file}`).toBeGreaterThan(0)
        expect(s.headings[0]).toBe("#")
      }
      // 見出しの言葉（手順、確かめること）
      for (const file of SKILL_FILES.filter((f) => f !== "SKILL.md")) {
        const text = read(language, file)
        expect(text).toContain(language === "ja" ? "\n## 手順\n" : "\n## Steps\n")
        expect(text).toContain(language === "ja" ? "\n## 確かめること\n" : "\n## What to confirm\n")
      }
    }
  })

  it("2 つの言葉の版が、ずれない（ファイルごとに、見出しの数と並び、手順の数、表の行、コードのかたまり、案内）", () => {
    for (const file of SKILL_FILES) {
      expect(shape(read("en", file)), file).toEqual(shape(read("ja", file)))
    }
  })

  it("書いた命令と引数が、本当にある（命令の名前と、-- の引数は、使い方の文にある）", () => {
    const usage = cli(["--help"]).out
    const commands = new Set<string>()
    const flags = new Set<string>()
    for (const language of LANGUAGES) {
      for (const file of SKILL_FILES) {
        for (const span of codeSpans(read(language, file))) {
          const c = /^robustive ([a-z]+)(?: ([a-z]+))?/.exec(span)
          if (c) commands.add(c[1] === "rules" ? `rules ${c[2] ?? ""}` : (c[1] ?? ""))
          // 引数は、道具の命令の中のものと、引数だけを書いたもの（`tsc --noEmit` などの、ほかの命令の引数は見ない）
          if (c === null && !/^--[a-z][a-z-]*$/.test(span)) continue
          for (const f of span.matchAll(/(?:^|\s)(--[a-z][a-z-]*)/g)) flags.add(f[1] ?? "")
        }
      }
    }
    expect([...commands].sort()).toEqual(
      [
        "check",
        "merge",
        "move",
        "label",
        "name",
        "rules sync",
        "scaffold",
        "show",
        "split",
        "update",
        "visualize"
      ].sort()
    )
    for (const command of commands) {
      expect(usage, command).toMatch(new RegExp(`(^|\\n)\\s+(robustive )?${command}\\b`))
      expect(cli([...command.split(" "), "--help"]).code, command).toBe(0)
    }
    expect([...flags].sort()).toEqual(["--accept-regressed", "--json", "--relayout", "--strict"])
    for (const flag of flags) expect(usage, flag).toContain(flag)
  })

  it("ユースケースを足す手順が名指しする土台の名前は、init の置くファイル（見本つき）に本当にある", () => {
    // 手順だけで書けるように、手順は、土台の関数・型・欄の名前を名指しする。土台を直して名前が消えたら、ここで止める
    const named = [
      "createHandOverToBackend",
      "createFrontendService",
      "createBackendChoreographies",
      "backendActor",
      "ScenarioOptions",
      "Nobody",
      "BackendPort",
      "InvalidEntryValues",
      "handOverToBackend",
      "unauthorized",
      "mutation",
      "dependencies.ts",
      "frontend-shared/service.ts",
      "scenario.ts"
    ]
    for (const language of LANGUAGES) {
      const files = [
        ...initBaseFiles(
          {
            language,
            backend: "typescript",
            paths: {
              usecases: "src/domain/usecases",
              frontendChoreographies: "src/implementation/frontend-shared/choreographies",
              backendChoreographies: "src/implementation/backend/choreographies",
              scenarioSupport: "src/implementation/test/support/scenario.ts"
            }
          },
          true
        ),
        ...exampleFiles(
          {
            language,
            backend: "typescript",
            paths: {
              usecases: "src/domain/usecases",
              frontendChoreographies: "src/implementation/frontend-shared/choreographies",
              backendChoreographies: "src/implementation/backend/choreographies",
              scenarioSupport: "src/implementation/test/support/scenario.ts"
            }
          },
          {
            behavior: "src/implementation/shared/behaviors/notes/addNote.behavior.ts",
            frontendChoreography:
              "src/implementation/frontend-shared/choreographies/notes/addNote.choreography.ts",
            backendChoreography:
              "src/implementation/backend/choreographies/notes/addNote.choreography.ts",
            behaviorSpec: "src/implementation/test/behavior/notes/addNote.behavior.spec.ts"
          }
        )
      ]
      const placed = files.map((f) => `${f.path}\n${f.text}`).join("\n")
      const steps = read(language, "add-usecase.md")
      for (const name of named) {
        expect(steps, `${language}/add-usecase.md: ${name}`).toContain(name)
        expect(placed, `${language}: ${name}`).toContain(name)
      }
    }
  })

  it("パッケージの中のスキルを読む。package.json の files に skills がある", () => {
    for (const language of LANGUAGES) {
      const source = packageSkill(language)
      for (const file of SKILL_FILES) expect(source.files[file]).toBe(read(language, file))
    }
    const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")) as { files: string[] }
    expect(pkg.files).toContain("skills")
  })

  it("写しは、前書きを初めの行に残し、その下に生成物のコメントを置く（前書きの無いファイルは、頭に置く）", () => {
    const id = { name: "@robustive/robustive-harness-ts", version: "9.9.9" }
    const front = "---\nname: robustive\ndescription: d\n---\n\n# A\n"
    expect(skillCopy(id, front, "ja")).toBe(
      "---\nname: robustive\ndescription: d\n---\n\n<!-- @robustive/robustive-harness-ts 9.9.9 のスキルの写し（生成物）。手で直さない。直すときは、@robustive/robustive-harness-ts のスキルの文を直し、`robustive rules sync` を流す -->\n\n# A\n"
    )
    expect(skillCopy(id, "# B\n", "en")).toBe(
      "<!-- A copy of the skill from @robustive/robustive-harness-ts 9.9.9 (generated). Do not edit it by hand. To change it, change the skill text in @robustive/robustive-harness-ts and run `robustive rules sync` -->\n\n# B\n"
    )
  })
})

/*
 * プロジェクトを分けた形のスキル（skills/projects/<言語>/<役目>/。projects.md の 9.3 節）: ファイルの組、前書きの名前、
 * 2 つの言葉の版のずれ、書いた命令と引数が本当にあること、手順のファイルへの案内
 */
describe("プロジェクトを分けた形のスキル（projects.md の 9.3 節）", () => {
  const ROLES: readonly Exclude<SkillRole, "single">[] = ["coordinator", "frontend", "backend"]
  const NAMES: Readonly<Record<Exclude<SkillRole, "single">, string>> = {
    coordinator: "robustive",
    frontend: "robustive-frontend",
    backend: "robustive-backend"
  }
  const roleDir = (language: string, role: string): string =>
    join(ROOT, "skills", "projects", language, role)
  const readRole = (language: string, role: string, file: string): string =>
    readFileSync(join(roleDir(language, role), file), "utf8")

  it("言葉と役目ごとに、同じファイルの組（SKILL_FILES_OF）。余りのファイルは無い", () => {
    expect(readdirSync(join(ROOT, "skills", "projects")).sort()).toEqual([...LANGUAGES].sort())
    for (const language of LANGUAGES) {
      expect(readdirSync(join(ROOT, "skills", "projects", language)).sort()).toEqual(
        [...ROLES].sort()
      )
      for (const role of ROLES) {
        expect(readdirSync(roleDir(language, role)).sort()).toEqual(
          [...SKILL_FILES_OF[role]].sort()
        )
      }
    }
  })

  it("SKILL.md は、初めの行から前書き（name は役目ごと、description は短く、山括弧を含まない）", () => {
    for (const language of LANGUAGES) {
      for (const role of ROLES) {
        const text = readRole(language, role, "SKILL.md")
        const m = /^---\nname: ([a-z-]+)\ndescription: ([^\n]+)\n---\n\n# /.exec(text)
        expect(m, `${language}/${role}`).not.toBeNull()
        expect(m?.[1]).toBe(NAMES[role])
        expect((m?.[2] ?? "").length).toBeLessThan(400)
        expect(m?.[2]).not.toMatch(/[<>]/)
      }
    }
  })

  it("SKILL.md は、手順のファイルの全部を案内する。手順のファイルは、「手順」と「確かめること」を持つ", () => {
    for (const language of LANGUAGES) {
      for (const role of ROLES) {
        const steps = SKILL_FILES_OF[role].filter((f) => f !== "SKILL.md")
        expect(new Set(shape(readRole(language, role, "SKILL.md")).links)).toEqual(new Set(steps))
        for (const file of steps) {
          const text = readRole(language, role, file)
          expect(shape(text).steps, `${language}/${role}/${file}`).toBeGreaterThan(0)
          expect(text).toContain(language === "ja" ? "\n## 手順\n" : "\n## Steps\n")
          expect(text).toContain(
            language === "ja" ? "\n## 確かめること\n" : "\n## What to confirm\n"
          )
          // 案内は、同じスキルの中のファイルだけ
          for (const link of shape(text).links) expect(steps).toContain(link)
        }
      }
    }
  })

  it("2 つの言葉の版が、ずれない（役目とファイルごとに、見出しの数と並び、手順の数、表の行、コードのかたまり、案内）", () => {
    for (const role of ROLES) {
      for (const file of SKILL_FILES_OF[role]) {
        expect(shape(readRole("en", role, file)), `${role}/${file}`).toEqual(
          shape(readRole("ja", role, file))
        )
      }
    }
  })

  it("書いた命令と引数が、本当にある（命令の名前と、-- の引数は、使い方の文にある）", () => {
    const usage = cli(["--help"]).out
    const commands = new Set<string>()
    const flags = new Set<string>()
    for (const language of LANGUAGES) {
      for (const role of ROLES) {
        for (const file of SKILL_FILES_OF[role]) {
          for (const span of codeSpans(readRole(language, role, file))) {
            const c = /^robustive ([a-z]+)(?: ([a-z]+))?/.exec(span)
            if (c) commands.add(c[1] === "rules" ? `rules ${c[2] ?? ""}` : (c[1] ?? ""))
            if (c === null && !/^--[a-z][a-z-]*$/.test(span)) continue
            for (const f of span.matchAll(/(?:^|\s)(--[a-z][a-z-]*)/g)) flags.add(f[1] ?? "")
          }
        }
      }
    }
    expect(commands.has("check")).toBe(true)
    for (const command of commands) {
      expect(usage, command).toMatch(new RegExp(`(^|\\n)\\s+(robustive )?${command}\\b`))
      expect(cli([...command.split(" "), "--help"]).code, command).toBe(0)
    }
    expect(flags.has("--project")).toBe(true)
    for (const flag of flags) expect(usage, flag).toContain(flag)
    expect(usage).toContain("robustive check [--config <config file>] --project <name>")
  })

  it("同じ文を、2 つのスキルに書かない（入口と手順の、文の行。表の行と、見出しと、短い行は見ない）", () => {
    for (const language of LANGUAGES) {
      const seen = new Map<string, string>()
      for (const role of ROLES) {
        for (const file of SKILL_FILES_OF[role]) {
          const sentences = readRole(language, role, file)
            .split("\n")
            .filter((l) => !l.startsWith("|") && !l.startsWith("#") && !l.startsWith("---"))
            .flatMap((l) => l.split(language === "ja" ? "。" : ". "))
            .map((s) => s.replace(/^\s*(\d+\.|-)\s*/, "").trim())
            .filter((s) => s.length >= 40)
          for (const s of sentences) {
            const other = seen.get(s)
            if (other !== undefined && !other.startsWith(`${role}/`)) {
              expect.fail(`${language}: "${s}" is in both ${other} and ${role}/${file}`)
            }
            seen.set(s, `${role}/${file}`)
          }
        }
      }
    }
  })

  it("パッケージの中のスキルを、役目ごとに読む", () => {
    for (const language of LANGUAGES) {
      for (const role of ROLES) {
        const source = packageSkill(language, role)
        for (const file of SKILL_FILES_OF[role]) {
          expect(source.files[file]).toBe(readRole(language, role, file))
        }
      }
    }
  })
})
