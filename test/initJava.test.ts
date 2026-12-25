import {
  cpSync,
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
import {
  initJavaFiles,
  JAVA_VERSION,
  ROBUSTIVE_JAVA_VERSION,
  SPRING_BOOT_VERSION,
  type InitJavaOptions
} from "../src/core/index.js"
import { linkModules, linkTool, ROOT } from "./helpers.js"

/*
 * バックエンドが Java のときに init が置く、Java 版の Usecase API、アクターのクラス、Gradle の設定と、0 個の形の生成物
 * （SPEC 8.10 節、docs/specifications/java-usecase-api.md）。Java のコンパイルは、ここでは流さない（JDK と Gradle に寄る）
 */

const dir = mkdtempSync(join(tmpdir(), "robustive-init-java-"))
afterAll(() => rmSync(dir, { recursive: true, force: true }))

let count = 0
function product(): string {
  const d = join(dir, `case${++count}`)
  mkdirSync(d, { recursive: true })
  writeFileSync(join(d, "package.json"), `${JSON.stringify({ name: "app", version: "1.0.0" })}\n`)
  return d
}

function cli(d: string, argv: readonly string[]) {
  const stdout: string[] = []
  const stderr: string[] = []
  const io: Io = {
    stdout: (t) => stdout.push(t),
    stderr: (t) => stderr.push(t),
    now: () => "2026-12-25 00:00 +09:00",
    git: () => null,
    cwd: () => d
  }
  const code = run(argv, io)
  return { code, out: stdout.join(""), err: stderr.join("") }
}

/** 設定のファイルを、そのフォルダで渡して流す（scaffold と check は、--config で） */
const withConfig = (d: string, argv: readonly string[]) =>
  cli(d, [...argv, "--config", join(d, "robustive.config.ts")])

/** フォルダの下の全部のファイル（道 → 中身。node_modules は見ない） */
function snapshot(root: string, sub = ""): Map<string, string> {
  const out = new Map<string, string>()
  const walk = (rel: string): void => {
    for (const e of readdirSync(join(root, rel), { withFileTypes: true })) {
      const p = rel === "" ? e.name : `${rel}/${e.name}`
      if (e.name === "node_modules") continue
      if (e.isDirectory()) walk(p)
      else out.set(p, readFileSync(join(root, p), "utf8"))
    }
  }
  walk(sub)
  return out
}

const OPTIONS: InitJavaOptions = {
  language: "ja",
  basePackage: "com.example.app",
  root: "java",
  actorKinds: ["nobody", "authenticatedUser"]
}

const byPath = (o: InitJavaOptions): Map<string, string> =>
  new Map(initJavaFiles(o).map((f) => [f.path, f.text]))

describe("Java の土台の文（java-usecase-api.md の 1〜7 節）", () => {
  it("置き場は Java の根の下、パッケージの道。表の順", () => {
    expect(initJavaFiles(OPTIONS).map((f) => f.path)).toEqual([
      "java/settings.gradle.kts",
      "java/build.gradle.kts",
      "java/domain/build.gradle.kts",
      "java/implementation/build.gradle.kts",
      "java/.gitignore",
      "java/domain/src/main/java/com/example/app/domain/actors/AppActor.java",
      "java/implementation/src/main/java/com/example/app/implementation/shared/InvalidEntryValues.java",
      "java/implementation/src/main/java/com/example/app/implementation/shared/EntryRefused.java",
      "java/implementation/src/main/java/com/example/app/implementation/shared/ActorRefusal.java",
      "java/implementation/src/main/java/com/example/app/implementation/backend/UsecaseApi.java",
      "java/implementation/src/main/java/com/example/app/implementation/backend/GoalBody.java",
      "java/implementation/src/main/java/com/example/app/implementation/backend/BackendDependencies.java",
      "java/implementation/src/main/java/com/example/app/implementation/backend/UsecaseApiController.java",
      "java/implementation/src/main/java/com/example/app/implementation/backend/ActorResolver.java",
      "java/implementation/src/main/java/com/example/app/implementation/backend/Application.java",
      "java/implementation/src/main/resources/application.properties",
      "java/implementation/src/test/java/com/example/app/implementation/backend/UsecaseApiTest.java"
    ])
  })

  it("パッケージと、Java の根のフォルダの名前で決まる", () => {
    const files = byPath({ ...OPTIONS, basePackage: "app", root: "backend" })
    expect(files.get("backend/settings.gradle.kts")).toContain('rootProject.name = "backend"\n')
    expect(files.get("backend/implementation/src/main/resources/application.properties")).toBe(
      "spring.application.name=backend\n# 要求ごとに、仮想スレッドで流す（振る舞いは、止めて待つ形で書く）\nspring.threads.virtual.enabled=true\n"
    )
    for (const [path, text] of files) {
      if (!path.endsWith(".java")) continue
      expect(text.split("\n")[0], path).toMatch(/^package app\.(domain|implementation)\.[a-z]+;$/)
      expect(text, path).not.toContain("com.example")
    }
    expect(
      files.get("backend/implementation/src/main/java/app/implementation/backend/GoalBody.java")
    ).toContain('MODELS_PACKAGE = "app.domain.models";')
    expect(byPath(OPTIONS).get("java/settings.gradle.kts")).toContain('rootProject.name = "java"\n')
  })

  it("版は、根の build.gradle.kts の 1 か所", () => {
    const files = byPath(OPTIONS)
    const build = files.get("java/build.gradle.kts") ?? ""
    expect(build).toContain(
      `plugins { id("org.springframework.boot") version "${SPRING_BOOT_VERSION}" apply false }`
    )
    expect(build).toContain(`val javaVersion = ${JAVA_VERSION}\n`)
    expect(build).toContain(
      `val robustiveJava = "io.github.robustive:robustive-java:${ROBUSTIVE_JAVA_VERSION}"\n`
    )
    expect(build).toContain('java.srcDir("src/generated/java")')
    for (const [path, text] of files) {
      if (path === "java/build.gradle.kts") continue
      expect(text, path).not.toContain(SPRING_BOOT_VERSION)
      expect(text, path).not.toContain(`robustive-java:${ROBUSTIVE_JAVA_VERSION}`)
    }
  })

  it("言語で、注釈が変わる。英語には日本語を入れない。コードの行は、言語で変わらない", () => {
    const ja = byPath(OPTIONS)
    const en = byPath({ ...OPTIONS, language: "en" })
    expect([...en.keys()]).toEqual([...ja.keys()])
    const isComment = (line: string): boolean => /^\s*(\/\/|\/\*\*|\*|#)/.test(line)
    for (const [path, text] of en) {
      expect(text, path).not.toMatch(/[ぁ-んァ-ヶ一-龠]/)
      // 試験の名前（メソッドの名前）と、誤りの文のほかは、注釈を除けば、同じ
      if (path.endsWith("UsecaseApiTest.java") || path.endsWith("GoalBody.java")) continue
      const code = (t: string): string[] => t.split("\n").filter((l) => !isComment(l))
      expect(code(text), path).toEqual(code(ja.get(path) ?? ""))
    }
    expect(ja.get("java/.gitignore")).toBe(".gradle/\nbuild/\n")
  })

  it("Spring（と、サーブレット）を読むのは、backend の入口の 4 つだけ（java-usecase-api.md の 1 節）", () => {
    const spring = [...byPath(OPTIONS)]
      .filter(([p, t]) => p.endsWith(".java") && /import (org\.springframework|jakarta)\./.test(t))
      .map(([p]) => p.slice(p.lastIndexOf("/") + 1))
      .sort()
    expect(spring).toEqual([
      "ActorResolver.java",
      "Application.java",
      "BackendDependencies.java",
      "UsecaseApiController.java"
    ])
  })

  it("AppActor は、設定の表の鍵ごとの record。nobody は部品なし、ほかは (String id)", () => {
    const actor =
      byPath({ ...OPTIONS, actorKinds: ["nobody", "authenticatedUser", "librarian"] }).get(
        "java/domain/src/main/java/com/example/app/domain/actors/AppActor.java"
      ) ?? ""
    expect(actor).toContain("public sealed interface AppActor extends Actor {\n")
    expect(actor).toContain("  record Nobody() implements AppActor {\n")
    expect(actor).toContain("  record AuthenticatedUser(String id) implements AppActor {\n")
    expect(actor).toContain("  record Librarian(String id) implements AppActor {\n")
    expect(actor).toContain("      return ActorKind.librarian;\n")
    const application =
      byPath(OPTIONS).get(
        "java/implementation/src/main/java/com/example/app/implementation/backend/Application.java"
      ) ?? ""
    expect(application).toContain("  @ConditionalOnMissingBean(ActorResolver.class)\n")
    expect(application).toContain("    return request -> new AppActor.Nobody();\n")
  })

  it("表に nobody が無い（か、表でない）ときは、AppActor と、ActorResolver の仮の中身を置かない", () => {
    for (const actorKinds of [["member"], null]) {
      const files = byPath({ ...OPTIONS, actorKinds })
      expect([...files.keys()].some((p) => p.endsWith("AppActor.java"))).toBe(false)
      const application =
        files.get(
          "java/implementation/src/main/java/com/example/app/implementation/backend/Application.java"
        ) ?? ""
      expect(application).not.toContain("ConditionalOnMissingBean")
      expect(application).not.toContain("AppActor")
    }
  })

  it("同じ入力からは、同じ文", () => {
    expect(initJavaFiles(OPTIONS)).toEqual(initJavaFiles({ ...OPTIONS }))
  })
})

/** 0 個の形の生成物（中立の形と、道具が持つ Java の層）の道 */
const generatedOf = (snap: Map<string, string>, contract: string): string[] =>
  [...snap.keys()].filter((p) => p === contract || p.includes("/src/generated/java/")).sort()

describe("init --backend java（1 つのフォルダの形）", () => {
  it("土台と 0 個の生成物を置き、直後の check が 0。2 度めは全部 [exists]", () => {
    const d = product()
    const r = cli(d, [
      "init",
      "--backend",
      "java",
      "--base-package",
      "com.example.app",
      "--no-example"
    ])
    expect(r.err).toBe("")
    expect(r.code).toBe(0)
    for (const f of initJavaFiles(OPTIONS)) {
      expect(readFileSync(join(d, f.path), "utf8"), f.path).toBe(f.text)
    }
    const snap = snapshot(d)
    expect(generatedOf(snap, "contract/scenes.json")).toEqual([
      "contract/scenes.json",
      "java/domain/src/generated/java/com/example/app/domain/actors/ActorKind.java",
      "java/domain/src/generated/java/com/example/app/domain/usecases/R.java",
      "java/domain/src/generated/java/com/example/app/domain/usecases/ResponseDirective.java",
      "java/domain/src/generated/java/com/example/app/domain/usecases/UsecaseCatalog.java",
      "java/implementation/src/generated/java/com/example/app/implementation/behaviors/BehaviorDelegates.java"
    ])
    // ActorKind に、設定の表の鍵（定義が 0 個なので、表の鍵だけ。java-usecase-api.md の 3 節）
    expect(
      snap.get("java/domain/src/generated/java/com/example/app/domain/actors/ActorKind.java")
    ).toContain("public enum ActorKind {\n  nobody,\n  authenticatedUser\n}\n")
    expect(JSON.parse(snap.get("contract/scenes.json") ?? "{}")).toMatchObject({
      actors: { kinds: [{ name: "nobody" }, { name: "authenticatedUser" }] }
    })
    // 終わりの知らせ
    const infos = r.out.split("\n").filter((l) => l.startsWith("[INFO]"))
    expect(infos).toEqual([
      '[INFO]: Run "npm install" to install the added dependencies',
      '[INFO]: build the backend with "gradle build" in java (start it with "gradle :implementation:bootRun"); no Gradle wrapper is placed, run "gradle wrapper" there to add one',
      "[INFO]: when you add a use case, add its dependencies to java/implementation/src/main/java/com/example/app/implementation/backend/BackendDependencies.java (the Java compiler stops until you do)"
    ])
    // 入れる前でも、入れたあとでも、check は 0
    expect(withConfig(d, ["check"]).code).toBe(0)
    linkModules(d)
    const c = withConfig(d, ["check"])
    expect(c.err).toBe("")
    expect(c.code).toBe(0)
    // 2 度め
    const again = cli(d, ["init"])
    expect(again.code).toBe(0)
    expect(again.out).not.toMatch(/^\[(gen|rewrite)\]:/m)
    expect(snapshot(d)).toEqual(snap)
  })

  it("0 個の生成物は、scaffold の出力と 1 バイトも同じ（入れたあとの scaffold と比べる）", () => {
    const d = product()
    expect(
      cli(d, ["init", "--backend", "java", "--base-package", "app", "--lang", "en", "--no-example"])
        .code
    ).toBe(0)
    const before = snapshot(d)
    const generated = generatedOf(before, "contract/scenes.json")
    expect(generated.length).toBe(6)
    for (const p of generated) rmSync(join(d, p))
    linkModules(d)
    const s = withConfig(d, ["scaffold"])
    expect(s.err).toBe("")
    expect(s.code).toBe(0)
    expect(snapshot(d)).toEqual(before)
  })

  it("表に nobody が無ければ、AppActor を置かず、そう言う。check は 0", () => {
    const d = product()
    writeFileSync(
      join(d, "robustive.config.ts"),
      `import { defineConfig } from "@robustive/robustive-harness-ts"

export default defineConfig({
  usecases: "src/domain/usecases",
  source: ["src"],
  project: "tsconfig.json",
  out: "diagrams",
  architecture: "client-server",
  subjects: { actors: { member: "会員" } },
  code: { backend: "java", java: { basePackage: "app" } }
})
`
    )
    const r = cli(d, ["init", "--no-example"])
    expect(r.code).toBe(0)
    expect(existsSync(join(d, "java/domain/src/main/java/app/domain/actors/AppActor.java"))).toBe(
      false
    )
    expect(r.out).toContain(
      "[INFO]: subjects.actors in robustive.config.ts is not a table with nobody, so AppActor.java and the placeholder ActorResolver were not placed; write the actor classes (kind() returns ActorKind) and an ActorResolver bean\n"
    )
    expect(
      readFileSync(
        join(d, "java/domain/src/generated/java/app/domain/actors/ActorKind.java"),
        "utf8"
      )
    ).toContain("public enum ActorKind {\n  member\n}\n")
    expect(withConfig(d, ["check"]).code).toBe(0)
  })

  it("定義がもうあれば、0 個の生成物は作らず、scaffold を流すよう言う", () => {
    const d = product()
    expect(cli(d, ["init", "--backend", "java", "--base-package", "app", "--example"]).code).toBe(0)
    rmSync(join(d, "contract"), { recursive: true, force: true })
    rmSync(join(d, "java/domain/src/generated"), { recursive: true, force: true })
    const r = cli(d, ["init"])
    expect(r.code).toBe(0)
    expect(existsSync(join(d, "contract/scenes.json"))).toBe(false)
    expect(existsSync(join(d, "java/domain/src/generated"))).toBe(false)
    expect(r.out).toContain(
      '[INFO]: use case definitions already exist, so the neutral contract and the Java generated files were not created; run "npx robustive scaffold"\n'
    )
  })
})

describe("init --projects（分けた形）", () => {
  it("バックエンドの根に置き、直後の check が 0。0 個の生成物は、scaffold の出力と同じ", () => {
    const d = product()
    const r = cli(d, ["init", "--projects", "--base-package", "app"])
    expect(r.err).toBe("")
    expect(r.code).toBe(0)
    for (const f of initJavaFiles({ ...OPTIONS, basePackage: "app", root: "backend" })) {
      expect(readFileSync(join(d, f.path), "utf8"), f.path).toBe(f.text)
    }
    expect(withConfig(d, ["check"]).code).toBe(0)
    const before = snapshot(d)
    const generated = generatedOf(before, "usecase-contract/scenes.json")
    expect(generated.length).toBe(6)
    for (const p of generated) rmSync(join(d, p))
    linkModules(d)
    const s = withConfig(d, ["scaffold"])
    expect(s.err).toBe("")
    expect(s.code).toBe(0)
    expect(snapshot(d)).toEqual(before)
    const c = withConfig(d, ["check"])
    expect(c.err).toBe("")
    expect(c.code).toBe(0)
  })
})

describe("actors.kinds（java-usecase-api.md の 3 節）", () => {
  const EXAMPLE = join(ROOT, "examples", "app-java")
  /** 見本のアプリを写し、設定の subjects.actors を差し替えて、scaffold を流す。中立の形の種別の並び */
  const kindsWith = (actors: string): string[] => {
    const d = join(dir, `case${++count}`)
    cpSync(EXAMPLE, d, {
      recursive: true,
      filter: (src) => !relative(EXAMPLE, src).startsWith("node_modules")
    })
    linkTool(d)
    const config = join(d, "robustive.config.ts")
    const text = readFileSync(config, "utf8")
    const next = text.replace(
      /subjects: \{ actors: [^\n]*\} \},\n/,
      `subjects: { actors: ${actors} },\n`
    )
    expect(next).not.toBe(text)
    writeFileSync(config, next)
    const r = withConfig(d, ["scaffold"])
    expect(r.code, r.err).toBe(0)
    const contract = JSON.parse(readFileSync(join(d, "contract/scenes.json"), "utf8")) as {
      actors: { kinds: { name: string }[] }
    }
    return contract.actors.kinds.map((k) => k.name)
  }

  it("定義の鍵のあとに、表の鍵のうち無いものを、設定の順で足す", () => {
    expect(
      kindsWith(`{ auditor: "監査", scheduler: "タイマー", guest: "来訪者", member: "会員" }`)
    ).toEqual(["nobody", "member", "librarian", "scheduler", "auditor", "guest"])
  })

  it("表でなければ（主語の並び）、足さない", () => {
    expect(kindsWith(`["会員", "司書", "タイマー"]`)).toEqual([
      "nobody",
      "member",
      "librarian",
      "scheduler"
    ])
  })
})
