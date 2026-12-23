import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { loadProject } from "../src/read/project.js"
import { collectSourceFiles } from "../src/read/source.js"
import { readViews } from "../src/read/views.js"

/** 試験のための、小さなアプリを、一時のフォルダに書く */
function writeApp(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), "robustive-views-"))
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true })
    writeFileSync(join(dir, path), text)
  }
  return dir
}

const TSCONFIG = JSON.stringify({
  compilerOptions: {
    strict: true,
    noEmit: true,
    module: "ESNext",
    moduleResolution: "Bundler",
    target: "ES2022",
    jsx: "preserve",
    baseUrl: ".",
    paths: { "@ui/*": ["src/*"] }
  },
  include: ["src/**/*.ts", "src/**/*.tsx"]
})

/** 名前と鍵だけ（順は、別の試験で見る） */
const strip = (list: readonly { name: string; key: string | null }[]) =>
  list.map(({ name, key }) => ({ name, key }))

const vue = (script: string): string =>
  `<template><div /></template>\n<script setup lang="ts">\n${script}\n</script>\n`

describe("readViews（今の形: defineViews(Boundaries, { … })）", () => {
  const dir = writeApp({
    "tsconfig.json": TSCONFIG,
    "src/shims.d.ts": `declare module "*.vue" { const c: object; export default c }`,
    "src/boundaries.ts": `
export function defineBoundaries<const T extends Readonly<Record<string, string>>>(names: T) {
  return Object.fromEntries(Object.entries(names).map(([id, name]) => [id, { id, name }])) as {
    readonly [K in keyof T & string]: { readonly id: K; readonly name: T[K] }
  }
}
export const Boundaries = defineBoundaries({ Main: "枠", A: "画面A", B: "画面B", C: "画面C", D: "画面D" })
`,
    "src/index.ts": `
import Main from "./views/Main.vue"
import A from "@ui/views/A.vue"
import D from "./views/D"
import { Boundaries } from "./boundaries"
declare function defineViews<B>(b: B, specs: { [K in keyof B]?: { path: string; component: unknown } }): B
export const Views = defineViews(Boundaries, {
  Main: { path: "/", component: Main },
  A: { path: "a", component: A },
  B: { path: "b", component: () => import("./views/B.vue") },
  C: { path: "c", component: A },
  D: { path: "d", component: D }
})
export const routes = [{ ...Views.Main, children: [Views.A, Views.B, Views.C, Views.D] }]
`,
    "src/views/Main.vue": vue(
      `import Header from "../components/Header.vue"\nimport Shared from "../components/Shared.vue"`
    ),
    "src/views/A.vue": vue(`import Shared from "@ui/components/Shared.vue"`),
    "src/views/B.vue": vue(`import { card } from "../components/card"`),
    "src/views/D.tsx": `import Shared from "../components/Shared.vue"\nexport default { parts: [Shared] }\n`,
    "src/components/card.ts": `import Deep from "./Deep.vue"\nexport const card = Deep\n`,
    "src/components/Header.vue": vue(`const x = 1`),
    "src/components/Shared.vue": vue(`const x = 1`),
    "src/components/Deep.vue": vue(`const x = 1`),
    "src/components/Orphan.vue": vue(`const x = 1`)
  })
  afterAll(() => rmSync(dir, { recursive: true, force: true }))
  const { project } = loadProject(join(dir, "tsconfig.json"))
  const files = collectSourceFiles([join(dir, "src")])
  const views = readViews(files, project, "Views")
  const of = (path: string) => strip(views.boundariesOf(join(dir, path)))

  it("画面のファイルは、その画面の Boundaries の名前。2 つの鍵が同じファイルなら、両方", () => {
    expect(views.warnings).toEqual([])
    expect(of("src/views/A.vue")).toEqual([
      { name: "画面A", key: "A" },
      { name: "画面C", key: "C" }
    ])
    expect(of("src/views/Main.vue")).toEqual([{ name: "枠", key: "Main" }])
  })

  it("順は、Boundaries の鍵の並び（一覧に書かれた順）", () => {
    expect(views.boundariesOf(join(dir, "src/components/Shared.vue")).map((b) => b.order)).toEqual([
      1, 3, 4
    ])
  })

  it("component: () => import(…) の形と、.tsx の画面も読む", () => {
    expect(of("src/views/B.vue")).toEqual([{ name: "画面B", key: "B" }])
    expect(of("src/views/D.tsx")).toEqual([{ name: "画面D", key: "D" }])
  })

  it("部品は、import を逆にたどって、画面まで上る（.ts を通り、別名 @ui/* も読む）", () => {
    expect(of("src/components/Deep.vue")).toEqual([{ name: "画面B", key: "B" }])
  })

  it("2 つ以上の画面にたどり着けば、それぞれ。枠（Main）は、ほかの画面があれば除く", () => {
    expect(of("src/components/Shared.vue")).toEqual([
      { name: "画面A", key: "A" },
      { name: "画面C", key: "C" },
      { name: "画面D", key: "D" }
    ])
  })

  it("枠にしかたどり着かなければ、枠の名前。どこにもたどり着かなければ、ファイルの名前", () => {
    expect(of("src/components/Header.vue")).toEqual([{ name: "枠", key: "Main" }])
    expect(of("src/components/Orphan.vue")).toEqual([{ name: "Orphan", key: null }])
  })

  it("--project が無ければ、ファイルの名前のまま。一覧が無ければ、警告して、ファイルの名前", () => {
    const none = readViews(files, null, "Views")
    expect(strip(none.boundariesOf(join(dir, "src/views/A.vue")))).toEqual([
      { name: "A", key: null }
    ])
    expect(none.warnings).toEqual([])
    const missing = readViews(files, project, "Pages")
    expect(strip(missing.boundariesOf(join(dir, "src/views/A.vue")))).toEqual([
      { name: "A", key: null }
    ])
    expect(missing.warnings).toEqual([
      'the screen list "Pages" is not found in --source; boundaries that receive operations are named after their files'
    ])
  })
})

describe("readViews（古い形。Boundaries の鍵が分かるもの）", () => {
  const dir = writeApp({
    "tsconfig.json": TSCONFIG,
    "src/shims.d.ts": `declare module "*.vue" { const c: object; export default c }`,
    "src/pages.ts": `
export const PageId = { Top: "Top", Settings: "Settings" } as const
export const Boundaries = { Help: { id: "Help", name: "ヘルプ" } } as const
`,
    "src/router.ts": `
import Top from "./views/Top.vue"
import Settings from "./views/Settings.vue"
import Help from "./views/Help.vue"
import { Boundaries, PageId } from "./pages"
export const Pages = {
  [PageId.Top]: { name: PageId.Top, path: "/", component: Top },
  [PageId.Settings]: { name: PageId.Settings, path: "/s", component: Settings }
}
export const Routes = [{ name: Boundaries.Help.id, path: "/h", component: Help }]
`,
    "src/views/Top.vue": vue(`const x = 1`),
    "src/views/Settings.vue": vue(`const x = 1`),
    "src/views/Help.vue": vue(`const x = 1`)
  })
  afterAll(() => rmSync(dir, { recursive: true, force: true }))
  const { project } = loadProject(join(dir, "tsconfig.json"))
  const files = collectSourceFiles([join(dir, "src")])

  it("[PageId.X]: { … } の形は、鍵を名前にする（--views で値の名前を変える）", () => {
    const views = readViews(files, project, "Pages")
    expect(views.warnings).toEqual([])
    expect(strip(views.boundariesOf(join(dir, "src/views/Settings.vue")))).toEqual([
      { name: "Settings", key: "Settings" }
    ])
  })

  it("{ name: Boundaries.X.id, component } の並びは、Boundaries の名前", () => {
    const views = readViews(files, project, "Routes")
    expect(strip(views.boundariesOf(join(dir, "src/views/Help.vue")))).toEqual([
      { name: "ヘルプ", key: "Help" }
    ])
  })
})
