import { readdirSync, readFileSync, statSync } from "node:fs"
import { basename, extname, join, posix } from "node:path"
import { runInThisContext } from "node:vm"
import ts from "typescript"
import * as api from "../config.js"
import type { RobustiveCode, RobustiveConfig } from "../config.js"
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
  if (typeof json.name !== "string") throw new Error("package.json has no name")
  return json.name
}

/** パッケージが外へ出す、型だけの名前（src/index.ts） */
const TYPE_NAMES: readonly string[] = [
  "Evidence",
  "RobustiveActor",
  "RobustiveCode",
  "RobustiveCodeDefinitions",
  "RobustiveCodeJava",
  "RobustiveCodeTests",
  "RobustiveConfig",
  "RobustiveEntry",
  "RobustiveEnvironment",
  "RobustiveProjects",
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
      `cannot read the config file ${path} (${(e as NodeJS.ErrnoException).code ?? String(e)})`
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
    new ConfigError(
      `${at(node)}: the config file cannot import from anything but ${name}: "${spec}"`
    )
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
          throw new ConfigError(`${at(statement)}: ${name} has no default export`)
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
              throw new ConfigError(`${at(statement)}: ${name} has no ${imported}`)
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
    throw new ConfigError(`${where}: cannot read the config file (${message})`)
  }
  const module: { exports: Record<string, unknown> } = { exports: {} }
  try {
    const fn = runInThisContext(`(function (exports, module, ${MODULE}) {\n${out.outputText}\n})`, {
      filename: path
    }) as (exports: unknown, module: unknown, robustive: unknown) => void
    fn(module.exports, module, api)
  } catch (e) {
    throw new ConfigError(
      `cannot run the config file ${path} (${e instanceof Error ? e.message : String(e)})`
    )
  }
  if (!("default" in module.exports)) {
    throw new ConfigError(`the config file ${path} has no default export (export default)`)
  }
  return module.exports.default
}

const FIELDS = [
  "language",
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
  "environments",
  "projects"
] as const
const ENTRY_FIELDS = ["boundary", "actor", "files"] as const
const RULES_FIELDS = ["out", "paths"] as const
const SUBJECTS_FIELDS = ["actors", "frontend", "backend", "system"] as const

/** `subjects.actors` の表の、物で書いた値の欄（specifications/authorizations.md の 7.1 節） */
const ACTOR_FIELDS = ["name", "signsInAs"] as const
const CODE_FIELDS = [
  "backend",
  "behaviors",
  "backendChoreographies",
  "frontendChoreographies",
  "tests",
  "definitions",
  "java",
  "imports",
  "backendApi",
  "actorResolver"
] as const
/** 雛形の読み込みの書き方（SPEC 8.6 節） */
const CODE_IMPORTS = ["relative", "alias"] as const
/** 言語（SPEC 8.10 節） */
const LANGUAGES = ["ja", "en"] as const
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
const RULES_LANGUAGES = ["typescript", "java", "definitions"] as const

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v)
const isText = (v: unknown): v is string => typeof v === "string" && v !== ""
const isTextList = (v: unknown): v is string[] => Array.isArray(v) && v.every(isText)

/** 設定の値を確かめる（SPEC 8.2 節）。知らない欄、型の違う値、必須の欄の不足は、どの欄かを言って、誤り */
export function validateConfig(value: unknown, path: string): RobustiveConfig {
  const fail = (message: string): ConfigError => new ConfigError(`${path}: ${message}`)
  if (!isObject(value)) throw fail("the default export is not an object")
  for (const key of Object.keys(value).sort()) {
    if (!(FIELDS as readonly string[]).includes(key)) throw fail(`unknown field: ${key}`)
  }
  const v = value
  if (v.language !== undefined && !(LANGUAGES as readonly unknown[]).includes(v.language)) {
    throw fail(`language must be ${LANGUAGES.map((l) => `"${l}"`).join(" or ")}`)
  }
  // projects を書けば、usecases と out は省ける（既定の道が、根から決まる。projects.md の 3 節）
  if (v.projects !== undefined) validateProjects(v.projects, v, fail)
  const rooted = v.projects !== undefined
  if (v.usecases === undefined && !rooted) throw fail("missing required field usecases")
  if (
    v.usecases !== undefined &&
    !isText(v.usecases) &&
    !(isTextList(v.usecases) && v.usecases.length > 0)
  ) {
    throw fail(
      "usecases must be a folder (string) or a list of files (a non-empty array of strings)"
    )
  }
  if (v.out === undefined && !rooted) throw fail("missing required field out")
  if (v.out !== undefined && !isText(v.out)) throw fail("out must be a folder (string)")
  if (v.source !== undefined && !isTextList(v.source)) {
    throw fail("source must be a list of folders or files (an array of strings)")
  }
  if (v.project !== undefined && !isText(v.project))
    throw fail("project must be a string (the path of a tsconfig)")
  for (const key of ["trigger", "navigate", "views"] as const) {
    if (v[key] !== undefined && !isText(v[key])) throw fail(`${key} must be a string (a name)`)
  }
  if (
    v.maxWidth !== undefined &&
    !(typeof v.maxWidth === "number" && Number.isInteger(v.maxWidth) && v.maxWidth >= 0)
  ) {
    throw fail("maxWidth must be an integer of 0 or more")
  }
  if (v.entries !== undefined) validateEntries(v.entries, "entries", fail)
  if (v.rules !== undefined) {
    if (!isObject(v.rules)) throw fail("rules must be an object { out, paths }")
    const rules = v.rules
    for (const key of Object.keys(rules).sort()) {
      if (!(RULES_FIELDS as readonly string[]).includes(key))
        throw fail(`unknown field: rules.${key}`)
    }
    if (rules.out !== undefined && !isText(rules.out))
      throw fail("rules.out must be a folder (string)")
    if (rules.paths !== undefined) {
      if (!isObject(rules.paths)) {
        throw fail(
          "rules.paths must be lists of paths per kind of rules ({ typescript: [...], java: [...], definitions: [...] })"
        )
      }
      const paths = rules.paths
      for (const key of Object.keys(paths).sort()) {
        if (!(RULES_LANGUAGES as readonly string[]).includes(key)) {
          throw fail(`unknown kind of rules: rules.paths.${key} (typescript, java or definitions)`)
        }
      }
      for (const key of RULES_LANGUAGES) {
        if (paths[key] !== undefined && !isTextList(paths[key])) {
          throw fail(`rules.paths.${key} must be a list of paths (an array of strings)`)
        }
      }
    }
  }
  if (
    v.architecture !== undefined &&
    !(ARCHITECTURES as readonly unknown[]).includes(v.architecture)
  ) {
    throw fail(`architecture must be ${ARCHITECTURES.map((a) => `"${a}"`).join(" or ")}`)
  }
  if (v.subjects !== undefined) {
    if (!isObject(v.subjects))
      throw fail("subjects must be an object { actors, frontend, backend, system }")
    const subjects = v.subjects
    for (const key of Object.keys(subjects).sort()) {
      if (!(SUBJECTS_FIELDS as readonly string[]).includes(key)) {
        throw fail(`unknown field: subjects.${key}`)
      }
    }
    for (const key of SUBJECTS_FIELDS) {
      // subjects.actors は、鍵 → 名前の表でも書ける（SPEC 4.12.1 節）
      if (key === "actors" && isObject(subjects[key])) continue
      if (subjects[key] !== undefined && !isTextList(subjects[key])) {
        throw fail(
          key === "actors"
            ? 'subjects.actors must be a list of subjects (an array of strings) or a key → name table ({ member: "Member" })'
            : `subjects.${key} must be a list of subjects (an array of strings)`
        )
      }
    }
    // 鍵 → 名前の表（SPEC 4.12.1 節）: 鍵は識別子の形、名前は空でない文字、同じ名前を 2 つの鍵に書かない
    const actors = subjects.actors
    if (isObject(actors)) {
      const seen = new Map<string, string>()
      for (const [kind, value] of Object.entries(actors)) {
        if (!/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(kind)) {
          throw fail(
            `the subjects.actors key "${kind}" is not an identifier (write an authorizations key)`
          )
        }
        // 値は、名前（文字）か、物（{ name, signsInAs }。specifications/authorizations.md の 7.1 節）
        let name: unknown = value
        if (isObject(value)) {
          for (const field of Object.keys(value).sort()) {
            if (!(ACTOR_FIELDS as readonly string[]).includes(field)) {
              throw fail(`unknown field: subjects.actors.${kind}.${field} (name or signsInAs)`)
            }
          }
          name = value.name
          if (typeof name !== "string" || name.trim() === "") {
            throw fail(`subjects.actors.${kind}.name must be a non-empty name (string)`)
          }
        } else if (typeof name !== "string" || name.trim() === "") {
          throw fail(`subjects.actors.${kind} must be a non-empty name (string)`)
        }
        const other = seen.get(name)
        if (other !== undefined) {
          throw fail(`the subjects.actors name "${name}" is under two keys (${other}, ${kind})`)
        }
        seen.set(name, kind)
      }
      // サインインしたあとの種別（signsInAs。specifications/authorizations.md の 7.1 節）: 先は表の鍵、自分でない、先は
      // signsInAs を持たない、空の並びでない
      const signsInAsOf = (kind: string): unknown => {
        const value = actors[kind]
        return isObject(value) ? value.signsInAs : undefined
      }
      for (const kind of Object.keys(actors)) {
        const to = signsInAsOf(kind)
        if (to === undefined) continue
        const at = `subjects.actors.${kind}.signsInAs`
        if (!isText(to) && !isTextList(to)) {
          throw fail(`${at} must be a key of subjects.actors or a list of keys (strings)`)
        }
        const targets = isText(to) ? [to] : to
        if (targets.length === 0) {
          throw fail(`${at} is an empty list (write the kinds this actor becomes on signing in)`)
        }
        for (const target of targets) {
          if (!Object.prototype.hasOwnProperty.call(actors, target)) {
            throw fail(`${at}: "${target}" is not a key of subjects.actors`)
          }
          if (target === kind) {
            throw fail(`${at}: "${target}" is the actor itself (write the kind after signing in)`)
          }
          if (signsInAsOf(target) !== undefined) {
            throw fail(
              `${at}: "${target}" has signsInAs too (a kind after signing in has no signsInAs)`
            )
          }
        }
      }
    }
    // 同じ主語を、2 つの種類に書かない（既定の一覧を含めて。SPEC 4.10 節）
    const conflict = subjectConflicts(subjectListOf(subjects))[0]
    if (conflict !== undefined) {
      throw fail(`the subject "${conflict.subject}" is in two kinds (${conflict.kinds.join(", ")})`)
    }
  }
  if (v.code !== undefined) {
    if (!isObject(v.code)) {
      throw fail(
        "code must be an object { backend, behaviors, backendChoreographies, frontendChoreographies, tests, definitions, java, imports, backendApi, actorResolver }"
      )
    }
    const code = v.code
    for (const key of Object.keys(code).sort()) {
      if (!(CODE_FIELDS as readonly string[]).includes(key))
        throw fail(`unknown field: code.${key}`)
    }
    for (const key of ["behaviors", "backendChoreographies", "frontendChoreographies"] as const) {
      if (code[key] !== undefined && !isText(code[key]))
        throw fail(`code.${key} must be a folder (string)`)
    }
    // CLAUDE.md の節の表のためだけの欄（init.md の 8 節）。道があるかは、確かめない
    if (code.backendApi !== undefined && !isText(code.backendApi)) {
      throw fail("code.backendApi must be a file or a folder (string)")
    }
    if (code.actorResolver !== undefined && !isText(code.actorResolver)) {
      throw fail("code.actorResolver must be a file (string)")
    }
    if (code.tests !== undefined && code.tests !== "beside") {
      if (!isObject(code.tests)) {
        throw fail(
          'code.tests must be an object { backend, frontend, behavior, scenarioSupport } or "beside"'
        )
      }
      const tests = code.tests
      for (const key of Object.keys(tests).sort()) {
        if (!(CODE_TESTS_FIELDS as readonly string[]).includes(key)) {
          throw fail(`unknown field: code.tests.${key}`)
        }
      }
      for (const key of CODE_TESTS_FOLDERS) {
        if (tests[key] !== undefined && tests[key] !== false && !isText(tests[key])) {
          throw fail(`code.tests.${key} must be a folder (string) or false (no test skeletons)`)
        }
      }
      if (tests.scenarioSupport !== undefined && !isText(tests.scenarioSupport)) {
        throw fail("code.tests.scenarioSupport must be a file (string)")
      }
    }
    if (
      code.imports !== undefined &&
      !(CODE_IMPORTS as readonly unknown[]).includes(code.imports)
    ) {
      throw fail(`code.imports must be ${CODE_IMPORTS.map((i) => `"${i}"`).join(" or ")}`)
    }
    if (
      code.backend !== undefined &&
      !(CODE_BACKENDS as readonly unknown[]).includes(code.backend)
    ) {
      throw fail(`code.backend must be ${CODE_BACKENDS.map((b) => `"${b}"`).join(" or ")}`)
    }
    // バックエンドが Java なら、引数の型を、型の検査器で辿るので、tsconfig が要る（SPEC 8.7 節）
    // projects を書けば、project の既定は <projects.frontend>/tsconfig.json
    if (code.backend === "java" && v.project === undefined && !rooted) {
      throw fail('code.backend "java" needs project (the path of a tsconfig)')
    }
    // バックエンドが Java なら、作りを書かせる（SPEC 4.10 節。無いか standalone は、誤り）
    if (code.backend === "java" && v.architecture !== "client-server") {
      throw fail(
        `code.backend "java" needs architecture: "client-server" (${v.architecture === undefined ? "architecture is missing" : `architecture is "${String(v.architecture)}"`})`
      )
    }
    if (code.definitions !== undefined) {
      if (!isObject(code.definitions)) {
        throw fail("code.definitions must be an object { requirements, directive, authorization }")
      }
      const definitions = code.definitions
      for (const key of Object.keys(definitions).sort()) {
        if (!(CODE_DEFINITIONS_FIELDS as readonly string[]).includes(key)) {
          throw fail(`unknown field: code.definitions.${key}`)
        }
      }
      for (const key of CODE_DEFINITIONS_FIELDS) {
        if (definitions[key] !== undefined && !isText(definitions[key])) {
          throw fail(`code.definitions.${key} must be a file (string)`)
        }
      }
    }
    if (code.java !== undefined) {
      if (!isObject(code.java)) {
        throw fail(`code.java must be an object { ${CODE_JAVA_FIELDS.join(", ")} }`)
      }
      const java = code.java
      for (const key of Object.keys(java).sort()) {
        if (!(CODE_JAVA_FIELDS as readonly string[]).includes(key)) {
          const renamed = CODE_JAVA_RENAMED.get(key)
          if (renamed !== undefined) {
            throw fail(`code.java.${key} has been renamed to ${renamed}`)
          }
          throw fail(`unknown field: code.java.${key}`)
        }
      }
      for (const key of CODE_JAVA_FIELDS) {
        const value = java[key]
        if (value === undefined) continue
        if (!isText(value)) {
          const kind = (CODE_JAVA_PACKAGES as readonly string[]).includes(key)
            ? "a package name"
            : (CODE_JAVA_TYPES as readonly string[]).includes(key)
              ? "a type name with its package"
              : "a path"
          throw fail(`code.java.${key} must be ${kind} (string)`)
        }
        if ((CODE_JAVA_TYPES as readonly string[]).includes(key)) {
          const problem = qualifiedTypeNameProblem(value)
          if (problem !== undefined) throw fail(`code.java.${key} (${value}): ${problem}`)
        }
        if ((CODE_JAVA_PACKAGES as readonly string[]).includes(key)) {
          const problem = packageNameProblem(value)
          if (problem !== undefined) throw fail(`code.java.${key} (${value}): ${problem}`)
        }
      }
    }
  }
  if (v.environments !== undefined) validateEnvironments(v.environments, fail)
  return value as unknown as RobustiveConfig
}

/** プロジェクトの根の欄（projects.md の 2 節）。この順に確かめ、この順に言う */
const PROJECT_FIELDS = ["frontend", "backend", "contract"] as const

/** 根の道を、比べられる形に（`./a/` → `a`） */
const normalizeRoot = (p: string): string => posix.normalize(p).replace(/\/+$/, "")

/**
 * projects を確かめる（projects.md の 2 節）。物でない、知らない鍵、欠け、空か文字でない値、絶対の道、`..` で設定のフォルダの
 * 外へ出る道、同じ道か、片方がもう片方の中にある道、`code.backend` が `"java"` でない、は、どの欄かを言って、誤り。
 * フロントが根 → 種別の並びの物なら、空の物、空の並び、文字でない種別も誤り。フロントが 2 つ以上なら、根の終わりのフォルダの
 * 名前の重なり（フロントどうしと、バックエンドと）と形、フロントごとの欄を書くこと、も誤り（projects.md の 8 節）
 */
function validateProjects(
  value: unknown,
  config: Record<string, unknown>,
  fail: (message: string) => ConfigError
): void {
  if (!isObject(value)) throw fail(`projects must be an object { ${PROJECT_FIELDS.join(", ")} }`)
  for (const key of Object.keys(value).sort()) {
    if (!(PROJECT_FIELDS as readonly string[]).includes(key)) {
      throw fail(`unknown field: projects.${key}`)
    }
  }
  const roots: { key: string; given: string; path: string }[] = []
  /** 根の道を確かめて、並びに足す（2 節の決まり。key は、言うときの欄の名前） */
  const addRoot = (key: string, given: string): void => {
    if (posix.isAbsolute(given) || /^[A-Za-z]:[\\/]/.test(given) || given.startsWith("\\")) {
      throw fail(
        `projects.${key} (${given}) must be a relative path from the folder of the config file`
      )
    }
    const path = normalizeRoot(given.split("\\").join("/"))
    if (path === ".." || path.startsWith("../")) {
      throw fail(`projects.${key} (${given}) goes outside the folder of the config file`)
    }
    roots.push({ key, given, path })
  }
  for (const key of PROJECT_FIELDS) {
    const given = value[key]
    if (given === undefined) throw fail(`missing required field projects.${key}`)
    // フロントは、根 → 種別の並びの物でもよい（projects.md の 8 節）
    if (key === "frontend" && isObject(given)) {
      const keys = Object.keys(given)
      if (keys.length === 0) {
        throw fail("projects.frontend is empty (write at least one frontend)")
      }
      for (const root of keys) {
        const field = frontendField(root)
        if (root === "") throw fail(`${field} must be a folder (a non-empty string)`)
        const kinds = given[root]
        if (!Array.isArray(kinds) || kinds.length === 0) {
          throw fail(`${field} must be a non-empty list of actor kinds (an array of strings)`)
        }
        if (!kinds.every(isText)) {
          throw fail(`${field} must be a list of actor kinds (non-empty strings)`)
        }
        addRoot(field.slice("projects.".length), root)
      }
      continue
    }
    if (!isText(given)) {
      throw fail(
        key === "frontend"
          ? "projects.frontend must be a folder (a non-empty string) or a table from frontend folders to lists of actor kinds"
          : `projects.${key} must be a folder (a non-empty string)`
      )
    }
    addRoot(key, given)
  }
  for (let i = 0; i < roots.length; i++) {
    for (let j = i + 1; j < roots.length; j++) {
      const a = roots[i]
      const b = roots[j]
      if (a === undefined || b === undefined) continue
      const inside = (outer: string, inner: string): boolean =>
        outer === "." || inner.startsWith(`${outer}/`)
      if (a.path === b.path) {
        throw fail(
          `projects.${a.key} (${a.given}) and projects.${b.key} (${b.given}) are the same folder`
        )
      }
      if (inside(a.path, b.path) || inside(b.path, a.path)) {
        const [outer, inner] = inside(a.path, b.path) ? [a, b] : [b, a]
        throw fail(
          `projects.${inner.key} (${inner.given}) is inside projects.${outer.key} (${outer.given})`
        )
      }
    }
  }
  const code = config.code
  if (!isObject(code) || code.backend !== "java") throw fail('projects needs code.backend "java"')
  // 規約の写しの置き場は、役目ごとの根で決まる（projects.md の 9.1 節）
  if (isObject(config.rules) && config.rules.out !== undefined) {
    throw fail(
      "rules.out cannot be written with projects (the rules copies go to .claude/rules under the root of each project)"
    )
  }
  // フロントが 2 つ以上（projects.md の 8 節）: 根の終わりのフォルダの名前が、図のフォルダの名前になる
  const fronts = roots.filter((r) => r.key.startsWith("frontend["))
  if (fronts.length < 2) return
  const seen = new Map<string, string>()
  for (const r of fronts) {
    const name = posix.basename(r.path)
    if (!ENVIRONMENT_NAME.test(name)) {
      throw fail(
        `the folder name ${name} of projects.${r.key} does not match the form of a frontend name (starts with a lowercase letter; only lowercase letters, digits and -)`
      )
    }
    const other = seen.get(name)
    if (other !== undefined) {
      throw fail(
        `projects.${other} and projects.${r.key} end with the same folder name ${name} (the diagram folders would collide)`
      )
    }
    seen.set(name, r.key)
  }
  const backend = roots.find((r) => r.key === "backend")
  const backendName = backend === undefined ? "" : posix.basename(backend.path)
  const same = seen.get(backendName)
  if (same !== undefined) {
    throw fail(
      `projects.${same} and projects.backend end with the same folder name ${backendName} (the diagram folders would collide)`
    )
  }
  // フロントごとのもの（どれも、そのフロントの根の下の、既定の道）は、書けない
  const written = [
    ...(["source", "project", "environments"] as const).filter((k) => config[k] !== undefined),
    ...(["behaviors", "frontendChoreographies", "tests"] as const)
      .filter((k) => code[k] !== undefined)
      .map((k) => `code.${k}`)
  ]
  const [first] = written
  if (first !== undefined) {
    throw fail(
      `${first} cannot be written when projects.frontend has two or more frontends (each frontend uses the default paths under its root)`
    )
  }
}

/** フロントの根の欄の名前（言うときの形。`projects.frontend["user-frontend"]`） */
const frontendField = (root: string): string => `projects.frontend[${JSON.stringify(root)}]`

/** 入口の並び（頭の entries と、environment の entries）を確かめる。field は、言うときの欄の名前 */
function validateEntries(
  entries: unknown,
  field: string,
  fail: (message: string) => ConfigError
): void {
  if (!Array.isArray(entries)) throw fail(`${field} must be a list of { boundary, actor, files }`)
  entries.forEach((entry: unknown, i: number) => {
    const name = `${field}[${i}]`
    if (!isObject(entry)) throw fail(`${name} must be an object { boundary, actor, files }`)
    for (const key of Object.keys(entry).sort()) {
      if (!(ENTRY_FIELDS as readonly string[]).includes(key)) {
        throw fail(`unknown field: ${name}.${key}`)
      }
    }
    for (const key of ENTRY_FIELDS) {
      if (entry[key] === undefined) throw fail(`missing required field ${name}.${key}`)
    }
    if (!isText(entry.boundary)) throw fail(`${name}.boundary must be a string (the boundary name)`)
    if (!isText(entry.actor)) throw fail(`${name}.actor must be a string (the actor name)`)
    if (!isTextList(entry.files)) {
      throw fail(`${name}.files must be a list of files or folders (an array of strings)`)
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
      "environments must be a table from environment names to { source, entries, views, trigger, navigate, exclude }"
    )
  }
  const names = Object.keys(value)
  if (names.length === 0) throw fail("environments is empty (write at least one environment)")
  for (const name of names) {
    if (!ENVIRONMENT_NAME.test(name)) {
      throw fail(
        `the environment name ${name} does not match the form (starts with a lowercase letter; only lowercase letters, digits and -)`
      )
    }
    const field = `environments.${name}`
    const env = value[name]
    if (!isObject(env)) {
      throw fail(`${field} must be an object { ${ENVIRONMENT_FIELDS.join(", ")} }`)
    }
    for (const key of Object.keys(env).sort()) {
      if (!(ENVIRONMENT_FIELDS as readonly string[]).includes(key)) {
        throw fail(
          (FIELDS as readonly string[]).includes(key)
            ? `${field}.${key} cannot be written in an environment (write it only at the top level; an environment takes ${ENVIRONMENT_FIELDS.join(", ")})`
            : `unknown field: ${field}.${key}`
        )
      }
    }
    if (env.source !== undefined && !isTextList(env.source)) {
      throw fail(`${field}.source must be a list of folders or files (an array of strings)`)
    }
    if (env.entries !== undefined) validateEntries(env.entries, `${field}.entries`, fail)
    for (const key of ["trigger", "navigate", "views"] as const) {
      if (env[key] !== undefined && !isText(env[key]))
        throw fail(`${field}.${key} must be a string (a name)`)
    }
    if (env.exclude !== undefined) {
      if (!isTextList(env.exclude)) {
        throw fail(
          `${field}.exclude must be a list of "<domain>" or "<domain>/<usecase>" (an array of strings)`
        )
      }
      const seen = new Set<string>()
      for (const item of env.exclude) {
        if (!/^[^/]+(\/[^/]+)?$/.test(item)) {
          throw fail(
            `${field}.exclude: ${item} does not match the form ("<domain>" or "<domain>/<usecase>")`
          )
        }
        if (seen.has(item)) throw fail(`${field}.exclude: ${item} appears twice`)
        seen.add(item)
      }
    }
  }
}

/**
 * 読んで、既定の道を埋めた設定（projects.md の 3 節）。`usecases` と `out` が、必ずある。projects を書かない設定は、
 * 書いたとおり（何も足さない）
 */
export type LoadedConfig = RobustiveConfig & {
  readonly usecases: string | readonly string[]
  readonly out: string
  /**
   * projects を書いたとき、フロントの既定の道を決めたフロント（frontendsOf の 1 つ。expandProjects の 2 つめの引数）。
   * 省けば、projects が無い
   */
  readonly frontend?: FrontendProject
  /** projects を書いたとき、書いたままの設定（フロントごとに、既定の道を決め直すため）。省けば、projects が無い */
  readonly declared?: RobustiveConfig
}

/** フロントのプロジェクト（projects.md の 8 節） */
export interface FrontendProject {
  /** 根の道（設定のファイルのあるフォルダから見たもの。`./a/` → `a`、区切りは `/`） */
  readonly root: string
  /** 根の終わりのフォルダの名前（フロントが 2 つ以上のとき、図のフォルダと見出しの名前） */
  readonly name: string
  /** そのフロントのアクターの種別（書いた順）。文字 1 つで書いたフロントは null（全部のユースケースが、そのフロントのもの） */
  readonly kinds: readonly string[] | null
}

/** 設定のフロントのプロジェクト（書いた順）。projects が無ければ空 */
export function frontendsOf(config: RobustiveConfig): readonly FrontendProject[] {
  const frontend = config.projects?.frontend
  if (frontend === undefined) return []
  const of = (p: string): string => normalizeRoot(p.split("\\").join("/"))
  if (typeof frontend === "string") {
    const root = of(frontend)
    return [{ root, name: posix.basename(root), kinds: null }]
  }
  return Object.entries(frontend).map(([given, kinds]) => {
    const root = of(given)
    return { root, name: posix.basename(root), kinds: [...kinds] }
  })
}

/**
 * フロントごとの設定（frontendsOf の順。どれも、そのフロントの根から既定の道を決めたもの）。projects が無ければ、その設定
 * 1 つ
 */
export function frontendConfigsOf(config: LoadedConfig): readonly LoadedConfig[] {
  const declared = config.declared
  if (declared === undefined) return [config]
  return frontendsOf(declared).map((_, i) => expandProjects(declared, i))
}

/** 雛形の置き場の既定（SPEC 8.6 節。根の無い形の道。projects を書けば、頭に <projects.frontend>/ を足す） */
export const CODE_DEFAULTS = {
  behaviors: "src/implementation/shared/behaviors",
  backendChoreographies: "src/implementation/backend/choreographies",
  frontendChoreographies: "src/implementation/frontend-shared/choreographies",
  testsBackend: "src/implementation/test/backend",
  testsFrontend: "src/implementation/test/frontend-shared",
  testsBehavior: "src/implementation/test/behavior",
  scenarioSupport: "src/implementation/test/support/scenario.ts"
} as const

/** 中立の形と、Java の置き場の既定（SPEC 8.7 節。道は robustive-java-poc の作り。実行の仕組みのパッケージは robustive-java） */
export const JAVA_DEFAULTS = {
  /** 設定の usecases がフォルダでないときの、ユースケースの一覧のファイル（フォルダなら、その直下の生成の表） */
  requirements: "src/domain/usecases/requirements.generated.ts",
  directive: "src/domain/usecases/directive.ts",
  contract: "contract/scenes.json",
  basePackage: "prototype",
  runtimePackage: "io.github.robustive",
  domainGenerated: "java/domain/src/generated/java",
  domainMain: "java/domain/src/main/java",
  implementationGenerated: "java/implementation/src/generated/java",
  implementationMain: "java/implementation/src/main/java",
  implementationTest: "java/implementation/src/test/java"
} as const

/** projects を書いたときの、根から見た既定の道（projects.md の 3 節。Java は、Gradle の、根にモジュールが並ぶ形） */
const ROOTED_DEFAULTS = {
  /** 中立の形の根から */
  usecases: "src/domain/usecases",
  /** フロントの根から */
  source: "src",
  project: "tsconfig.json",
  out: "diagrams",
  contract: "scenes.json",
  domainGenerated: "domain/src/generated/java",
  domainMain: "domain/src/main/java",
  implementationGenerated: "implementation/src/generated/java",
  implementationMain: "implementation/src/main/java",
  implementationTest: "implementation/src/test/java"
} as const

/** 根の道（設定のファイルのあるフォルダから見たもの） */
export interface ProjectRootPaths {
  /** 既定の道を決めたフロントの根（LoadedConfig の frontend。無ければ、初めのフロント） */
  readonly frontend: string
  /** 全部のフロントの根（書いた順） */
  readonly frontends: readonly string[]
  readonly backend: string
  readonly contract: string
}

/** 根の道（設定のファイルのあるフォルダから見たもの。`./a/` → `a`、区切りは `/`） */
export function projectRootsOf(
  config: RobustiveConfig & { readonly frontend?: FrontendProject }
): ProjectRootPaths | null {
  const projects = config.projects
  if (projects === undefined) return null
  const of = (p: string): string => normalizeRoot(p.split("\\").join("/"))
  const frontends = frontendsOf(config).map((f) => f.root)
  return {
    frontend: config.frontend?.root ?? frontends[0] ?? "",
    frontends,
    backend: of(projects.backend),
    contract: of(projects.contract)
  }
}

/**
 * projects を書いた設定の、省いた欄に、根から決まる既定の道を埋める（projects.md の 3 節）。書いた欄は、そのまま（根を、
 * 頭に足さない）。projects を書かない設定は、そのまま返す。フロントの既定の道は、frontend 番めのフロント（書いた順。
 * 既定は初めの 1 つ）の根から決める（projects.md の 8 節）
 */
export function expandProjects(config: RobustiveConfig, frontend = 0): LoadedConfig {
  const front = frontendsOf(config)[frontend]
  const roots = projectRootsOf(front === undefined ? config : { ...config, frontend: front })
  if (roots === null || front === undefined) return config as LoadedConfig
  const f = (p: string): string => `${roots.frontend}/${p}`
  const b = (p: string): string => `${roots.backend}/${p}`
  const c = (p: string): string => `${roots.contract}/${p}`
  const code: RobustiveCode = config.code ?? {}
  const tests = code.tests
  const java = code.java ?? {}
  const definitions = code.definitions ?? {}
  return {
    ...config,
    frontend: front,
    declared: config,
    // 定義（src/domain）は、中立の形の根に置く（フロントが 2 つ以上になっても、約束が 1 か所にそろう）
    usecases: config.usecases ?? c(ROOTED_DEFAULTS.usecases),
    // environments があれば、頭の source の既定を足さない（environment の source は、頭の source に足されるので、既定が
    // あると、ほかの組の Views が先に見つかる。projects.md の 11 節）
    source: config.source ?? (config.environments !== undefined ? [] : [f(ROOTED_DEFAULTS.source)]),
    project: config.project ?? f(ROOTED_DEFAULTS.project),
    out: config.out ?? c(ROOTED_DEFAULTS.out),
    code: {
      ...code,
      behaviors: code.behaviors ?? f(CODE_DEFAULTS.behaviors),
      backendChoreographies: code.backendChoreographies ?? f(CODE_DEFAULTS.backendChoreographies),
      frontendChoreographies:
        code.frontendChoreographies ?? f(CODE_DEFAULTS.frontendChoreographies),
      // "beside" は、choreography の隣（choreography の置き場から決まる）
      tests:
        tests === "beside"
          ? tests
          : {
              ...tests,
              backend: tests?.backend ?? f(CODE_DEFAULTS.testsBackend),
              frontend: tests?.frontend ?? f(CODE_DEFAULTS.testsFrontend),
              behavior: tests?.behavior ?? f(CODE_DEFAULTS.testsBehavior),
              scenarioSupport: tests?.scenarioSupport ?? f(CODE_DEFAULTS.scenarioSupport)
            },
      // requirements の既定は、usecases のフォルダの直下の生成の表（usecases から決まる）。authorization は、もう読まない
      definitions: {
        ...definitions,
        directive: definitions.directive ?? c(JAVA_DEFAULTS.directive)
      },
      java: {
        ...java,
        contract: java.contract ?? c(ROOTED_DEFAULTS.contract),
        domainGenerated: java.domainGenerated ?? b(ROOTED_DEFAULTS.domainGenerated),
        domainMain: java.domainMain ?? b(ROOTED_DEFAULTS.domainMain),
        implementationGenerated:
          java.implementationGenerated ?? b(ROOTED_DEFAULTS.implementationGenerated),
        implementationMain: java.implementationMain ?? b(ROOTED_DEFAULTS.implementationMain),
        implementationTest: java.implementationTest ?? b(ROOTED_DEFAULTS.implementationTest)
      }
    }
  }
}

/** 設定のファイルを読んで、確かめ、既定の道を埋める（projects を書いたときだけ） */
export function loadConfig(path: string): LoadedConfig {
  return expandProjects(validateConfig(loadConfigModule(path), path))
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
      `cannot read the usecases folder ${usecases} (${(e as NodeJS.ErrnoException).code ?? String(e)})`
    )
  }
  if (!isDir) throw new ConfigError(`usecases (${usecases}) is not a folder`)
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
      `directly under usecases (${usecases}) there are both files with definitions and domain folders (their tables of contents would collide)`
    )
  }
  if (top.length > 0) groups.push({ files: top, out, root: null })
  for (const { domain, files } of domains) {
    groups.push({ files, out: join(out, domain), root: out })
  }
  if (groups.length === 0 && !allowEmpty) {
    throw new ConfigError(`usecases (${usecases}) has no files with definitions`)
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
        `${field}.exclude: ${item} is not in the definitions (${item.includes("/") ? "no such use case" : "no such domain or use case"})`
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
  if (out.length === 0) throw new ConfigError(`${field}.exclude excludes every use case`)
  return out
}
