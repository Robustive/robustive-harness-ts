import { execFileSync } from "node:child_process"
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  readSync,
  statSync,
  unlinkSync,
  writeFileSync
} from "node:fs"
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path"
import { pathToFileURL } from "node:url"
import {
  DEFAULT_MAX_WIDTH,
  FORMAT_VERSION,
  checkDiagram,
  checkDiagramFile,
  compareStrings,
  actorAnnotationWarnings,
  authorizationErrors,
  authorizationWarnings,
  definitionErrors,
  TWIN_SCENE_MARK,
  unstartableErrors,
  unstartableWarnings,
  nextSceneMismatches,
  nextSceneMismatchText,
  type NextSceneMismatch,
  scaffoldNextScenes,
  overlapErrorsOf,
  compareBaseline,
  comparisonCounts,
  formatComparison,
  formatPendingOnly,
  tocWarnings,
  UPDATE_HINT,
  type BaselineInput,
  type ComparisonReport,
  type DiagramData,
  type DiffLabel,
  type TocWarning,
  type TocWarnings,
  diagramWarnings,
  readDiagramFile,
  moveTrier,
  warningLine,
  endShapeOf,
  NO_END_SHAPE,
  generateDiagrams,
  planDiagrams,
  NO_FACTS,
  previousLayoutOf,
  readDiagramData,
  buildRootToc,
  buildEnvironmentsToc,
  buildToc,
  formatStampTime,
  isToc,
  rowStamp,
  withoutStamps,
  withCurrentMark,
  TOC_FILE,
  type TocGit,
  type TocRowStamp,
  type RedKind,
  type RedScene,
  type EntityRef,
  type SceneDef,
  type UsecaseDef,
  type UsecaseFacts,
  DEFAULT_RULES_OUT,
  isRulesCopyText,
  PROJECT_RULES_PATHS,
  projectDefinitionsPaths,
  RULES_FILES,
  type RulesLanguage,
  rulesCopy,
  rulesTextLanguage,
  type RulesSource,
  SKILL_DIR,
  SKILL_DIRS,
  SKILL_FILES_OF,
  skillCopy,
  type SkillRole,
  type SkillSource,
  type TextLanguage,
  NOT_IMPLEMENTED,
  SCAFFOLD_KINDS,
  missingPaths,
  scenarioLines,
  scenarioPaths,
  SHELL_COURSES,
  isFrontendLess,
  contractNoticeLines,
  environmentHeading,
  projectHeading,
  formatJavaBackend,
  formatNotice,
  formatVisualize,
  type VisualizeUsecaseReport,
  formatScaffold,
  scaffoldCounts,
  missingShells,
  type JavaFileReport,
  scaffoldFileLine,
  scaffoldLabel,
  type ScaffoldStyle,
  pendingLines,
  pendingMarks,
  type PendingMark,
  scaffoldText,
  frontendChoreographyName,
  backendChoreographyName,
  backendScenesOf,
  definitionAlias,
  behaviorAlias,
  endpointCandidates,
  endpointsAlias,
  ENDPOINTS_BASE_ALIAS,
  type ScaffoldFileResult,
  type ScaffoldKind,
  type ScaffoldTarget,
  type ScaffoldUsecaseResult,
  ALIAS_ROOTS,
  DEFAULT_IMPORT_STYLE,
  type ScaffoldImports,
  addDependencies,
  addedNote,
  backendAnswer,
  basePackageProblem,
  CLAUDE_BROKEN_MESSAGE,
  CLAUDE_FILE,
  claudeMarkersState,
  claudeSection,
  exampleAnswer,
  formatInit,
  INIT_QUESTIONS,
  INIT_TSCONFIG,
  initConfigText,
  installCommandOf,
  mergeClaudeSection,
  packageManagerOf,
  toolCommandOf,
  type ClaudeSectionInput,
  type InitBackend,
  type InitLanguage,
  type InitLine,
  japaneseOnlyNotice,
  languageAnswer,
  EXAMPLE_DOMAIN,
  EXAMPLE_USECASE,
  exampleFiles,
  INIT_DEPENDENCIES,
  INIT_USECASES,
  initBaseFiles,
  initContractFiles,
  initFrontendFiles,
  initFrontendTsconfig,
  INIT_PROJECT_NAMES,
  initProjectsConfigText,
  projectNameProblem,
  projectNamesProblem,
  projectsInitNotices,
  PROJECTS_KINDS_NOTICE,
  existingTsconfigNotice,
  normalizePath,
  type InitBaseOptions,
  type InitExamplePaths,
  backendDependenciesPathOf,
  existingGradleNotice,
  GRADLE_SCRIPT,
  GRADLE_SCRIPT_MODULES,
  gradleBuildNotice,
  gradleScriptText,
  hasNobody,
  initGradleFiles,
  initGradleScriptFiles,
  initJavaFiles,
  type InitJavaOptions,
  BASE_FILES,
  backendSection,
  childCommandOf,
  coordinatorSection,
  frontendSection,
  type LayoutKey
} from "./core/index.js"
import {
  DIAGRAM_COMMANDS,
  DIAGRAM_USAGE,
  runDiagramCommand,
  type DiagramCommand
} from "./diagramCommands.js"
import { readCode, type CodeResult, type UnreadReason, type UnreadSceneCall } from "./read/code.js"
import {
  CODE_DEFAULTS,
  CONFIG_FILE,
  ConfigError,
  configGroups,
  domainOf,
  excludedGroups,
  frontendConfigsOf,
  frontendsOf,
  JAVA_DEFAULTS,
  loadConfig,
  projectRootsOf,
  usecaseNameOf,
  type FrontendProject,
  type LoadedConfig
} from "./read/config.js"
import type { RobustiveEnvironment } from "./config.js"
import { parseEntrySpec, readEntries, type EntrySpec } from "./read/entries.js"
import { readTypeEntities } from "./read/entities.js"
import { loadProject, type Project } from "./read/project.js"
import { packageRules, packageSkill } from "./read/rules.js"
import { readHandlerKeys, readNotImplementedMarks } from "./read/scaffold.js"
import { readSpecArrays } from "./read/behaviorSpec.js"
import { readExportedArity, readScenarioClasses } from "./read/registry.js"
import {
  backendChoreographiesText,
  CHOREOGRAPHIES_TABLE_FILE,
  formatRegistry,
  frontendChoreographiesText,
  REQUIREMENTS_TABLE_FILE,
  requirementsTableText,
  SIGN_IN_TABLE_FILE,
  signInTableText,
  type ChoreographyEntry,
  type RegistryLine,
  type RequirementsEntry
} from "./core/registry.js"
import {
  ContractFormatError,
  parseContract,
  serializeContract,
  type SceneContract,
  usecasesWithoutEntries
} from "./core/contract/format.js"
import { describeContractDifference, describeDifference } from "./core/contract/diff.js"
import { writeJava, type JavaTarget, type SkeletonNexts } from "./core/contract/javaWrite.js"
import {
  applyJavaFiles,
  checkJavaFiles,
  isClean,
  readHandwrittenModels,
  readJavaMarks
} from "./read/contract/files.js"
import {
  ContractReadError,
  endpointsFileOf,
  formatViolation,
  readContract,
  type ReadContractOptions,
  type Violation
} from "./read/contract/read.js"
import { NO_DEFINITION_PROBLEM, readScenesFile, typeFormProblem } from "./read/scenes.js"
import { sceneSideOf } from "./core/sceneName.js"
import {
  DEFAULT_SUBJECTS,
  actorNamesOf,
  architectureErrors,
  signInOf,
  goalActorScenes,
  subjectListOf,
  unlistedSubjects,
  type Architecture,
  type SubjectList
} from "./core/sceneName.js"
import { collectSourceFiles } from "./read/source.js"
import { readJavaCode } from "./read/java.js"
import {
  javaCourseTypeName,
  javaUsecaseClassName,
  type JavaBehaviorResult
} from "./core/javaBehavior.js"

export const USAGE = `Usage: robustive visualize <scenes file…> [--source <folder or file…>] [--project <tsconfig>]
                   [--trigger <name>] [--navigate <name>] [--views <name>] [--out <folder>] [--max-width <n>]
                   [--root <folder>] [--entry "<boundary>=<actor>:<file or folder>"]…
        robustive update <same arguments as visualize> [--relayout] [--accept-regressed]
        robustive check <same arguments as visualize> [--strict]
        robustive visualize|update|check [<scenes file…>] [--config <config file>] [--env <name>]
                   [--relayout, --accept-regressed (update only)] [--strict (check only)]
        robustive check [--config <config file>] --project <name>
        robustive rules sync|check [--config <config file>]
        robustive scaffold [<scenes file…>] [--config <config file>]
        robustive init [--lang ja|en] [--backend typescript|java] [--base-package <Java package>]
                   [--example|--no-example]
        robustive init --projects [--frontend <name>[,<name>…]] [--backend-dir <name>] [--contract <name>]
                   [--lang ja|en] --base-package <Java package>

  visualize                      Creates diagrams only for scenarios that have none yet. If a scenario that already has
                                 a diagram is named (its scenes file is passed), refuses (1); if not named, skips it (0).
                                 Regenerating is update's job. Prints a tree in the same form as scaffold (created
                                 diagrams as [gen], skipped scenarios' diagrams as [exists]) and a count line
  update                         Compares as check does, prints the same log, then regenerates the diagrams and the
                                 table of contents (keeps positions; also creates diagrams that are missing). Leaves
                                 regressed scenarios as they are and exits 1. In a terminal, asks before writing
  check                          Compares the baseline (the current diagrams and table of contents) with the current
                                 definitions and code, and sorts the differences into resolved, deviated, regressed and
                                 unchanged (writes no files; asks nothing). Fails on: regressed, overlaps, unreadable
                                 diagrams, @next errors in the definitions (even with no diagram difference), Scenario
                                 classes with no static authorizations, next-scene mismatches between the definitions
                                 (the basics order and @next) and the code, and scenes whose subject does not match the
                                 architecture in the config (only with a config file). If a rules copy or the skill
                                 exists, or the config has rules, also checks that they are up to date. Counts and
                                 reports the "not written yet" marks (NotImplementedYet) in the --source code. If code.backend in
                                 the config is "java", also checks that the neutral contract and the Java generated
                                 files are up to date, and counts the Java marks too
                                 (for visualize, update and check alike, if code.backend is "java", also reads edges
                                 from the Java behavior under code.java.implementationMain and merges them with the
                                 TypeScript edges)
  --relayout                     update only. Lays out everything again instead of keeping the current positions
  --accept-regressed             update only. Writes regressed scenarios too (when you pass them knowingly)
  --strict                       check only. Exits 1 if anything is not unchanged (resolved, deviated, regressed), the
                                 table of contents differs (or is missing), or "not written yet" marks remain (for CI)
  --project <name>               check only, with projects in the config. A frontend's or the backend's folder name.
                                 Reports only the "not written yet" marks under that project (for the backend, only
                                 those and the checks of what the backend holds; the exit code is that of check)
  rules sync                     Copies the rules text into the product (default .claude/rules/${RULES_FILES.typescript}
                                 and ${RULES_FILES.definitions}, the domain rules; also ${RULES_FILES.java} if
                                 code.backend is "java"), and the skill (${SKILL_DIR}/). The destination and paths: go
                                 in the rules of the config. The domain rules and the skill follow language in
                                 the config. With projects in the config, copies them, the skills and the CLAUDE.md
                                 sections to the root of each project by role
  rules check                    Checks that the rules copies and the skill match what rules sync would write (writes
                                 nothing)
  scaffold                       Creates code skeletons (behavior, choreography, tests) for use cases that have a
                                 domain. Needs a config file (locations come from code in the config). Leaves existing
                                 files as they are and reports the missing scene shells. If code.backend is "java", the
                                 backend gets the neutral contract, the Java types (regenerated every time) and the
                                 behavior skeletons (only when missing)
  init                           Sets up the product in the current folder (it needs package.json) for robustive-driven
                                 development: adds the dependencies to package.json (installs nothing), creates
                                 tsconfig.json, robustive.config.ts and the use case folder if missing, copies the
                                 rules and the skill, and writes the robustive section of CLAUDE.md (between its
                                 markers). Running it again gives the same result. In a terminal, asks what the
                                 arguments do not give
  --lang ja|en                   init only. The language (default ja): the actor names in the config, the robustive
                                 section of CLAUDE.md, the domain rules and the skill. Kept in the config as
                                 language
  --backend typescript|java      init only. The backend language (default typescript)
  --base-package <Java package>  init only. The Java base package (needed with --backend java)
  --example, --no-example        init only. Whether to add an example use case (not yet with --projects)
  --projects                     init only. Sets up the product split into projects: this folder (the parent) gets the
                                 dependencies, robustive.config.ts with projects, the domain rules, the coordinator's
                                 section and skill; the contract folder gets src/domain; each frontend folder gets
                                 tsconfig.json, the base code, its rules, section and skill; the backend folder gets its
                                 rules, section and skill. The backend is Java. Runs no git (git init the parent; add
                                 the frontends and the backend to it as submodules)
  --frontend <name>[,<name>…]    init --projects only. The frontend folder names (default frontend; two or more split
                                 the frontends)
  --backend-dir <name>           init --projects only. The backend folder name (default backend)
  --contract <name>              init --projects only. The contract folder name (default usecase-contract)

  <scenes file…>                 TypeScript files with Robustive-ts Scenes definitions (the value form, from 1.3.0; one
                                 scenario per file)
  --source <folder or file…>     Behavior, choreography and screen code (.ts, .tsx, .vue). Reads up to the next argument
                                 that starts with --
  --project <tsconfig>           Used to follow @entity on type declarations, and the names of destination screens,
                                 across files
  --trigger <name>               Name of the function that starts a use case (default trigger)
  --navigate <name>              Name of the function that moves between screens (default navigateTo)
  --views <name>                 Name of the screen list value (default Views). With --project, used to align the names
                                 of boundaries that receive operations with the names in Boundaries
  --out <folder>                 Folder to write the diagrams (<use case>.robustive.svg) to. Default: the current folder
  --max-width <n>                Maximum diagram width (default 1200; 0 for no limit). Wraps the basic course
  --root <folder>                Also creates the overall table of contents (<folder>/README.md; check verifies it).
                                 --out must be a folder directly under it. Built from all folders directly under it
                                 that have a table of contents
  --entry "<boundary>=<actor>:<file or folder>"
                                 An entry point outside the screens (MCP tools, scheduled jobs, and so on). Reads the
                                 { usecase, course, scene } data and the scene expressions
                                 R.<domain>.<usecase>.<course>.<scene>(…) in that code, and adds
                                 actor → boundary → entered scene to the diagram. Can be repeated
  --config <config file>         The config file. If omitted, looks for robustive.config.ts in the current folder. With
                                 a config, it replaces the other arguments (only scenes files, update's --relayout and
                                 --accept-regressed, and check's --strict can go with it. With scenes files, runs only
                                 those scenarios)
  --env <name>                   Runs only one of the environments in the config (how to read diagrams per group of
                                 screens). Without it, runs every environment in the order of the config (diagrams go
                                 to <out>/<name>)

Viewing and fixing diagrams (reads only the diagram files):
${DIAGRAM_USAGE}`

export interface Io {
  readonly stdout: (text: string) => void
  readonly stderr: (text: string) => void
  /**
   * 目次の、図の行の「作成」の値（SPEC 5.3 節）。1 回の実行で、1 度だけ訊く。
   * 無ければ、その機械の今の時刻（試験は、決まった値を渡す）
   */
  readonly now?: () => string
  /**
   * 目次の、図の行の「ブランチ」と「コミット」の値。引数は、図の定義のファイルのフォルダ（同じフォルダには 1 度だけ訊く）。
   * 無ければ、そのフォルダで git に訊く。git の管理の外は null
   */
  readonly git?: (dir: string) => TocGit | null
  /** 設定のファイル（robustive.config.ts）を探す、流したフォルダ。無ければ、今のフォルダ（試験が渡す） */
  readonly cwd?: () => string
  /**
   * 規約の文と、パッケージの名前と版（SPEC 8.3 節）。引数は、規約の種類（typescript、java、definitions）と、文の言語（英語の
   * 版があるのは definitions だけ）。無ければ、パッケージの中から読む（試験が差し替える）
   */
  readonly rulesSource?: (language: RulesLanguage, text: TextLanguage) => RulesSource
  /**
   * スキルの文と、パッケージの名前と版（SPEC 8.10 節）。引数は、文の言語と、スキルの役目（projects.md の 9.3 節）。無ければ、
   * パッケージの中から読む（試験が差し替える）
   */
  readonly skillSource?: (text: TextLanguage, role: SkillRole) => SkillSource
  /**
   * `check` のラベル（resolved など）に、ANSI の色を付けるか（SPEC 8.4 節）。無ければ、付けない。
   * CLI（cli.ts）は、標準出力が端末で、NO_COLOR が無いときに true を渡す（colorOf）
   */
  readonly color?: boolean
  /**
   * `update` が、書き換える前に、図を作り直すかを訊く（SPEC 8.5 節）。問いの文を受け、答えの 1 行（改行を除く）を返す。
   * 読めなければ null。無ければ、訊かない。CLI（cli.ts）は、標準入力と標準出力が、どちらも端末のときだけ渡す（askFromTerminal）
   */
  readonly ask?: (question: string) => string | null
}

/** 色を付けるか（SPEC 1.5 節）。標準出力が端末で、NO_COLOR が無い（か、空の）とき */
export function colorOf(
  isTTY: boolean | undefined,
  env: Readonly<Record<string, string | undefined>>
): boolean {
  return isTTY === true && (env.NO_COLOR === undefined || env.NO_COLOR === "")
}

/** 問いを標準出力に書き、標準入力（端末）から 1 行を読む（同期）。読めなければ null */
export function askFromTerminal(question: string): string | null {
  process.stdout.write(question)
  const byte = Buffer.alloc(1)
  const bytes: number[] = []
  for (;;) {
    let n: number
    try {
      n = readSync(0, byte, 0, 1, null)
    } catch (e) {
      if (errorCode(e) === "EAGAIN") continue
      return null
    }
    if (n === 0) {
      if (bytes.length === 0) return null
      break
    }
    if (byte[0] === 0x0a) break
    bytes.push(byte[0] ?? 0)
  }
  return Buffer.from(bytes).toString("utf8").replace(/\r$/, "")
}

/** 作り直すかの問い（update。SPEC 8.5 節） */
export const REGENERATE_QUESTION = "Regenerate the diagrams? [Y/n] "

/** 答えが、作り直す（Y か、空の Enter）か。読めない（null）なら、作り直さない */
const yes = (answer: string | null): boolean => answer !== null && /^(y|yes|)$/i.test(answer.trim())

/** git に、読む命令だけで訊く（シェルを通さない）。失敗したら null */
function gitOut(cwd: string, args: readonly string[]): string | null {
  try {
    return execFileSync("git", [...args], {
      cwd,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"]
    }).trim()
  } catch {
    return null
  }
}

/** フォルダのあるリポジトリの、ブランチ、短いハッシュ、未コミットの変更の有無。管理の外なら null */
function gitInfo(dir: string): TocGit | null {
  const hash = gitOut(dir, ["rev-parse", "--short", "HEAD"])
  if (hash === null || hash === "") return null
  const branch = gitOut(dir, ["rev-parse", "--abbrev-ref", "HEAD"])
  const status = gitOut(dir, ["status", "--porcelain"])
  return {
    branch: branch === null || branch === "" || branch === "HEAD" ? null : branch,
    hash,
    dirty: status !== null && status !== ""
  }
}

function nowText(): string {
  const now = new Date()
  return formatStampTime(now.getTime(), -now.getTimezoneOffset())
}

interface GenerateOptions {
  readonly files: readonly string[]
  readonly out: string
  readonly sources: readonly string[]
  readonly project: string | null
  readonly trigger: string
  readonly navigate: string
  readonly views: string
  readonly maxWidth: number
  readonly relayout: boolean
  /** 全体の目次を作る根のフォルダ（SPEC 5.4 節）。無ければ null */
  readonly root: string | null
  /** 画面の外の入口（SPEC 4.4.1 節。渡した順） */
  readonly entries: readonly EntrySpec[]
  /**
   * 設定のファイルの usecases の一部だけを流すか（Scenes のファイルを渡したとき）。そのときは、check が、
   * 定義の無いユースケースの図を言わない（流さなかったユースケースの図と、見分けられないので）
   */
  readonly partial: boolean
  /** 主語の一覧（SPEC 4.10 節。既定と、設定の subjects） */
  readonly subjects: SubjectList
  /**
   * 設定の architecture（SPEC 4.10 節。書かなければ "standalone"）。主語が合わないシーンを言う。設定のファイルを使わない
   * 流し方（引数だけ）では null（見ない）
   */
  readonly architecture: Architecture | null
  /**
   * バックエンドが Java のとき、手で書く層（設定の code.java.implementationMain）のフォルダ（流したフォルダから見た道）。
   * check が、Java の「まだ書いていない」の印を数える（SPEC 8.7 節）。Java でなければ null
   */
  readonly javaMain: string | null
  /**
   * 設定にはあるが、今の environment に無い（exclude で外した）ユースケースの名前（定義のファイルの名前。SPEC 8.2.1 節）。
   * Java の読み手が、その振る舞いのクラスの中を読まない（SPEC 4.11 節）。environments を使わない流し方では、空
   */
  readonly javaExcluded: readonly string[]
  /**
   * ドメインの名前（設定の usecases のフォルダの直下のフォルダ）。visualize、update、check が、言う文の木に使う。ドメインの無い組と、
   * 引数だけの流し方では null
   */
  readonly domain: string | null
  /**
   * 設定に projects があるとき、設定のファイルのあるフォルダと、3 つの根（どれも絶対の道。projects.md の 4 節）。目次に書く
   * 道を、根を重ねた所から見た道にする。無ければ null（省けば null）
   */
  readonly projectRoots?: ProjectRoots | null
  /**
   * 図のアクターに出さない種別（フロントが 2 つ以上のとき、ほかのフロントにだけ並ぶ種別。projects.md の 8 節）。定義の
   * `static authorizations` から、この種別の行を除いてから、図を作る。省けば、全部を出す
   */
  readonly hiddenKinds?: ReadonlySet<string>
}

/** 設定のファイルのあるフォルダと、3 つの根（絶対の道。projects.md の 4 節） */
interface ProjectRoots {
  readonly config: string
  /** この流れのフロントの根（フロントが 2 つ以上なら、そのうちの 1 つ） */
  readonly frontend: string
  /** 全部のフロントの根（設定に書いた順） */
  readonly frontends: readonly string[]
  readonly backend: string
  readonly contract: string
}

/** 設定に projects があれば、その根（絶対の道）。無ければ null */
function projectRootsAt(configPath: string, config: LoadedConfig): ProjectRoots | null {
  const roots = projectRootsOf(config)
  if (roots === null) return null
  const base = dirname(resolve(configPath))
  return {
    config: base,
    frontend: resolve(base, roots.frontend),
    frontends: roots.frontends.map((f) => resolve(base, f)),
    backend: resolve(base, roots.backend),
    contract: resolve(base, roots.contract)
  }
}

/**
 * 設定に projects があれば、入口の型のファイル（`<ドメイン>/<ユースケース>.endpoints.ts`）を置く根（絶対の道。projects.md の 7 節）。
 * 設定の usecases のフォルダ（並びで書いたときは、ユースケースの一覧のファイルのあるフォルダ）。projects が無ければ null
 */
function endpointsRootAt(configPath: string, config: LoadedConfig): string | null {
  if (projectRootsOf(config) === null) return null
  const base = dirname(resolve(configPath))
  if (typeof config.usecases === "string") return resolve(base, config.usecases)
  return resolve(
    base,
    dirname(config.code?.definitions?.requirements ?? JAVA_DEFAULTS.requirements)
  )
}

/** 3 つの根の並び（この順に、道を持つ根を探す） */
const projectRootList = (roots: ProjectRoots): readonly string[] => [
  roots.frontend,
  roots.backend,
  roots.contract
]

/** 道が、フォルダの中（そのものを含む）にあるか（どちらも絶対の道） */
const isInside = (dir: string, path: string): boolean => {
  const rel = relative(dir, path)
  return rel === "" || (!rel.startsWith("..") && !isAbsolute(rel))
}

/** その道を持つプロジェクトの根（frontend、backend、contract の順に探す）。どの根の下でもないか、projects が無ければ null */
function ownerRootOf(abs: string, roots: ProjectRoots | null | undefined): string | null {
  if (roots === null || roots === undefined) return null
  return projectRootList(roots).find((root) => isInside(root, abs)) ?? null
}

/**
 * 3 つの根を、設定のファイルのあるフォルダに重ねたときの道（projects.md の 4 節。生成物に書く道を、フォルダの名前に寄らない
 * ものにする）。根の外の道と、projects の無いときは、そのまま。abs は絶対の道
 */
function overlaidPath(abs: string, roots: ProjectRoots | null | undefined): string {
  if (roots === null || roots === undefined) return abs
  const owner = ownerRootOf(abs, roots)
  return owner === null ? abs : join(roots.config, relative(owner, abs))
}

/**
 * 重ねた所から見た道（overlaidPath）を、実際の道に戻す。そのファイルがある根（frontend、backend、contract の順に探す）に戻す。
 * どの根にも無ければ、そのまま（projects の無いときも、そのまま）
 */
function unoverlaidPath(abs: string, roots: ProjectRoots | null | undefined): string {
  if (roots === null || roots === undefined || !isInside(roots.config, abs)) return abs
  const rel = relative(roots.config, abs)
  const found = projectRootList(roots).find((root) => existsSync(join(root, rel)))
  return found === undefined ? abs : join(found, rel)
}

class UsageError extends Error {}

/** projects の根のフォルダが無い（projects.md の 5 節）。何も書かずに止まる。終わりの符号 1 */
class MissingProjectsError extends Error {
  constructor(readonly lines: readonly string[]) {
    super(lines.join("\n"))
  }
}

/**
 * 設定に projects があれば、3 つの根のフォルダがあるかを見る（projects.md の 5 節）。無い根があれば、全部を、frontend、backend、
 * contract の順に、1 つ 1 行の文にして、MissingProjectsError を投げる。道は、流したフォルダから見た道。根のフォルダは作らない
 */
function requireProjectRoots(configPath: string, config: LoadedConfig): void {
  const roots = projectRootsAt(configPath, config)
  if (roots === null) return
  // フロントが 2 つ以上なら、フロントを 1 つずつ、名前つきで言う（projects.md の 8 節）
  const fronts = frontendsOf(config.declared ?? config)
  const multi = fronts.length >= 2
  const lines: string[] = []
  const checks: { label: string; abs: string }[] = [
    ...(multi
      ? fronts.map((f, i) => ({
          label: `frontend: ${f.name}`,
          abs: roots.frontends[i] ?? roots.frontend
        }))
      : [{ label: "frontend", abs: roots.frontend }]),
    { label: "backend", abs: roots.backend },
    { label: "contract", abs: roots.contract }
  ]
  for (const { label, abs } of checks) {
    let found: boolean
    try {
      found = statSync(abs).isDirectory()
    } catch {
      found = false
    }
    if (!found) {
      lines.push(
        `[ERROR]: the project "${label}" is not found (${relative(process.cwd(), abs) || "."}); robustive runs with all ${multi ? "the" : "three"} projects side by side`
      )
    }
  }
  if (lines.length > 0) throw new MissingProjectsError(lines)
}

/** 定義の、`static authorizations` の鍵（中身を読めたクラスの鍵。書いた順。空の並びの鍵も入る） */
const authorizationKindsOf = (usecase: UsecaseDef): string[] => [
  ...new Set((usecase.scenarioClasses ?? []).flatMap((c) => (c.grants ?? []).map((g) => g.kind)))
]

/**
 * 定義の、`static authorizations` で、シーンを 1 つ以上始められる種別（書いた順）。空の並び（`{}`、`{ basics: [] }`）は、
 * 書かないのと同じ（projects.md の 6 節）
 */
const startingKindsOf = (usecase: UsecaseDef): string[] => [
  ...new Set(
    (usecase.scenarioClasses ?? []).flatMap((c) =>
      (c.grants ?? [])
        .filter((g) => g.basics.length > 0 || g.alternatives.length > 0)
        .map((g) => g.kind)
    )
  )
]

/**
 * そのフロントが始めるユースケースか（projects.md の 6 節、8 節）: 並べた種別のどれかが、シーンを 1 つ以上始められる。
 * 種別を言わないフロント（文字 1 つ）は、全部
 */
const startedBy = (usecase: UsecaseDef, front: FrontendProject): boolean =>
  front.kinds === null || startingKindsOf(usecase).some((k) => front.kinds?.includes(k))

/** 定義のファイルの種別: keys は `static authorizations` の鍵の全部、starting は、シーンを始められる種別 */
interface FileKinds {
  readonly keys: ReadonlySet<string>
  readonly starting: ReadonlySet<string>
}

/** 定義のファイルの、全部のユースケースの `static authorizations` の種別。読めなければ空（あとで、今までどおり言う） */
function fileKindsOf(file: string): FileKinds {
  try {
    const { usecases } = readScenesFile(file)
    return {
      keys: new Set(usecases.flatMap(authorizationKindsOf)),
      starting: new Set(usecases.flatMap(startingKindsOf))
    }
  } catch {
    return { keys: new Set(), starting: new Set() }
  }
}

/** 設定の `subjects.actors` の表の鍵（並びで書いたときは、種別でないので、空） */
const configActorKindsOf = (config: LoadedConfig): readonly string[] => {
  const actors = (config.declared ?? config).subjects?.actors
  return actors === undefined || Array.isArray(actors) ? [] : Object.keys(actors)
}

/**
 * 設定の `subjects.actors` の表にも、どの定義の `static authorizations` の鍵にも無い種別を書いたフロント（projects.md の
 * 6 節）の、誤りの行（フロントの順、種別の順）。種別を言わないフロントは、見ない。kinds は、定義の全部の鍵と、設定の表の鍵
 */
function unknownKindLines(
  configPath: string,
  fronts: readonly FrontendProject[],
  kinds: ReadonlySet<string>
): string[] {
  return fronts.flatMap((f) =>
    (f.kinds ?? [])
      .filter((k) => !kinds.has(k))
      .map(
        (k) =>
          `[ERROR]: ${configPath}: projects.frontend[${JSON.stringify(f.root)}]: the actor kind ${k} is neither in subjects.actors of the configuration nor in any static authorizations of the definitions`
      )
  )
}

/** 値を 1 つ取る引数 */
const SINGLE = [
  "--out",
  "--project",
  "--trigger",
  "--navigate",
  "--views",
  "--max-width",
  "--root"
] as const
type Single = (typeof SINGLE)[number]

function parseGenerateArgs(args: readonly string[]): GenerateOptions {
  const files: string[] = []
  const sources: string[] = []
  const entries: EntrySpec[] = []
  const single = new Map<Single, string>()
  let sourceGiven = false
  let relayout = false
  const setSingle = (name: Single, value: string | undefined): void => {
    if (value === undefined || value === "" || value.startsWith("--")) {
      throw new UsageError(`${name} has no value`)
    }
    if (single.has(name)) throw new UsageError(`${name} given twice`)
    single.set(name, value)
  }
  for (let i = 0; i < args.length; i++) {
    const arg = args[i] ?? ""
    const eq = arg.indexOf("=")
    const name = arg.startsWith("--") && eq > 0 ? arg.slice(0, eq) : arg
    const inline = arg.startsWith("--") && eq > 0 ? arg.slice(eq + 1) : undefined
    if ((SINGLE as readonly string[]).includes(name)) {
      if (inline !== undefined) {
        setSingle(name as Single, inline)
      } else {
        setSingle(name as Single, args[i + 1])
        i++
      }
    } else if (arg === "--relayout") {
      relayout = true
    } else if (name === "--entry") {
      const value = inline ?? args[i + 1]
      if (inline === undefined) i++
      if (value === undefined || value === "" || value.startsWith("--")) {
        throw new UsageError("--entry has no value")
      }
      const spec = parseEntrySpec(value)
      if (spec === null) {
        throw new UsageError(
          `--entry does not match the form ("<boundary>=<actor>:<file or folder>"): ${value}`
        )
      }
      entries.push(spec)
    } else if (name === "--source") {
      sourceGiven = true
      if (inline !== undefined) {
        if (inline === "") throw new UsageError("--source has no folder or file")
        sources.push(inline)
        continue
      }
      let n = 0
      while (i + 1 < args.length && !(args[i + 1] ?? "").startsWith("-")) {
        sources.push(args[i + 1] ?? "")
        i++
        n++
      }
      if (n === 0) throw new UsageError("--source has no folder or file")
    } else if (arg.startsWith("-")) {
      throw new UsageError(`unknown argument: ${arg}`)
    } else {
      files.push(arg)
    }
  }
  if (files.length === 0) throw new UsageError("no scenes file given")
  if (
    !sourceGiven &&
    (single.has("--trigger") || single.has("--navigate") || single.has("--views"))
  ) {
    throw new UsageError("--trigger, --navigate and --views go with --source")
  }
  const maxWidthText = single.get("--max-width")
  let maxWidth = DEFAULT_MAX_WIDTH
  if (maxWidthText !== undefined) {
    if (!/^\d+$/.test(maxWidthText)) {
      throw new UsageError(`--max-width must be an integer of 0 or more: ${maxWidthText}`)
    }
    maxWidth = Number(maxWidthText)
  }
  const out = single.get("--out") ?? "."
  const root = single.get("--root") ?? null
  // --out は、根のすぐ下のフォルダであること（SPEC 5.4 節）
  if (root !== null && resolve(dirname(resolve(out))) !== resolve(root)) {
    throw new UsageError(`--out (${out}) is not a folder directly under --root (${root})`)
  }
  return {
    files,
    sources,
    maxWidth,
    relayout,
    root,
    out,
    entries,
    partial: false,
    subjects: DEFAULT_SUBJECTS,
    architecture: null,
    javaMain: null,
    javaExcluded: [],
    domain: null,
    project: single.get("--project") ?? null,
    trigger: single.get("--trigger") ?? "trigger",
    navigate: single.get("--navigate") ?? "navigateTo",
    views: single.get("--views") ?? "Views"
  }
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
  if ((DIAGRAM_COMMANDS as readonly string[]).includes(command ?? "")) {
    if (rest.includes("-h") || rest.includes("--help")) {
      io.stdout(USAGE)
      return 0
    }
    return runDiagramCommand(command as DiagramCommand, rest, io, USAGE)
  }
  if (command === "rules") return runRules(rest, io)
  if (command === "scaffold") return runScaffold(rest, io)
  if (command === "init") return runInit(rest, io)
  if (command !== "visualize" && command !== "update" && command !== "check") {
    io.stderr(command === undefined ? USAGE : `[ERROR]: unknown command: ${command}\n\n${USAGE}`)
    return 2
  }
  if (rest.includes("-h") || rest.includes("--help")) {
    io.stdout(USAGE)
    return 0
  }

  return runDiagrams(command, rest, io)
}

/** 図を作る・比べる命令（SPEC 8.5 節） */
type DiagramsCommand = "visualize" | "update" | "check"

/** visualize、update、check の本体 */
function runDiagrams(command: DiagramsCommand, args: readonly string[], io: Io): number {
  // --strict は、check だけ（SPEC 8.4 節）。--accept-regressed は、update だけ（SPEC 8.5 節）。--relayout は、update だけ
  const strict = args.includes("--strict")
  const accept = args.includes("--accept-regressed")
  const rest = args.filter((a) => a !== "--strict" && a !== "--accept-regressed")
  let parsed: ParsedOptions
  try {
    if (strict && command !== "check") {
      throw new UsageError("--strict can be passed only to check")
    }
    if (accept && command !== "update") {
      throw new UsageError("--accept-regressed can be passed only to update")
    }
    if (command !== "update" && rest.includes("--relayout")) {
      throw new UsageError(
        command === "visualize"
          ? "--relayout cannot be passed to visualize (to lay out existing diagrams again, use robustive update --relayout)"
          : "--relayout cannot be passed to check (check writes nothing; to lay out again, use robustive update --relayout)"
      )
    }
    // 定義が 1 つも無いとき（init の直後など）は、どの命令も、止めずに言う（config-file.md の 2 節）
    parsed = optionsOf(rest, io, true, command === "check")
    // 2 つの choreography の表が、同じファイルになる設定は、check も誤り（registration-tables.md の 1 節）
    const conflict =
      command === "check" && parsed.registry !== null ? registryConflictOf(parsed.registry) : null
    if (conflict !== null) throw new UsageError(conflict)
  } catch (e) {
    if (e instanceof MissingProjectsError) {
      for (const line of e.lines) io.stderr(`${line}\n`)
      return 1
    }
    if (e instanceof UsageError || e instanceof ConfigError) {
      io.stderr(`[ERROR]: ${e.message}\n\n${USAGE}`)
      return 2
    }
    throw e
  }
  const envs = parsed.environments
  // 定義の @next の誤り（SPEC 4.7 節）、static authorizations の無い Scenario（SPEC 4.12 節）と、主語が architecture と
  // 合わないシーン（SPEC 4.10 節）は、組と environment をまたいで、同じ行を 1 度だけ言う
  const reported: Reported = {
    next: new Set(),
    authorizations: new Set(),
    unreadableAuthorizations: new Set(),
    actorAnnotations: new Set(),
    unstartable: new Set(),
    uncalledUnstartable: new Set(),
    architecture: new Set()
  }
  if (command === "visualize" || command === "update") {
    if (parsed.noDefinitions !== null) {
      // 定義が 1 つも無い（config-file.md の 2 節）。作る図も、比べる図も無いので、言うだけで 0（check と同じ文）
      io.stdout(`[INFO]: no use case definitions yet (${parsed.noDefinitions})\n`)
      return 0
    }
    if (envs === null) {
      return command === "visualize"
        ? visualize(parsed.runs, parsed.named, io, reported)
        : update(parsed.runs, accept, io, reported).code
    }
    // environment ごとに、見出しの 1 行を出してから、今までどおりに流す（SPEC 8.2.1 節）。終わりの符号は、いちばん大きいもの
    let code = 0
    let declined = 0
    for (const [i, env] of envs.runs.entries()) {
      io.stdout(headingOf(env, i === 0))
      if (command === "visualize") {
        code = Math.max(code, visualize(env.runs, parsed.named, io, reported))
      } else {
        const r = update(env.runs, accept, io, reported)
        code = Math.max(code, r.code)
        if (r.declined) declined++
      }
    }
    // まとめの目次（--env で 1 つだけを流したときも、全部の environment を並べる）。端末で、全部の environment の書き換えを
    // 断ったときは、書かない
    if (declined < envs.runs.length) writeEnvironmentsToc(envs.out, envs.names, io)
    return code
  }

  // check --project（projects.md の 10 節、10.1 節）は、その側の検査だけで番号を決める
  if (parsed.project !== null) return checkProjectView(parsed, parsed.project, strict, reported, io)
  // 設定のファイルで、ドメインごとに分けたときは、組ごとに流す（引数で、ドメインごとに流すのと同じ）。全部を流してから、符号を決める
  const { rules } = parsed
  const total = newCheckTotal()
  if (parsed.noDefinitions !== null) {
    // 定義が 1 つも無い（config-file.md の 2 節）。図の比べは流さず、言うだけ。定義が無くてもできる検査は、下で流す
    io.stdout(`[INFO]: no use case definitions yet (${parsed.noDefinitions})\n`)
  } else if (envs === null) {
    checkRuns(parsed.runs, total, io, reported)
  } else {
    for (const [i, env] of envs.runs.entries()) {
      io.stdout(headingOf(env, i === 0))
      checkRuns(env.runs, total, io, reported)
    }
    if (checkEnvironmentsToc(envs.out, envs.names, io)) total.tocDiffers = true
  }
  let code = total.code
  const { labels, tocDiffers, pending } = total
  if (reportDefinitionProblems(reported, parsed.unknownKinds, io)) code = Math.max(code, 1)
  // 定義とコードの、次のシーンの食い違いも、--strict でなくても、落とす（SPEC 4.7 節、8.4 節。regressed には数えない）。
  // 組と environment をまたいで、コードから読んだつながりを足し合わせてから比べる（同じ食い違いは 1 度だけ）
  const mismatches = nextSceneMismatchesOf(total).map((x) => x.mismatch)
  if (reportNextSceneMismatches(mismatches, io)) code = Math.max(code, 1)
  // check は、規約の写しも見る（SPEC 8.3 節）。設定に rules があるか、既定の写し先に写しがあるときだけ。言語ごとに
  // （Java の写しは、code.backend が "java" のときだけ）
  for (const target of rules) {
    if (target.required || existsSync(target.file)) {
      if (!checkRules(target, io)) code = Math.max(code, 1)
    }
  }
  // スキルの写しも、同じ強さで見る（SPEC 8.10 節。設定に rules があるか、スキルのフォルダがあるときだけ）
  for (const skill of parsed.skills) {
    if (skillWanted(skill) && !checkSkill(skill, io)) code = Math.max(code, 1)
  }
  // CLAUDE.md の節も、規約の写しと同じ強さで見る（init.md の 8 節。印があるときだけ）
  for (const claude of parsed.claudes) {
    if (!checkClaude(claude, io)) code = Math.max(code, 1)
  }
  // 登録の表（SPEC 8.8 節）。生成の表は、ファイルがあるときだけ見る
  if (parsed.registry !== null && !checkRegistry(parsed.registry, io)) {
    code = Math.max(code, 1)
  }
  // バックエンドが Java なら、中立の形と、Java の道具が持つ層と骨組みも見る（SPEC 8.7 節。規約の写しと同じ強さ）
  if (parsed.java !== null && !checkJava(parsed.java, io)) code = Math.max(code, 1)
  // --strict: unchanged でないものか、目次の違い（無いを含む）があれば、1（SPEC 8.4 節）
  if (strict) {
    const reasons: string[] = []
    if ([...labels].some((l) => l !== "unchanged")) {
      reasons.push("some results are not unchanged (resolved, deviated, regressed)")
    }
    if (tocDiffers)
      reasons.push("the table of contents differs from the current diagrams (or is missing)")
    if (reportStrict(reasons, pending.size, io)) code = Math.max(code, 1)
  }
  // check は、訊かない（作り直すのは update。SPEC 8.4 節、8.5 節）
  return code
}

/** check の、全部の組を合わせた結果の、初めの値 */
const newCheckTotal = (): CheckTotal => ({
  code: 0,
  labels: new Set(),
  tocDiffers: false,
  pending: new Set(),
  nextScenes: new Map(),
  reports: [],
  unreadable: 0,
  diagrams: false,
  regressedUnread: []
})

/**
 * 定義の誤りを、まとめて言う（@next の誤り、同じ名前のシーン、どの定義にも無い種別、static authorizations の無い Scenario、
 * だれも始められないシーン、主語と architecture）。どれかがあれば true（--strict でなくても、落とす）
 */
function reportDefinitionProblems(
  reported: Reported,
  unknownKinds: readonly string[],
  io: Io
): boolean {
  let failed = false
  // 定義の @next の誤りは、図に違いが無くても、--strict でなくても、落とす（SPEC 4.7 節、8.4 節。regressed には数えない）
  // 同じ名前のシーン（SPEC 4.7 節。decisions/042）も、同じ通り道で言い、落とす。まとめの文は、分けて言う
  const twins = [...reported.next].filter((line) => line.includes(TWIN_SCENE_MARK)).length
  const nextErrors = reported.next.size - twins
  if (nextErrors > 0) {
    io.stderr(
      `[ERROR]: the definitions have @next errors (${nextErrors}; see the warnings above)\n`
    )
    io.stderr(
      `[HINT]: fix the annotations in the definitions (write @next on the source scene, with the name of the destination scene)\n`
    )
    failed = true
  }
  if (twins > 0) {
    io.stderr(
      `[ERROR]: the definitions have scenes with the same name (${twins}; see the warnings above)\n`
    )
    io.stderr(
      `[HINT]: if the processing differs, give the scenes different names (if it is the same, make it one scene and connect it with @next)\n`
    )
    failed = true
  }
  // どの定義の authorizations にも無い種別を書いたフロントも、落とす（projects.md の 8 節）
  for (const line of unknownKinds) io.stderr(`${line}\n`)
  if (unknownKinds.length > 0) failed = true
  // static authorizations の無い Scenario も、--strict でなくても、落とす（SPEC 4.12 節、8.4 節。@next の誤りとは別に数える）
  if (reported.authorizations.size > 0) {
    io.stderr(
      `[ERROR]: some Scenario classes have no static authorizations (${reported.authorizations.size}; see the warnings above)\n`
    )
    failed = true
  }
  // だれも始められないシーンも、--strict でなくても、落とす（SPEC 4.12.1 節。@next の誤りとは別に数える）
  if (reported.unstartable.size > 0) {
    io.stderr(
      `[ERROR]: the definitions have scenes nobody can start (${reported.unstartable.size}; see the warnings above)\n`
    )
    failed = true
  }
  // 主語が、設定の architecture と合わないシーンも、--strict でなくても、落とす（SPEC 4.10 節、8.4 節。違いの数には入れない）
  if (reported.architecture.size > 0) {
    io.stderr(
      `[ERROR]: some scenes have a subject that does not match the architecture in the config (${reported.architecture.size}; see the warnings above)\n`
    )
    io.stderr(`[HINT]: fix the subject in the scene name (or fix the architecture in the config)\n`)
    failed = true
  }
  return failed
}

/** 次のシーンの食い違いの 1 つと、その材料（SPEC 4.7 節） */
interface MismatchItem {
  readonly mismatch: NextSceneMismatch
  readonly input: NextScenesAccumulator
}

/** 組と environment をまたいで足し合わせた材料から、次のシーンの食い違いを、決まった順で */
function nextSceneMismatchesOf(total: CheckTotal): MismatchItem[] {
  return [...total.nextScenes.entries()]
    .sort(([a], [b]) => compareStrings(a, b))
    .flatMap(([, input]) => nextSceneMismatches(input).map((mismatch) => ({ mismatch, input })))
}

/** 次のシーンの食い違いを言う（SPEC 4.7 節）。あれば true */
function reportNextSceneMismatches(mismatches: readonly NextSceneMismatch[], io: Io): boolean {
  if (mismatches.length === 0) return false
  for (const m of mismatches) io.stderr(`[ERROR]: ${nextSceneMismatchText(m)}\n`)
  io.stderr(
    `[ERROR]: the definitions and the code disagree on next scenes (${mismatches.length})\n`
  )
  io.stderr(
    `[HINT]: make the code match the definitions; to change the scenario, fix @next in the definitions and check the diagram again\n`
  )
  return true
}

/**
 * --strict の誤りの行（SPEC 8.4 節）。reasons は、図と目次の理由（まだ書いていない印の理由は、pending から足す）。
 * 理由があれば、言って true
 */
function reportStrict(diagramReasons: readonly string[], pending: number, io: Io): boolean {
  const reasons = [...diagramReasons]
  // まだ書いていない印も、--strict だけが落とす（SPEC 8.4 節）
  if (pending > 0) reasons.push(`"not written yet" marks (${NOT_IMPLEMENTED}) remain (${pending})`)
  if (reasons.length === 0) return false
  io.stderr(`[ERROR]: --strict: ${reasons.join("; ")}\n`)
  if (diagramReasons.length > 0) {
    io.stderr(
      `[HINT]: run robustive update with the same arguments (without --strict), and commit the regenerated diagrams and table of contents\n`
    )
  }
  if (pending > 0)
    io.stderr(`[HINT]: write the parts not written yet, and remove the throws of the marks\n`)
  return true
}

/** check --project で、番号に入れなかった理由の種類（projects.md の 10.1 節） */
const OUTSIDE_CONTRACT = "the contract"
const OUTSIDE_DIAGRAMS = "the diagrams"
const OUTSIDE_BACKEND = "the backend"
const OUTSIDE_PARENT = "the parent"
const outsideFrontend = (name: string): string => `the frontend ${name}`

/** 道（絶対の道）を持つ側の、[INFO] の種類（約束の根、バックエンド、フロント、どれでもなければ親） */
function outsideKindOf(abs: string, roots: ProjectRoots): string {
  if (isInside(roots.contract, abs)) return OUTSIDE_CONTRACT
  if (isInside(roots.backend, abs)) return OUTSIDE_BACKEND
  const front = roots.frontends.find((f) => isInside(f, abs))
  return front === undefined ? OUTSIDE_PARENT : outsideFrontend(basename(front))
}

/** 番号に入れなかった理由の 1 行（projects.md の 10.1 節）。種類は、決まった順で */
function outsideNotice(kinds: ReadonlySet<string>, roots: ProjectRoots): string {
  const order = [
    OUTSIDE_CONTRACT,
    OUTSIDE_DIAGRAMS,
    OUTSIDE_BACKEND,
    ...roots.frontends.map((f) => outsideFrontend(basename(f))),
    OUTSIDE_PARENT
  ]
  const listed = order.filter((k) => kinds.has(k))
  return `[INFO]: problems outside this project do not fail it (${listed.join(", ")}); run \`robustive check\` in the folder of robustive.config.ts\n`
}

/**
 * 次のシーンの食い違いの、元のシーンが動く側（sceneSideOf。projects.md の 12 節。backend scaffold の分け方と同じ: 入口の候補の
 * あるアクターのシーンは、バックエンド）。決まらなければ null
 */
function mismatchSideOf(item: MismatchItem): "frontend" | "backend" | null {
  const { usecase } = item.input
  const { course, scene } = item.mismatch
  const def = usecase.scenes.find((s) => s.course === course && s.key === scene)
  if (def === undefined) return null
  if (backendScenesOf(usecase).has(`${course}/${scene}`)) return "backend"
  return sceneSideOf(def.subject, false)
}

/**
 * `check --project <名前>`（projects.md の 10 節、10.1 節）: 終わりの番号は、その側の検査だけで決める。番号に入れる理由の行は、
 * いつもの文で言い、入れない理由の行は言わない（あれば、終わりに [INFO] の 1 行）。フロントの名前なら、比べの文（木と数の行）と
 * 警告は、いつもの check と同じ（[pending] は、その根の下のものだけ）。バックエンドの名前なら、見出し、[pending] の木、数の行と、
 * バックエンドの持ち物の検査だけ
 */
function checkProjectView(
  parsed: ParsedOptions,
  project: ProjectChoice,
  strict: boolean,
  reported: Reported,
  io: Io
): number {
  const { roots } = project
  const envs = parsed.environments
  const backendView = project.side === "backend"
  const own = (file: string): boolean => isInside(project.root, resolve(file))
  const outside = new Set<string>()
  const quiet = quietIo(io)
  // バックエンドの見方は、組の流れの文を言わない。標準エラーは取っておき、番号に入れる理由の行（読めない組、定義の誤り）だけを言う
  const held: string[] = []
  const runIo: Io = backendView
    ? { ...io, stdout: () => undefined, stderr: (text) => void held.push(text) }
    : io
  const total = newCheckTotal()
  const scopeOf = (front: string | null): CheckScope => ({ pendingRoot: project.root, front })
  if (parsed.noDefinitions !== null) {
    runIo.stdout(`[INFO]: no use case definitions yet (${parsed.noDefinitions})\n`)
  } else if (envs === null) {
    checkRuns(parsed.runs, total, runIo, reported, scopeOf(basename(roots.frontend)))
  } else {
    for (const [i, env] of envs.runs.entries()) {
      runIo.stdout(headingOf(env, i === 0))
      const front =
        env.side === "backend"
          ? null
          : env.side === "frontend"
            ? env.name
            : basename(roots.frontend)
      checkRuns(env.runs, total, runIo, reported, scopeOf(front))
    }
    if (checkEnvironmentsToc(envs.out, envs.names, quiet)) total.tocDiffers = true
  }
  if (backendView) {
    // 見出し、ドメインの木（ユースケースごとに 1 度、[pending] の行と、自分の根の新しい読めなかった式）、数の行
    io.stdout(projectHeading("backend", project.name, true))
    io.stdout(formatPendingOnly(total.reports))
  }
  let code = 0
  // 読めない組（定義、設定、tsconfig、源）: どの見方でも、番号に入れる
  if (total.unreadable > 0) code = 1
  if (backendView) {
    // 読めない組があれば、取っておいた文を全部（理由が、その中にある）。無ければ、定義の誤りの行だけ
    const counted = new Set([
      ...reported.next,
      ...reported.authorizations,
      ...reported.unstartable,
      ...reported.architecture
    ])
    for (const text of held) if (total.unreadable > 0 || counted.has(text)) io.stderr(text)
  }
  // 定義の誤り: どの見方でも、番号に入れる
  if (reportDefinitionProblems(reported, parsed.unknownKinds, io)) code = 1
  // 次のシーンの食い違い: 元のシーンが動く側で分ける
  const mine: NextSceneMismatch[] = []
  for (const item of nextSceneMismatchesOf(total)) {
    const side = mismatchSideOf(item)
    if (side === null || side === project.side) mine.push(item.mismatch)
    else if (side === "backend") outside.add(OUTSIDE_BACKEND)
    else {
      const names = roots.frontends.map((f) => basename(f)).filter((n) => item.input.fronts.has(n))
      for (const n of names.length > 0 ? names : roots.frontends.map((f) => basename(f)))
        outside.add(outsideFrontend(n))
    }
  }
  if (reportNextSceneMismatches(mine, io)) code = 1
  // 図の誤り（重なり、読めない図のファイル、図の違いの regressed）: 番号に入れない
  if (total.diagrams) outside.add(OUTSIDE_DIAGRAMS)
  // 新しい読めなかった式: 式のあるファイルの根で分ける
  for (const file of total.regressedUnread) {
    if (own(file)) code = 1
    else outside.add(outsideKindOf(file, roots))
  }
  // 規約の写し、スキル、CLAUDE.md の節: その側の根のものだけ、番号に入れる（ほかは、言わずに見る）
  const rulesOf = (target: RulesTarget): void => {
    if (!(target.required || existsSync(target.file))) return
    if (own(target.file)) {
      if (!checkRules(target, io)) code = 1
    } else if (!checkRules(target, quiet)) outside.add(outsideKindOf(resolve(target.file), roots))
  }
  const skillOf = (skill: SkillTarget): void => {
    if (!skillWanted(skill)) return
    if (own(skill.dir)) {
      if (!checkSkill(skill, io)) code = 1
    } else if (!checkSkill(skill, quiet)) outside.add(outsideKindOf(resolve(skill.dir), roots))
  }
  const claudeOf = (claude: ClaudeTarget): void => {
    if (own(claude.file)) {
      if (!checkClaude(claude, io)) code = 1
    } else if (!checkClaude(claude, quiet)) outside.add(outsideKindOf(resolve(claude.file), roots))
  }
  // 登録の表と、種別を並べたフロントの、無い choreography のファイル（projects.md の 6 節）: 話のファイルの根で分ける
  // （バックエンドの根には、表が無い）
  const registry = (): void => {
    if (parsed.registry === null) return
    const problems = [
      ...registryProblemsOf(parsed.registry),
      ...missingFrontendChoreographiesOf(parsed.registry)
    ]
    for (const problem of problems) {
      if (problem.path !== null && own(problem.path)) {
        io.stderr(problem.text)
        code = 1
      } else {
        outside.add(
          problem.path === null ? OUTSIDE_CONTRACT : outsideKindOf(resolve(problem.path), roots)
        )
      }
    }
  }
  if (backendView) {
    // バックエンドの持ち物（中立の形から作った Java の層と骨組み、Java の規約の写し、節、スキルの順）
    if (parsed.java !== null && !checkJavaForBackend(parsed.java, roots, io, outside)) code = 1
    for (const target of parsed.rules) rulesOf(target)
    for (const claude of parsed.claudes) claudeOf(claude)
    for (const skill of parsed.skills) skillOf(skill)
    registry()
  } else {
    for (const target of parsed.rules) rulesOf(target)
    for (const skill of parsed.skills) skillOf(skill)
    for (const claude of parsed.claudes) claudeOf(claude)
    registry()
    if (parsed.java !== null && !checkJavaForFrontend(parsed.java, project, io, outside)) code = 1
  }
  // --strict: 図と目次の違いは、番号に入れない。まだ書いていない印は、その側の根の下の数
  if (strict) {
    if ([...total.labels].some((l) => l !== "unchanged") || total.tocDiffers) {
      outside.add(OUTSIDE_DIAGRAMS)
    }
    if (reportStrict([], total.pending.size, io)) code = 1
  }
  if (outside.size > 0) io.stdout(outsideNotice(outside, roots))
  return code
}

/** environment か、フロントかバックエンド（フロントが 2 つ以上のとき）の、見出しの 1 行 */
const headingOf = (env: EnvironmentRun, first: boolean): string =>
  env.side === undefined
    ? environmentHeading(env.name, first)
    : projectHeading(env.side, env.name, first)

/** check の、全部の組を合わせた結果（--strict に使う） */
interface CheckTotal {
  code: number
  readonly labels: Set<DiffLabel>
  tocDiffers: boolean
  /** まだ書いていない印の鍵（ファイルと印ごとに 1 つ。組と environment をまたいで、重ねない。projects.md の 10.1 節） */
  readonly pending: Set<string>
  /** 次のシーンの食い違いを比べる材料（鍵は `<ユースケース>\0<定義のファイル>`。SPEC 4.7 節） */
  readonly nextScenes: Map<string, NextScenesAccumulator>
  /** 全部の組の、ユースケースごとの結果（check --project のバックエンドの見方が、[pending] の木を作る） */
  readonly reports: ComparisonReport[]
  /** 読めなかった組の数（check --project が、番号に入れる） */
  unreadable: number
  /** 図の誤り（重なり、読めない図のファイル、図の違いの regressed）があるか（check --project が、番号に入れない） */
  diagrams: boolean
  /** 新しい読めなかった式のあるファイル（絶対の道。check --project が、式のあるファイルの根で分ける） */
  readonly regressedUnread: string[]
}

/** 1 つのユースケースの、次のシーンの食い違いを比べる材料（組と environment をまたいで、足す） */
interface NextScenesAccumulator {
  readonly usecase: UsecaseDef
  readonly facts: UsecaseFacts[]
  readonly pending: Set<string>
  unread: boolean
  /** check --project で、このユースケースを流したフロントの名前（フロントで動くシーンの食い違いを、どのフロントのものと言うか） */
  readonly fronts: Set<string>
}

/** check --project の、組の流し方（projects.md の 10 節、10.1 節） */
interface CheckScope {
  /** [pending] の行を、この根（絶対の道）の下のファイルのものだけにする */
  readonly pendingRoot: string
  /** この組の流れのフロントの名前（バックエンドの流れなら null） */
  readonly front: string | null
}

/** 何も言わない出口 */
const quietIo = (io: Io): Io => ({ ...io, stdout: () => undefined, stderr: () => undefined })

/**
 * check を、組ごとに流し、結果を total に足す。比べの文は、全部の組を比べてから、ドメインごとの木で 1 度だけ言う（SPEC 8.4 節。
 * 数の行と直し方の 1 行も 1 度だけ。environment があれば、environment ごと）。そのあとに、組ごとに、目次の違い、
 * 赤くしたものの一覧、読めなかった式を言う
 */
function checkRuns(
  runs: readonly GenerateOptions[],
  total: CheckTotal,
  io: Io,
  reported: Reported,
  /** check --project の流し方（projects.md の 10 節）。null なら、いつもの check */
  scope: CheckScope | null = null
): void {
  const parts: CheckPart[] = []
  for (const options of runs) {
    const part = check(options, io, reported, total.nextScenes, scope)
    if (part === null) {
      total.code = Math.max(total.code, 1)
      total.unreadable++
    } else parts.push(part)
  }
  const reports = parts.flatMap((p) => p.reports)
  total.reports.push(...reports)
  io.stdout(formatComparison(reports, io.color === true))
  const counts = comparisonCounts(reports.map((r) => r.comparison))
  // check --project では、update を案内しない（図を作り直すのは、親のコーディネーター。projects.md の 10.1 節）
  if (scope === null && (counts.resolved > 0 || counts.deviated > 0)) io.stdout(`${UPDATE_HINT}\n`)
  for (const part of parts) {
    for (const r of part.reports) total.labels.add(r.comparison.label)
    if (part.after()) total.tocDiffers = true
    for (const key of part.pending) total.pending.add(key)
    if (part.failed || part.diagramRegressed) total.diagrams = true
    total.regressedUnread.push(...part.regressedUnread)
    const regressed = part.reports.some((r) => r.comparison.label === "regressed")
    total.code = Math.max(total.code, part.failed || regressed ? 1 : 0)
  }
}

/** 規約の写し先（SPEC 8.3 節）。種類ごとに 1 つ */
interface RulesTarget {
  readonly language: RulesLanguage
  /** 写す文の言語（英語の版があるのは、定義のための規約だけ。ほかは、いつも日本語） */
  readonly text: TextLanguage
  /** 写しのファイル（流したフォルダから見た道。外なら、絶対の道） */
  readonly file: string
  /** 写しの頭の paths:（その種類の rules.paths。定義のための規約は、書かなければ usecases から）。無ければ undefined */
  readonly paths: readonly string[] | undefined
  /** 設定に欄 rules があるか（あれば、check は、写しが無くても見る） */
  readonly required: boolean
}

/** 写し先と、スキルの置き場の根（設定のファイルのあるフォルダ。無ければ、流したフォルダ） */
const rulesBaseOf = (configPath: string | null, io: Io): string =>
  configPath !== null ? dirname(resolve(configPath)) : resolve(io.cwd?.() ?? process.cwd())

/** 流したフォルダから見た道（外なら、絶対の道） */
const shown = (abs: string): string => relative(process.cwd(), abs) || abs

/**
 * 定義のための規約の、書かなかったときの paths:（SPEC 8.10 節。案）。設定の usecases がフォルダなら、その下の全部の `.ts`。
 * ファイルの並びなら、その並び。設定が無ければ、無し（いつも読まれる）
 */
function definitionsPathsOf(config: LoadedConfig | null): readonly string[] | undefined {
  if (config === null) return undefined
  const { usecases } = config
  if (typeof usecases !== "string") return usecases.length > 0 ? usecases : undefined
  const folder = usecases.replace(/\/+$/, "")
  return [`${folder === "" ? "." : folder}/**/*.ts`]
}

/**
 * 写し先を決める。設定のファイルのあるフォルダ（無ければ、流したフォルダ）から見た、rules.out（既定は .claude/rules）。
 * TypeScript の写しと、定義のための規約の写しは、いつも。Java の写しは、設定の code.backend が "java" のときだけ
 * （SPEC 8.3 節、4.11 節、8.10 節）。定義のための規約は、設定の language の版を写す
 */
function rulesTargetsOf(
  configPath: string | null,
  config: LoadedConfig | null,
  io: Io
): RulesTarget[] {
  if (configPath !== null && config !== null) {
    const roots = projectRootsAt(configPath, config)
    if (roots !== null) return projectRulesTargetsOf(roots, config)
  }
  const base = rulesBaseOf(configPath, io)
  const out = config?.rules?.out ?? DEFAULT_RULES_OUT
  const languages: RulesLanguage[] =
    config?.code?.backend === "java"
      ? ["typescript", "java", "definitions"]
      : ["typescript", "definitions"]
  const text = config?.language ?? "ja"
  return languages.map((language) => {
    const abs = join(isAbsolute(out) ? out : join(base, out), RULES_FILES[language])
    const given = config?.rules?.paths?.[language]
    return {
      language,
      text: rulesTextLanguage(language, text),
      file: shown(abs),
      paths: language === "definitions" && given === undefined ? definitionsPathsOf(config) : given,
      required: config?.rules !== undefined
    }
  })
}

/**
 * projects を書いた形の写し先（projects.md の 9.1 節）: 実装の規約はフロントの根ごと（設定に書いた順）、Java の規約は
 * バックエンドの根、ドメインの規約は親（設定のフォルダ）の `.claude/rules/`。`paths:` は、写しのある根から見た道（ドメインの
 * 規約の既定は、親から見た約束の根の `src/domain` の下。書けば、書いたとおり）。約束の根には、何も置かない
 */
function projectRulesTargetsOf(roots: ProjectRoots, config: LoadedConfig): RulesTarget[] {
  const text = config.language ?? "ja"
  const target = (
    language: RulesLanguage,
    root: string,
    paths: readonly string[]
  ): RulesTarget => ({
    language,
    text: rulesTextLanguage(language, text),
    file: shown(join(root, DEFAULT_RULES_OUT, RULES_FILES[language])),
    paths: config.rules?.paths?.[language] ?? paths,
    required: config.rules !== undefined
  })
  return [
    ...roots.frontends.map((f) => target("typescript", f, PROJECT_RULES_PATHS.typescript)),
    target("java", roots.backend, PROJECT_RULES_PATHS.java),
    target(
      "definitions",
      roots.config,
      projectDefinitionsPaths(relativeFrom(roots.config, roots.contract))
    )
  ]
}

/**
 * projects を書いた形で、親の `.claude/rules/` に残る、前の形の実装の規約の写し（`robustive-typescript.md`、`robustive-java.md`）を、
 * 消すように 1 行ずつ知らせる（projects.md の 9.1 節。道具は、消さない。符号は変えない）。ドメインの規約の写しは、親が正しい
 * 置き場なので、言わない。名前が合っても、道具の写しの印（生成物のコメント）の無いファイル（プロダクトが手で書いた規約）は、
 * 言わない。projects が無ければ、何もしない
 */
function warnLegacyRules(configPath: string | null, config: LoadedConfig | null, io: Io): void {
  if (configPath === null || config === null || projectRootsAt(configPath, config) === null) return
  const dir = join(dirname(resolve(configPath)), DEFAULT_RULES_OUT)
  let names: string[]
  try {
    names = readdirSync(dir)
  } catch {
    return
  }
  const legacy = new Set([RULES_FILES.typescript, RULES_FILES.java])
  const copies = names.filter((n) => {
    if (!legacy.has(n)) return false
    try {
      return isRulesCopyText(readFileSync(join(dir, n), "utf8"))
    } catch {
      return false
    }
  })
  for (const name of copies.sort(compareStrings)) {
    io.stderr(
      `[WARN]: ${shown(join(dir, name))}: a rules copy from before projects remains; remove it (with projects, the rules copies are under the root of each project)\n`
    )
  }
}

/** 写しの、あるべき中身 */
function rulesTextOf(target: RulesTarget, io: Io): string {
  return rulesCopy(
    (io.rulesSource ?? packageRules)(target.language, target.text),
    target.paths,
    target.text
  )
}

/** 英語を選んでも日本語のまま写す、実装の書き方の規約の写し（SPEC 8.10 節。定義のための規約は、英語がある） */
const japaneseOnlyCopies = (targets: readonly RulesTarget[]): string[] => [
  ...new Set(targets.filter((t) => t.language !== "definitions").map((t) => basename(t.file)))
]

/** 規約の写しを見る。無い、違う、は、落とす（書き換えない） */
function checkRules(target: RulesTarget, io: Io): boolean {
  const expected = rulesTextOf(target, io)
  if (!existsSync(target.file)) {
    io.stderr(`[ERROR]: ${target.file}: no rules copy\n`)
    io.stderr(`[HINT]: run robustive rules sync\n`)
    return false
  }
  if (readFileSync(target.file, "utf8") !== expected) {
    io.stderr(`[ERROR]: ${target.file}: the rules copy differs from the current rules text\n`)
    io.stderr(`[HINT]: run robustive rules sync\n`)
    return false
  }
  io.stdout(`[ok]: ${target.file}\n`)
  return true
}

/**
 * 規約を写す。中身が同じなら、書かない。作ったら "gen"、今あるものを書き換えたら "rewrite"、同じなら "exists"。書けなければ、
 * 誤りを言って null（rules sync と init が使う）
 */
function writeRules(target: RulesTarget, io: Io): "gen" | "rewrite" | "exists" | null {
  const expected = rulesTextOf(target, io)
  const before = existsSync(target.file)
  if (before && readFileSync(target.file, "utf8") === expected) return "exists"
  try {
    mkdirSync(dirname(target.file), { recursive: true })
    writeFileSync(target.file, expected, "utf8")
  } catch (e) {
    io.stderr(`[ERROR]: ${target.file}: cannot write (${errorCode(e)})\n`)
    return null
  }
  return before ? "rewrite" : "gen"
}

/** rules sync の、規約の写し 1 つ（書いたら [gen]、同じなら [exists]） */
function syncRules(target: RulesTarget, io: Io): number {
  const label = writeRules(target, io)
  if (label === null) return 1
  io.stdout(`[${label === "exists" ? "exists" : "gen"}]: ${target.file}\n`)
  return 0
}

/** スキルの写し（SPEC 8.10 節） */
interface SkillTarget {
  /** スキルのフォルダ（流したフォルダから見た道。外なら、絶対の道） */
  readonly dir: string
  /** 写す文の言語（設定の language） */
  readonly text: TextLanguage
  /** 設定に欄 rules があるか（あれば、check は、写しが無くても見る） */
  readonly required: boolean
  /** スキルの役目（projects.md の 9.3 節。projects を書かない形は single） */
  readonly role: SkillRole
}

/**
 * スキルの置き場（SPEC 8.10 節。案）: 設定のファイルのあるフォルダ（無ければ、流したフォルダ）の `.claude/skills/robustive`。
 * 決まった置き場（Claude Code が読むのは `.claude/skills/` の下なので、規約の写し先 rules.out には合わせない）
 */
function skillTargetOf(
  configPath: string | null,
  config: LoadedConfig | null,
  io: Io
): SkillTarget {
  return {
    dir: shown(join(rulesBaseOf(configPath, io), SKILL_DIR)),
    text: config?.language ?? "ja",
    required: config?.rules !== undefined,
    role: "single"
  }
}

/**
 * スキルの写し先の全部（rules sync、rules check、check）。projects を書いた形では、役目ごとの根（projects.md の 9.3 節）:
 * 親の `robustive/`（コーディネーター）、フロントの根ごとの `robustive-frontend/`、バックエンドの根の `robustive-backend/`
 */
function skillTargetsOf(
  configPath: string | null,
  config: LoadedConfig | null,
  io: Io
): SkillTarget[] {
  const roots = configPath === null || config === null ? null : projectRootsAt(configPath, config)
  if (roots === null || config === null) return [skillTargetOf(configPath, config, io)]
  const target = (root: string, role: SkillRole): SkillTarget => ({
    dir: shown(join(root, SKILL_DIRS[role])),
    text: config.language ?? "ja",
    required: config.rules !== undefined,
    role
  })
  return [
    target(roots.config, "coordinator"),
    ...roots.frontends.map((f) => target(f, "frontend")),
    target(roots.backend, "backend")
  ]
}

/** スキルのファイルごとの、道と、あるべき中身（SKILL_FILES の順） */
function skillFilesOf(target: SkillTarget, io: Io): { file: string; text: string }[] {
  const source = (io.skillSource ?? packageSkill)(target.text, target.role)
  return SKILL_FILES_OF[target.role].map((name) => ({
    file: join(target.dir, name),
    text: skillCopy(source, source.files[name] ?? "", target.text)
  }))
}

/**
 * スキルを写す（rules sync と init）。ファイルごとに、中身が同じなら書かない。写し先にある、道具の知らないファイルは、消さない。
 * ファイルごとの結果（作った gen、書き換えた rewrite、同じ exists）。書けなければ、誤りを言って、その行は null
 */
function writeSkill(
  target: SkillTarget,
  io: Io
): { file: string; label: "gen" | "rewrite" | "exists" | null }[] {
  return skillFilesOf(target, io).map(({ file, text }) => {
    const before = existsSync(file)
    if (before && readFileSync(file, "utf8") === text) return { file, label: "exists" }
    try {
      mkdirSync(dirname(file), { recursive: true })
      writeFileSync(file, text, "utf8")
    } catch (e) {
      io.stderr(`[ERROR]: ${file}: cannot write (${errorCode(e)})\n`)
      return { file, label: null }
    }
    return { file, label: before ? "rewrite" : "gen" }
  })
}

/** rules sync の、スキルの写し（ファイルごとに、書いたら [gen]、同じなら [exists]。規約の写しと同じ言い方） */
function syncSkill(target: SkillTarget, io: Io): number {
  let code = 0
  for (const { file, label } of writeSkill(target, io)) {
    if (label === null) code = 1
    else io.stdout(`[${label === "exists" ? "exists" : "gen"}]: ${file}\n`)
  }
  return code
}

/**
 * rules check と check の、スキルの写し: ファイルごとに、rules sync の作るものと 1 バイトも違わないかを見る（規約の写しと同じ
 * 言い方・強さ。無い、違う、は、落とす）。全部が合えば、フォルダを 1 行で言う。書き換えない
 */
function checkSkill(target: SkillTarget, io: Io): boolean {
  let ok = true
  for (const { file, text } of skillFilesOf(target, io)) {
    if (!existsSync(file)) {
      io.stderr(`[ERROR]: ${file}: no skill copy\n`)
      ok = false
    } else if (readFileSync(file, "utf8") !== text) {
      io.stderr(`[ERROR]: ${file}: the skill copy differs from the current skill text\n`)
      ok = false
    }
  }
  if (!ok) {
    io.stderr(`[HINT]: run robustive rules sync\n`)
    return false
  }
  io.stdout(`[ok]: ${target.dir}/\n`)
  return true
}

/** check が、スキルの写しを見るか（設定に rules があるか、スキルのフォルダがあるとき。規約の写しと同じ考え方） */
const skillWanted = (target: SkillTarget): boolean => target.required || existsSync(target.dir)

/** CLAUDE.md の節（init.md の 8 節。projects を書いた形は projects.md の 9.2 節）の置き場と、中身 */
interface ClaudeTarget {
  /** CLAUDE.md（流したフォルダから見た道。外なら、絶対の道） */
  readonly file: string
  /** 節の文（印を含む） */
  readonly section: string
  /** 節の言葉（設定の language） */
  readonly language: InitLanguage
  /** 印が壊れているときの文（`[ERROR]: ` のあと） */
  readonly broken: string
}

/**
 * CLAUDE.md の節の置き場（設定のファイルのあるフォルダの CLAUDE.md）と、中身の材料（設定と、その根のパッケージマネージャ）。道は、設定のファイルのあるフォルダから見たもの（設定に書いたとおり）
 */
function claudeTargetOf(
  configPath: string,
  config: LoadedConfig
): ClaudeTarget & { readonly input: ClaudeSectionInput } {
  const root = dirname(resolve(configPath))
  const code = config.code ?? {}
  const java = code.backend === "java" ? (code.java ?? {}) : null
  const rulesOut = (config.rules?.out ?? DEFAULT_RULES_OUT).replace(/\/+$/, "")
  const languages: RulesLanguage[] =
    java !== null ? ["typescript", "java", "definitions"] : ["typescript", "definitions"]
  const abs = join(root, CLAUDE_FILE)
  // 土台のファイルの有り無し（設定のファイルのあるフォルダから見た道）。あれば、その道。無ければ null
  const present = (p: string): string | null =>
    existsSync(isAbsolute(p) ? p : join(root, p)) ? p : null
  const input: ClaudeSectionInput = {
    language: config.language ?? "ja",
    command: toolCommandOf(packageManagerAt(root)),
    usecases: typeof config.usecases === "string" ? [config.usecases] : [...config.usecases],
    out: config.out,
    behaviors: code.behaviors ?? CODE_DEFAULTS.behaviors,
    frontendChoreographies: code.frontendChoreographies ?? CODE_DEFAULTS.frontendChoreographies,
    backendChoreographies:
      java !== null ? null : (code.backendChoreographies ?? CODE_DEFAULTS.backendChoreographies),
    java:
      java === null
        ? null
        : {
            contract: java.contract ?? JAVA_DEFAULTS.contract,
            domainGenerated: java.domainGenerated ?? JAVA_DEFAULTS.domainGenerated,
            implementationGenerated:
              java.implementationGenerated ?? JAVA_DEFAULTS.implementationGenerated,
            implementationMain: java.implementationMain ?? JAVA_DEFAULTS.implementationMain,
            // Usecase API（init が置く。java-usecase-api.md の 1 節）。そのフォルダがあるときだけ
            usecaseApi: present(
              [
                java.implementationMain ?? JAVA_DEFAULTS.implementationMain,
                ...backendPackageOf(config)
              ].join("/")
            ),
            buildRoot: javaBuildRootOf(java.implementationMain ?? JAVA_DEFAULTS.implementationMain)
          },
    // 土台の置き場（init.md の 6 節。設定で変わらない。試験の支えは、設定の code.tests.scenarioSupport）。
    // 無いファイルの行は、出さない（init.md の 8 節）。口は、設定の code.backendApi を書けば、その道（有り無しは見ない）
    actors: present(BASE_FILES.actors),
    endpoints: present(BASE_FILES.endpoints),
    httpBackendPort: present(BASE_FILES.httpBackendPort),
    usecaseApi: java !== null ? null : (code.backendApi ?? present(BASE_FILES.usecaseApi)),
    actorResolver: java !== null ? null : (code.actorResolver ?? null),
    scenarioSupport:
      java !== null
        ? null
        : present(
            (code.tests === undefined || code.tests === "beside"
              ? undefined
              : code.tests.scenarioSupport) ?? CODE_DEFAULTS.scenarioSupport
          ),
    repositories: java !== null ? null : INIT_DEPENDENCIES,
    rules: languages.map((l) => `${rulesOut}/${RULES_FILES[l]}`),
    skill: SKILL_DIR
  }
  return {
    file: relative(process.cwd(), abs) || abs,
    input,
    section: claudeSection(input),
    language: input.language ?? "ja",
    broken: CLAUDE_BROKEN_MESSAGE
  }
}

/** Gradle を流すフォルダ（手で書く層のフォルダが `<根>/implementation/src/main/java` の形なら、その根。ほかは null） */
const javaBuildRootOf = (implementationMain: string): string | null => {
  const suffix = "/implementation/src/main/java"
  const p = implementationMain.replace(/\/+$/, "")
  return p.endsWith(suffix) ? p.slice(0, -suffix.length) || "." : null
}

/**
 * Usecase API の置き場（`<basePackage>.implementation.backend`。init が置く。java-usecase-api.md の 1 節）の、手で書く層の
 * フォルダから見た道の区切り
 */
const backendPackageOf = (config: LoadedConfig): string[] => [
  ...(config.code?.java?.basePackage ?? JAVA_DEFAULTS.basePackage).split("."),
  "implementation",
  "backend"
]

/** 道を、`/` 区切りの、from から見た相対の道にする（どちらも絶対の道。同じなら `.`） */
const relativeFrom = (from: string, to: string): string =>
  relative(from, to).split(sep).join("/") || "."

/**
 * CLAUDE.md の節の置き場の全部（rules sync、rules check、check）。projects を書かない形は、設定のファイルのあるフォルダの 1 つ。
 * projects を書いた形は、親（コーディネーター）、フロントの根ごと、バックエンドの根（projects.md の 9.2 節。約束の根には
 * 置かない）。どれも、印があるときだけ、作り直す・古さを見る
 */
function claudeTargetsOf(configPath: string, config: LoadedConfig): ClaudeTarget[] {
  const roots = projectRootsAt(configPath, config)
  if (roots === null) return [claudeTargetOf(configPath, config)]
  const base = roots.config
  const language = config.language ?? "ja"
  const pm = packageManagerAt(base)
  const configFile = basename(configPath)
  const declared = config.declared ?? config
  const fronts = frontendsOf(declared)
  const frontConfigs = frontendConfigsOf(config)
  const multi = fronts.length >= 2
  const code = config.code ?? {}
  const java = code.java ?? {}
  /** 設定のフォルダから見た道（設定に書いたとおり）を、絶対の道に */
  const abs = (p: string): string => resolve(base, p)
  const usecases = typeof config.usecases === "string" ? [config.usecases] : [...config.usecases]
  const contract = java.contract ?? JAVA_DEFAULTS.contract
  const domainGenerated = java.domainGenerated ?? JAVA_DEFAULTS.domainGenerated
  const implementationGenerated =
    java.implementationGenerated ?? JAVA_DEFAULTS.implementationGenerated
  const implementationMain = java.implementationMain ?? JAVA_DEFAULTS.implementationMain
  const implementationTest = java.implementationTest ?? JAVA_DEFAULTS.implementationTest
  const domainMain = java.domainMain ?? JAVA_DEFAULTS.domainMain
  const rulesOf = (root: string, language: RulesLanguage): string =>
    join(root, DEFAULT_RULES_OUT, RULES_FILES[language])
  const definitionsRules = rulesOf(base, "definitions")
  const nameOf = (root: string): string => basename(root)
  const checkOf = (root: string): ReturnType<typeof childCommandOf> =>
    childCommandOf(pm, relativeFrom(root, base), configFile, nameOf(root))
  const target = (root: string, section: string): ClaudeTarget => {
    const file = join(root, CLAUDE_FILE)
    const shownFile = shown(file)
    return {
      file: shownFile,
      section,
      language,
      broken:
        root === base
          ? CLAUDE_BROKEN_MESSAGE
          : CLAUDE_BROKEN_MESSAGE.replace(/^CLAUDE\.md/, shownFile)
    }
  }
  const parent = coordinatorSection({
    language,
    command: toolCommandOf(pm),
    projects: [
      { role: "contract", folder: relativeFrom(base, roots.contract), kinds: null },
      ...fronts.map((f, i) => ({
        role: "frontend" as const,
        folder: relativeFrom(base, roots.frontends[i] ?? roots.frontend),
        kinds: f.kinds
      })),
      { role: "backend", folder: relativeFrom(base, roots.backend), kinds: null }
    ],
    usecases,
    out: config.out,
    contract,
    javaGenerated: [domainGenerated, implementationGenerated],
    children: [...roots.frontends, roots.backend].map((root) => ({
      folder: relativeFrom(base, root),
      command: checkOf(root).command
    })),
    rules: {
      definitions: relativeFrom(base, definitionsRules),
      typescript: roots.frontends.map((f) => relativeFrom(base, rulesOf(f, "typescript"))),
      java: relativeFrom(base, rulesOf(roots.backend, "java"))
    },
    skills: [
      SKILL_DIRS.coordinator,
      ...roots.frontends.map((f) => relativeFrom(base, join(f, SKILL_DIRS.frontend))),
      relativeFrom(base, join(roots.backend, SKILL_DIRS.backend))
    ]
  })
  /** 土台のファイル（あるときだけ、その道） */
  const present = (from: string, file: string): string[] =>
    existsSync(file) ? [relativeFrom(from, file)] : []
  const frontTargets = roots.frontends.map((root, i) => {
    const fc = frontConfigs[i] ?? config
    const fcode = fc.code ?? {}
    const from = (p: string): string => relativeFrom(root, abs(p))
    const layout: { key: LayoutKey; paths: string[] }[] = [
      { key: "usecases", paths: usecases.map(from) },
      { key: "behavior", paths: [from(fcode.behaviors ?? CODE_DEFAULTS.behaviors)] },
      {
        key: "frontendChoreography",
        paths: [from(fcode.frontendChoreographies ?? CODE_DEFAULTS.frontendChoreographies)]
      },
      { key: "actors", paths: present(root, join(roots.contract, BASE_FILES.actors)) },
      { key: "endpointsBase", paths: present(root, join(root, BASE_FILES.endpoints)) },
      // フロントの届け口（init が置く。java-usecase-api.md の 9 節）。そのファイルがあるときだけ
      { key: "httpBackendPort", paths: present(root, join(root, BASE_FILES.httpBackendPort)) },
      {
        key: "diagrams",
        paths: [relativeFrom(root, multi ? join(abs(config.out), nameOf(root)) : abs(config.out))]
      }
    ]
    return target(
      root,
      frontendSection({
        language,
        name: nameOf(root),
        up: relativeFrom(root, base),
        kinds: multi ? (fronts[i]?.kinds ?? null) : null,
        check: checkOf(root),
        usecases: usecases.map(from),
        layout: layout.filter((l) => l.paths.length > 0),
        generated: ["*.generated.ts"],
        rules: relativeFrom(root, rulesOf(root, "typescript")),
        definitionsRules: relativeFrom(root, definitionsRules),
        skill: SKILL_DIRS.frontend
      })
    )
  })
  const back = roots.backend
  const fromBack = (p: string): string => relativeFrom(back, abs(p))
  const backTarget = target(
    back,
    backendSection({
      language,
      name: nameOf(back),
      up: relativeFrom(back, base),
      kinds: null,
      check: checkOf(back),
      usecases: usecases.map(fromBack),
      layout: (
        [
          { key: "usecases", paths: usecases.map(fromBack) },
          { key: "contract", paths: [fromBack(contract)] },
          { key: "javaMain", paths: [fromBack(implementationMain)] },
          // Usecase API（init が置く。java-usecase-api.md の 1 節）。そのフォルダがあるときだけ
          {
            key: "usecaseApi",
            paths: present(back, join(abs(implementationMain), ...backendPackageOf(config)))
          },
          { key: "javaTest", paths: [fromBack(implementationTest)] },
          { key: "domainMain", paths: [fromBack(domainMain)] },
          {
            key: "javaGenerated",
            paths: [fromBack(domainGenerated), fromBack(implementationGenerated)]
          },
          { key: "diagrams", paths: [fromBack(config.out)] }
        ] satisfies { key: LayoutKey; paths: string[] }[]
      ).filter((l) => l.paths.length > 0),
      generated: [
        `${fromBack(domainGenerated)}/`,
        `${fromBack(implementationGenerated)}/`,
        fromBack(contract)
      ],
      rules: relativeFrom(back, rulesOf(back, "java")),
      definitionsRules: relativeFrom(back, definitionsRules),
      skill: SKILL_DIRS.backend
    })
  )
  return [target(base, parent), ...frontTargets, backTarget]
}

/**
 * init が置く土台と見本の置き場（init.md の 6 節、7 節）。道は、プロダクトの根（設定のファイルのあるフォルダ）から見た、
 * `/` 区切りのもの。設定の usecases がフォルダでなければ、一覧と指示の型は、既定の置き場（`src/domain/usecases`）
 */
function initBaseOf(
  root: string,
  config: LoadedConfig
): { options: InitBaseOptions; example: InitExamplePaths } {
  const fromRoot = (p: string): string =>
    normalizePath(isAbsolute(p) ? relative(root, p).split(sep).join("/") : p)
  const code = config.code ?? {}
  const tests = code.tests
  const support = tests === undefined || tests === "beside" ? undefined : tests.scenarioSupport
  const usecases = typeof config.usecases === "string" ? config.usecases : INIT_USECASES
  const signIn = signInOf(config.subjects?.actors)
  const options: InitBaseOptions = {
    language: config.language ?? "ja",
    backend: code.backend ?? "typescript",
    ...(signIn.length > 0 ? { signIn } : {}),
    paths: {
      usecases: fromRoot(usecases),
      frontendChoreographies: fromRoot(
        code.frontendChoreographies ?? CODE_DEFAULTS.frontendChoreographies
      ),
      backendChoreographies: fromRoot(
        code.backendChoreographies ?? CODE_DEFAULTS.backendChoreographies
      ),
      scenarioSupport: fromRoot(support ?? CODE_DEFAULTS.scenarioSupport)
    }
  }
  const paths = scaffoldPathsOf(
    config,
    (p) => (isAbsolute(p) ? p : join(root, p)),
    null
  )(EXAMPLE_DOMAIN, EXAMPLE_USECASE)
  return {
    options,
    example: {
      behavior: fromRoot(paths.behavior),
      frontendChoreography: fromRoot(paths.frontendChoreography),
      backendChoreography: fromRoot(paths.backendChoreography),
      behaviorSpec: fromRoot(paths.behaviorSpec)
    }
  }
}

/**
 * init が置く Java の土台の材料（java-usecase-api.md の 1 節、3 節）。javaRoot は、プロダクトの根から見た Java の根（1 つの
 * フォルダの形では `java`、分けた形ではバックエンドの根）
 */
function initJavaOptionsOf(config: LoadedConfig, javaRoot: string): InitJavaOptions {
  const actors = config.subjects?.actors
  return {
    language: config.language ?? "ja",
    basePackage: config.code?.java?.basePackage ?? JAVA_DEFAULTS.basePackage,
    root: javaRoot,
    actorKinds:
      actors === undefined || Array.isArray(actors) ? null : actorNamesOf(actors).map(([k]) => k)
  }
}

/** init が、Java の 0 個の生成物を作った結果（java-usecase-api.md の 8 節） */
type InitJavaGenerated =
  | { readonly kind: "done"; readonly lines: readonly InitLine[] }
  | { readonly kind: "definitions" }
  | { readonly kind: "failed"; readonly lines: readonly InitLine[] }

/**
 * init の、Java の 0 個の生成物（java-usecase-api.md の 8 節）: 定義が 0 個なら、scaffold と同じ関数で、中立の形と、道具が持つ
 * Java の層を作る（scaffold の出力と 1 バイトも同じ。文を 2 か所に持たない）。定義がもうあれば、作らない（"definitions"）。
 * 読めない・書けないときは、標準エラーに言って "failed"
 */
function initJavaGenerated(configPath: string, config: LoadedConfig, io: Io): InitJavaGenerated {
  const java = javaSettingOf(configPath, config)
  if (java === null) return { kind: "done", lines: [] }
  const base = relative(process.cwd(), dirname(resolve(configPath)))
  const pathOf = (p: string): string => (isAbsolute(p) ? p : join(base, p))
  if (typeof config.usecases !== "string") {
    if (config.usecases.length > 0) return { kind: "definitions" }
  } else if (
    configGroups(pathOf(config.usecases), pathOf(config.out), true).some((g) => g.files.length > 0)
  ) {
    return { kind: "definitions" }
  }
  const lines: InitLine[] = []
  const text = contractTextOf(java, io)
  if (text === null) return { kind: "failed", lines }
  const contractPath = join(java.root, java.contract)
  const shown = java.pathOf(java.contract)
  const before = existsSync(contractPath) ? readFileSync(contractPath, "utf8") : null
  if (before === text) lines.push({ label: "exists", path: shown })
  else {
    try {
      mkdirSync(dirname(contractPath), { recursive: true })
      writeFileSync(contractPath, text, "utf8")
    } catch (e) {
      io.stderr(`[ERROR]: ${shown}: cannot write (${errorCode(e)})\n`)
      return { kind: "failed", lines }
    }
    lines.push({ label: before === null ? "gen" : "rewrite", path: shown })
  }
  // Java は、書いた中立の形を、ファイルから読み直したものだけから作る（scaffold と同じ）
  const built = javaFilesOf(java, readFileSync(contractPath, "utf8"), io, skeletonNextsOf([]))
  if (built === null) return { kind: "failed", lines }
  let applied
  try {
    applied = applyJavaFiles(java.root, java.target.layout, java.target.basePackage, built.files)
  } catch (e) {
    io.stderr(`[ERROR]: cannot write the Java files (${errorCode(e)})\n`)
    return { kind: "failed", lines }
  }
  const written = new Set([...applied.written, ...applied.created])
  for (const f of built.files) {
    lines.push({ label: written.has(f.path) ? "gen" : "exists", path: java.pathOf(f.path) })
  }
  return { kind: "done", lines }
}

/** init の前の、Java の根の Gradle の様子（java-usecase-api.md の 10 節） */
interface GradleState {
  /** もうあって、init の置く文と違う Gradle の設定のファイル（Java の根から見た道。知らせの順） */
  readonly differing: readonly string[]
  /** Java の根に gradlew があるか */
  readonly wrapper: boolean
  /**
   * 道具が持つ Gradle の台本を置くモジュール（build.gradle.kts がもうあって、init の置く文と違うもの。GRADLE_SCRIPT_MODULES の
   * 順。java-usecase-api.md の 10 節）
   */
  readonly scripted: readonly string[]
}

/** Java の根（絶対の道）の Gradle の様子を見る（init が書く前に） */
function gradleStateOf(javaRootAbs: string, o: InitJavaOptions): GradleState {
  const differing = initGradleFiles(o)
    .filter((file) => {
      const abs = join(javaRootAbs, file.path)
      return existsSync(abs) && readFileSync(abs, "utf8") !== file.text
    })
    .map((file) => file.path)
  const scripted = GRADLE_SCRIPT_MODULES.filter((m) => differing.includes(`${m}/build.gradle.kts`))
  return { differing, wrapper: existsSync(join(javaRootAbs, "gradlew")), scripted }
}

/**
 * init の、Java の終わりの知らせ（java-usecase-api.md の 9 節。`[INFO]: ` のあとの文）: ビルドの始め方、ユースケースを
 * 足したら依存の組み立てを書き足すこと、`nobody` が表に無いときのアクター、定義がもうあるときの scaffold
 */
function initJavaNotices(
  o: InitJavaOptions,
  javaRoot: string,
  gradle: GradleState,
  generated: InitJavaGenerated,
  command: string
): string[] {
  const where = javaRoot === "." || javaRoot === "" ? "this folder" : javaRoot
  const notices = [
    gradleBuildNotice(where, gradle.wrapper),
    ...(gradle.differing.length > 0
      ? [
          existingGradleNotice(
            where,
            gradle.differing,
            gradle.scripted.map((m) => `${m}/build.gradle.kts`)
          )
        ]
      : []),
    `when you add a use case, add its dependencies to ${backendDependenciesPathOf(o)} (the Java compiler stops until you do)`
  ]
  if (!hasNobody(o)) {
    notices.push(
      `subjects.actors in ${CONFIG_FILE} is not a table with nobody, so AppActor.java and the placeholder ActorResolver were not placed; write the actor classes (kind() returns ActorKind) and an ActorResolver bean`
    )
  }
  if (generated.kind === "definitions") {
    notices.push(
      `use case definitions already exist, so the neutral contract and the Java generated files were not created; run "${command} scaffold"`
    )
  }
  return notices
}

/** フォルダの、パッケージマネージャ（init.md の 9 節）。package.json が読めなければ、ロックのファイルだけで見る */
function packageManagerAt(root: string): ReturnType<typeof packageManagerOf> {
  let field: unknown
  try {
    const json: unknown = JSON.parse(readFileSync(join(root, "package.json"), "utf8"))
    if (typeof json === "object" && json !== null) {
      field = (json as Record<string, unknown>).packageManager
    }
  } catch {
    field = undefined
  }
  return packageManagerOf(field, {
    yarn: existsSync(join(root, "yarn.lock")),
    pnpm: existsSync(join(root, "pnpm-lock.yaml")),
    npm: existsSync(join(root, "package-lock.json"))
  })
}

/** CLAUDE.md の、今の文。無ければ null */
function readClaude(target: ClaudeTarget): string | null {
  return existsSync(target.file) ? readFileSync(target.file, "utf8") : null
}

/**
 * rules sync の、CLAUDE.md の節（init.md の 8 節）: 印があるときだけ、節を作り直す。印が無い（か、CLAUDE.md が無い）ときは、
 * 何もしない。印が壊れていれば、書かずに 1
 */
function syncClaude(target: ClaudeTarget, io: Io): number {
  const current = readClaude(target)
  if (current === null) return 0
  const state = claudeMarkersState(current)
  if (state === "none") return 0
  const merged = mergeClaudeSection(current, target.section)
  if (merged.kind === "broken") {
    io.stderr(`[ERROR]: ${target.broken}\n`)
    return 1
  }
  if (merged.text === current) {
    io.stdout(`[exists]: ${target.file}\n`)
    return 0
  }
  try {
    writeFileSync(target.file, merged.text, "utf8")
  } catch (e) {
    io.stderr(`[ERROR]: ${target.file}: cannot write (${errorCode(e)})\n`)
    return 1
  }
  io.stdout(`[rewrite]: ${target.file}\n`)
  return 0
}

/**
 * rules check と check の、CLAUDE.md の節: 印があるときだけ、節が rules sync の作るものと 1 バイトも違わないかを見る
 * （規約の写しの古さと同じ言い方・強さ）。印が無ければ、見ない（true）
 */
function checkClaude(target: ClaudeTarget, io: Io): boolean {
  const current = readClaude(target)
  if (current === null || claudeMarkersState(current) === "none") return true
  const merged = mergeClaudeSection(current, target.section)
  if (merged.kind === "broken") {
    io.stderr(`[ERROR]: ${target.broken}\n`)
    return false
  }
  if (merged.text !== current) {
    io.stderr(
      `[ERROR]: ${target.file}: the robustive section differs from what rules sync would write\n`
    )
    io.stderr(`[HINT]: run robustive rules sync\n`)
    return false
  }
  io.stdout(`[ok]: ${target.file}\n`)
  return true
}

/** `robustive rules sync|check [--config <ファイル>]`（SPEC 8.3 節）。ほかの引数は、使い方の誤り（2） */
function runRules(args: readonly string[], io: Io): number {
  if (args.includes("-h") || args.includes("--help")) {
    io.stdout(USAGE)
    return 0
  }
  const [sub, ...rest] = args
  let targets: RulesTarget[]
  let skills: SkillTarget[]
  let claudes: ClaudeTarget[] = []
  let configPath: string | null
  let config: LoadedConfig | null
  try {
    if (sub !== "sync" && sub !== "check") {
      throw new UsageError(
        sub === undefined ? "rules needs sync or check after it" : `unknown rules command: ${sub}`
      )
    }
    const found = findConfig(rest, io)
    const other = found.rest[0]
    if (other === "--env" || other?.startsWith("--env=") === true) {
      throw new UsageError("rules does not look at environments, so --env cannot be passed")
    }
    if (other !== undefined)
      throw new UsageError(`unknown argument: ${other} (rules takes only --config)`)
    configPath = found.configPath
    config = found.configPath === null ? null : loadConfig(found.configPath)
    if (found.configPath !== null && config !== null) requireProjectRoots(found.configPath, config)
    targets = rulesTargetsOf(found.configPath, config, io)
    skills = skillTargetsOf(found.configPath, config, io)
    if (found.configPath !== null && config !== null) {
      claudes = claudeTargetsOf(found.configPath, config)
    }
  } catch (e) {
    if (e instanceof MissingProjectsError) {
      for (const line of e.lines) io.stderr(`${line}\n`)
      return 1
    }
    if (e instanceof UsageError || e instanceof ConfigError) {
      io.stderr(`[ERROR]: ${e.message}\n\n${USAGE}`)
      return 2
    }
    throw e
  }
  // 種類ごとに、写す（見る）。全部を流してから、符号を決める
  let code = 0
  for (const target of targets) {
    const one = sub === "sync" ? syncRules(target, io) : checkRules(target, io) ? 0 : 1
    code = Math.max(code, one)
  }
  // projects を書いた形で、親に残る前の形の写しを知らせる（projects.md の 9.1 節。符号は変えない）
  warnLegacyRules(configPath, config, io)
  // スキル（SPEC 8.10 節。projects を書いた形は、役目ごとの根。projects.md の 9.3 節）。規約の写しのあと
  for (const skill of skills) {
    code = Math.max(code, sub === "sync" ? syncSkill(skill, io) : checkSkill(skill, io) ? 0 : 1)
  }
  // CLAUDE.md の節（init.md の 8 節、projects.md の 9.2 節。印があるときだけ）。スキルのあと
  for (const claude of claudes) {
    const one = sub === "sync" ? syncClaude(claude, io) : checkClaude(claude, io) ? 0 : 1
    code = Math.max(code, one)
  }
  // 英語を選んだプロダクトに、今ある規約（実装の書き方）は日本語のまま写したことを言う（SPEC 8.10 節）
  if (sub === "sync" && claudes[0]?.language === "en") {
    io.stdout(`[INFO]: ${japaneseOnlyNotice(japaneseOnlyCopies(targets))}\n`)
  }
  return code
}

/** init の引数（init.md の 1 節、projects.md の 13.1 節）。渡さなかったものは null */
interface InitArgs {
  readonly language: InitLanguage | null
  readonly backend: InitBackend | null
  readonly basePackage: string | null
  readonly example: boolean | null
  /** `--projects`（プロジェクトを分けた形） */
  readonly projects: boolean
  /** `--frontend a,b`（フロントのフォルダの名前） */
  readonly frontends: readonly string[] | null
  /** `--backend-dir` */
  readonly backendDir: string | null
  /** `--contract` */
  readonly contract: string | null
}

/** プロジェクトを分けた形のフォルダの名前を受ける引数（`--projects` と一緒にだけ書ける） */
const INIT_PROJECT_ARGS = ["--frontend", "--backend-dir", "--contract"] as const

/** init の引数を読む（init.md の 1 節）。知らない引数、値の無い引数、2 度の引数、読めない値は、使い方の誤り */
function parseInitArgs(args: readonly string[]): InitArgs {
  const values = new Map<string, string>()
  let example: boolean | null = null
  let projects = false
  for (let i = 0; i < args.length; i++) {
    const arg = args[i] ?? ""
    if (arg === "--projects") {
      if (projects) throw new UsageError(`${arg} given twice`)
      projects = true
      continue
    }
    if (arg === "--example" || arg === "--no-example") {
      const value = arg === "--example"
      if (example !== null) {
        throw new UsageError(
          example === value ? `${arg} given twice` : "--example and --no-example cannot go together"
        )
      }
      example = value
      continue
    }
    const eq = arg.indexOf("=")
    const name = arg.startsWith("--") && eq > 0 ? arg.slice(0, eq) : arg
    if (
      name !== "--lang" &&
      name !== "--backend" &&
      name !== "--base-package" &&
      !(INIT_PROJECT_ARGS as readonly string[]).includes(name)
    ) {
      throw new UsageError(`unknown argument: ${arg}`)
    }
    let value: string | undefined
    if (eq > 0 && name !== arg) {
      value = arg.slice(eq + 1)
    } else {
      value = args[i + 1]
      i++
    }
    if (value === undefined || value === "" || value.startsWith("--")) {
      throw new UsageError(`${name} has no value`)
    }
    if (values.has(name)) throw new UsageError(`${name} given twice`)
    values.set(name, value)
  }
  const language = values.get("--lang") ?? null
  if (language !== null && language !== "ja" && language !== "en") {
    throw new UsageError(`--lang must be ja or en: ${language}`)
  }
  const backend = values.get("--backend") ?? null
  if (backend !== null && backend !== "typescript" && backend !== "java") {
    throw new UsageError(`--backend must be typescript or java: ${backend}`)
  }
  const basePackage = values.get("--base-package") ?? null
  if (basePackage !== null) {
    const problem = basePackageProblem(basePackage)
    if (problem !== undefined) throw new UsageError(`--base-package ${basePackage}: ${problem}`)
    if (backend === "typescript") {
      throw new UsageError("--base-package goes only with --backend java")
    }
  }
  // プロジェクトを分けた形（projects.md の 13.1 節）
  for (const name of INIT_PROJECT_ARGS) {
    if (values.has(name) && !projects) throw new UsageError(`${name} goes only with --projects`)
  }
  if (projects && backend === "typescript") {
    throw new UsageError(
      "--projects sets up a Java backend, so --backend typescript cannot go with it"
    )
  }
  if (projects && example === true) {
    throw new UsageError(
      "--example cannot go with --projects yet (an example for projects comes later)"
    )
  }
  const nameOf = (name: (typeof INIT_PROJECT_ARGS)[number]): string | null => {
    const value = values.get(name) ?? null
    if (value === null) return null
    const problem = projectNameProblem(value)
    if (problem !== undefined) throw new UsageError(`${name} ${value}: the folder name ${problem}`)
    return value
  }
  const frontendValue = values.get("--frontend") ?? null
  const frontends =
    frontendValue === null
      ? null
      : frontendValue.split(",").map((f) => {
          const problem = projectNameProblem(f)
          if (problem !== undefined) {
            throw new UsageError(`--frontend ${frontendValue}: the folder name "${f}" ${problem}`)
          }
          return f
        })
  return {
    language,
    backend,
    basePackage,
    example,
    projects,
    frontends,
    backendDir: nameOf("--backend-dir"),
    contract: nameOf("--contract")
  }
}

/**
 * 訊く（init.md の 2 節）。答えが読めなければ、もう 1 度だけ訊く。2 度めも読めなければ undefined。読めなかった（null。端末が
 * 閉じた）ときは、空の答え（既定）と同じに扱う
 */
function askTwice<T>(
  ask: (question: string) => string | null,
  question: string,
  read: (answer: string) => T | undefined
): T | undefined {
  for (let i = 0; i < 2; i++) {
    const value = read(ask(question) ?? "")
    if (value !== undefined) return value
  }
  return undefined
}

/** 見本のユースケースを置くか（init.md の 2 節）。引数があれば、それ。端末なら訊く。どちらでもなければ、置かない */
function exampleWanted(given: InitArgs, io: Io): boolean {
  if (given.example !== null) return given.example
  if (io.ask === undefined) return false
  return askTwice(io.ask, INIT_QUESTIONS.example, exampleAnswer) ?? false
}

/**
 * `robustive init [--lang ja|en] [--backend typescript|java] [--base-package <パッケージ>] [--example|--no-example]`（SPEC 8.10 節、
 * init.md）。流したフォルダを、プロダクトの根とする。外の命令は呼ばず、ネットワークも使わない
 */
function runInit(args: readonly string[], io: Io): number {
  if (args.includes("-h") || args.includes("--help")) {
    io.stdout(USAGE)
    return 0
  }
  const root = resolve(io.cwd?.() ?? process.cwd())
  const show = (abs: string): string => relative(process.cwd(), abs) || abs
  const usage = (message: string): number => {
    io.stderr(`[ERROR]: ${message}\n\n${USAGE}`)
    return 2
  }
  let given: InitArgs
  try {
    given = parseInitArgs(args)
  } catch (e) {
    if (e instanceof UsageError) return usage(e.message)
    throw e
  }

  // 1. package.json（無い、読めない、JSON として読めない、は、何も書かずに 2）
  const packagePath = join(root, "package.json")
  if (!existsSync(packagePath)) {
    io.stderr(`[ERROR]: package.json not found (run "npm init" or "yarn init" first)\n`)
    return 2
  }
  let packageText: string
  try {
    packageText = readFileSync(packagePath, "utf8")
  } catch (e) {
    io.stderr(`[ERROR]: package.json: cannot read (${errorCode(e)})\n`)
    return 2
  }
  const packageEdit = addDependencies(packageText)
  if (packageEdit.kind === "error") {
    io.stderr(`[ERROR]: ${packageEdit.message}\n`)
    return 2
  }

  // 設定のファイルがもうあれば、バックエンドは、その設定から読む（訊かない。引数も使わない）
  const configAbs = join(root, CONFIG_FILE)
  const configExisted = existsSync(configAbs)
  let config: LoadedConfig | null = null
  if (configExisted) {
    try {
      config = loadConfig(show(configAbs))
    } catch (e) {
      if (e instanceof ConfigError) return usage(e.message)
      throw e
    }
  }

  // CLAUDE.md の印が壊れていれば、何も書かずに 1（訊く前に見る）
  const claudeAbs = join(root, CLAUDE_FILE)
  const claudeBefore = existsSync(claudeAbs) ? readFileSync(claudeAbs, "utf8") : null
  if (claudeBefore !== null && claudeMarkersState(claudeBefore) === "broken") {
    io.stderr(`[ERROR]: ${CLAUDE_BROKEN_MESSAGE}\n`)
    return 1
  }

  // プロジェクトを分けた形（projects.md の 13.1 節）: 設定に projects があれば、その形。projects の無い設定に --projects は誤り
  if (config !== null && config.projects === undefined && given.projects) {
    return usage(
      `${CONFIG_FILE} has no projects, so --projects cannot be passed (splitting an existing product into projects is done by hand)`
    )
  }
  if (config?.projects !== undefined && given.example === true) {
    return usage("--example cannot go with projects yet (an example for projects comes later)")
  }

  // 2. 訊く（端末のときだけ。引数で渡したもの、設定から決まるものは、訊かない）。言語を、いちばん初めに訊く
  let language: InitLanguage
  let backend: InitBackend
  let basePackage: string | null = null
  if (config !== null) {
    if (config.projects !== undefined) {
      return runInitProjects({ root, io, packageText, config, names: null })
    }
    language = config.language ?? "ja"
    backend = config.code?.backend ?? "typescript"
  } else {
    language =
      given.language ??
      (io.ask === undefined
        ? "ja"
        : (askTwice(io.ask, INIT_QUESTIONS.language, languageAnswer) ?? "ja"))
    // 分けるか（引数に無く、1 つのフォルダの形に決まる引数も無いときだけ、訊く）
    const split =
      given.projects ||
      (io.ask !== undefined &&
        given.backend !== "typescript" &&
        given.example !== true &&
        (askTwice(io.ask, INIT_QUESTIONS.projects, exampleAnswer) ?? false))
    if (split) {
      const names = askProjectNames(given, io)
      if (typeof names === "string") return usage(names)
      const pkg =
        given.basePackage ??
        (io.ask === undefined
          ? null
          : (askTwice(io.ask, INIT_QUESTIONS.basePackage, (a) => {
              const name = a.trim()
              return name !== "" && basePackageProblem(name) === undefined ? name : undefined
            }) ?? null))
      if (pkg === null) {
        return usage(
          io.ask === undefined
            ? "--projects needs --base-package <Java package>"
            : "no Java base package was given (e.g. com.example.app)"
        )
      }
      return runInitProjects({
        root,
        io,
        packageText,
        config: null,
        names: { ...names, language, basePackage: pkg }
      })
    }
    backend =
      given.backend ??
      (io.ask === undefined
        ? "typescript"
        : (askTwice(io.ask, INIT_QUESTIONS.backend, backendAnswer) ?? "typescript"))
    if (backend === "typescript" && given.basePackage !== null) {
      return usage("--base-package goes only with --backend java")
    }
    if (backend === "java") {
      basePackage =
        given.basePackage ??
        (io.ask === undefined
          ? null
          : (askTwice(io.ask, INIT_QUESTIONS.basePackage, (a) => {
              const name = a.trim()
              return name !== "" && basePackageProblem(name) === undefined ? name : undefined
            }) ?? null))
      if (basePackage === null) {
        return usage(
          io.ask === undefined
            ? "--backend java needs --base-package <Java package>"
            : "no Java base package was given (e.g. com.example.app)"
        )
      }
    }
  }
  // 見本のユースケース（init.md の 7 節）
  const example = exampleWanted(given, io)

  // 3. 書く（どれも、何度流しても同じ結果）。書けなければ、言って 1 にし、残りを続ける
  const lines: InitLine[] = []
  let code = 0
  const write = (abs: string, text: string): boolean => {
    try {
      mkdirSync(dirname(abs), { recursive: true })
      writeFileSync(abs, text, "utf8")
      return true
    } catch (e) {
      io.stderr(`[ERROR]: ${show(abs)}: cannot write (${errorCode(e)})\n`)
      code = 1
      return false
    }
  }
  const once = (abs: string, text: string): void => {
    if (existsSync(abs)) lines.push({ label: "exists", path: show(abs) })
    else if (write(abs, text)) lines.push({ label: "gen", path: show(abs) })
  }

  if (packageEdit.text === null) lines.push({ label: "exists", path: show(packagePath) })
  else if (write(packagePath, packageEdit.text)) {
    lines.push({
      label: "rewrite",
      path: show(packagePath),
      note: addedNote(packageEdit.added, packageEdit.testScript)
    })
  }
  once(join(root, "tsconfig.json"), INIT_TSCONFIG)
  once(configAbs, initConfigText(backend, basePackage, language))
  if (config === null && existsSync(configAbs)) {
    try {
      config = loadConfig(show(configAbs))
    } catch (e) {
      if (e instanceof ConfigError) return usage(e.message)
      throw e
    }
  }
  if (config === null) {
    io.stdout(formatInit(lines, null, scaffoldStyleOf(io)))
    return 1
  }

  // 4. フォルダ（設定の usecases がフォルダのとき）と、土台のファイル（init.md の 6 節。無いものだけ）
  const usecasesDir = typeof config.usecases === "string" ? config.usecases : null
  if (usecasesDir !== null) {
    const abs = isAbsolute(usecasesDir) ? usecasesDir : join(root, usecasesDir)
    const path = `${show(abs)}/`
    if (existsSync(abs)) lines.push({ label: "exists", path })
    else {
      try {
        mkdirSync(abs, { recursive: true })
        lines.push({ label: "gen", path })
      } catch (e) {
        io.stderr(`[ERROR]: ${path}: cannot write (${errorCode(e)})\n`)
        code = 1
      }
    }
  }
  const { options: baseOptions, example: examplePaths } = initBaseOf(root, config)
  const files = [
    ...initBaseFiles(baseOptions, example),
    // 5. 見本のユースケース（init.md の 7 節。置くと決まったときだけ）
    ...(example ? exampleFiles(baseOptions, examplePaths) : [])
  ]
  for (const file of files) once(join(root, file.path), file.text)

  // バックエンドが Java なら、Java の根（java/）に、Usecase API、アクターのクラス、Gradle の設定を置き、定義が 0 個なら、
  // 0 個の形の生成物も作る（java-usecase-api.md の 1 節、8 節）
  const javaInfos: string[] = []
  if (baseOptions.backend === "java") {
    const javaOptions = initJavaOptionsOf(config, INIT_JAVA_ROOT)
    const gradle = gradleStateOf(join(root, INIT_JAVA_ROOT), javaOptions)
    for (const file of initJavaFiles(javaOptions)) once(join(root, file.path), file.text)
    // もうある Gradle の設定のモジュールには、道具が持つ台本を置く（java-usecase-api.md の 10 節）
    for (const file of initGradleScriptFiles(javaOptions, gradle.scripted)) {
      once(join(root, file.path), file.text)
    }
    const generated = initJavaGenerated(configAbs, config, io)
    if (generated.kind !== "definitions") lines.push(...generated.lines)
    if (generated.kind === "failed") code = 1
    javaInfos.push(
      ...initJavaNotices(
        javaOptions,
        INIT_JAVA_ROOT,
        gradle,
        generated,
        toolCommandOf(packageManagerAt(root))
      )
    )
  }

  // 6. 規約の写しと、スキル（rules sync と同じ。設定を読み直して、同じ写し先へ。projects を書いた設定は、runInitProjects）
  const rulesTargets = rulesTargetsOf(configAbs, config, io)
  for (const target of rulesTargets) {
    const label = writeRules(target, io)
    if (label === null) code = 1
    else lines.push({ label, path: target.file })
  }
  for (const { file, label } of writeSkill(skillTargetOf(configAbs, config, io), io)) {
    if (label === null) code = 1
    else lines.push({ label, path: file })
  }

  // 7. CLAUDE.md の節
  const claude = claudeTargetOf(configAbs, config)
  const merged = mergeClaudeSection(claudeBefore, claudeSection(claude.input))
  if (merged.kind === "broken") {
    io.stderr(`[ERROR]: ${CLAUDE_BROKEN_MESSAGE}\n`)
    code = 1
  } else if (merged.text === claudeBefore) {
    lines.push({ label: "exists", path: claude.file })
  } else if (write(claudeAbs, merged.text)) {
    lines.push({ label: claudeBefore === null ? "gen" : "rewrite", path: claude.file })
  }

  const install =
    packageEdit.text !== null && packageEdit.added.length > 0
      ? installCommandOf(packageManagerAt(root))
      : null
  // 英語を選んだら、今ある規約（実装の書き方）は、日本語のまま写したことを言う（SPEC 8.10 節）
  const infos = [
    ...javaInfos,
    ...((config.language ?? "ja") === "en"
      ? [japaneseOnlyNotice(japaneseOnlyCopies(rulesTargets))]
      : [])
  ]
  io.stdout(formatInit(lines, install, scaffoldStyleOf(io), infos))
  return code
}

/** 1 つのフォルダの形の、Java の根（設定の code.java の既定の道の根。java-usecase-api.md の 1 節） */
const INIT_JAVA_ROOT = "java"

/** プロジェクトを分けた形のフォルダの名前（projects.md の 13.1 節） */
interface InitProjectNames {
  readonly frontends: readonly string[]
  readonly backend: string
  readonly contract: string
}

/**
 * フォルダの名前を決める（projects.md の 13.1 節）。引数にあれば、それ。端末なら、引数に無い名前を訊く（既定を見せる。空の答えは
 * 既定。読めない答えは、もう 1 度だけ訊き、2 度めも読めなければ既定）。端末でなければ、既定。名前の重なりなどは、誤りの文
 */
function askProjectNames(given: InitArgs, io: Io): InitProjectNames | string {
  const ask = (question: string, fallback: string): string => {
    if (io.ask === undefined) return fallback
    return (
      askTwice(io.ask, question, (a) => {
        const name = a.trim()
        if (name === "") return fallback
        return projectNameProblem(name) === undefined ? name : undefined
      }) ?? fallback
    )
  }
  const frontends =
    given.frontends ??
    (io.ask === undefined
      ? [INIT_PROJECT_NAMES.frontend]
      : (askTwice(io.ask, INIT_QUESTIONS.frontend, (a) => {
          if (a.trim() === "") return [INIT_PROJECT_NAMES.frontend]
          const names = a.split(",").map((f) => f.trim())
          return names.every((f) => projectNameProblem(f) === undefined) ? names : undefined
        }) ?? [INIT_PROJECT_NAMES.frontend]))
  const names: InitProjectNames = {
    frontends,
    backend: given.backendDir ?? ask(INIT_QUESTIONS.backendDir, INIT_PROJECT_NAMES.backend),
    contract: given.contract ?? ask(INIT_QUESTIONS.contract, INIT_PROJECT_NAMES.contract)
  }
  return projectNamesProblem(names) ?? names
}

/** init --projects の材料 */
interface InitProjectsInput {
  readonly root: string
  readonly io: Io
  readonly packageText: string
  /** もうある設定（projects がある）。無ければ null（names から作る） */
  readonly config: LoadedConfig | null
  /** 設定が無いときの、作る設定の材料 */
  readonly names: (InitProjectNames & { language: InitLanguage; basePackage: string }) | null
}

/**
 * `robustive init --projects …`（projects.md の 13 節）。流したフォルダ（親）を、プロジェクトを分けた形で始められるようにする。
 * 親（依存、設定、ドメインの規約の写し、コーディネーターの節とスキル）、約束の根（src/domain の土台と endpoints.ts）、フロントの根
 * ごと（tsconfig.json、土台、実装の規約、節、スキル）、バックエンドの根（フォルダ、Java の規約、節、スキル）。言う文は、親 →
 * 約束の根 → フロント（設定の順） → バックエンドの順の 1 つの並び。外の命令は呼ばず、git init もしない
 */
function runInitProjects(input: InitProjectsInput): number {
  const { root, io } = input
  const show = (abs: string): string => relative(process.cwd(), abs) || abs
  const usage = (message: string): number => {
    io.stderr(`[ERROR]: ${message}\n\n${USAGE}`)
    return 2
  }
  const configAbs = join(root, CONFIG_FILE)
  // 子のフォルダ（親から見た道）。設定があれば設定から、無ければ名前から
  const declared = input.config?.declared ?? input.config
  const childFolders =
    declared !== null && declared !== undefined
      ? (() => {
          const roots = projectRootsOf(declared)
          return roots === null ? [] : [roots.contract, ...roots.frontends, roots.backend]
        })()
      : input.names === null
        ? []
        : [input.names.contract, ...input.names.frontends, input.names.backend]

  // 書く前に見る: 子の CLAUDE.md の印（壊れていれば、何も書かずに 1）
  for (const folder of childFolders) {
    const file = join(root, folder, CLAUDE_FILE)
    if (!existsSync(file)) continue
    if (claudeMarkersState(readFileSync(file, "utf8")) === "broken") {
      io.stderr(`[ERROR]: ${CLAUDE_BROKEN_MESSAGE.replace(/^CLAUDE\.md/, show(file))}\n`)
      return 1
    }
  }

  const packagePath = join(root, "package.json")
  const packageEdit = addDependencies(input.packageText, false)
  if (packageEdit.kind === "error") {
    io.stderr(`[ERROR]: ${packageEdit.message}\n`)
    return 2
  }

  // 置いたものの行を、置き場ごとに集める（言う順は、親 → 約束の根 → フロント → バックエンド。projects.md の 13.4 節）
  const parentLines: InitLine[] = []
  const contractLines: InitLine[] = []
  const frontLines = new Map<string, InitLine[]>()
  const backendLines: InitLine[] = []
  let code = 0
  const write = (abs: string, text: string): boolean => {
    try {
      mkdirSync(dirname(abs), { recursive: true })
      writeFileSync(abs, text, "utf8")
      return true
    } catch (e) {
      io.stderr(`[ERROR]: ${show(abs)}: cannot write (${errorCode(e)})\n`)
      code = 1
      return false
    }
  }
  const once = (into: InitLine[], abs: string, text: string): void => {
    if (existsSync(abs)) into.push({ label: "exists", path: show(abs) })
    else if (write(abs, text)) into.push({ label: "gen", path: show(abs) })
  }
  const folder = (into: InitLine[], abs: string): void => {
    const path = `${show(abs)}/`
    if (existsSync(abs)) into.push({ label: "exists", path })
    else {
      try {
        mkdirSync(abs, { recursive: true })
        into.push({ label: "gen", path })
      } catch (e) {
        io.stderr(`[ERROR]: ${path}: cannot write (${errorCode(e)})\n`)
        code = 1
      }
    }
  }

  // 親: package.json（scripts.test は足さない）と、設定
  if (packageEdit.text === null) parentLines.push({ label: "exists", path: show(packagePath) })
  else if (write(packagePath, packageEdit.text)) {
    parentLines.push({
      label: "rewrite",
      path: show(packagePath),
      note: addedNote(packageEdit.added, packageEdit.testScript)
    })
  }
  const configGenerated = !existsSync(configAbs)
  if (input.names === null) parentLines.push({ label: "exists", path: show(configAbs) })
  else {
    once(
      parentLines,
      configAbs,
      initProjectsConfigText({
        language: input.names.language,
        basePackage: input.names.basePackage,
        frontends: input.names.frontends,
        backend: input.names.backend,
        contract: input.names.contract
      })
    )
  }
  let config = input.config
  if (config === null) {
    try {
      config = loadConfig(show(configAbs))
    } catch (e) {
      if (e instanceof ConfigError) return usage(e.message)
      throw e
    }
  }
  const roots = projectRootsAt(configAbs, config)
  if (roots === null) return usage(`${CONFIG_FILE} has no projects`)
  const base = roots.config
  const rel = (abs: string): string => relativeFrom(base, abs)

  // 約束の根: src/domain の土台と、入口の表の形の型（endpoints.ts）
  const usecasesDir = typeof config.usecases === "string" ? config.usecases : null
  if (usecasesDir !== null) folder(contractLines, resolve(base, usecasesDir))
  const frontConfigs = frontendConfigsOf(config)
  const optionsOf = (frontRoot: string, fc: LoadedConfig): InitBaseOptions => {
    const { options } = initBaseOf(base, fc)
    // サインインの対は、親の設定の subjects.actors から（約束の根に 1 つ。specifications/authorizations.md の 7.3 節）
    const signIn = signInOf(config.subjects?.actors)
    return {
      ...options,
      signIn,
      paths: {
        ...options.paths,
        usecases:
          usecasesDir !== null ? options.paths.usecases : `${rel(roots.contract)}/${INIT_USECASES}`
      },
      roots: { contract: rel(roots.contract), frontend: rel(frontRoot) }
    }
  }
  for (const file of initContractFiles(optionsOf(roots.frontend, frontConfigs[0] ?? config))) {
    once(contractLines, join(base, file.path), file.text)
  }

  // フロントの根ごと: tsconfig.json と、土台。もうある tsconfig.json（Vite のスケルトンなど）は、触らずに、終わりに言う
  // （projects.md の 13.3 節。init が置いたものと同じ中身なら、言わない）
  const tsconfigNotices: string[] = []
  roots.frontends.forEach((frontRoot, i) => {
    const into: InitLine[] = []
    frontLines.set(frontRoot, into)
    const tsconfig = join(frontRoot, "tsconfig.json")
    const tsconfigText = initFrontendTsconfig(relativeFrom(frontRoot, join(roots.contract, "src")))
    if (existsSync(tsconfig) && readFileSync(tsconfig, "utf8") !== tsconfigText) {
      tsconfigNotices.push(existingTsconfigNotice(rel(tsconfig), rel(join(roots.contract, "src"))))
    }
    once(into, tsconfig, tsconfigText)
    for (const file of initFrontendFiles(optionsOf(frontRoot, frontConfigs[i] ?? config))) {
      once(into, join(base, file.path), file.text)
    }
  })

  // バックエンドの根: フォルダと、Java 版の Usecase API、アクターのクラス、Gradle の設定（java-usecase-api.md の 1 節）。
  // 定義が 0 個なら、0 個の形の生成物も作る（8 節）
  folder(backendLines, roots.backend)
  const javaOptions = initJavaOptionsOf(config, rel(roots.backend))
  const gradle = gradleStateOf(roots.backend, javaOptions)
  for (const file of initJavaFiles(javaOptions))
    once(backendLines, join(base, file.path), file.text)
  for (const file of initGradleScriptFiles(javaOptions, gradle.scripted)) {
    once(backendLines, join(base, file.path), file.text)
  }
  const generated = initJavaGenerated(configAbs, config, io)
  if (generated.kind === "failed") code = 1

  /** その道を持つ置き場の行（子の根の下なら、その根。ほかは親） */
  const linesOf = (abs: string): InitLine[] => {
    for (const f of roots.frontends) {
      if (isInside(f, abs)) return frontLines.get(f) ?? parentLines
    }
    if (isInside(roots.backend, abs)) return backendLines
    if (isInside(roots.contract, abs)) return contractLines
    return parentLines
  }
  // 0 個の生成物の行（中立の形は約束の根、Java はバックエンドの根）
  if (generated.kind !== "definitions") {
    for (const line of generated.lines) linesOf(resolve(line.path)).push(line)
  }

  // 規約の写しと、スキル（rules sync と同じ。projects.md の 9 節）
  const rulesTargets = rulesTargetsOf(configAbs, config, io)
  for (const target of rulesTargets) {
    const label = writeRules(target, io)
    if (label === null) code = 1
    else linesOf(resolve(target.file)).push({ label, path: target.file })
  }
  for (const skill of skillTargetsOf(configAbs, config, io)) {
    for (const { file, label } of writeSkill(skill, io)) {
      if (label === null) code = 1
      else linesOf(resolve(file)).push({ label, path: file })
    }
  }

  // CLAUDE.md の節（親、フロントの根ごと、バックエンドの根。projects.md の 9.2 節。土台を置いたあとで作る）
  for (const target of claudeTargetsOf(configAbs, config)) {
    const abs = resolve(target.file)
    const before = existsSync(abs) ? readFileSync(abs, "utf8") : null
    const merged = mergeClaudeSection(before, target.section)
    if (merged.kind === "broken") {
      io.stderr(`[ERROR]: ${target.broken}\n`)
      code = 1
    } else if (merged.text === before) {
      linesOf(abs).push({ label: "exists", path: target.file })
    } else if (write(abs, merged.text)) {
      linesOf(abs).push({ label: before === null ? "gen" : "rewrite", path: target.file })
    }
  }

  const lines = [
    ...parentLines,
    ...contractLines,
    ...roots.frontends.flatMap((f) => frontLines.get(f) ?? []),
    ...backendLines
  ]
  const install =
    packageEdit.text !== null && packageEdit.added.length > 0
      ? installCommandOf(packageManagerAt(root))
      : null
  const infos = [
    ...projectsInitNotices(
      [roots.contract, ...roots.frontends, roots.backend].map(rel),
      [...roots.frontends, roots.backend].map(rel)
    ),
    ...(configGenerated && roots.frontends.length >= 2 ? [PROJECTS_KINDS_NOTICE] : []),
    ...initJavaNotices(
      javaOptions,
      rel(roots.backend),
      gradle,
      generated,
      toolCommandOf(packageManagerAt(root))
    ),
    ...((config.language ?? "ja") === "en"
      ? [japaneseOnlyNotice(japaneseOnlyCopies(rulesTargets))]
      : []),
    ...tsconfigNotices
  ]
  io.stdout(formatInit(lines, install, scaffoldStyleOf(io), infos))
  return code
}

/** 設定のファイルがあるとき、一緒に渡せない引数（SPEC 8.2 節） */
const CONFIG_EXCLUSIVE: readonly string[] = [...SINGLE, "--source", "--entry"]

/**
 * `--config` を取り出し、設定のファイルを探す（`--config` か、流したフォルダの robustive.config.ts）。
 * 無ければ configPath は null。rest は、`--config` のほかの引数
 */
function findConfig(
  args: readonly string[],
  io: Io
): { configPath: string | null; rest: string[] } {
  let configArg: string | null = null
  const rest: string[] = []
  for (let i = 0; i < args.length; i++) {
    const arg = args[i] ?? ""
    let value: string | undefined
    if (arg === "--config") {
      value = args[i + 1]
      i++
    } else if (arg.startsWith("--config=")) {
      value = arg.slice("--config=".length)
    } else {
      rest.push(arg)
      continue
    }
    if (value === undefined || value === "" || value.startsWith("--")) {
      throw new UsageError("--config has no value")
    }
    if (configArg !== null) throw new UsageError("--config given twice")
    configArg = value
  }
  let configPath: string | null = configArg
  if (configArg !== null) {
    if (!existsSync(configArg))
      throw new UsageError(`the --config file does not exist: ${configArg}`)
  } else {
    const found = join(io.cwd?.() ?? process.cwd(), CONFIG_FILE)
    if (existsSync(found)) configPath = relative(process.cwd(), found) || CONFIG_FILE
  }
  return { configPath, rest }
}

/** 1 つの environment の、流す組（SPEC 8.2.1 節） */
interface EnvironmentRun {
  readonly name: string
  readonly runs: readonly GenerateOptions[]
  /** フロントが 2 つ以上のときの、フロントかバックエンドか（見出しの形。projects.md の 8 節）。environment なら省く */
  readonly side?: "frontend" | "backend"
}

/** 引数と設定から決めた、流すもの */
interface ParsedOptions {
  /** environment の無いときの、流す組（environment のあるときは、空） */
  readonly runs: readonly GenerateOptions[]
  readonly rules: readonly RulesTarget[]
  /**
   * スキルの写し（SPEC 8.10 節。check が、写しがあるか、設定に rules があれば、古さを見る）。projects を書いた形は、役目ごと
   * （projects.md の 9.3 節）
   */
  readonly skills: readonly SkillTarget[]
  /**
   * CLAUDE.md の節（init.md の 8 節。check が、印があれば古さを見る）。設定のファイルが無ければ空。projects を書いた形は、
   * 親、フロントごと、バックエンド（projects.md の 9.2 節）
   */
  readonly claudes: readonly ClaudeTarget[]
  /** `check --project <名前>`（projects.md の 10 節）。渡さなければ null */
  readonly project: ProjectChoice | null
  readonly named: boolean
  readonly java: JavaSetting | null
  /** 登録の表（SPEC 8.8 節。check が、ファイルがあれば見る）。設定が無いか、usecases がフォルダでなければ null */
  readonly registry: RegistrySetting | null
  /**
   * 設定の usecases のフォルダに、定義が 1 つも無いとき、そのフォルダ（流したフォルダから見た道）。check だけが、止めずに、
   * 定義が無くてもできる検査を流す（config-file.md の 2 節）。定義があれば null
   */
  readonly noDefinitions: string | null
  /**
   * どの定義の `static authorizations` にも無い種別を書いたフロントの、誤りの行（projects.md の 8 節。check が言って 1）。
   * 無ければ空
   */
  readonly unknownKinds: readonly string[]
  /**
   * 設定に environments があるとき: まとめの目次を書くフォルダ（設定の out）、全部の environment の名前（設定に書いた順）、
   * 流す environment（--env なら 1 つ）。無ければ null
   */
  readonly environments: {
    readonly out: string
    readonly names: readonly string[]
    readonly runs: readonly EnvironmentRun[]
  } | null
}

/** `--env <名前>`（`--env=<名前>`）を取り出す（SPEC 8.2.1 節）。無ければ env は null。rest は、ほかの引数 */
function takeEnv(args: readonly string[]): { env: string | null; rest: string[] } {
  let env: string | null = null
  const rest: string[] = []
  for (let i = 0; i < args.length; i++) {
    const arg = args[i] ?? ""
    let value: string | undefined
    if (arg === "--env") {
      value = args[i + 1]
      i++
    } else if (arg.startsWith("--env=")) {
      value = arg.slice("--env=".length)
    } else {
      rest.push(arg)
      continue
    }
    if (value === undefined || value === "" || value.startsWith("--")) {
      throw new UsageError("--env has no value")
    }
    if (env !== null) throw new UsageError("--env given twice")
    env = value
  }
  return { env, rest }
}

/** check --project の選んだ側（projects.md の 10 節） */
interface ProjectChoice {
  readonly side: "frontend" | "backend"
  /** 根の終わりのフォルダの名前 */
  readonly name: string
  /** その側の根（絶対の道） */
  readonly root: string
  /** 設定の projects の根（絶対の道） */
  readonly roots: ProjectRoots
}

/** `--project <名前>`（`--project=<名前>`）を取り出す（projects.md の 10 節）。無ければ name は null。rest は、ほかの引数 */
function takeProject(args: readonly string[]): { name: string | null; rest: string[] } {
  let name: string | null = null
  const rest: string[] = []
  for (let i = 0; i < args.length; i++) {
    const arg = args[i] ?? ""
    let value: string | undefined
    if (arg === "--project") {
      value = args[i + 1]
      i++
    } else if (arg.startsWith("--project=")) {
      value = arg.slice("--project=".length)
    } else {
      rest.push(arg)
      continue
    }
    if (value === undefined || value === "" || value.startsWith("--")) {
      throw new UsageError("--project has no value")
    }
    if (name !== null) throw new UsageError("--project given twice")
    name = value
  }
  return { name, rest }
}

/**
 * `--project <名前>` の側を決める（projects.md の 10 節）。projects を書いた設定だけ。名前は、フロントかバックエンドの、根の終わりの
 * フォルダの名前（約束の根の名前と、知らない名前は、誤り。使える名前を並べる）。`--env` と一緒には、書けない
 */
function projectChoiceOf(
  configPath: string,
  config: LoadedConfig,
  name: string,
  env: string | null
): ProjectChoice {
  const roots = projectRootsAt(configPath, config)
  if (roots === null) {
    throw new UsageError(
      `--project <name> goes with projects in the config (${configPath} has no projects)`
    )
  }
  if (env !== null) throw new UsageError("--project and --env cannot be passed together")
  const choices: ProjectChoice[] = [
    ...roots.frontends.map((root) => ({
      side: "frontend" as const,
      name: basename(root),
      root,
      roots
    })),
    { side: "backend", name: basename(roots.backend), root: roots.backend, roots }
  ]
  const names = choices.map((c) => c.name).join(", ")
  const matched = choices.filter((c) => c.name === name)
  if (matched.length > 1) {
    throw new UsageError(
      `${name} in --project names more than one project (the folders of projects.frontend and projects.backend end with the same name)`
    )
  }
  const [choice] = matched
  if (choice === undefined) {
    throw new UsageError(
      name === basename(roots.contract)
        ? `${name} in --project is the contract project; pass a frontend or the backend (${names})`
        : `${name} in --project is not a frontend or the backend in ${configPath} (${names})`
    )
  }
  return choice
}

/**
 * 引数から、流す組と、規約の写し先を作る。設定のファイルがあれば、それから作る（SPEC 8.2 節）。
 * 無ければ、今までどおり、引数だけから 1 組。設定に environments があれば、environment ごとに組を作る（SPEC 8.2.1 節）
 */
function optionsOf(
  args: readonly string[],
  io: Io,
  allowEmpty = false,
  /** `--project <名前>` を、側の名前として読むか（check だけ。projects.md の 10 節） */
  projectAllowed = false
): ParsedOptions {
  const taken = takeEnv(args)
  const found = findConfig(taken.rest, io)
  const { configPath } = found
  // 設定のファイルがあるときの check だけ、`--project <名前>` を側の名前として取り出す（設定のファイルが無い流し方の
  // `--project <tsconfig>` は、今までどおり）
  const pickedProject =
    configPath !== null && projectAllowed
      ? takeProject(found.rest)
      : { name: null, rest: found.rest }
  const { rest } = pickedProject
  if (configPath === null) {
    if (taken.env !== null) {
      throw new UsageError(
        "--env goes with environments in a config file (there is no config file)"
      )
    }
    // 引数だけで流すときは、Scenes のファイルを必ず渡すので、名指し（SPEC 8.5 節）
    return {
      runs: [parseGenerateArgs(rest)],
      rules: rulesTargetsOf(null, null, io),
      skills: skillTargetsOf(null, null, io),
      claudes: [],
      project: null,
      named: true,
      java: null,
      registry: null,
      noDefinitions: null,
      unknownKinds: [],
      environments: null
    }
  }

  // 設定のファイルがあるとき、一緒に渡せるのは、Scenes のファイル、--config、update の --relayout と --accept-regressed、
  // check の --strict だけ（SPEC 8.5 節。命令に合わないものは、runDiagrams で落とし、取り除いてある）
  const given: string[] = []
  let relayout = false
  for (const arg of rest) {
    if (arg === "--relayout") {
      relayout = true
      continue
    }
    if (arg.startsWith("-")) {
      const eq = arg.indexOf("=")
      const name = arg.startsWith("--") && eq > 0 ? arg.slice(0, eq) : arg
      if (CONFIG_EXCLUSIVE.includes(name)) {
        throw new UsageError(
          `${name} cannot be passed when there is a config file (${configPath}); write it in the config`
        )
      }
      throw new UsageError(`unknown argument: ${arg}`)
    }
    given.push(arg)
  }
  const config = loadConfig(configPath)
  requireProjectRoots(configPath, config)
  const project =
    pickedProject.name === null
      ? null
      : projectChoiceOf(configPath, config, pickedProject.name, taken.env)
  // フロントの名前を渡したら、フロントが 2 つ以上なら、`--env <名前>` と同じ流れ（projects.md の 10 節）
  const envName =
    taken.env ??
    (project?.side === "frontend" && frontendsOf(config.declared ?? config).length >= 2
      ? project.name
      : null)
  const java = javaSettingOf(configPath, config)
  const environments = config.environments
  // 定義が 1 つも無いとき（init の直後など）。止めずに、言う（visualize と update は、言うだけで 0。check は、定義が無くても
  // できる検査を流す。config-file.md の 2 節）
  const empty = allowEmpty ? emptyUsecasesOf(configPath, config) : null
  // フロントが 2 つ以上なら、フロント（と、バックエンド）ごとに流す（projects.md の 8 節）
  const fronts = frontendConfigsOf(config)
  const multi = fronts.length >= 2
  if (empty !== null) {
    if (envName !== null) {
      const names = multi ? splitNamesOf(config, fronts) : Object.keys(environments ?? {})
      if (environments === undefined && !multi) {
        throw new UsageError(`${configPath} has no environments, so --env cannot be passed`)
      }
      if (!names.includes(envName)) {
        throw new UsageError(
          `${envName} in --env is not among the ${multi ? "frontends and the backend" : "environments"} in ${configPath} (${names.join(", ")})`
        )
      }
    }
    const [first] = given
    if (first !== undefined) throw new UsageError(`${first} is not in usecases in the config`)
    return {
      runs: [],
      rules: rulesTargetsOf(configPath, config, io),
      skills: skillTargetsOf(configPath, config, io),
      claudes: claudeTargetsOf(configPath, config),
      project,
      named: false,
      java,
      registry: registrySettingOf(configPath, config),
      noDefinitions: empty,
      unknownKinds: [],
      environments: null
    }
  }
  // 設定の表にも、どの定義の authorizations にも無い種別（projects.md の 6 節）。種別を書いたフロントがあるときだけ、定義を読む
  const declaredFronts = frontendsOf(config.declared ?? config)
  const files =
    declaredFronts.some((f) => f.kinds !== null) || multi
      ? definitionFilesOf(configPath, config)
      : []
  const fileKinds = new Map(files.map((f) => [f, fileKindsOf(f)]))
  const unknownKinds = unknownKindLines(
    configPath,
    declaredFronts,
    new Set([...configActorKindsOf(config), ...[...fileKinds.values()].flatMap((k) => [...k.keys])])
  )
  // そのフロントが始めるユースケースは、シーンを始められる種別で決める（空の並びは、書かないのと同じ。projects.md の 6 節）
  const kindsOfFile = new Map([...fileKinds].map(([f, k]) => [f, k.starting]))
  if (multi) {
    const splits = projectSplitsOf(config, fronts, kindsOfFile)
    const names = splits.filter((sp) => sp.used).map((sp) => sp.split.name)
    if (envName !== null && !splits.some((sp) => sp.split.name === envName)) {
      throw new UsageError(
        `${envName} in --env is not among the frontends and the backend in ${configPath} (${splits.map((sp) => sp.split.name).join(", ")})`
      )
    }
    const runs = splits
      .filter((sp) => envName === null || sp.split.name === envName)
      .map((sp) => ({
        name: sp.split.name,
        side: sp.split.side,
        runs: configRuns(configPath, sp.config, given, relayout, java, null, sp.split)
      }))
      .filter((e) => e.runs.length > 0)
    // check --project <フロント> で、そのフロントが始めるユースケースがまだ無い（projects.md の 6 節: 自分のユースケースを
    // まだ持たないフロントも書ける）ときは、止めずに、図の比べの無い見方で流す
    const ownless = project !== null && taken.env === null && given.length === 0 && envName !== null
    if (runs.length === 0 && !ownless) {
      throw new UsageError(
        envName === null
          ? "no frontend or backend has use cases to run"
          : `the use cases of the given scenes files are not in ${envName}`
      )
    }
    const base = relative(process.cwd(), dirname(resolve(configPath)))
    return {
      runs: [],
      rules: rulesTargetsOf(configPath, config, io),
      skills: skillTargetsOf(configPath, config, io),
      claudes: claudeTargetsOf(configPath, config),
      project,
      named: given.length > 0,
      java,
      registry: registrySettingOf(configPath, config),
      noDefinitions: null,
      unknownKinds,
      environments: {
        out: isAbsolute(config.out) ? config.out : join(base, config.out),
        names,
        runs
      }
    }
  }
  if (environments === undefined) {
    if (envName !== null) {
      throw new UsageError(`${configPath} has no environments, so --env cannot be passed`)
    }
    return {
      runs: configRuns(configPath, config, given, relayout, java),
      rules: rulesTargetsOf(configPath, config, io),
      skills: skillTargetsOf(configPath, config, io),
      claudes: claudeTargetsOf(configPath, config),
      project,
      named: given.length > 0,
      java,
      registry: registrySettingOf(configPath, config),
      noDefinitions: null,
      unknownKinds,
      environments: null
    }
  }
  const names = Object.keys(environments)
  if (envName !== null && !names.includes(envName)) {
    throw new UsageError(
      `${envName} in --env is not among the environments in ${configPath} (${names.join(", ")})`
    )
  }
  // 全部の environment の組を作る（exclude の誤りは、--env で 1 つだけを流すときも、全部を見る）
  const all = names.map((name) => ({
    name,
    runs: configRuns(configPath, config, given, relayout, java, {
      name,
      ...(environments[name] ?? {})
    })
  }))
  // Scenes のファイルを渡したときは、そのユースケースを、外していない environment の全部で流す
  const runs = all.filter((e) => (envName === null || e.name === envName) && e.runs.length > 0)
  if (runs.length === 0) {
    throw new UsageError(
      envName === null
        ? "the use cases of the given scenes files are excluded by exclude in every environment"
        : `the use cases of the given scenes files are excluded by exclude in environment ${envName}`
    )
  }
  const base = relative(process.cwd(), dirname(resolve(configPath)))
  return {
    runs: [],
    rules: rulesTargetsOf(configPath, config, io),
    skills: skillTargetsOf(configPath, config, io),
    claudes: claudeTargetsOf(configPath, config),
    project,
    named: given.length > 0,
    java,
    registry: registrySettingOf(configPath, config),
    noDefinitions: null,
    unknownKinds,
    environments: {
      out: isAbsolute(config.out) ? config.out : join(base, config.out),
      names,
      runs
    }
  }
}

/** 設定の usecases の、定義のあるファイルの全部（絶対の道。configGroups の順） */
function definitionFilesOf(configPath: string, config: LoadedConfig): string[] {
  const base = dirname(resolve(configPath))
  const usecases =
    typeof config.usecases === "string"
      ? resolve(base, config.usecases)
      : config.usecases.map((f) => resolve(base, f))
  return configGroups(usecases, base).flatMap((g) => g.files.map((f) => resolve(f)))
}

/**
 * フロントが 2 つ以上のときの、流れの名前（フロントの順、終わりにバックエンド。projects.md の 8 節）。`--env` で選べる名前
 */
function splitNamesOf(config: LoadedConfig, fronts: readonly LoadedConfig[]): string[] {
  const backend = projectRootsOf(config)?.backend ?? ""
  return [...fronts.map((f) => f.frontend?.name ?? ""), basename(backend)]
}

/**
 * フロントが 2 つ以上のときの、流れ（projects.md の 8 節）: フロントごと（設定に書いた順）と、どのフロントも始めない
 * ユースケースのバックエンド。used は、その流れにユースケースがあるか（まとめの目次に並べるか）。kindsOfFile は、定義の
 * ファイル（絶対の道）→ そのファイルの `static authorizations` の種別
 */
function projectSplitsOf(
  config: LoadedConfig,
  fronts: readonly LoadedConfig[],
  kindsOfFile: ReadonlyMap<string, ReadonlySet<string>>
): { split: ProjectSplit; config: LoadedConfig; used: boolean }[] {
  const kindsOf = (f: LoadedConfig): readonly string[] => f.frontend?.kinds ?? []
  const frontKinds = new Set(fronts.flatMap(kindsOf))
  const starts = (front: LoadedConfig, file: string): boolean =>
    [...(kindsOfFile.get(file) ?? [])].some((k) => kindsOf(front).includes(k))
  const files = [...kindsOfFile.keys()]
  const out = fronts.map((front): { split: ProjectSplit; config: LoadedConfig; used: boolean } => {
    const own = new Set(kindsOf(front))
    const keep = (file: string): boolean => starts(front, file)
    return {
      split: {
        side: "frontend",
        name: front.frontend?.name ?? "",
        keep,
        // ほかのフロントにだけ並ぶ種別は、図のアクターに出さない
        hiddenKinds: new Set([...frontKinds].filter((k) => !own.has(k)))
      },
      config: front,
      used: files.some(keep)
    }
  })
  const backendKeep = (file: string): boolean => !fronts.some((f) => starts(f, file))
  const [first] = fronts
  out.push({
    split: {
      side: "backend",
      name: basename(projectRootsOf(config)?.backend ?? ""),
      keep: backendKeep,
      hiddenKinds: new Set()
    },
    config: first ?? config,
    used: files.some(backendKeep)
  })
  return out
}

/**
 * 設定の usecases がフォルダで、定義のあるファイルが 1 つも無ければ、そのフォルダ（流したフォルダから見た道）。あれば null。
 * フォルダが読めないなどの誤りは、今までどおり（configGroups が言う）
 */
function emptyUsecasesOf(configPath: string, config: LoadedConfig): string | null {
  if (typeof config.usecases !== "string") return null
  const base = relative(process.cwd(), dirname(resolve(configPath)))
  const usecases = isAbsolute(config.usecases) ? config.usecases : join(base, config.usecases)
  return configGroups(usecases, usecases, true).length === 0 ? usecases : null
}

/** 設定から、流す組を作る。道は、設定のファイルのあるフォルダから見たものを、流したフォルダから見たものに直す */
function configRuns(
  configPath: string,
  config: LoadedConfig,
  given: readonly string[],
  relayout: boolean,
  java: JavaSetting | null,
  env: (RobustiveEnvironment & { readonly name: string }) | null = null,
  split: ProjectSplit | null = null
): GenerateOptions[] {
  const base = relative(process.cwd(), dirname(resolve(configPath)))
  const pathOf = (p: string): string => (isAbsolute(p) ? p : join(base, p))
  // environment の source と entries は、頭のものに足す。views、trigger、navigate は、あれば代わりに使う（SPEC 8.2.1 節）
  // どのフロントも始めないユースケースの流れは、フロントのコードを読まない（projects.md の 8 節）
  const sources =
    split?.side === "backend" ? [] : [...(config.source ?? []), ...(env?.source ?? [])].map(pathOf)
  const trigger = env?.trigger ?? config.trigger
  const navigate = env?.navigate ?? config.navigate
  const views = env?.views ?? config.views
  if (
    split?.side !== "backend" &&
    sources.length === 0 &&
    (trigger !== undefined || navigate !== undefined || views !== undefined)
  ) {
    throw new UsageError(
      `${configPath}: ${env === null ? "" : `environments.${env.name}: `}trigger, navigate and views go with source`
    )
  }
  const usecases =
    typeof config.usecases === "string" ? pathOf(config.usecases) : config.usecases.map(pathOf)
  // environment の根は <out>/<名前>（その下は、environment の無いときと同じ形）。フロントが 2 つ以上なら、フロント（と、
  // バックエンド）ごとに、同じ並び（projects.md の 8 節）
  const name = env?.name ?? split?.name
  const out = name === undefined ? pathOf(config.out) : join(pathOf(config.out), name)
  let groups = configGroups(usecases, out)
  const all = new Set(groups.flatMap((g) => g.files.map((f) => resolve(f))))
  // この environment が使わないユースケースを外す（定義に無い名前、全部を外すことは、誤り）
  if (env?.exclude !== undefined) {
    groups = excludedGroups(groups, env.exclude, `${configPath}: environments.${env.name}`)
  }
  // このフロントが始めないユースケースを外す（projects.md の 8 節。全部が外れても、誤りにしない）
  if (split !== null) {
    groups = groups
      .map((g) => ({ ...g, files: g.files.filter((f) => split.keep(resolve(f))) }))
      .filter((g) => g.files.length > 0)
  }
  // 外したユースケース（絞る前と、絞ったあとの差）。Scenes のファイルを渡して、さらに絞ったものは、含めない
  const kept = new Set(groups.flatMap((g) => g.files.map((f) => resolve(f))))
  const javaExcluded = [...all].filter((f) => !kept.has(f)).map(usecaseNameOf)
  // Scenes のファイルを渡せば、そのユースケースだけ（設定の usecases に無いファイルは、誤り）
  if (given.length > 0) {
    for (const f of given) {
      if (!all.has(resolve(f))) throw new UsageError(`${f} is not in usecases in the config`)
    }
    const wanted = new Set(given.map((f) => resolve(f)))
    groups = groups
      .map((g) => ({ ...g, files: g.files.filter((f) => wanted.has(resolve(f))) }))
      .filter((g) => g.files.length > 0)
  }
  const entries: EntrySpec[] = [...(config.entries ?? []), ...(env?.entries ?? [])].flatMap((e) =>
    e.files.map((f) => ({ boundary: e.boundary, actor: e.actor, path: pathOf(f) }))
  )
  // 全体の目次は、ドメインの組の、終わりの 1 つで書く（引数で、ドメインごとに --root を渡して流したときと、同じ中身）
  const lastRooted = groups.reduce((last, g, i) => (g.root !== null ? i : last), -1)
  return groups.map((g, i) => ({
    files: g.files,
    out: g.out,
    sources,
    project: config.project === undefined ? null : pathOf(config.project),
    trigger: trigger ?? "trigger",
    navigate: navigate ?? "navigateTo",
    views: views ?? "Views",
    maxWidth: config.maxWidth ?? DEFAULT_MAX_WIDTH,
    relayout,
    root: i === lastRooted ? g.root : null,
    entries,
    partial: given.length > 0,
    subjects: subjectListOf(config.subjects),
    architecture: config.architecture ?? "standalone",
    javaMain: java === null ? null : java.pathOf(java.target.layout.implementationMain),
    javaExcluded,
    domain: domainOf(g),
    projectRoots: projectRootsAt(configPath, config),
    ...(split === null || split.hiddenKinds.size === 0 ? {} : { hiddenKinds: split.hiddenKinds })
  }))
}

/**
 * フロントが 2 つ以上のときの、1 つの流れ（projects.md の 8 節）: フロントか、どのフロントも始めないユースケースの
 * バックエンド。図は `<out>/<name>/…`
 */
interface ProjectSplit {
  readonly side: "frontend" | "backend"
  /** 根の終わりのフォルダの名前 */
  readonly name: string
  /** この流れのユースケースか（定義のファイルの絶対の道） */
  readonly keep: (file: string) => boolean
  /** 図のアクターに出さない種別（ほかのフロントにだけ並ぶ種別） */
  readonly hiddenKinds: ReadonlySet<string>
}

interface Loaded {
  readonly file: string
  readonly usecase: UsecaseDef
  readonly facts: UsecaseFacts
}

/** 読んだ定義とコード。code は、`--source` が無ければ null */
interface LoadResult {
  readonly items: readonly Loaded[]
  readonly code: CodeResult | null
  /** `--source` から集めたファイル（check が、まだ書いていない印を探す） */
  readonly sourceFiles: readonly string[]
}

/**
 * 定義の @next の誤り（SPEC 4.7 節）を、シーンの順に、標準エラーに言う。reported にある行（ほかの組や environment で、
 * もう言ったもの）は、言わない
 */
function reportDefinitionErrors(
  file: string,
  usecase: UsecaseDef,
  reported: Reported,
  io: Io
): void {
  for (const e of definitionErrors(usecase)) {
    const line = `[WARN]: ${file}: ${usecase.typeName}: ${e}\n`
    if (reported.next.has(line)) continue
    reported.next.add(line)
    io.stderr(line)
  }
}

/**
 * static authorizations の無い Scenario のクラスと、中身を読めないクラス（SPEC 4.12 節）を、ファイルの順に、標準エラーに
 * 言う（無いクラスが先）。reported にある行は、言わない。読めないクラスは、check の数に入れない
 */
function reportAuthorizationErrors(
  file: string,
  usecase: UsecaseDef,
  reported: Reported,
  io: Io
): void {
  for (const e of authorizationErrors(usecase)) {
    const line = `[WARN]: ${file}: ${e}\n`
    if (reported.authorizations.has(line)) continue
    reported.authorizations.add(line)
    io.stderr(line)
  }
  for (const w of authorizationWarnings(usecase)) {
    const line = `[WARN]: ${file}: ${w}\n`
    if (reported.unreadableAuthorizations.has(line)) continue
    reported.unreadableAuthorizations.add(line)
    io.stderr(line)
  }
  // static authorizations のある定義の @actor（SPEC 4.12.1 節）。シーンの順。check は、落とさない
  for (const w of actorAnnotationWarnings(usecase)) {
    const line = `[WARN]: ${file}: ${usecase.typeName}: ${w}\n`
    if (reported.actorAnnotations.has(line)) continue
    reported.actorAnnotations.add(line)
    io.stderr(line)
  }
}

/**
 * だれも始められないシーン（SPEC 4.12.1 節。呼び出す所も無いものは、警告として）を、シーンの順に、標準エラーに言う。入口を見るので、コードから読んだこと（facts）
 * のあとに言う。reported にある行は、言わない
 */
function reportUnstartable(
  file: string,
  usecase: UsecaseDef,
  facts: UsecaseFacts,
  reported: Reported,
  io: Io
): void {
  for (const e of unstartableErrors(usecase, facts)) {
    const line = `[WARN]: ${file}: ${usecase.typeName}: ${e}\n`
    if (reported.unstartable.has(line)) continue
    reported.unstartable.add(line)
    io.stderr(line)
  }
  // 呼び出す所も無いものは、警告にとどめる（check は、落とさない。誤りの数にも入れない）
  for (const w of unstartableWarnings(usecase, facts)) {
    const line = `[WARN]: ${file}: ${usecase.typeName}: ${w}\n`
    if (reported.uncalledUnstartable.has(line)) continue
    reported.uncalledUnstartable.add(line)
    io.stderr(line)
  }
}

/** 入口から読んだ、入るシーン（scaffold が、だれも始められないシーンを言うのに使う）。読めなければ null（警告も言わない） */
function quietEntriesOf(
  specs: readonly EntrySpec[],
  usecases: readonly UsecaseDef[]
): ReturnType<typeof readEntries> | null {
  if (specs.length === 0) return null
  try {
    return readEntries(specs, usecases)
  } catch {
    return null
  }
}

/** 言った誤りの行（組と environment をまたいで、同じ行を 1 度だけ言い、check が数える） */
interface Reported {
  /** 定義の @next の誤り（SPEC 4.7 節） */
  readonly next: Set<string>
  /** static authorizations の無い Scenario のクラス（SPEC 4.12 節） */
  readonly authorizations: Set<string>
  /** static authorizations の中身を読めない Scenario のクラス（SPEC 4.12 節。check は、落とさない） */
  readonly unreadableAuthorizations: Set<string>
  /** static authorizations のある定義の、@actor（SPEC 4.12.1 節。check は、落とさない） */
  readonly actorAnnotations: Set<string>
  /** だれも始められないシーン（SPEC 4.12.1 節） */
  readonly unstartable: Set<string>
  /** だれも始められないシーンのうち、呼び出す所も無いもの（SPEC 4.12.1 節。check は、落とさない） */
  readonly uncalledUnstartable: Set<string>
  /** 主語が、設定の architecture と合わないシーン（SPEC 4.10 節） */
  readonly architecture: Set<string>
}

/**
 * 主語が、設定の architecture と合わないシーン（SPEC 4.10 節）を、シーンの順に、標準エラーに言う。architecture が null
 * （設定のファイルを使わない流し方）なら、見ない。reported にある行は、言わない
 */
function reportArchitectureErrors(
  file: string,
  usecase: UsecaseDef,
  architecture: Architecture | null,
  reported: Reported,
  io: Io
): void {
  if (architecture === null) return
  for (const e of architectureErrors(usecase, architecture)) {
    const line = `[WARN]: ${file}: ${usecase.typeName}: ${e}\n`
    if (reported.architecture.has(line)) continue
    reported.architecture.add(line)
    io.stderr(line)
  }
}

/**
 * 定義とコードを読む。読めなければ null（誤りは、標準エラーに出してある）。定義の @next の誤りと、static authorizations
 * の無い Scenario は、読んだ定義ごとに言う（図を作らなくても。SPEC 4.7 節、4.12 節）
 */
function load(options: GenerateOptions, io: Io, reported: Reported): LoadResult | null {
  const all: { file: string; usecase: UsecaseDef }[] = []
  /** 種別を除いた定義 → 書いたままの定義（だれも始められないシーンは、書いたままの定義で言う） */
  const declaredOf = new Map<UsecaseDef, UsecaseDef>()
  let failed = false
  for (const file of options.files) {
    let result
    try {
      result = readScenesFile(file, options.subjects)
    } catch (e) {
      io.stderr(`[ERROR]: ${file}: cannot read (${errorCode(e)})\n`)
      failed = true
      continue
    }
    for (const w of result.warnings) io.stderr(`[WARN]: ${file}: ${w}\n`)
    if (result.usecases.length === 0) {
      io.stderr(
        `[ERROR]: ${file}: ${result.typeForms.length > 0 ? typeFormProblem(result.typeForms) : NO_DEFINITION_PROBLEM}\n`
      )
      failed = true
    }
    for (const usecase of result.usecases) {
      const same = all.find((u) => u.usecase.name === usecase.name)
      if (same) {
        io.stderr(
          `[ERROR]: ${file}: use case ${usecase.name} is also in ${same.file} (the diagram names would collide)\n`
        )
        failed = true
        continue
      }
      // 図のアクターに出さない種別（ほかのフロントにだけ並ぶ種別。projects.md の 8 節）の行を除く。誤りは、書いたままの
      // 定義で言う
      const shown = withoutKinds(usecase, options.hiddenKinds)
      if (shown !== usecase) declaredOf.set(shown, usecase)
      all.push({ file, usecase: shown })
      reportDefinitionErrors(file, usecase, reported, io)
      reportAuthorizationErrors(file, usecase, reported, io)
      reportArchitectureErrors(file, usecase, options.architecture, reported, io)
    }
  }

  // 一覧に無い主語は、主語ごとに 1 度、初めて出た所を添えて言う（SPEC 4.10 節。図は、今までどおりに読む）
  for (const { subject, usecase, scene } of unlistedSubjects(all.map((u) => u.usecase))) {
    const file = all.find((u) => u.usecase === usecase)?.file ?? ""
    io.stderr(
      `[WARN]: ${file}: ${usecase.typeName}: ${scene.course}/${scene.key}: the subject "${subject}" is not in the list; add it to subjects in the config\n`
    )
  }

  // goals のシーンの主語が、アクターなら、シーンごとに言う（SPEC 4.10 節。図は、今までどおり。check は、落とさない）。
  // 直す先は、設定の architecture に合わせる（standalone なら システムは。client-server と、引数だけの流し方は、今の文）
  const goalFix =
    options.architecture === "standalone"
      ? 'change it to "システムは"'
      : 'change it to "バックエンドは" or "フロントエンドは"'
  for (const { subject, usecase, scene } of goalActorScenes(all.map((u) => u.usecase))) {
    const file = all.find((u) => u.usecase === usecase)?.file ?? ""
    io.stderr(
      `[WARN]: ${file}: ${usecase.typeName}: ${scene.course}/${scene.key}: the subject of a goals scene is an actor (${subject}); ${goalFix}\n`
    )
  }

  // `--project`: 型の検査器（無ければ、たどらない）
  let project: Project | null = null
  if (options.project !== null) {
    try {
      const loaded = loadProject(options.project)
      for (const w of loaded.warnings) io.stderr(`[WARN]: ${w}\n`)
      project = loaded.project
    } catch (e) {
      io.stderr(`[ERROR]: ${options.project}: cannot read (${errorCode(e)})\n`)
      failed = true
    }
  }

  // `--source`: コードから読む
  let sourceFiles: string[] = []
  try {
    sourceFiles = collectSourceFiles(options.sources)
  } catch (e) {
    io.stderr(`[ERROR]: --source: cannot read (${errorCode(e)})\n`)
    failed = true
  }
  if (failed) return null

  const usecases = all.map((u) => u.usecase)
  const tsRead =
    options.sources.length > 0
      ? readCode(sourceFiles, usecases, {
          trigger: options.trigger,
          navigate: options.navigate,
          views: options.views,
          project
        })
      : null
  for (const w of tsRead?.warnings ?? []) io.stderr(`[WARN]: ${w}\n`)

  // バックエンドが Java なら、Java の振る舞いからも、つながりを読み、TypeScript の線と足し合わせる（SPEC 4.11 節）
  let read = tsRead
  if (options.javaMain !== null) {
    let java: JavaBehaviorResult
    try {
      java = readJavaCode(options.javaMain, usecases, options.javaExcluded)
    } catch (e) {
      io.stderr(`[ERROR]: ${options.javaMain}: cannot read (${errorCode(e)})\n`)
      return null
    }
    for (const w of java.warnings) io.stderr(`[WARN]: ${w}\n`)
    read = withJava(tsRead, java, usecases)
  }

  // `--entry`: 画面の外の入口（SPEC 4.4.1 節）
  let entries: ReturnType<typeof readEntries> | null = null
  if (options.entries.length > 0) {
    try {
      entries = readEntries(options.entries, usecases)
    } catch (e) {
      io.stderr(`[ERROR]: --entry: cannot read (${errorCode(e)})\n`)
      return null
    }
    for (const w of entries.warnings) io.stderr(`[WARN]: ${w}\n`)
  }

  // 入口のファイルの中で、入口として読んだ、シーンを作る式は、読めなかった式に数えない（例外の入口。SPEC 4.4.1 節）。
  // `--source` と `--entry` で、同じファイルの道の書き方が違ってもよいように、絶対の道で比べる
  const entryCalls = new Set(
    (entries?.calls ?? []).map((c) => callId(resolve(c.file), c.line, c.usecase, c.course, c.scene))
  )
  const counted = (u: UnreadSceneCall): boolean =>
    !entryCalls.has(callId(resolve(u.file), u.line, u.usecase, u.course, u.scene))
  const code: CodeResult | null =
    read === null || entryCalls.size === 0 ? read : { ...read, unread: read.unread.filter(counted) }

  const typeEntities = new Map<string, readonly { scene: string; entity: EntityRef }[]>()
  if (project !== null) {
    for (const file of options.files) {
      const ofFile = all.filter((u) => u.file === file).map((u) => u.usecase)
      const r = readTypeEntities(project, file, ofFile)
      for (const w of r.warnings) io.stderr(`[WARN]: ${w}\n`)
      for (const [name, list] of r.entities) typeEntities.set(name, list)
    }
  }

  const items = all.map(({ file, usecase }) => ({
    file,
    usecase,
    facts: {
      ...(code?.facts.get(usecase.name) ?? NO_FACTS),
      entities: typeEntities.get(usecase.name) ?? [],
      entries: entries?.entries.get(usecase.name) ?? [],
      // コード（--source）を読んだか（読んだのに、画面から呼ばれていない操作は、誤りとして見せる。SPEC 5.2 節）。
      // Java の振る舞いだけを読んだときは、画面を読んでいないので、数えない
      sourceRead: tsRead !== null
    }
  }))
  // だれも始められないシーン（SPEC 4.12.1 節）は、入口を読んでから言う
  for (const item of items) {
    reportUnstartable(
      item.file,
      declaredOf.get(item.usecase) ?? item.usecase,
      item.facts,
      reported,
      io
    )
  }
  return { items, code, sourceFiles }
}

/**
 * 定義の `static authorizations` から、種別 hidden の行を除いたもの（図のアクターを、そのフロントの種別と、どのフロントにも
 * 並ばない種別にする。projects.md の 8 節）。除くものが無ければ、そのまま
 */
function withoutKinds(usecase: UsecaseDef, hidden: ReadonlySet<string> | undefined): UsecaseDef {
  if (hidden === undefined || hidden.size === 0) return usecase
  const classes = usecase.scenarioClasses
  if (classes === undefined || !authorizationKindsOf(usecase).some((k) => hidden.has(k))) {
    return usecase
  }
  return {
    ...usecase,
    scenarioClasses: classes.map((c) =>
      c.grants === undefined ? c : { ...c, grants: c.grants.filter((g) => !hidden.has(g.kind)) }
    )
  }
}

/**
 * TypeScript から読んだことに、Java の振る舞いから読んだつながりを、足し合わせる（SPEC 4.11 節）。同じ線は 1 本（TypeScript
 * の線が先、Java の線は、無いものだけを後ろに）。読めなかった式は、TypeScript のあとに、Java のものを並べる
 */
function withJava(
  read: CodeResult | null,
  java: JavaBehaviorResult,
  usecases: readonly UsecaseDef[]
): CodeResult {
  const facts = new Map<string, UsecaseFacts>()
  for (const u of usecases) {
    const base = read?.facts.get(u.name) ?? NO_FACTS
    const added = (java.transitions.get(u.name) ?? []).filter(
      (t) => !base.transitions.some((b) => b.from === t.from && b.to === t.to)
    )
    facts.set(u.name, { ...base, transitions: [...base.transitions, ...added] })
  }
  return {
    facts,
    warnings: [...(read?.warnings ?? []), ...java.warnings],
    unread: [...(read?.unread ?? []), ...java.unread]
  }
}

/**
 * 出力先にある、そのユースケースの図のファイル（`<ユースケース>.robustive.svg` と `<ユースケース>.*.robustive.svg`）。
 * データの行が読めれば、そのユースケースの名前でも確かめる（名前の前方一致で、別のユースケースの図を拾わない）。
 * 名前の順。フォルダが無ければ空
 */
function diagramFilesOf(out: string, usecase: { readonly name: string }): string[] {
  if (!existsSync(out)) return []
  const whole = `${usecase.name}.robustive.svg`
  return readdirSync(out)
    .filter(
      (f) => f === whole || (f.startsWith(`${usecase.name}.`) && f.endsWith(".robustive.svg"))
    )
    .filter((f) => {
      const data = readDiagramData(readFileSync(join(out, f), "utf8"))
      return data === null || data.usecase === usecase.name
    })
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
}

/** 赤くしたもの（ユースケースの名前と、シーン） */
type RedEntry = { readonly usecase: string; readonly red: RedScene }

const RED_HEADINGS: readonly [RedKind, string][] = [
  ["uncalled", "operations with no call site"],
  ["unreached", "scenes with no incoming edge"]
]

/**
 * 赤くしたものの一覧（SPEC 5.2 節）。全部の図を作った（見た）あとに、種類ごとに、数と 1 つ 1 行で出す。
 * 順は、入力のユースケースの順、シーンの並びの順。1 つも無ければ、何も出さない
 */
function printRedList(entries: readonly RedEntry[], io: Io): void {
  for (const [kind, heading] of RED_HEADINGS) {
    const list = entries.filter((e) => e.red.kind === kind)
    if (list.length === 0) continue
    io.stderr(`${heading} (${list.length}):\n`)
    for (const { usecase, red } of list) {
      io.stderr(`  ${usecase}: ${red.scene} — ${red.files.join(", ")}\n`)
    }
  }
}

const UNREAD_REASONS: Readonly<Record<UnreadReason, (usecase: string) => string>> = {
  "no-table": (usecase) => `this file has no handler table for ${usecase}`,
  unreached: () => "inside a function that no handler reaches (the file has a handler table)",
  "unreadable-key": () =>
    "inside a handler whose key cannot be read (for example, the key is written as a literal string instead of an alias from keys)",
  // Java の振る舞い（SPEC 4.11 節）
  "no-usecase-name": (usecase) =>
    `the scene is made without the use case and course names (not written as new ${javaUsecaseClassName(usecase)}.<course>.<scene>(…))`,
  "outside-behavior": (usecase) =>
    `outside the behavior class (${javaUsecaseClassName(usecase)}Behavior)`,
  "field-lambda": () => "inside a field (a lambda, for example) of the behavior class",
  "unreached-method": () =>
    "inside the behavior class, but in a method that no scene method reaches"
}

/**
 * 目次に書く、読めなかった式の理由（短い形）。目次の文で、check が、今ある目次と照らす鍵でもあるので、変えない
 * （端末には、UNREAD_SHORT_EN の文に置き換えて出す。SPEC 8 節）
 */
const UNREAD_SHORT: Readonly<Record<UnreadReason, string>> = {
  "no-table": "処理の表が無い",
  unreached: "どの処理からも、たどれない関数の中",
  "unreadable-key": "鍵が読めない処理の中",
  "no-usecase-name": "ユースケースとコースの名前が無い",
  "outside-behavior": "振る舞いのクラスの外",
  "field-lambda": "フィールドの中",
  "unreached-method": "どのシーンのメソッドからも、たどれないメソッドの中"
}

/** 端末に出す、読めなかった式の理由（UNREAD_SHORT と同じ中身の、英語の文。SPEC 8 節） */
const UNREAD_SHORT_EN: Readonly<Record<UnreadReason, string>> = {
  "no-table": "no handler table",
  unreached: "inside a function no handler reaches",
  "unreadable-key": "inside a handler whose key cannot be read",
  "no-usecase-name": "no use case and course names",
  "outside-behavior": "outside the behavior class",
  "field-lambda": "inside a field",
  "unreached-method": "inside a method no scene method reaches"
}

/** 読めなかった式の、直し方 */
function unreadFixOf(u: UnreadSceneCall): string {
  const name = javaUsecaseClassName(u.usecase)
  switch (u.reason) {
    case "no-usecase-name":
      return `make it with the use case and course names: new ${name}.${javaCourseTypeName(u.course)}.${u.scene}(…)`
    case "outside-behavior":
    case "field-lambda":
    case "unreached-method":
      return `move it into a scene method in a field of ${name}Behavior (scenes, for example), or into a ${name}Behavior method called from one`
    default:
      return `move it into a behavior handler of ${u.usecase} (a handler with a key)`
  }
}

/**
 * 目次に書く、読めなかった式（SPEC 5.3 節、8.4 節）。行の番号は入れない。ファイルの道は、目次のフォルダ（out）から見た
 * 相対の道（区切りは `/`）。流したフォルダや、機械に寄らない
 */
function unreadWarningsOf(
  read: LoadResult,
  out: string,
  roots?: ProjectRoots | null
): TocWarning[] {
  return (read.code?.unread ?? []).map((u) => {
    // projects を書けば、根を重ねた所から見た道（フォルダの名前に寄らない。projects.md の 4 節）
    const file = relative(overlaidPath(resolve(out), roots), overlaidPath(resolve(u.file), roots))
      .split(sep)
      .join("/")
    return {
      usecase: u.usecase,
      text: `${u.course}/${u.scene} — ${file}（${UNREAD_SHORT[u.reason]}）`
    }
  })
}

/**
 * 端末に出す違いの行の、読めなかった式の文（docs/specifications/check.md の 7 節）。目次の文（`<コース>/<シーン> — <道>（<理由>）`。
 * 道は、目次のフォルダ out から見た道）の道を、流したフォルダから見た相対の道（区切りは `/`）に変え、理由を、英語の文
 * （` (<理由>)`）に置き換える。比べる中身（目次の文）は、変えない。形が読めなければ、そのまま
 */
function terminalWarningOf(out: string, roots?: ProjectRoots | null): (warning: string) => string {
  const reasons = Object.keys(UNREAD_SHORT) as UnreadReason[]
  return (warning) => {
    const reason = reasons.find((r) => warning.endsWith(`（${UNREAD_SHORT[r]}）`))
    const at = warning.indexOf(" — ")
    if (reason === undefined || at < 0) return warning
    const end = warning.length - UNREAD_SHORT[reason].length - 2
    if (end <= at + 3) return warning
    const file = warning.slice(at + 3, end)
    const real = unoverlaidPath(resolve(overlaidPath(resolve(out), roots), file), roots)
    const shown = relative(process.cwd(), real).split(sep).join("/")
    return `${warning.slice(0, at + 3)}${shown} (${UNREAD_SHORT_EN[reason]})`
  }
}

/**
 * 読めなかった、シーンを作る式の一覧（SPEC 4.8 節）。警告で、終わりの符号は変えない。
 * 1 件に、ファイルと行、作っているシーン、理由、直し方。並びは、ファイルを読む順、行の順。
 * 作るシーンへの `@next` があっても、言う。コードを読まなかったときと、1 件も無いときは、何も出さない
 */
function printUnreadList({ code }: LoadResult, io: Io): void {
  if (code === null) return
  const { unread } = code
  if (unread.length > 0) {
    io.stderr(`unread scene expressions (${unread.length}):\n`)
    for (const u of unread) {
      io.stderr(
        `  ${u.file}:${u.line}: ${u.usecase}: ${u.course}/${u.scene} — ${UNREAD_REASONS[u.reason](u.usecase)}\n`
      )
      io.stderr(`    [HINT]: ${unreadFixOf(u)}\n`)
    }
  }
}

/**
 * 出力先のフォルダにある図の全部（`*.robustive.svg`。名前の符号の順）から、目次の文を作る（SPEC 5.3 節）。
 * 図の行の、作成、ブランチ、コミットは、`changed` か、`previous`（今の目次）から
 */
function tocOf(
  out: string,
  previous: string | null = null,
  changed: ReadonlyMap<string, TocRowStamp> = new Map(),
  warnings?: TocWarnings
): string {
  const files = existsSync(out)
    ? readdirSync(out)
        .filter((f) => f.endsWith(".robustive.svg"))
        .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
    : []
  return buildToc(
    files.map((fileName) => ({ fileName, svg: readFileSync(join(out, fileName), "utf8") })),
    previous,
    changed,
    warnings
  )
}

/**
 * 目次を書く。印の無い README.md は、人の文書なので、書き換えずに警告する。
 * 図の行の、作成、ブランチ、コミットは、今回の実行で中身が変わった図だけ、新しい値にする（ほかは、今の目次の値のまま）。
 * 警告の節は、今回作り直したユースケースの分を、warnings にする（ほかは、今の目次から引き継ぐ）
 */
function writeToc(
  out: string,
  changed: ReadonlyMap<string, TocRowStamp>,
  warnings: TocWarnings,
  io: Io
): void {
  const path = join(out, TOC_FILE)
  const previous = existsSync(path) ? readFileSync(path, "utf8") : null
  if (previous !== null && !isToc(previous)) {
    io.stderr(
      `[WARN]: ${path}: a ${TOC_FILE} without the table of contents mark exists, so the table of contents is not written\n`
    )
    return
  }
  const text = tocOf(out, previous, changed, warnings)
  // 中身が同じなら、書かない（書いたファイルだけを、作った: と言う）。印の違い（古い印）だけなら、書かない
  if (previous !== null && text === withCurrentMark(previous)) return
  writeFileSync(path, text, "utf8")
  io.stdout(`[gen]: ${path}\n`)
}

/**
 * 図を書き換えないときに、目次が変わるか（update が、書き換えるものがあるかを決めるのに使う）。印の無い README.md は、
 * 書かないので、変わらない
 */
function tocWouldChange(out: string, warnings: TocWarnings): boolean {
  if (!existsSync(out)) return false
  const path = join(out, TOC_FILE)
  const previous = existsSync(path) ? readFileSync(path, "utf8") : null
  if (previous !== null && !isToc(previous)) return false
  if (previous === null) return true
  return tocOf(out, previous, new Map(), warnings) !== withCurrentMark(previous)
}

/** 全体の目次が変わるか（tocWouldChange と同じ） */
function rootTocWouldChange(root: string): boolean {
  if (!existsSync(root)) return false
  const path = join(root, TOC_FILE)
  const previous = existsSync(path) ? readFileSync(path, "utf8") : null
  if (previous !== null && !isToc(previous)) return false
  if (previous === null) return true
  return rootTocOf(root) !== withCurrentMark(previous)
}

/**
 * 目次を見る（SPEC 5.3 節、8.4 節）。無い、違う、は、1 行で知らせる（落とさない。違いから出るものなので）。
 * 印の無い README.md は、警告だけ。警告の節は、ここでは比べない（基準として、check が、今の警告と照らす）。
 * 無いか、違えば true を返す（check --strict が落とす）。印の無い README.md は、update でも直らないので、false
 */
function checkToc(out: string, io: Io): boolean {
  const path = join(out, TOC_FILE)
  if (!existsSync(path)) {
    io.stderr(`[INFO]: ${path}: no table of contents (robustive update creates it)\n`)
    return true
  }
  const text = readFileSync(path, "utf8")
  if (!isToc(text)) {
    io.stderr(
      `[WARN]: ${path}: a ${TOC_FILE} without the table of contents mark, so the table of contents is not checked\n`
    )
    return false
  }
  // 図の行の、作成、ブランチ、コミットは、比べない（その欄の無い古い目次は、違うとする）。古い印は、新しい印と見なす
  if (withoutStamps(withCurrentMark(text)) !== withoutStamps(tocOf(out, text))) {
    io.stderr(
      `[INFO]: ${path}: the table of contents differs from the current diagrams (robustive update regenerates it)\n`
    )
    return true
  }
  return false
}

/**
 * 全体の目次の文（SPEC 5.4 節）。根のすぐ下のフォルダのうち、印のある目次（README.md）を持つものの、図の全部から作る。
 * フォルダは、名前の符号の順
 */
function rootTocOf(root: string): string {
  const folders = readdirSync(root, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .filter((name) => {
      const path = join(root, name, TOC_FILE)
      return existsSync(path) && isToc(readFileSync(path, "utf8"))
    })
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
  return buildRootToc(
    folders.map((folder) => {
      const dir = join(root, folder)
      const files = readdirSync(dir)
        .filter((f) => f.endsWith(".robustive.svg"))
        .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
      return {
        folder,
        sources: files.map((fileName) => ({
          fileName,
          svg: readFileSync(join(dir, fileName), "utf8")
        }))
      }
    })
  )
}

/** 全体の目次を書く。印の無い README.md は、人の文書なので、書き換えずに警告する */
function writeRootToc(root: string, io: Io): void {
  const path = join(root, TOC_FILE)
  if (existsSync(path) && !isToc(readFileSync(path, "utf8"))) {
    io.stderr(
      `[WARN]: ${path}: a ${TOC_FILE} without the table of contents mark exists, so the overall table of contents is not written\n`
    )
    return
  }
  const text = rootTocOf(root)
  if (existsSync(path) && withCurrentMark(readFileSync(path, "utf8")) === text) return
  writeFileSync(path, text, "utf8")
  io.stdout(`[gen]: ${path}\n`)
}

/**
 * 全体の目次を見る（SPEC 5.4 節、8.4 節）。無い、違う、は、1 行で知らせる（落とさない）。印の無い README.md は、警告だけ。
 * 無いか、違えば true を返す（checkToc と同じ）
 */
function checkRootToc(root: string, io: Io): boolean {
  const path = join(root, TOC_FILE)
  if (!existsSync(path)) {
    io.stderr(`[INFO]: ${path}: no overall table of contents (robustive update creates it)\n`)
    return true
  }
  const text = readFileSync(path, "utf8")
  if (!isToc(text)) {
    io.stderr(
      `[WARN]: ${path}: a ${TOC_FILE} without the table of contents mark, so the overall table of contents is not checked\n`
    )
    return false
  }
  if (withCurrentMark(text) !== rootTocOf(root)) {
    io.stderr(
      `[INFO]: ${path}: the overall table of contents differs from the current diagrams (robustive update regenerates it)\n`
    )
    return true
  }
  return false
}

/**
 * まとめの目次（environment のあるときの `<out>/README.md`。SPEC 8.2.1 節）を書く。中身が同じなら書かない。
 * 印の無い README.md は、人の文書なので、書き換えずに警告する
 */
function writeEnvironmentsToc(out: string, names: readonly string[], io: Io): void {
  const path = join(out, TOC_FILE)
  const previous = existsSync(path) ? readFileSync(path, "utf8") : null
  if (previous !== null && !isToc(previous)) {
    io.stderr(
      `[WARN]: ${path}: a ${TOC_FILE} without the table of contents mark exists, so the environments table of contents is not written\n`
    )
    return
  }
  const text = buildEnvironmentsToc(names)
  if (previous !== null && withCurrentMark(previous) === text) return
  mkdirSync(out, { recursive: true })
  writeFileSync(path, text, "utf8")
  io.stdout(`[gen]: ${path}\n`)
}

/**
 * まとめの目次を見る（SPEC 8.2.1 節）。無い、違う、は、1 行で知らせる（落とさない）。印の無い README.md は、警告だけ。
 * 無いか、違えば true を返す（check --strict が落とす）
 */
function checkEnvironmentsToc(out: string, names: readonly string[], io: Io): boolean {
  const path = join(out, TOC_FILE)
  if (!existsSync(path)) {
    io.stderr(`[INFO]: ${path}: no environments table of contents (robustive update creates it)\n`)
    return true
  }
  const text = readFileSync(path, "utf8")
  if (!isToc(text)) {
    io.stderr(
      `[WARN]: ${path}: a ${TOC_FILE} without the table of contents mark, so the environments table of contents is not checked\n`
    )
    return false
  }
  if (withCurrentMark(text) !== buildEnvironmentsToc(names)) {
    io.stderr(
      `[INFO]: ${path}: the environments table of contents differs from the environments in the config (robustive update regenerates it)\n`
    )
    return true
  }
  return false
}

/** 基準の図の、読めた 1 つ */
interface BaselineFile {
  readonly fileName: string
  readonly data: DiagramData
}

/**
 * 基準の図（出力先にある、そのユースケースの図のファイル）を読む。読めないもの（データが無い、形の版が違う）は、
 * unreadable に、道と、読めたデータ（読めなければ null）を入れる
 */
function readBaseline(
  out: string,
  files: readonly string[]
): { baseline: BaselineFile[]; unreadable: { path: string; data: DiagramData | null }[] } {
  const baseline: BaselineFile[] = []
  const unreadable: { path: string; data: DiagramData | null }[] = []
  for (const fileName of files) {
    const path = join(out, fileName)
    const data = readDiagramData(readFileSync(path, "utf8"))
    if (data === null || data.format !== FORMAT_VERSION) unreadable.push({ path, data })
    else baseline.push({ fileName, data })
  }
  return { baseline, unreadable }
}

/** 作った図の文から、図のデータ（読めないものは、除く） */
const dataOfFiles = (files: readonly { readonly svg: string }[]): DiagramData[] =>
  files.flatMap((f) => {
    const data = readDiagramData(f.svg)
    return data === null ? [] : [data]
  })

/** 目次の、基準の警告（SPEC 5.3 節）。目次が無い、印が無いときは、無い */
function baselineWarningsOf(out: string): TocWarning[] {
  const tocPath = join(out, TOC_FILE)
  return tocWarnings(existsSync(tocPath) ? readFileSync(tocPath, "utf8") : null)
}

const warningTextsOf = (list: readonly TocWarning[], usecase: string): string[] =>
  list.filter((w) => w.usecase === usecase).map((w) => w.text)

/**
 * 定義の無くなったユースケースの図（SPEC 8.4 節。deviated。消さない）。出力先の図のうち、ownFiles に無く、流した
 * ユースケースのものでないもの。設定の usecases の一部だけを流したとき（partial）は、言わない
 */
function orphanInputs(
  options: GenerateOptions,
  ownFiles: ReadonlySet<string>,
  loadedNames: ReadonlySet<string>
): BaselineInput[] {
  const { out } = options
  if (options.partial || !existsSync(out)) return []
  const others = new Map<string, string[]>()
  const rest = readdirSync(out)
    .filter((f) => f.endsWith(".robustive.svg") && !ownFiles.has(f))
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
  for (const f of rest) {
    const data = readDiagramData(readFileSync(join(out, f), "utf8"))
    const name = data?.usecase ?? f.slice(0, f.indexOf("."))
    // 流したユースケースの図が、別の名前のファイルにあるもの（名前の付け方の外）は、言わない
    if (loadedNames.has(name)) continue
    others.set(name, [...(others.get(name) ?? []), f])
  }
  return [...others].map(([usecase, files]) => ({
    usecase,
    baseline: [],
    current: null,
    baselineWarnings: [],
    currentWarnings: [],
    files
  }))
}

/**
 * 図のファイルの名前が変わる図（specifications/layout.md の 2.1 節）: 同じユースケースで、無くなる図（今のフォルダに
 * あって、今回は作らないもの）が、ちょうど 1 つ、初めて作る図が、ちょうど 1 つなら、名前を変えたものと見る。
 * 新しい図のファイルの名前と、前の図のファイルの名前と、そのデータ。数が合わなければ、null（継がない）
 */
function renamedFileOf(
  before: readonly string[],
  baseline: readonly BaselineFile[],
  usecase: UsecaseDef,
  facts: UsecaseFacts
): { fileName: string; from: string; data: DiagramData } | null {
  if (before.length === 0) return null
  const planned = planDiagrams(usecase, facts).parts.map((p) => p.fileName)
  const fresh = planned.filter((f) => !before.includes(f))
  const gone = before.filter((f) => !planned.includes(f))
  const [fileName] = fresh
  // 読めない図（データが無い、形の版が違う）は、種にしない
  const old = baseline.find((b) => b.fileName === gone[0])
  if (fresh.length !== 1 || gone.length !== 1 || fileName === undefined || old === undefined) {
    return null
  }
  return { fileName, from: old.fileName, data: old.data }
}

/** 1 つのユースケースの、作った図（まだ書いていない） */
interface Built {
  /** 定義のファイル */
  readonly file: string
  readonly usecase: UsecaseDef
  /** 出力先にある、そのユースケースの図のファイル（作る前。名前の順） */
  readonly before: readonly string[]
  /** 基準と今（今の警告は、呼ぶ側が入れる） */
  readonly input: BaselineInput
  /** 作った図 */
  readonly files: readonly { readonly fileName: string; readonly svg: string }[]
  readonly red: readonly RedScene[]
  /** 図のファイルの名前を継いだとき、新しい図のファイルの名前と、前の図のファイルの名前 */
  readonly renamedFile: { readonly fileName: string; readonly from: string } | null
}

/**
 * もう作らない図のうち、消すもの。図のファイルの名前を継いだ前の図は、継いだ先の新しい図を書かない（skip）なら、
 * 消さない（人が直した位置を、消さない）
 */
function removedFiles(b: Built, skip: ReadonlySet<string>): string[] {
  const made = new Set(b.files.map((f) => f.fileName))
  const kept =
    b.renamedFile !== null && skip.has(b.renamedFile.fileName) ? b.renamedFile.from : null
  return b.before.filter((f) => !made.has(f) && f !== kept)
}

/**
 * 1 つのユースケースの図を作る（書かない）。今の図の位置を引き継ぐ（SPEC 6.3 節。同じ名前のファイルどうし）。
 * relayout なら、全部を置き直す。作るときの警告と、引き継いだ図の、遠い記号と空いた行の警告（SPEC 8.1 節）を、その場で出す
 */
function build(
  options: GenerateOptions,
  item: Loaded,
  baseWarnings: readonly TocWarning[],
  io: Io
): Built {
  const { file, usecase, facts } = item
  const before = diagramFilesOf(options.out, usecase)
  // 基準の図（書き換える前）。読めない図は、中身を比べない（知らせは、位置の引き継ぎで出す）
  const base = readBaseline(options.out, before)
  const inherited = new Set<string>()
  // 図のファイルの名前が変わる（始まりのシーンの名前を変えた）ときは、無くなる図の位置を種にする
  const renamedFile = options.relayout ? null : renamedFileOf(before, base.baseline, usecase, facts)
  const result = generateDiagrams(usecase, facts, options.maxWidth, (part) => {
    const path = join(options.out, part.fileName)
    if (renamedFile !== null && part.fileName === renamedFile.fileName) {
      inherited.add(part.fileName)
      return previousLayoutOf(renamedFile.data)
    }
    if (options.relayout || !existsSync(path)) return undefined
    const data = readDiagramData(readFileSync(path, "utf8"))
    if (data !== null && data.format === FORMAT_VERSION && data.start === part.start) {
      inherited.add(part.fileName)
      return previousLayoutOf(data)
    }
    io.stderr(
      data !== null && data.format === FORMAT_VERSION
        ? `[INFO]: ${path}: the diagram start differs, so it was laid out again without keeping positions\n`
        : `[INFO]: ${path}: the diagram format version differs (or the data cannot be read), so it was laid out again without keeping positions\n`
    )
    return undefined
  })
  // 定義の @next の誤りは、定義を読んだときに言ってある（load）
  const said = new Set(definitionErrors(usecase))
  for (const w of result.warnings) {
    if (!said.has(w)) io.stderr(`[WARN]: ${file}: ${usecase.typeName}: ${w}\n`)
  }
  for (const f of result.files) {
    const path = join(options.out, f.fileName)
    if (renamedFile !== null && f.fileName === renamedFile.fileName) {
      io.stderr(`[INFO]: treated as a rename: ${join(options.out, renamedFile.from)} → ${path}\n`)
    }
    for (const [from, to] of f.renames)
      io.stderr(`[INFO]: treated as a rename: ${path}: ${from} → ${to}\n`)
    for (const w of f.warnings) io.stderr(`[WARN]: ${file}: ${usecase.typeName}: ${w}\n`)
    if (!inherited.has(f.fileName)) continue
    const read = readDiagramFile(f.svg)
    if (!read.ok) continue
    const { diagram, layout } = read.model
    const tryMove = moveTrier(read.model, options.maxWidth)
    for (const w of diagramWarnings(diagram, layout, 0, tryMove)) {
      if (w.kind !== "far" && w.kind !== "empty-rows") continue
      io.stderr(`[WARN]: ${path}: ${warningLine(w, path)}\n`)
    }
  }
  return {
    file,
    usecase,
    before,
    input: {
      usecase: usecase.name,
      baseline: before.length === 0 ? null : base.baseline.map((b) => b.data),
      unreadable: base.unreadable.length > 0,
      current: dataOfFiles(result.files),
      baselineWarnings: warningTextsOf(baseWarnings, usecase.name),
      currentWarnings: [] // 呼ぶ側が入れる
    },
    files: result.files,
    red: result.red,
    renamedFile:
      renamedFile === null ? null : { fileName: renamedFile.fileName, from: renamedFile.from }
  }
}

/** 目次の行の値（作成、ブランチ、コミット）。時刻は 1 度、git は、定義のファイルのフォルダごとに 1 度だけ訊く */
function stamper(io: Io): (scenesFile: string) => TocRowStamp {
  let time: string | null = null
  const gitOf = new Map<string, TocGit | null>()
  return (scenesFile) => {
    time ??= (io.now ?? nowText)()
    const dir = dirname(scenesFile)
    if (!gitOf.has(dir)) gitOf.set(dir, (io.git ?? gitInfo)(dir))
    return rowStamp(time, gitOf.get(dir) ?? null)
  }
}

/**
 * 作った図を書く。中身が今のファイルと同じなら、書かない（書いたものだけを、作った: と言う）。書いた図の、目次の行の値を
 * changed に入れる。もう作らない図（作る前にあり、今回作らなかったもの）を消し、消した: と言う（SPEC 8.4 節）。
 * announce でなければ、言わない（visualize は、まとめて木で言う）。書いた図の道を返す
 */
function writeBuilt(
  out: string,
  b: Built,
  changed: Map<string, TocRowStamp>,
  stampOf: (scenesFile: string) => TocRowStamp,
  io: Io,
  skip: ReadonlySet<string> = new Set(),
  announce = true
): string[] {
  mkdirSync(out, { recursive: true })
  const written: string[] = []
  for (const f of b.files) {
    // 書かない図（重なりが残る。SPEC 6.3 節）は、今のファイルのまま（消しもしない）
    if (skip.has(f.fileName)) continue
    const path = join(out, f.fileName)
    const old = existsSync(path) ? readFileSync(path, "utf8") : null
    if (old === f.svg) continue
    changed.set(f.fileName, stampOf(b.file))
    writeFileSync(path, f.svg, "utf8")
    written.push(path)
    if (announce) io.stdout(`[gen]: ${path}\n`)
  }
  for (const f of removedFiles(b, skip)) {
    const path = join(out, f)
    unlinkSync(path)
    if (announce) io.stdout(`[delete]: ${path}\n`)
  }
  return written
}

/** 書き換えるものがあるか（中身の違う図、無い図、もう作らない図） */
function builtChanges(out: string, b: Built, skip: ReadonlySet<string> = new Set()): boolean {
  if (removedFiles(b, skip).length > 0) return true
  return b.files.some((f) => {
    if (skip.has(f.fileName)) return false
    const path = join(out, f.fileName)
    return !existsSync(path) || readFileSync(path, "utf8") !== f.svg
  })
}

/** 読めなかった式の一覧（SPEC 4.8 節）を、names のユースケースの分だけに絞る */
const onlyUsecases = (read: LoadResult, names: ReadonlySet<string>): LoadResult =>
  read.code === null
    ? read
    : {
        ...read,
        code: { ...read.code, unread: read.code.unread.filter((u) => names.has(u.usecase)) }
      }

/**
 * `visualize`（SPEC 8.5 節）: 図の無いシナリオの図だけを、初めて作る。図がもうあるシナリオ（出力先に、そのユースケースの
 * 図のファイルが 1 つでもある）は、作らない。名指し（named）なら、断る（1。何も書かない）。名指しでなければ、飛ばす。
 * 言う文は、scaffold と同じ形の木（visualize-update-check.md の 1.1）: 全部の組の図を書いてから、木と数の行を出し、
 * そのあとに、赤くしたものの一覧と、読めなかった式（標準エラー）、目次を書く。作った図の、比べの文は出さない
 */
function visualize(
  runs: readonly GenerateOptions[],
  named: boolean,
  io: Io,
  reported: Reported
): number {
  let code = 0
  const loaded: { options: GenerateOptions; read: LoadResult }[] = []
  for (const options of runs) {
    const read = load(options, io, reported)
    if (read === null) code = 1
    else loaded.push({ options, read })
  }
  const exists = (options: GenerateOptions, item: Loaded): string[] =>
    diagramFilesOf(options.out, item.usecase)

  // 名指しで、図がもうあれば、断る（何も書かない）
  if (named) {
    let refused = false
    for (const { options, read } of loaded) {
      for (const item of read.items) {
        const files = exists(options, item)
        if (files.length === 0) continue
        refused = true
        io.stderr(
          `[ERROR]: ${item.file}: the diagram of ${item.usecase.name} already exists (${join(options.out, files[0] ?? "")}); use robustive update to regenerate it\n`
        )
      }
    }
    if (refused) return 1
  }

  const stampOf = stamper(io)
  const anyCreated = loaded.some(({ options, read }) =>
    read.items.some((item) => exists(options, item).length === 0)
  )
  const reports: VisualizeUsecaseReport[] = []
  const written: {
    options: GenerateOptions
    read: LoadResult
    built: Built[]
    changed: Map<string, TocRowStamp>
    nowWarnings: TocWarning[]
  }[] = []
  for (const { options, read } of loaded) {
    const baseWarnings = baselineWarningsOf(options.out)
    const nowWarnings = unreadWarningsOf(read, options.out, options.projectRoots)
    const built: Built[] = []
    for (const item of read.items) {
      const files = exists(options, item)
      if (files.length > 0) {
        reports.push({
          domain: options.domain,
          usecase: item.usecase.name,
          label: "exists",
          paths: files.map((f) => join(options.out, f))
        })
        continue
      }
      built.push(build(options, item, baseWarnings, io))
    }
    const changed = new Map<string, TocRowStamp>()
    for (const b of built) {
      const paths = writeBuilt(options.out, b, changed, stampOf, io, new Set(), false)
      reports.push({
        domain: options.domain,
        usecase: b.usecase.name,
        label: "gen",
        paths: paths.sort(compareStrings)
      })
    }
    written.push({ options, read, built, changed, nowWarnings })
  }
  io.stdout(formatVisualize(reports, scaffoldStyleOf(io)))
  for (const { read, built } of written) {
    if (built.length === 0) continue
    printRedList(
      built.flatMap((b) => b.red.map((r) => ({ usecase: b.usecase.name, red: r }))),
      io
    )
    printUnreadList(onlyUsecases(read, new Set(built.map((b) => b.usecase.name))), io)
  }
  for (const { options, built, changed, nowWarnings } of written) {
    if (built.length > 0) {
      const names = new Set(built.map((b) => b.usecase.name))
      writeToc(
        options.out,
        changed,
        { regenerated: names, lines: nowWarnings.filter((w) => names.has(w.usecase)) },
        io
      )
    }
    if (options.root !== null && anyCreated) writeRootToc(options.root, io)
  }
  return code
}

/** 色とリンクは、io.color のときだけ。リンクの先は、流したフォルダから見た道を、file:// の絶対の道にしたもの */
const scaffoldStyleOf = (io: Io): ScaffoldStyle => ({
  color: io.color === true,
  url: (p) => pathToFileURL(resolve(p)).href
})

/** update の、1 組の計画（比べたあと、書く前） */
interface UpdatePlan {
  readonly options: GenerateOptions
  readonly read: LoadResult
  /** 書き換えるシナリオの図 */
  readonly writes: readonly Built[]
  /** 書き換えなかった regressed のシナリオ（ユースケースの名前） */
  readonly stopped: readonly string[]
  /** 作り直した結果に、重なりが残るので、書かない図（ファイルの名前。SPEC 6.3 節） */
  readonly blocked: ReadonlySet<string>
  /** 目次の警告の節（書き換えるシナリオの分） */
  readonly warnings: TocWarnings
  /** 赤くしたものの一覧（比べの文のあとに言う） */
  readonly red: readonly RedEntry[]
}

/**
 * `update`（SPEC 8.5 節）: check と同じに比べ、同じログ（全部の組を合わせた木）を出してから、書き換える。regressed のシナリオは、書き換えない
 * （accept なら、書き換える）。1 つでも止めたら 1。端末（io.ask）では、書き換える前に訊く（書き換えるものが無ければ、
 * 訊かない）。図の無いシナリオも作る。もう作らない図を消すのは、書き換えたシナリオの分だけ
 */
function update(
  runs: readonly GenerateOptions[],
  accept: boolean,
  io: Io,
  reported: Reported
): UpdateOutcome {
  let code = 0
  const plans: UpdatePlan[] = []
  const reports: ComparisonReport[] = []
  for (const options of runs) {
    const read = load(options, io, reported)
    if (read === null) {
      code = 1
      continue
    }
    const baseWarnings = baselineWarningsOf(options.out)
    const nowWarnings = unreadWarningsOf(read, options.out, options.projectRoots)
    const built = read.items.map((item) => build(options, item, baseWarnings, io))
    const ownFiles = new Set(built.flatMap((b) => b.before))
    const names = new Set(read.items.map((i) => i.usecase.name))
    const compared = compareBaseline(
      [
        ...built.map((b) => ({
          ...b.input,
          currentWarnings: warningTextsOf(nowWarnings, b.usecase.name)
        })),
        ...orphanInputs(options, ownFiles, names)
      ],
      terminalWarningOf(options.out, options.projectRoots)
    )
    for (const comparison of compared) reports.push({ domain: options.domain, comparison })
    const stopped = accept
      ? []
      : compared
          .filter((c) => c.label === "regressed" && names.has(c.usecase))
          .map((c) => c.usecase)
    const writes = built.filter((b) => !stopped.includes(b.usecase.name))
    const written = new Set(writes.map((b) => b.usecase.name))
    // 作り直した結果に、重なり（R2。check が誤りにするもの）が残る図は、書かない（SPEC 6.3 節）。ほかの図は書く
    const blocked = new Set<string>()
    for (const b of writes) {
      for (const f of b.files) {
        const data = readDiagramData(f.svg)
        const errors = data === null ? [] : overlapErrorsOf(data)
        if (errors.length === 0) continue
        blocked.add(f.fileName)
        const path = join(options.out, f.fileName)
        for (const e of errors) {
          io.stderr(
            `[ERROR]: ${path}: the regenerated diagram still has overlaps, so it was not written: ${e}\n`
          )
        }
        io.stderr(
          `[HINT]: lay it out again with --relayout (positions fixed by hand are lost), or move symbols with robustive move and run robustive update again\n`
        )
        code = 1
      }
    }
    plans.push({
      options,
      read,
      writes,
      stopped,
      blocked,
      warnings: {
        regenerated: written,
        lines: nowWarnings.filter((w) => written.has(w.usecase))
      },
      red: built.flatMap((b) => b.red.map((r) => ({ usecase: b.usecase.name, red: r })))
    })
  }
  // 比べの文は、全部の組を比べてから、ドメインごとの木で 1 度だけ言う（SPEC 8.4 節。数の行も 1 度だけ）
  io.stdout(formatComparison(reports, io.color === true))
  for (const { read, red } of plans) {
    printRedList(red, io)
    printUnreadList(read, io)
  }

  // 書き換えるものがあるか（図か、目次）。図を書き換えないなら、目次は、今のファイルから決まる
  const diagramChanges = plans.some((p) =>
    p.writes.some((b) => builtChanges(p.options.out, b, p.blocked))
  )
  const changes =
    diagramChanges ||
    plans.some(
      (p) =>
        (p.writes.length > 0 && tocWouldChange(p.options.out, p.warnings)) ||
        (p.options.root !== null && rootTocWouldChange(p.options.root))
    )
  // 端末では、書き換える前に訊く。n なら、書き換えずに 0
  if (changes && io.ask !== undefined && !yes(io.ask(REGENERATE_QUESTION))) {
    return { code, declined: true }
  }

  const stampOf = stamper(io)
  for (const { options, writes, warnings, blocked } of plans) {
    const changed = new Map<string, TocRowStamp>()
    for (const b of writes) writeBuilt(options.out, b, changed, stampOf, io, blocked)
    if (writes.length > 0) writeToc(options.out, changed, warnings, io)
    if (options.root !== null && existsSync(options.root)) writeRootToc(options.root, io)
  }
  const stopped = plans.flatMap((p) => p.stopped)
  if (stopped.length > 0) {
    io.stderr(`[ERROR]: regressed scenarios were not written: ${stopped.join(", ")}\n`)
    io.stderr(
      `[HINT]: fix the implementation; to pass them knowingly, run with --accept-regressed\n`
    )
    code = 1
  }
  return { code, declined: false }
}

/** update の結果（終わりの符号と、端末で、書き換えを断ったか） */
interface UpdateOutcome {
  readonly code: number
  readonly declined: boolean
}

/** check の、1 つの組の結果（比べの文を言う前まで） */
/** まだ書いていない印の 1 つを見分ける鍵（ファイルの絶対の道、行、場所）。組をまたいで、同じ印を 1 度だけ数える */
const pendingKeyOf = (m: PendingMark): string =>
  [resolve(m.file), m.line, m.usecase, m.course, m.scene, m.entry].join("\0")

interface CheckPart {
  /** 1 にするもの（重なり、読めない図のファイル）があったか。regressed は、reports から呼ぶ側が見る */
  readonly failed: boolean
  /** 比べの文の、ユースケースごとの結果 */
  readonly reports: readonly ComparisonReport[]
  /**
   * まだ書いていない印（--strict が落とす）。1 つの印に 1 つの鍵（ファイルの絶対の道、行、場所）。組をまたいで、同じ印を
   * 重ねて数えないため（projects.md の 10.1 節）
   */
  readonly pending: readonly string[]
  /** 図の違いの regressed（新しい読めなかった式の外。赤）があるか（check --project が、番号に入れない。projects.md の 10.1 節） */
  readonly diagramRegressed: boolean
  /** 新しい読めなかった式のある、ファイル（絶対の道。check --project が、式のあるファイルの根で分ける。projects.md の 10.1 節） */
  readonly regressedUnread: readonly string[]
  /**
   * 比べの文のあとに言うもの（目次の違い、赤くしたものの一覧、読めなかった式）を言う。目次（フォルダの目次か、全体の目次）が、
   * 無いか、今の図と違うかを返す（--strict が落とす）
   */
  readonly after: () => boolean
}

/**
 * 基準（今ある図のファイルと目次）と、今の定義とコードから作った図の中身を、ユースケースごとに比べ、違いを、種類に分けて
 * 言う（SPEC 8.4 節）。ファイルは書き換えない。比べの文は、呼ぶ側（checkRuns）が、全部の組を合わせて言う。
 * 1 にするのは: regressed、記号と名前と線の文字の重なり（R2。基準の図の、今の位置で）、読めない図のファイル。読めない組は null。
 * 定義の @next の誤り（SPEC 4.7 節）は、組をまたいで、呼ぶ側（runDiagrams）が落とす。定義とコードの、次のシーンの
 * 食い違い（SPEC 4.7 節）は、材料を nextScenes に足すだけ（組と environment をまたいで足し合わせ、呼ぶ側が言い、落とす）
 */
function check(
  options: GenerateOptions,
  io: Io,
  reported: Reported,
  nextScenes: Map<string, NextScenesAccumulator>,
  scope: CheckScope | null = null
): CheckPart | null {
  const read = load(options, io, reported)
  if (read === null) return null
  const { out, maxWidth } = options
  const pendingRoot = scope?.pendingRoot ?? null
  // check --project（projects.md の 10.1 節）: 図の誤り（読めない図のファイル、重なり）は、番号に入れないので、言わない
  const diagramIo: Io = scope === null ? io : quietIo(io)
  let failed = false
  const red: RedEntry[] = []
  // 警告の基準は、目次（SPEC 5.3 節）。目次が無い、印が無いときは、基準の警告は無い
  const baseWarnings = baselineWarningsOf(out)
  const nowWarnings = unreadWarningsOf(read, out, options.projectRoots)

  const inputs: BaselineInput[] = []
  const ownFiles = new Set<string>()
  for (const { usecase, facts } of read.items) {
    const files = diagramFilesOf(out, usecase)
    for (const f of files) ownFiles.add(f)
    // 基準の図（読めないものは、落とす）
    const { baseline, unreadable } = readBaseline(out, files)
    for (const { path, data } of unreadable) {
      failed = true
      diagramIo.stderr(
        data === null
          ? `[ERROR]: ${path}: cannot read the diagram data (<metadata id="robustive-d">)\n`
          : `[ERROR]: ${path}: the diagram format version (${data.format}) differs from the current version (${FORMAT_VERSION})\n`
      )
      diagramIo.stderr(`[HINT]: run robustive update with the same arguments\n`)
    }
    const dataOf = (fileName: string): DiagramData | null =>
      baseline.find((b) => b.fileName === fileName)?.data ?? null

    // 今の図の中身（visualize と同じ作り方。記号の形とエンティティの組は、今のファイルから引き継ぐ。図のファイルの
    // 名前が変わるときも、update と同じに継ぐ。check は、言わない）
    const renamedFile = renamedFileOf(files, baseline, usecase, facts)
    const result = generateDiagrams(usecase, facts, maxWidth, (part) => {
      if (renamedFile !== null && part.fileName === renamedFile.fileName) {
        return previousLayoutOf(renamedFile.data)
      }
      const data = dataOf(part.fileName)
      return data !== null && data.start === part.start ? previousLayoutOf(data) : undefined
    })
    for (const r of result.red) red.push({ usecase: usecase.name, red: r })
    const current = dataOfFiles(result.files)

    // 重なり（R2）と、見た目の警告は、基準の図の、今の位置で見る。中身が定義と同じ図は、今までどおり、定義から作った図で
    // 見る。中身の違う図は、ファイルだけから見る（show と同じ）
    const plan = planDiagrams(usecase, facts, (fileName) => {
      const data = dataOf(fileName)
      return data === null ? NO_END_SHAPE : endShapeOf(data.rows)
    })
    for (const { fileName, data } of baseline) {
      const path = join(out, fileName)
      const part = plan.parts.find((p) => p.fileName === fileName)
      let r = part === undefined ? null : checkDiagram(part, maxWidth, data)
      if (r === null || r.differs) r = checkDiagramFile(data, maxWidth)
      for (const w of r.warnings) io.stderr(`[WARN]: ${path}: ${warningLine(w, path)}\n`)
      if (r.errors.length > 0) {
        failed = true
        for (const e of r.errors) diagramIo.stderr(`[ERROR]: ${path}: ${e}\n`)
        diagramIo.stderr(
          `[HINT]: run robustive update with the same arguments (it opens space where an edge label has no room); if overlaps remain, lay out again with --relayout, or move symbols with robustive move\n`
        )
      }
    }

    inputs.push({
      usecase: usecase.name,
      baseline: files.length === 0 ? null : baseline.map((b) => b.data),
      unreadable: unreadable.length > 0,
      current,
      baselineWarnings: warningTextsOf(baseWarnings, usecase.name),
      currentWarnings: warningTextsOf(nowWarnings, usecase.name)
    })
  }

  // 定義の無くなったユースケースの図（SPEC 8.4 節。deviated。消さない）
  inputs.push(...orphanInputs(options, ownFiles, new Set(read.items.map((i) => i.usecase.name))))

  const shownWarning = terminalWarningOf(out, options.projectRoots)
  const compared = compareBaseline(inputs, shownWarning)
  // 新しい読めなかった式（目次より、今の数が多い文）と、その式のあるファイル（check --project が分ける。projects.md の 10.1 節）
  const unreadFiles = new Map<string, string[]>()
  for (const [i, w] of nowWarnings.entries()) {
    const u = read.code?.unread[i]
    if (u === undefined) continue
    const key = `${w.usecase}\0${w.text}`
    unreadFiles.set(key, [...(unreadFiles.get(key) ?? []), resolve(u.file)])
  }
  const regressedUnread: string[] = []
  const regressedInView = new Map<string, string[]>()
  for (const input of inputs) {
    const counts = (list: readonly string[]): Map<string, number> => {
      const m = new Map<string, number>()
      for (const w of list) m.set(w, (m.get(w) ?? 0) + 1)
      return m
    }
    const base = counts(input.baselineWarnings)
    for (const [text, n] of counts(input.currentWarnings)) {
      if (n <= (base.get(text) ?? 0)) continue
      const files = unreadFiles.get(`${input.usecase}\0${text}`) ?? []
      regressedUnread.push(...files)
      if (pendingRoot !== null && files.some((f) => isInside(pendingRoot, f))) {
        const list = regressedInView.get(input.usecase) ?? []
        for (let k = base.get(text) ?? 0; k < n; k++) {
          list.push(`unread scene expression: ${shownWarning(text)}`)
        }
        regressedInView.set(input.usecase, list)
      }
    }
  }
  const diagramRegressed = compared.some((c) =>
    c.differences.some(
      (d) => d.label === "regressed" && !d.text.startsWith("unread scene expression: ")
    )
  )
  // まだ書いていない印（SPEC 8.4 節）。ドメインは、定義のファイルのあるフォルダの名前。ラベルは変えない
  // バックエンドが Java なら、Java の手で書く層の印も、同じ一覧に入れる（SPEC 8.7 節）
  const pending = pendingMarks(
    [
      ...readNotImplementedMarks(read.sourceFiles),
      ...(options.javaMain === null ? [] : readJavaMarks(options.javaMain))
    ],
    read.items.map((i) => ({ domain: basename(dirname(i.file)), usecase: i.usecase }))
  )
  // check --project（projects.md の 10 節）: 言うのは、その側の根の下のファイルの印だけ（食い違いの材料は、全部）
  // projects を書いた形では、道を、流したフォルダから見た、いちばん短い道にする（子のフォルダから流したとき、
  // `../backend/…` でなく `implementation/…`。projects.md の 10 節）
  const shownPending = (
    pendingRoot === null ? pending : pending.filter((m) => isInside(pendingRoot, resolve(m.file)))
  ).map((m) =>
    options.projectRoots === null || options.projectRoots === undefined
      ? m
      : { ...m, file: relative(process.cwd(), resolve(m.file)) || m.file }
  )
  const pendingOf = pendingLines(shownPending)
  // 次のシーンの食い違い（SPEC 4.7 節）の材料を足す。言うのは、全部の組と environment を見たあと（runDiagrams）
  for (const { file, usecase, facts } of read.items) {
    const key = `${usecase.name}\0${file}`
    const acc = nextScenes.get(key) ?? {
      usecase,
      facts: [],
      pending: new Set(),
      unread: false,
      fronts: new Set()
    }
    acc.facts.push(facts)
    if (scope?.front !== undefined && scope.front !== null) acc.fronts.add(scope.front)
    for (const m of pending)
      if (m.usecase === usecase.name) acc.pending.add(`${m.course}/${m.scene}`)
    if ((read.code?.unread ?? []).some((u) => u.usecase === usecase.name)) acc.unread = true
    nextScenes.set(key, acc)
  }
  return {
    failed,
    reports: compared.map((comparison) => {
      const own = regressedInView.get(comparison.usecase)
      return {
        domain: options.domain,
        comparison,
        pending: pendingOf.get(comparison.usecase) ?? [],
        ...(own === undefined ? {} : { regressedInView: own })
      }
    }),
    pending: shownPending.map(pendingKeyOf),
    diagramRegressed,
    regressedUnread,
    after: () => {
      // 目次の違いは、落とさない（1 行で言う。--strict だけが落とす）
      let tocDiffers = checkToc(out, io)
      if (options.root !== null && checkRootToc(options.root, io)) tocDiffers = true
      printRedList(red, io)
      printUnreadList(read, io)
      return tocDiffers
    }
  }
}

/** 雛形を作る、1 つのユースケースと、5 つのファイルの道（流したフォルダから見たもの） */
interface ScaffoldItem {
  readonly target: ScaffoldTarget
  readonly paths: Readonly<Record<ScaffoldKind, string>>
  /** 振る舞いの試験の支えのファイル（流したフォルダから見た道。フロントごと） */
  readonly support: string
  /**
   * 作るファイルの絞り（フロントの種別を書いたとき。projects.md の 8 節）。`"endpoints"` は入口の型のファイルだけ（どの
   * フロントも始めないユースケース）、`"frontend"` は入口の型のファイルのほか（2 つめからのフロント。入口の型は 1 つ）。
   * 省けば、全部
   */
  readonly only?: "endpoints" | "frontend"
}

/** 設定の code.tests で、作らないと選んだ試験の骨組み（`false` を書いた側） */
function skippedTestKinds(config: LoadedConfig): ReadonlySet<ScaffoldKind> {
  const tests = config.code?.tests
  const skipped = new Set<ScaffoldKind>()
  if (tests === undefined || tests === "beside") return skipped
  if (tests.backend === false) skipped.add("backendTest")
  if (tests.frontend === false) skipped.add("frontendTest")
  if (tests.behavior === false) skipped.add("behaviorSpec")
  return skipped
}

/** 雛形の置き場（設定の code。道は、流したフォルダから見たもの。作らない試験の道は、使われない） */
function scaffoldPathsOf(
  config: LoadedConfig,
  pathOf: (p: string) => string,
  /** 入口の型のファイルを置く根（絶対の道。projects があるときだけ。無ければ、endpoints の道は使われない） */
  endpointsRoot: string | null
): (domain: string, usecase: string) => Record<ScaffoldKind, string> {
  const code = config.code ?? {}
  // 入口の型のファイル（定義の隣。projects.md の 7 節）は、流したフォルダから見た道で
  const endpoints =
    endpointsRoot === null
      ? pathOf(typeof config.usecases === "string" ? config.usecases : "src/domain/usecases")
      : relative(process.cwd(), endpointsRoot)
  const behaviors = pathOf(code.behaviors ?? CODE_DEFAULTS.behaviors)
  const backend = pathOf(code.backendChoreographies ?? CODE_DEFAULTS.backendChoreographies)
  const frontend = pathOf(code.frontendChoreographies ?? CODE_DEFAULTS.frontendChoreographies)
  const tests = code.tests
  return (domain, usecase) => ({
    endpoints: endpointsFileOf(endpoints, domain, usecase),
    behavior: join(behaviors, domain, `${usecase}.behavior.ts`),
    backendChoreography: join(backend, domain, `${usecase}.choreography.ts`),
    frontendChoreography: join(frontend, domain, `${usecase}.choreography.ts`),
    backendTest:
      tests === "beside"
        ? join(backend, domain, `${usecase}.choreography.spec.ts`)
        : join(pathOf(testsDir(tests?.backend, CODE_DEFAULTS.testsBackend)), `${usecase}.spec.ts`),
    frontendTest:
      tests === "beside"
        ? join(frontend, domain, `${usecase}.choreography.spec.ts`)
        : join(
            pathOf(testsDir(tests?.frontend, CODE_DEFAULTS.testsFrontend)),
            `${usecase}.spec.ts`
          ),
    behaviorSpec:
      tests === "beside"
        ? join(behaviors, domain, `${usecase}.behavior.spec.ts`)
        : join(
            pathOf(testsDir(tests?.behavior, CODE_DEFAULTS.testsBehavior)),
            domain,
            `${usecase}.behavior.spec.ts`
          )
  })
}

/** 定義の別名（projects を書けば、中立の形の根から数える。projects.md の 3 節） */
const DOMAIN_ALIAS = "@domain"

/** 絶対の道を、`/` 区切りに（読み込みの道の計算は、`/` で行う） */
const slashed = (p: string): string => resolve(p).split(sep).join("/")

/**
 * 雛形の読み込みの道の材料（SPEC 8.6 節）。別名の根は、設定のファイルのあるフォルダから見た、既定の置き場（ALIAS_ROOTS）。
 * 定義のファイルは、その実際の道、behavior は、設定の code の置き場から。道は、どれも絶対の道（`/` 区切り）
 */
function scaffoldImportsOf(
  configPath: string,
  config: LoadedConfig
): (
  target: Omit<ScaffoldTarget, "imports">,
  file: string,
  paths: Readonly<Record<ScaffoldKind, string>>
) => ScaffoldImports {
  const root = dirname(resolve(configPath))
  const style = config.code?.imports ?? DEFAULT_IMPORT_STYLE
  // projects を書けば、別名の根は、その置き場を持つプロジェクトの根から見た既定の置き場（projects.md の 3 節）。定義の
  // 別名（@domain）は中立の形の根、ほかはフロントの根
  const projects = projectRootsAt(configPath, config)
  const aliasBase = (alias: string): string =>
    projects === null ? root : alias === DOMAIN_ALIAS ? projects.contract : projects.frontend
  const roots = Object.fromEntries(
    Object.entries(ALIAS_ROOTS).map(([alias, p]) => [alias, slashed(resolve(aliasBase(alias), p))])
  )
  const noExtension = (p: string): string => slashed(p).replace(/\.ts$/, "")
  // R と指示の型は、設定の usecases のフォルダから数える（init が、そこに index.ts と directive.ts を置く）。
  // usecases がフォルダでなければ、別名の根の既定の置き場（src/domain/usecases）
  const usecases =
    typeof config.usecases === "string" ? slashed(resolve(root, config.usecases)) : null
  return (target, file, paths) => ({
    style,
    roots,
    exact: {
      ...(usecases === null
        ? {}
        : {
            "@domain/usecases": usecases,
            "@domain/usecases/directive": `${usecases}/directive`,
            [ENDPOINTS_BASE_ALIAS]: `${usecases}/endpoints`
          }),
      [definitionAlias(target)]: noExtension(file),
      [endpointsAlias(target)]: noExtension(paths.endpoints),
      [behaviorAlias(target)]: noExtension(paths.behavior)
    },
    files: Object.fromEntries(SCAFFOLD_KINDS.map((k) => [k, slashed(paths[k])]))
  })
}

/** 振る舞いの試験の支えのファイル（SPEC 8.9 節。`"beside"` のときは既定。道は、流したフォルダから見たもの） */
function scenarioSupportOf(config: LoadedConfig, pathOf: (p: string) => string): string {
  const tests = config.code?.tests
  const given = tests === undefined || tests === "beside" ? undefined : tests.scenarioSupport
  return pathOf(given ?? CODE_DEFAULTS.scenarioSupport)
}

/** 骨組みから見た、支えの読み込みの道（拡張子を除き、`/` でつなぎ、`.` で始める） */
function supportImportOf(specPath: string, support: string): string {
  const rel = relative(dirname(resolve(specPath)), resolve(support))
    .split(sep)
    .join("/")
    .replace(/\.(ts|tsx|mts|cts|js|mjs)$/, "")
  return rel.startsWith(".") ? rel : `./${rel}`
}

/** 試験のフォルダ（書かなければ既定。`false` の側は作らないので、道は使われない） */
const testsDir = (value: string | false | undefined, fallback: string): string =>
  typeof value === "string" ? value : fallback

/**
 * `robustive scaffold [<Scenes のファイル…>] [--config <ファイル>]`（SPEC 8.6 節）。設定のファイルが要る。
 * ドメインのあるユースケースだけ（ドメインの無い定義は、1 行で言って飛ばす。名指しなら 2）。
 * もうあるファイルは書き換えない（behavior とフロントの choreography は、足りないガワを言う）。
 * 終わりの符号: 0。使い方の誤りは 2。読めない定義、書けないファイルは 1
 */
function runScaffold(args: readonly string[], io: Io): number {
  if (args.includes("-h") || args.includes("--help")) {
    io.stdout(USAGE)
    return 0
  }
  let files: { file: string; domain: string | null }[]
  let config: LoadedConfig
  /** フロントごとの、雛形の置き場と読み込みの道の材料（frontendConfigsOf の順。projects が無ければ 1 つ） */
  let frontScaffolds: {
    readonly front: FrontendProject | null
    readonly pathsOf: (domain: string, usecase: string) => Record<ScaffoldKind, string>
    readonly support: string
    readonly importsOf: (
      target: Omit<ScaffoldTarget, "imports">,
      file: string,
      paths: Readonly<Record<ScaffoldKind, string>>
    ) => ScaffoldImports
  }[]
  /** フロントの種別を書いたか（projects.md の 8 節。書けば、雛形は、そのフロントが始めるユースケースだけ） */
  let byKinds: boolean
  let configPathOf: string
  let named: boolean
  let java: JavaSetting | null
  let allFiles: { file: string; domain: string | null }[]
  let registry: RegistrySetting | null
  /** 設定の usecases がフォルダで、定義のあるファイルが 1 つも無ければ、そのフォルダ（言うだけ。config-file.md の 2 節） */
  let noDefinitions: string | null
  /** 設定の入口（頭と、全部の environment。だれも始められないシーンを言うのに使う。SPEC 4.12.1 節） */
  let entrySpecs: EntrySpec[]
  /** 設定に projects があれば、入口の型のファイルを置く根（projects.md の 7 節）。無ければ null */
  let endpointsRoot: string | null
  try {
    const { configPath, rest } = findConfig(args, io)
    if (configPath === null) {
      throw new UsageError(
        `scaffold needs a config file (${CONFIG_FILE}; put it in the current folder, or pass it with --config)`
      )
    }
    const given: string[] = []
    for (const arg of rest) {
      if (arg === "--env" || arg.startsWith("--env=")) {
        throw new UsageError("scaffold does not look at environments, so --env cannot be passed")
      }
      if (arg.startsWith("-")) {
        throw new UsageError(
          `unknown argument: ${arg} (scaffold takes only scenes files and --config)`
        )
      }
      given.push(arg)
    }
    named = given.length > 0
    config = loadConfig(configPath)
    requireProjectRoots(configPath, config)
    java = javaSettingOf(configPath, config)
    registry = registrySettingOf(configPath, config)
    const conflict = registry === null ? null : registryConflictOf(registry)
    if (conflict !== null) throw new UsageError(conflict)
    const base = relative(process.cwd(), dirname(resolve(configPath)))
    const pathOf = (p: string): string => (isAbsolute(p) ? p : join(base, p))
    endpointsRoot = endpointsRootAt(configPath, config)
    configPathOf = configPath
    byKinds = frontendsOf(config.declared ?? config).some((f) => f.kinds !== null)
    // 雛形の置き場は、フロントごと（projects.md の 8 節）。入口の型のファイルの道は、どのフロントでも同じ
    frontScaffolds = frontendConfigsOf(config).map((f) => ({
      front: f.frontend ?? null,
      pathsOf: scaffoldPathsOf(f, pathOf, endpointsRoot),
      support: scenarioSupportOf(f, pathOf),
      importsOf: scaffoldImportsOf(configPath, f)
    }))
    entrySpecs = [
      ...(config.entries ?? []),
      ...Object.keys(config.environments ?? {})
        .sort(compareStrings)
        .flatMap((name) => config.environments?.[name]?.entries ?? [])
    ].flatMap((e) =>
      e.files.map((f) => ({ boundary: e.boundary, actor: e.actor, path: pathOf(f) }))
    )
    const usecases =
      typeof config.usecases === "string" ? pathOf(config.usecases) : config.usecases.map(pathOf)
    // ドメインは、usecases のフォルダの直下のフォルダ（configGroups の、根のある組）
    // 定義が 1 つも無くても、誤りにせず、空の表を作る（registration-tables.md の 1 節）
    const groups = configGroups(usecases, pathOf(config.out), true)
    files = groups.flatMap((g) =>
      g.files.map((file) => ({ file, domain: g.root === null ? null : basename(g.out) }))
    )
    noDefinitions = typeof usecases === "string" && files.length === 0 ? usecases : null
    allFiles = files
    if (named) {
      const all = new Map(files.map((f) => [resolve(f.file), f]))
      const picked: { file: string; domain: string | null }[] = []
      for (const f of given) {
        const found = all.get(resolve(f))
        if (found === undefined) throw new UsageError(`${f} is not in usecases in the config`)
        if (found.domain === null) {
          throw new UsageError(
            `${f} has no domain (it is not in a folder directly under the usecases folder); scaffold works only on use cases with a domain`
          )
        }
        if (!picked.includes(found)) picked.push(found)
      }
      files = files.filter((f) => picked.includes(f))
    }
  } catch (e) {
    if (e instanceof MissingProjectsError) {
      for (const line of e.lines) io.stderr(`${line}\n`)
      return 1
    }
    if (e instanceof UsageError || e instanceof ConfigError) {
      io.stderr(`[ERROR]: ${e.message}\n\n${USAGE}`)
      return 2
    }
    throw e
  }

  let code = 0
  // 定義が 1 つも無い（init の直後など）: visualize、update、check と同じ 1 行を、頭に言う。空の表は、今までどおり作る
  if (noDefinitions !== null) io.stdout(`[INFO]: no use case definitions yet (${noDefinitions})\n`)
  const items: ScaffoldItem[] = []
  const reported: Reported = {
    next: new Set(),
    authorizations: new Set(),
    unreadableAuthorizations: new Set(),
    actorAnnotations: new Set(),
    unstartable: new Set(),
    uncalledUnstartable: new Set(),
    architecture: new Set()
  }
  const subjects = subjectListOf(config.subjects)
  const architecture = config.architecture ?? "standalone"
  // バックエンドが Java の形の behavior の雛形の、Java で動くシーン（projects.md の 12 節。分けた形と、1 つのフォルダの形）
  const backendScenes = java === null ? null : backendScenesReader(java)
  // 登録の表は、名指ししても、ドメインのある全部のユースケースで作る（SPEC 8.8 節）。定義は、1 度だけ読む
  const definitions: RegistryDefinition[] = []
  for (const entry of allFiles) {
    const { file, domain } = entry
    const target = files.includes(entry)
    if (domain === null) {
      if (target) {
        io.stdout(
          `[skip]: ${file}: no domain (not in a folder directly under the usecases folder)\n`
        )
      }
      continue
    }
    let result
    try {
      result = readScenesFile(file, subjects)
    } catch (e) {
      io.stderr(`[ERROR]: ${file}: cannot read (${errorCode(e)})\n`)
      code = 1
      continue
    }
    if (target) for (const w of result.warnings) io.stderr(`[WARN]: ${file}: ${w}\n`)
    // 定義の @next の誤り（SPEC 4.7 節）、static authorizations の無い Scenario（SPEC 4.12 節）と、主語が architecture と
    // 合わないシーン（SPEC 4.10 節）も言う。終わりの符号は変えない
    if (target) {
      for (const u of result.usecases) {
        reportDefinitionErrors(file, u, reported, io)
        reportAuthorizationErrors(file, u, reported, io)
        reportArchitectureErrors(file, u, architecture, reported, io)
      }
    }
    if (result.usecases.length === 0) {
      io.stderr(
        `[ERROR]: ${file}: ${result.typeForms.length > 0 ? typeFormProblem(result.typeForms) : NO_DEFINITION_PROBLEM}\n`
      )
      code = 1
      continue
    }
    // だれも始められないシーン（SPEC 4.12.1 節）。入口は、設定の entries から読む（読めなければ、入口は無いものとして見る）
    if (target) {
      const entries = quietEntriesOf(entrySpecs, result.usecases)
      for (const u of result.usecases) {
        const facts = { ...NO_FACTS, entries: entries?.entries.get(u.name) ?? [] }
        reportUnstartable(file, u, facts, reported, io)
      }
    }
    const module = basename(file, ".ts")
    definitions.push({ file, domain, module, usecases: result.usecases })
    if (!target) continue
    for (const usecase of result.usecases) {
      // フロントの種別を書いたときは、そのユースケースを始めるフロントだけに、雛形を作る。どのフロントも始めないなら、
      // 入口の型のファイルだけ（約束の側。projects.md の 8 節）。入口の型のファイルは、初めの 1 つで
      const starting = byKinds
        ? frontScaffolds.filter((f) => f.front !== null && startedBy(usecase, f.front))
        : frontScaffolds
      const [firstFront] = frontScaffolds
      const places =
        starting.length > 0
          ? starting.map((f, i) => ({
              f,
              only: byKinds && i > 0 ? ("frontend" as const) : undefined
            }))
          : firstFront === undefined
            ? []
            : [{ f: firstFront, only: "endpoints" as const }]
      for (const { f, only } of places) {
        const paths = f.pathsOf(domain, usecase.name)
        const target = { domain, usecase, module }
        items.push({
          target: {
            ...target,
            imports: f.importsOf(target, file, paths),
            // 注釈と置き物の文の言葉（SPEC 8.10 節。設定の language）
            ...(config.language === undefined ? {} : { language: config.language }),
            // projects を書けば、入口の型は、定義の隣のファイルに（projects.md の 7 節）
            ...(endpointsRoot === null || java === null ? {} : { endpointsBeside: true }),
            // バックエンドが Java なら、behavior の、Java で動くシーンと入口のガワは、RunsInBackend の印で出す（projects.md の
            // 12 節）
            ...(backendScenes === null ? {} : { backendScenes: backendScenes(domain, usecase) })
          },
          paths,
          support: f.support,
          ...(only === undefined ? {} : { only })
        })
      }
    }
  }
  // 設定の表にも、どの定義の authorizations にも無い種別を書いたフロント（projects.md の 6 節）。言って 1。定義が無いときは、
  // 見ない
  if (noDefinitions === null) {
    const lines = unknownKindLines(
      configPathOf,
      frontendsOf(config.declared ?? config),
      new Set([
        ...configActorKindsOf(config),
        ...definitions.flatMap((d) => d.usecases.flatMap(authorizationKindsOf))
      ])
    )
    for (const line of lines) io.stderr(`${line}\n`)
    if (lines.length > 0) code = 1
  }

  // バックエンドが Java なら、TypeScript の側は、behavior、フロントの choreography、フロントの試験だけ（SPEC 8.7 節）。
  // バックエンドが TypeScript なら、試験の骨組みは、振る舞いの試験（SPEC 8.9 節）。前の it.todo の骨組みは、作らない
  // 設定の code.tests で false を書いた側の試験の骨組みは、作らない（行も、数も、もうあるファイルも見ない）
  const skipped = skippedTestKinds(config)
  // 入口の型の、定義の隣のファイルは、設定に projects があるときだけ（projects.md の 7 節）
  const kinds = (
    java === null
      ? SCAFFOLD_KINDS.filter((k) => k !== "backendTest" && k !== "frontendTest")
      : SCAFFOLD_KINDS.filter(
          (k) => k !== "backendChoreography" && k !== "backendTest" && k !== "behaviorSpec"
        )
  ).filter((k) => !skipped.has(k) && (k !== "endpoints" || endpointsRoot !== null))
  const results: ScaffoldUsecaseResult[] = []
  for (const { target, paths, support, only } of items) {
    // 同じユースケースの、2 つめからのフロントのファイルは、初めのフロントの行に続ける（projects.md の 8 節）
    const last = results[results.length - 1]
    const fileResults: ScaffoldFileResult[] =
      last !== undefined && last.target.usecase === target.usecase ? [...last.files] : []
    if (fileResults.length > 0) results.pop()
    // フロントが関わらないユースケースは、フロントの試験の骨組みを作らない。もうあるフロントの choreography は、
    // 「もうある」と言うだけ（足りないガワも、鍵が読めないことも、言わない。SPEC 8.6 節）
    const frontendLess = isFrontendLess(target.usecase)
    for (const kind of kinds) {
      if (only === "endpoints" && kind !== "endpoints") continue
      if (only === "frontend" && kind === "endpoints") continue
      if (frontendLess && kind === "frontendTest") continue
      // 入口の候補の無いユースケースには、入口の型のファイルを作らない（behavior の雛形が、入口の型を出さないのと同じ）
      if (kind === "endpoints" && endpointCandidates(target.usecase).length === 0) continue
      const path = paths[kind]
      if (kind === "behaviorSpec" && existsSync(path)) {
        // もうある骨組みは、書き換えない。図と同じ読みで道筋を数え、試験の無い道筋を言う（behavior-spec.md の 4 節）
        let found: ReturnType<typeof missingPaths>
        try {
          found = untestedPaths(target, paths.behavior, path)
        } catch (e) {
          io.stderr(`[ERROR]: ${path}: cannot read (${errorCode(e)})\n`)
          code = 1
          continue
        }
        fileResults.push({
          kind,
          path,
          state: "exists",
          missing: [],
          unreadable: false,
          missingPaths: found
        })
        continue
      }
      if (existsSync(path)) {
        // もうあるファイルは、書き換えない。behavior とフロントの choreography は、足りないガワを探す
        const courses =
          frontendLess && kind === "frontendChoreography" ? undefined : SHELL_COURSES[kind]
        if (courses === undefined) {
          fileResults.push({ kind, path, state: "exists", missing: [], unreadable: false })
          continue
        }
        const sceneKeys = new Set(
          target.usecase.scenes.filter((s) => courses.includes(s.course)).map((s) => s.key)
        )
        const found =
          sceneKeys.size === 0
            ? new Set<string>()
            : readHandlerKeys(path, target.usecase.name, sceneKeys)
        fileResults.push(
          found === null
            ? { kind, path, state: "exists", missing: [], unreadable: true }
            : {
                kind,
                path,
                state: "exists",
                missing: missingShells(target.usecase, courses, found),
                unreadable: false
              }
        )
        continue
      }
      try {
        mkdirSync(dirname(path), { recursive: true })
        writeFileSync(path, scaffoldText(kind, target, supportImportOf(path, support)), "utf8")
      } catch (e) {
        io.stderr(`[ERROR]: ${path}: cannot write (${errorCode(e)})\n`)
        code = 1
        continue
      }
      fileResults.push({ kind, path, state: "created" })
    }
    // 作るファイルの無いユースケース（どのフロントも始めず、入口の候補も無い）は、行を出さない
    if (fileResults.length > 0) results.push({ target, files: fileResults })
  }
  const style = scaffoldStyleOf(io)
  // 振る舞いの試験の骨組みを作る（見る）のに、支えのファイルが無ければ、数の行の前に言う（behavior-spec.md の 2 節）
  const specs = kinds.includes("behaviorSpec") && items.length > 0
  const missingSupport = specs
    ? (items.map((i) => i.support).find((p) => !existsSync(p)) ?? null)
    : null
  io.stdout(formatScaffold(results, style, java !== null, missingSupport))
  let scaffolded = scaffoldCounts(results).created
  // 登録の表（SPEC 8.8 節）。Java の側は、表を書いてから、定義を読む
  if (registry !== null) code = Math.max(code, writeRegistry(registry, definitions, style, io))
  if (java !== null) {
    const done = scaffoldJava(java, named, style, io, skeletonNextsOf(definitions))
    code = Math.max(code, done.code)
    scaffolded += done.scaffolded
  }
  // 雛形（TypeScript の側の [gen] か、Java の [scaffold]）を 1 つでも作ったら、出力の終わりに、整形の案内
  if (scaffolded > 0) io.stdout(formatNotice(java !== null, style))
  return code
}

/**
 * バックエンドが Java の形の behavior の雛形で、バックエンド（Java）で動くシーン（`<コース>/<シーンの鍵>`。projects.md の 12 節）。Java の
 * 骨組みにガワの出るシーンと同じ分け方（中立の形の side。sceneSideOf）。主語から決まらないのは、アクターのシーン（入口が
 * あればバックエンド）だけなので、そのシーンのあるユースケースだけ、今の定義から中立の形を読み（1 度だけ）、その side を使う
 * （入口の型のファイルに手で書いた、アクターのシーンの入口も入る）。読めない（一覧の表がまだ無いなど）か、そのユースケースが
 * 中立の形に無ければ、backendScenesOf（入口は、雛形が書くもの）
 */
function backendScenesReader(
  java: JavaSetting
): (domain: string, usecase: UsecaseDef) => ReadonlySet<string> {
  let contract: SceneContract | null | undefined
  const read = (): SceneContract | null => {
    if (contract !== undefined) return contract
    try {
      const result = readContract(java.read)
      contract = result.ok ? result.contract : null
    } catch (e) {
      if (!(e instanceof ContractReadError)) throw e
      contract = null
    }
    return contract
  }
  return (domain, usecase) => {
    const own = backendScenesOf(usecase)
    const actorScene = usecase.scenes.some((s) => s.course !== "goals" && s.subject === "actor")
    if (!actorScene) return own
    const entry = read()
      ?.domains.find((d) => d.name === domain)
      ?.usecases.find((u) => u.name === usecase.name)
    if (entry === undefined || entry.frontendOnly) return own
    return new Set(
      (["basics", "alternatives"] as const).flatMap((course) =>
        entry.courses[course]
          .filter((scene) => scene.side === "backend")
          .map((scene) => `${course}/${scene.name}`)
      )
    )
  }
}

/**
 * もうある振る舞いの試験の骨組みについて、試験の無い道筋（behavior-spec.md の 4 節）。線は、図と同じ読み（SPEC 4.2 節、
 * 4.3 節。basics の並び、定義の `@next`、behavior のファイルを図の読み手で読んだつながりの、足し合わせ）。behavior の
 * ファイルが無ければ、定義の線だけ。道筋が 1 つも無ければ、骨組みを読まずに、空
 */
function untestedPaths(
  target: ScaffoldTarget,
  behaviorPath: string,
  specPath: string
): ReturnType<typeof missingPaths> {
  const transitions = existsSync(behaviorPath)
    ? (readCode([behaviorPath], [target.usecase], {
        trigger: "trigger",
        navigate: "navigateTo",
        views: "Views",
        project: null
      }).facts.get(target.usecase.name)?.transitions ?? [])
    : []
  if (scenarioPaths(target.usecase, scenarioLines(target.usecase, transitions)).length === 0) {
    return []
  }
  const { arrays, placeholders } = readSpecArrays(specPath)
  return missingPaths(target.usecase, transitions, arrays, placeholders)
}

/** 登録の表を作る、1 つの定義のファイル（ドメインのあるもの） */
interface RegistryDefinition {
  readonly file: string
  readonly domain: string
  /** 定義のファイルの名前（拡張子を除く） */
  readonly module: string
  readonly usecases: readonly UsecaseDef[]
}

/** 登録の表の置き場（SPEC 8.8 節。道は、流したフォルダから見たもの） */
interface RegistrySetting {
  /** 設定の usecases のフォルダ */
  readonly usecases: string
  /** フロントの choreography のフォルダ */
  readonly frontendChoreographies: string
  /** バックエンドの choreography のフォルダ（バックエンドが TypeScript のときだけ。Java なら null） */
  readonly backendChoreographies: string | null
  /** 主語の一覧（定義を読むため） */
  readonly subjects: SubjectList
  /** 表の注釈の言葉（SPEC 8.10 節。設定の language） */
  readonly language: TextLanguage
  /**
   * フロントの種別を書いたとき（projects.md の 8 節）、フロントごとの、フロントの choreography のフォルダと、そのフロント。
   * フロントの choreography の表は、フロントごとに、そのフロントのユースケースだけ。省けば、frontendChoreographies に
   * 全部のユースケース
   */
  readonly frontendTables?: readonly { readonly folder: string; readonly front: FrontendProject }[]
}

/** 登録の表の置き場を、設定から決める。usecases がフォルダでなければ、表は作らない（null） */
function registrySettingOf(configPath: string, config: LoadedConfig): RegistrySetting | null {
  if (typeof config.usecases !== "string") return null
  const base = relative(process.cwd(), dirname(resolve(configPath)))
  const pathOf = (p: string): string => (isAbsolute(p) ? p : join(base, p))
  const usecases = pathOf(config.usecases)
  try {
    if (!statSync(usecases).isDirectory()) return null
  } catch {
    return null
  }
  const code = config.code ?? {}
  return {
    usecases,
    frontendChoreographies: pathOf(
      code.frontendChoreographies ?? CODE_DEFAULTS.frontendChoreographies
    ),
    backendChoreographies:
      code.backend === "java"
        ? null
        : pathOf(code.backendChoreographies ?? CODE_DEFAULTS.backendChoreographies),
    subjects: subjectListOf(config.subjects),
    language: config.language ?? "ja",
    ...(frontendsOf(config.declared ?? config).every((f) => f.kinds === null)
      ? {}
      : {
          frontendTables: frontendConfigsOf(config).map((f) => ({
            folder: pathOf(f.code?.frontendChoreographies ?? CODE_DEFAULTS.frontendChoreographies),
            front: f.frontend ?? { root: ".", name: "", kinds: null }
          }))
        })
  }
}

/** フロントの choreography の表を作る、フォルダと、載せるユースケースの絞り（無ければ、全部） */
const frontendTablesOf = (
  setting: RegistrySetting
): readonly { readonly folder: string; readonly front: FrontendProject | null }[] =>
  setting.frontendTables ?? [{ folder: setting.frontendChoreographies, front: null }]

/**
 * フロントとバックエンドの choreography の表が、同じファイルになる設定か（registration-tables.md の 1 節）。なれば、誤りの文。
 * バックエンドが Java なら、バックエンドの表は作らないので、重ならない
 */
function registryConflictOf(setting: RegistrySetting): string | null {
  if (setting.backendChoreographies === null) return null
  const front = choreographiesTableOf(setting.frontendChoreographies)
  const back = choreographiesTableOf(setting.backendChoreographies)
  if (resolve(front) !== resolve(back)) return null
  return `the frontend and backend choreography tables would be the same file (${front}); put code.frontendChoreographies and code.backendChoreographies under different parent folders`
}

/** choreography の表のファイル（choreography のフォルダの親の、choreographies.generated.ts） */
const choreographiesTableOf = (folder: string): string =>
  join(dirname(folder), CHOREOGRAPHIES_TABLE_FILE)

/** 作り直した登録の表（文）と、表を作るときの誤り（標準エラーの行） */
interface BuiltRegistry {
  readonly files: readonly { readonly path: string; readonly text: string }[]
  readonly errors: readonly RegistryProblem[]
}

/** 登録の表の誤りの 1 つ（標準エラーの行と、どのファイルの話か） */
interface RegistryProblem {
  /** 話のファイル（流したフォルダから見た道）。check --project が、根で分ける */
  readonly path: string | null
  /** 標準エラーの行（改行つき） */
  readonly text: string
}

/** 定義と、今ある choreography のファイルから、生成の表を作る（registration-tables.md の 1〜4 節） */
function buildRegistry(
  setting: RegistrySetting,
  definitions: readonly RegistryDefinition[]
): BuiltRegistry {
  const errors: RegistryProblem[] = []
  const requirements: RequirementsEntry[] = []
  for (const def of definitions) {
    let classes: string[]
    try {
      classes = readScenarioClasses(def.file)
    } catch (e) {
      errors.push({ path: def.file, text: `[ERROR]: ${def.file}: cannot read (${errorCode(e)})\n` })
      continue
    }
    if (classes.length !== 1) {
      errors.push({
        path: def.file,
        text: `[ERROR]: ${def.file}: not exactly one class extends Scenario\n`
      })
      continue
    }
    for (const u of def.usecases) {
      requirements.push({
        domain: def.domain,
        usecase: u.name,
        module: def.module,
        className: classes[0] as string
      })
    }
  }
  const choreographies = (
    folder: string,
    fnOf: (usecase: UsecaseDef) => string,
    front: FrontendProject | null = null
  ): ChoreographyEntry[] => {
    const entries: ChoreographyEntry[] = []
    for (const def of definitions) {
      for (const u of def.usecases) {
        // フロントの種別を書いたときは、そのフロントが始めるユースケースだけ（projects.md の 8 節）
        if (front !== null && !startedBy(u, front)) continue
        const path = join(folder, def.domain, `${u.name}.choreography.ts`)
        if (!existsSync(path)) continue
        const fn = fnOf(u)
        let arity: number | null
        try {
          arity = readExportedArity(path, fn)
        } catch (e) {
          errors.push({ path, text: `[ERROR]: ${path}: cannot read (${errorCode(e)})\n` })
          continue
        }
        if (arity === null || arity > 1) {
          errors.push({
            path,
            text: `[ERROR]: ${path}: cannot read ${fn} (it must be an exported function taking 0 or 1 arguments)\n`
          })
          continue
        }
        entries.push({ domain: def.domain, usecase: u.name, fn, takesArgument: arity === 1 })
      }
    }
    return entries
  }
  const files = [
    {
      path: join(setting.usecases, REQUIREMENTS_TABLE_FILE),
      text: requirementsTableText(dedupeImports(requirements), setting.language)
    },
    // サインインの対の表（設定から。specifications/authorizations.md の 7.3 節）
    {
      path: join(setting.usecases, SIGN_IN_TABLE_FILE),
      text: signInTableText(setting.subjects.signIn ?? [], setting.language)
    },
    ...frontendTablesOf(setting).map(({ folder, front }) => ({
      path: choreographiesTableOf(folder),
      text: frontendChoreographiesText(
        basename(folder),
        choreographies(folder, frontendChoreographyName, front),
        setting.language
      )
    }))
  ]
  if (setting.backendChoreographies !== null) {
    files.push({
      path: choreographiesTableOf(setting.backendChoreographies),
      text: backendChoreographiesText(
        basename(setting.backendChoreographies),
        choreographies(setting.backendChoreographies, backendChoreographyName),
        setting.language
      )
    })
  }
  return { files, errors }
}

/**
 * 1 つの定義のファイルに、ユースケースが 2 つ以上あるとき、同じクラスを 2 度読み込まない（2 つめからは、表に載せない）。
 * 仕様（registration-tables.md の 2 節）は、ファイルに 1 つのユースケースを前提にしている
 */
function dedupeImports(entries: readonly RequirementsEntry[]): RequirementsEntry[] {
  const seen = new Set<string>()
  return entries.filter((e) => {
    const id = `${e.domain}/${e.module}/${e.className}`
    if (seen.has(id)) return false
    seen.add(id)
    return true
  })
}

/**
 * scaffold の、登録の表（SPEC 8.8 節）: 生成の表を書く（中身が同じなら、書かない）。権限の表（USECASE_AUTHORIZATION）は、
 * 書き換えない（SPEC 8.8 節。Robustive-ts 1.5.0 から、だれが始められるかは Scenario の static authorizations）。
 * 標準出力に `# Registry` の節。終わりの符号（誤りがあれば 1）を返す
 */
function writeRegistry(
  setting: RegistrySetting,
  definitions: readonly RegistryDefinition[],
  style: ScaffoldStyle,
  io: Io
): number {
  let code = 0
  const built = buildRegistry(setting, definitions)
  for (const e of built.errors) io.stderr(e.text)
  if (built.errors.length > 0) code = 1
  const lines: RegistryLine[] = []
  const put = (path: string, text: string): "gen" | "rewrite" | "exists" | null => {
    const before = existsSync(path) ? readFileSync(path, "utf8") : null
    if (before === text) return "exists"
    try {
      mkdirSync(dirname(path), { recursive: true })
      writeFileSync(path, text, "utf8")
    } catch (e) {
      io.stderr(`[ERROR]: ${path}: cannot write (${errorCode(e)})\n`)
      code = 1
      return null
    }
    return before === null ? "gen" : "rewrite"
  }
  for (const f of built.files) {
    const label = put(f.path, f.text)
    if (label !== null) lines.push({ label, path: f.path })
  }
  io.stdout(formatRegistry(lines, style))
  return code
}

/** 登録の表を見る、ドメインのある全部の定義（読めない定義は、飛ばす。図の読み手が言う） */
function registryDefinitionsOf(setting: RegistrySetting): RegistryDefinition[] {
  const out: RegistryDefinition[] = []
  // 定義が 1 つも無くても、誤りにしない（空の表と比べる。registration-tables.md の 8 節）
  for (const g of configGroups(setting.usecases, setting.usecases, true)) {
    if (g.root === null) continue
    const domain = basename(g.out)
    for (const file of g.files) {
      try {
        const result = readScenesFile(file, setting.subjects)
        if (result.usecases.length === 0) continue
        out.push({ file, domain, module: basename(file, ".ts"), usecases: result.usecases })
      } catch {
        continue
      }
    }
  }
  return out
}

/**
 * check の、登録の表（registration-tables.md の 8 節）: 生成の表は、ファイルがあれば、作り直したものと比べる。権限の表は、
 * 見ない（SPEC 8.8 節）。種別を並べたフロントの、無い choreography のファイルも言う（projects.md の 6 節）。書き換えない。
 * 全部が合っていれば true
 */
function checkRegistry(setting: RegistrySetting, io: Io): boolean {
  const problems = [...registryProblemsOf(setting), ...missingFrontendChoreographiesOf(setting)]
  for (const p of problems) io.stderr(p.text)
  return problems.length === 0
}

/**
 * 登録の表の誤り（表を作るときの誤りが先、そのあとに古い表を、表の順に）。check --project は、話のファイルの根で分ける
 * （projects.md の 10.1 節）
 */
function registryProblemsOf(setting: RegistrySetting): RegistryProblem[] {
  const tables = [
    join(setting.usecases, REQUIREMENTS_TABLE_FILE),
    join(setting.usecases, SIGN_IN_TABLE_FILE),
    ...frontendTablesOf(setting).map((t) => choreographiesTableOf(t.folder)),
    ...(setting.backendChoreographies === null
      ? []
      : [choreographiesTableOf(setting.backendChoreographies)])
  ]
  // 生成の表が 1 つも無ければ、見ない（scaffold を使わないプロダクトを、落とさない）
  if (!tables.some((p) => existsSync(p))) return []
  const built = buildRegistry(setting, registryDefinitionsOf(setting))
  const problems = [...built.errors]
  for (const f of built.files) {
    if (!existsSync(f.path)) continue
    if (readFileSync(f.path, "utf8") !== f.text) {
      problems.push({
        path: f.path,
        text: `[ERROR]: ${f.path}: the registry table is out of date (robustive scaffold regenerates it)\n`
      })
    }
  }
  return problems
}

/**
 * 種別を並べたフロントの、始められるユースケースに、フロントの choreography のファイルが無いもの（projects.md の 6 節）。
 * フロントの順（設定の順）、その中で、ドメイン、ユースケースの名前の順に、1 行ずつ。種別を言わないフロント（文字 1 つ）と、
 * projects を書かない形は、見ない（土台の型が、全部のユースケースを求める）
 */
function missingFrontendChoreographiesOf(setting: RegistrySetting): RegistryProblem[] {
  const fronts = (setting.frontendTables ?? []).filter((t) => t.front.kinds !== null)
  if (fronts.length === 0) return []
  const definitions = registryDefinitionsOf(setting)
  const problems: RegistryProblem[] = []
  for (const { folder, front } of fronts) {
    const missing: { domain: string; usecase: string; path: string }[] = []
    for (const def of definitions) {
      for (const u of def.usecases) {
        if (!startedBy(u, front)) continue
        const path = join(folder, def.domain, `${u.name}.choreography.ts`)
        if (!existsSync(path)) missing.push({ domain: def.domain, usecase: u.name, path })
      }
    }
    missing.sort(
      (a, b) => compareStrings(a.domain, b.domain) || compareStrings(a.usecase, b.usecase)
    )
    for (const m of missing) {
      problems.push({
        path: m.path,
        text: `[ERROR]: ${m.path}: the frontend choreography of ${m.domain}.${m.usecase} is missing (robustive scaffold generates it)\n`
      })
    }
  }
  return problems
}

/** バックエンドが Java のときの、設定から決まるもの（SPEC 8.7 節） */
interface JavaSetting {
  /** 設定のファイルのあるフォルダ（絶対の道）。中立の形と、Java のファイルの道は、ここから見たもの */
  readonly root: string
  /** 設定のファイルのあるフォルダから見た道を、流したフォルダから見た道にする（出力の文に使う） */
  readonly pathOf: (p: string) => string
  /** 定義を読むときの設定 */
  readonly read: ReadContractOptions
  /** Java を書くときの設定（置き場、パッケージ、中立の形の道） */
  readonly target: JavaTarget
  /**
   * 中立の形のファイル（設定のファイルのあるフォルダから見た道）。書く・読む所。生成物の頭の注釈に書く道（target.contractFile）は、
   * projects を書けば、中立の形の根から見た道（projects.md の 4 節）。書かなければ、同じ
   */
  readonly contract: string
  /**
   * ユースケースの一覧のファイルが、既定（道具が作る requirements.generated.ts。SPEC 8.8 節）のとき、その道（流したフォルダ
   * から見たもの）。設定の code.definitions.requirements を書いたときは null
   */
  readonly generatedRequirements: string | null
  /**
   * 設定に code.definitions.authorization（権限の表のファイル）が書いてあるか。もう読まない（だれが始められるかは、
   * Scenario のクラスの static authorizations。SPEC 8.7 節）。書いてあれば、1 行で知らせる
   */
  readonly ignoredAuthorization: boolean
  /**
   * 設定に projects があれば、入口の型のファイルを置く根（絶対の道。projects.md の 7 節）。入口がまだ無い、の知らせが、書く先の
   * ファイルを言うのに使う。無ければ null（入口の型は behavior に書く）
   */
  readonly endpointsRoot: string | null
  /**
   * Java の根（絶対の道。init が Java の土台を置く所: projects を書けばバックエンドの根、書かなければ、設定のフォルダの java）。
   * 道具が持つ Gradle の台本（`<モジュール>/robustive.gradle.kts`）を探す所（java-usecase-api.md の 10 節）
   */
  readonly gradleRoot: string
  /** 道具が持つ Gradle の台本の注釈の言葉（設定の language） */
  readonly language: InitLanguage
}

/** 設定の code.backend が "java" なら、Java の設定を作る。ほかは null */
function javaSettingOf(configPath: string, config: LoadedConfig): JavaSetting | null {
  const code = config.code ?? {}
  if (code.backend !== "java") return null
  const root = dirname(resolve(configPath))
  const base = relative(process.cwd(), root)
  const pathOf = (p: string): string => (isAbsolute(p) ? p : join(base, p))
  const fromRoot = (p: string): string => resolve(root, p)
  const definitions = code.definitions ?? {}
  const java = code.java ?? {}
  // ユースケースの一覧の既定は、道具が作る表（設定の usecases のフォルダの直下。SPEC 8.8 節）
  const generated =
    typeof config.usecases === "string"
      ? join(config.usecases, REQUIREMENTS_TABLE_FILE)
      : JAVA_DEFAULTS.requirements
  const requirements = definitions.requirements ?? generated
  const contract = java.contract ?? JAVA_DEFAULTS.contract
  // projects を書けば、生成物に書く道は、そのファイルを持つプロジェクトの根から見た道（projects.md の 4 節）。定義と
  // behavior を指す道はフロントの根から、頭の注釈の中立の形の道は、中立の形の根から
  const roots = projectRootsAt(configPath, config)
  const endpoints = endpointsRootAt(configPath, config)
  const fronts = frontendConfigsOf(config)
  return {
    endpointsRoot: endpoints,
    gradleRoot: roots === null ? join(root, INIT_JAVA_ROOT) : roots.backend,
    language: config.language ?? "ja",
    generatedRequirements: definitions.requirements === undefined ? pathOf(generated) : null,
    ignoredAuthorization: definitions.authorization !== undefined,
    root,
    pathOf,
    contract,
    read: {
      root,
      // 定義と behavior を指す道は、そのファイルを持つプロジェクトの根から（projects.md の 4 節）。フロントが 2 つ以上なら、
      // 全部のフロントの根
      ...(roots === null
        ? {}
        : { projectRoots: [...roots.frontends, roots.backend, roots.contract] }),
      // フロントが 2 つ以上なら、入口の型の確かめを、全部のフロントで（projects.md の 8 節）
      ...(fronts.length < 2
        ? {}
        : {
            frontends: fronts.map((f) => ({
              tsconfig: fromRoot(f.project ?? "tsconfig.json"),
              behaviors: fromRoot(f.code?.behaviors ?? CODE_DEFAULTS.behaviors),
              root: fromRoot(f.frontend?.root ?? ".")
            }))
          }),
      // projects を書けば、入口の型は、定義の隣のファイルから読む（projects.md の 7 節）
      ...(endpoints === null ? {} : { endpoints }),
      // validateConfig が、Java なら project があることを確かめてある
      tsconfig: fromRoot(config.project ?? "tsconfig.json"),
      requirements: fromRoot(requirements),
      directive: fromRoot(definitions.directive ?? JAVA_DEFAULTS.directive),
      behaviors: fromRoot(code.behaviors ?? CODE_DEFAULTS.behaviors),
      subjects: subjectListOf(config.subjects)
    },
    target: {
      layout: {
        domainGenerated: java.domainGenerated ?? JAVA_DEFAULTS.domainGenerated,
        domainMain: java.domainMain ?? JAVA_DEFAULTS.domainMain,
        implementationGenerated:
          java.implementationGenerated ?? JAVA_DEFAULTS.implementationGenerated,
        implementationMain: java.implementationMain ?? JAVA_DEFAULTS.implementationMain,
        implementationTest: java.implementationTest ?? JAVA_DEFAULTS.implementationTest
      },
      basePackage: java.basePackage ?? JAVA_DEFAULTS.basePackage,
      runtimePackage: java.runtimePackage ?? JAVA_DEFAULTS.runtimePackage,
      // 頭の注釈の道: 中立の形のファイルを持つプロジェクトの根から（どの根の下でもなければ、設定のフォルダから）
      contractFile:
        roots === null
          ? contract
          : relative(ownerRootOf(resolve(root, contract), roots) ?? root, resolve(root, contract))
              .split(sep)
              .join("/"),
      ...(java.actorType === undefined ? {} : { actorType: java.actorType }),
      // 生成物と骨組みの注釈の言葉（SPEC 8.10 節。設定の language）
      ...(config.language === undefined ? {} : { language: config.language })
    }
  }
}

/**
 * 定義を読んで、中立の形の文字を作る。読めない（定義のファイルが無いなど）か、線の外の型や名前の問題があれば、
 * 標準エラーに全部を言って、null
 */
function contractTextOf(java: JavaSetting, io: Io): string | null {
  if (java.ignoredAuthorization) {
    io.stderr(
      "[WARN]: code.definitions.authorization in the config (the authorization table file) is no longer read (who can start a scene is read from static authorizations on the Scenario class; remove the field)\n"
    )
  }
  let result
  try {
    result = readContract(java.read)
  } catch (e) {
    if (e instanceof ContractReadError) {
      io.stderr(`[ERROR]: ${e.message}\n`)
      return null
    }
    throw e
  }
  if (!result.ok) {
    io.stderr(
      `[ERROR]: types that cannot be turned into Java, or name problems (${result.violations.length}):\n`
    )
    for (const v of result.violations) io.stderr(`  ${formatViolation(v)}\n`)
    return null
  }
  return serializeContract(result.contract)
}

/** 中立の形の文字を読み、Java の中身を作る。書けない所があれば、標準エラーに全部を言って、null */
function javaFilesOf(java: JavaSetting, text: string, io: Io, nexts?: SkeletonNexts) {
  let contract
  try {
    contract = parseContract(text)
  } catch (e) {
    if (e instanceof ContractFormatError) {
      io.stderr(
        `[ERROR]: ${java.pathOf(java.contract)}: the neutral contract fails validation (a bug in the tool): ${e.message}\n`
      )
      return null
    }
    throw e
  }
  // 手書きの証拠の子（シーンに出ない証拠。生成物の permits につなぐ。SPEC 8.7.1 節）
  const handwritten = readHandwrittenModels(java.root, java.target.layout, java.target.basePackage)
  const written = writeJava(contract, java.target, nexts, handwritten)
  if (!written.ok) {
    io.stderr(`[ERROR]: parts that cannot be written in Java (${written.problems.length}):\n`)
    for (const problem of written.problems) io.stderr(`  ${problem}\n`)
    return null
  }
  return { contract, files: written.files }
}

/**
 * Java の骨組みに注釈で書く、進む先（scaffold-java.md の 6 節）。定義（読めたファイルの全部）から、ドメインと
 * ユースケースとシーンの名前で引く。中立の形には載せない（定義の線を、そのまま渡す）
 */
function skeletonNextsOf(definitions: readonly RegistryDefinition[]): SkeletonNexts {
  const byUsecase = new Map<string, Map<string, SceneDef[]>>()
  for (const d of definitions) {
    for (const u of d.usecases) {
      const key = `${d.domain}\0${u.name}`
      if (!byUsecase.has(key)) byUsecase.set(key, scaffoldNextScenes(u))
    }
  }
  return (domain, usecase, scene) =>
    (byUsecase.get(`${domain}\0${usecase}`)?.get(scene) ?? []).map((s) => s.key)
}

/** 生成物と同じ名前の手書きのファイルと、余りの骨組みを、標準エラーに言う。あれば true */
function reportStrayJava(
  java: JavaSetting,
  report: { readonly shadowed: readonly string[]; readonly extraSkeletons: readonly string[] },
  io: Io
): boolean {
  if (report.shadowed.length > 0) {
    io.stderr(
      `[ERROR]: hand-written files have the same names as generated files (two classes with the same name break the Java compile; they are not deleted; check their content and delete them):\n`
    )
    for (const path of report.shadowed) io.stderr(`  hand-written: ${java.pathOf(path)}\n`)
  }
  if (report.extraSkeletons.length > 0) {
    io.stderr(
      `[ERROR]: skeletons remain for use cases not in the definitions (they are not deleted; delete them or fix the names):\n`
    )
    for (const path of report.extraSkeletons) io.stderr(`  extra: ${java.pathOf(path)}\n`)
  }
  return report.shadowed.length > 0 || report.extraSkeletons.length > 0
}

/**
 * scaffold の、Java の側（SPEC 8.7 節）: 定義を読む → 中立の形を書く → 中立の形を、ファイルから読み直して → 道具が持つ層を
 * 上書き（生成のフォルダの要らないファイルは消す）→ 無い骨組みだけ作る。中立の形は 1 つなので、名指ししても、全部の
 * ユースケースで作る
 */
function scaffoldJava(
  java: JavaSetting,
  named: boolean,
  style: ScaffoldStyle,
  io: Io,
  nexts: SkeletonNexts
): { readonly code: number; readonly scaffolded: number } {
  // TypeScript の側の出力との間に、空行を 1 つ。見出しのあとに、空行を 1 つ（scaffold-java.md の 4.3）
  io.stdout("\n# Usecase API Contract\n\n")
  if (named) {
    io.stdout(
      `${scaffoldLabel("INFO", style)}: Java is generated for every use case (there is one neutral contract, so it is not narrowed to the named use cases)\n`
    )
  }
  const text = contractTextOf(java, io)
  if (text === null) return { code: 1, scaffolded: 0 }
  const contractPath = join(java.root, java.contract)
  const shown = java.pathOf(java.contract)
  const before = existsSync(contractPath) ? readFileSync(contractPath, "utf8") : null
  if (before === text) {
    io.stdout(`${scaffoldFileLine("exists", shown, style)}\n`)
  } else {
    try {
      mkdirSync(dirname(contractPath), { recursive: true })
      writeFileSync(contractPath, text, "utf8")
    } catch (e) {
      io.stderr(`[ERROR]: ${shown}: cannot write (${errorCode(e)})\n`)
      return { code: 1, scaffolded: 0 }
    }
    io.stdout(`${scaffoldFileLine(before === null ? "gen" : "rewrite", shown, style)}\n`)
  }
  // Java は、書いた中立の形を、ファイルから読み直したものだけから作る（SPEC 8.7 節）
  const built = javaFilesOf(java, readFileSync(contractPath, "utf8"), io, nexts)
  if (built === null) return { code: 1, scaffolded: 0 }
  // ユースケースが 0 件で、指示の型のファイルが書き出す型が 1 つでなければ、R を作らない（registration-tables.md の 1 節）
  if (
    built.contract.directive === null &&
    built.contract.domains.every((d) => d.usecases.length === 0)
  ) {
    const directive = relative(process.cwd(), java.read.directive) || java.read.directive
    io.stdout(
      `${scaffoldLabel("INFO", style)}: R is not generated because the directive type cannot be determined (${directive} does not export exactly one type)\n`
    )
  }
  // 知らせのあるユースケースだけの木（入口がまだ無い）。無ければ、木は出さない
  const notices = contractNoticeLines(
    usecasesWithoutEntries(built.contract).map((label) => {
      const domain = label.slice(0, label.indexOf("."))
      const usecase = label.slice(label.indexOf(".") + 1)
      const root = java.endpointsRoot
      // projects を書けば、書く先は、定義の隣のファイル（流したフォルダから見た道。projects.md の 7 節）
      return root === null
        ? { domain, usecase }
        : {
            domain,
            usecase,
            file: relative(process.cwd(), endpointsFileOf(root, domain, usecase))
              .split(sep)
              .join("/")
          }
    }),
    style
  )
  if (notices.length > 0) io.stdout(`\n${notices.join("\n")}\n`)
  let applied
  try {
    applied = applyJavaFiles(java.root, java.target.layout, java.target.basePackage, built.files)
  } catch (e) {
    io.stderr(`[ERROR]: cannot write the Java files (${errorCode(e)})\n`)
    return { code: 1, scaffolded: 0 }
  }
  // `# backend: Java`（scaffold-java.md の 4.3）: 変わらなかったファイルも、[exists] で全部出す。どのユースケースの
  // ファイルかは、書き手が付けたもの（道の文字から当てない）
  const written = new Set(applied.written)
  const created = new Set(applied.created)
  const incomplete = new Map(applied.incomplete.map((i) => [i.path, i.missing]))
  const reports: JavaFileReport[] = built.files.map((f) => {
    const missing = incomplete.get(f.path)
    return {
      path: java.pathOf(f.path),
      label: written.has(f.path) ? "gen" : created.has(f.path) ? "scaffold" : "exists",
      usecase: f.usecase,
      ...(missing === undefined ? {} : { missing })
    }
  })
  // 道具が持つ Gradle の台本（java-usecase-api.md の 10 節）: あるモジュールだけ、作り直す。無ければ、作らない・言わない
  const scripts = rewriteGradleScripts(java, io)
  for (const script of scripts) if (script !== null) reports.push(script)
  const backend = formatJavaBackend(reports, applied.removed.map(java.pathOf), style)
  io.stdout(`\n# backend: Java\n\n${backend.join("\n")}\n`)
  const stray = reportStrayJava(java, applied, io)
  return { code: stray || scripts.includes(null) ? 1 : 0, scaffolded: applied.created.length }
}

/**
 * 道具が持つ Gradle の台本（java-usecase-api.md の 10 節）を、あるモジュールだけ、今の文で作り直す。行は `(shared)` の
 * 終わりに出す（書いたら gen、同じなら exists）。書けなければ、標準エラーに言って、その所は null
 */
function rewriteGradleScripts(java: JavaSetting, io: Io): (JavaFileReport | null)[] {
  const text = gradleScriptText(java.language)
  const reports: (JavaFileReport | null)[] = []
  for (const module of GRADLE_SCRIPT_MODULES) {
    const abs = join(java.gradleRoot, module, GRADLE_SCRIPT)
    if (!existsSync(abs)) continue
    const shown = relative(process.cwd(), abs).split(sep).join("/")
    if (readFileSync(abs, "utf8") === text) {
      reports.push({ path: shown, label: "exists", usecase: null })
      continue
    }
    try {
      writeFileSync(abs, text, "utf8")
    } catch (e) {
      io.stderr(`[ERROR]: ${shown}: cannot write (${errorCode(e)})\n`)
      reports.push(null)
      continue
    }
    reports.push({ path: shown, label: "gen", usecase: null })
  }
  return reports
}

/**
 * check の、Java の側（SPEC 8.7 節）: 中立の形と、道具が持つ層が、今の定義から作り直したものと同じか。無い骨組み、余りの
 * 骨組み、生成物と同じ名前の手書きのファイル。どれかがあれば、どこが違うかを言って false（書き換えない）
 */
function checkJava(java: JavaSetting, io: Io): boolean {
  // ユースケースの一覧が、道具が作る表で、まだ無い（registration-tables.md の 8 節）
  const generated = java.generatedRequirements
  if (generated !== null && !existsSync(generated)) {
    io.stderr(`[ERROR]: ${generated}: no use case table (robustive scaffold creates it)\n`)
    return false
  }
  const text = contractTextOf(java, io)
  if (text === null) return false
  const built = javaFilesOf(java, text, io)
  if (built === null) return false
  let ok = true
  const contractPath = join(java.root, java.contract)
  const shown = java.pathOf(java.contract)
  if (!existsSync(contractPath)) {
    io.stderr(`[ERROR]: ${shown}: no neutral contract\n`)
    ok = false
  } else {
    const committed = readFileSync(contractPath, "utf8")
    if (committed !== text) {
      io.stderr(`[ERROR]: ${shown}: the neutral contract differs from the current definitions:\n`)
      for (const line of describeContractDifference(committed, text)) io.stderr(`  ${line}\n`)
      for (const line of describeDifference(committed, text)) io.stderr(`  ${line}\n`)
      ok = false
    }
  }
  return reportJavaLayer(java, built.files, ok, io)
}

/**
 * Java の道具が持つ層と骨組みを、作ったもの（files）と比べて言う（checkJava の後半）。contractOk は、中立の形が合っていたか
 * （合わなければ、直し方の行を出し、false）。全部が合えば、[ok] の行を言って true
 */
function reportJavaLayer(
  java: JavaSetting,
  files: Parameters<typeof checkJavaFiles>[3],
  contractOk: boolean,
  io: Io
): boolean {
  const ok = contractOk
  const shown = java.pathOf(java.contract)
  const report = checkJavaFiles(java.root, java.target.layout, java.target.basePackage, files)
  if (report.outdated.length > 0 || report.stale.length > 0) {
    io.stderr(`[ERROR]: the Java layer owned by the tool differs from the current definitions:\n`)
    for (const item of report.outdated) {
      io.stderr(`  differs: ${java.pathOf(item.path)}\n`)
      for (const line of item.detail) io.stderr(`    ${line}\n`)
    }
    for (const path of report.stale)
      io.stderr(`  not generated by the tool: ${java.pathOf(path)}\n`)
  }
  if (report.missingSkeletons.length > 0) {
    io.stderr(`[ERROR]: missing skeletons:\n`)
    for (const path of report.missingSkeletons) io.stderr(`  missing: ${java.pathOf(path)}\n`)
  }
  const stray = reportStrayJava(java, report, io)
  if (
    !ok ||
    report.outdated.length > 0 ||
    report.stale.length > 0 ||
    report.missingSkeletons.length > 0
  ) {
    io.stderr(`[HINT]: run robustive scaffold\n`)
  }
  if (!ok || stray || !isClean(report)) return false
  io.stdout(`[ok]: ${shown}, the Java layer owned by the tool, and the skeletons\n`)
  return true
}

/**
 * check --project <バックエンド> の、Java の側（projects.md の 10.1 節）: Java の層と骨組みが、約束の根にある中立の形
 * （`scenes.json`）から作ったものと合うか。これだけを、番号に入れる（中立の形が無い・読めなければ、作れないので 1）。中立の形
 * そのものの古さ（今の定義から作ったものとの違い）と、中立の形を作る読みの誤りは、言わずに見て、outside に種類を足す
 */
function checkJavaForBackend(
  java: JavaSetting,
  roots: ProjectRoots,
  io: Io,
  outside: Set<string>
): boolean {
  const contractPath = join(java.root, java.contract)
  const shown = java.pathOf(java.contract)
  let ok: boolean
  if (!existsSync(contractPath)) {
    io.stderr(`[ERROR]: ${shown}: no neutral contract\n`)
    io.stderr(`[HINT]: run robustive scaffold\n`)
    ok = false
  } else {
    const built = javaFilesOf(java, readFileSync(contractPath, "utf8"), io)
    ok = built !== null && reportJavaLayer(java, built.files, true, io)
  }
  // 中立の形そのものの古さと、中立の形を作る読みの誤り（番号に入れない）。読み始められないときは、入れる
  const kinds = contractProblemKinds(java, roots, null, (_own, error) => {
    if (error === null) return
    io.stderr(`[ERROR]: ${error}\n`)
    ok = false
  })
  for (const kind of kinds) outside.add(kind)
  return ok
}

/**
 * check --project <フロント> の、Java の側（projects.md の 10.1 節）: 中立の形を作る読みが、そのフロントの根の下のファイルを
 * 誤りと言ったときだけ、番号に入れる（読み始められないときも、入れる）。ほかの読みの誤り、中立の形の古さ、Java の層の古さは、
 * 言わずに見て、outside に種類を足す
 */
function checkJavaForFrontend(
  java: JavaSetting,
  project: ProjectChoice,
  io: Io,
  outside: Set<string>
): boolean {
  if (java.ignoredAuthorization) {
    io.stderr(
      "[WARN]: code.definitions.authorization in the config (the authorization table file) is no longer read (who can start a scene is read from static authorizations on the Scenario class; remove the field)\n"
    )
  }
  let ok = true
  const kinds = contractProblemKinds(java, project.roots, project.root, (own, error) => {
    ok = false
    if (error !== null) {
      io.stderr(`[ERROR]: ${error}\n`)
      return
    }
    io.stderr(`[ERROR]: types that cannot be turned into Java, or name problems (${own.length}):\n`)
    for (const v of own) io.stderr(`  ${formatViolation(v)}\n`)
  })
  for (const kind of kinds) outside.add(kind)
  // Java の層と骨組み（バックエンドの見方と同じ: 約束の根の中立の形から作ったものと）
  const contractPath = join(java.root, java.contract)
  if (existsSync(contractPath)) {
    const built = javaFilesOf(java, readFileSync(contractPath, "utf8"), quietIo(io))
    if (built === null) outside.add(OUTSIDE_CONTRACT)
    else if (!reportJavaLayer(java, built.files, true, quietIo(io))) outside.add(OUTSIDE_BACKEND)
  }
  return ok
}

/**
 * 中立の形の側の、番号に入れない問題の種類（言わない）: 一覧の表が無い、読みの誤り（ファイルの根で）、中立の形が無い・今の
 * 定義から作ったものと違う（約束）。読み始められない（定義、tsconfig）ことと、ownRoot の下のファイルの誤りは、種類に入れず、
 * onOwn に渡す（番号に入れる）
 */
function contractProblemKinds(
  java: JavaSetting,
  roots: ProjectRoots,
  ownRoot: string | null,
  onOwn: (own: readonly Violation[], error: string | null) => void = () => undefined
): Set<string> {
  const kinds = new Set<string>()
  const generated = java.generatedRequirements
  if (generated !== null && !existsSync(generated)) {
    kinds.add(OUTSIDE_CONTRACT)
    return kinds
  }
  let result
  try {
    result = readContract(java.read)
  } catch (e) {
    if (!(e instanceof ContractReadError)) throw e
    // 読めない（定義、tsconfig）は、どの見方でも、番号に入れる（projects.md の 10.1 節の表の 1 行め）
    onOwn([], e.message)
    return kinds
  }
  if (!result.ok) {
    const own: Violation[] = []
    for (const v of result.violations) {
      const path = v.location.path
      if (ownRoot !== null && path !== undefined && isInside(ownRoot, path)) own.push(v)
      else kinds.add(path === undefined ? OUTSIDE_CONTRACT : outsideKindOf(path, roots))
    }
    if (own.length > 0) onOwn(own, null)
    return kinds
  }
  const text = serializeContract(result.contract)
  const contractPath = join(java.root, java.contract)
  if (!existsSync(contractPath) || readFileSync(contractPath, "utf8") !== text) {
    kinds.add(OUTSIDE_CONTRACT)
  }
  return kinds
}

/** シーンを作る式を、ファイル、行、ユースケース、コース、鍵で見分ける */
function callId(
  file: string,
  line: number,
  usecase: string,
  course: string,
  scene: string
): string {
  return [file, String(line), usecase, course, scene].join("\0")
}

function errorCode(e: unknown): string {
  return (e as NodeJS.ErrnoException).code ?? String(e)
}
