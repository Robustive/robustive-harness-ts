import { readFileSync } from "node:fs"
import type { RulesLanguage, RulesSource } from "../core/index.js"

/**
 * パッケージの中の、規約の文（`rules/typescript.md`、`rules/java.md`）と、自分の package.json の名前と版（SPEC 8.3 節）。
 * src/read と dist/read の、2 つ上がパッケージの根
 */
export function packageRules(language: RulesLanguage = "typescript"): RulesSource {
  const json = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8")) as {
    name?: unknown
    version?: unknown
  }
  if (typeof json.name !== "string") throw new Error("package.json has no name")
  if (typeof json.version !== "string") throw new Error("package.json has no version")
  const text = readFileSync(new URL(`../../rules/${language}.md`, import.meta.url), "utf8")
  return { name: json.name, version: json.version, text }
}
