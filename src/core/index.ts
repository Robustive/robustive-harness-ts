import { DEFAULT_MAX_WIDTH, layoutActors, type LayoutOptions } from "./layout.js"
import { NO_FACTS, type UsecaseDef, type UsecaseFacts } from "./model.js"
import { renderSvg } from "./svg.js"
import type { PreviousLayout } from "./data.js"
import { NO_END_SHAPE } from "./ends.js"
import { planDiagrams, redScenesOf, type DiagramPart, type RedScene } from "./split.js"

export * from "./model.js"
export {
  ACTOR_JOIN,
  actorAnnotationWarnings,
  authorizationErrors,
  authorizationWarnings,
  buildDiagram,
  definitionErrors,
  DEFAULT_ACTOR,
  grantedActorOf,
  SAME_SCREEN,
  startersOf,
  TWIN_SCENE_MARK,
  unstartableErrors,
  unstartableWarnings
} from "./diagram.js"
export {
  DEFAULT_MAX_WIDTH,
  layoutActors,
  layoutDiagram,
  type LayoutOptions,
  type LayoutResult
} from "./layout.js"
export { renderSvg, edgeRoute, edgeLabelIn, edgeJumps, FORMAT_VERSION } from "./svg.js"
export { edgeLabelId } from "./geometry.js"
export {
  nextSceneMismatches,
  nextSceneMismatchText,
  scaffoldNextScenes,
  type NextSceneMismatch,
  type NextScenesInput
} from "./nextScenes.js"
export { splitSceneName, usecaseNameOf } from "./sceneName.js"
export {
  planDiagrams,
  redScenesOf,
  fileSafe,
  UNCONNECTED,
  type DiagramPart,
  type PlanResult,
  type RedKind,
  type RedScene
} from "./split.js"

export interface DiagramFile {
  /** `<ユースケース>.robustive.svg` か、`<ユースケース>.<始まりのシーンの鍵>.robustive.svg`（SPEC 5.1 節） */
  readonly fileName: string
  /** 分けた図の始まり。分けない図は null */
  readonly start: string | null
  readonly svg: string
  /** 置き方の警告 */
  readonly warnings: readonly string[]
  /** 位置を引き継ぐときに、名前の変更と見た記号（前の id と、新しい id。新しい id の順。SPEC 6.3 節） */
  readonly renames: readonly (readonly [string, string])[]
}

export interface GenerateResult {
  readonly files: readonly DiagramFile[]
  /** 組み立ての警告（ユースケースに 1 回） */
  readonly warnings: readonly string[]
  /** 赤くしたシーン（シーンの並びの順。実行の終わりの一覧に使う。SPEC 5.2 節） */
  readonly red: readonly RedScene[]
}

/**
 * 1 つのユースケースから、図のファイルの名前と中身を作る（組み立て、分け方、置き方、書き出し）。
 * previousOf は、そのファイルの今の位置（引き継ぐとき。SPEC 6.3 節）
 */
export function generateDiagrams(
  usecase: UsecaseDef,
  facts: UsecaseFacts = NO_FACTS,
  maxWidth: number = DEFAULT_MAX_WIDTH,
  previousOf: (part: Pick<DiagramPart, "fileName" | "start">) => PreviousLayout | undefined = () =>
    undefined
): GenerateResult {
  // 今のファイルは、1 枚に 1 度だけ読む（終わりのシーンの形と、位置に使う）
  const previous = new Map<string, PreviousLayout | undefined>()
  const previousFor = (fileName: string, start: string | null): PreviousLayout | undefined => {
    if (!previous.has(fileName)) previous.set(fileName, previousOf({ fileName, start }))
    return previous.get(fileName)
  }
  const plan = planDiagrams(
    usecase,
    facts,
    (fileName, start) => previousFor(fileName, start)?.ends ?? NO_END_SHAPE
  )
  const files = plan.parts.map((part) => {
    const before = previousFor(part.fileName, part.start)
    const options: LayoutOptions = before ? { maxWidth, previous: before } : { maxWidth }
    const { diagram, layout, warnings, renames } = layoutActors(part.diagram, part.split, options)
    return {
      fileName: part.fileName,
      start: part.start,
      svg: renderSvg(diagram, layout, part.start),
      warnings,
      renames: renames ?? []
    }
  })
  return { files, warnings: plan.warnings, red: redScenesOf(usecase, plan) }
}
export { measureLayout, type LayoutMeasure } from "./measure.js"
export { layoutIssues, type LayoutIssues } from "./measure.js"
export {
  readDiagramData,
  previousLayoutOf,
  type DataRow,
  type DiagramData,
  type PreviousLayout
} from "./data.js"
export { checkDiagram, checkDiagramFile, overlapErrorsOf, type CheckResult } from "./check.js"
export {
  compareBaseline,
  comparisonCounts,
  formatComparison,
  formatPendingOnly,
  paintLabel,
  DIFF_WEIGHT,
  UPDATE_HINT,
  type BaselineInput,
  type ComparisonReport,
  type DiffLabel,
  type Difference,
  type UsecaseComparison
} from "./baseline.js"
export {
  COMMAND_NAME,
  DEFAULT_RULES_OUT,
  isRulesCopyText,
  PROJECT_RULES_PATHS,
  projectDefinitionsPaths,
  RULES_FILE,
  RULES_FILE_DEFINITIONS,
  RULES_FILE_JAVA,
  RULES_FILES,
  RULES_LANGUAGES,
  rulesCopy,
  rulesSourceFile,
  rulesTextLanguage,
  SKILL_DIR,
  SKILL_DIRS,
  SKILL_FILES,
  SKILL_FILES_OF,
  skillCopy,
  type RulesLanguage,
  type RulesSource,
  type SkillRole,
  type SkillSource,
  type TextLanguage
} from "./rules.js"
export {
  diagramWarnings,
  warningLine,
  warningHint,
  warningCount,
  shellQuote,
  FAR_DISTANCE,
  EMPTY_ROWS,
  type DiagramWarning,
  type WarningKind
} from "./warnings.js"
export {
  endGroupsOf,
  endShapeOf,
  splitEnds,
  NO_END_SHAPE,
  type EndGroup,
  type EndShape
} from "./ends.js"
export {
  buildRootToc,
  buildEnvironmentsToc,
  type RootTocFolder,
  buildToc,
  formatStampTime,
  isToc,
  previousRowStamps,
  rowStamp,
  tocWarnings,
  withoutStamps,
  withCurrentMark,
  TOC_FILE,
  TOC_MARK,
  UNKNOWN_STAMP,
  type TocGit,
  type TocRowStamp,
  type TocSource,
  type TocWarning,
  type TocWarnings
} from "./toc.js"
export {
  readDiagramFile,
  modelOfData,
  moveTrier,
  writeDiagramFile,
  previewMove,
  canPlace,
  moveNode,
  nodeCell,
  LABEL_T_MIN,
  LABEL_T_MAX,
  LABEL_T_STEP,
  snapT,
  labelT,
  labelTAt,
  previewLabel,
  canMoveLabel,
  moveLabel,
  nameSide,
  nameSideAt,
  previewNameSide,
  canSetNameSide,
  setNameSide,
  actorToggle,
  nodeAt,
  splitActor,
  mergeActor,
  mergeActorOnto,
  mergeTargetAt,
  endToggle,
  toggleOf,
  toggleNode,
  mergeOnto,
  splitEnd,
  mergeEnd,
  type ActorToggle,
  type NameSide,
  type DiagramFileModel,
  type ReadFileResult,
  type PlaceCheck,
  type MoveResult
} from "./edit.js"
export {
  NOT_IMPLEMENTED,
  RUNS_IN_BACKEND,
  SCAFFOLD_KINDS,
  SHELL_COURSES,
  isFrontendLess,
  backendChoreographyName,
  backendScenesOf,
  backendChoreographyText,
  backendTestText,
  behaviorAlias,
  behaviorText,
  definitionAlias,
  endpointCandidates,
  endpointsAlias,
  endpointsText,
  ENDPOINTS_BASE_ALIAS,
  contractNoticeLines,
  formatJavaBackend,
  formatNotice,
  formatScaffold,
  frontendChoreographyName,
  frontendChoreographyText,
  frontendTestText,
  handsOverToBackend,
  missingShells,
  notImplementedText,
  pendingLines,
  pendingMarks,
  scaffoldCounts,
  scaffoldFileLine,
  scaffoldLabel,
  scaffoldPath,
  scaffoldText,
  treeLines,
  typescriptHeading,
  type EndpointNotice,
  type JavaFileReport,
  type MarkUsecase,
  type MissingShells,
  type NotImplementedMark,
  type PendingMark,
  type ScaffoldCounts,
  type ScaffoldFileResult,
  type ScaffoldKind,
  type ScaffoldLabel,
  type ScaffoldStyle,
  type ScaffoldTarget,
  type ScaffoldUsecaseResult,
  type TreeUsecase
} from "./scaffold.js"
export { SCAFFOLD_WORDS, scaffoldWords, type ScaffoldWords } from "./scaffoldWords.js"
export {
  environmentHeading,
  projectHeading,
  formatVisualize,
  VISUALIZE_EXISTS_NOTICE,
  type VisualizeUsecaseReport
} from "./visualizeReport.js"
export {
  addDependencies,
  addedNote,
  backendAnswer,
  basePackageProblem,
  CLAUDE_BEGIN,
  CLAUDE_BROKEN_MESSAGE,
  CLAUDE_END,
  CLAUDE_FILE,
  claudeMarkersState,
  claudeSection,
  exampleAnswer,
  formatInit,
  INIT_QUESTIONS,
  INIT_TSCONFIG,
  INIT_DEPENDENCIES,
  INIT_USECASES,
  INIT_ACTOR_NAMES,
  initConfigText,
  initFrontendTsconfig,
  INIT_PROJECT_NAMES,
  initProjectsConfigText,
  installCommandOf,
  japaneseOnlyNotice,
  languageAnswer,
  NPM_TEST_PLACEHOLDER,
  mergeClaudeSection,
  packageManagerOf,
  projectNameProblem,
  projectNamesProblem,
  projectsInitNotices,
  PROJECTS_KINDS_NOTICE,
  existingTsconfigNotice,
  ROBUSTIVE_TS_PACKAGE,
  ROBUSTIVE_TS_RANGE,
  toolCommandOf,
  TEST_SCRIPT,
  TYPESCRIPT_RANGE,
  VITEST_RANGE,
  type AddedDependency,
  type ClaudeSectionInput,
  type ClaudeSectionJava,
  type InitBackend,
  type InitLanguage,
  type InitLine,
  type InitProjectsConfig,
  type PackageJsonEdit,
  type PackageManager
} from "./init.js"
export {
  backendSection,
  childCommandOf,
  coordinatorSection,
  frontendSection,
  type ChildCommand,
  type CoordinatorSectionInput,
  type LayoutKey,
  type ProjectRow,
  type SideSectionInput
} from "./projectSections.js"
export {
  ALIAS_ROOTS,
  DEFAULT_IMPORT_STYLE,
  IMPORT_STYLES,
  importSpecifier,
  normalizePath,
  relativeImport,
  type ImportStyle,
  type ScaffoldImports
} from "./importPath.js"
export {
  behaviorSpecText,
  missingPathLines,
  missingPathPlace,
  missingPaths,
  namePaths,
  placeholderLines,
  scenarioLines,
  scenarioPaths,
  type ArrayElement,
  type BehaviorSpecTarget,
  type MissingPath,
  type PathGroup,
  type PathStep,
  type SceneLine
} from "./behaviorSpec.js"
export {
  BASE_FILES,
  EXAMPLE_DOMAIN,
  EXAMPLE_SCENARIO_CLASS,
  EXAMPLE_USECASE,
  exampleDefinitionPath,
  exampleFiles,
  initBaseFiles,
  initContractFiles,
  initFrontendFiles,
  type InitBaseOptions,
  type InitBasePaths,
  type InitBaseRoots,
  type InitExamplePaths,
  type InitFile
} from "./initBase/index.js"
export {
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
  JAVA_VERSION,
  ROBUSTIVE_JAVA_ARTIFACT,
  ROBUSTIVE_JAVA_VERSION,
  SPRING_BOOT_VERSION,
  type InitJavaOptions
} from "./initBase/java.js"
