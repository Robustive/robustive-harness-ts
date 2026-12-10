import { buildDiagram } from "./diagram.js"
import { layoutDiagram } from "./layout.js"
import { NO_FACTS, type UsecaseDef, type UsecaseFacts } from "./model.js"
import { renderSvg } from "./svg.js"

export * from "./model.js"
export { buildDiagram, DEFAULT_ACTOR, SAME_SCREEN } from "./diagram.js"
export { layoutDiagram, type LayoutResult } from "./layout.js"
export { renderSvg, edgeRoute, FORMAT_VERSION } from "./svg.js"
export { splitSceneName, usecaseNameOf } from "./sceneName.js"

export interface DiagramFile {
  /** `<ユースケース>.robustive.svg` */
  readonly fileName: string
  readonly svg: string
  readonly warnings: readonly string[]
}

/** 1 つのユースケースから、図のファイルの名前と中身を作る（組み立て、置き方、書き出し） */
export function generateDiagram(usecase: UsecaseDef, facts: UsecaseFacts = NO_FACTS): DiagramFile {
  const built = buildDiagram(usecase, facts)
  const { diagram, layout } = layoutDiagram(built.diagram)
  const warnings = built.warnings
  return { fileName: `${usecase.name}.robustive.svg`, svg: renderSvg(diagram, layout), warnings }
}
export { measureLayout, type LayoutMeasure } from "./measure.js"
