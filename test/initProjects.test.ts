import { execFileSync } from "node:child_process"
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync
} from "node:fs"
import { tmpdir } from "node:os"
import { join, relative } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { run, type Io } from "../src/command.js"
import { INIT_QUESTIONS, initBaseFiles, type InitBaseOptions } from "../src/core/index.js"
import { linkModules, ROOT } from "./helpers.js"

/*
 * プロジェクトを分けた形で始める init（`init --projects`。SPEC 8.11 節、docs/specifications/projects.md の 13 節）。一時のフォルダに
 * init を流し、置いたもの、言う文、設定のファイル、2 度めの結果、rules check を見る。フロントの型の検査は、node_modules を
 * このリポジトリのものへのリンクで用意して、tsc を子のプロセスで流す
 */

const dir = mkdtempSync(join(tmpdir(), "robustive-init-projects-"))
afterAll(() => rmSync(dir, { recursive: true, force: true }))

let count = 0
const TSC = join(ROOT, "node_modules", "typescript", "bin", "tsc")

/** まっさらのプロダクト（npm init の置き物の scripts.test を持つ package.json だけ） */
function product(): string {
  const d = join(dir, `case${++count}`)
  mkdirSync(d, { recursive: true })
  writeFileSync(
    join(d, "package.json"),
    `${JSON.stringify(
      {
        name: "app",
        version: "1.0.0",
        scripts: { test: 'echo "Error: no test specified" && exit 1' }
      },
      null,
      2
    )}\n`
  )
  return d
}

/** 命令を、そのフォルダで流す（規約とスキルの文は、パッケージの中の実物） */
function cli(d: string, argv: readonly string[], extra: Partial<Io> = {}) {
  const stdout: string[] = []
  const stderr: string[] = []
  const io: Io = {
    stdout: (t) => stdout.push(t),
    stderr: (t) => stderr.push(t),
    now: () => "2026-12-25 00:00 +09:00",
    git: () => null,
    cwd: () => d,
    ...extra
  }
  const code = run(argv, io)
  return { code, out: stdout.join(""), err: stderr.join("") }
}

/** 言う文の道（流したフォルダ＝プロセスの cwd から見た道）を、プロダクトの根から見た道にする */
const rel = (d: string, p: string): string =>
  relative(d, join(process.cwd(), p.replace(/\/$/, ""))) + (p.endsWith("/") ? "/" : "")

/** 言う文の、置いたものの行（ラベルと、プロダクトの根から見た道） */
function linesOf(d: string, out: string): string[] {
  return out
    .split("\n")
    .map((l) => /^\[(gen|rewrite|exists)\]: (\S+)/.exec(l))
    .filter((m): m is RegExpExecArray => m !== null)
    .map((m) => `${m[1]} ${rel(d, m[2] ?? "")}`)
}

/** フォルダの下の、全部のファイル（プロダクトの根から見た道。名前の順） */
function filesUnder(d: string, sub = ""): string[] {
  const out: string[] = []
  for (const name of readdirSync(join(d, sub), { withFileTypes: true })) {
    const p = sub === "" ? name.name : `${sub}/${name.name}`
    if (name.name === "node_modules") continue
    if (name.isDirectory()) out.push(...filesUnder(d, p))
    else out.push(p)
  }
  return out.sort()
}

/** 子のプロセスで tsc を流す（符号と、出力） */
function tsc(cwd: string): { code: number; out: string } {
  try {
    const out = execFileSync(process.execPath, [TSC, "--noEmit", "-p", "tsconfig.json"], {
      cwd,
      encoding: "utf8",
      stdio: "pipe"
    })
    return { code: 0, out }
  } catch (e) {
    const x = e as { status?: number; stdout?: string; stderr?: string }
    return { code: x.status ?? 1, out: `${x.stdout ?? ""}${x.stderr ?? ""}` }
  }
}

const SKILL = {
  coordinator: ["SKILL.md", "add-usecase.md", "change-usecase.md", "fix-check.md", "diagram.md"],
  frontend: ["SKILL.md", "implement.md", "fix-check.md"],
  backend: ["SKILL.md", "implement.md", "fix-check.md"]
} as const

/** フロントの根の土台（言う順） */
const FRONT_BASE = [
  "src/implementation/frontend-shared/choreographies.generated.ts",
  "src/implementation/shared/scenarioDelegate.ts",
  "src/implementation/shared/handOverToBackend.ts",
  "src/implementation/shared/endpoints.ts",
  "src/implementation/frontend-shared/choreographies/context.ts",
  "src/implementation/frontend-shared/handOverToBackend.ts",
  "src/implementation/frontend-shared/service.ts",
  "src/implementation/frontend-shared/httpBackendPort.ts"
]

/** バックエンドの根の、Java の土台（言う順。java-usecase-api.md の 1 節。pkg は、パッケージの根の道） */
const javaBase = (pkg: string): string[] => [
  "settings.gradle.kts",
  "build.gradle.kts",
  "domain/build.gradle.kts",
  "implementation/build.gradle.kts",
  ".gitignore",
  `domain/src/main/java/${pkg}/domain/actors/AppActor.java`,
  ...["InvalidEntryValues", "EntryRefused", "ActorRefusal"].map(
    (n) => `implementation/src/main/java/${pkg}/implementation/shared/${n}.java`
  ),
  ...[
    "UsecaseApi",
    "GoalBody",
    "BackendDependencies",
    "UsecaseApiController",
    "ActorResolver",
    "Application"
  ].map((n) => `implementation/src/main/java/${pkg}/implementation/backend/${n}.java`),
  "implementation/src/main/resources/application.properties",
  `implementation/src/test/java/${pkg}/implementation/backend/UsecaseApiTest.java`
]

/** バックエンドの根の、0 個の形の生成物（scaffold の書く順。java-usecase-api.md の 8 節） */
const javaGenerated = (pkg: string): string[] => [
  `domain/src/generated/java/${pkg}/domain/usecases/R.java`,
  `domain/src/generated/java/${pkg}/domain/usecases/ResponseDirective.java`,
  `domain/src/generated/java/${pkg}/domain/actors/ActorKind.java`,
  `domain/src/generated/java/${pkg}/domain/usecases/UsecaseCatalog.java`,
  `implementation/src/generated/java/${pkg}/implementation/behaviors/BehaviorDelegates.java`
]

/** 言う文の、置いたものの行の全部（言う順。projects.md の 13.4 節） */
function expectedLines(
  label: "gen" | "exists",
  names: { contract: string; frontends: readonly string[]; backend: string },
  pkg = "app"
): string[] {
  const c = names.contract
  const b = names.backend
  return [
    `${label === "gen" ? "rewrite" : "exists"} package.json`,
    `${label} robustive.config.ts`,
    `${label} .claude/rules/robustive-definitions.md`,
    ...SKILL.coordinator.map((f) => `${label} .claude/skills/robustive/${f}`),
    `${label} CLAUDE.md`,
    `${label} ${c}/src/domain/usecases/`,
    `${label} ${c}/src/domain/actors/index.ts`,
    `${label} ${c}/src/domain/usecases/index.ts`,
    `${label} ${c}/src/domain/usecases/directive.ts`,
    `${label} ${c}/src/domain/usecases/requirements.generated.ts`,
    `${label} ${c}/src/domain/usecases/signIn.generated.ts`,
    `${label} ${c}/src/domain/usecases/endpoints.ts`,
    `${label} ${c}/scenes.json`,
    ...names.frontends.flatMap((f) => [
      `${label} ${f}/tsconfig.json`,
      ...FRONT_BASE.map((p) => `${label} ${f}/${p}`),
      `${label} ${f}/.claude/rules/robustive-typescript.md`,
      ...SKILL.frontend.map((s) => `${label} ${f}/.claude/skills/robustive-frontend/${s}`),
      `${label} ${f}/CLAUDE.md`
    ]),
    `${label} ${b}/`,
    ...javaBase(pkg).map((p) => `${label} ${b}/${p}`),
    ...javaGenerated(pkg).map((p) => `${label} ${b}/${p}`),
    `${label} ${b}/.claude/rules/robustive-java.md`,
    ...SKILL.backend.map((s) => `${label} ${b}/.claude/skills/robustive-backend/${s}`),
    `${label} ${b}/CLAUDE.md`
  ]
}

describe("init --projects: 引数の誤り（projects.md の 13.1 節）", () => {
  const cases: { args: string[]; message: string }[] = [
    { args: ["--frontend", "web"], message: "--frontend goes only with --projects" },
    { args: ["--backend-dir", "api"], message: "--backend-dir goes only with --projects" },
    { args: ["--contract", "c"], message: "--contract goes only with --projects" },
    {
      args: ["--projects", "--backend", "typescript", "--base-package", "app"],
      message: "--base-package goes only with --backend java"
    },
    {
      args: ["--projects", "--backend", "typescript"],
      message: "--projects sets up a Java backend, so --backend typescript cannot go with it"
    },
    {
      args: ["--projects", "--example", "--base-package", "app"],
      message: "--example cannot go with --projects yet (an example for projects comes later)"
    },
    { args: ["--projects"], message: "--projects needs --base-package <Java package>" },
    {
      args: ["--projects", "--frontend", "a/b", "--base-package", "app"],
      message: '--frontend a/b: the folder name "a/b" has / or \\ (give one folder name)'
    },
    {
      args: ["--projects", "--frontend", "web,", "--base-package", "app"],
      message: '--frontend web,: the folder name "" is empty'
    },
    {
      args: ["--projects", "--contract", "..", "--base-package", "app"],
      message: "--contract ..: the folder name is not a folder under this folder"
    },
    {
      args: ["--projects", "--frontend", "web,web", "--base-package", "app"],
      message: "the folder name web is given twice (each project needs its own folder)"
    },
    {
      args: ["--projects", "--backend-dir", "usecase-contract", "--base-package", "app"],
      message: "the folder name usecase-contract is given twice (each project needs its own folder)"
    },
    {
      args: ["--projects", "--frontend", "Web,admin", "--base-package", "app"],
      message:
        "the frontend name Web does not match the form of a frontend name with two or more frontends (starts with a lowercase letter; only lowercase letters, digits and -)"
    },
    { args: ["--projects", "--projects"], message: "--projects given twice" }
  ]
  for (const c of cases) {
    it(`${c.args.join(" ")} は、使い方の誤り（2）。何も書かない`, () => {
      const d = product()
      const r = cli(d, ["init", ...c.args])
      expect(r.code).toBe(2)
      expect(r.err.startsWith(`[ERROR]: ${c.message}\n`), r.err).toBe(true)
      expect(readdirSync(d)).toEqual(["package.json"])
    })
  }

  it("projects の無い設定がもうあれば、--projects は誤り（2）。何も書かない", () => {
    const d = product()
    expect(cli(d, ["init", "--no-example"]).code).toBe(0)
    const before = filesUnder(d)
    const r = cli(d, ["init", "--projects", "--base-package", "app"])
    expect(r.code).toBe(2)
    expect(r.err.split("\n")[0]).toBe(
      "[ERROR]: robustive.config.ts has no projects, so --projects cannot be passed (splitting an existing product into projects is done by hand)"
    )
    expect(filesUnder(d)).toEqual(before)
  })

  it("package.json が無ければ、2", () => {
    const d = join(dir, `case${++count}`)
    mkdirSync(d)
    const r = cli(d, ["init", "--projects", "--base-package", "app"])
    expect(r.code).toBe(2)
    expect(readdirSync(d)).toEqual([])
  })

  it("子のフォルダの CLAUDE.md の印が壊れていれば、何も書かずに 1", () => {
    const d = product()
    mkdirSync(join(d, "backend"))
    writeFileSync(join(d, "backend", "CLAUDE.md"), "<!-- robustive:begin -->\n")
    const r = cli(d, ["init", "--projects", "--base-package", "app"])
    expect(r.code).toBe(1)
    expect(r.err).toContain("CLAUDE.md: the robustive markers are broken")
    expect(readdirSync(d).sort()).toEqual(["backend", "package.json"])
  })
})

describe("init --projects: フロント 1 つ（projects.md の 13.2〜13.4 節）", () => {
  const names = { contract: "usecase-contract", frontends: ["frontend"], backend: "backend" }

  it("親、約束の根、フロント、バックエンドの順に置き、終わりに知らせる。scripts.test は足さない", () => {
    const d = product()
    const r = cli(d, ["init", "--projects", "--lang", "ja", "--base-package", "app"])
    expect(r.err).toBe("")
    expect(r.code).toBe(0)
    expect(linesOf(d, r.out)).toEqual(expectedLines("gen", names))
    expect(r.out.split("\n")[2]).toMatch(
      /^\[rewrite\]: \S*package\.json \(added @robustive\/robustive-ts \^1\.5\.0, typescript \^5\.9\.0, vitest \^5\.1\.0\)$/
    )
    const tail = r.out.split("\n\n").at(-1) ?? ""
    expect(tail).toBe(
      [
        "[gen] 58, [rewrite] 1, [exists] 0",
        '[INFO]: Run "npm install" to install the added dependencies',
        "[INFO]: the dependencies are installed only in this folder; usecase-contract, frontend, backend read @robustive/robustive-ts from its node_modules (do not install them in a child folder: two copies make the types disagree)",
        '[INFO]: robustive does not run git; run "git init" in this folder (the parent, which keeps the contract folder), and make frontend, backend separate repositories added to it as submodules ("git submodule add <URL> <folder>")',
        '[INFO]: build the backend with "gradle build" in backend (start it with "gradle :implementation:bootRun"); no Gradle wrapper is placed: run "gradle wrapper" there once, and then "./gradlew build" works too',
        "[INFO]: when you add a use case, add its dependencies to backend/implementation/src/main/java/app/implementation/backend/BackendDependencies.java (the Java compiler stops until you do)",
        ""
      ].join("\n")
    )
    const pkg = JSON.parse(readFileSync(join(d, "package.json"), "utf8")) as {
      scripts: { test: string }
    }
    expect(pkg.scripts.test).toBe('echo "Error: no test specified" && exit 1')
    expect(readFileSync(join(d, "robustive.config.ts"), "utf8")).toBe(
      `import { defineConfig } from "@robustive/robustive-harness-ts"

export default defineConfig({
  projects: { frontend: "frontend", backend: "backend", contract: "usecase-contract" },
  architecture: "client-server",
  subjects: { actors: { nobody: { name: "ゲスト", signsInAs: "authenticatedUser" }, authenticatedUser: "ユーザ" } },
  code: { backend: "java", java: { basePackage: "app" } },
  rules: {}
})
`
    )
    // 親には tsconfig.json も、src も置かない。子の package.json も作らない。バックエンドの Java は、土台と、0 個の形の生成物
    expect(existsSync(join(d, "tsconfig.json"))).toBe(false)
    expect(existsSync(join(d, "src"))).toBe(false)
    expect(existsSync(join(d, "frontend", "package.json"))).toBe(false)
    expect(filesUnder(d, "backend").filter((f) => f.endsWith(".java"))).toEqual(
      [...javaBase("app"), ...javaGenerated("app")]
        .filter((f) => f.endsWith(".java"))
        .map((f) => `backend/${f}`)
        .sort()
    )
    expect(JSON.parse(readFileSync(join(d, "frontend", "tsconfig.json"), "utf8"))).toMatchObject({
      include: ["src", "../usecase-contract/src"]
    })
  })

  it("約束の根のファイルは、フロントのファイルを読み込まない。フロントの shared/endpoints.ts は、Endpoints を約束の根から読み込む", () => {
    const d = product()
    expect(cli(d, ["init", "--projects", "--base-package", "app"]).code).toBe(0)
    for (const f of filesUnder(d, "usecase-contract")) {
      const text = readFileSync(join(d, f), "utf8")
      const froms = [...text.matchAll(/from "([^"]+)"/g)].map((m) => m[1] ?? "")
      for (const from of froms) {
        expect(from === "@robustive/robustive-ts" || from.startsWith("."), `${f}: ${from}`).toBe(
          true
        )
        expect(from.includes("frontend"), `${f}: ${from}`).toBe(false)
      }
    }
    const contract = readFileSync(
      join(d, "usecase-contract/src/domain/usecases/endpoints.ts"),
      "utf8"
    )
    expect(contract).toContain("export type Endpoints<")
    expect(contract).toContain("export type EntryNames<")
    const shared = readFileSync(join(d, "frontend/src/implementation/shared/endpoints.ts"), "utf8")
    expect(shared).not.toContain("export type Endpoints<")
    expect(shared).toContain(
      'export type { Endpoints, EntryCourse, EntryNames } from "../../../../usecase-contract/src/domain/usecases/endpoints"'
    )
    expect(shared).toContain("export type WithEndpoints<")
    expect(
      readFileSync(join(d, "frontend/src/implementation/shared/scenarioDelegate.ts"), "utf8")
    ).toContain('from "../../../../usecase-contract/src/domain/actors"')
  })

  it("土台のうち、1 つのフォルダの形と同じ文のものは、1 バイトも違わない（読み込みの道と、入口の型のほか）", () => {
    const d = product()
    expect(cli(d, ["init", "--projects", "--base-package", "app"]).code).toBe(0)
    const options: InitBaseOptions = {
      language: "ja",
      backend: "java",
      signIn: [["nobody", ["authenticatedUser"]]],
      paths: {
        usecases: "src/domain/usecases",
        frontendChoreographies: "src/implementation/frontend-shared/choreographies",
        backendChoreographies: "src/implementation/backend/choreographies",
        scenarioSupport: "src/implementation/test/support/scenario.ts"
      }
    }
    const strip = (t: string): string =>
      t.replace(/from "[^"]*"/g, 'from ""').replace(/\.\.\/(\.\.\/)*usecase-contract\//g, "")
    for (const f of initBaseFiles(options, false)) {
      if (f.path.endsWith("shared/endpoints.ts")) continue
      const placed = f.path.startsWith("src/domain/")
        ? join(d, "usecase-contract", f.path)
        : join(d, "frontend", f.path)
      expect(strip(readFileSync(placed, "utf8")), f.path).toBe(strip(f.text))
    }
  })

  it("2 度めは、全部 [exists]（--projects が無くても、設定の projects から）。rules check は 0", () => {
    const d = product()
    expect(cli(d, ["init", "--projects", "--base-package", "app"]).code).toBe(0)
    const before = filesUnder(d).map((f) => [f, readFileSync(join(d, f), "utf8")])
    for (const argv of [["init", "--projects", "--base-package", "other"], ["init"]]) {
      const r = cli(d, argv)
      expect(r.code).toBe(0)
      expect(linesOf(d, r.out)).toEqual(expectedLines("exists", names))
      expect(r.out).toContain("[gen] 0, [rewrite] 0, [exists] 59\n")
      expect(r.out).not.toContain("npm install")
      // init が置いたものと同じ中身の tsconfig.json は、言わない
      expect(r.out).not.toContain("tsconfig.json exists")
      // init が置いたままの Gradle の設定も、言わない（java-usecase-api.md の 10 節）
      expect(r.out).not.toContain("already has Gradle settings")
    }
    expect(filesUnder(d).map((f) => [f, readFileSync(join(d, f), "utf8")])).toEqual(before)
    const check = cli(d, ["rules", "check"])
    expect(check.err).toBe("")
    expect(check.code).toBe(0)
  })

  it("バックエンドの根に Gradle の設定と gradlew がもうあれば、触らずに、./gradlew の案内のすぐあとに、違うファイルを順に言う（java-usecase-api.md の 10 節）", () => {
    const d = product()
    mkdirSync(join(d, "backend"), { recursive: true })
    writeFileSync(join(d, "backend/settings.gradle.kts"), "// existing\n")
    writeFileSync(join(d, "backend/build.gradle.kts"), "// existing\n")
    writeFileSync(join(d, "backend/gradlew"), "#!/bin/sh\n")
    const r = cli(d, ["init", "--projects", "--lang", "ja", "--base-package", "app"])
    expect(r.err).toBe("")
    expect(r.code).toBe(0)
    expect(readFileSync(join(d, "backend/settings.gradle.kts"), "utf8")).toBe("// existing\n")
    expect(readFileSync(join(d, "backend/build.gradle.kts"), "utf8")).toBe("// existing\n")
    const infos = r.out.split("\n").filter((l) => l.startsWith("[INFO]"))
    const at = infos.indexOf(
      '[INFO]: build the backend with "./gradlew build" in backend (start it with "./gradlew :implementation:bootRun")'
    )
    expect(at).toBeGreaterThanOrEqual(0)
    expect(infos[at + 1]).toBe(
      '[INFO]: backend already has Gradle settings (settings.gradle.kts, build.gradle.kts), so robustive did not write them; add what the placed code needs: the source folder "src/generated/java" in domain and implementation, "io.github.robustive:robustive-java:0.1.0" (api, in domain), Spring Boot 4.2.0 with "spring-boot-starter-webmvc" in implementation (which depends on domain), Java 25, UTF-8 sources (see "Java Usecase API" in the README)'
    )
    expect(infos.join("\n")).not.toContain("gradle wrapper")
  })

  it("フロントの型の検査が通る。scaffold のあと、check は 0", () => {
    const d = product()
    expect(cli(d, ["init", "--projects", "--base-package", "app"]).code).toBe(0)
    linkModules(d)
    const t = tsc(join(d, "frontend"))
    expect(t.out).toBe("")
    expect(t.code).toBe(0)
    expect(cli(d, ["scaffold"]).code).toBe(0)
    const check = cli(d, ["check"])
    expect(check.err).toBe("")
    expect(check.code).toBe(0)
  })

  it("名前を変えられる。端末なら、分けるか、名前、パッケージの根を訊く（言語が初め）", () => {
    const d = product()
    const asked: string[] = []
    const answers = ["", "y", "web", "", "contract", "com.example.app"]
    const r = cli(d, ["init"], { ask: (q) => (asked.push(q), answers.shift() ?? null) })
    expect(r.err).toBe("")
    expect(r.code).toBe(0)
    expect(asked).toEqual([
      INIT_QUESTIONS.language,
      INIT_QUESTIONS.projects,
      INIT_QUESTIONS.frontend,
      INIT_QUESTIONS.backendDir,
      INIT_QUESTIONS.contract,
      INIT_QUESTIONS.basePackage
    ])
    expect(linesOf(d, r.out)).toEqual(
      expectedLines(
        "gen",
        { contract: "contract", frontends: ["web"], backend: "backend" },
        "com/example/app"
      )
    )
    expect(readFileSync(join(d, "robustive.config.ts"), "utf8")).toContain(
      'projects: { frontend: "web", backend: "backend", contract: "contract" },'
    )
  })

  it("設定がもうあれば、名前と言語は設定から読む（引数は使わない）", () => {
    const d = product()
    writeFileSync(
      join(d, "robustive.config.ts"),
      `import { defineConfig } from "@robustive/robustive-harness-ts"

export default defineConfig({
  language: "en",
  projects: { frontend: "apps-web", backend: "apps-api", contract: "spec" },
  architecture: "client-server",
  subjects: { actors: { nobody: { name: "Guest", signsInAs: "authenticatedUser" }, authenticatedUser: "User" } },
  code: { backend: "java", java: { basePackage: "com.example" } }
})
`
    )
    const r = cli(d, ["init", "--projects", "--frontend", "x", "--lang", "ja"])
    expect(r.err).toBe("")
    expect(r.code).toBe(0)
    const lines = linesOf(d, r.out)
    expect(lines[0]).toBe("rewrite package.json")
    expect(lines[1]).toBe("exists robustive.config.ts")
    expect(lines.slice(2)).toEqual(
      expectedLines(
        "gen",
        {
          contract: "spec",
          frontends: ["apps-web"],
          backend: "apps-api"
        },
        "com/example"
      ).slice(2)
    )
    expect(existsSync(join(d, "x"))).toBe(false)
    // 言語は、設定の en
    expect(readFileSync(join(d, "CLAUDE.md"), "utf8")).not.toMatch(/[ぁ-ん]/)
    expect(r.out).not.toContain("change it to the kinds each frontend serves")
  })
})

describe("init --projects: フロント 2 つ（projects.md の 13.3 節）", () => {
  const names = {
    contract: "usecase-contract",
    frontends: ["user-frontend", "admin-frontend"],
    backend: "backend"
  }

  it("フロントの根に tsconfig.json がもうあれば（Vite のスケルトンなど）、触らずに、終わりにフロントごとに 1 行で言う", () => {
    const d = product()
    const vite = '{\n  "files": [],\n  "references": [{ "path": "./tsconfig.app.json" }]\n}\n'
    mkdirSync(join(d, "admin-frontend"), { recursive: true })
    writeFileSync(join(d, "admin-frontend", "tsconfig.json"), vite)
    const r = cli(d, [
      "init",
      "--projects",
      "--frontend",
      "user-frontend,admin-frontend",
      "--base-package",
      "app"
    ])
    expect(r.err).toBe("")
    expect(r.code).toBe(0)
    expect(readFileSync(join(d, "admin-frontend", "tsconfig.json"), "utf8")).toBe(vite)
    expect(r.out).toMatch(/\[exists\]: \S*admin-frontend\/tsconfig\.json\n/)
    const infos = r.out.split("\n").filter((l) => l.startsWith("[INFO]"))
    expect(infos.at(-1)).toBe(
      '[INFO]: admin-frontend/tsconfig.json exists; make sure its "include" (or that of a tsconfig it references) covers usecase-contract/src'
    )
    expect(infos.filter((l) => l.includes("tsconfig.json exists"))).toHaveLength(1)
  })

  it("物の形で、どのフロントにも土台の種別を並べ、種別を直すように知らせる。en の設定", () => {
    const d = product()
    const r = cli(d, [
      "init",
      "--projects",
      "--frontend",
      "user-frontend,admin-frontend",
      "--lang",
      "en",
      "--base-package",
      "app"
    ])
    expect(r.err).toBe("")
    expect(r.code).toBe(0)
    expect(linesOf(d, r.out)).toEqual(expectedLines("gen", names))
    expect(readFileSync(join(d, "robustive.config.ts"), "utf8")).toBe(
      `import { defineConfig } from "@robustive/robustive-harness-ts"

export default defineConfig({
  language: "en",
  projects: {
    frontend: {
      "user-frontend": ["nobody", "authenticatedUser"],
      "admin-frontend": ["nobody", "authenticatedUser"]
    },
    backend: "backend",
    contract: "usecase-contract"
  },
  architecture: "client-server",
  subjects: { actors: { nobody: { name: "Guest", signsInAs: "authenticatedUser" }, authenticatedUser: "User" } },
  code: { backend: "java", java: { basePackage: "app" } },
  rules: {}
})
`
    )
    const infos = r.out.split("\n").filter((l) => l.startsWith("[INFO]"))
    expect(infos).toEqual([
      '[INFO]: Run "npm install" to install the added dependencies',
      "[INFO]: the dependencies are installed only in this folder; usecase-contract, user-frontend, admin-frontend, backend read @robustive/robustive-ts from its node_modules (do not install them in a child folder: two copies make the types disagree)",
      '[INFO]: robustive does not run git; run "git init" in this folder (the parent, which keeps the contract folder), and make user-frontend, admin-frontend, backend separate repositories added to it as submodules ("git submodule add <URL> <folder>")',
      "[INFO]: robustive.config.ts lists every actor kind for each frontend in projects.frontend; change it to the kinds each frontend serves",
      '[INFO]: build the backend with "gradle build" in backend (start it with "gradle :implementation:bootRun"); no Gradle wrapper is placed: run "gradle wrapper" there once, and then "./gradlew build" works too',
      "[INFO]: when you add a use case, add its dependencies to backend/implementation/src/main/java/app/implementation/backend/BackendDependencies.java (the Java compiler stops until you do)",
      "[INFO]: the implementation rules (robustive-typescript.md, robustive-java.md) are available in Japanese only for now"
    ])
    // 英語の土台と節
    expect(
      readFileSync(join(d, "usecase-contract/src/domain/usecases/endpoints.ts"), "utf8")
    ).toContain("The types that check the shape of an endpoint table")
    expect(readFileSync(join(d, "admin-frontend", "CLAUDE.md"), "utf8")).not.toMatch(/[ぁ-ん]/)

    // 2 度めは全部 [exists]。種別の知らせは、設定を作ったときだけ
    const again = cli(d, ["init"])
    expect(again.code).toBe(0)
    expect(linesOf(d, again.out)).toEqual(expectedLines("exists", names))
    expect(again.out).not.toContain("change it to the kinds")
    expect(cli(d, ["rules", "check"]).code).toBe(0)

    // それぞれのフロントで、型の検査が通る
    linkModules(d)
    for (const f of names.frontends) {
      const t = tsc(join(d, f))
      expect(t.out, f).toBe("")
      expect(t.code, f).toBe(0)
    }
  })

  it("フロントの土台の型は、そのフロントが始められるユースケースだけを求める（projects.md の 6 節）", () => {
    const d = product()
    const r = cli(d, [
      "init",
      "--projects",
      "--frontend",
      "user-frontend,admin-frontend",
      "--base-package",
      "app"
    ])
    expect(r.code).toBe(0)
    // admin-frontend は、種別 admin だけ（まだ、ユースケースを持たない）
    const config = join(d, "robustive.config.ts")
    const text = readFileSync(config, "utf8")
    const next = text
      .replace(/"admin-frontend": \[[^\]]*\]/, '"admin-frontend": ["admin"]')
      .replace("authenticatedUser: ", 'admin: "管理者", authenticatedUser: ')
    expect(next).not.toBe(text)
    writeFileSync(config, next)
    // サインインした人（user-frontend）だけが始めるユースケース
    const usecases = join(d, "usecase-contract", "src", "domain", "usecases", "memos")
    mkdirSync(usecases, { recursive: true })
    writeFileSync(
      join(usecases, "postMemo.ts"),
      `import { type Authorizations, empty, Scenario, type Scenes, withValues } from "@robustive/robustive-ts"
import type { ActorKind } from "../../actors"
import type { ResponseDirective } from "../directive"

/**
 * usecase: メモを投稿する（\`memos.postMemo\`）
 */
export const PostMemoScenes = {
  basics: {
    /** @next サインインしていない場合_フロントエンドはサインインを求める */
    ユーザはメモを投稿する: withValues<{ text: string }>(),
    /**
     * @next フロントエンドは投稿したメモを表示する
     * @next サインインしていない場合_フロントエンドはサインインを求める
     */
    バックエンドはメモを保存する: withValues<{ text: string }>()
  },
  alternatives: {},
  goals: {
    フロントエンドは投稿したメモを表示する: withValues<{ text: string }>(),
    サインインしていない場合_フロントエンドはサインインを求める: empty
  }
} satisfies Scenes
export type PostMemoScenes = typeof PostMemoScenes

export class PostMemoScenario extends Scenario<PostMemoScenes, ResponseDirective> {
  static readonly scenes = PostMemoScenes
  static readonly authorizations = {
    authenticatedUser: { basics: ["ユーザはメモを投稿する", "バックエンドはメモを保存する"] }
  } satisfies Authorizations<PostMemoScenes, ActorKind>
}
`
    )
    writeFileSync(
      join(usecases, "postMemo.endpoints.ts"),
      `import type { Endpoints } from "../endpoints"
import { R } from ".."
import type { PostMemoScenes } from "./postMemo"

const { basics: EB } = R.memos.postMemo.keys

export type PostMemoEndpoints = Endpoints<
  PostMemoScenes,
  Pick<PostMemoScenes["basics"], typeof EB.バックエンドはメモを保存する>
>
`
    )
    const scaffolded = cli(d, ["scaffold"])
    expect(scaffolded.err).toBe("")
    expect(scaffolded.code).toBe(0)
    expect(
      readFileSync(
        join(d, "admin-frontend/src/implementation/frontend-shared/choreographies.generated.ts"),
        "utf8"
      )
    ).toContain("  return {}\n")
    linkModules(d)
    for (const f of names.frontends) {
      const t = tsc(join(d, f))
      expect(t.out, f).toBe("")
      expect(t.code, f).toBe(0)
    }
    // admin-frontend から、user-frontend だけが始めるユースケースを始めると、型の誤り
    writeFileSync(
      join(d, "admin-frontend", "src", "implementation", "start.ts"),
      `import { Nobody } from "../../../usecase-contract/src/domain/actors"
import { R } from "../../../usecase-contract/src/domain/usecases"
import { createFrontendService } from "./frontend-shared/service"

const service = createFrontendService({ backend: async () => ({ status: 200, body: undefined }) })
void service.trigger(R.memos.postMemo.basics.ユーザはメモを投稿する({ text: "x" }), new Nobody())
`
    )
    const refused = tsc(join(d, "admin-frontend"))
    expect(refused.code).not.toBe(0)
    expect(refused.out).toContain("src/implementation/start.ts(6,")
  })
})
