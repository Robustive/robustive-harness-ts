import { buildDiagram } from "./diagram.js"
import { DEFAULT_MAX_WIDTH, layoutDiagram, type LayoutOptions } from "./layout.js"
import { NO_FACTS, type UsecaseDef, type UsecaseFacts } from "./model.js"
import { renderSvg } from "./svg.js"

export * from "./model.js"
export { buildDiagram, DEFAULT_ACTOR, SAME_SCREEN } from "./diagram.js"
export {
  DEFAULT_MAX_WIDTH,
  layoutDiagram,
  type LayoutOptions,
  type LayoutResult
} from "./layout.js"
export { renderSvg, edgeRoute, edgeLabelIn, edgeJumps, FORMAT_VERSION } from "./svg.js"
export { splitSceneName, usecaseNameOf } from "./sceneName.js"

export interface DiagramFile {
  /** `<ユースケース>.robustive.svg` */
  readonly fileName: string
  readonly svg: string
  readonly warnings: readonly string[]
}

/** 1 つのユースケースから、図のファイルの名前と中身を作る（組み立て、置き方、書き出し） */
export function generateDiagram(
  usecase: UsecaseDef,
  facts: UsecaseFacts = NO_FACTS,
  options: LayoutOptions = { maxWidth: DEFAULT_MAX_WIDTH }
): DiagramFile {
  const built = buildDiagram(usecase, facts)
  const laid = layoutDiagram(built.diagram, options)
  const { diagram, layout } = laid
  const warnings = [...built.warnings, ...laid.warnings]
  return { fileName: `${usecase.name}.robustive.svg`, svg: renderSvg(diagram, layout), warnings }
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
