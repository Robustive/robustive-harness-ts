import { ALIAS_ROOTS, relativeImport } from "../importPath.js"
import type { InitBackend, InitLanguage } from "../init.js"
import type { SignInPairs } from "../sceneName.js"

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

/**
 * プロジェクトを分けた形（`init --projects`。projects.md の 13 節）の、根の道（設定のファイルのあるフォルダから見た、`/` 区切り）。
 * 設定で変わらない土台の置き場（BASE_FILES）の頭に足す。ドメインの側（アクター）は約束の根、ほかはフロントの根
 */
export interface InitBaseRoots {
  readonly contract: string
  readonly frontend: string
}

/** 土台の文を作る材料 */
export interface InitBaseOptions {
  readonly language: InitLanguage
  readonly backend: InitBackend
  readonly paths: InitBasePaths
  /** プロジェクトを分けた形の根。省けば、1 つのフォルダの形（今までどおり） */
  readonly roots?: InitBaseRoots
  /**
   * サインインしていない人の種別 → サインインしたあとの種別（設定の `subjects.actors` の `signsInAs`。既定の対を含む。
   * specifications/authorizations.md の 7 節）。`signIn.generated.ts` の中身。省けば、空（サインインしていない人は、いない）
   */
  readonly signIn?: SignInPairs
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
  /** フロントの届け口（バックエンドが Java のときだけ置く。java-usecase-api.md の 9 節） */
  httpBackendPort: `${root("@frontend-shared")}/httpBackendPort.ts`,
  usecaseApi: `${root("@backend")}/usecaseApi.ts`,
  dependencies: `${root("@backend")}/dependencies.ts`
} as const

/**
 * 設定で変わらない土台の置き場（BASE_FILES）。プロジェクトを分けた形なら、アクターは約束の根、ほかはフロントの根の頭を足す
 */
export function baseFilesOf(o: InitBaseOptions): {
  readonly [K in keyof typeof BASE_FILES]: string
} {
  const roots = o.roots
  if (roots === undefined) return BASE_FILES
  const under = (root: string, p: string): string => (root === "." ? p : `${root}/${p}`)
  const entries = Object.entries(BASE_FILES).map(([k, p]) => [
    k,
    under(k === "actors" ? roots.contract : roots.frontend, p)
  ])
  return Object.fromEntries(entries) as { readonly [K in keyof typeof BASE_FILES]: string }
}

/** 置き場から、ユースケースの一覧などの道を作る */
export const usecasesFiles = (paths: InitBasePaths) => ({
  index: `${paths.usecases}/index.ts`,
  directive: `${paths.usecases}/directive.ts`,
  requirements: `${paths.usecases}/requirements.generated.ts`,
  /** サインインの対の表（specifications/authorizations.md の 7.3 節） */
  signIn: `${paths.usecases}/signIn.generated.ts`,
  /** 約束の根の、入口の表の形を確かめる型（projects.md の 7 節。プロジェクトを分けた形だけ） */
  endpoints: `${paths.usecases}/endpoints.ts`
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
