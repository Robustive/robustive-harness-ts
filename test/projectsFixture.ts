import {
  cpSync,
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync
} from "node:fs"
import { tmpdir } from "node:os"
import { join, relative } from "node:path"
import { afterAll, expect } from "vitest"
import { run, type Io } from "../src/command.js"
import { linkTool, ROOT } from "./helpers.js"

/**
 * プロジェクトを分けた形（設定の projects。SPEC 8.11 節、docs/specifications/projects.md）の試験の見本。見本のアプリ
 * （examples/app-java）を、作業用のフォルダに、1 つのフォルダの形と、親に設定を置いて 3 つのプロジェクトを並べる形の、
 * 2 通りに写す（projects.test.ts と projectsAgents.test.ts が使う）
 */
export const EXAMPLE = join(ROOT, "examples", "app-java")

export const dir = realpathSync(mkdtempSync(join(tmpdir(), "robustive-projects-")))
afterAll(() => rmSync(dir, { recursive: true, force: true }))
let count = 0

/** 写すときに除くもの（道具が作るもの。scaffold と visualize が、空から作り直す） */
export const GENERATED: readonly string[] = [
  "contract",
  "diagrams",
  "java/domain/src/generated",
  "java/implementation/src/generated",
  "java/implementation/src/test",
  "src/domain/usecases/requirements.generated.ts",
  "src/implementation/frontend-shared/choreographies.generated.ts",
  "src/implementation/test",
  "src/implementation/frontend-shared/choreographies/lending/remindOverdueLoans.choreography.ts",
  "robustive.config.ts"
]

export const skip = (rel: string): boolean =>
  GENERATED.some((g) => rel === g || rel.startsWith(`${g}/`))

export interface Variant {
  readonly imports: "alias" | "relative"
  readonly language: "ja" | "en"
}

/** 設定の、ほかの欄（2 つの形で同じ） */
export const commonFields = (v: Variant): string => `  architecture: "client-server",
  language: "${v.language}",
  subjects: { actors: { member: "会員", librarian: "司書", scheduler: "タイマー" } },`

/** 1 つのフォルダの形（projects を書かない。Java は既定の java/…） */
export function setupMono(v: Variant): string {
  const d = join(dir, `mono${++count}`)
  cpSync(EXAMPLE, d, { recursive: true, filter: (src) => !skip(relative(EXAMPLE, src)) })
  linkTool(d)
  writeFileSync(
    join(d, "robustive.config.ts"),
    `import { defineConfig } from "@robustive/robustive-harness-ts"

export default defineConfig({
  usecases: "src/domain/usecases",
  source: ["src"],
  project: "tsconfig.json",
  out: "diagrams",
${commonFields(v)}
  code: { backend: "java", java: { basePackage: "example.library" }, imports: "${v.imports}" }
})
`
  )
  return d
}

export interface Names {
  readonly frontend: string
  readonly backend: string
  readonly contract: string
}

export const NAMES: Names = {
  frontend: "frontend",
  backend: "backend",
  contract: "usecase-contract"
}

/**
 * 約束の根の土台 `<usecases>/endpoints.ts`（入口の表の形を確かめる型 `Endpoints`。プロダクトのファイル。projects.md の 7 節）。
 * 中身は、init の土台 `shared/endpoints.ts` の `Endpoints` の型と同じ。約束の根の中のファイルだけを読み込む
 */
export const ENDPOINTS_BASE = `import type { Scenes } from "@lib/robustive"

/** 入口になれるコース */
export type EntryCourse = "basics" | "alternatives"

/** コース C のシーンの名前（シーンの無いコース \`empty\` には、名前が無い） */
type SceneNamesIn<Z extends Scenes, C extends EntryCourse> = string extends keyof Z[C]
  ? never
  : Extract<keyof Z[C], string>

/** 入口になれる名前（basics と alternatives のシーンの名前） */
export type EntryNames<Z extends Scenes> =
  | SceneNamesIn<Z, "basics">
  | SceneNamesIn<Z, "alternatives">

/** 入口の型（入口のシーンの名前 → 外から来る値の形） */
export type Endpoints<
  Z extends Scenes,
  E extends { [K in keyof E]: K extends EntryNames<Z> ? object : never }
> = E
`

/** 見本の、入口の型を behavior に書いた behavior（定義の隣へ移すもの。道は、フロントの根から） */
export const MOVED_BEHAVIORS: readonly string[] = [
  "src/implementation/shared/behaviors/lending/borrowBook.behavior.ts",
  "src/implementation/shared/behaviors/lending/remindOverdueLoans.behavior.ts"
]

/** 移すときに、書き換える・足すファイル（比べる所の道。2 つの形で、中身が違ってよいもの） */
export const MOVED_FILES: readonly string[] = [
  ...MOVED_BEHAVIORS,
  "src/implementation/shared/endpoints.ts",
  "src/domain/usecases/endpoints.ts",
  "src/domain/usecases/lending/borrowBook.endpoints.ts",
  "src/domain/usecases/lending/remindOverdueLoans.endpoints.ts"
]

/**
 * behavior の文から、入口の型（`export type <Usecase>Endpoints = …`。頭の注釈ごと）を切り出し、定義の隣のファイルの文を作る
 * （projects.md の 7 節。今あるプロダクトを分けるときの手順の形）。behavior は、入口の型を、そのファイルから読み込む
 */
export function moveEndpointsOut(
  behavior: string,
  domain: string,
  usecase: string
): { behavior: string; endpoints: string } {
  const stem = usecase.charAt(0).toUpperCase() + usecase.slice(1)
  const lines = behavior.split("\n")
  const start = lines.findIndex((l) => l.startsWith(`export type ${stem}Endpoints = `))
  if (start < 0) throw new Error(`no ${stem}Endpoints`)
  let head = start
  if (lines[head - 1]?.endsWith("*/")) {
    while (head > 0 && !(lines[head]?.startsWith("/**") ?? false)) head--
  }
  let end = start
  while (lines[end] !== ">") end++
  const block = lines.slice(head, end + 1)
  const keys = lines.find((l) => l.startsWith("const { ") && l.includes(`.${usecase}.keys`)) ?? ""
  const rest = [...lines.slice(0, head), ...lines.slice(end + 2)]
  const moved = rest
    .join("\n")
    .replace(
      'import type { Endpoints, WithEndpoints } from "@shared/endpoints"',
      `import type { ${stem}Endpoints } from "@domain/usecases/${domain}/${usecase}.endpoints"\nimport type { WithEndpoints } from "@shared/endpoints"`
    )
  return {
    behavior: moved,
    endpoints: [
      'import type { Endpoints } from "../endpoints"',
      'import { R } from ".."',
      `import type { ${stem}Scenes } from "./${usecase}"`,
      "",
      keys,
      "",
      ...block,
      ""
    ].join("\n")
  }
}

/**
 * 入口の型を、behavior から、定義の隣のファイルへ移す。`Endpoints` の型を、フロントの `shared/endpoints.ts` から、約束の根の
 * 土台へ移す（フロントは、それを読み込んで、書き出す）。定義が読む土台の型（src/lib）も、約束の根へ移す（約束の根が、フロントの
 * ファイルを読み込まないように）
 */
export function moveToContract(front: string, contract: string): void {
  const usecases = join(contract, "src", "domain", "usecases")
  for (const rel of MOVED_BEHAVIORS) {
    const path = join(front, rel)
    const [domain = "", file = ""] = rel.split("/").slice(-2)
    const usecase = file.replace(/\.behavior\.ts$/, "")
    const moved = moveEndpointsOut(readFileSync(path, "utf8"), domain, usecase)
    writeFileSync(path, moved.behavior)
    writeFileSync(join(usecases, domain, `${usecase}.endpoints.ts`), moved.endpoints)
  }
  writeFileSync(join(usecases, "endpoints.ts"), ENDPOINTS_BASE)
  const shared = join(front, "src", "implementation", "shared", "endpoints.ts")
  const text = readFileSync(shared, "utf8")
  const from = text.indexOf("/** 入口の名前")
  const to = text.indexOf("> = E\n") + "> = E\n".length
  writeFileSync(
    shared,
    text
      .slice(0, from)
      .replace(
        'import type { Scenes } from "@lib/robustive"\n',
        'import type { Endpoints } from "@domain/usecases/endpoints"\nimport type { Scenes } from "@lib/robustive"\n'
      ) +
      "/** 入口の型（約束の根の土台。projects.md の 7 節） */\nexport type { Endpoints }\n" +
      text.slice(to)
  )
  cpSync(join(front, "src", "lib"), join(contract, "src", "lib"), { recursive: true })
  rmSync(join(front, "src", "lib"), { recursive: true })
}

/** 親に設定を置き、3 つのプロジェクトを並べる形（設定は projects と、最小の欄だけ） */
export function setupSplit(v: Variant, names: Names = NAMES): string {
  const d = join(dir, `split${++count}`)
  const front = join(d, names.frontend)
  cpSync(EXAMPLE, front, {
    recursive: true,
    filter: (src) => {
      const rel = relative(EXAMPLE, src)
      return !skip(rel) && rel !== "java" && !rel.startsWith("java/")
    }
  })
  linkTool(front)
  // 定義（src/domain）は、中立の形の根に置く。フロントの tsconfig の別名と include が、そこを指す
  cpSync(join(front, "src", "domain"), join(d, names.contract, "src", "domain"), {
    recursive: true
  })
  rmSync(join(front, "src", "domain"), { recursive: true })
  const tsconfig = join(front, "tsconfig.json")
  writeFileSync(
    tsconfig,
    readFileSync(tsconfig, "utf8")
      .replace(
        '"@domain/*": ["src/domain/*"]',
        `"@domain/*": ["../${names.contract}/src/domain/*"]`
      )
      .replace(
        '"include": ["src/**/*.ts"',
        `"include": ["src/**/*.ts", "../${names.contract}/src/**/*.ts"`
      )
      .replace('"@lib/*": ["src/lib/*"]', `"@lib/*": ["../${names.contract}/src/lib/*"]`)
  )
  // 入口の型は、定義の隣に置く（projects.md の 7 節）
  moveToContract(front, join(d, names.contract))
  cpSync(join(EXAMPLE, "java"), join(d, names.backend), {
    recursive: true,
    filter: (src) => !skip(`java/${relative(join(EXAMPLE, "java"), src)}`)
  })
  writeFileSync(
    join(d, "robustive.config.ts"),
    `import { defineConfig } from "@robustive/robustive-harness-ts"

export default defineConfig({
  projects: { frontend: "${names.frontend}", backend: "${names.backend}", contract: "${names.contract}" },
${commonFields(v)}
  code: { backend: "java", java: { basePackage: "example.library" }, imports: "${v.imports}" }
})
`
  )
  return d
}

export function ioOf(cwd: string) {
  const stdout: string[] = []
  const stderr: string[] = []
  const io: Io = {
    stdout: (t) => stdout.push(t),
    stderr: (t) => stderr.push(t),
    now: () => "2026-12-24 00:00 +09:00",
    git: () => null,
    cwd: () => cwd
  }
  return { io, out: () => stdout.join(""), err: () => stderr.join("") }
}

/** 流したフォルダを cwd にして、命令を流す（道は、流したフォルダから見て言う） */
export function runAt(cwd: string, argv: readonly string[]) {
  const before = process.cwd()
  process.chdir(cwd)
  try {
    const r = ioOf(cwd)
    const code = run(argv, r.io)
    return { code, out: r.out(), err: r.err() }
  } finally {
    process.chdir(before)
  }
}

/** フォルダの下の、全部のファイル（道 → 中身）。無ければ空 */
export function filesOf(root: string, sub = ""): Map<string, string> {
  const out = new Map<string, string>()
  if (!existsSync(join(root, sub))) return out
  for (const e of readdirSync(join(root, sub), { withFileTypes: true }).sort((a, b) =>
    a.name < b.name ? -1 : 1
  )) {
    const rel = sub === "" ? e.name : `${sub}/${e.name}`
    if (e.isDirectory()) for (const [k, val] of filesOf(root, rel)) out.set(k, val)
    else out.set(rel, readFileSync(join(root, rel), "utf8"))
  }
  return out
}

/** 生成物を作る（scaffold、visualize）。どちらも 0 */
export function generate(d: string): void {
  const s = runAt(d, ["scaffold"])
  expect(s.err).toBe("")
  expect(s.code).toBe(0)
  // 見本は、画面の一覧が無いことと、呼び出し箇所の無い操作を言う（どちらの形でも同じ）
  const v = runAt(d, ["visualize"])
  expect(v.code).toBe(0)
}

export interface MultiNames {
  readonly member: string
  readonly staff: string
  readonly backend: string
  readonly contract: string
}

export const MULTI: MultiNames = {
  member: "member-frontend",
  staff: "staff-frontend",
  backend: "backend",
  contract: "usecase-contract"
}

export const BEHAVIORS = "src/implementation/shared/behaviors"
export const CHOREOGRAPHIES = "src/implementation/frontend-shared/choreographies"
export const TABLE = "src/implementation/frontend-shared/choreographies.generated.ts"

/**
 * 返す（returnBook）を、会員だけのユースケースにする（片方のフロントだけのユースケース）。借りる、探すは両方、延滞を
 * 知らせる（タイマーだけ）は、どのフロントも始めない
 */
export function memberOnlyReturn(contract: string): void {
  const path = join(contract, "src", "domain", "usecases", "lending", "returnBook.ts")
  writeFileSync(
    path,
    readFileSync(path, "utf8").replace('    librarian: { basics: ["ユーザは本を返す"] }\n', "")
  )
  const text = readFileSync(path, "utf8")
  writeFileSync(
    path,
    text.replace(
      'member: { basics: ["ユーザは本を返す"] },',
      'member: { basics: ["ユーザは本を返す"] }'
    )
  )
}

/** フロントの設定の欄（frontend の値の文） */
export const multiFrontend = (names: MultiNames): string =>
  `{ "${names.member}": ["member"], "${names.staff}": ["librarian"] }`

/**
 * 分けた形（setupSplit）のフロントを、会員のフロントと司書のフロントの 2 つにする。フロントの土台（shared、tsconfig）は、
 * 2 つに写す。今ある behavior と choreography は、authorizations を見て振り分ける（延滞を知らせるは、どちらにも置かない）
 */
export function setupMulti(
  names: MultiNames = MULTI,
  frontend = multiFrontend(names),
  v: Variant = { imports: "alias", language: "ja" }
): string {
  const d = setupSplit(v, {
    frontend: names.member,
    backend: names.backend,
    contract: names.contract
  })
  memberOnlyReturn(join(d, names.contract))
  const member = join(d, names.member)
  const staff = join(d, names.staff)
  cpSync(member, staff, { recursive: true })
  for (const front of [member, staff]) {
    rmSync(join(front, BEHAVIORS, "lending", "remindOverdueLoans.behavior.ts"), { force: true })
  }
  rmSync(join(staff, BEHAVIORS, "lending", "returnBook.behavior.ts"))
  rmSync(join(staff, CHOREOGRAPHIES, "lending", "returnBook.choreography.ts"), { force: true })
  const config = join(d, "robustive.config.ts")
  writeFileSync(
    config,
    readFileSync(config, "utf8").replace(`frontend: "${names.member}"`, `frontend: ${frontend}`)
  )
  return d
}
