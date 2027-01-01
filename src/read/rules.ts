import { readFileSync } from "node:fs"
import {
  rulesSourceFile,
  SKILL_FILES_OF,
  type RulesLanguage,
  type RulesSource,
  type SkillRole,
  type SkillSource,
  type TextLanguage
} from "../core/index.js"

/** 自分の package.json の名前と版。src/read と dist/read の、2 つ上がパッケージの根 */
function packageId(): { readonly name: string; readonly version: string } {
  const json = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8")) as {
    name?: unknown
    version?: unknown
  }
  if (typeof json.name !== "string") throw new Error("package.json has no name")
  if (typeof json.version !== "string") throw new Error("package.json has no version")
  return { name: json.name, version: json.version }
}

/**
 * パッケージの中の、規約の文（`rules/typescript.md`、`rules/java.md`、`rules/definitions.md`／`definitions.en.md`）と、
 * 自分の package.json の名前と版（SPEC 8.3 節、8.10 節）。text は、文の言語（英語の版があるのは、定義のための規約だけ）
 */
export function packageRules(
  language: RulesLanguage = "typescript",
  text: TextLanguage = "ja"
): RulesSource {
  const body = readFileSync(
    new URL(`../../rules/${rulesSourceFile(language, text)}`, import.meta.url),
    "utf8"
  )
  return { ...packageId(), text: body }
}

/**
 * パッケージの中の、スキルの文（SPEC 8.10 節）。役目が single なら `skills/robustive/<言語>/` の SKILL_FILES の全部、ほかは
 * `skills/projects/<言語>/<役目>/` の SKILL_FILES_OF の並び（projects.md の 9.3 節）
 */
export function packageSkill(text: TextLanguage = "ja", role: SkillRole = "single"): SkillSource {
  const dir = role === "single" ? `robustive/${text}` : `projects/${text}/${role}`
  const files = Object.fromEntries(
    SKILL_FILES_OF[role].map((file) => [
      file,
      readFileSync(new URL(`../../skills/${dir}/${file}`, import.meta.url), "utf8")
    ])
  )
  return { ...packageId(), files }
}
