import { readdirSync, readFileSync, statSync } from "node:fs"
import { basename, extname, join } from "node:path"
import { runInThisContext } from "node:vm"
import ts from "typescript"
import * as api from "../config.js"
import type { RobustiveConfig } from "../config.js"
import { packageNameProblem, qualifiedTypeNameProblem } from "../core/contract/names.js"
import { ARCHITECTURES, subjectConflicts, subjectListOf } from "../core/sceneName.js"
import { readScenesFile } from "./scenes.js"

/** 設定のファイルの名前（SPEC 8.2 節） */
export const CONFIG_FILE = "robustive.config.ts"

/** 設定のファイルの誤り（使い方の誤り。終わりの符号 2） */
export class ConfigError extends Error {}

/** このパッケージの名前（自分の package.json の name。src/read と dist/read の、2 つ上） */
export function packageName(): string {
  const json = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8")) as {
    name?: unknown
  }
  if (typeof json.name !== "string") throw new Error("package.json に name が無い")
  return json.name
}

/** パッケージが外へ出す、型だけの名前（src/index.ts） */
const TYPE_NAMES: readonly string[] = [
  "Evidence",
  "RobustiveCode",
  "RobustiveCodeDefinitions",
  "RobustiveCodeJava",
  "RobustiveCodeTests",
  "RobustiveConfig",
  "RobustiveEntry",
  "RobustiveEnvironment",
  "RobustiveRules",
  "RobustiveSubjects"
]

/** 差し込む値の名前（設定のファイルの名前と、重ならないもの） */
const MODULE = "__robustive_d_module__"

/**
 * 設定のファイルを読み、実行して、既定の書き出しを返す（SPEC 8.2 節）。
 * 1. 構文として読み、import を見る。このパッケージからの import は取り除き、代わりに、同じ名前の値を差し込む
 *    （`defineConfig` は、値をそのまま返す）。プロダクトに、このパッケージが入っていなくても読める。
 *    ほかの import（ファイル、パッケージ、`export … from`、`import(…)`）は、誤り
 * 2. 依存している typescript で、JavaScript（CommonJS）に直す
 * 3. 一時のファイルを書かずに、その場で実行する（`node:vm`）。`require` は渡さない
 */
export function loadConfigModule(path: string): unknown {
  let text: string
  try {
    text = readFileSync(path, "utf8")
  } catch (e) {
    throw new ConfigError(
      `設定のファイル ${path} が読めない（${(e as NodeJS.ErrnoException).code ?? String(e)}）`
    )
  }
  const name = packageName()
  const source = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS)
  const at = (node: ts.Node): string => {
    const { line } = source.getLineAndCharacterOfPosition(node.getStart(source))
    return `${path}:${line + 1}`
  }
  const exported = api as Readonly<Record<string, unknown>>
  /** 置き換え（文の始めと終わり、入れる文）。後ろから当てる */
  const edits: { start: number; end: number; text: string }[] = []
  const notAllowed = (node: ts.Node, spec: string): ConfigError =>
    new ConfigError(`${at(node)}: 設定のファイルは、${name} のほかから import できない: "${spec}"`)
  for (const statement of source.statements) {
    if (ts.isImportDeclaration(statement)) {
      const spec = ts.isStringLiteral(statement.moduleSpecifier)
        ? statement.moduleSpecifier.text
        : statement.moduleSpecifier.getText(source)
      if (spec !== name) throw notAllowed(statement, spec)
      const clause = statement.importClause
      const lines: string[] = []
      if (clause !== undefined && !clause.isTypeOnly) {
        if (clause.name !== undefined) {
          throw new ConfigError(`${at(statement)}: ${name} に、既定の書き出しは無い`)
        }
        const bindings = clause.namedBindings
        if (bindings !== undefined && ts.isNamespaceImport(bindings)) {
          lines.push(`const ${bindings.name.text} = ${MODULE};`)
        } else if (bindings !== undefined) {
          for (const el of bindings.elements) {
            if (el.isTypeOnly) continue
            const imported = (el.propertyName ?? el.name).text
            // 型だけの名前は、値が無い。JavaScript に直すと消えるので、差し込まない
            if (TYPE_NAMES.includes(imported)) continue
            if (!(imported in exported)) {
              throw new ConfigError(`${at(statement)}: ${name} に、${imported} は無い`)
            }
            lines.push(`const ${el.name.text} = ${MODULE}.${imported};`)
          }
        }
      }
      edits.push({ start: statement.getStart(source), end: statement.end, text: lines.join(" ") })
    } else if (ts.isImportEqualsDeclaration(statement)) {
      throw notAllowed(statement, statement.moduleReference.getText(source))
    } else if (ts.isExportDeclaration(statement) && statement.moduleSpecifier !== undefined) {
      throw notAllowed(
        statement,
        ts.isStringLiteral(statement.moduleSpecifier)
          ? statement.moduleSpecifier.text
          : statement.moduleSpecifier.getText(source)
      )
    }
  }
  const findDynamic = (node: ts.Node): void => {
    if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
      const arg = node.arguments[0]
      throw notAllowed(node, arg === undefined ? "" : arg.getText(source))
    }
    ts.forEachChild(node, findDynamic)
  }
  findDynamic(source)

  let edited = text
  for (const e of [...edits].sort((a, b) => b.start - a.start)) {
    edited = edited.slice(0, e.start) + e.text + edited.slice(e.end)
  }
  const out = ts.transpileModule(edited, {
    fileName: path,
    reportDiagnostics: true,
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      strict: true
    }
  })
  const syntax = out.diagnostics ?? []
  const first = syntax[0]
  if (first !== undefined) {
    const message = ts.flattenDiagnosticMessageText(first.messageText, "\n")
    const where =
      first.file !== undefined && first.start !== undefined
        ? `${path}:${first.file.getLineAndCharacterOfPosition(first.start).line + 1}`
        : path
    throw new ConfigError(`${where}: 設定のファイルが読めない（${message}）`)
  }
  const module: { exports: Record<string, unknown> } = { exports: {} }
  try {
    const fn = runInThisContext(`(function (exports, module, ${MODULE}) {\n${out.outputText}\n})`, {
      filename: path
    }) as (exports: unknown, module: unknown, robustive: unknown) => void
    fn(module.exports, module, api)
  } catch (e) {
    throw new ConfigError(
      `設定のファイル ${path} を実行できない（${e instanceof Error ? e.message : String(e)}）`
    )
  }
  if (!("default" in module.exports)) {
    throw new ConfigError(`設定のファイル ${path} に、既定の書き出し（export default）が無い`)
  }
  return module.exports.default
}

const FIELDS = [
  "usecases",
  "out",
  "source",
  "project",
  "entries",
  "maxWidth",
  "trigger",
  "navigate",
  "views",
  "rules",
  "architecture",
  "subjects",
  "code",
  "environments"
] as const
const ENTRY_FIELDS = ["boundary", "actor", "files"] as const
const RULES_FIELDS = ["out", "paths"] as const
const SUBJECTS_FIELDS = ["actors", "frontend", "backend", "system"] as const
const CODE_FIELDS = [
  "backend",
  "behaviors",
  "backendChoreographies",
  "frontendChoreographies",
  "tests",
  "definitions",
  "java"
] as const
const CODE_TESTS_FIELDS = ["backend", "frontend", "behavior", "scenarioSupport"] as const
/** 試験の骨組みのフォルダの欄（文字か false） */
const CODE_TESTS_FOLDERS = ["backend", "frontend", "behavior"] as const
/** バックエンドの言語（SPEC 8.7 節） */
const CODE_BACKENDS = ["typescript", "java"] as const
const CODE_DEFINITIONS_FIELDS = ["requirements", "directive", "authorization"] as const
const CODE_JAVA_FIELDS = [
  "contract",
  "basePackage",
  "runtimePackage",
  "domainGenerated",
  "domainMain",
  "implementationGenerated",
  "implementationMain",
  "implementationTest",
  "actorType"
] as const
/** 名前の変わった Java の欄（前の名前 → 新しい名前。Application の層を implementation と呼ぶ。SPEC 8.7 節） */
const CODE_JAVA_RENAMED: ReadonlyMap<string, string> = new Map([
  ["applicationGenerated", "implementationGenerated"],
  ["applicationMain", "implementationMain"],
  ["applicationTest", "implementationTest"]
])
/** Java のパッケージの名前の欄（ほかの欄は、道） */
const CODE_JAVA_PACKAGES = ["basePackage", "runtimePackage"] as const
/** Java の、パッケージつきの型の名前の欄 */
const CODE_JAVA_TYPES = ["actorType"] as const
/** 規約の写しの、知っている言語（SPEC 8.3 節） */
const RULES_LANGUAGES = ["typescript", "java"] as const

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v)
const isText = (v: unknown): v is string => typeof v === "string" && v !== ""
const isTextList = (v: unknown): v is string[] => Array.isArray(v) && v.every(isText)

/** 設定の値を確かめる（SPEC 8.2 節）。知らない欄、型の違う値、必須の欄の不足は、どの欄かを言って、誤り */
export function validateConfig(value: unknown, path: string): RobustiveConfig {
  const fail = (message: string): ConfigError => new ConfigError(`${path}: ${message}`)
  if (!isObject(value)) throw fail("既定の書き出しが、オブジェクトでない")
  for (const key of Object.keys(value).sort()) {
    if (!(FIELDS as readonly string[]).includes(key)) throw fail(`知らない欄: ${key}`)
  }
  const v = value
  if (v.usecases === undefined) throw fail("必須の欄 usecases が無い")
  if (!isText(v.usecases) && !(isTextList(v.usecases) && v.usecases.length > 0)) {
    throw fail("usecases は、フォルダ（文字）か、ファイルの並び（文字の配列。空でない）")
  }
  if (v.out === undefined) throw fail("必須の欄 out が無い")
  if (!isText(v.out)) throw fail("out は、フォルダ（文字）")
  if (v.source !== undefined && !isTextList(v.source)) {
    throw fail("source は、フォルダかファイルの並び（文字の配列）")
  }
  if (v.project !== undefined && !isText(v.project)) throw fail("project は、文字（tsconfig の道）")
  for (const key of ["trigger", "navigate", "views"] as const) {
    if (v[key] !== undefined && !isText(v[key])) throw fail(`${key} は、文字（名前）`)
  }
  if (
    v.maxWidth !== undefined &&
    !(typeof v.maxWidth === "number" && Number.isInteger(v.maxWidth) && v.maxWidth >= 0)
  ) {
    throw fail("maxWidth は、0 以上の整数")
  }
  if (v.entries !== undefined) validateEntries(v.entries, "entries", fail)
  if (v.rules !== undefined) {
    if (!isObject(v.rules)) throw fail("rules は、{ out, paths } のオブジェクト")
    const rules = v.rules
    for (const key of Object.keys(rules).sort()) {
      if (!(RULES_FIELDS as readonly string[]).includes(key)) throw fail(`知らない欄: rules.${key}`)
    }
    if (rules.out !== undefined && !isText(rules.out)) throw fail("rules.out は、フォルダ（文字）")
    if (rules.paths !== undefined) {
      if (!isObject(rules.paths)) {
        throw fail("rules.paths は、言語ごとの道の並び（{ typescript: [...], java: [...] }）")
      }
      const paths = rules.paths
      for (const key of Object.keys(paths).sort()) {
        if (!(RULES_LANGUAGES as readonly string[]).includes(key)) {
          throw fail(`知らない言語: rules.paths.${key}（typescript か java）`)
        }
      }
      for (const key of RULES_LANGUAGES) {
        if (paths[key] !== undefined && !isTextList(paths[key])) {
          throw fail(`rules.paths.${key} は、道の並び（文字の配列）`)
        }
      }
    }
  }
  if (
    v.architecture !== undefined &&
    !(ARCHITECTURES as readonly unknown[]).includes(v.architecture)
  ) {
    throw fail(`architecture は、${ARCHITECTURES.map((a) => `"${a}"`).join(" か ")}`)
  }
  if (v.subjects !== undefined) {
    if (!isObject(v.subjects))
      throw fail("subjects は、{ actors, frontend, backend, system } のオブジェクト")
    const subjects = v.subjects
    for (const key of Object.keys(subjects).sort()) {
      if (!(SUBJECTS_FIELDS as readonly string[]).includes(key)) {
        throw fail(`知らない欄: subjects.${key}`)
      }
    }
    for (const key of SUBJECTS_FIELDS) {
      // subjects.actors は、鍵 → 名前の表でも書ける（SPEC 4.12.1 節）
      if (key === "actors" && isObject(subjects[key])) continue
      if (subjects[key] !== undefined && !isTextList(subjects[key])) {
        throw fail(
          key === "actors"
            ? 'subjects.actors は、主語の並び（文字の配列）か、鍵 → 名前の表（{ member: "会員" }）'
            : `subjects.${key} は、主語の並び（文字の配列）`
        )
      }
    }
    // 鍵 → 名前の表（SPEC 4.12.1 節）: 鍵は識別子の形、名前は空でない文字、同じ名前を 2 つの鍵に書かない
    const actors = subjects.actors
    if (isObject(actors)) {
      const seen = new Map<string, string>()
      for (const [kind, name] of Object.entries(actors)) {
        if (!/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(kind)) {
          throw fail(
            `subjects.actors の鍵「${kind}」が、識別子の形でない（authorizations の鍵を書く）`
          )
        }
        if (typeof name !== "string" || name.trim() === "") {
          throw fail(`subjects.actors.${kind} は、空でない名前（文字）`)
        }
        const other = seen.get(name)
        if (other !== undefined) {
          throw fail(`subjects.actors の名前「${name}」が、2 つの鍵（${other}、${kind}）にある`)
        }
        seen.set(name, kind)
      }
    }
    // 同じ主語を、2 つの種類に書かない（既定の一覧を含めて。SPEC 4.10 節）
    const conflict = subjectConflicts(subjectListOf(subjects))[0]
    if (conflict !== undefined) {
      throw fail(`主語「${conflict.subject}」が、2 つの種類（${conflict.kinds.join("、")}）にある`)
    }
  }
  if (v.code !== undefined) {
    if (!isObject(v.code)) {
      throw fail(
        "code は、{ backend, behaviors, backendChoreographies, frontendChoreographies, tests, definitions, java } のオブジェクト"
      )
    }
    const code = v.code
    for (const key of Object.keys(code).sort()) {
      if (!(CODE_FIELDS as readonly string[]).includes(key)) throw fail(`知らない欄: code.${key}`)
    }
    for (const key of ["behaviors", "backendChoreographies", "frontendChoreographies"] as const) {
      if (code[key] !== undefined && !isText(code[key]))
        throw fail(`code.${key} は、フォルダ（文字）`)
    }
    if (code.tests !== undefined && code.tests !== "beside") {
      if (!isObject(code.tests)) {
        throw fail(
          'code.tests は、{ backend, frontend, behavior, scenarioSupport } のオブジェクトか、"beside"'
        )
      }
      const tests = code.tests
      for (const key of Object.keys(tests).sort()) {
        if (!(CODE_TESTS_FIELDS as readonly string[]).includes(key)) {
          throw fail(`知らない欄: code.tests.${key}`)
        }
      }
      for (const key of CODE_TESTS_FOLDERS) {
        if (tests[key] !== undefined && tests[key] !== false && !isText(tests[key])) {
          throw fail(`code.tests.${key} は、フォルダ（文字）か、false（試験の骨組みを作らない）`)
        }
      }
      if (tests.scenarioSupport !== undefined && !isText(tests.scenarioSupport)) {
        throw fail("code.tests.scenarioSupport は、ファイル（文字）")
      }
    }
    if (
      code.backend !== undefined &&
      !(CODE_BACKENDS as readonly unknown[]).includes(code.backend)
    ) {
      throw fail(`code.backend は、${CODE_BACKENDS.map((b) => `"${b}"`).join(" か ")}`)
    }
    // バックエンドが Java なら、引数の型を、型の検査器で辿るので、tsconfig が要る（SPEC 8.7 節）
    if (code.backend === "java" && v.project === undefined) {
      throw fail('code.backend が "java" のときは、project（tsconfig の道）が要る')
    }
    // バックエンドが Java なら、作りを書かせる（SPEC 4.10 節。無いか standalone は、誤り）
    if (code.backend === "java" && v.architecture !== "client-server") {
      throw fail(
        `code.backend が "java" のときは、architecture: "client-server" と書く（${v.architecture === undefined ? "architecture が無い" : `architecture が "${String(v.architecture)}"`}）`
      )
    }
    if (code.definitions !== undefined) {
      if (!isObject(code.definitions)) {
        throw fail("code.definitions は、{ requirements, directive, authorization } のオブジェクト")
      }
      const definitions = code.definitions
      for (const key of Object.keys(definitions).sort()) {
        if (!(CODE_DEFINITIONS_FIELDS as readonly string[]).includes(key)) {
          throw fail(`知らない欄: code.definitions.${key}`)
        }
      }
      for (const key of CODE_DEFINITIONS_FIELDS) {
        if (definitions[key] !== undefined && !isText(definitions[key])) {
          throw fail(`code.definitions.${key} は、ファイル（文字）`)
        }
      }
    }
    if (code.java !== undefined) {
      if (!isObject(code.java)) {
        throw fail(`code.java は、{ ${CODE_JAVA_FIELDS.join(", ")} } のオブジェクト`)
      }
      const java = code.java
      for (const key of Object.keys(java).sort()) {
        if (!(CODE_JAVA_FIELDS as readonly string[]).includes(key)) {
          const renamed = CODE_JAVA_RENAMED.get(key)
          if (renamed !== undefined) {
            throw fail(`code.java.${key} は、${renamed} に名前が変わりました（SPEC 8.7 節）`)
          }
          throw fail(`知らない欄: code.java.${key}`)
        }
      }
      for (const key of CODE_JAVA_FIELDS) {
        const value = java[key]
        if (value === undefined) continue
        if (!isText(value)) {
          const kind = (CODE_JAVA_PACKAGES as readonly string[]).includes(key)
            ? "パッケージの名前"
            : (CODE_JAVA_TYPES as readonly string[]).includes(key)
              ? "パッケージつきの型の名前"
              : "道"
          throw fail(`code.java.${key} は、${kind}（文字）`)
        }
        if ((CODE_JAVA_TYPES as readonly string[]).includes(key)) {
          const problem = qualifiedTypeNameProblem(value)
          if (problem !== undefined) throw fail(`code.java.${key}（${value}）: ${problem}`)
        }
        if ((CODE_JAVA_PACKAGES as readonly string[]).includes(key)) {
          const problem = packageNameProblem(value)
          if (problem !== undefined) throw fail(`code.java.${key}（${value}）: ${problem}`)
        }
      }
    }
  }
  if (v.environments !== undefined) validateEnvironments(v.environments, fail)
  return value as unknown as RobustiveConfig
}

/** 入口の並び（頭の entries と、environment の entries）を確かめる。field は、言うときの欄の名前 */
function validateEntries(
  entries: unknown,
  field: string,
  fail: (message: string) => ConfigError
): void {
  if (!Array.isArray(entries)) throw fail(`${field} は、{ boundary, actor, files } の並び`)
  entries.forEach((entry: unknown, i: number) => {
    const name = `${field}[${i}]`
    if (!isObject(entry)) throw fail(`${name} は、{ boundary, actor, files } のオブジェクト`)
    for (const key of Object.keys(entry).sort()) {
      if (!(ENTRY_FIELDS as readonly string[]).includes(key)) {
        throw fail(`知らない欄: ${name}.${key}`)
      }
    }
    for (const key of ENTRY_FIELDS) {
      if (entry[key] === undefined) throw fail(`必須の欄 ${name}.${key} が無い`)
    }
    if (!isText(entry.boundary)) throw fail(`${name}.boundary は、文字（バウンダリの名前）`)
    if (!isText(entry.actor)) throw fail(`${name}.actor は、文字（アクターの名前）`)
    if (!isTextList(entry.files)) {
      throw fail(`${name}.files は、ファイルかフォルダの並び（文字の配列）`)
    }
  })
}

/** environment に書ける欄（SPEC 8.2.1 節。図を読むためのものだけ） */
const ENVIRONMENT_FIELDS = ["source", "entries", "views", "trigger", "navigate", "exclude"] as const
/** environment の名前（フォルダの名前になる） */
const ENVIRONMENT_NAME = /^[a-z][a-z0-9-]*$/

/**
 * environments を確かめる（SPEC 8.2.1 節）。名前の形、空、知らない欄、型の違う値。exclude が定義に無い名前かは、
 * 定義のファイルを探してから分かるので、ここでは見ない（excludedGroups）
 */
function validateEnvironments(value: unknown, fail: (message: string) => ConfigError): void {
  if (!isObject(value)) {
    throw fail(
      "environments は、environment の名前から、{ source, entries, views, trigger, navigate, exclude } への表"
    )
  }
  const names = Object.keys(value)
  if (names.length === 0) throw fail("environments が空（environment を 1 つ以上書く）")
  for (const name of names) {
    if (!ENVIRONMENT_NAME.test(name)) {
      throw fail(
        `environment の名前 ${name} が、形に合わない（小文字の英字で始まり、小文字の英字、数字、- だけ）`
      )
    }
    const field = `environments.${name}`
    const env = value[name]
    if (!isObject(env)) {
      throw fail(`${field} は、{ ${ENVIRONMENT_FIELDS.join(", ")} } のオブジェクト`)
    }
    for (const key of Object.keys(env).sort()) {
      if (!(ENVIRONMENT_FIELDS as readonly string[]).includes(key)) {
        throw fail(
          (FIELDS as readonly string[]).includes(key)
            ? `${field}.${key} は、environment に書けない（頭にだけ書く。environment に書けるのは、${ENVIRONMENT_FIELDS.join("、")}）`
            : `知らない欄: ${field}.${key}`
        )
      }
    }
    if (env.source !== undefined && !isTextList(env.source)) {
      throw fail(`${field}.source は、フォルダかファイルの並び（文字の配列）`)
    }
    if (env.entries !== undefined) validateEntries(env.entries, `${field}.entries`, fail)
    for (const key of ["trigger", "navigate", "views"] as const) {
      if (env[key] !== undefined && !isText(env[key]))
        throw fail(`${field}.${key} は、文字（名前）`)
    }
    if (env.exclude !== undefined) {
      if (!isTextList(env.exclude)) {
        throw fail(
          `${field}.exclude は、"<ドメイン>" か "<ドメイン>/<ユースケース>" の並び（文字の配列）`
        )
      }
      const seen = new Set<string>()
      for (const item of env.exclude) {
        if (!/^[^/]+(\/[^/]+)?$/.test(item)) {
          throw fail(
            `${field}.exclude の ${item} が、形に合わない（"<ドメイン>" か "<ドメイン>/<ユースケース>"）`
          )
        }
        if (seen.has(item)) throw fail(`${field}.exclude に、${item} が 2 度ある`)
        seen.add(item)
      }
    }
  }
}

/** 設定のファイルを読んで、確かめる */
export function loadConfig(path: string): RobustiveConfig {
  return validateConfig(loadConfigModule(path), path)
}

/** 1 回分の出力（`--out` と、Scenes のファイル。ドメインなら `--root`） */
export interface ConfigGroup {
  readonly files: readonly string[]
  readonly out: string
  /** 全体の目次を書く根（ドメインのとき）。無ければ null */
  readonly root: string | null
}

const byCode = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0)

/**
 * 定義（`<名前>Scenes`）があるファイルか。読めなければ、誤りにする（あとで、今までどおり言う）。
 * 型で書く形の定義しか無いファイルも、渡す（読まないので、あとで、直し方を言う誤りにする。SPEC 4.1 節）
 */
function hasDefinition(file: string): boolean {
  try {
    const result = readScenesFile(file)
    return result.usecases.length > 0 || result.typeForms.length > 0
  } catch {
    return true
  }
}

/**
 * フォルダの直下の `.ts`（`.d.ts` と、道具が作る `*.generated.ts` を除く。SPEC 8.8 節）のうち、定義のあるもの。名前の符号の順
 */
function definitionFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true })
    .filter(
      (e) =>
        e.isFile() &&
        e.name.endsWith(".ts") &&
        !e.name.endsWith(".d.ts") &&
        !e.name.endsWith(".generated.ts")
    )
    .map((e) => e.name)
    .sort(byCode)
    .map((name) => join(dir, name))
    .filter(hasDefinition)
}

/**
 * `usecases` から、出力の組を作る（SPEC 8.2 節）。usecases と out は、道を直したもの（pathOf を通したもの）。
 * - ファイルの並び: その全部を out へ
 * - フォルダ: 直下の、定義のあるファイルを out へ。直下のフォルダ（ドメイン）ごとに、定義のあるファイルを out/<ドメイン> へ。
 *   ドメインがあれば、out に全体の目次。定義のあるファイルが 1 つも無いドメインは、飛ばす。並びは、名前の符号の順
 */
export function configGroups(
  usecases: string | readonly string[],
  out: string,
  /** 定義が 1 つも無いフォルダを、誤りにせず、空で返すか（scaffold。SPEC 8.8 節） */
  allowEmpty = false
): ConfigGroup[] {
  if (typeof usecases !== "string") return [{ files: [...usecases], out, root: null }]
  let isDir: boolean
  try {
    isDir = statSync(usecases).isDirectory()
  } catch (e) {
    throw new ConfigError(
      `usecases のフォルダ ${usecases} が読めない（${(e as NodeJS.ErrnoException).code ?? String(e)}）`
    )
  }
  if (!isDir) throw new ConfigError(`usecases（${usecases}）が、フォルダでない`)
  const groups: ConfigGroup[] = []
  const top = definitionFiles(usecases)
  const domains = readdirSync(usecases, { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => e.name)
    .sort(byCode)
    .map((domain) => ({ domain, files: definitionFiles(join(usecases, domain)) }))
    .filter((d) => d.files.length > 0)
  if (top.length > 0 && domains.length > 0) {
    // 直下の図の目次と、全体の目次が、同じ out/README.md になる
    throw new ConfigError(
      `usecases（${usecases}）の直下に、定義のあるファイルと、ドメインのフォルダの両方がある（目次が重なる）`
    )
  }
  if (top.length > 0) groups.push({ files: top, out, root: null })
  for (const { domain, files } of domains) {
    groups.push({ files, out: join(out, domain), root: out })
  }
  if (groups.length === 0 && !allowEmpty) {
    throw new ConfigError(`usecases（${usecases}）に、定義のあるファイルが無い`)
  }
  return groups
}

/** 組の、ドメインの名前（usecases のフォルダの直下のフォルダ）。ドメインの無い組は null */
export const domainOf = (group: ConfigGroup): string | null =>
  group.root === null ? null : basename(group.out)

/** ユースケースの名前（定義のファイルの名前から、拡張子を除いたもの。SPEC 8.2.1 節） */
export const usecaseNameOf = (file: string): string => basename(file, extname(file))

/**
 * environment の exclude（SPEC 8.2.1 節）を当てて、外したユースケースを除いた組を返す（ファイルの無くなった組は、除く）。
 * `"<ドメイン>"` は、そのドメインの全部。`"<ドメイン>/<ユースケース>"` は、その 1 つ。ドメインの無いユースケースは
 * `"<ユースケース>"`。定義に無い名前と、全部を外すことは、誤り。field は、言うときの欄の名前（`<設定>: environments.web`）
 */
export function excludedGroups(
  groups: readonly ConfigGroup[],
  exclude: readonly string[],
  field: string
): ConfigGroup[] {
  const keyOf = (g: ConfigGroup, file: string): string => {
    const domain = domainOf(g)
    return domain === null ? usecaseNameOf(file) : `${domain}/${usecaseNameOf(file)}`
  }
  const domains = new Set(groups.flatMap((g) => domainOf(g) ?? []))
  const usecases = new Set(groups.flatMap((g) => g.files.map((f) => keyOf(g, f))))
  for (const item of exclude) {
    if (item.includes("/") ? !usecases.has(item) : !domains.has(item) && !usecases.has(item)) {
      throw new ConfigError(
        `${field}.exclude の ${item} は、定義に無い（${item.includes("/") ? "ユースケース" : "ドメインも、ユースケースも"}無い）`
      )
    }
  }
  const out = groups
    .map((g) => ({
      ...g,
      files: g.files.filter((f) => {
        const domain = domainOf(g)
        return !exclude.includes(keyOf(g, f)) && (domain === null || !exclude.includes(domain))
      })
    }))
    .filter((g) => g.files.length > 0)
  if (out.length === 0) throw new ConfigError(`${field}.exclude が、全部のユースケースを外している`)
  return out
}
