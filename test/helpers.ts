import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  symlinkSync,
  writeFileSync
} from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { parseScenesSource } from "../src/read/scenes.js"
import type { UsecaseDef } from "../src/core/model.js"

export const ROOT = fileURLToPath(new URL("..", import.meta.url))
export const SCENES_DIR = join(ROOT, "examples", "scenes")
export const DIAGRAMS_DIR = join(ROOT, "examples", "diagrams")

/** 見本の Scenes のファイル（名前の順） */
export function exampleFiles(): string[] {
  return readdirSync(SCENES_DIR)
    .filter((f) => f.endsWith(".ts"))
    .sort()
}

/** 見本の、すべてのユースケース */
export function exampleUsecases(): UsecaseDef[] {
  return exampleFiles().flatMap(
    (f) => parseScenesSource(f, readFileSync(join(SCENES_DIR, f), "utf8")).usecases
  )
}

/**
 * 写した見本のアプリ（examples/app-java など）の tsconfig の、道具の型への道（`"@robustive/robustive-harness-ts": ["../../src/index.ts"]`）を、
 * このリポジトリの src/index.ts への絶対の道にする（写した先からも、証拠の型 Evidence<…> の宣言に届くように。SPEC 8.7.1 節）
 */
export function linkTool(dir: string): void {
  const path = join(dir, "tsconfig.json")
  if (!existsSync(path)) return
  const text = readFileSync(path, "utf8")
  const next = text.replace(
    /"@robustive\/robustive-harness-ts": \["[^"]*"\]/,
    `"@robustive/robustive-harness-ts": [${JSON.stringify(join(ROOT, "src", "index.ts"))}]`
  )
  if (next !== text) writeFileSync(path, next)
}

/** node_modules を、このリポジトリのものへのリンクで用意する（道具は、src を指す型の宣言だけ） */
export function linkModules(d: string): void {
  const modules = join(d, "node_modules")
  mkdirSync(join(modules, "@robustive"), { recursive: true })
  symlinkSync(join(ROOT, "node_modules", "typescript"), join(modules, "typescript"), "dir")
  symlinkSync(join(ROOT, "node_modules", "vitest"), join(modules, "vitest"), "dir")
  symlinkSync(
    join(ROOT, "node_modules", "@robustive", "robustive-ts"),
    join(modules, "@robustive", "robustive-ts"),
    "dir"
  )
  const tool = join(modules, "@robustive", "robustive-harness-ts")
  mkdirSync(tool)
  writeFileSync(
    join(tool, "package.json"),
    '{ "name": "@robustive/robustive-harness-ts", "types": "index.d.ts" }\n'
  )
  writeFileSync(
    join(tool, "index.d.ts"),
    `export * from ${JSON.stringify(join(ROOT, "src", "index.js"))}\n`
  )
}
