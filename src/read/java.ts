import { existsSync, readdirSync, readFileSync, statSync } from "node:fs"
import { join } from "node:path"
import { readJavaBehaviors, type JavaBehaviorResult } from "../core/javaBehavior.js"
import type { UsecaseDef } from "../core/model.js"

/**
 * フォルダの下の `.java` の全部（SPEC 4.11 節。設定の code.java.implementationMain の下）。dir は、流したフォルダから見た道
 * （返す道も、そこから見たもの）。並びは、道の文字の順（UTF-16 の符号の順。環境に寄らない）。フォルダが無ければ、空
 */
export function collectJavaFiles(dir: string): string[] {
  if (!existsSync(dir)) return []
  const found: string[] = []
  const walk = (d: string): void => {
    for (const name of readdirSync(d)) {
      const path = join(d, name)
      if (statSync(path).isDirectory()) walk(path)
      else if (name.endsWith(".java")) found.push(path)
    }
  }
  walk(dir)
  return found.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
}

/**
 * Java の振る舞いを読む（SPEC 4.11 節）。読むのは、dir の下の `.java` の全部。excluded は、設定にはあるが、今の
 * environment に無いユースケースの名前（その振る舞いのクラスの中は、読まない）
 */
export function readJavaCode(
  dir: string,
  usecases: readonly UsecaseDef[],
  excluded: readonly string[] = []
): JavaBehaviorResult {
  const files = collectJavaFiles(dir).map((file) => ({ file, text: readFileSync(file, "utf8") }))
  return readJavaBehaviors(files, usecases, excluded)
}
