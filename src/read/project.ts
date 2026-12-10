import { resolve } from "node:path"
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
}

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
  if (configs.length === 0) warnings.push(`${tsconfigPath}: 読むファイルが無い`)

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
