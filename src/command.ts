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
  scaffoldNextScenes,
  overlapErrorsOf,
  compareBaseline,
  comparisonCounts,
  formatComparison,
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
  RULES_FILES,
  type RulesLanguage,
  rulesCopy,
  type RulesSource,
  NOT_IMPLEMENTED,
  SCAFFOLD_KINDS,
  missingPaths,
  scenarioLines,
  scenarioPaths,
  SHELL_COURSES,
  isFrontendLess,
  contractNoticeLines,
  environmentHeading,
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
  scaffoldText,
  frontendChoreographyName,
  backendChoreographyName,
  type ScaffoldFileResult,
  type ScaffoldKind,
  type ScaffoldTarget,
  type ScaffoldUsecaseResult
} from "./core/index.js"
import {
  DIAGRAM_COMMANDS,
  DIAGRAM_USAGE,
  runDiagramCommand,
  type DiagramCommand
} from "./diagramCommands.js"
import { readCode, type CodeResult, type UnreadReason, type UnreadSceneCall } from "./read/code.js"
import {
  CONFIG_FILE,
  ConfigError,
  configGroups,
  domainOf,
  excludedGroups,
  loadConfig,
  usecaseNameOf
} from "./read/config.js"
import type { RobustiveConfig, RobustiveEnvironment } from "./config.js"
import { parseEntrySpec, readEntries, type EntrySpec } from "./read/entries.js"
import { readTypeEntities } from "./read/entities.js"
import { loadProject, type Project } from "./read/project.js"
import { packageRules } from "./read/rules.js"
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
  type ChoreographyEntry,
  type RegistryLine,
  type RequirementsEntry
} from "./core/registry.js"
import {
  ContractFormatError,
  parseContract,
  serializeContract,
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
  formatViolation,
  readContract,
  type ReadContractOptions
} from "./read/contract/read.js"
import { NO_DEFINITION_PROBLEM, readScenesFile, typeFormProblem } from "./read/scenes.js"
import {
  DEFAULT_SUBJECTS,
  architectureErrors,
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

export const USAGE = `使い方: robustive visualize <Scenes のファイル…> [--source <フォルダかファイル…>] [--project <tsconfig>]
                   [--trigger <名前>] [--navigate <名前>] [--views <名前>] [--out <フォルダ>] [--max-width <数>]
                   [--root <フォルダ>] [--entry "<バウンダリ>=<アクター>:<ファイルかフォルダ>"]…
        robustive update <visualize と同じ引数> [--relayout] [--accept-regressed]
        robustive check <visualize と同じ引数> [--strict]
        robustive visualize|update|check [<Scenes のファイル…>] [--config <設定のファイル>] [--env <名前>]
                   [--relayout、--accept-regressed（update だけ）] [--strict（check だけ）]
        robustive rules sync|check [--config <設定のファイル>]
        robustive scaffold [<Scenes のファイル…>] [--config <設定のファイル>]

  visualize                      図の無いシナリオの図だけを、初めて作る。図がもうあるシナリオを、名指し（Scenes の
                                 ファイルを渡す）すれば断り（1）、名指ししなければ、飛ばす（0）。作り直すのは update。
                                 言う文は、scaffold と同じ形の木（作った図は [gen]、飛ばしたシナリオの図は [exists]）と、数の行
  update                         check と同じに比べ、同じログを出してから、図と目次を作り直す（位置は引き継ぐ。図の無い
                                 シナリオも作る）。regressed のシナリオは書き換えず、1。端末では、書き換える前に訊く
  check                          基準（今の図と目次）と、今の定義とコードを比べ、違いを resolved、deviated、
                                 regressed、unchanged に分けて言う（ファイルは書き換えない。訊かない）。落とすのは
                                 regressed、重なり、読めない図、定義の @next の誤り（図に違いが無くても）、
                                 static authorizations の無い Scenario のクラス、
                                 定義（basics の並びと @next）とコードの、次のシーンの食い違い、
                                 主語が、設定の architecture と合わないシーン（設定のファイルを使うときだけ）。
                                 規約の写しがあるか、設定に rules があれば、写しが
                                 古くないかも見る。--source のコードの「まだ書いていない」の印（NotImplementedYet）を
                                 数えて言う。設定の code.backend が "java" なら、中立の形と Java の生成物が古くないかも
                                 見て、Java の印も数える
                                 （visualize、update、check とも、code.backend が "java" なら、
                                 code.java.implementationMain の下の Java の振る舞いからも線を読み、TypeScript の線と
                                 足し合わせる）
  --relayout                     update だけ。今の図の位置を引き継がず、全部を置き直す
  --accept-regressed             update だけ。regressed のシナリオも、書き換える（分かっていて通すとき）
  --strict                       check だけ。unchanged でないもの（resolved、deviated、regressed）か、目次の違い
                                 （無いを含む）か、まだ書いていない印があれば、1（CI のため）
  rules sync                     規約の文を、プロダクトに写す（既定は .claude/rules/${RULES_FILES.typescript}。
                                 code.backend が "java" なら、${RULES_FILES.java} も）。写し先と paths: は、設定の
                                 rules に書く
  rules check                    規約の写しが、rules sync の作るものと同じかを確かめる（書き換えない）
  scaffold                       ドメインのあるユースケースの、コードの雛形（behavior、choreography、試験）を作る。
                                 設定のファイルが要る（置き場は、設定の code）。もうあるファイルは書き換えず、足りない
                                 シーンのガワを言う。code.backend が "java" なら、バックエンドは、中立の形と、Java の
                                 型（毎回作り直す）と、振る舞いの骨組み（無いときだけ）を作る

  <Scenes のファイル…>           Robustive-ts の Scenes の定義（値で書く形。1.3.0 から）を書いた TypeScript のファイル（1 つが、シナリオ 1 つ）
  --source <フォルダかファイル…>  behavior、choreography、画面のコード（.ts、.tsx、.vue）。次の -- で始まる引数までを読む
  --project <tsconfig>           型の宣言の @entity と、移る先の画面の名前を、ファイルをまたいでたどるのに使う
  --trigger <名前>               始める関数の名前（既定は trigger）
  --navigate <名前>              移る関数の名前（既定は navigateTo）
  --views <名前>                 画面の一覧の値の名前（既定は Views）。--project があるとき、操作を受けるバウンダリの名前を、
                                 Boundaries の名前にそろえるのに使う
  --out <フォルダ>               図（<ユースケース>.robustive.svg）を書くフォルダ。既定は、今のフォルダ
  --max-width <数>               図の横幅の上限（既定は 1200。0 で上限なし）。基本コースの並びを、折り返す
  --root <フォルダ>              全体の目次（<フォルダ>/README.md）も作る（check は、確かめる）。--out は、このフォルダの
                                 すぐ下のフォルダであること。中身は、すぐ下の、目次のあるフォルダの全部から
  --entry "<バウンダリ>=<アクター>:<ファイルかフォルダ>"
                                 画面の外の入口（MCP の道具、定期のジョブなど）。そのコードの { usecase, course, scene }
                                 のデータと、シーンを作る式 R.<領域>.<ユースケース>.<コース>.<シーン>(…) を読み、
                                 アクター → バウンダリ → 入るシーン、を図に足す。いくつでも
  --config <設定のファイル>      設定のファイル。無ければ、流したフォルダの robustive.config.ts を探す。設定があれば、
                                 ほかの引数の代わりに、それを使う（一緒に渡せるのは、Scenes のファイル、update の
                                 --relayout と --accept-regressed、check の --strict だけ。Scenes のファイルを渡せば、
                                 そのシナリオだけを流す）
  --env <名前>                   設定の environments（画面のまとまりごとの図の読み方）のうち、1 つだけを流す。渡さなければ、
                                 全部の environment を、設定に書いた順に流す（図は <out>/<名前> に出す）

図を見る・直す（図のファイルだけを読む）:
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
   * 規約の文と、パッケージの名前と版（SPEC 8.3 節）。引数は、言語（typescript か java）。無ければ、パッケージの中から読む
   * （試験が差し替える）
   */
  readonly rulesSource?: (language: RulesLanguage) => RulesSource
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
}

class UsageError extends Error {}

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
      throw new UsageError(`${name} に、値が無い`)
    }
    if (single.has(name)) throw new UsageError(`${name} が 2 つある`)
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
        throw new UsageError("--entry に、値が無い")
      }
      const spec = parseEntrySpec(value)
      if (spec === null) {
        throw new UsageError(
          `--entry の形が違う（"<バウンダリ>=<アクター>:<ファイルかフォルダ>"）: ${value}`
        )
      }
      entries.push(spec)
    } else if (name === "--source") {
      sourceGiven = true
      if (inline !== undefined) {
        if (inline === "") throw new UsageError("--source に、フォルダかファイルが無い")
        sources.push(inline)
        continue
      }
      let n = 0
      while (i + 1 < args.length && !(args[i + 1] ?? "").startsWith("-")) {
        sources.push(args[i + 1] ?? "")
        i++
        n++
      }
      if (n === 0) throw new UsageError("--source に、フォルダかファイルが無い")
    } else if (arg.startsWith("-")) {
      throw new UsageError(`知らない引数: ${arg}`)
    } else {
      files.push(arg)
    }
  }
  if (files.length === 0) throw new UsageError("Scenes のファイルが無い")
  if (
    !sourceGiven &&
    (single.has("--trigger") || single.has("--navigate") || single.has("--views"))
  ) {
    throw new UsageError("--trigger、--navigate、--views は、--source と一緒に使う")
  }
  const maxWidthText = single.get("--max-width")
  let maxWidth = DEFAULT_MAX_WIDTH
  if (maxWidthText !== undefined) {
    if (!/^\d+$/.test(maxWidthText)) {
      throw new UsageError(`--max-width は、0 以上の整数: ${maxWidthText}`)
    }
    maxWidth = Number(maxWidthText)
  }
  const out = single.get("--out") ?? "."
  const root = single.get("--root") ?? null
  // --out は、根のすぐ下のフォルダであること（SPEC 5.4 節）
  if (root !== null && resolve(dirname(resolve(out))) !== resolve(root)) {
    throw new UsageError(`--out（${out}）が、--root（${root}）のすぐ下のフォルダでない`)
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
  if (command !== "visualize" && command !== "update" && command !== "check") {
    io.stderr(command === undefined ? USAGE : `知らないコマンド: ${command}\n\n${USAGE}`)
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
      throw new UsageError("--strict は、check だけに渡せる")
    }
    if (accept && command !== "update") {
      throw new UsageError("--accept-regressed は、update だけに渡せる")
    }
    if (command !== "update" && rest.includes("--relayout")) {
      throw new UsageError(
        command === "visualize"
          ? "visualize に --relayout は渡せない（今ある図を置き直すのは、robustive update --relayout）"
          : "check に --relayout は渡せない（check は書き換えない。置き直すのは、robustive update --relayout）"
      )
    }
    parsed = optionsOf(rest, io)
    // 2 つの choreography の表が、同じファイルになる設定は、check も誤り（registration-tables.md の 1 節）
    const conflict =
      command === "check" && parsed.registry !== null ? registryConflictOf(parsed.registry) : null
    if (conflict !== null) throw new UsageError(conflict)
  } catch (e) {
    if (e instanceof UsageError || e instanceof ConfigError) {
      io.stderr(`誤り: ${e.message}\n\n${USAGE}`)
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
    if (envs === null) {
      return command === "visualize"
        ? visualize(parsed.runs, parsed.named, io, reported)
        : update(parsed.runs, accept, io, reported).code
    }
    // environment ごとに、見出しの 1 行を出してから、今までどおりに流す（SPEC 8.2.1 節）。終わりの符号は、いちばん大きいもの
    let code = 0
    let declined = 0
    for (const [i, env] of envs.runs.entries()) {
      io.stdout(environmentHeading(env.name, i === 0))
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

  // 設定のファイルで、ドメインごとに分けたときは、組ごとに流す（引数で、ドメインごとに流すのと同じ）。全部を流してから、符号を決める
  const { rules } = parsed
  const total: CheckTotal = {
    code: 0,
    labels: new Set(),
    tocDiffers: false,
    pending: 0,
    nextScenes: new Map()
  }
  if (envs === null) {
    checkRuns(parsed.runs, total, io, reported)
  } else {
    for (const [i, env] of envs.runs.entries()) {
      io.stdout(environmentHeading(env.name, i === 0))
      checkRuns(env.runs, total, io, reported)
    }
    if (checkEnvironmentsToc(envs.out, envs.names, io)) total.tocDiffers = true
  }
  let code = total.code
  const { labels, tocDiffers, pending } = total
  // 定義の @next の誤りは、図に違いが無くても、--strict でなくても、落とす（SPEC 4.7 節、8.4 節。regressed には数えない）
  // 同じ名前のシーン（SPEC 4.7 節。decisions/042）も、同じ通り道で言い、落とす。まとめの文は、分けて言う
  const twins = [...reported.next].filter((line) => line.includes(TWIN_SCENE_MARK)).length
  const nextErrors = reported.next.size - twins
  if (nextErrors > 0) {
    io.stderr(`誤り: 定義の @next の誤り（${nextErrors}）がある（上の警告）\n`)
    io.stderr(`直し方: 定義の注記を直す（@next は、元のシーンに、行き先のシーンの名前を書く）\n`)
    code = Math.max(code, 1)
  }
  if (twins > 0) {
    io.stderr(`誤り: 定義に、同じ名前のシーン（${twins}）がある（上の警告）\n`)
    io.stderr(
      `直し方: 処理が違うなら、シーンの名前を書き分ける（同じ処理なら、1 つのシーンにして、@next でつなぐ）\n`
    )
    code = Math.max(code, 1)
  }
  // static authorizations の無い Scenario も、--strict でなくても、落とす（SPEC 4.12 節、8.4 節。@next の誤りとは別に数える）
  if (reported.authorizations.size > 0) {
    io.stderr(
      `誤り: static authorizations の無い Scenario（${reported.authorizations.size}）がある（上の警告）\n`
    )
    code = Math.max(code, 1)
  }
  // だれも始められないシーンも、--strict でなくても、落とす（SPEC 4.12.1 節。@next の誤りとは別に数える）
  if (reported.unstartable.size > 0) {
    io.stderr(
      `誤り: 定義に、だれも始められないシーン（${reported.unstartable.size}）がある（上の警告）\n`
    )
    code = Math.max(code, 1)
  }
  // 主語が、設定の architecture と合わないシーンも、--strict でなくても、落とす（SPEC 4.10 節、8.4 節。違いの数には入れない）
  if (reported.architecture.size > 0) {
    io.stderr(
      `誤り: 主語が、設定の architecture と合わないシーン（${reported.architecture.size}）がある（上の警告）\n`
    )
    io.stderr(`直し方: シーンの名前の主語を直す（か、設定の architecture を直す）\n`)
    code = Math.max(code, 1)
  }
  // 定義とコードの、次のシーンの食い違いも、--strict でなくても、落とす（SPEC 4.7 節、8.4 節。regressed には数えない）。
  // 組と environment をまたいで、コードから読んだつながりを足し合わせてから比べる（同じ食い違いは 1 度だけ）
  const mismatches = [...total.nextScenes.entries()]
    .sort(([a], [b]) => compareStrings(a, b))
    .flatMap(([, input]) => nextSceneMismatches(input))
  if (mismatches.length > 0) {
    for (const m of mismatches) io.stderr(`誤り: ${nextSceneMismatchText(m)}\n`)
    io.stderr(`誤り: 定義とコードの、次のシーンの食い違い（${mismatches.length}）がある\n`)
    io.stderr(
      `直し方: コードを、定義に合わせる。シナリオを変えるなら、定義の @next を直して、図を確かめ直す\n`
    )
    code = Math.max(code, 1)
  }
  // check は、規約の写しも見る（SPEC 8.3 節）。設定に rules があるか、既定の写し先に写しがあるときだけ。言語ごとに
  // （Java の写しは、code.backend が "java" のときだけ）
  for (const target of rules) {
    if (target.required || existsSync(target.file)) {
      if (!checkRules(target, io)) code = Math.max(code, 1)
    }
  }
  // 登録の表（SPEC 8.8 節）。生成の表は、ファイルがあるときだけ見る
  if (parsed.registry !== null && !checkRegistry(parsed.registry, io)) code = Math.max(code, 1)
  // バックエンドが Java なら、中立の形と、Java の道具が持つ層と骨組みも見る（SPEC 8.7 節。規約の写しと同じ強さ）
  if (parsed.java !== null && !checkJava(parsed.java, io)) code = Math.max(code, 1)
  // --strict: unchanged でないものか、目次の違い（無いを含む）があれば、1（SPEC 8.4 節）
  if (strict) {
    const reasons: string[] = []
    if ([...labels].some((l) => l !== "unchanged")) {
      reasons.push("unchanged でないもの（resolved、deviated、regressed）がある")
    }
    if (tocDiffers) reasons.push("目次が、今の図と違う（か、無い）")
    const diagramReasons = reasons.length
    // まだ書いていない印も、--strict だけが落とす（SPEC 8.4 節）
    if (pending > 0)
      reasons.push(`まだ書いていない印（${NOT_IMPLEMENTED}）が残っている（${pending}）`)
    if (reasons.length > 0) {
      io.stderr(`誤り: --strict: ${reasons.join("。")}\n`)
      if (diagramReasons > 0) {
        io.stderr(
          `直し方: robustive update を、同じ引数（--strict を除く）で流し、作り直した図と目次をコミットする\n`
        )
      }
      if (pending > 0) io.stderr(`直し方: まだ書いていない所を書き、印の throw を消す\n`)
      code = Math.max(code, 1)
    }
  }
  // check は、訊かない（作り直すのは update。SPEC 8.4 節、8.5 節）
  return code
}

/** check の、全部の組を合わせた結果（--strict に使う） */
interface CheckTotal {
  code: number
  readonly labels: Set<DiffLabel>
  tocDiffers: boolean
  pending: number
  /** 次のシーンの食い違いを比べる材料（鍵は `<ユースケース>\0<定義のファイル>`。SPEC 4.7 節） */
  readonly nextScenes: Map<string, NextScenesAccumulator>
}

/** 1 つのユースケースの、次のシーンの食い違いを比べる材料（組と environment をまたいで、足す） */
interface NextScenesAccumulator {
  readonly usecase: UsecaseDef
  readonly facts: UsecaseFacts[]
  readonly pending: Set<string>
  unread: boolean
}

/**
 * check を、組ごとに流し、結果を total に足す。比べの文は、全部の組を比べてから、ドメインごとの木で 1 度だけ言う（SPEC 8.4 節。
 * 数の行と直し方の 1 行も 1 度だけ。environment があれば、environment ごと）。そのあとに、組ごとに、目次の違い、
 * 赤くしたものの一覧、読めなかった式を言う
 */
function checkRuns(
  runs: readonly GenerateOptions[],
  total: CheckTotal,
  io: Io,
  reported: Reported
): void {
  const parts: CheckPart[] = []
  for (const options of runs) {
    const part = check(options, io, reported, total.nextScenes)
    if (part === null) total.code = Math.max(total.code, 1)
    else parts.push(part)
  }
  const reports = parts.flatMap((p) => p.reports)
  io.stdout(formatComparison(reports, io.color === true))
  const counts = comparisonCounts(reports.map((r) => r.comparison))
  if (counts.resolved > 0 || counts.deviated > 0) io.stdout(`${UPDATE_HINT}\n`)
  for (const part of parts) {
    for (const r of part.reports) total.labels.add(r.comparison.label)
    if (part.after()) total.tocDiffers = true
    total.pending += part.pending
    const regressed = part.reports.some((r) => r.comparison.label === "regressed")
    total.code = Math.max(total.code, part.failed || regressed ? 1 : 0)
  }
}

/** 規約の写し先（SPEC 8.3 節）。言語ごとに 1 つ */
interface RulesTarget {
  readonly language: RulesLanguage
  /** 写しのファイル（流したフォルダから見た道。外なら、絶対の道） */
  readonly file: string
  /** 写しの頭の paths:（その言語の rules.paths）。無ければ undefined */
  readonly paths: readonly string[] | undefined
  /** 設定に欄 rules があるか（あれば、check は、写しが無くても見る） */
  readonly required: boolean
}

/**
 * 写し先を決める。設定のファイルのあるフォルダ（無ければ、流したフォルダ）から見た、rules.out（既定は .claude/rules）。
 * TypeScript の写しは、いつも。Java の写しは、設定の code.backend が "java" のときだけ（SPEC 8.3 節、4.11 節）
 */
function rulesTargetsOf(
  configPath: string | null,
  config: RobustiveConfig | null,
  io: Io
): RulesTarget[] {
  const base =
    configPath !== null ? dirname(resolve(configPath)) : resolve(io.cwd?.() ?? process.cwd())
  const out = config?.rules?.out ?? DEFAULT_RULES_OUT
  const languages: RulesLanguage[] =
    config?.code?.backend === "java" ? ["typescript", "java"] : ["typescript"]
  return languages.map((language) => {
    const abs = join(isAbsolute(out) ? out : join(base, out), RULES_FILES[language])
    return {
      language,
      file: relative(process.cwd(), abs) || abs,
      paths: config?.rules?.paths?.[language],
      required: config?.rules !== undefined
    }
  })
}

/** 写しの、あるべき中身 */
function rulesTextOf(target: RulesTarget, io: Io): string {
  return rulesCopy((io.rulesSource ?? packageRules)(target.language), target.paths)
}

/** 規約の写しを見る。無い、違う、は、落とす（書き換えない） */
function checkRules(target: RulesTarget, io: Io): boolean {
  const expected = rulesTextOf(target, io)
  if (!existsSync(target.file)) {
    io.stderr(`誤り: ${target.file}: 規約の写しが無い\n`)
    io.stderr(`直し方: robustive rules sync を流す\n`)
    return false
  }
  if (readFileSync(target.file, "utf8") !== expected) {
    io.stderr(`誤り: ${target.file}: 規約の写しが、今の規約の文と違う\n`)
    io.stderr(`直し方: robustive rules sync を流す\n`)
    return false
  }
  io.stdout(`合っている: ${target.file}\n`)
  return true
}

/** 規約を写す。中身が同じなら、書かない */
function syncRules(target: RulesTarget, io: Io): number {
  const expected = rulesTextOf(target, io)
  if (existsSync(target.file) && readFileSync(target.file, "utf8") === expected) {
    io.stdout(`変わっていない: ${target.file}\n`)
    return 0
  }
  try {
    mkdirSync(dirname(target.file), { recursive: true })
    writeFileSync(target.file, expected, "utf8")
  } catch (e) {
    io.stderr(`誤り: ${target.file}: 書けない（${errorCode(e)}）\n`)
    return 1
  }
  io.stdout(`作った: ${target.file}\n`)
  return 0
}

/** `robustive rules sync|check [--config <ファイル>]`（SPEC 8.3 節）。ほかの引数は、使い方の誤り（2） */
function runRules(args: readonly string[], io: Io): number {
  if (args.includes("-h") || args.includes("--help")) {
    io.stdout(USAGE)
    return 0
  }
  const [sub, ...rest] = args
  let targets: RulesTarget[]
  try {
    if (sub !== "sync" && sub !== "check") {
      throw new UsageError(
        sub === undefined ? "rules の後に、sync か check が無い" : `知らない rules の命令: ${sub}`
      )
    }
    const found = findConfig(rest, io)
    const other = found.rest[0]
    if (other === "--env" || other?.startsWith("--env=") === true) {
      throw new UsageError("rules は、environment を見ないので、--env は渡せない")
    }
    if (other !== undefined)
      throw new UsageError(`知らない引数: ${other}（rules は --config だけ）`)
    targets = rulesTargetsOf(
      found.configPath,
      found.configPath === null ? null : loadConfig(found.configPath),
      io
    )
  } catch (e) {
    if (e instanceof UsageError || e instanceof ConfigError) {
      io.stderr(`誤り: ${e.message}\n\n${USAGE}`)
      return 2
    }
    throw e
  }
  // 言語ごとに、写す（見る）。全部を流してから、符号を決める
  let code = 0
  for (const target of targets) {
    const one = sub === "sync" ? syncRules(target, io) : checkRules(target, io) ? 0 : 1
    code = Math.max(code, one)
  }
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
      throw new UsageError("--config に、値が無い")
    }
    if (configArg !== null) throw new UsageError("--config が 2 つある")
    configArg = value
  }
  let configPath: string | null = configArg
  if (configArg !== null) {
    if (!existsSync(configArg))
      throw new UsageError(`--config の設定のファイルが無い: ${configArg}`)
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
}

/** 引数と設定から決めた、流すもの */
interface ParsedOptions {
  /** environment の無いときの、流す組（environment のあるときは、空） */
  readonly runs: readonly GenerateOptions[]
  readonly rules: readonly RulesTarget[]
  readonly named: boolean
  readonly java: JavaSetting | null
  /** 登録の表（SPEC 8.8 節。check が、ファイルがあれば見る）。設定が無いか、usecases がフォルダでなければ null */
  readonly registry: RegistrySetting | null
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
      throw new UsageError("--env に、値が無い")
    }
    if (env !== null) throw new UsageError("--env が 2 つある")
    env = value
  }
  return { env, rest }
}

/**
 * 引数から、流す組と、規約の写し先を作る。設定のファイルがあれば、それから作る（SPEC 8.2 節）。
 * 無ければ、今までどおり、引数だけから 1 組。設定に environments があれば、environment ごとに組を作る（SPEC 8.2.1 節）
 */
function optionsOf(args: readonly string[], io: Io): ParsedOptions {
  const taken = takeEnv(args)
  const { configPath, rest } = findConfig(taken.rest, io)
  if (configPath === null) {
    if (taken.env !== null) {
      throw new UsageError(
        "--env は、設定のファイルの environments と一緒に使う（設定のファイルが無い）"
      )
    }
    // 引数だけで流すときは、Scenes のファイルを必ず渡すので、名指し（SPEC 8.5 節）
    return {
      runs: [parseGenerateArgs(rest)],
      rules: rulesTargetsOf(null, null, io),
      named: true,
      java: null,
      registry: null,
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
          `設定のファイル（${configPath}）があるときは、${name} を渡せない（設定に書く）`
        )
      }
      throw new UsageError(`知らない引数: ${arg}`)
    }
    given.push(arg)
  }
  const config = loadConfig(configPath)
  const java = javaSettingOf(configPath, config)
  const environments = config.environments
  if (environments === undefined) {
    if (taken.env !== null) {
      throw new UsageError(`${configPath} に environments が無いので、--env は渡せない`)
    }
    return {
      runs: configRuns(configPath, config, given, relayout, java),
      rules: rulesTargetsOf(configPath, config, io),
      named: given.length > 0,
      java,
      registry: registrySettingOf(configPath, config),
      environments: null
    }
  }
  const names = Object.keys(environments)
  if (taken.env !== null && !names.includes(taken.env)) {
    throw new UsageError(
      `--env の ${taken.env} は、${configPath} の environments に無い（${names.join("、")}）`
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
  const runs = all.filter((e) => (taken.env === null || e.name === taken.env) && e.runs.length > 0)
  if (runs.length === 0) {
    throw new UsageError(
      taken.env === null
        ? "渡した Scenes のファイルのユースケースは、どの environment でも、exclude で外してある"
        : `渡した Scenes のファイルのユースケースは、environment ${taken.env} の exclude で外してある`
    )
  }
  const base = relative(process.cwd(), dirname(resolve(configPath)))
  return {
    runs: [],
    rules: rulesTargetsOf(configPath, config, io),
    named: given.length > 0,
    java,
    registry: registrySettingOf(configPath, config),
    environments: {
      out: isAbsolute(config.out) ? config.out : join(base, config.out),
      names,
      runs
    }
  }
}

/** 設定から、流す組を作る。道は、設定のファイルのあるフォルダから見たものを、流したフォルダから見たものに直す */
function configRuns(
  configPath: string,
  config: RobustiveConfig,
  given: readonly string[],
  relayout: boolean,
  java: JavaSetting | null,
  env: (RobustiveEnvironment & { readonly name: string }) | null = null
): GenerateOptions[] {
  const base = relative(process.cwd(), dirname(resolve(configPath)))
  const pathOf = (p: string): string => (isAbsolute(p) ? p : join(base, p))
  // environment の source と entries は、頭のものに足す。views、trigger、navigate は、あれば代わりに使う（SPEC 8.2.1 節）
  const sources = [...(config.source ?? []), ...(env?.source ?? [])].map(pathOf)
  const trigger = env?.trigger ?? config.trigger
  const navigate = env?.navigate ?? config.navigate
  const views = env?.views ?? config.views
  if (
    sources.length === 0 &&
    (trigger !== undefined || navigate !== undefined || views !== undefined)
  ) {
    throw new UsageError(
      `${configPath}: ${env === null ? "" : `environments.${env.name}: `}trigger、navigate、views は、source と一緒に使う`
    )
  }
  const usecases =
    typeof config.usecases === "string" ? pathOf(config.usecases) : config.usecases.map(pathOf)
  // environment の根は <out>/<名前>（その下は、environment の無いときと同じ形）
  const out = env === null ? pathOf(config.out) : join(pathOf(config.out), env.name)
  let groups = configGroups(usecases, out)
  const all = new Set(groups.flatMap((g) => g.files.map((f) => resolve(f))))
  // この environment が使わないユースケースを外す（定義に無い名前、全部を外すことは、誤り）
  if (env?.exclude !== undefined) {
    groups = excludedGroups(groups, env.exclude, `${configPath}: environments.${env.name}`)
  }
  // 外したユースケース（絞る前と、絞ったあとの差）。Scenes のファイルを渡して、さらに絞ったものは、含めない
  const kept = new Set(groups.flatMap((g) => g.files.map((f) => resolve(f))))
  const javaExcluded = [...all].filter((f) => !kept.has(f)).map(usecaseNameOf)
  // Scenes のファイルを渡せば、そのユースケースだけ（設定の usecases に無いファイルは、誤り）
  if (given.length > 0) {
    for (const f of given) {
      if (!all.has(resolve(f))) throw new UsageError(`${f} は、設定の usecases に無い`)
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
    domain: domainOf(g)
  }))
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
    const line = `警告: ${file}: ${usecase.typeName}: ${e}\n`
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
    const line = `警告: ${file}: ${e}\n`
    if (reported.authorizations.has(line)) continue
    reported.authorizations.add(line)
    io.stderr(line)
  }
  for (const w of authorizationWarnings(usecase)) {
    const line = `警告: ${file}: ${w}\n`
    if (reported.unreadableAuthorizations.has(line)) continue
    reported.unreadableAuthorizations.add(line)
    io.stderr(line)
  }
  // static authorizations のある定義の @actor（SPEC 4.12.1 節）。シーンの順。check は、落とさない
  for (const w of actorAnnotationWarnings(usecase)) {
    const line = `警告: ${file}: ${usecase.typeName}: ${w}\n`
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
    const line = `警告: ${file}: ${usecase.typeName}: ${e}\n`
    if (reported.unstartable.has(line)) continue
    reported.unstartable.add(line)
    io.stderr(line)
  }
  // 呼び出す所も無いものは、警告にとどめる（check は、落とさない。誤りの数にも入れない）
  for (const w of unstartableWarnings(usecase, facts)) {
    const line = `警告: ${file}: ${usecase.typeName}: ${w}\n`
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
    const line = `警告: ${file}: ${usecase.typeName}: ${e}\n`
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
  let failed = false
  for (const file of options.files) {
    let result
    try {
      result = readScenesFile(file, options.subjects)
    } catch (e) {
      io.stderr(`誤り: ${file}: 読めない（${errorCode(e)}）\n`)
      failed = true
      continue
    }
    for (const w of result.warnings) io.stderr(`警告: ${file}: ${w}\n`)
    if (result.usecases.length === 0) {
      io.stderr(
        `誤り: ${file}: ${result.typeForms.length > 0 ? typeFormProblem(result.typeForms) : NO_DEFINITION_PROBLEM}\n`
      )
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
      reportDefinitionErrors(file, usecase, reported, io)
      reportAuthorizationErrors(file, usecase, reported, io)
      reportArchitectureErrors(file, usecase, options.architecture, reported, io)
    }
  }

  // 一覧に無い主語は、主語ごとに 1 度、初めて出た所を添えて言う（SPEC 4.10 節。図は、今までどおりに読む）
  for (const { subject, usecase, scene } of unlistedSubjects(all.map((u) => u.usecase))) {
    const file = all.find((u) => u.usecase === usecase)?.file ?? ""
    io.stderr(
      `警告: ${file}: ${usecase.typeName}: ${scene.course}/${scene.key}: 主語「${subject}」が、一覧に無い。設定の subjects に足す\n`
    )
  }

  // goals のシーンの主語が、アクターなら、シーンごとに言う（SPEC 4.10 節。図は、今までどおり。check は、落とさない）。
  // 直す先は、設定の architecture に合わせる（standalone なら システムは。client-server と、引数だけの流し方は、今の文）
  const goalFix =
    options.architecture === "standalone"
      ? "システムは に直す"
      : "バックエンドは／フロントエンドは に直す"
  for (const { subject, usecase, scene } of goalActorScenes(all.map((u) => u.usecase))) {
    const file = all.find((u) => u.usecase === usecase)?.file ?? ""
    io.stderr(
      `警告: ${file}: ${usecase.typeName}: ${scene.course}/${scene.key}: goals のシーンの主語が、アクター（${subject}）。${goalFix}\n`
    )
  }

  // `--project`: 型の検査器（無ければ、たどらない）
  let project: Project | null = null
  if (options.project !== null) {
    try {
      const loaded = loadProject(options.project)
      for (const w of loaded.warnings) io.stderr(`警告: ${w}\n`)
      project = loaded.project
    } catch (e) {
      io.stderr(`誤り: ${options.project}: 読めない（${errorCode(e)}）\n`)
      failed = true
    }
  }

  // `--source`: コードから読む
  let sourceFiles: string[] = []
  try {
    sourceFiles = collectSourceFiles(options.sources)
  } catch (e) {
    io.stderr(`誤り: --source: 読めない（${errorCode(e)}）\n`)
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
  for (const w of tsRead?.warnings ?? []) io.stderr(`警告: ${w}\n`)

  // バックエンドが Java なら、Java の振る舞いからも、つながりを読み、TypeScript の線と足し合わせる（SPEC 4.11 節）
  let read = tsRead
  if (options.javaMain !== null) {
    let java: JavaBehaviorResult
    try {
      java = readJavaCode(options.javaMain, usecases, options.javaExcluded)
    } catch (e) {
      io.stderr(`誤り: ${options.javaMain}: 読めない（${errorCode(e)}）\n`)
      return null
    }
    for (const w of java.warnings) io.stderr(`警告: ${w}\n`)
    read = withJava(tsRead, java, usecases)
  }

  // `--entry`: 画面の外の入口（SPEC 4.4.1 節）
  let entries: ReturnType<typeof readEntries> | null = null
  if (options.entries.length > 0) {
    try {
      entries = readEntries(options.entries, usecases)
    } catch (e) {
      io.stderr(`誤り: --entry: 読めない（${errorCode(e)}）\n`)
      return null
    }
    for (const w of entries.warnings) io.stderr(`警告: ${w}\n`)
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
      for (const w of r.warnings) io.stderr(`警告: ${w}\n`)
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
  for (const item of items) reportUnstartable(item.file, item.usecase, item.facts, reported, io)
  return { items, code, sourceFiles }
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
  ["uncalled", "呼び出し箇所の無い操作"],
  ["unreached", "入る線の無いシーン"]
]

/**
 * 赤くしたものの一覧（SPEC 5.2 節）。全部の図を作った（見た）あとに、種類ごとに、数と 1 つ 1 行で出す。
 * 順は、入力のユースケースの順、シーンの並びの順。1 つも無ければ、何も出さない
 */
function printRedList(entries: readonly RedEntry[], io: Io): void {
  for (const [kind, heading] of RED_HEADINGS) {
    const list = entries.filter((e) => e.red.kind === kind)
    if (list.length === 0) continue
    io.stderr(`${heading}（${list.length}）:\n`)
    for (const { usecase, red } of list) {
      io.stderr(`  ${usecase}: ${red.scene} — ${red.files.join("、")}\n`)
    }
  }
}

const UNREAD_REASONS: Readonly<Record<UnreadReason, (usecase: string) => string>> = {
  "no-table": (usecase) => `このファイルに、${usecase} の処理の表が無い`,
  unreached: () => "処理の表はあるが、どの処理からも、たどれない関数の中",
  "unreadable-key": () =>
    "鍵が読めない処理の中（鍵を、keys の別名でなく、文字で直に書いている、など）",
  // Java の振る舞い（SPEC 4.11 節）
  "no-usecase-name": (usecase) =>
    `ユースケースとコースの名前を付けずに、シーンを作っている（new ${javaUsecaseClassName(usecase)}.<コース>.<シーン>(…) と書いていない）`,
  "outside-behavior": (usecase) =>
    `振る舞いのクラス（${javaUsecaseClassName(usecase)}Behavior）の外`,
  "field-lambda": () => "振る舞いのクラスの、フィールド（ラムダなど）の中",
  "unreached-method": () =>
    "振る舞いのクラスの中だが、どのシーンのメソッドからも、たどれないメソッドの中"
}

/** 目次と check で言う、読めなかった式の理由（短い形） */
const UNREAD_SHORT: Readonly<Record<UnreadReason, string>> = {
  "no-table": "処理の表が無い",
  unreached: "どの処理からも、たどれない関数の中",
  "unreadable-key": "鍵が読めない処理の中",
  "no-usecase-name": "ユースケースとコースの名前が無い",
  "outside-behavior": "振る舞いのクラスの外",
  "field-lambda": "フィールドの中",
  "unreached-method": "どのシーンのメソッドからも、たどれないメソッドの中"
}

/** 読めなかった式の、直し方 */
function unreadFixOf(u: UnreadSceneCall): string {
  const name = javaUsecaseClassName(u.usecase)
  switch (u.reason) {
    case "no-usecase-name":
      return `new ${name}.${javaCourseTypeName(u.course)}.${u.scene}(…) と、ユースケースとコースの名前を付けて作る`
    case "outside-behavior":
    case "field-lambda":
    case "unreached-method":
      return `${name}Behavior の、欄（scenes など）のシーンのメソッドの中か、そこから呼ぶ、${name}Behavior のメソッドの中に移す`
    default:
      return `${u.usecase} の振る舞いの処理（鍵のある処理）の中に移す`
  }
}

/**
 * 目次に書く、読めなかった式（SPEC 5.3 節、8.4 節）。行の番号は入れない。ファイルの道は、目次のフォルダ（out）から見た
 * 相対の道（区切りは `/`）。流したフォルダや、機械に寄らない
 */
function unreadWarningsOf(read: LoadResult, out: string): TocWarning[] {
  return (read.code?.unread ?? []).map((u) => {
    const file = relative(resolve(out), resolve(u.file)).split(sep).join("/")
    return {
      usecase: u.usecase,
      text: `${u.course}/${u.scene} — ${file}（${UNREAD_SHORT[u.reason]}）`
    }
  })
}

/**
 * 端末に出す違いの行の、読めなかった式の文（docs/specifications/check.md の 7 節）。目次の文（ファイルの道は、目次の
 * フォルダ out から見た道）の道だけを、流したフォルダから見た相対の道（区切りは `/`）に変える。形が読めなければ、そのまま
 */
function terminalWarningOf(out: string): (warning: string) => string {
  return (warning) => {
    const reason = Object.values(UNREAD_SHORT).find((r) => warning.endsWith(`（${r}）`))
    const at = warning.indexOf(" — ")
    if (reason === undefined || at < 0) return warning
    const end = warning.length - reason.length - 2
    if (end <= at + 3) return warning
    const file = warning.slice(at + 3, end)
    const shown = relative(process.cwd(), resolve(out, file)).split(sep).join("/")
    return `${warning.slice(0, at + 3)}${shown}${warning.slice(end)}`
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
    io.stderr(`読めなかった、シーンを作る式（${unread.length}）:\n`)
    for (const u of unread) {
      io.stderr(
        `  ${u.file}:${u.line}: ${u.usecase}: ${u.course}/${u.scene} — ${UNREAD_REASONS[u.reason](u.usecase)}\n`
      )
      io.stderr(`    直し方: ${unreadFixOf(u)}\n`)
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
    io.stderr(`警告: ${path}: 目次の印の無い ${TOC_FILE} があるので、目次を書かない\n`)
    return
  }
  const text = tocOf(out, previous, changed, warnings)
  // 中身が同じなら、書かない（書いたファイルだけを、作った: と言う）。印の違い（古い印）だけなら、書かない
  if (previous !== null && text === withCurrentMark(previous)) return
  writeFileSync(path, text, "utf8")
  io.stdout(`作った: ${path}\n`)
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
    io.stderr(`知らせ: ${path}: 目次が無い（robustive update で作る）\n`)
    return true
  }
  const text = readFileSync(path, "utf8")
  if (!isToc(text)) {
    io.stderr(`警告: ${path}: 目次の印の無い ${TOC_FILE} なので、目次を見ない\n`)
    return false
  }
  // 図の行の、作成、ブランチ、コミットは、比べない（その欄の無い古い目次は、違うとする）。古い印は、新しい印と見なす
  if (withoutStamps(withCurrentMark(text)) !== withoutStamps(tocOf(out, text))) {
    io.stderr(`知らせ: ${path}: 目次が、今の図と違う（robustive update で作り直す）\n`)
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
    io.stderr(`警告: ${path}: 目次の印の無い ${TOC_FILE} があるので、全体の目次を書かない\n`)
    return
  }
  const text = rootTocOf(root)
  if (existsSync(path) && withCurrentMark(readFileSync(path, "utf8")) === text) return
  writeFileSync(path, text, "utf8")
  io.stdout(`作った: ${path}\n`)
}

/**
 * 全体の目次を見る（SPEC 5.4 節、8.4 節）。無い、違う、は、1 行で知らせる（落とさない）。印の無い README.md は、警告だけ。
 * 無いか、違えば true を返す（checkToc と同じ）
 */
function checkRootToc(root: string, io: Io): boolean {
  const path = join(root, TOC_FILE)
  if (!existsSync(path)) {
    io.stderr(`知らせ: ${path}: 全体の目次が無い（robustive update で作る）\n`)
    return true
  }
  const text = readFileSync(path, "utf8")
  if (!isToc(text)) {
    io.stderr(`警告: ${path}: 目次の印の無い ${TOC_FILE} なので、全体の目次を見ない\n`)
    return false
  }
  if (withCurrentMark(text) !== rootTocOf(root)) {
    io.stderr(`知らせ: ${path}: 全体の目次が、今の図と違う（robustive update で作り直す）\n`)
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
    io.stderr(`警告: ${path}: 目次の印の無い ${TOC_FILE} があるので、まとめの目次を書かない\n`)
    return
  }
  const text = buildEnvironmentsToc(names)
  if (previous !== null && withCurrentMark(previous) === text) return
  mkdirSync(out, { recursive: true })
  writeFileSync(path, text, "utf8")
  io.stdout(`作った: ${path}\n`)
}

/**
 * まとめの目次を見る（SPEC 8.2.1 節）。無い、違う、は、1 行で知らせる（落とさない）。印の無い README.md は、警告だけ。
 * 無いか、違えば true を返す（check --strict が落とす）
 */
function checkEnvironmentsToc(out: string, names: readonly string[], io: Io): boolean {
  const path = join(out, TOC_FILE)
  if (!existsSync(path)) {
    io.stderr(`知らせ: ${path}: まとめの目次が無い（robustive update で作る）\n`)
    return true
  }
  const text = readFileSync(path, "utf8")
  if (!isToc(text)) {
    io.stderr(`警告: ${path}: 目次の印の無い ${TOC_FILE} なので、まとめの目次を見ない\n`)
    return false
  }
  if (withCurrentMark(text) !== buildEnvironmentsToc(names)) {
    io.stderr(
      `知らせ: ${path}: まとめの目次が、設定の environments と違う（robustive update で作り直す）\n`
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
        ? `知らせ: ${path}: 図の始まりが違うので、位置を引き継がずに置き直した\n`
        : `知らせ: ${path}: 図の形の版が違う（か、データが読めない）ので、位置を引き継がずに置き直した\n`
    )
    return undefined
  })
  // 定義の @next の誤りは、定義を読んだときに言ってある（load）
  const said = new Set(definitionErrors(usecase))
  for (const w of result.warnings) {
    if (!said.has(w)) io.stderr(`警告: ${file}: ${usecase.typeName}: ${w}\n`)
  }
  for (const f of result.files) {
    const path = join(options.out, f.fileName)
    if (renamedFile !== null && f.fileName === renamedFile.fileName) {
      io.stderr(`名前の変更と見た: ${join(options.out, renamedFile.from)} → ${path}\n`)
    }
    for (const [from, to] of f.renames) io.stderr(`名前の変更と見た: ${path}: ${from} → ${to}\n`)
    for (const w of f.warnings) io.stderr(`警告: ${file}: ${usecase.typeName}: ${w}\n`)
    if (!inherited.has(f.fileName)) continue
    const read = readDiagramFile(f.svg)
    if (!read.ok) continue
    const { diagram, layout } = read.model
    const tryMove = moveTrier(read.model, options.maxWidth)
    for (const w of diagramWarnings(diagram, layout, 0, tryMove)) {
      if (w.kind !== "far" && w.kind !== "empty-rows") continue
      io.stderr(`警告: ${path}: ${warningLine(w, path)}\n`)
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
    if (announce) io.stdout(`作った: ${path}\n`)
  }
  for (const f of removedFiles(b, skip)) {
    const path = join(out, f)
    unlinkSync(path)
    if (announce) io.stdout(`消した: ${path}\n`)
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
          `誤り: ${item.file}: ${item.usecase.name} の図は、もうある（${join(options.out, files[0] ?? "")}）。作り直すのは、robustive update を使う\n`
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
    const nowWarnings = unreadWarningsOf(read, options.out)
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
    const nowWarnings = unreadWarningsOf(read, options.out)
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
      terminalWarningOf(options.out)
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
          io.stderr(`誤り: ${path}: 作り直した図に、重なりが残るので、書かなかった: ${e}\n`)
        }
        io.stderr(
          `直し方: --relayout を付けて置き直す（人が直した位置は消える）か、robustive move で記号を動かしてから、robustive update を流し直す\n`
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
    io.stderr(`誤り: regressed のシナリオは、書き換えなかった: ${stopped.join("、")}\n`)
    io.stderr(`直し方: 実装を直す。分かっていて通すなら、--accept-regressed を付けて流す\n`)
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
interface CheckPart {
  /** 1 にするもの（重なり、読めない図のファイル）があったか。regressed は、reports から呼ぶ側が見る */
  readonly failed: boolean
  /** 比べの文の、ユースケースごとの結果 */
  readonly reports: readonly ComparisonReport[]
  /** まだ書いていない印の数（--strict が落とす） */
  readonly pending: number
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
  nextScenes: Map<string, NextScenesAccumulator>
): CheckPart | null {
  const read = load(options, io, reported)
  if (read === null) return null
  const { out, maxWidth } = options
  let failed = false
  const red: RedEntry[] = []
  // 警告の基準は、目次（SPEC 5.3 節）。目次が無い、印が無いときは、基準の警告は無い
  const baseWarnings = baselineWarningsOf(out)
  const nowWarnings = unreadWarningsOf(read, out)

  const inputs: BaselineInput[] = []
  const ownFiles = new Set<string>()
  for (const { usecase, facts } of read.items) {
    const files = diagramFilesOf(out, usecase)
    for (const f of files) ownFiles.add(f)
    // 基準の図（読めないものは、落とす）
    const { baseline, unreadable } = readBaseline(out, files)
    for (const { path, data } of unreadable) {
      failed = true
      io.stderr(
        data === null
          ? `誤り: ${path}: 図のデータ（<metadata id="robustive-d">）が読めない\n`
          : `誤り: ${path}: 図の形の版（${data.format}）が、今の版（${FORMAT_VERSION}）と違う\n`
      )
      io.stderr(`直し方: robustive update を、同じ引数で流す\n`)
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
      for (const w of r.warnings) io.stderr(`警告: ${path}: ${warningLine(w, path)}\n`)
      if (r.errors.length > 0) {
        failed = true
        for (const e of r.errors) io.stderr(`誤り: ${path}: ${e}\n`)
        io.stderr(
          `直し方: robustive update を、同じ引数で流す（線の文字の置き場が無ければ、間をあける）。それでも重なりが残れば、--relayout を付けて置き直すか、robustive move で記号を動かす\n`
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

  const compared = compareBaseline(inputs, terminalWarningOf(out))
  // まだ書いていない印（SPEC 8.4 節）。ドメインは、定義のファイルのあるフォルダの名前。ラベルは変えない
  // バックエンドが Java なら、Java の手で書く層の印も、同じ一覧に入れる（SPEC 8.7 節）
  const pending = pendingMarks(
    [
      ...readNotImplementedMarks(read.sourceFiles),
      ...(options.javaMain === null ? [] : readJavaMarks(options.javaMain))
    ],
    read.items.map((i) => ({ domain: basename(dirname(i.file)), usecase: i.usecase }))
  )
  const pendingOf = pendingLines(pending)
  // 次のシーンの食い違い（SPEC 4.7 節）の材料を足す。言うのは、全部の組と environment を見たあと（runDiagrams）
  for (const { file, usecase, facts } of read.items) {
    const key = `${usecase.name}\0${file}`
    const acc = nextScenes.get(key) ?? { usecase, facts: [], pending: new Set(), unread: false }
    acc.facts.push(facts)
    for (const m of pending)
      if (m.usecase === usecase.name) acc.pending.add(`${m.course}/${m.scene}`)
    if ((read.code?.unread ?? []).some((u) => u.usecase === usecase.name)) acc.unread = true
    nextScenes.set(key, acc)
  }
  return {
    failed,
    reports: compared.map((comparison) => ({
      domain: options.domain,
      comparison,
      pending: pendingOf.get(comparison.usecase) ?? []
    })),
    pending: pending.length,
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

/** 雛形の置き場の既定（SPEC 8.6 節。prototype-boilerplate の作り） */
const CODE_DEFAULTS = {
  behaviors: "src/implementation/shared/behaviors",
  backendChoreographies: "src/implementation/backend/choreographies",
  frontendChoreographies: "src/implementation/frontend-shared/choreographies",
  testsBackend: "src/implementation/test/backend",
  testsFrontend: "src/implementation/test/frontend-shared",
  testsBehavior: "src/implementation/test/behavior",
  scenarioSupport: "src/implementation/test/support/scenario.ts"
} as const

/** 雛形を作る、1 つのユースケースと、5 つのファイルの道（流したフォルダから見たもの） */
interface ScaffoldItem {
  readonly target: ScaffoldTarget
  readonly paths: Readonly<Record<ScaffoldKind, string>>
}

/** 設定の code.tests で、作らないと選んだ試験の骨組み（`false` を書いた側） */
function skippedTestKinds(config: RobustiveConfig): ReadonlySet<ScaffoldKind> {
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
  config: RobustiveConfig,
  pathOf: (p: string) => string
): (domain: string, usecase: string) => Record<ScaffoldKind, string> {
  const code = config.code ?? {}
  const behaviors = pathOf(code.behaviors ?? CODE_DEFAULTS.behaviors)
  const backend = pathOf(code.backendChoreographies ?? CODE_DEFAULTS.backendChoreographies)
  const frontend = pathOf(code.frontendChoreographies ?? CODE_DEFAULTS.frontendChoreographies)
  const tests = code.tests
  return (domain, usecase) => ({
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

/** 振る舞いの試験の支えのファイル（SPEC 8.9 節。`"beside"` のときは既定。道は、流したフォルダから見たもの） */
function scenarioSupportOf(config: RobustiveConfig, pathOf: (p: string) => string): string {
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
  let config: RobustiveConfig
  let pathsOf: (domain: string, usecase: string) => Record<ScaffoldKind, string>
  let named: boolean
  let java: JavaSetting | null
  let allFiles: { file: string; domain: string | null }[]
  let registry: RegistrySetting | null
  let support: string
  /** 設定の入口（頭と、全部の environment。だれも始められないシーンを言うのに使う。SPEC 4.12.1 節） */
  let entrySpecs: EntrySpec[]
  try {
    const { configPath, rest } = findConfig(args, io)
    if (configPath === null) {
      throw new UsageError(
        `scaffold は、設定のファイル（${CONFIG_FILE}）が要る（流したフォルダに置くか、--config で渡す）`
      )
    }
    const given: string[] = []
    for (const arg of rest) {
      if (arg === "--env" || arg.startsWith("--env=")) {
        throw new UsageError("scaffold は、environment を見ないので、--env は渡せない")
      }
      if (arg.startsWith("-")) {
        throw new UsageError(
          `知らない引数: ${arg}（scaffold は、Scenes のファイルと --config だけ）`
        )
      }
      given.push(arg)
    }
    named = given.length > 0
    config = loadConfig(configPath)
    java = javaSettingOf(configPath, config)
    registry = registrySettingOf(configPath, config)
    const conflict = registry === null ? null : registryConflictOf(registry)
    if (conflict !== null) throw new UsageError(conflict)
    const base = relative(process.cwd(), dirname(resolve(configPath)))
    const pathOf = (p: string): string => (isAbsolute(p) ? p : join(base, p))
    pathsOf = scaffoldPathsOf(config, pathOf)
    support = scenarioSupportOf(config, pathOf)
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
    allFiles = files
    if (named) {
      const all = new Map(files.map((f) => [resolve(f.file), f]))
      const picked: { file: string; domain: string | null }[] = []
      for (const f of given) {
        const found = all.get(resolve(f))
        if (found === undefined) throw new UsageError(`${f} は、設定の usecases に無い`)
        if (found.domain === null) {
          throw new UsageError(
            `${f} は、ドメインが無い（usecases のフォルダの直下のフォルダに無い）。scaffold は、ドメインのあるユースケースだけ`
          )
        }
        if (!picked.includes(found)) picked.push(found)
      }
      files = files.filter((f) => picked.includes(f))
    }
  } catch (e) {
    if (e instanceof UsageError || e instanceof ConfigError) {
      io.stderr(`誤り: ${e.message}\n\n${USAGE}`)
      return 2
    }
    throw e
  }

  let code = 0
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
  // 登録の表は、名指ししても、ドメインのある全部のユースケースで作る（SPEC 8.8 節）。定義は、1 度だけ読む
  const definitions: RegistryDefinition[] = []
  for (const entry of allFiles) {
    const { file, domain } = entry
    const target = files.includes(entry)
    if (domain === null) {
      if (target) {
        io.stdout(
          `飛ばした: ${file}: ドメインが無い（usecases のフォルダの直下のフォルダに無い）\n`
        )
      }
      continue
    }
    let result
    try {
      result = readScenesFile(file, subjects)
    } catch (e) {
      io.stderr(`誤り: ${file}: 読めない（${errorCode(e)}）\n`)
      code = 1
      continue
    }
    if (target) for (const w of result.warnings) io.stderr(`警告: ${file}: ${w}\n`)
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
        `誤り: ${file}: ${result.typeForms.length > 0 ? typeFormProblem(result.typeForms) : NO_DEFINITION_PROBLEM}\n`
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
      items.push({ target: { domain, usecase, module }, paths: pathsOf(domain, usecase.name) })
    }
  }

  // バックエンドが Java なら、TypeScript の側は、behavior、フロントの choreography、フロントの試験だけ（SPEC 8.7 節）。
  // バックエンドが TypeScript なら、試験の骨組みは、振る舞いの試験（SPEC 8.9 節）。前の it.todo の骨組みは、作らない
  // 設定の code.tests で false を書いた側の試験の骨組みは、作らない（行も、数も、もうあるファイルも見ない）
  const skipped = skippedTestKinds(config)
  const kinds = (
    java === null
      ? SCAFFOLD_KINDS.filter((k) => k !== "backendTest" && k !== "frontendTest")
      : SCAFFOLD_KINDS.filter(
          (k) => k !== "backendChoreography" && k !== "backendTest" && k !== "behaviorSpec"
        )
  ).filter((k) => !skipped.has(k))
  const results: ScaffoldUsecaseResult[] = []
  for (const { target, paths } of items) {
    const fileResults: ScaffoldFileResult[] = []
    // フロントが関わらないユースケースは、フロントの試験の骨組みを作らない。もうあるフロントの choreography は、
    // 「もうある」と言うだけ（足りないガワも、鍵が読めないことも、言わない。SPEC 8.6 節）
    const frontendLess = isFrontendLess(target.usecase)
    for (const kind of kinds) {
      if (frontendLess && kind === "frontendTest") continue
      const path = paths[kind]
      if (kind === "behaviorSpec" && existsSync(path)) {
        // もうある骨組みは、書き換えない。図と同じ読みで道筋を数え、試験の無い道筋を言う（behavior-spec.md の 4 節）
        let found: ReturnType<typeof missingPaths>
        try {
          found = untestedPaths(target, paths.behavior, path)
        } catch (e) {
          io.stderr(`誤り: ${path}: 読めない（${errorCode(e)}）\n`)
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
        io.stderr(`誤り: ${path}: 書けない（${errorCode(e)}）\n`)
        code = 1
        continue
      }
      fileResults.push({ kind, path, state: "created" })
    }
    results.push({ target, files: fileResults })
  }
  const style = scaffoldStyleOf(io)
  // 振る舞いの試験の骨組みを作る（見る）のに、支えのファイルが無ければ、数の行の前に言う（behavior-spec.md の 2 節）
  const specs = kinds.includes("behaviorSpec") && items.length > 0
  const missingSupport = specs && !existsSync(support) ? support : null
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
}

/** 登録の表の置き場を、設定から決める。usecases がフォルダでなければ、表は作らない（null） */
function registrySettingOf(configPath: string, config: RobustiveConfig): RegistrySetting | null {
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
    subjects: subjectListOf(config.subjects)
  }
}

/**
 * フロントとバックエンドの choreography の表が、同じファイルになる設定か（registration-tables.md の 1 節）。なれば、誤りの文。
 * バックエンドが Java なら、バックエンドの表は作らないので、重ならない
 */
function registryConflictOf(setting: RegistrySetting): string | null {
  if (setting.backendChoreographies === null) return null
  const front = choreographiesTableOf(setting.frontendChoreographies)
  const back = choreographiesTableOf(setting.backendChoreographies)
  if (resolve(front) !== resolve(back)) return null
  return `フロントとバックエンドの choreography の表が、同じファイルになる（${front}）。code.frontendChoreographies と code.backendChoreographies を、別の親のフォルダに置く`
}

/** choreography の表のファイル（choreography のフォルダの親の、choreographies.generated.ts） */
const choreographiesTableOf = (folder: string): string =>
  join(dirname(folder), CHOREOGRAPHIES_TABLE_FILE)

/** 作り直した登録の表（文）と、表を作るときの誤り（標準エラーの行） */
interface BuiltRegistry {
  readonly files: readonly { readonly path: string; readonly text: string }[]
  readonly errors: readonly string[]
}

/** 定義と、今ある choreography のファイルから、生成の表を作る（registration-tables.md の 1〜4 節） */
function buildRegistry(
  setting: RegistrySetting,
  definitions: readonly RegistryDefinition[]
): BuiltRegistry {
  const errors: string[] = []
  const requirements: RequirementsEntry[] = []
  for (const def of definitions) {
    let classes: string[]
    try {
      classes = readScenarioClasses(def.file)
    } catch (e) {
      errors.push(`誤り: ${def.file}: 読めない（${errorCode(e)}）`)
      continue
    }
    if (classes.length !== 1) {
      errors.push(`誤り: ${def.file}: Scenario を継ぐクラスが 1 つでない`)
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
    fnOf: (usecase: UsecaseDef) => string
  ): ChoreographyEntry[] => {
    const entries: ChoreographyEntry[] = []
    for (const def of definitions) {
      for (const u of def.usecases) {
        const path = join(folder, def.domain, `${u.name}.choreography.ts`)
        if (!existsSync(path)) continue
        const fn = fnOf(u)
        let arity: number | null
        try {
          arity = readExportedArity(path, fn)
        } catch (e) {
          errors.push(`誤り: ${path}: 読めない（${errorCode(e)}）`)
          continue
        }
        if (arity === null || arity > 1) {
          errors.push(`誤り: ${path}: ${fn} が読めない（書き出した関数で、引数は 0 か 1）`)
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
      text: requirementsTableText(dedupeImports(requirements))
    },
    {
      path: choreographiesTableOf(setting.frontendChoreographies),
      text: frontendChoreographiesText(
        basename(setting.frontendChoreographies),
        choreographies(setting.frontendChoreographies, frontendChoreographyName)
      )
    }
  ]
  if (setting.backendChoreographies !== null) {
    files.push({
      path: choreographiesTableOf(setting.backendChoreographies),
      text: backendChoreographiesText(
        basename(setting.backendChoreographies),
        choreographies(setting.backendChoreographies, backendChoreographyName)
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
  for (const e of built.errors) io.stderr(`${e}\n`)
  if (built.errors.length > 0) code = 1
  const lines: RegistryLine[] = []
  const put = (path: string, text: string): "gen" | "rewrite" | "exists" | null => {
    const before = existsSync(path) ? readFileSync(path, "utf8") : null
    if (before === text) return "exists"
    try {
      mkdirSync(dirname(path), { recursive: true })
      writeFileSync(path, text, "utf8")
    } catch (e) {
      io.stderr(`誤り: ${path}: 書けない（${errorCode(e)}）\n`)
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
  for (const g of configGroups(setting.usecases, setting.usecases)) {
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
 * 見ない（SPEC 8.8 節）。書き換えない。全部が合っていれば true
 */
function checkRegistry(setting: RegistrySetting, io: Io): boolean {
  const tables = [
    join(setting.usecases, REQUIREMENTS_TABLE_FILE),
    choreographiesTableOf(setting.frontendChoreographies),
    ...(setting.backendChoreographies === null
      ? []
      : [choreographiesTableOf(setting.backendChoreographies)])
  ]
  // 生成の表が 1 つも無ければ、見ない（scaffold を使わないプロダクトを、落とさない）
  if (!tables.some((p) => existsSync(p))) return true
  let ok = true
  const built = buildRegistry(setting, registryDefinitionsOf(setting))
  for (const e of built.errors) io.stderr(`${e}\n`)
  if (built.errors.length > 0) ok = false
  for (const f of built.files) {
    if (!existsSync(f.path)) continue
    if (readFileSync(f.path, "utf8") !== f.text) {
      io.stderr(`誤り: ${f.path}: 登録の表が古い（robustive scaffold で作り直す）\n`)
      ok = false
    }
  }
  return ok
}

/** 中立の形と、Java の置き場の既定（SPEC 8.7 節。道は robustive-java-poc の作り。実行の仕組みのパッケージは robustive-java） */
const JAVA_DEFAULTS = {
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
   * ユースケースの一覧のファイルが、既定（道具が作る requirements.generated.ts。SPEC 8.8 節）のとき、その道（流したフォルダ
   * から見たもの）。設定の code.definitions.requirements を書いたときは null
   */
  readonly generatedRequirements: string | null
  /**
   * 設定に code.definitions.authorization（権限の表のファイル）が書いてあるか。もう読まない（だれが始められるかは、
   * Scenario のクラスの static authorizations。SPEC 8.7 節）。書いてあれば、1 行で知らせる
   */
  readonly ignoredAuthorization: boolean
}

/** 設定の code.backend が "java" なら、Java の設定を作る。ほかは null */
function javaSettingOf(configPath: string, config: RobustiveConfig): JavaSetting | null {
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
  return {
    generatedRequirements: definitions.requirements === undefined ? pathOf(generated) : null,
    ignoredAuthorization: definitions.authorization !== undefined,
    root,
    pathOf,
    read: {
      root,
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
      contractFile: java.contract ?? JAVA_DEFAULTS.contract,
      ...(java.actorType === undefined ? {} : { actorType: java.actorType })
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
      "警告: 設定の code.definitions.authorization（権限の表のファイル）は、もう読まない（だれが始められるかは、Scenario のクラスの static authorizations から読む。欄を消す）\n"
    )
  }
  let result
  try {
    result = readContract(java.read)
  } catch (e) {
    if (e instanceof ContractReadError) {
      io.stderr(`誤り: ${e.message}\n`)
      return null
    }
    throw e
  }
  if (!result.ok) {
    io.stderr(`誤り: Java に直せない型か、名前の問題がある（${result.violations.length} 件）:\n`)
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
        `誤り: ${java.pathOf(java.target.contractFile)}: 中立の形が、検証を通らない（道具の誤り）: ${e.message}\n`
      )
      return null
    }
    throw e
  }
  // 手書きの証拠の子（シーンに出ない証拠。生成物の permits につなぐ。SPEC 8.7.1 節）
  const handwritten = readHandwrittenModels(java.root, java.target.layout, java.target.basePackage)
  const written = writeJava(contract, java.target, nexts, handwritten)
  if (!written.ok) {
    io.stderr(`誤り: Java に書けない所がある（${written.problems.length} 件）:\n`)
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
      `誤り: 生成物と同じ名前の、手書きのファイルがある（同じ名前のクラスが 2 つになり、Java のコンパイルが落ちる。消さない。中身を確かめて、消す）:\n`
    )
    for (const path of report.shadowed) io.stderr(`  手書き: ${java.pathOf(path)}\n`)
  }
  if (report.extraSkeletons.length > 0) {
    io.stderr(`誤り: 定義に無いユースケースの骨組みが残っている（消さない。消すか、名前を直す）:\n`)
    for (const path of report.extraSkeletons) io.stderr(`  余り: ${java.pathOf(path)}\n`)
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
      `${scaffoldLabel("INFO", style)}: Java は、全部のユースケースで作る（中立の形は 1 つなので、名指ししたユースケースに絞らない）\n`
    )
  }
  const text = contractTextOf(java, io)
  if (text === null) return { code: 1, scaffolded: 0 }
  const contractPath = join(java.root, java.target.contractFile)
  const shown = java.pathOf(java.target.contractFile)
  const before = existsSync(contractPath) ? readFileSync(contractPath, "utf8") : null
  if (before === text) {
    io.stdout(`${scaffoldFileLine("exists", shown, style)}\n`)
  } else {
    try {
      mkdirSync(dirname(contractPath), { recursive: true })
      writeFileSync(contractPath, text, "utf8")
    } catch (e) {
      io.stderr(`誤り: ${shown}: 書けない（${errorCode(e)}）\n`)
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
      `${scaffoldLabel("INFO", style)}: 指示の型が決まらないので、R を作らない（${directive} が書き出す型が、1 つでない）\n`
    )
  }
  // 知らせのあるユースケースだけの木（入口がまだ無い）。無ければ、木は出さない
  const notices = contractNoticeLines(
    usecasesWithoutEntries(built.contract).map((label) => ({
      domain: label.slice(0, label.indexOf(".")),
      usecase: label.slice(label.indexOf(".") + 1)
    })),
    style
  )
  if (notices.length > 0) io.stdout(`\n${notices.join("\n")}\n`)
  let applied
  try {
    applied = applyJavaFiles(java.root, java.target.layout, java.target.basePackage, built.files)
  } catch (e) {
    io.stderr(`誤り: Java のファイルを書けない（${errorCode(e)}）\n`)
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
  const backend = formatJavaBackend(reports, applied.removed.map(java.pathOf), style)
  io.stdout(`\n# backend: Java\n\n${backend.join("\n")}\n`)
  return { code: reportStrayJava(java, applied, io) ? 1 : 0, scaffolded: applied.created.length }
}

/**
 * check の、Java の側（SPEC 8.7 節）: 中立の形と、道具が持つ層が、今の定義から作り直したものと同じか。無い骨組み、余りの
 * 骨組み、生成物と同じ名前の手書きのファイル。どれかがあれば、どこが違うかを言って false（書き換えない）
 */
function checkJava(java: JavaSetting, io: Io): boolean {
  // ユースケースの一覧が、道具が作る表で、まだ無い（registration-tables.md の 8 節）
  const generated = java.generatedRequirements
  if (generated !== null && !existsSync(generated)) {
    io.stderr(`誤り: ${generated}: ユースケースの表が無い（robustive scaffold で作る）\n`)
    return false
  }
  const text = contractTextOf(java, io)
  if (text === null) return false
  const built = javaFilesOf(java, text, io)
  if (built === null) return false
  let ok = true
  const contractPath = join(java.root, java.target.contractFile)
  const shown = java.pathOf(java.target.contractFile)
  if (!existsSync(contractPath)) {
    io.stderr(`誤り: ${shown}: 中立の形が無い\n`)
    ok = false
  } else {
    const committed = readFileSync(contractPath, "utf8")
    if (committed !== text) {
      io.stderr(`誤り: ${shown}: 中立の形が、今の定義と違う:\n`)
      for (const line of describeContractDifference(committed, text)) io.stderr(`  ${line}\n`)
      for (const line of describeDifference(committed, text)) io.stderr(`  ${line}\n`)
      ok = false
    }
  }
  const report = checkJavaFiles(java.root, java.target.layout, java.target.basePackage, built.files)
  if (report.outdated.length > 0 || report.stale.length > 0) {
    io.stderr(`誤り: Java の道具が持つ層が、今の定義と違う:\n`)
    for (const item of report.outdated) {
      io.stderr(`  違う: ${java.pathOf(item.path)}\n`)
      for (const line of item.detail) io.stderr(`    ${line}\n`)
    }
    for (const path of report.stale) io.stderr(`  道具が作らないファイル: ${java.pathOf(path)}\n`)
  }
  if (report.missingSkeletons.length > 0) {
    io.stderr(`誤り: 骨組みが無い:\n`)
    for (const path of report.missingSkeletons) io.stderr(`  無い: ${java.pathOf(path)}\n`)
  }
  const stray = reportStrayJava(java, report, io)
  if (
    !ok ||
    report.outdated.length > 0 ||
    report.stale.length > 0 ||
    report.missingSkeletons.length > 0
  ) {
    io.stderr(`直し方: robustive scaffold を流す\n`)
  }
  if (!ok || stray || !isClean(report)) return false
  io.stdout(`合っている: ${shown} と、Java の道具が持つ層と骨組み\n`)
  return true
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
