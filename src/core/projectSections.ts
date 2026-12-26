/**
 * プロジェクトを分けた形（設定の projects。SPEC 8.11 節、specifications/projects.md の 9.2 節）の、CLAUDE.md の節の文:
 * 親（コーディネーター）、フロント（フロントごと）、バックエンド。印と、書き方の決まりは、init.md の 8 節と同じ
 * （mergeClaudeSection で差し込む）。中身は、設定の language の言葉。時刻と、道具の版は、入れない。ファイルは読まない・書かない
 */

import { CLAUDE_BEGIN, CLAUDE_END, type InitLanguage, type PackageManager } from "./init.js"
import { COMMAND_NAME } from "./rules.js"

const code = (s: string): string => `\`${s}\``

/** 子のフォルダから、1 つの命令で流す check の形（projects.md の 9.2 節。パッケージマネージャごとに確かめた形） */
export interface ChildCommand {
  /** 命令の全体 */
  readonly command: string
  /** 言う文の道が、どこから見た道か（`here`: 流したフォルダ。`parent`: 親のフォルダ。yarn と pnpm は、親へ移って流す） */
  readonly base: "here" | "parent"
}

/**
 * 子のフォルダ（フロント、バックエンド）から流す、`check --project <名前>` の形（projects.md の 9.2 節）。道具は、親に入っている。
 * up は、子の根から親への相対の道（`..`、入れ子なら `../..`）。configFile は、設定のファイルの名前。
 * - npm: `npx --prefix <up> robustive check --config <up>/<設定> --project <名前>`（流したフォルダのまま流れる）
 * - yarn: `yarn --cwd <up> robustive check --project <名前>`（親のフォルダへ移って流れる。設定は、親で見つかる）
 * - pnpm: `pnpm --dir <up> robustive check --project <名前>`（同じ）
 */
export function childCommandOf(
  pm: PackageManager,
  up: string,
  configFile: string,
  name: string
): ChildCommand {
  if (pm === "yarn") {
    return { command: `yarn --cwd ${up} ${COMMAND_NAME} check --project ${name}`, base: "parent" }
  }
  if (pm === "pnpm") {
    return { command: `pnpm --dir ${up} ${COMMAND_NAME} check --project ${name}`, base: "parent" }
  }
  return {
    command: `npx --prefix ${up} ${COMMAND_NAME} check --config ${up}/${configFile} --project ${name}`,
    base: "here"
  }
}

/** プロジェクトの表の 1 行（親の節。設定に書いた順: 約束、フロント、バックエンド） */
export interface ProjectRow {
  readonly role: "contract" | "frontend" | "backend"
  /** 親から見たフォルダ */
  readonly folder: string
  /** フロントのアクターの種別（書いたときだけ。文字 1 つで書いたフロントは null） */
  readonly kinds: readonly string[] | null
}

/** 親（コーディネーター）の節の材料。道は、どれも親（設定のファイルのあるフォルダ）から見たもの */
export interface CoordinatorSectionInput {
  readonly language?: InitLanguage
  /** 道具の命令を流す形（toolCommandOf。親のパッケージマネージャ） */
  readonly command: string
  readonly projects: readonly ProjectRow[]
  /** 定義のフォルダ（設定の usecases。ファイルの並びなら、その全部） */
  readonly usecases: readonly string[]
  /** 図のフォルダ（設定の out） */
  readonly out: string
  /** 中立の形 */
  readonly contract: string
  /** Java の道具が持つ層のフォルダ（domain、implementation） */
  readonly javaGenerated: readonly string[]
  /** 側ごとの、書く所を知る命令（設定に書いた順: フロント、バックエンド） */
  readonly children: readonly { readonly folder: string; readonly command: string }[]
  /** 規約の写し（ドメイン、フロントごとの実装、Java の順） */
  readonly rules: {
    readonly definitions: string
    readonly typescript: readonly string[]
    readonly java: string
  }
  /** スキルのフォルダ（親、フロントごと、バックエンドの順） */
  readonly skills: readonly string[]
}

/** フロントとバックエンドの節の、フォルダの形の行の種類 */
export type LayoutKey =
  | "usecases"
  | "behavior"
  | "frontendChoreography"
  | "actors"
  | "endpointsBase"
  | "httpBackendPort"
  | "contract"
  | "javaMain"
  | "usecaseApi"
  | "javaTest"
  | "domainMain"
  | "javaGenerated"
  | "diagrams"

/** フロントかバックエンドの節の材料。道は、どれも、その根から見たもの */
export interface SideSectionInput {
  readonly language?: InitLanguage
  /** フォルダの名前（根の終わりのフォルダの名前。`--project` に渡す名前） */
  readonly name: string
  /** 親への道（`..`） */
  readonly up: string
  /** フロントのアクターの種別（フロントが種別を書いたときだけ。ほかは null） */
  readonly kinds: readonly string[] | null
  /** 書く所を知る命令 */
  readonly check: ChildCommand
  /** 定義のフォルダ（ファイルの並びなら、その全部） */
  readonly usecases: readonly string[]
  /** フォルダの形の行（出す順。土台の行は、ファイルがあるときだけ、読む所が入れる） */
  readonly layout: readonly { readonly key: LayoutKey; readonly paths: readonly string[] }[]
  /** 直さない生成物（フロントは `*.generated.ts`。バックエンドは、道具が持つ層と中立の形） */
  readonly generated: readonly string[]
  /** この根の規約の写し */
  readonly rules: string
  /** 定義の規約の写し（親の。読むだけ） */
  readonly definitionsRules: string
  /** この根のスキルのフォルダ */
  readonly skill: string
}

/** 節の文（言語ごと。中身の項目は、どちらも同じ） */
interface Words {
  readonly generated: (init: string, sync: string) => string
  readonly language: string
  readonly separator: string
  readonly intro: (check: string) => string
  // 親
  readonly coordinatorHeading: string
  readonly split: string
  readonly projects: string
  readonly projectsHeader: string
  readonly contractHas: string
  readonly frontendHas: string
  readonly backendHas: string
  readonly coordinatorOwner: string
  readonly frontendOwner: string
  readonly backendOwner: string
  readonly allKinds: string
  readonly role: string
  readonly roleIntro: string
  readonly endpointsFile: string
  readonly definitionsOwner: (usecases: string, endpoints: string) => string
  readonly writersOnlyHere: (commands: string, check: string) => string
  readonly commands: string
  readonly whenWhat: string
  readonly scaffold: string
  readonly check: string
  readonly visualize: string
  readonly update: string
  readonly rulesSync: string
  readonly handOver: string
  readonly handOverIntro: (check: string) => string
  readonly toAgents: string
  readonly alone: string
  readonly sideHeader: string
  readonly untouchable: string
  readonly diagrams: (files: string, move: string) => string
  readonly javaFiles: (contract: string, generated: string) => string
  readonly rulesCopies: (list: string) => string
  readonly skillsCopies: (list: string) => string
  readonly sections: string
  readonly howTo: string
  readonly skillGuide: (dir: string) => string
  readonly coordinatorRules: (definitions: string, typescript: string, java: string) => string
  // 子
  readonly sideHeading: (side: "frontend" | "backend", name: string) => string
  readonly sideIntro: (side: "frontend" | "backend", up: string) => string
  readonly kindsLine: (kinds: string) => string
  readonly owns: string
  readonly frontendOwns: string
  readonly backendOwns: (main: string, test: string, domainMain: string) => string
  /** バックエンドの、ビルドの命令と、ユースケースを足したときの依存の組み立て（java-usecase-api.md の 6 節、9 節） */
  readonly backendBuild: (build: string, run: string, dependencies: string) => string
  readonly know: string
  readonly knowWhen: string
  readonly done: string
  readonly base: (base: "here" | "parent") => string
  readonly notEdit: string
  readonly askDefinitions: (side: "frontend" | "backend", usecases: string) => string
  readonly noWriters: (commands: string) => string
  readonly generatedFiles: (list: string) => string
  readonly layout: string
  readonly whatWhere: string
  readonly layoutWords: Readonly<Record<LayoutKey, string>>
  readonly sideRules: (own: string, definitions: string) => string
  readonly screenSide: (rules: string) => string
}

const WORDS: Readonly<Record<InitLanguage, Words>> = {
  ja: {
    generated: (init, sync) =>
      `<!-- この節は、${init} と ${sync} が作る（生成物）。手で直さない。印の外は、自由に書いてよい -->`,
    language: "シーンの名前と、コードの注釈は、日本語で書く。",
    separator: "、",
    intro: (check) =>
      "このプロダクトは、robustive 駆動開発で作る。ユースケースの定義（Robustive-ts の Scenes）が正。定義から、コードの雛形とロバストネス図を作り、" +
      `${check} で、定義とコードが合っているかを確かめる。`,
    coordinatorHeading: "## robustive 駆動開発（プロジェクトを分けた形）",
    split:
      "このフォルダ（親）の下に、役目ごとのプロジェクトを並べる。それぞれが、自分のビルドを持つ、別のプロジェクト。",
    projects: "### プロジェクト",
    projectsHeader: "| フォルダ | 何があるか | 持ち場 | アクターの種別 |",
    contractHas: "定義（`src/domain`）、入口の型、中立の形、図",
    frontendHas: "フロント（TypeScript。behavior、choreography、画面）",
    backendHas: "バックエンド（Java）",
    coordinatorOwner: "コーディネーター",
    frontendOwner: "フロント",
    backendOwner: "バックエンド",
    allKinds: "全部",
    endpointsFile: "<ユースケース>.endpoints.ts",
    role: "### コーディネーターの役目",
    roleIntro: "このフォルダで開いたエージェント（か、人）が、コーディネーター。",
    definitionsOwner: (usecases, endpoints) =>
      `定義（${usecases}）と、入口の型（定義の隣の ${endpoints}）を書く・変えるのは、コーディネーターだけ。`,
    writersOnlyHere: (commands, check) =>
      `書き換える命令（${commands}）を流すのも、このフォルダだけ。${check} は、どこで流してもよい。`,
    commands: "### 流す命令",
    whenWhat: "| いつ | 命令 |",
    scaffold: "定義を足した・変えたとき",
    check: "書き終えたとき",
    visualize: "図の無いユースケースの図を作るとき",
    update: "図を作り直すとき",
    rulesSync: "robustive-harness-ts を上げたとき",
    handOver: "### 渡し方",
    handOverIntro: (check) =>
      `${check} のあと、それぞれの側は、下の命令（\`check --project <名前>\`）で、自分の書く所（まだ書いていないシーン）を、今の状態から知る。`,
    toAgents:
      "ほかのエージェントに渡すときは、ユースケースの名前と、その側の命令を伝える。事情があれば、言葉を添える。",
    alone:
      "1 人で作るときは、自分で、それぞれのフォルダへ移って続ける（そこの `CLAUDE.md`、規約、スキルに従う）。",
    sideHeader: "| 側 | 書く所を知る命令（その側のフォルダで流す） |",
    untouchable: "### 触らないファイル（道具が作る）",
    diagrams: (files, move) => `図のファイル（${files}）の中身。位置は、${move} などで直す`,
    javaFiles: (contract, generated) =>
      `中立の形（${contract}）と、Java の生成物のフォルダ（${generated}）`,
    rulesCopies: (list) => `規約の写し（${list}）`,
    skillsCopies: (list) => `スキル（${list}）`,
    sections: "この節と、それぞれのフォルダの `CLAUDE.md` の robustive の節（印の間）",
    howTo: "### 書き方と手順",
    skillGuide: (dir) =>
      `作業の手順（何を、どの順で行い、何を確かめるか）は、スキル（${dir}）にある。作業を始めるときに呼ぶ。`,
    coordinatorRules: (definitions, typescript, java) =>
      `書き方の決まりは、規約の写しにある。合うファイルを触るときに読まれる: ドメイン（定義）の規約は、このフォルダの ${definitions}。実装の規約は、それぞれのフォルダの写し（フロントは ${typescript}、Java は ${java}）。`,
    sideHeading: (side, name) =>
      `## robustive 駆動開発（${side === "frontend" ? "フロント" : "バックエンド"} ${code(name)}）`,
    sideIntro: (side, up) =>
      `このフォルダは、プロダクト（親のフォルダ ${code(up)}）の${side === "frontend" ? "フロントの 1 つ" : "バックエンド（Java）"}。ユースケースの定義が正で、道具 robustive-harness-ts が、定義から雛形と図を作り、\`check\` で、定義とコードが合っているかを確かめる。全体の案内は、親の \`CLAUDE.md\` にある。`,
    kindsLine: (kinds) =>
      `このフロントのアクターの種別は ${kinds}。定義の \`static authorizations\` に、この種別が並ぶユースケースが、このフロントのもの。`,
    owns: "### 持ち場",
    frontendOwns: "behavior のフロントのシーン、フロントの choreography、画面、試験。",
    backendOwns: (main, test, domainMain) =>
      `手で書く層の振る舞い（${main}）と、その試験（${test}）。証拠の型の実装（${domainMain}）。`,
    backendBuild: (build, run, dependencies) =>
      `ビルドと試験は、このフォルダで ${build}（起動は ${run}）。ユースケースを足したら、${dependencies} に、その \`Deps\` を書き足す（足りなければ、Java のコンパイルが止める）。`,
    know: "### 書く所を知る・確かめる",
    knowWhen: "書く所を知るとき、書き終えたとき",
    done: "終わりの条件: この命令が 0 で終わり、`[pending]` の行が無い。",
    base: (base) =>
      base === "here"
        ? "言う文の道は、このフォルダから見た道。"
        : "言う文の道は、親のフォルダから見た道（命令が、親へ移って流れる）。",
    notEdit: "### 直さないもの",
    askDefinitions: (side, usecases) =>
      side === "frontend"
        ? `定義と入口の型（${usecases}）。変えたくなったら、コーディネーター（親で開いたエージェントか、人）に頼む。`
        : `定義と入口の型（${usecases}）。入口の値の形を変えたくなったら、コーディネーター（親で開いたエージェントか、人）に頼む。`,
    noWriters: (commands) => `書き換える命令（${commands}）は、流さない。`,
    generatedFiles: (list) => `${list}、この節（印の間）。`,
    layout: "### フォルダの形",
    whatWhere: "| 置くもの | 置き場 |",
    layoutWords: {
      usecases: "ユースケースの定義と入口の型（読むだけ）",
      behavior: "behavior",
      frontendChoreography: "フロントの choreography",
      actors: "アクター",
      endpointsBase: "入口の型の土台",
      httpBackendPort:
        "届け口（HTTP で、バックエンドの Usecase API へ。init が置いた。プロダクトのもの）",
      contract: "中立の形（読むだけ）",
      javaMain: "振る舞い（Java。手で書く）",
      usecaseApi: "Usecase API（HTTP の入口と、依存の組み立て。init が置いた。プロダクトのもの）",
      javaTest: "振る舞いの試験",
      domainMain: "証拠の型の実装（手で書く）",
      javaGenerated: "道具が持つ層",
      diagrams: "図"
    },
    sideRules: (own, definitions) =>
      `書き方の決まりは、規約の写し（${own}）にある。合うファイルを触るときに読まれる。定義の書き方は、親の規約（${definitions}）にある。`,
    screenSide: (rules) =>
      `画面の側の \`.ts\`（\`src/main.ts\`、ルーターなど。どの規約の \`paths\` にも当たらない）で、ユースケースを始める・画面を移るコードを書くときは、実装の規約の写し（${rules}）を読む。`
  },
  en: {
    generated: (init, sync) =>
      `<!-- This section is generated by ${init} and ${sync}. Do not edit it by hand. Outside the markers, write freely -->`,
    language: "Write scene names and code comments in English.",
    separator: ", ",
    intro: (check) =>
      "This product is built with robustive-driven development. The use case definitions (Robustive-ts Scenes) are the source of truth. Code skeletons and robustness diagrams are generated from the definitions, and " +
      `${check} confirms that the definitions and the code agree.`,
    coordinatorHeading: "## Robustive-driven development (split into projects)",
    split:
      "Under this folder (the parent), the projects are laid out by role. Each one is a separate project with its own build.",
    projects: "### Projects",
    projectsHeader: "| Folder | What it holds | Owner | Actor kinds |",
    contractHas: "Definitions (`src/domain`), endpoint types, the neutral contract, diagrams",
    frontendHas: "Frontend (TypeScript: behaviors, choreographies, screens)",
    backendHas: "Backend (Java)",
    coordinatorOwner: "Coordinator",
    frontendOwner: "Frontend",
    backendOwner: "Backend",
    allKinds: "all",
    endpointsFile: "<usecase>.endpoints.ts",
    role: "### The coordinator's role",
    roleIntro: "The agent (or person) working in this folder is the coordinator.",
    definitionsOwner: (usecases, endpoints) =>
      `Only the coordinator writes and changes the definitions (${usecases}) and the endpoint types (${endpoints} beside each definition).`,
    writersOnlyHere: (commands, check) =>
      `The commands that write files (${commands}) also run only in this folder. ${check} can run anywhere.`,
    commands: "### Commands to run",
    whenWhat: "| When | Command |",
    scaffold: "After adding or changing a definition",
    check: "When you have finished writing",
    visualize: "To create diagrams for use cases that have none",
    update: "To regenerate diagrams",
    rulesSync: "After upgrading robustive-harness-ts",
    handOver: "### Handing over",
    handOverIntro: (check) =>
      `After ${check}, each side learns what it has to write (the scenes not written yet) from the current state, with the command below (\`check --project <name>\`).`,
    toAgents:
      "To hand over to other agents, tell them the use case name and the command for their side. Add words if there is context.",
    alone:
      "When you build it alone, move into each folder yourself and continue (follow the `CLAUDE.md`, rules and skill there).",
    sideHeader: "| Side | Command to learn what to write (run it in that side's folder) |",
    untouchable: "### Files not to edit (the tool writes them)",
    diagrams: (files, move) =>
      `The contents of the diagram files (${files}). Fix positions with ${move} and the like`,
    javaFiles: (contract, generated) =>
      `The neutral contract (${contract}) and the Java generated folders (${generated})`,
    rulesCopies: (list) => `The rules copies (${list})`,
    skillsCopies: (list) => `The skills (${list})`,
    sections:
      "This section, and the robustive section (between the markers) of `CLAUDE.md` in each folder",
    howTo: "### How to write, and the procedures",
    skillGuide: (dir) =>
      `The procedures for the work (what to do, in which order, and what to confirm) are in the skill (${dir}). Invoke it when you start working.`,
    coordinatorRules: (definitions, typescript, java) =>
      `The writing rules are in the rules copies, read when you touch a matching file: the domain (definitions) rules are in this folder, ${definitions}. The implementation rules are in the copies of each folder (the frontend: ${typescript}; Java: ${java}).`,
    sideHeading: (side, name) =>
      `## Robustive-driven development (${side === "frontend" ? "frontend" : "backend"} ${code(name)})`,
    sideIntro: (side, up) =>
      `This folder is ${side === "frontend" ? "one of the frontends" : "the backend (Java)"} of the product (the parent folder ${code(up)}). The use case definitions are the source of truth; the tool robustive-harness-ts generates skeletons and diagrams from them, and \`check\` confirms that the definitions and the code agree. The overall guide is in the parent's \`CLAUDE.md\`.`,
    kindsLine: (kinds) =>
      `The actor kinds of this frontend are ${kinds}. The use cases whose \`static authorizations\` list one of these kinds belong to this frontend.`,
    owns: "### What this side owns",
    frontendOwns:
      "The frontend scenes of behaviors, the frontend choreographies, screens and tests.",
    backendOwns: (main, test, domainMain) =>
      `The behaviors in the hand-written layer (${main}) and their tests (${test}). The evidence implementations (${domainMain}).`,
    backendBuild: (build, run, dependencies) =>
      `Build and test with ${build} in this folder (start it with ${run}). When a use case is added, add its \`Deps\` to ${dependencies} (the Java compiler stops until you do).`,
    know: "### Learning what to write, and confirming",
    knowWhen: "To learn what to write, and when you have finished writing",
    done: "Done when this command ends with 0 and no `[pending]` line remains.",
    base: (base) =>
      base === "here"
        ? "The paths in its output are relative to this folder."
        : "The paths in its output are relative to the parent folder (the command moves to the parent to run).",
    notEdit: "### Not to edit",
    askDefinitions: (side, usecases) =>
      side === "frontend"
        ? `The definitions and the endpoint types (${usecases}). To change them, ask the coordinator (the agent working in the parent, or a person).`
        : `The definitions and the endpoint types (${usecases}). To change the shape of the incoming values, ask the coordinator (the agent working in the parent, or a person).`,
    noWriters: (commands) => `Do not run the commands that write files (${commands}).`,
    generatedFiles: (list) => `${list}, and this section (between the markers).`,
    layout: "### Folder layout",
    whatWhere: "| What | Where |",
    layoutWords: {
      usecases: "Use case definitions and endpoint types (read only)",
      behavior: "behavior",
      frontendChoreography: "Frontend choreography",
      actors: "Actors",
      endpointsBase: "Endpoint type base",
      httpBackendPort:
        "Delivery port (HTTP, to the backend Usecase API; placed by init, owned by the product)",
      contract: "Neutral contract (read only)",
      javaMain: "Behavior (Java, written by hand)",
      usecaseApi:
        "Usecase API (the HTTP entry and the dependency wiring; placed by init, owned by the product)",
      javaTest: "Behavior tests",
      domainMain: "Evidence implementations (written by hand)",
      javaGenerated: "Layer owned by the tool",
      diagrams: "Diagrams"
    },
    sideRules: (own, definitions) =>
      `The writing rules are in the rules copy (${own}), read when you touch a matching file. How to write the definitions is in the parent's rules (${definitions}).`,
    screenSide: (rules) =>
      `When you write code that starts a use case or moves between screens in a screen-side \`.ts\` file (\`src/main.ts\`, the router and the like; no rules \`paths\` match it), read the implementation rules copy (${rules}).`
  }
}

/** 書き換える命令（コーディネーターだけが流す） */
const WRITERS = ["scaffold", "visualize", "update", "rules sync"] as const

/** 節の頭（印と、生成物のコメント） */
const head = (w: Words): string[] => [
  CLAUDE_BEGIN,
  w.generated(code(`${COMMAND_NAME} init`), code(`${COMMAND_NAME} rules sync`)),
  ""
]

/**
 * 親（コーディネーター）の節（印を含む。終わりの改行は含まない。projects.md の 9.2 節）: robustive 駆動開発で、プロジェクトを
 * 分けた形であること、プロジェクトの表、コーディネーターの役目、流す命令、渡し方、触らないファイル、スキルと規約の写しへの案内、
 * プロダクトの言語
 */
export function coordinatorSection(input: CoordinatorSectionInput): string {
  const w = WORDS[input.language ?? "ja"]
  const run = (args: string): string => code(`${input.command} ${args}`)
  const list = (items: readonly string[]): string => items.map(code).join(w.separator)
  const rows = input.projects.map((p) => {
    const has =
      p.role === "contract" ? w.contractHas : p.role === "frontend" ? w.frontendHas : w.backendHas
    const owner =
      p.role === "contract"
        ? w.coordinatorOwner
        : p.role === "frontend"
          ? w.frontendOwner
          : w.backendOwner
    const kinds = p.role !== "frontend" ? "—" : p.kinds === null ? w.allKinds : list(p.kinds)
    return `| ${code(p.folder)} | ${has} | ${owner} | ${kinds} |`
  })
  const lines: string[] = [
    ...head(w),
    w.coordinatorHeading,
    "",
    w.intro(run("check")),
    "",
    w.split,
    "",
    w.language,
    "",
    w.projects,
    "",
    w.projectsHeader,
    "| --- | --- | --- | --- |",
    ...rows,
    "",
    w.role,
    "",
    w.roleIntro,
    "",
    `- ${w.definitionsOwner(list(input.usecases), code(w.endpointsFile))}`,
    `- ${w.writersOnlyHere(WRITERS.map(code).join(w.separator), code("check"))}`,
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
    w.handOver,
    "",
    w.handOverIntro(code("scaffold")),
    "",
    `- ${w.toAgents}`,
    `- ${w.alone}`,
    "",
    w.sideHeader,
    "| --- | --- |",
    ...input.children.map((c) => `| ${code(c.folder)} | ${code(c.command)} |`),
    "",
    w.untouchable,
    "",
    `- ${code("*.generated.ts")}`,
    `- ${w.diagrams(code(`${input.out}/**/*.robustive.svg`), run("move"))}`,
    `- ${w.javaFiles(code(input.contract), list(input.javaGenerated.map((g) => `${g}/`)))}`,
    `- ${w.rulesCopies(list([input.rules.definitions, ...input.rules.typescript, input.rules.java]))}`,
    `- ${w.skillsCopies(list(input.skills.map((s) => `${s}/`)))}`,
    `- ${w.sections}`,
    "",
    w.howTo,
    "",
    `- ${w.skillGuide(code(`${input.skills[0] ?? ""}/`))}`,
    `- ${w.coordinatorRules(code(input.rules.definitions), list(input.rules.typescript), code(input.rules.java))}`,
    CLAUDE_END
  ]
  return lines.join("\n")
}

/** フロントかバックエンドの節（印を含む。終わりの改行は含まない。projects.md の 9.2 節） */
function sideSection(side: "frontend" | "backend", input: SideSectionInput): string {
  const w = WORDS[input.language ?? "ja"]
  const list = (items: readonly string[]): string => items.map(code).join(w.separator)
  const pathOf = (key: LayoutKey): string => input.layout.find((l) => l.key === key)?.paths[0] ?? ""
  const lines: string[] = [
    ...head(w),
    w.sideHeading(side, input.name),
    "",
    w.sideIntro(side, input.up),
    ""
  ]
  if (input.kinds !== null) lines.push(w.kindsLine(list(input.kinds)), "")
  lines.push(
    w.language,
    "",
    w.owns,
    "",
    `- ${
      side === "frontend"
        ? w.frontendOwns
        : w.backendOwns(
            code(pathOf("javaMain")),
            code(pathOf("javaTest")),
            code(pathOf("domainMain"))
          )
    }`,
    ...(side === "backend"
      ? [
          `- ${w.backendBuild(
            code("gradle build"),
            code("gradle :implementation:bootRun"),
            code(`${pathOf("usecaseApi") || pathOf("javaMain")}/BackendDependencies.java`)
          )}`
        ]
      : []),
    "",
    w.know,
    "",
    w.whenWhat,
    "| --- | --- |",
    `| ${w.knowWhen} | ${code(input.check.command)} |`,
    "",
    `- ${w.done}`,
    `- ${w.base(input.check.base)}`,
    "",
    w.notEdit,
    "",
    `- ${w.askDefinitions(side, list(input.usecases))}`,
    `- ${w.noWriters(WRITERS.map(code).join(w.separator))}`,
    `- ${w.generatedFiles(list([...input.generated, input.rules, `${input.skill}/`]))}`,
    "",
    w.layout,
    "",
    w.whatWhere,
    "| --- | --- |",
    ...input.layout.map((l) => `| ${w.layoutWords[l.key]} | ${list(l.paths)} |`),
    "",
    w.howTo,
    "",
    `- ${w.skillGuide(code(`${input.skill}/`))}`,
    `- ${w.sideRules(code(input.rules), code(input.definitionsRules))}`
  )
  if (side === "frontend") lines.push(`- ${w.screenSide(code(input.rules))}`)
  lines.push(CLAUDE_END)
  return lines.join("\n")
}

/** フロントの節（フロントごと。道は、そのフロントの根から見たもの） */
export const frontendSection = (input: SideSectionInput): string => sideSection("frontend", input)

/** バックエンドの節（道は、バックエンドの根から見たもの） */
export const backendSection = (input: SideSectionInput): string => sideSection("backend", input)
