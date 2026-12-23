import {
  backendChoreographiesText,
  frontendChoreographiesText,
  requirementsTableText,
  type ChoreographyEntry,
  type RequirementsEntry
} from "../registry.js"
import { backendFiles } from "./backend.js"
import {
  choreographiesTable,
  folderName,
  type InitBaseOptions,
  type InitFile,
  usecasesFiles
} from "./common.js"
import { domainFiles } from "./domain.js"
import { EXAMPLE_DOMAIN, EXAMPLE_SCENARIO_CLASS, EXAMPLE_USECASE } from "./example.js"
import { frontendFiles } from "./frontend.js"
import { sharedFiles } from "./shared.js"

export { BASE_FILES, type InitBaseOptions, type InitBasePaths, type InitFile } from "./common.js"
export {
  exampleDefinitionPath,
  exampleFiles,
  EXAMPLE_DOMAIN,
  EXAMPLE_SCENARIO_CLASS,
  EXAMPLE_USECASE,
  type InitExamplePaths
} from "./example.js"

/**
 * 登録の表（ユースケースの表と、choreography の表）。文は、scaffold と同じ所（registry.ts）で作る（文を 2 か所に持たない。
 * 注釈の言葉も、設定の language で、scaffold と同じ）。見本を置くなら、見本のユースケースを載せた表（scaffold が、見本を置いたあとに作るものと、1 バイトも同じ）
 */
function registryFiles(o: InitBaseOptions, example: boolean): InitFile[] {
  const requirements: RequirementsEntry[] = example
    ? [
        {
          domain: EXAMPLE_DOMAIN,
          usecase: EXAMPLE_USECASE,
          module: EXAMPLE_USECASE,
          className: EXAMPLE_SCENARIO_CLASS
        }
      ]
    : []
  const entry = (side: "Frontend" | "Backend"): ChoreographyEntry[] =>
    example
      ? [
          {
            domain: EXAMPLE_DOMAIN,
            usecase: EXAMPLE_USECASE,
            fn: `create${side}AddNoteChoreography`,
            takesArgument: true
          }
        ]
      : []
  const front = o.paths.frontendChoreographies
  const files: InitFile[] = [
    {
      path: usecasesFiles(o.paths).requirements,
      text: requirementsTableText(requirements, o.language)
    },
    {
      path: choreographiesTable(front),
      text: frontendChoreographiesText(folderName(front), entry("Frontend"), o.language)
    }
  ]
  if (o.backend === "typescript") {
    const back = o.paths.backendChoreographies
    files.push({
      path: choreographiesTable(back),
      text: backendChoreographiesText(folderName(back), entry("Backend"), o.language)
    })
  }
  return files
}

/**
 * 土台のファイル（init.md の 6 節の表の順）。バックエンドが Java なら、バックエンドの口、依存の組み立て、試験の支え、
 * バックエンドの choreography の表は、置かない。example なら、登録の表に、見本のユースケースを載せる
 */
export function initBaseFiles(o: InitBaseOptions, example: boolean): InitFile[] {
  return [
    ...domainFiles(o),
    ...registryFiles(o, example),
    ...sharedFiles(o),
    ...frontendFiles(o),
    ...(o.backend === "typescript" ? backendFiles(o) : [])
  ]
}
