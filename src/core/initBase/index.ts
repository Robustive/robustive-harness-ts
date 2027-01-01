import {
  backendChoreographiesText,
  frontendChoreographiesText,
  requirementsTableText,
  signInTableText,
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
import { contractEndpointsText, sharedFiles } from "./shared.js"

export {
  BASE_FILES,
  baseFilesOf,
  type InitBaseOptions,
  type InitBasePaths,
  type InitBaseRoots,
  type InitFile
} from "./common.js"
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
    ...contractRegistryFiles(o, requirements),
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
 * 設定の usecases のフォルダに置く、生成の表（ユースケースの表と、サインインの対の表。specifications/authorizations.md の 7.3 節）。
 * プロジェクトを分けた形では、約束の根
 */
function contractRegistryFiles(
  o: InitBaseOptions,
  requirements: readonly RequirementsEntry[]
): InitFile[] {
  return [
    {
      path: usecasesFiles(o.paths).requirements,
      text: requirementsTableText(requirements, o.language)
    },
    { path: usecasesFiles(o.paths).signIn, text: signInTableText(o.signIn ?? [], o.language) }
  ]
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

/**
 * プロジェクトを分けた形（`init --projects`。projects.md の 13.2 節）の、約束の根の土台: アクター、ユースケースの一覧、指示の型、
 * 空のユースケースの登録の表とサインインの対の表、入口の表の形を確かめる型（`<usecases>/endpoints.ts`）。o.roots が要る
 */
export function initContractFiles(o: InitBaseOptions): InitFile[] {
  return [
    ...domainFiles(o),
    ...contractRegistryFiles(o, []),
    { path: usecasesFiles(o.paths).endpoints, text: contractEndpointsText(o) }
  ]
}

/**
 * プロジェクトを分けた形の、フロントの根 1 つの土台（今の `init --backend java` が `src/implementation` の下に置くもの）: 空の
 * フロントの choreography の登録の表、behavior と delegate のつなぎ、口の型、入口の型（`Endpoints` は約束の根から読み込む）、
 * フロントの choreography の支え。o.roots が要る（o.paths.frontendChoreographies は、そのフロントのもの）
 */
export function initFrontendFiles(o: InitBaseOptions): InitFile[] {
  const contract = new Set(contractRegistryFiles(o, []).map((f) => f.path))
  return [
    ...registryFiles(o, false).filter((f) => !contract.has(f.path)),
    ...sharedFiles(o),
    ...frontendFiles(o)
  ]
}
