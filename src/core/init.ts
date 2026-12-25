/**
 * `init`（robustive 駆動開発を始める。SPEC 8.10 節、specifications/init.md）の、純粋な所: package.json の文の書き換え、
 * tsconfig と設定のファイルの文、CLAUDE.md の節の組み立てと差し込み、パッケージマネージャの見分け、言う文。
 * ファイルは読まない・書かない
 */

import { packageNameProblem } from "./contract/names.js"
import { compareStrings } from "./model.js"
import { COMMAND_NAME, RULES_FILE, RULES_FILE_DEFINITIONS } from "./rules.js"
import { scaffoldFileLine, scaffoldLabel, type ScaffoldStyle } from "./scaffold.js"

/** Robustive-ts のパッケージの名前 */
export const ROBUSTIVE_TS_PACKAGE = "@robustive/robustive-ts"

/** 道具が確かめている、Robustive-ts の版の範囲（init.md の 3 節。ここ 1 か所だけで持つ） */
export const ROBUSTIVE_TS_RANGE = "^1.5.0"

/** 足す TypeScript の版の範囲（init.md の 3 節） */
export const TYPESCRIPT_RANGE = "^5.9.0"

/**
 * 足す vitest の版の範囲（init.md の 3 節。ここ 1 か所だけで持つ）。道具の作る振る舞いの試験を、このリポジトリは vitest 5.1
 * で流しているので、それに合わせる
 */
export const VITEST_RANGE = "^5.1.0"

/** `npm init` が置く `scripts.test`（これなら、置き換える） */
export const NPM_TEST_PLACEHOLDER = 'echo "Error: no test specified" && exit 1'

/** init が置く `scripts.test`（見本を置かない init の直後は、試験が 1 つも無い。そこで落とさない。init.md の 3 節） */
export const TEST_SCRIPT = "vitest run --passWithNoTests"

/** init が作るユースケースの定義のフォルダ（init.md の 5 節、6 節） */
export const INIT_USECASES = "src/domain/usecases"
/** リポジトリの実装（DB を読む・書くコード）の置き場（SPEC 8.10 節。init は、フォルダを作らない） */
export const INIT_DEPENDENCIES = "src/dependencies"

/** バックエンドの言語 */
export type InitBackend = "typescript" | "java"

/** 言語（SPEC 8.10 節。設定の language） */
export type InitLanguage = "ja" | "en"

/** 足した依存（名前と版の範囲） */
export interface AddedDependency {
  readonly name: string
  readonly range: string
}

/** package.json の書き換えの結果。読めなければ error（書かずに 2） */
export type PackageJsonEdit =
  | {
      readonly kind: "ok"
      readonly text: string | null
      readonly added: readonly AddedDependency[]
      /** `scripts.test` を `vitest run --passWithNoTests` にしたか */
      readonly testScript: boolean
    }
  | { readonly kind: "error"; readonly message: string }

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v)

/** 頭の字下げ（`{` の次の、空白で始まる行の、頭の空白）。分からなければ、空白 2 つ */
function indentOf(text: string): string {
  const m = /\n([ \t]+)\S/.exec(text)
  return m?.[1] ?? "  "
}

/**
 * package.json に、要る依存を足す（init.md の 3 節の 1）。`dependencies` にも `devDependencies` にも無いときだけ足す。
 * もうあれば、版を含めて触らない。足したら、足した欄の鍵を名前の順に並べ直し、ファイル全体を、元の字下げと、終わりの改行 1 つで
 * 書く（text）。`scripts.test` が無いか、`npm init` の置き物なら、`vitest run --passWithNoTests` にする（置き物は、その場で置き換え、無ければ
 * 足して、鍵を名前の順に並べ直す。`scripts` が無ければ作る）。足すものが無ければ text は null（書かない）
 */
export function addDependencies(
  text: string,
  /** `scripts.test` を置くか（プロジェクトを分けた形の親には、置かない。projects.md の 13.2 節） */
  setTestScript = true
): PackageJsonEdit {
  let json: unknown
  try {
    json = JSON.parse(text)
  } catch {
    return { kind: "error", message: "package.json is not valid JSON" }
  }
  if (!isObject(json)) return { kind: "error", message: "package.json is not a JSON object" }
  for (const field of ["dependencies", "devDependencies", "scripts"] as const) {
    if (json[field] !== undefined && !isObject(json[field])) {
      return { kind: "error", message: `package.json: ${field} is not an object` }
    }
  }
  // scripts.test（依存より先に見る。scripts を作るときは、依存の欄より前に置く）
  let testScript = false
  const scripts = json.scripts
  if (!setTestScript) {
    // 置かない
  } else if (!isObject(scripts)) {
    json.scripts = { test: TEST_SCRIPT }
    testScript = true
  } else if (!("test" in scripts)) {
    const next: Record<string, unknown> = { ...scripts, test: TEST_SCRIPT }
    json.scripts = Object.fromEntries(
      Object.keys(next)
        .sort(compareStrings)
        .map((k) => [k, next[k]])
    )
    testScript = true
  } else if (scripts.test === NPM_TEST_PLACEHOLDER) {
    scripts.test = TEST_SCRIPT
    testScript = true
  }
  const has = (name: string): boolean =>
    [json.dependencies, json.devDependencies].some((d) => isObject(d) && name in d)
  const wanted: readonly (AddedDependency & { field: "dependencies" | "devDependencies" })[] = [
    { field: "dependencies", name: ROBUSTIVE_TS_PACKAGE, range: ROBUSTIVE_TS_RANGE },
    { field: "devDependencies", name: "typescript", range: TYPESCRIPT_RANGE },
    { field: "devDependencies", name: "vitest", range: VITEST_RANGE }
  ]
  const added: AddedDependency[] = []
  for (const w of wanted) {
    if (has(w.name)) continue
    const current = json[w.field]
    const next: Record<string, unknown> = {
      ...(isObject(current) ? current : {}),
      [w.name]: w.range
    }
    json[w.field] = Object.fromEntries(
      Object.keys(next)
        .sort(compareStrings)
        .map((k) => [k, next[k]])
    )
    added.push({ name: w.name, range: w.range })
  }
  if (added.length === 0 && !testScript) return { kind: "ok", text: null, added, testScript }
  return {
    kind: "ok",
    text: `${JSON.stringify(json, null, indentOf(text))}\n`,
    added,
    testScript
  }
}

/** init が作る tsconfig.json（init.md の 4 節） */
export const INIT_TSCONFIG = `{
  "compilerOptions": {
    "target": "ES2022",
    "lib": ["ES2022", "DOM"],
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "strict": true,
    "noEmit": true,
    "skipLibCheck": true
  },
  "include": ["src", "robustive.config.ts"]
}
`

/** アクターの図の名前（init.md の 5 節。言語ごと） */
export const INIT_ACTOR_NAMES: Readonly<
  Record<InitLanguage, { readonly nobody: string; readonly authenticatedUser: string }>
> = {
  ja: { nobody: "ゲスト", authenticatedUser: "ユーザ" },
  en: { nobody: "Guest", authenticatedUser: "User" }
}

/**
 * init が作る設定の、アクターの表の行（init.md の 5 節）。だれでもない人は、物の形で、サインインするとサインインした人になる、と
 * 書く（specifications/authorizations.md の 7.1 節）。サインインした人は、文字のまま
 */
function initSubjectsLine(language: InitLanguage): string {
  const names = INIT_ACTOR_NAMES[language]
  const q = (v: string): string => JSON.stringify(v)
  return `  subjects: { actors: { nobody: { name: ${q(names.nobody)}, signsInAs: ${q("authenticatedUser")} }, authenticatedUser: ${q(names.authenticatedUser)} } },`
}

/**
 * init が作る robustive.config.ts（init.md の 5 節）。architecture と subjects は、いつも書く。言語が en なら
 * `language: "en"` を頭に足し、アクターの名前を英語にする。Java なら、code と rules.paths.java を足す。rules.paths には、
 * 実装の規約の `typescript`（`src/implementation` と、画面の `src/presentation` の `.ts`、どこにあっても `.tsx` と `.vue`）と、
 * ドメインの規約の `definitions`（ドメインの層 `src/domain` と、リポジトリの実装 `src/dependencies` の下）を、いつも書く。
 * 触る層ごとに、1 つの規約だけが読まれる
 */
export function initConfigText(
  backend: InitBackend,
  basePackage: string | null,
  language: InitLanguage = "ja"
): string {
  const lines = [
    `import { defineConfig } from "@robustive/robustive-harness-ts"`,
    "",
    "export default defineConfig({",
    ...(language === "en" ? [`  language: "en",`] : []),
    `  usecases: "${INIT_USECASES}",`,
    `  source: ["src"],`,
    `  project: "tsconfig.json",`,
    `  out: "diagrams",`,
    `  architecture: "client-server",`,
    initSubjectsLine(language)
  ]
  if (backend === "java") {
    lines.push(
      `  code: { backend: "java", java: { basePackage: ${JSON.stringify(basePackage ?? "")} } },`
    )
  }
  lines.push(
    `  rules: {`,
    `    paths: {`,
    `      typescript: [`,
    `        "src/implementation/**/*.ts",`,
    `        "src/presentation/**/*.ts",`,
    `        "src/**/*.tsx",`,
    `        "src/**/*.vue"`,
    `      ],`,
    ...(backend === "java" ? [`      java: ["java/**/*.java"],`] : []),
    `      definitions: ["src/domain/**/*.ts", "${INIT_DEPENDENCIES}/**/*.ts"]`,
    `    }`,
    `  }`
  )
  lines.push("})", "")
  return lines.join("\n")
}

/** プロジェクトを分けた形（`init --projects`。projects.md の 13 節）の、フォルダの名前の既定 */
export const INIT_PROJECT_NAMES = {
  frontend: "frontend",
  backend: "backend",
  contract: "usecase-contract"
} as const

/** フロントが 2 つ以上のときの、フロントの名前の形（設定の environment の名前と同じ決まり。projects.md の 8 節） */
const FRONTEND_NAME = /^[a-z][a-z0-9-]*$/

/**
 * プロジェクトのフォルダの名前の問題（projects.md の 13.1 節）。親の直下のフォルダの名前 1 つ（空、`/`、`\`、`.`、`..` は、だめ）。
 * 良ければ undefined
 */
export function projectNameProblem(name: string): string | undefined {
  if (name === "") return "is empty"
  if (name.includes("/") || name.includes("\\")) return "has / or \\ (give one folder name)"
  if (name === "." || name === "..") return "is not a folder under this folder"
  return undefined
}

/**
 * プロジェクトのフォルダの名前の並び（フロント、バックエンド、約束）の問題（projects.md の 13.1 節、8 節）。同じ名前の重なり。
 * フロントが 2 つ以上なら、フロントの名前の形（小文字の英字で始まり、小文字の英字、数字、`-`）。良ければ undefined
 */
export function projectNamesProblem(names: {
  readonly frontends: readonly string[]
  readonly backend: string
  readonly contract: string
}): string | undefined {
  const all = [...names.frontends, names.backend, names.contract]
  const seen = new Set<string>()
  for (const name of all) {
    if (seen.has(name))
      return `the folder name ${name} is given twice (each project needs its own folder)`
    seen.add(name)
  }
  if (names.frontends.length >= 2) {
    const bad = names.frontends.find((f) => !FRONTEND_NAME.test(f))
    if (bad !== undefined) {
      return `the frontend name ${bad} does not match the form of a frontend name with two or more frontends (starts with a lowercase letter; only lowercase letters, digits and -)`
    }
  }
  return undefined
}

/** プロジェクトを分けた形の、設定のファイルを作る材料（projects.md の 13.3 節） */
export interface InitProjectsConfig {
  readonly language: InitLanguage
  readonly basePackage: string
  /** フロントのフォルダの名前（1 つ以上。書いた順） */
  readonly frontends: readonly string[]
  readonly backend: string
  readonly contract: string
}

/**
 * プロジェクトを分けた形の robustive.config.ts（projects.md の 13.3 節）。道（usecases、source、project、out、rules.paths）は
 * 書かない（既定に任せる）。言語が en なら `language: "en"` を頭に足し、アクターの名前を英語にする。フロントが 2 つ以上なら、
 * 根 → 種別の並びの物で、どのフロントにも、土台のアクターの種別の全部を並べる
 */
export function initProjectsConfigText(c: InitProjectsConfig): string {
  const q = (v: string): string => JSON.stringify(v)
  const kinds = `[${q("nobody")}, ${q("authenticatedUser")}]`
  const projects =
    c.frontends.length >= 2
      ? [
          `  projects: {`,
          `    frontend: {`,
          ...c.frontends.map(
            (f, i) => `      ${q(f)}: ${kinds}${i < c.frontends.length - 1 ? "," : ""}`
          ),
          `    },`,
          `    backend: ${q(c.backend)},`,
          `    contract: ${q(c.contract)}`,
          `  },`
        ]
      : [
          `  projects: { frontend: ${q(c.frontends[0] ?? INIT_PROJECT_NAMES.frontend)}, backend: ${q(c.backend)}, contract: ${q(c.contract)} },`
        ]
  return [
    `import { defineConfig } from "@robustive/robustive-harness-ts"`,
    "",
    "export default defineConfig({",
    ...(c.language === "en" ? [`  language: "en",`] : []),
    ...projects,
    `  architecture: "client-server",`,
    initSubjectsLine(c.language),
    `  code: { backend: "java", java: { basePackage: ${q(c.basePackage)} } },`,
    `  rules: {}`,
    "})",
    ""
  ].join("\n")
}

/**
 * プロジェクトを分けた形の、フロントの根の tsconfig.json（projects.md の 13.2 節）。init.md の 4 節のものと同じ設定で、
 * include に、自分の `src` と、隣の約束の根の `src`（contractSrc。フロントの根から見た道）
 */
export const initFrontendTsconfig = (contractSrc: string): string =>
  INIT_TSCONFIG.replace(
    `"include": ["src", "robustive.config.ts"]`,
    `"include": ["src", ${JSON.stringify(contractSrc)}]`
  )

/** `--base-package` と、訊いた答えの問題（Java のパッケージの名前。設定の code.java.basePackage と同じ見方） */
export const basePackageProblem = (name: string): string | undefined => packageNameProblem(name)

/** パッケージマネージャ（init.md の 9 節。言う文のためだけ） */
export type PackageManager = "npm" | "yarn" | "pnpm"

/**
 * パッケージマネージャを見分ける（init.md の 9 節）。package.json の `packageManager`（`yarn@…`、`pnpm@…`、`npm@…`）。
 * 無ければ（か、ほかの名前なら）、ロックのファイル（yarn.lock → yarn、pnpm-lock.yaml → pnpm、package-lock.json → npm の順に見る）。
 * どれも無ければ npm
 */
export function packageManagerOf(
  packageManagerField: unknown,
  locks: { readonly yarn: boolean; readonly pnpm: boolean; readonly npm: boolean }
): PackageManager {
  if (typeof packageManagerField === "string") {
    for (const pm of ["yarn", "pnpm", "npm"] as const) {
      if (packageManagerField.startsWith(`${pm}@`)) return pm
    }
  }
  if (locks.yarn) return "yarn"
  if (locks.pnpm) return "pnpm"
  return "npm"
}

/** 道具の命令を流す形（`yarn robustive`、`npx robustive`、`pnpm robustive`） */
export function toolCommandOf(pm: PackageManager): string {
  return pm === "npm" ? `npx ${COMMAND_NAME}` : `${pm} ${COMMAND_NAME}`
}

/** 依存を入れる命令 */
export const installCommandOf = (pm: PackageManager): string => `${pm} install`

/** CLAUDE.md の節の始めの印（init.md の 8 節） */
export const CLAUDE_BEGIN = "<!-- robustive:begin -->"
/** CLAUDE.md の節の終わりの印 */
export const CLAUDE_END = "<!-- robustive:end -->"
/** CLAUDE.md のファイルの名前 */
export const CLAUDE_FILE = "CLAUDE.md"

/** 印が壊れているときの誤り（init.md の 8 節） */
export const CLAUDE_BROKEN_MESSAGE = `${CLAUDE_FILE}: the robustive markers are broken (expected one "${CLAUDE_BEGIN}" followed by one "${CLAUDE_END}")`

/** Java のときの、道具が持つ層と中立の形（触らないファイルとフォルダの形に出す） */
export interface ClaudeSectionJava {
  readonly contract: string
  readonly domainGenerated: string
  readonly implementationGenerated: string
  readonly implementationMain: string
  /** Usecase API の置き場（`<implementationMain>/<basePackage>/implementation/backend`。init が置く）。無ければ null（行を出さない） */
  readonly usecaseApi: string | null
  /** Gradle を流すフォルダ（Java の根）。分からなければ（か、Usecase API が無ければ）null（案内を出さない） */
  readonly buildRoot: string | null
}

/** CLAUDE.md の節の材料（設定から作る。道は、CLAUDE.md のあるフォルダ（設定のファイルのあるフォルダ）から見たもの） */
export interface ClaudeSectionInput {
  /** 言語（設定の language。無ければ ja） */
  readonly language?: InitLanguage
  /** 道具の命令を流す形（toolCommandOf） */
  readonly command: string
  /** ユースケースの定義（設定の usecases。フォルダなら 1 つ、ファイルの並びなら、その全部） */
  readonly usecases: readonly string[]
  /** 図のフォルダ（設定の out） */
  readonly out: string
  readonly behaviors: string
  readonly frontendChoreographies: string
  /** バックエンドの choreography。Java なら null */
  readonly backendChoreographies: string | null
  /** バックエンドが Java のときの置き場。TypeScript なら null */
  readonly java: ClaudeSectionJava | null
  /**
   * 土台の置き場（init.md の 6 節）: アクター、入口の型。そのファイルが無ければ null（行を出さない。有り無しは、読む所が見る）
   */
  readonly actors: string | null
  readonly endpoints: string | null
  /**
   * フロントの届け口（`frontend-shared/httpBackendPort.ts`。バックエンドが Java のとき、init が置く。java-usecase-api.md の
   * 9 節）。そのファイルが無ければ null（行を出さない）
   */
  readonly httpBackendPort: string | null
  /**
   * バックエンドの口と、振る舞いの試験の支え（バックエンドが TypeScript のときだけ。Java なら null）。口は、設定の
   * code.backendApi か、既定のファイルがあるときの、その道。試験の支えは、ファイルがあるときだけ
   */
  readonly usecaseApi: string | null
  /** 要求から、アクターを決める所（設定の code.actorResolver。書かなければ、か、Java なら null） */
  readonly actorResolver: string | null
  readonly scenarioSupport: string | null
  /** リポジトリの実装の置き場（バックエンドが TypeScript のときだけ。Java なら null） */
  readonly repositories: string | null
  /** 規約の写しのファイル（言語の順） */
  readonly rules: readonly string[]
  /** スキルのフォルダ（init と rules sync が置く。SPEC 8.10 節） */
  readonly skill: string
}

const code = (s: string): string => `\`${s}\``

/** CLAUDE.md の節の文（言語ごと。中身の項目は、どちらも同じ） */
interface ClaudeWords {
  readonly generated: (init: string, sync: string) => string
  readonly heading: string
  readonly intro: (check: string) => string
  readonly language: string
  readonly commands: string
  readonly whenWhat: string
  readonly scaffold: string
  readonly check: string
  readonly visualize: string
  readonly update: string
  readonly rulesSync: string
  readonly untouchable: string
  readonly diagrams: (files: string, move: string) => string
  readonly rulesCopies: (list: string) => string
  readonly skill: (dir: string) => string
  readonly java: (generated: string, contract: string) => string
  readonly thisSection: string
  readonly layout: string
  readonly whatWhere: string
  readonly usecases: string
  readonly behavior: string
  readonly frontend: string
  readonly backend: string
  readonly javaMain: string
  readonly javaUsecaseApi: string
  readonly javaBuild: (root: string, build: string, run: string, dependencies: string) => string
  readonly actors: string
  readonly endpoints: string
  readonly httpBackendPort: string
  readonly usecaseApi: string
  readonly actorResolver: string
  readonly scenarioSupport: string
  readonly repositories: string
  readonly diagramsFolder: string
  readonly howTo: string
  readonly skillGuide: (dir: string) => string
  readonly rulesGuide: (
    domain: string,
    implementation: string,
    repositories: string | null
  ) => string
  readonly screenSide: (implementation: string) => string
  readonly separator: string
}

const CLAUDE_WORDS: Readonly<Record<InitLanguage, ClaudeWords>> = {
  ja: {
    generated: (init, sync) =>
      `<!-- この節は、${init} と ${sync} が作る（生成物）。手で直さない。印の外は、自由に書いてよい -->`,
    heading: "## robustive 駆動開発",
    intro: (check) =>
      "このプロダクトは、robustive 駆動開発で作る。ユースケースの定義（Robustive-ts の Scenes）が正。定義から、コードの雛形とロバストネス図を作り、" +
      `${check} で、定義とコードが合っているかを確かめる。`,
    language: "シーンの名前と、コードの注釈は、日本語で書く。",
    commands: "### 流す命令",
    whenWhat: "| いつ | 命令 |",
    scaffold: "定義を足した・変えたとき",
    check: "書き終えたとき",
    visualize: "図の無いユースケースの図を作るとき",
    update: "図を作り直すとき",
    rulesSync: "robustive-harness-ts を上げたとき",
    untouchable: "### 触らないファイル（道具が作る）",
    diagrams: (files, move) => `図のファイル（${files}）の中身。位置は、${move} などで直す`,
    rulesCopies: (list) => `規約の写し（${list}）`,
    skill: (dir) => `スキル（${dir}）`,
    java: (generated, contract) =>
      `Java の生成物のフォルダ（${generated}）と、中立の形（${contract}）`,
    thisSection: "この節（印の間）",
    layout: "### フォルダの形",
    whatWhere: "| 置くもの | 置き場 |",
    usecases: "ユースケースの定義",
    behavior: "behavior",
    frontend: "フロントの choreography",
    backend: "バックエンドの choreography",
    javaMain: "バックエンドの振る舞い（Java。手で書く）",
    javaUsecaseApi: "バックエンドの Usecase API（Java。HTTP の入口と、依存の組み立て）",
    javaBuild: (root, build, run, dependencies) =>
      `Java のビルドと試験は、${root} で ${build}（起動は ${run}）。ユースケースを足したら、${dependencies} に、その \`Deps\` を書き足す（足りなければ、Java のコンパイルが止める）。`,
    actors: "アクター",
    endpoints: "入口（バックエンドが外から受けるシーン）の型",
    httpBackendPort:
      "フロントの届け口（HTTP で、バックエンドの Usecase API へ。init が置いた。プロダクトのもの）",
    usecaseApi: "バックエンドの口",
    actorResolver: "要求から、アクターを決める所",
    scenarioSupport: "振る舞いの試験の支え",
    repositories: "リポジトリの実装（DB を読む・書くコード）",
    diagramsFolder: "図",
    howTo: "### 書き方と手順",
    skillGuide: (dir) =>
      `作業の手順（何を、どの順で行い、何を確かめるか）は、スキル（${dir}）にある。作業を始めるときに呼ぶ。`,
    rulesGuide: (domain, implementation, repositories) =>
      `書き方の決まりは、規約の写しにある。合うファイルを触るときに読まれる: ドメイン（\`src/domain\`）${repositories === null ? "" : `と、リポジトリの実装（${repositories}）`}の規約は ${domain}、実装の規約は ${implementation}。`,
    screenSide: (implementation) =>
      `画面の側の \`.ts\`（\`src/main.ts\`、ルーターなど。どの規約の \`paths\` にも当たらない）で、ユースケースを始める・画面を移るコードを書くときは、実装の規約の写し（${implementation}）を読む。`,
    separator: "、"
  },
  en: {
    generated: (init, sync) =>
      `<!-- This section is generated by ${init} and ${sync}. Do not edit it by hand. Outside the markers, write freely -->`,
    heading: "## Robustive-driven development",
    intro: (check) =>
      "This product is built with robustive-driven development. The use case definitions (Robustive-ts Scenes) are the source of truth. Code skeletons and robustness diagrams are generated from the definitions, and " +
      `${check} confirms that the definitions and the code agree.`,
    language: "Write scene names and code comments in English.",
    commands: "### Commands to run",
    whenWhat: "| When | Command |",
    scaffold: "After adding or changing a definition",
    check: "When you have finished writing",
    visualize: "To create diagrams for use cases that have none",
    update: "To regenerate diagrams",
    rulesSync: "After upgrading robustive-harness-ts",
    untouchable: "### Files not to edit (the tool writes them)",
    diagrams: (files, move) =>
      `The contents of the diagram files (${files}). Fix positions with ${move} and the like`,
    rulesCopies: (list) => `The rules copies (${list})`,
    skill: (dir) => `The skill (${dir})`,
    java: (generated, contract) =>
      `The Java generated folders (${generated}) and the neutral contract (${contract})`,
    thisSection: "This section (between the markers)",
    layout: "### Folder layout",
    whatWhere: "| What | Where |",
    usecases: "Use case definitions",
    behavior: "behavior",
    frontend: "Frontend choreography",
    backend: "Backend choreography",
    javaMain: "Backend behavior (Java, written by hand)",
    javaUsecaseApi: "Backend Usecase API (Java; the HTTP entry and the dependency wiring)",
    javaBuild: (root, build, run, dependencies) =>
      `Build and test the Java code with ${build} in ${root} (start it with ${run}). When a use case is added, add its \`Deps\` to ${dependencies} (the Java compiler stops until you do).`,
    actors: "Actors",
    endpoints: "Endpoint types (the scenes the backend accepts from outside)",
    httpBackendPort:
      "Frontend delivery port (HTTP, to the backend Usecase API; placed by init, owned by the product)",
    usecaseApi: "Backend API",
    actorResolver: "Actor resolver",
    scenarioSupport: "Behavior test support",
    repositories: "Repository implementations (the code that reads and writes the DB)",
    diagramsFolder: "Diagrams",
    howTo: "### How to write, and the procedures",
    skillGuide: (dir) =>
      `The procedures for the work (what to do, in which order, and what to confirm) are in the skill (${dir}). Invoke it when you start working.`,
    rulesGuide: (domain, implementation, repositories) =>
      `The writing rules are in the rules copies, read when you touch a matching file: the rules for the domain (\`src/domain\`)${repositories === null ? "" : ` and the repository implementations (${repositories})`} are ${domain}, and the implementation rules are ${implementation}.`,
    screenSide: (implementation) =>
      `When you write code that starts a use case or moves between screens in a screen-side \`.ts\` file (\`src/main.ts\`, the router and the like; no rules \`paths\` match it), read the implementation rules copy (${implementation}).`,
    separator: ", "
  }
}

/**
 * CLAUDE.md の節（印を含む。終わりの改行は含まない）。中身は、init.md の 8 節の項目に沿った、短い文（設定の language で、
 * 日本語か英語。項目は、どちらも同じ）。時刻は入れない
 */
export function claudeSection(input: ClaudeSectionInput): string {
  const w = CLAUDE_WORDS[input.language ?? "ja"]
  const run = (args: string): string => code(`${input.command} ${args}`)
  const rulesList = input.rules.map(code).join(w.separator)
  // 規約の写しを、役目で分ける: ドメイン（src/domain）の規約と、実装の規約（TypeScript と、Java のときは Java）
  const isDomain = (r: string): boolean => r.endsWith(RULES_FILE_DEFINITIONS)
  const domainRules = input.rules.filter(isDomain).map(code).join(w.separator)
  const implementationRules = input.rules
    .filter((r) => !isDomain(r))
    .map(code)
    .join(w.separator)
  const typescriptRules = input.rules
    .filter((r) => r.endsWith(RULES_FILE))
    .map(code)
    .join(w.separator)
  const lines: string[] = [
    CLAUDE_BEGIN,
    w.generated(code(`${COMMAND_NAME} init`), code(`${COMMAND_NAME} rules sync`)),
    "",
    w.heading,
    "",
    w.intro(run("check")),
    "",
    w.language,
    "",
    w.commands,
    "",
    w.whenWhat,
    "| --- | --- |",
    `| ${w.scaffold} | ${run("scaffold")} |`,
    `| ${w.check} | ${run("check")} |`,
    `| ${w.visualize} | ${run("visualize")} |`,
    `| ${w.update} | ${run("update")} |`,
    `| ${w.rulesSync} | ${run("rules sync")} |`,
    "",
    w.untouchable,
    "",
    `- ${code("*.generated.ts")}`,
    `- ${w.diagrams(code(`${input.out}/**/*.robustive.svg`), run("move"))}`,
    `- ${w.rulesCopies(rulesList)}`
  ]
  lines.push(`- ${w.skill(code(`${input.skill}/`))}`)
  if (input.java !== null) {
    lines.push(
      `- ${w.java(
        [`${input.java.domainGenerated}/`, `${input.java.implementationGenerated}/`]
          .map(code)
          .join(w.separator),
        code(input.java.contract)
      )}`
    )
  }
  lines.push(
    `- ${w.thisSection}`,
    "",
    w.layout,
    "",
    w.whatWhere,
    "| --- | --- |",
    `| ${w.usecases} | ${input.usecases.map(code).join(w.separator)} |`,
    `| ${w.behavior} | ${code(input.behaviors)} |`,
    `| ${w.frontend} | ${code(input.frontendChoreographies)} |`
  )
  if (input.backendChoreographies !== null) {
    lines.push(`| ${w.backend} | ${code(input.backendChoreographies)} |`)
  }
  if (input.java !== null) {
    lines.push(`| ${w.javaMain} | ${code(input.java.implementationMain)} |`)
    if (input.java.usecaseApi !== null) {
      lines.push(`| ${w.javaUsecaseApi} | ${code(input.java.usecaseApi)} |`)
    }
  }
  if (input.actors !== null) lines.push(`| ${w.actors} | ${code(input.actors)} |`)
  if (input.endpoints !== null) lines.push(`| ${w.endpoints} | ${code(input.endpoints)} |`)
  if (input.httpBackendPort !== null) {
    lines.push(`| ${w.httpBackendPort} | ${code(input.httpBackendPort)} |`)
  }
  if (input.usecaseApi !== null) lines.push(`| ${w.usecaseApi} | ${code(input.usecaseApi)} |`)
  if (input.actorResolver !== null) {
    lines.push(`| ${w.actorResolver} | ${code(input.actorResolver)} |`)
  }
  if (input.scenarioSupport !== null) {
    lines.push(`| ${w.scenarioSupport} | ${code(input.scenarioSupport)} |`)
  }
  if (input.repositories !== null) {
    lines.push(`| ${w.repositories} | ${code(input.repositories)} |`)
  }
  lines.push(`| ${w.diagramsFolder} | ${code(input.out)} |`, "", w.howTo, "")
  lines.push(`- ${w.skillGuide(code(`${input.skill}/`))}`)
  if (input.java !== null && input.java.usecaseApi !== null && input.java.buildRoot !== null) {
    lines.push(
      `- ${w.javaBuild(
        code(input.java.buildRoot),
        code("gradle build"),
        code("gradle :implementation:bootRun"),
        code(`${input.java.usecaseApi}/BackendDependencies.java`)
      )}`
    )
  }
  lines.push(
    `- ${w.rulesGuide(
      domainRules,
      implementationRules,
      input.repositories === null ? null : code(input.repositories)
    )}`,
    `- ${w.screenSide(typescriptRules)}`,
    CLAUDE_END
  )
  return lines.join("\n")
}

/** 印の位置（行の始めと終わりの、文字の位置）。印が無ければ null。壊れていれば "broken" */
function markersOf(text: string): { start: number; end: number } | null | "broken" {
  const begins: { start: number; end: number }[] = []
  const ends: { start: number; end: number }[] = []
  let pos = 0
  while (pos <= text.length) {
    const nl = text.indexOf("\n", pos)
    const lineEnd = nl === -1 ? text.length : nl
    const line = text.slice(pos, lineEnd).replace(/\r$/, "")
    const where = { start: pos, end: pos + line.length }
    if (line === CLAUDE_BEGIN) begins.push(where)
    else if (line === CLAUDE_END) ends.push(where)
    if (nl === -1) break
    pos = nl + 1
  }
  if (begins.length === 0 && ends.length === 0) return null
  const [b] = begins
  const [e] = ends
  if (begins.length !== 1 || ends.length !== 1 || b === undefined || e === undefined) {
    return "broken"
  }
  if (b.start > e.start) return "broken"
  return { start: b.start, end: e.end }
}

/** CLAUDE.md に、節を差し込んだ結果 */
export type ClaudeMerge =
  { readonly kind: "ok"; readonly text: string } | { readonly kind: "broken" }

/**
 * CLAUDE.md に節を差し込む（init.md の 8 節）。無ければ（null）、節だけのファイル。あって、印が無ければ、終わりに、空行 1 つを
 * 置いて足す。印があれば、その間（印を含む）だけを置き換える。印の外は、1 バイトも変えない
 */
export function mergeClaudeSection(current: string | null, section: string): ClaudeMerge {
  if (current === null || current === "") return { kind: "ok", text: `${section}\n` }
  const m = markersOf(current)
  if (m === "broken") return { kind: "broken" }
  if (m === null) {
    const sep = current.endsWith("\n") ? "\n" : "\n\n"
    return { kind: "ok", text: `${current}${sep}${section}\n` }
  }
  return { kind: "ok", text: `${current.slice(0, m.start)}${section}${current.slice(m.end)}` }
}

/** CLAUDE.md の、印の状態（rules sync と check が使う。印が無ければ、見ない） */
export function claudeMarkersState(current: string): "none" | "broken" | "present" {
  const m = markersOf(current)
  return m === null ? "none" : m === "broken" ? "broken" : "present"
}

/** init の、置いたもの 1 つ（言う文の 1 行） */
export interface InitLine {
  readonly label: "gen" | "rewrite" | "exists"
  /** 流したフォルダから見た道（フォルダは、終わりに `/`） */
  readonly path: string
  /** 道のあとの括弧書き（package.json の、足した依存） */
  readonly note?: string
}

/**
 * package.json の行の括弧書き（`added @robustive/robustive-ts ^1.5.0, typescript ^5.9.0, vitest ^5.1.0`）。`scripts.test`
 * を置いたら、`set scripts.test to "vitest run --passWithNoTests"` を `; ` でつなぐ（依存を足さなければ、それだけ）
 */
export const addedNote = (added: readonly AddedDependency[], testScript = false): string =>
  [
    ...(added.length > 0 ? [`added ${added.map((a) => `${a.name} ${a.range}`).join(", ")}`] : []),
    ...(testScript ? [`set scripts.test to ${JSON.stringify(TEST_SCRIPT)}`] : [])
  ].join("; ")

/**
 * 英語を選んだときの知らせ（SPEC 8.10 節）: 今ある規約（実装の書き方）は、日本語のまま写す。files は、写しのファイルの名前
 */
export const japaneseOnlyNotice = (files: readonly string[]): string =>
  `the implementation rules (${files.join(", ")}) are available in Japanese only for now`

/**
 * init の言う文（init.md の 10 節）。見出し、空行、置いたもの 1 つ 1 行、空行、数の行。依存を足したときだけ、入れる命令の案内
 */
export function formatInit(
  lines: readonly InitLine[],
  install: string | null,
  style: ScaffoldStyle = { color: false },
  /** 終わりに足す知らせ（`[INFO]: ` のあとの文。入れる命令の案内のあと） */
  infos: readonly string[] = []
): string {
  const count = (label: InitLine["label"]): number => lines.filter((l) => l.label === label).length
  const out = ["# init", ""]
  for (const l of lines) {
    out.push(
      `${scaffoldFileLine(l.label, l.path, style)}${l.note === undefined ? "" : ` (${l.note})`}`
    )
  }
  if (lines.length > 0) out.push("")
  out.push(
    `${scaffoldLabel("gen", style)} ${count("gen")}, ${scaffoldLabel("rewrite", style)} ${count("rewrite")}, ${scaffoldLabel("exists", style)} ${count("exists")}`
  )
  if (install !== null) {
    out.push(`${scaffoldLabel("INFO", style)}: Run "${install}" to install the added dependencies`)
  }
  for (const info of infos) out.push(`${scaffoldLabel("INFO", style)}: ${info}`)
  return `${out.join("\n")}\n`
}

/** 訊く文（init.md の 2 節。update の問いと同じに、終わりに空白 1 つ） */
export const INIT_QUESTIONS = {
  language: "Language? [ja/en] (ja) ",
  backend: "Backend language? [typescript/java] (typescript) ",
  basePackage: "Java base package? (e.g. com.example.app) ",
  example: "Add an example use case? [y/N] ",
  projects: "Split into projects (frontend, backend, contract in their own folders)? [y/N] ",
  frontend: `Frontend folder(s), comma-separated? (${INIT_PROJECT_NAMES.frontend}) `,
  backendDir: `Backend folder? (${INIT_PROJECT_NAMES.backend}) `,
  contract: `Contract folder? (${INIT_PROJECT_NAMES.contract}) `
} as const

/**
 * プロジェクトを分けた形の init の、終わりの知らせ（projects.md の 13.4 節。`[INFO]: ` のあとの文）: 依存は親に 1 つだけ、
 * 道具は git を流さない（人が、親で `git init` し、フロントとバックエンドを、別のリポジトリにして、親のサブモジュールにする。
 * SPEC 8.11 節）。children は、子のフォルダ（親から見た道。約束、フロント、バックエンドの順）。submodules は、
 * サブモジュールにするフォルダ（フロント、バックエンドの順。約束は、親のリポジトリの中なので、並べない）
 */
export const projectsInitNotices = (
  children: readonly string[],
  submodules: readonly string[]
): readonly string[] => [
  `the dependencies are installed only in this folder; ${children.join(", ")} read @robustive/robustive-ts from its node_modules (do not install them in a child folder: two copies make the types disagree)`,
  `robustive does not run git; run "git init" in this folder (the parent, which keeps the contract folder), and make ${submodules.join(", ")} separate repositories added to it as submodules ("git submodule add <URL> <folder>")`
]

/**
 * フロントの根に、もう tsconfig.json があったときの知らせ（projects.md の 13.3 節。Vite のスケルトンなど。触らない）。
 * tsconfig は、フロントの tsconfig.json の道、contractSrc は、約束の根の src（どちらも、親から見た道）
 */
export const existingTsconfigNotice = (tsconfig: string, contractSrc: string): string =>
  `${tsconfig} exists; make sure its "include" (or that of a tsconfig it references) covers ${contractSrc}`

/** フロントが 2 つ以上のときの知らせ（projects.md の 13.3 節） */
export const PROJECTS_KINDS_NOTICE =
  "robustive.config.ts lists every actor kind for each frontend in projects.frontend; change it to the kinds each frontend serves"

/** 言語の答え。空は既定（ja）。読めなければ undefined */
export function languageAnswer(answer: string): InitLanguage | undefined {
  const a = answer.trim().toLowerCase()
  if (a === "") return "ja"
  return a === "ja" || a === "en" ? a : undefined
}

/** バックエンドの答え。空は既定（typescript）。読めなければ undefined */
export function backendAnswer(answer: string): InitBackend | undefined {
  const a = answer.trim().toLowerCase()
  if (a === "") return "typescript"
  return a === "typescript" || a === "java" ? a : undefined
}

/** 見本の答え。空は既定（置かない）。読めなければ undefined */
export function exampleAnswer(answer: string): boolean | undefined {
  const a = answer.trim().toLowerCase()
  if (a === "" || a === "n" || a === "no") return false
  if (a === "y" || a === "yes") return true
  return undefined
}
