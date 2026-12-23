import { ALIAS_ROOTS, relativeImport } from "../importPath.js"
import type { InitBackend, InitLanguage } from "../init.js"

/**
 * `init` が置く土台のファイル（SPEC 8.10 節、specifications/init.md の 6 節、7 節）の文を作る所の、共通の部品。
 * 文の処理だけ（ファイルを読まない・書かない）。道は、どれも、プロダクトの根（設定のファイルのあるフォルダ）から見た、
 * `/` 区切りのもの
 */

/** 置くファイル 1 つ（道と、文） */
export interface InitFile {
  /** プロダクトの根から見た道（`/` 区切り） */
  readonly path: string
  readonly text: string
}

/** 土台の置き場のうち、設定で変わるもの（プロダクトの根から見た道） */
export interface InitBasePaths {
  /** 設定の `usecases` のフォルダ（`index.ts`、`directive.ts`、`requirements.generated.ts` を置く） */
  readonly usecases: string
  /** 設定の `code.frontendChoreographies`（表は、その親の `choreographies.generated.ts`） */
  readonly frontendChoreographies: string
  /** 設定の `code.backendChoreographies`（表は、その親の `choreographies.generated.ts`。Java なら使わない） */
  readonly backendChoreographies: string
  /** 振る舞いの試験の支えのファイル（設定の `code.tests.scenarioSupport`） */
  readonly scenarioSupport: string
}

/** 土台の文を作る材料 */
export interface InitBaseOptions {
  readonly language: InitLanguage
  readonly backend: InitBackend
  readonly paths: InitBasePaths
}

/** 言語で、文を選ぶ */
export const pick = (language: InitLanguage, ja: string, en: string): string =>
  language === "ja" ? ja : en

/** 別名の根の、既定の置き場（`ALIAS_ROOTS`。scaffold の雛形が読み込む先と同じ） */
const root = (alias: string): string => ALIAS_ROOTS[alias] ?? ""

/** 設定で変わらない、土台の置き場（別名の根の、既定の置き場の下） */
export const BASE_FILES = {
  actors: `${root("@domain")}/actors/index.ts`,
  scenarioDelegate: `${root("@shared")}/scenarioDelegate.ts`,
  sharedHandOver: `${root("@shared")}/handOverToBackend.ts`,
  endpoints: `${root("@shared")}/endpoints.ts`,
  context: `${root("@frontend-shared")}/choreographies/context.ts`,
  frontendHandOver: `${root("@frontend-shared")}/handOverToBackend.ts`,
  service: `${root("@frontend-shared")}/service.ts`,
  usecaseApi: `${root("@backend")}/usecaseApi.ts`,
  dependencies: `${root("@backend")}/dependencies.ts`
} as const

/** 置き場から、ユースケースの一覧などの道を作る */
export const usecasesFiles = (paths: InitBasePaths) => ({
  index: `${paths.usecases}/index.ts`,
  directive: `${paths.usecases}/directive.ts`,
  requirements: `${paths.usecases}/requirements.generated.ts`
})

/** choreography のフォルダの、表のファイル（親のフォルダの `choreographies.generated.ts`） */
export const choreographiesTable = (folder: string): string => {
  const slash = folder.lastIndexOf("/")
  return `${slash < 0 ? "." : folder.slice(0, slash)}/choreographies.generated.ts`
}

/** choreography のフォルダの名前（表のファイルから見た、直下のフォルダ） */
export const folderName = (folder: string): string => folder.slice(folder.lastIndexOf("/") + 1)

/** 読み込む先（拡張子を除く。`index.ts` は、フォルダで止める） */
const moduleOf = (path: string): string =>
  path.endsWith("/index.ts") ? path.slice(0, -"/index.ts".length) : path.replace(/\.ts$/, "")

/** from のファイルから、to のファイルを読み込む道（文字の式。`"../../domain/actors"`） */
export const from = (fromFile: string, toFile: string): string =>
  JSON.stringify(relativeImport(fromFile, moduleOf(toFile)))

/** 行の並びを、終わりに改行 1 つの文にする */
export const text = (lines: readonly string[]): string => `${lines.join("\n")}\n`
