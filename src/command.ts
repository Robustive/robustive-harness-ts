import { mkdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { generateDiagram, type UsecaseDef } from "./core/index.js"
import { readScenesFile } from "./read/scenes.js"

export const USAGE = `使い方: robustive-d generate <Scenes のファイル…> [--out <フォルダ>]

  <Scenes のファイル…>  Robustive-ts の Scenes の型を書いた TypeScript のファイル
  --out <フォルダ>      図（<ユースケース>.robustness.svg）を書くフォルダ。既定は、今のフォルダ
`

export interface Io {
  readonly stdout: (text: string) => void
  readonly stderr: (text: string) => void
}

interface GenerateOptions {
  readonly files: readonly string[]
  readonly out: string
}

class UsageError extends Error {}

function parseGenerateArgs(args: readonly string[]): GenerateOptions {
  const files: string[] = []
  let out: string | null = null
  for (let i = 0; i < args.length; i++) {
    const arg = args[i] ?? ""
    if (arg === "--out") {
      const value = args[i + 1]
      if (value === undefined || value === "") throw new UsageError("--out に、フォルダが無い")
      if (out !== null) throw new UsageError("--out が 2 つある")
      out = value
      i++
    } else if (arg.startsWith("--out=")) {
      const value = arg.slice("--out=".length)
      if (value === "") throw new UsageError("--out に、フォルダが無い")
      if (out !== null) throw new UsageError("--out が 2 つある")
      out = value
    } else if (arg.startsWith("-")) {
      throw new UsageError(`知らない引数: ${arg}`)
    } else {
      files.push(arg)
    }
  }
  if (files.length === 0) throw new UsageError("Scenes のファイルが無い")
  return { files, out: out ?? "." }
}

/**
 * CLI の本体。終わりの符号を返す（0: できた、1: 作れなかった、2: 引数の誤り）。
 * 出力のファイルの中身には、時刻、絶対パス、環境で変わる値を入れない（D-5）。
 */
export function run(argv: readonly string[], io: Io): number {
  const [command, ...rest] = argv
  if (command === "-h" || command === "--help" || command === "help") {
    io.stdout(USAGE)
    return 0
  }
  if (command !== "generate") {
    io.stderr(command === undefined ? USAGE : `知らないコマンド: ${command}\n\n${USAGE}`)
    return 2
  }
  if (rest.includes("-h") || rest.includes("--help")) {
    io.stdout(USAGE)
    return 0
  }

  let options: GenerateOptions
  try {
    options = parseGenerateArgs(rest)
  } catch (e) {
    if (e instanceof UsageError) {
      io.stderr(`誤り: ${e.message}\n\n${USAGE}`)
      return 2
    }
    throw e
  }
  return generate(options, io)
}

function generate(options: GenerateOptions, io: Io): number {
  const all: { file: string; usecase: UsecaseDef }[] = []
  let failed = false
  for (const file of options.files) {
    let result
    try {
      result = readScenesFile(file)
    } catch (e) {
      io.stderr(`誤り: ${file}: 読めない（${(e as NodeJS.ErrnoException).code ?? String(e)}）\n`)
      failed = true
      continue
    }
    for (const w of result.warnings) io.stderr(`警告: ${file}: ${w}\n`)
    if (result.usecases.length === 0) {
      io.stderr(`誤り: ${file}: Scenes の型（type XxxScenes = { basics: … }）が無い\n`)
      failed = true
    }
    for (const usecase of result.usecases) {
      const same = all.find((u) => u.usecase.name === usecase.name)
      if (same) {
        io.stderr(
          `誤り: ${file}: ユースケース ${usecase.name} が、${same.file} にもある（図の名前が重なる）\n`
        )
        failed = true
        continue
      }
      all.push({ file, usecase })
    }
  }
  if (failed) return 1

  mkdirSync(options.out, { recursive: true })
  for (const { file, usecase } of all) {
    const diagram = generateDiagram(usecase)
    for (const w of diagram.warnings) io.stderr(`警告: ${file}: ${usecase.typeName}: ${w}\n`)
    const path = join(options.out, diagram.fileName)
    writeFileSync(path, diagram.svg, "utf8")
    io.stdout(`作った: ${path}\n`)
  }
  return 0
}
