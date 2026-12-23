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
import { dirname, join, relative } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { run, type Io } from "../src/command.js"
import {
  importSpecifier,
  normalizePath,
  relativeImport,
  type ScaffoldImports
} from "../src/core/index.js"

/**
 * 雛形の読み込みの道（SPEC 8.6 節。設定の code.imports）。相対の道の計算（純粋な関数）と、scaffold が出した相対の道が、
 * 実際に、置き場のファイルを指すこと
 */

const dir = mkdtempSync(join(tmpdir(), "robustive-import-"))
afterAll(() => rmSync(dir, { recursive: true, force: true }))

let count = 0
function freshDir(): string {
  const d = join(dir, `case${++count}`)
  mkdirSync(d, { recursive: true })
  return d
}

function write(path: string, text: string): void {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, text)
}

describe("相対の道の計算（純粋な関数）", () => {
  it("normalizePath: `/` 区切りにし、`.` と `..` を畳む", () => {
    expect(normalizePath("src/./a//b/../c.ts")).toBe("src/a/c.ts")
    expect(normalizePath("a\\b\\c")).toBe("a/b/c")
    expect(normalizePath("../x/../../y")).toBe("../../y")
    expect(normalizePath("/r/a/../b")).toBe("/r/b")
    expect(normalizePath("/../a")).toBe("/a")
    expect(normalizePath("a/..")).toBe(".")
  })

  it("relativeImport: 同じフォルダは ./、上は ../。区切りは /", () => {
    expect(relativeImport("src/a/x.ts", "src/a/y")).toBe("./y")
    expect(relativeImport("src/a/b/x.ts", "src/a/y")).toBe("../y")
    expect(relativeImport("src/a/x.ts", "src/b/c/y")).toBe("../b/c/y")
    expect(
      relativeImport(
        "/p/src/implementation/shared/behaviors/shop/order.behavior.ts",
        "/p/src/domain/usecases/shop/order"
      )
    ).toBe("../../../../domain/usecases/shop/order")
    // 読み込む先が、出すファイルの上のフォルダそのもの（index.ts を指す）
    expect(relativeImport("src/a/b/x.ts", "src/a")).toBe("..")
    expect(relativeImport("src/a/x.ts", "src/a")).toBe(".")
    expect(relativeImport("x.ts", "y")).toBe("./y")
  })

  it("importSpecifier: alias か imports が無ければ別名のまま。relative なら exact、無ければ根から", () => {
    const imports: ScaffoldImports = {
      style: "relative",
      roots: { "@domain": "/p/src/domain", "@shared": "/p/lib/shared" },
      exact: { "@domain/usecases/shop/order": "/p/uc/shop/order" },
      files: { behavior: "/p/lib/shared/behaviors/shop/order.behavior.ts" }
    }
    expect(importSpecifier("@domain/actors", "behavior", undefined)).toBe("@domain/actors")
    expect(importSpecifier("@domain/actors", "behavior", { ...imports, style: "alias" })).toBe(
      "@domain/actors"
    )
    expect(importSpecifier("@domain/actors", "behavior", imports)).toBe(
      "../../../../src/domain/actors"
    )
    expect(importSpecifier("@domain/usecases/shop/order", "behavior", imports)).toBe(
      "../../../../uc/shop/order"
    )
    expect(importSpecifier("@shared/scenarioDelegate", "behavior", imports)).toBe(
      "../../scenarioDelegate"
    )
    // 置き場の無い種類、知らない根は、別名のまま
    expect(importSpecifier("@domain/actors", "behaviorSpec", imports)).toBe("@domain/actors")
    expect(importSpecifier("@other/x", "behavior", imports)).toBe("@other/x")
  })
})

// ---- scaffold が出した相対の道が、置き場のファイルを指す ----

const ORDER = `import { Scenario, empty, type Scenes } from "@lib/robustive"

export const OrderScenes = {
  basics: { ユーザは押す: empty, システムは確かめる: empty },
  alternatives: {},
  goals: { システムは出す: empty }
} satisfies Scenes
export type OrderScenes = typeof OrderScenes
export class OrderScenario extends Scenario<OrderScenes, never> {
  static readonly scenes = OrderScenes
  static readonly authorizations = { member: { basics: ["ユーザは押す"] } }
}
`

/**
 * 読み込む先（別名の根の、既定の置き場）に、空のファイルを並べる。一覧（`R`）と指示の型は、設定の usecases のフォルダ
 * （usecases。既定は src/domain/usecases）に置く
 */
function placeTargets(d: string, usecases = "src/domain/usecases"): void {
  for (const p of [
    "src/domain/actors/index.ts",
    `${usecases}/index.ts`,
    `${usecases}/directive.ts`,
    "src/implementation/shared/scenarioDelegate.ts",
    "src/implementation/shared/endpoints.ts",
    "src/implementation/shared/handOverToBackend.ts",
    "src/implementation/frontend-shared/choreographies/context.ts",
    "src/implementation/test/support/scenario.ts"
  ]) {
    write(join(d, p), "")
  }
}

function scaffold(d: string): { code: number; err: string } {
  const stderr: string[] = []
  const io: Io = {
    stdout: () => undefined,
    stderr: (t) => stderr.push(t),
    now: () => "2026-12-15 00:00 +09:00",
    git: () => null,
    cwd: () => d
  }
  return { code: run(["scaffold"], io), err: stderr.join("") }
}

/** フォルダの下の、全部の .ts（設定と定義と、空の置き物を除く雛形の候補） */
function tsFiles(root: string): string[] {
  const out: string[] = []
  const walk = (p: string): void => {
    for (const e of readdirSync(p, { withFileTypes: true })) {
      const q = join(p, e.name)
      if (e.isDirectory()) walk(q)
      else if (e.name.endsWith(".ts")) out.push(q)
    }
  }
  walk(root)
  return out.sort()
}

/** ファイルの、相対の読み込みの道（`./`、`../` で始まるもの）が、どれも、あるファイル（.ts か /index.ts）を指すか */
function unresolved(file: string): string[] {
  const text = readFileSync(file, "utf8")
  const specs = [...text.matchAll(/from "([^"]+)"/g)].map((m) => m[1] ?? "")
  return specs
    .filter((s) => s.startsWith("."))
    .filter((s) => {
      const base = join(dirname(file), s)
      return !existsSync(`${base}.ts`) && !existsSync(join(base, "index.ts"))
    })
    .map((s) => `${file}: ${s}`)
}

/** 雛形（behavior、2 つの choreography、振る舞いの試験の骨組み）の読み込みの道 */
function importsOf(file: string): string[] {
  return [...readFileSync(file, "utf8").matchAll(/from "([^"]+)"/g)].map((m) => m[1] ?? "")
}

describe("scaffold の、相対の道の雛形（SPEC 8.6 節）", () => {
  it("既定の置き場: 出した相対の道は、どれも、置き場のファイルを指す。別名は 1 つも残らない", () => {
    const d = freshDir()
    placeTargets(d)
    write(join(d, "src/domain/usecases/shop/order.ts"), ORDER)
    write(
      join(d, "robustive.config.ts"),
      `export default { usecases: "src/domain/usecases", out: "diagrams" }\n`
    )
    const r = scaffold(d)
    expect(r.err).toBe("")
    expect(r.code).toBe(0)
    const made = tsFiles(join(d, "src/implementation")).filter(
      (f) => readFileSync(f, "utf8") !== ""
    )
    expect(made.map((f) => relative(d, f))).toEqual([
      "src/implementation/backend/choreographies.generated.ts",
      "src/implementation/backend/choreographies/shop/order.choreography.ts",
      "src/implementation/frontend-shared/choreographies.generated.ts",
      "src/implementation/frontend-shared/choreographies/shop/order.choreography.ts",
      "src/implementation/shared/behaviors/shop/order.behavior.ts",
      "src/implementation/test/behavior/shop/order.behavior.spec.ts"
    ])
    for (const f of made) expect(unresolved(f)).toEqual([])
    for (const f of made) {
      expect(importsOf(f).filter((s) => s.startsWith("@"))).toEqual([])
    }
    // 見本の行（報告の例）
    expect(
      importsOf(join(d, "src/implementation/shared/behaviors/shop/order.behavior.ts"))
    ).toEqual([
      "../../../../domain/actors",
      "../../../../domain/usecases",
      "../../../../domain/usecases/shop/order",
      "../../scenarioDelegate"
    ])
    expect(
      importsOf(join(d, "src/implementation/backend/choreographies/shop/order.choreography.ts"))
    ).toEqual([
      "../../../../domain/usecases/shop/order",
      "../../../../domain/usecases/directive",
      "../../../shared/behaviors/shop/order.behavior",
      "../../../shared/handOverToBackend",
      "../../../shared/scenarioDelegate"
    ])
    expect(
      importsOf(
        join(d, "src/implementation/frontend-shared/choreographies/shop/order.choreography.ts")
      )
    ).toEqual([
      "../../../../domain/usecases",
      "../../../../domain/usecases/shop/order",
      "../../../../domain/usecases/directive",
      "../context",
      "../../../shared/behaviors/shop/order.behavior",
      "../../../shared/handOverToBackend",
      "../../../shared/scenarioDelegate"
    ])
    expect(
      importsOf(join(d, "src/implementation/test/behavior/shop/order.behavior.spec.ts"))
    ).toEqual(["vitest", "../../../../domain/usecases", "../../support/scenario"])
  })

  it("置き場を変えた設定（usecases と code の置き場）: 定義、R、指示の型は usecases から、behavior は code.behaviors から数える", () => {
    const d = freshDir()
    placeTargets(d, "app/usecases")
    write(join(d, "app/usecases/shop/order.ts"), ORDER)
    write(
      join(d, "robustive.config.ts"),
      `export default {
  usecases: "app/usecases",
  out: "diagrams",
  code: {
    behaviors: "src/features/logic/behaviors",
    backendChoreographies: "server/choreographies",
    frontendChoreographies: "web/flows/choreographies",
    tests: { behavior: "tests/behavior", scenarioSupport: "src/implementation/test/support/scenario.ts" }
  }
}
`
    )
    const r = scaffold(d)
    expect(r.err).toBe("")
    expect(r.code).toBe(0)
    const behavior = join(d, "src/features/logic/behaviors/shop/order.behavior.ts")
    const back = join(d, "server/choreographies/shop/order.choreography.ts")
    const front = join(d, "web/flows/choreographies/shop/order.choreography.ts")
    const spec = join(d, "tests/behavior/shop/order.behavior.spec.ts")
    for (const f of [behavior, back, front, spec]) expect(unresolved(f)).toEqual([])
    expect(importsOf(behavior)).toContain("../../../../../app/usecases/shop/order")
    expect(importsOf(back)).toContain("../../../src/features/logic/behaviors/shop/order.behavior")
    expect(importsOf(behavior)).toContain("../../../../../app/usecases")
    expect(importsOf(back)).toContain("../../../app/usecases/directive")
    expect(importsOf(front)).toContain(
      "../../../../src/implementation/frontend-shared/choreographies/context"
    )
    expect(importsOf(spec)).toEqual([
      "vitest",
      "../../../app/usecases",
      "../../../src/implementation/test/support/scenario"
    ])
  })

  it("深さの違うドメインのフォルダ（usecases が根のすぐ下）でも、置き場のファイルを指す", () => {
    const d = freshDir()
    placeTargets(d, "uc")
    write(join(d, "uc/shop/order.ts"), ORDER)
    write(join(d, "uc/account/deep.ts"), ORDER.replaceAll("Order", "Deep"))
    write(join(d, "robustive.config.ts"), `export default { usecases: "uc", out: "diagrams" }\n`)
    const r = scaffold(d)
    expect(r.code).toBe(0)
    const behavior = join(d, "src/implementation/shared/behaviors/account/deep.behavior.ts")
    expect(importsOf(behavior)).toContain("../../../../../uc/account/deep")
    for (const f of tsFiles(join(d, "src/implementation"))) expect(unresolved(f)).toEqual([])
  })
})
