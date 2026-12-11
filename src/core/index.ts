import { DEFAULT_MAX_WIDTH, layoutActors, type LayoutOptions } from "./layout.js"
import { NO_FACTS, type UsecaseDef, type UsecaseFacts } from "./model.js"
import { renderSvg } from "./svg.js"
import type { PreviousLayout } from "./data.js"
import { planDiagrams, redScenesOf, type DiagramPart, type RedScene } from "./split.js"

export * from "./model.js"
export { buildDiagram, DEFAULT_ACTOR, SAME_SCREEN } from "./diagram.js"
export {
  DEFAULT_MAX_WIDTH,
  layoutActors,
  layoutDiagram,
  type LayoutOptions,
  type LayoutResult
} from "./layout.js"
export { renderSvg, edgeRoute, edgeLabelIn, edgeJumps, FORMAT_VERSION } from "./svg.js"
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
  previousOf: (part: DiagramPart) => PreviousLayout | undefined = () => undefined
): GenerateResult {
  const plan = planDiagrams(usecase, facts)
  const files = plan.parts.map((part) => {
    const previous = previousOf(part)
    const options: LayoutOptions = previous ? { maxWidth, previous } : { maxWidth }
    const { diagram, layout, warnings } = layoutActors(part.diagram, part.split, options)
    return {
      fileName: part.fileName,
      start: part.start,
      svg: renderSvg(diagram, layout, part.start),
      warnings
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
export { checkDiagram, type CheckResult } from "./check.js"
export {
  buildToc,
  formatStampTime,
  isToc,
  previousRowStamps,
  rowStamp,
  withoutStamps,
  TOC_FILE,
  TOC_MARK,
  UNKNOWN_STAMP,
  type TocGit,
  type TocRowStamp,
  type TocSource
} from "./toc.js"
export {
  readDiagramFile,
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
  type ActorToggle,
  type NameSide,
  type DiagramFileModel,
  type ReadFileResult,
  type PlaceCheck,
  type MoveResult
} from "./edit.js"
