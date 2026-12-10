import { readdirSync, readFileSync } from "node:fs"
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
