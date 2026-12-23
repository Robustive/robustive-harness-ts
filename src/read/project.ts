import { dirname, resolve } from "node:path"
import ts from "typescript"

/**
 * `--project` の tsconfig から作った、型の検査器を使える読み口（SPEC 8 節）。
 * `files: []` と `references` だけの tsconfig（solution style）は、参照の先を、それぞれのプログラムにする。
 */
export interface Project {
  /** そのファイルを含むプログラムの、構文の木と検査器。どれにも含まれなければ null */
  find(
    path: string
  ): { readonly sourceFile: ts.SourceFile; readonly checker: ts.TypeChecker } | null
  /** そのファイルが、ライブラリ（node_modules、標準の型）のものか */
  isLibrary(sourceFile: ts.SourceFile): boolean
  /**
   * import の指定（`./views/SignIn.vue`、`@presentation/x`）を、ファイルのパスにする（SPEC 4.4 節）。
   * 相対のパスと、tsconfig の `paths` の別名を読む。拡張子の無い指定は、`.ts`、`.tsx`、`.vue`、`/index.*` を試す。
   * 見つからなければ null
   */
  resolveImport(spec: string, fromFile: string): string | null
}

/** 拡張子の無い import の指定に、試す後ろ */
const IMPORT_SUFFIXES = ["", ".ts", ".tsx", ".vue", "/index.ts", "/index.tsx", "/index.vue"]

export interface ProjectResult {
  readonly project: Project
  readonly warnings: readonly string[]
}

/** 参照をたどる深さの上限 */
const MAX_REFERENCE_DEPTH = 4

export function loadProject(tsconfigPath: string): ProjectResult {
  const warnings: string[] = []
  const configs: ts.ParsedCommandLine[] = []
  const seen = new Set<string>()

  const visit = (path: string, depth: number): void => {
    const file = resolveConfigPath(path)
    if (seen.has(file) || depth > MAX_REFERENCE_DEPTH) return
    seen.add(file)
    const parsed = ts.getParsedCommandLineOfConfigFile(file, undefined, {
      ...ts.sys,
      onUnRecoverableConfigFileDiagnostic: (d) => {
        warnings.push(`${file}: ${ts.flattenDiagnosticMessageText(d.messageText, "\n")}`)
      }
    })
    if (!parsed) return
    if (parsed.fileNames.length > 0) configs.push(parsed)
    for (const ref of parsed.projectReferences ?? []) visit(ref.path, depth + 1)
  }
  visit(tsconfigPath, 0)
  if (configs.length === 0) warnings.push(`${tsconfigPath}: no files to read`)

  const programs = configs.map((c) =>
    ts.createProgram({ rootNames: c.fileNames, options: { ...c.options, noEmit: true } })
  )

  return {
    project: {
      find(path) {
        const abs = resolve(path)
        for (const program of programs) {
          const sourceFile = program.getSourceFile(abs)
          if (sourceFile) return { sourceFile, checker: program.getTypeChecker() }
        }
        return null
      },
      resolveImport(spec, fromFile) {
        const candidates: string[] = []
        if (spec.startsWith(".")) {
          candidates.push(resolve(dirname(fromFile), spec))
        } else {
          for (const c of configs) {
            const paths = c.options.paths
            if (!paths) continue
            const base =
              c.options.baseUrl ??
              (c.options as { pathsBasePath?: string }).pathsBasePath ??
              dirname(c.options.configFilePath as string)
            for (const [pattern, targets] of Object.entries(paths)) {
              const star = pattern.indexOf("*")
              let rest: string | null = null
              if (star < 0) {
                if (spec === pattern) rest = ""
              } else {
                const pre = pattern.slice(0, star)
                const suf = pattern.slice(star + 1)
                if (
                  spec.startsWith(pre) &&
                  spec.endsWith(suf) &&
                  spec.length >= pre.length + suf.length
                ) {
                  rest = spec.slice(pre.length, spec.length - suf.length)
                }
              }
              if (rest === null) continue
              for (const t of targets) candidates.push(resolve(base, t.replace("*", rest)))
            }
          }
        }
        for (const c of candidates) {
          const stem = c.replace(/\.js$/, "")
          for (const suffix of IMPORT_SUFFIXES) {
            if (ts.sys.fileExists(stem + suffix)) return stem + suffix
          }
        }
        return null
      },
      isLibrary(sourceFile) {
        return (
          sourceFile.isDeclarationFile &&
          (sourceFile.fileName.includes("/node_modules/") ||
            programs.some((p) => p.isSourceFileDefaultLibrary(sourceFile)))
        )
      }
    },
    warnings
  }
}

/** フォルダが渡されたら、その中の tsconfig.json */
function resolveConfigPath(path: string): string {
  const abs = resolve(path)
  if (ts.sys.directoryExists(abs)) return resolve(abs, "tsconfig.json")
  return abs
}
