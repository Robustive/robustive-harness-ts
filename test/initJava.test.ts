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
import { pathToFileURL } from "node:url"
import ts from "typescript"
import { afterAll, afterEach, describe, expect, it, vi } from "vitest"
import { run, type Io } from "../src/command.js"
import {
  initBaseFiles,
  type InitBaseOptions,
  gradleScriptText,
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

  it("ActorRefusal は、種別の名前でなく、ActorKind の unauthenticated() を読む（specifications/authorizations.md の 7.3 節）", () => {
    const text =
      byPath(OPTIONS).get(
        "java/implementation/src/main/java/com/example/app/implementation/shared/ActorRefusal.java"
      ) ?? ""
    expect(text).toContain("import com.example.app.domain.actors.ActorKind;\n")
    expect(text).toContain(
      "    return actor.kind() instanceof ActorKind kind && kind.unauthenticated()\n        ? unauthorized\n        : forbidden;\n"
    )
    expect(text).not.toContain('"nobody"')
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
    ).toContain(
      "public enum ActorKind {\n  nobody,\n  authenticatedUser;\n\n" +
        "  /** サインインしていない人の種別か（設定の {@code subjects.actors} で {@code signsInAs} を持つ種別。断られたら 401） */\n" +
        "  public boolean unauthenticated() {\n    return this == nobody;\n  }\n}\n"
    )
    // サインインしていない人の種別に、サインインしたあとの種別を添える（specifications/authorizations.md の 7.3 節）
    expect(JSON.parse(snap.get("contract/scenes.json") ?? "{}")).toMatchObject({
      actors: {
        kinds: [{ name: "nobody", signsInAs: ["authenticatedUser"] }, { name: "authenticatedUser" }]
      }
    })
    // 終わりの知らせ
    const infos = r.out.split("\n").filter((l) => l.startsWith("[INFO]"))
    expect(infos).toEqual([
      '[INFO]: Run "npm install" to install the added dependencies',
      '[INFO]: build the backend with "gradle build" in java (start it with "gradle :implementation:bootRun"); no Gradle wrapper is placed: run "gradle wrapper" there once, and then "./gradlew build" works too',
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
    ).toContain("public enum ActorKind {\n  member;\n\n")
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

describe("init: Gradle の設定がもうあるとき（java-usecase-api.md の 10 節）", () => {
  const JAVA_INIT = [
    "init",
    "--backend",
    "java",
    "--base-package",
    "com.example.app",
    "--no-example"
  ]
  const BUILD_NOTICE =
    '[INFO]: build the backend with "gradle build" in java (start it with "gradle :implementation:bootRun"); no Gradle wrapper is placed: run "gradle wrapper" there once, and then "./gradlew build" works too'
  const existingNotice = (files: string): string =>
    `[INFO]: java already has Gradle settings (${files}), so robustive did not write them; add what the placed code needs: the source folder "src/generated/java" in domain and implementation, "io.github.robustive:robustive-java:${ROBUSTIVE_JAVA_VERSION}" (api, in domain), Spring Boot ${SPRING_BOOT_VERSION} with "spring-boot-starter-webmvc" in implementation (which depends on domain), Java ${JAVA_VERSION}, UTF-8 sources (see "Java Usecase API" in the README)`
  const infosOf = (out: string): string[] => out.split("\n").filter((l) => l.startsWith("[INFO]"))
  const place = (d: string, path: string, text: string): void => {
    mkdirSync(join(d, path, ".."), { recursive: true })
    writeFileSync(join(d, path), text)
  }

  it("1 つが違う中身なら、触らずに、そのファイルの名前だけを、ビルドの案内のすぐあとに言う", () => {
    const d = product()
    place(d, "java/build.gradle.kts", "// existing\n")
    const r = cli(d, JAVA_INIT)
    expect(r.code).toBe(0)
    expect(readFileSync(join(d, "java/build.gradle.kts"), "utf8")).toBe("// existing\n")
    expect(r.out).toMatch(/^\[exists\]: \S*\/java\/build\.gradle\.kts$/m)
    const infos = infosOf(r.out)
    const at = infos.indexOf(BUILD_NOTICE)
    expect(at).toBeGreaterThanOrEqual(0)
    expect(infos[at + 1]).toBe(existingNotice("build.gradle.kts"))
    expect(infos.filter((l) => l.includes("already has Gradle settings"))).toHaveLength(1)
  })

  it("2 つ以上なら、settings、build、domain、implementation の順に「, 」で", () => {
    const d = product()
    // モジュールの build.gradle.kts が無い形（台本を置かない。前の文のまま。台本を置く形は、下の describe）
    place(d, "java/build.gradle.kts", "// existing\n")
    place(d, "java/settings.gradle.kts", "// existing\n")
    const r = cli(d, JAVA_INIT)
    expect(r.code).toBe(0)
    expect(infosOf(r.out)).toContain(existingNotice("settings.gradle.kts, build.gradle.kts"))
  })

  it("init が置いたままなら、2 度めの init で言わない", () => {
    const d = product()
    expect(infosOf(cli(d, JAVA_INIT).out).join("\n")).not.toContain("already has Gradle settings")
    const again = cli(d, ["init"])
    expect(again.code).toBe(0)
    expect(infosOf(again.out).join("\n")).not.toContain("already has Gradle settings")
    expect(infosOf(again.out)).toContain(BUILD_NOTICE)
  })

  it("Java の根に gradlew があれば、ビルドの案内は ./gradlew（wrapper を作れとは言わない）", () => {
    const d = product()
    place(d, "java/gradlew", "#!/bin/sh\n")
    const r = cli(d, JAVA_INIT)
    expect(r.code).toBe(0)
    const infos = infosOf(r.out)
    expect(infos).toContain(
      '[INFO]: build the backend with "./gradlew build" in java (start it with "./gradlew :implementation:bootRun")'
    )
    expect(infos.join("\n")).not.toContain("gradle wrapper")
  })
})

describe("道具が持つ Gradle の台本（java-usecase-api.md の 10 節）", () => {
  const JAVA_INIT = [
    "init",
    "--backend",
    "java",
    "--base-package",
    "com.example.app",
    "--no-example"
  ]
  const scriptedNotice = (files: string, scripted: string): string =>
    `[INFO]: java already has Gradle settings (${files}), so robustive did not write them; add apply(from = "robustive.gradle.kts") to ${scripted} (robustive wrote those scripts: the generated sources, robustive-java ${ROBUSTIVE_JAVA_VERSION}, UTF-8), and add the rest yourself: Spring Boot ${SPRING_BOOT_VERSION} with "spring-boot-starter-webmvc" in implementation (which depends on domain), Java ${JAVA_VERSION}`
  const infosOf = (out: string): string[] => out.split("\n").filter((l) => l.startsWith("[INFO]"))
  const place = (d: string, path: string, text: string): void => {
    mkdirSync(join(d, path, ".."), { recursive: true })
    writeFileSync(join(d, path), text)
  }
  const SCRIPTS = ["java/domain/robustive.gradle.kts", "java/implementation/robustive.gradle.kts"]

  it("台本の文（日本語）: 頭の注釈、源のフォルダ、robustive-java を implementation で、UTF-8。型つきの名前を使わない", () => {
    expect(gradleScriptText("ja")).toBe(
      [
        `// robustive が作る Gradle の台本（robustive scaffold が作り直す。手で直さない）。このモジュールの build.gradle.kts の終わりに apply(from = "robustive.gradle.kts") と書いて読む`,
        `// Java の版、Spring Boot、モジュールの間の依存は、ここに無い（build.gradle.kts に書く）`,
        ``,
        `// 道具が作るソース（robustive scaffold。手で直さない）を、本体のソースに足す`,
        `configure<SourceSetContainer> { named("main") { java.srcDir("src/generated/java") } }`,
        ``,
        `// 実行の仕組み（robustive-java）。java-library でないモジュールでも読めるように、implementation で足す`,
        `dependencies { "implementation"("io.github.robustive:robustive-java:${ROBUSTIVE_JAVA_VERSION}") }`,
        ``,
        `tasks.withType<JavaCompile>().configureEach { options.encoding = "UTF-8" }`,
        ``
      ].join("\n")
    )
  })

  it("台本の文（英語）: 注釈だけが英語。中身は同じ", () => {
    const en = gradleScriptText("en")
    expect(en.split("\n")[0]).toBe(
      `// A Gradle script robustive writes (robustive scaffold rewrites it; do not edit it). Read it with apply(from = "robustive.gradle.kts") at the end of this module's build.gradle.kts`
    )
    const code = (t: string): string[] => t.split("\n").filter((l) => !l.startsWith("//"))
    expect(code(en)).toEqual(code(gradleScriptText("ja")))
    expect(en).not.toMatch(/[ぁ-んァ-ヶ一-龠]/)
  })

  it("init: implementation/build.gradle.kts だけが違えば、implementation にだけ置き、知らせは apply の 1 行を言う", () => {
    const d = product()
    place(d, "java/implementation/build.gradle.kts", "// existing\n")
    const r = cli(d, JAVA_INIT)
    expect(r.code).toBe(0)
    expect(readFileSync(join(d, "java/implementation/build.gradle.kts"), "utf8")).toBe(
      "// existing\n"
    )
    expect(readFileSync(join(d, "java/implementation/robustive.gradle.kts"), "utf8")).toBe(
      gradleScriptText("ja")
    )
    expect(existsSync(join(d, "java/domain/robustive.gradle.kts"))).toBe(false)
    expect(r.out).toMatch(/^\[gen\]: \S*\/java\/implementation\/robustive\.gradle\.kts$/m)
    expect(infosOf(r.out)).toContain(
      scriptedNotice("implementation/build.gradle.kts", "implementation/build.gradle.kts")
    )
    expect(r.out).not.toContain("add what the placed code needs")
  })

  it("init: 2 つのモジュールが違えば、両方に置き、「 and 」で並べる。設定の言葉が en なら、台本の注釈も英語。2 度めは [exists] で、知らせは同じ", () => {
    const d = product()
    place(d, "java/settings.gradle.kts", "// existing\n")
    place(d, "java/domain/build.gradle.kts", "plugins { java }\n")
    place(d, "java/implementation/build.gradle.kts", "// existing\n")
    const r = cli(d, [...JAVA_INIT, "--lang", "en"])
    expect(r.code).toBe(0)
    for (const s of SCRIPTS) {
      expect(readFileSync(join(d, s), "utf8"), s).toBe(gradleScriptText("en"))
    }
    const notice = scriptedNotice(
      "settings.gradle.kts, domain/build.gradle.kts, implementation/build.gradle.kts",
      "domain/build.gradle.kts and implementation/build.gradle.kts"
    )
    expect(infosOf(r.out)).toContain(notice)
    const again = cli(d, ["init"])
    expect(again.code).toBe(0)
    for (const s of SCRIPTS) {
      expect(again.out).toMatch(new RegExp(`^\\[exists\\]: \\S*/${s.replace(/\./g, "\\.")}$`, "m"))
    }
    expect(infosOf(again.out)).toContain(notice)
  })

  it("init: 根や settings だけが違えば（台本を置くモジュールが無い）、置かずに、前の文のまま", () => {
    const d = product()
    place(d, "java/settings.gradle.kts", "// existing\n")
    place(d, "java/build.gradle.kts", "// existing\n")
    const r = cli(d, JAVA_INIT)
    expect(r.code).toBe(0)
    for (const s of SCRIPTS) expect(existsSync(join(d, s)), s).toBe(false)
    expect(r.out).not.toContain("robustive.gradle.kts")
    expect(infosOf(r.out).join("\n")).toContain(
      "already has Gradle settings (settings.gradle.kts, build.gradle.kts), so robustive did not write them; add what the placed code needs:"
    )
  })

  it("init が置いた設定のプロダクトには、置かない。scaffold も、作らない・言わない", () => {
    const d = product()
    expect(cli(d, JAVA_INIT).code).toBe(0)
    linkModules(d)
    const s = withConfig(d, ["scaffold"])
    expect(s.code, s.err).toBe(0)
    for (const p of SCRIPTS) expect(existsSync(join(d, p)), p).toBe(false)
    expect(s.out).not.toContain("robustive.gradle.kts")
  })

  it("scaffold: 台本があるモジュールだけ、今の文に作り直し（[gen]）、同じなら [exists]。無いモジュールには作らない", () => {
    const d = product()
    place(d, "java/implementation/build.gradle.kts", "// existing\n")
    expect(cli(d, JAVA_INIT).code).toBe(0)
    linkModules(d)
    const script = join(d, "java/implementation/robustive.gradle.kts")
    writeFileSync(script, "// old version\n")
    const s = withConfig(d, ["scaffold"])
    expect(s.code, s.err).toBe(0)
    expect(readFileSync(script, "utf8")).toBe(gradleScriptText("ja"))
    expect(s.out).toMatch(/^ +\[gen\]: \S*\/java\/implementation\/robustive\.gradle\.kts$/m)
    expect(existsSync(join(d, "java/domain/robustive.gradle.kts"))).toBe(false)
    expect(s.out).not.toContain("domain/robustive.gradle.kts")
    const again = withConfig(d, ["scaffold"])
    expect(again.code, again.err).toBe(0)
    expect(again.out).toMatch(/^ +\[exists\]: \S*\/java\/implementation\/robustive\.gradle\.kts$/m)
    // check は、台本を見ない
    writeFileSync(script, "// changed by hand\n")
    expect(withConfig(d, ["check"]).code).toBe(0)
  })

  it("init --projects: バックエンドの根のモジュールに置き、scaffold が作り直す", () => {
    const d = product()
    place(d, "backend/domain/build.gradle.kts", "plugins { java }\n")
    const r = cli(d, ["init", "--projects", "--lang", "ja", "--base-package", "app"])
    expect(r.err).toBe("")
    expect(r.code).toBe(0)
    const script = join(d, "backend/domain/robustive.gradle.kts")
    expect(readFileSync(script, "utf8")).toBe(gradleScriptText("ja"))
    expect(existsSync(join(d, "backend/implementation/robustive.gradle.kts"))).toBe(false)
    expect(r.out).toContain(
      `[INFO]: backend already has Gradle settings (domain/build.gradle.kts), so robustive did not write them; add apply(from = "robustive.gradle.kts") to domain/build.gradle.kts (robustive wrote those scripts`
    )
    linkModules(d)
    writeFileSync(script, "// old version\n")
    const s = withConfig(d, ["scaffold"])
    expect(s.code, s.err).toBe(0)
    expect(readFileSync(script, "utf8")).toBe(gradleScriptText("ja"))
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

/** フロントの届け口の置き場（1 つのフォルダの形。java-usecase-api.md の 9 節） */
const HTTP_PORT = "src/implementation/frontend-shared/httpBackendPort.ts"

const baseOptions = (language: "ja" | "en", backend: "typescript" | "java"): InitBaseOptions => ({
  language,
  backend,
  paths: {
    usecases: "src/domain/usecases",
    frontendChoreographies: "src/implementation/frontend-shared/choreographies",
    backendChoreographies: "src/implementation/backend/choreographies",
    scenarioSupport: "src/implementation/test/support/scenario.ts"
  }
})

const portText = (language: "ja" | "en"): string => {
  const file = initBaseFiles(baseOptions(language, "java"), false).find((f) => f.path === HTTP_PORT)
  if (file === undefined) throw new Error("届け口が無い")
  return file.text
}

const JAPANESE = /[\u3040-\u30ff\u4e00-\u9fff]/

describe("フロントの届け口（httpBackendPort.ts。java-usecase-api.md の 9 節）", () => {
  it("バックエンドが Java のときだけ、土台に入る。TypeScript には置かない", () => {
    for (const language of ["ja", "en"] as const) {
      const paths = (backend: "typescript" | "java"): string[] =>
        initBaseFiles(baseOptions(language, backend), false).map((f) => f.path)
      expect(paths("java")).toContain(HTTP_PORT)
      expect(paths("typescript")).not.toContain(HTTP_PORT)
    }
  })

  it("言語で注釈だけが変わる。英語には日本語を入れない。口の型は、共通の handOverToBackend から読む", () => {
    const ja = portText("ja")
    const en = portText("en")
    expect(en).not.toMatch(JAPANESE)
    expect(ja).toMatch(JAPANESE)
    const code = (t: string): string[] => t.split("\n").filter((l) => !/^\s*(\/\*\*|\*)/.test(l))
    expect(code(en)).toEqual(code(ja))
    expect(ja.split("\n")[0]).toBe('import type { BackendPort } from "../shared/handOverToBackend"')
    expect(ja).toContain(
      "export const httpBackendPort =\n  (baseUrl: string, init: RequestInit = {}): BackendPort =>\n"
    )
    expect(portText("ja")).toBe(ja)
  })

  describe("動き（文を JavaScript に直して、fetch を差し替えて呼ぶ）", () => {
    type Port = (
      baseUrl: string,
      init?: RequestInit
    ) => (request: {
      domain: string
      usecase: string
      course: string
      scene: string
      values: Record<string, unknown>
      id: string
    }) => Promise<{ status: number; body: unknown }>

    const load = async (): Promise<Port> => {
      const js = ts.transpileModule(portText("en"), {
        compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 }
      }).outputText
      const file = join(dir, `httpBackendPort${++count}.mjs`)
      writeFileSync(file, js)
      const mod = (await import(pathToFileURL(file).href)) as { httpBackendPort: Port }
      return mod.httpBackendPort
    }

    const request = {
      domain: "図書 館",
      usecase: "addNote",
      course: "basics",
      scene: "a/b?c",
      values: { text: "x" },
      id: "t-1"
    }

    afterEach(() => {
      vi.unstubAllGlobals()
    })

    it("道、メソッド、見出し、本文。init の method と body は使わず、ほかは渡す", async () => {
      const calls: [string, RequestInit][] = []
      vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
        calls.push([url, init])
        return new Response('{"course":"goals","scene":"done"}', { status: 201 })
      })
      const port = (await load())("http://localhost:8080", {
        credentials: "include",
        method: "GET",
        body: "ignored",
        headers: { Authorization: "Bearer t", "Content-Type": "text/plain" }
      })
      expect(await port(request)).toEqual({
        status: 201,
        body: { course: "goals", scene: "done" }
      })
      expect(calls).toHaveLength(1)
      const [url, init] = calls[0] ?? ["", {}]
      expect(url).toBe(
        "http://localhost:8080/api/domain/%E5%9B%B3%E6%9B%B8%20%E9%A4%A8/usecase/addNote/course/basics/scene/a%2Fb%3Fc"
      )
      expect(init.method).toBe("POST")
      expect(init.credentials).toBe("include")
      expect(init.body).toBe('{"text":"x","meta":{"id":"t-1"}}')
      const headers = new Headers(init.headers)
      expect(headers.get("content-type")).toBe("application/json")
      expect(headers.get("authorization")).toBe("Bearer t")
    })

    it("本文が JSON として読めなければ（空も）、body は undefined", async () => {
      for (const text of ["", "not json", "<html></html>"]) {
        vi.stubGlobal("fetch", async () => new Response(text, { status: 502 }))
        expect(await (await load())("http://x")(request)).toEqual({ status: 502, body: undefined })
      }
    })

    it("fetch が投げた誤りは、そのまま投げる", async () => {
      const error = new TypeError("fetch failed")
      vi.stubGlobal("fetch", async () => {
        throw error
      })
      await expect((await load())("http://x")(request)).rejects.toBe(error)
    })
  })

  it("init --backend java が置き、CLAUDE.md の節に行を出す。2 度めは [exists]", () => {
    for (const language of ["ja", "en"] as const) {
      const d = product()
      const r = cli(d, [
        "init",
        "--lang",
        language,
        "--backend",
        "java",
        "--base-package",
        "app",
        "--no-example"
      ])
      expect(r.err).toBe("")
      expect(r.code).toBe(0)
      expect(r.out).toMatch(
        /^\[gen\]: \S*\/src\/implementation\/frontend-shared\/httpBackendPort\.ts$/m
      )
      expect(readFileSync(join(d, HTTP_PORT), "utf8")).toBe(portText(language))
      const row =
        language === "ja"
          ? `| フロントの届け口（HTTP で、バックエンドの Usecase API へ。init が置いた。プロダクトのもの） | \`${HTTP_PORT}\` |\n`
          : `| Frontend delivery port (HTTP, to the backend Usecase API; placed by init, owned by the product) | \`${HTTP_PORT}\` |\n`
      expect(readFileSync(join(d, "CLAUDE.md"), "utf8")).toContain(row)
      const again = cli(d, ["init"])
      expect(again.code).toBe(0)
      expect(again.out).toMatch(
        /^\[exists\]: \S*\/src\/implementation\/frontend-shared\/httpBackendPort\.ts$/m
      )
      // 消せば、節の行も消える（ファイルがあるときだけ）
      rmSync(join(d, HTTP_PORT))
      expect(cli(d, ["rules", "sync"]).code).toBe(0)
      expect(readFileSync(join(d, "CLAUDE.md"), "utf8")).not.toContain(row)
    }
  })

  it("init（バックエンドが TypeScript）は置かず、節に行も出さない", () => {
    const d = product()
    const r = cli(d, ["init", "--no-example"])
    expect(r.code).toBe(0)
    expect(existsSync(join(d, HTTP_PORT))).toBe(false)
    expect(r.out).not.toContain("httpBackendPort")
    expect(readFileSync(join(d, "CLAUDE.md"), "utf8")).not.toContain("httpBackendPort")
  })

  it("init --projects は、フロントの根に置き、フロントの節に行を出す。2 度めは [exists]", () => {
    const d = product()
    const r = cli(d, ["init", "--projects", "--base-package", "app"])
    expect(r.err).toBe("")
    expect(r.code).toBe(0)
    const placed = join(d, "frontend", HTTP_PORT)
    expect(readFileSync(placed, "utf8")).toBe(portText("ja"))
    expect(readFileSync(join(d, "frontend/CLAUDE.md"), "utf8")).toContain(
      `| 届け口（HTTP で、バックエンドの Usecase API へ。init が置いた。プロダクトのもの） | \`${HTTP_PORT}\` |\n`
    )
    for (const other of ["CLAUDE.md", "backend/CLAUDE.md"]) {
      expect(readFileSync(join(d, other), "utf8"), other).not.toContain("httpBackendPort")
    }
    const again = cli(d, ["init"])
    expect(again.code).toBe(0)
    expect(again.out).toMatch(/\[exists\]: \S*httpBackendPort\.ts\n/)
    expect(again.out).not.toMatch(/^\[(gen|rewrite)\]:/m)
  })
})

describe("生成の ActorKind の頭の注釈（scaffold-java.md の 6.2）", () => {
  it("定義の鍵と、設定の subjects.actors の表の鍵を集めたものと言う（ja／en）", () => {
    for (const [language, words] of [
      ["ja", "設定の {@code subjects.actors} の表の鍵"],
      ["en", "the keys of the {@code subjects.actors} table in the config"]
    ] as const) {
      const d = product()
      expect(
        cli(d, [
          "init",
          "--lang",
          language,
          "--backend",
          "java",
          "--base-package",
          "app",
          "--no-example"
        ]).code
      ).toBe(0)
      const text = readFileSync(
        join(d, "java/domain/src/generated/java/app/domain/actors/ActorKind.java"),
        "utf8"
      )
      expect(text.replace(/\n \* /g, " ")).toContain(words)
      expect(text).toContain("static authorizations")
    }
  })
})
