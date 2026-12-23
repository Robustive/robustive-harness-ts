import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmdirSync,
  statSync,
  unlinkSync,
  writeFileSync
} from "node:fs"
import { dirname, join, relative, sep } from "node:path"
import { describeDifference } from "../../core/contract/diff.js"
import { javaNotImplementedMarks } from "../../core/contract/javaMarks.js"
import {
  declaredJavaClasses,
  declaredJavaInterfaces,
  type JavaInterfaceDecl
} from "../../core/contract/javaTokens.js"
import type { GeneratedFile, JavaLayout } from "../../core/contract/javaWrite.js"
import type { NotImplementedMark } from "../../core/scaffold.js"

/**
 * Java を書いた結果を、作業木と照らす・書く（SPEC 8.7 節。docs/specifications/scaffold-java.md の 5 節）。
 * 道は、どれも、設定のファイルのあるフォルダ（root）からの道。
 *
 * - 道具が持つ層: 生成のフォルダ（domainGenerated、implementationGenerated）の中身は、道具が作るものだけ。書くときは、上書きし、
 *   要らないファイルを消す。check では、違うもの、無いもの、余るものを言う。生成のフォルダの外は、消さない
 * - 手で書く層（骨組み）: 無いものだけを作る（あるものは、1 バイトも変えない）。check では、無いものを言う。余り（定義に無い
 *   ユースケースの `…Behavior.java`、`…BehaviorTest.java`）は、言うだけで、消さない
 * - 生成物と同じ名前の、手書きのファイル（domainMain、implementationMain の、同じ道）は、同じ名前のクラスが 2 つになり、コンパイルが落ちる。
 *   言うだけで、消さない
 */

/** フォルダの中の、全部のファイル（root からの道。区切りは /。道の順） */
function listFiles(root: string, directory: string): string[] {
  const absolute = join(root, directory)
  if (!existsSync(absolute)) return []
  const out: string[] = []
  const walk = (dir: string): void => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name)
      if (statSync(path).isDirectory()) walk(path)
      else out.push(relative(root, path).split(sep).join("/"))
    }
  }
  walk(absolute)
  return out.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
}

/** 振る舞いの置き場（`<base>/implementation/behaviors`）の、道 */
const behaviorsPath = (basePackage: string): string =>
  `${basePackage.split(".").join("/")}/implementation/behaviors`

/** 骨組みの余り: 手で書く所にある `<ドメイン>/<…>Behavior.java` と、試験の `<…>BehaviorTest.java` のうち、作るはずの無いもの */
function extraSkeletons(
  root: string,
  layout: JavaLayout,
  basePackage: string,
  expected: ReadonlySet<string>
): string[] {
  const behaviors = behaviorsPath(basePackage)
  const main = `${layout.implementationMain}/${behaviors}`
  const test = `${layout.implementationTest}/${behaviors}`
  const candidates = [
    ...listFiles(root, main).filter((path) =>
      /\/[^/]+\/[^/]+Behavior\.java$/.test(path.slice(main.length))
    ),
    ...listFiles(root, test).filter((path) =>
      /\/[^/]+\/[^/]+BehaviorTest\.java$/.test(path.slice(test.length))
    )
  ]
  return candidates.filter((path) => !expected.has(path))
}

/**
 * 生成物と同じ名前の手書きのファイル: 生成物と、同じ道（パッケージとクラスの名前）の、手で書く所のファイル（domain の生成物と
 * domainMain、implementation の生成物と implementationMain）
 */
function shadowedFiles(
  root: string,
  layout: JavaLayout,
  files: readonly GeneratedFile[]
): string[] {
  const pairs = [
    [layout.domainGenerated, layout.domainMain],
    [layout.implementationGenerated, layout.implementationMain]
  ] as const
  return pairs.flatMap(([generated, main]) => {
    const prefix = `${generated}/`
    return files
      .filter((file) => file.kind === "type" && file.path.startsWith(prefix))
      .map((file) => `${main}/${file.path.slice(prefix.length)}`)
      .filter((path) => existsSync(join(root, path)))
  })
}

/**
 * 手書きの `<base>.domain.models` のフォルダ（domainMain の下。じかのファイルだけ）の `.java` に宣言された interface（ファイルの
 * 頭のものと、クラスのじかの中のもの）。道具の作る証拠の permits に、手書きの子をつなぐために読む（SPEC 8.7.1 節）。
 * 並びは、ファイルの道の順、ファイルの中の順。フォルダが無ければ、空
 */
export function readHandwrittenModels(
  root: string,
  layout: JavaLayout,
  basePackage: string
): JavaInterfaceDecl[] {
  const models = `${layout.domainMain}/${basePackage.split(".").join("/")}/domain/models`
  return listFiles(root, models)
    .filter((path) => path.endsWith(".java") && !path.slice(models.length + 1).includes("/"))
    .flatMap((path) => declaredJavaInterfaces(readFileSync(join(root, path), "utf8")))
}

/** もうある骨組みに、足りないクラス（requiredClasses のうち、ファイルの中で宣言していないもの） */
function missingClasses(
  root: string,
  file: GeneratedFile
): { readonly name: string; readonly shell: readonly string[] }[] {
  const required = file.requiredClasses ?? []
  if (required.length === 0) return []
  const declared = declaredJavaClasses(readFileSync(join(root, file.path), "utf8"))
  return required.filter((r) => !declared.has(r.name))
}

/** もうある骨組みの、足りないクラス（道と、足りないもの。証拠の型の実装。SPEC 8.7.1 節） */
export interface IncompleteSkeleton {
  readonly path: string
  readonly missing: readonly { readonly name: string; readonly shell: readonly string[] }[]
}

export interface JavaReport {
  /** 道具が持つ層が、作り直したものと違う（無いものを含む） */
  readonly outdated: readonly { readonly path: string; readonly detail: readonly string[] }[]
  /** 生成のフォルダにある、道具が作らないファイル */
  readonly stale: readonly string[]
  /** 無い骨組み */
  readonly missingSkeletons: readonly string[]
  /** 余りの骨組み（消さない） */
  readonly extraSkeletons: readonly string[]
  /** 生成物と同じ名前の、手書きのファイル（消さない） */
  readonly shadowed: readonly string[]
}

export const isClean = (report: JavaReport): boolean =>
  report.outdated.length === 0 &&
  report.stale.length === 0 &&
  report.missingSkeletons.length === 0 &&
  report.extraSkeletons.length === 0 &&
  report.shadowed.length === 0

/** 作業木を変えずに、照らす（check） */
export function checkJavaFiles(
  root: string,
  layout: JavaLayout,
  basePackage: string,
  files: readonly GeneratedFile[]
): JavaReport {
  const outdated: { path: string; detail: string[] }[] = []
  const stale: string[] = []
  const missingSkeletons: string[] = []
  const expected = new Set(files.map((file) => file.path))
  for (const file of files) {
    const absolute = join(root, file.path)
    if (file.kind === "skeleton") {
      if (!existsSync(absolute)) missingSkeletons.push(file.path)
      continue
    }
    if (!existsSync(absolute)) {
      outdated.push({ path: file.path, detail: ["missing"] })
      continue
    }
    const current = readFileSync(absolute, "utf8")
    if (current !== file.content) {
      outdated.push({ path: file.path, detail: describeDifference(current, file.content, 5) })
    }
  }
  for (const directory of [layout.domainGenerated, layout.implementationGenerated]) {
    for (const path of listFiles(root, directory)) if (!expected.has(path)) stale.push(path)
  }
  return {
    outdated,
    stale,
    missingSkeletons,
    extraSkeletons: extraSkeletons(root, layout, basePackage, expected),
    shadowed: shadowedFiles(root, layout, files)
  }
}

export interface ApplyResult {
  /** 書いた生成物（中身が変わったものだけ） */
  readonly written: readonly string[]
  /** 消した、生成のフォルダの中の要らないファイル */
  readonly removed: readonly string[]
  /** 作った骨組み */
  readonly created: readonly string[]
  /** 余りの骨組み（消さない） */
  readonly extraSkeletons: readonly string[]
  /** 生成物と同じ名前の、手書きのファイル（消さない） */
  readonly shadowed: readonly string[]
  /** もうあった骨組みの、足りないクラス（言うだけ。書き換えない） */
  readonly incomplete: readonly IncompleteSkeleton[]
}

/** 空になったフォルダを、根（base）まで、上へ消す */
function removeEmptyDirs(root: string, base: string, path: string): void {
  let dir = dirname(join(root, path))
  const stop = join(root, base)
  while (dir.startsWith(stop) && dir !== stop && readdirSync(dir).length === 0) {
    rmdirSync(dir)
    dir = dirname(dir)
  }
}

/** 作業木に書く（scaffold） */
export function applyJavaFiles(
  root: string,
  layout: JavaLayout,
  basePackage: string,
  files: readonly GeneratedFile[]
): ApplyResult {
  const written: string[] = []
  const removed: string[] = []
  const created: string[] = []
  const incomplete: IncompleteSkeleton[] = []
  const expected = new Set(files.map((file) => file.path))
  for (const file of files) {
    const absolute = join(root, file.path)
    const exists = existsSync(absolute)
    if (file.kind === "skeleton") {
      if (exists) {
        const missing = missingClasses(root, file)
        if (missing.length > 0) incomplete.push({ path: file.path, missing })
        continue
      }
      mkdirSync(dirname(absolute), { recursive: true })
      writeFileSync(absolute, file.content)
      created.push(file.path)
      continue
    }
    if (exists && readFileSync(absolute, "utf8") === file.content) continue
    mkdirSync(dirname(absolute), { recursive: true })
    writeFileSync(absolute, file.content)
    written.push(file.path)
  }
  for (const directory of [layout.domainGenerated, layout.implementationGenerated]) {
    for (const path of listFiles(root, directory)) {
      if (expected.has(path)) continue
      unlinkSync(join(root, path))
      removeEmptyDirs(root, directory, path)
      removed.push(path)
    }
  }
  return {
    written,
    removed,
    created,
    extraSkeletons: extraSkeletons(root, layout, basePackage, expected),
    shadowed: shadowedFiles(root, layout, files),
    incomplete
  }
}

/**
 * Java の手で書く所（implementationMain）の、全部の `.java` の「まだ書いていない」の印（SPEC 8.7 節）。dir は、流したフォルダから
 * 見た道（印のファイルの道も、そこから見たものになる）。並びは、ファイルの道の順、行の順。フォルダが無ければ、空
 */
export function readJavaMarks(dir: string): NotImplementedMark[] {
  return listFiles(dir, ".")
    .filter((path) => path.endsWith(".java"))
    .flatMap((path) => {
      const file = join(dir, path)
      return javaNotImplementedMarks(file, readFileSync(file, "utf8"))
    })
}
