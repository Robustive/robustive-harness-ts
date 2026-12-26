/**
 * 設定のファイル `robustive.config.ts` の形（SPEC 8.2 節）。
 * パッケージの外へ出す（`defineConfig` と、型）。Node にも、コンパイラにも寄らない
 */

/** 画面の外の入口（SPEC 4.4.1 節。`--entry` に当たる） */
export interface RobustiveEntry {
  /** バウンダリの名前（`MCP`） */
  readonly boundary: string
  /** アクターの名前（`エージェント`） */
  readonly actor: string
  /** 入口のコードの、ファイルかフォルダ（設定のファイルのあるフォルダから見た道） */
  readonly files: readonly string[]
}

/** 規約の写し（SPEC 8.3 節。`robustive rules sync`） */
export interface RobustiveRules {
  /** 写し先のフォルダ（設定のファイルのあるフォルダから見た道）。既定は `.claude/rules` */
  readonly out?: string
  /** 規約の種類ごとの、写しの頭の `paths:` の指定。書いたとおりに写す */
  readonly paths?: {
    readonly typescript?: readonly string[]
    /** Java の規約の写し（`robustive-java.md`）の `paths:`。code.backend が "java" のときだけ使う */
    readonly java?: readonly string[]
    /**
     * 定義のための規約の写し（`robustive-definitions.md`）の `paths:`。書かなければ、`usecases` がフォルダなら、その下の
     * 全部の `.ts`、ファイルの並びなら、その並び
     */
    readonly definitions?: readonly string[]
  }
}

/**
 * 設定の `subjects.actors` の表の、物で書いた値（SPEC 4.12 節。specifications/authorizations.md の 7 節）。
 * `signsInAs` を書いた種別が、サインインしていない人（断られたら 401 で、行き先のゴールへ）。値は、サインインすると、なる種別
 * （表の鍵 1 つか、鍵の並び）。どの値にも書かなければ、表に `nobody` と `authenticatedUser` があるとき、その対と読む
 */
export interface RobustiveActor {
  /** 図の名前（文字で書いたときの値と同じ意味） */
  readonly name: string
  /** サインインすると、なる種別（表の鍵 1 つか、鍵の並び） */
  readonly signsInAs?: string | readonly string[]
}

/**
 * 主語の一覧に足すもの（SPEC 4.10 節）。既定の一覧（アクター: `ユーザ`、`user`。フロントエンド: `フロントエンド`、
 * `frontend`。バックエンド: `バックエンド`、`backend`。システム: `システム`、`system`）に、足される
 */
export interface RobustiveSubjects {
  /**
   * アクター。主語の並び（`["エージェント", "PMO"]`）か、`static authorizations` の鍵 → 名前の表
   * （`{ member: "会員", librarian: "司書" }`。SPEC 4.12.1 節）。表の名前は、図のアクターの名前になり（表に無い鍵は、
   * 鍵のまま）、アクターの主語にも足される。表の値は、物（`{ name, signsInAs }`。RobustiveActor）でも書ける
   */
  readonly actors?: readonly string[] | Readonly<Record<string, string | RobustiveActor>>
  /** フロントエンド */
  readonly frontend?: readonly string[]
  /** バックエンド */
  readonly backend?: readonly string[]
  /** 動く側を言わない、システム（`アプリ`）。architecture が standalone のプロダクトで書く */
  readonly system?: readonly string[]
}

/** 試験の雛形の置き場（SPEC 8.6 節）。省いた欄は、既定の道 */
export interface RobustiveCodeTests {
  /** バックエンドの試験のフォルダ。既定は `src/implementation/test/backend`。`false` なら、バックエンドの試験の骨組みを作らない */
  readonly backend?: string | false
  /** フロントの試験のフォルダ。既定は `src/implementation/test/frontend-shared`。`false` なら、フロントの試験の骨組みを作らない */
  readonly frontend?: string | false
  /**
   * 振る舞いの試験の骨組み（`<ドメイン>/<ユースケース>.behavior.spec.ts`。SPEC 8.9 節）のフォルダ。既定は
   * `src/implementation/test/behavior`。`false` なら、作らない。バックエンドが TypeScript のときだけ
   */
  readonly behavior?: string | false
  /** 振る舞いの試験の支え（`useScenarioRunner` と `todo` を書き出す）のファイル。既定は `src/implementation/test/support/scenario.ts` */
  readonly scenarioSupport?: string
}

/** バックエンドが Java のときに読む、定義の置き場（SPEC 8.7 節）。省いた欄は、既定の道 */
export interface RobustiveCodeDefinitions {
  /**
   * ユースケースの一覧（`requirements`）のファイル。既定は、道具が作る表（設定の `usecases` のフォルダの直下の
   * `requirements.generated.ts`。SPEC 8.8 節）
   */
  readonly requirements?: string
  /** 指示の型のファイル。既定は `src/domain/usecases/directive.ts` */
  readonly directive?: string
  /**
   * 前の、権限の表のファイル。もう読まない（だれが始められるかは、Scenario のクラスの `static authorizations`。SPEC 4.12 節、
   * 8.7 節）。書いてあれば、バックエンドが Java の `scaffold` と `check` が、読まなくなったことを 1 行で知らせる
   */
  readonly authorization?: string
}

/** バックエンドが Java のときの、中立の形と、Java の置き場とパッケージ（SPEC 8.7 節）。省いた欄は、既定の値 */
export interface RobustiveCodeJava {
  /** 中立の形（JSON）のファイル。既定は `contract/scenes.json` */
  readonly contract?: string
  /** プロダクトのパッケージの根。既定は `prototype` */
  readonly basePackage?: string
  /** 実行の仕組みのパッケージ。既定は `robustive` */
  readonly runtimePackage?: string
  /** domain の生成物のフォルダ（道具が持つ層）。既定は `java/domain/src/generated/java` */
  readonly domainGenerated?: string
  /** domain の手で書くフォルダ（証拠の型の、手書きのクラスの骨組み。SPEC 8.7.1 節）。既定は `java/domain/src/main/java` */
  readonly domainMain?: string
  /** implementation の生成物のフォルダ（道具が持つ層）。既定は `java/implementation/src/generated/java` */
  readonly implementationGenerated?: string
  /** implementation の手で書くフォルダ（振る舞いの骨組み）。既定は `java/implementation/src/main/java` */
  readonly implementationMain?: string
  /** implementation の試験のフォルダ（試験の骨組み）。既定は `java/implementation/src/test/java` */
  readonly implementationTest?: string
  /**
   * プロダクトのアクターの型の、パッケージつきの名前（たとえば `prototype.domain.actors.Actor`）。書けば、振る舞いの枠が、
   * アクターをこの型に狭めてから、手書きのクラスの作り方に渡す。既定は、無し（実行の仕組みの `Actor` のまま渡す）
   */
  readonly actorType?: string
}

/** 雛形の置き場と、バックエンドの言語（SPEC 8.6 節、8.7 節。`robustive scaffold`）。道は、設定のファイルのあるフォルダから見たもの */
export interface RobustiveCode {
  /** バックエンドの言語。既定は `"typescript"`。`"java"` なら、`project` が要る */
  readonly backend?: "typescript" | "java"
  /** バックエンドが Java のときに読む、定義の置き場 */
  readonly definitions?: RobustiveCodeDefinitions
  /** バックエンドが Java のときの、中立の形と、Java の置き場とパッケージ */
  readonly java?: RobustiveCodeJava
  /** behavior のフォルダ。既定は `src/implementation/shared/behaviors` */
  readonly behaviors?: string
  /** バックエンドの choreography のフォルダ。既定は `src/implementation/backend/choreographies` */
  readonly backendChoreographies?: string
  /** フロントの choreography のフォルダ。既定は `src/implementation/frontend-shared/choreographies` */
  readonly frontendChoreographies?: string
  /** 試験のフォルダの組か、`"beside"`（choreography の隣に `<ユースケース>.choreography.spec.ts`） */
  readonly tests?: RobustiveCodeTests | "beside"
  /**
   * 雛形が、ほかのファイルを読み込む書き方。既定は `"relative"`（出すファイルの置き場からの相対の道。別名が要らない）。
   * `"alias"` は、prototype-boilerplate の別名（`@domain/…`、`@shared/…`、`@frontend-shared/…`）
   */
  readonly imports?: "relative" | "alias"
  /**
   * バックエンドの口（ファイルかフォルダ）。`CLAUDE.md` の節の、フォルダの形の表のためだけ（雛形は使わない）。省けば、
   * 土台の既定の道（`src/implementation/backend/usecaseApi.ts`）を、そのファイルがあるときだけ出す
   */
  readonly backendApi?: string
  /** 要求から、アクターを決める所（ファイル）。`CLAUDE.md` の節の表のためだけ。既定は無い（書いたときだけ、行が出る） */
  readonly actorResolver?: string
}

/**
 * 画面のまとまり（Web、スマホなど）ごとの、図の読み方（SPEC 8.2.1 節）。図は `<out>/<environment の名前>` に出す。
 * 道は、設定のファイルのあるフォルダから見たもの
 */
export interface RobustiveEnvironment {
  /** 頭の `source` のあとに、足して読むフォルダかファイル */
  readonly source?: readonly string[]
  /** 頭の `entries` のあとに、足す入口 */
  readonly entries?: readonly RobustiveEntry[]
  /** 画面の一覧の値の名前。書けば、頭の `views` の代わりに使う */
  readonly views?: string
  /** 始める関数の名前。書けば、頭の `trigger` の代わりに使う */
  readonly trigger?: string
  /** 移る関数の名前。書けば、頭の `navigate` の代わりに使う */
  readonly navigate?: string
  /**
   * この environment の図に出さないもの。`"<ドメイン>"`（ドメインごと）か、`"<ドメイン>/<ユースケース>"`（ドメインの無い
   * ユースケースは `"<ユースケース>"`）。書かなければ、全部が出る
   */
  readonly exclude?: readonly string[]
}

/**
 * プロジェクトを分けた形の、3 つの根（SPEC 8.11 節）。どれも、設定のファイルのあるフォルダから見た、相対の道。
 * 書けば、省いた欄の既定の道が、それぞれの根から決まる
 */
export interface RobustiveProjects {
  /**
   * TypeScript のプロジェクト（フロントと BFF）の根。フロントが 2 つ以上なら、根 → そのフロントのアクターの種別
   * （`static authorizations` の鍵）の並びの物（`{ "user-frontend": ["userGuest", "user"], … }`）。種別が 1 つでも並ぶ
   * ユースケースが、そのフロントのもの
   */
  readonly frontend: string | Readonly<Record<string, readonly string[]>>
  /** Java のプロジェクトの根（根に domain/、implementation/） */
  readonly backend: string
  /** 定義（src/domain）、中立の形（scenes.json）、図の根 */
  readonly contract: string
}

/** 設定。道は、設定のファイルのあるフォルダから見たもの */
export interface RobustiveConfig {
  /**
   * 言語（SPEC 8.10 節）。`"ja"`（既定）か `"en"`。`init` が作る設定の、アクターの名前と、CLAUDE.md の節に使う
   */
  readonly language?: "ja" | "en"
  /**
   * 定義のある所。フォルダなら、直下の `.ts` のうち定義のあるものを `out` へ、直下のフォルダ（ドメイン）の
   * 直下の `.ts` のうち定義のあるものを `out/<ドメイン>` へ出す。ファイルの並びなら、その全部を `out` へ出す。
   * `projects` を書けば省ける（既定は `<projects.contract>/src/domain/usecases`）。書かなければ、必須
   */
  readonly usecases?: string | readonly string[]
  /**
   * 図を出すフォルダ（`--out`。ドメインがあれば `--root`）。`projects` を書けば省ける（既定は
   * `<projects.contract>/diagrams`）。書かなければ、必須
   */
  readonly out?: string
  /** behavior、choreography、画面のコードのフォルダかファイル（`--source`） */
  readonly source?: readonly string[]
  /** 使う側の `tsconfig.json`（`--project`） */
  readonly project?: string
  /** 画面の外の入口（`--entry`） */
  readonly entries?: readonly RobustiveEntry[]
  /** 図の横幅の上限（`--max-width`。0 で上限なし） */
  readonly maxWidth?: number
  /** 始める関数の名前（`--trigger`） */
  readonly trigger?: string
  /** 移る関数の名前（`--navigate`） */
  readonly navigate?: string
  /** 画面の一覧の値の名前（`--views`） */
  readonly views?: string
  /** 規約の写し先と、`paths:` の指定（`robustive rules sync`／`rules check`） */
  readonly rules?: RobustiveRules
  /**
   * プロダクトの作り（SPEC 4.10 節）。`"client-server"` なら、システムのシーンは `フロントエンドは…`／`バックエンドは…` と
   * 書き分ける（`システムは…` は誤り）。`"standalone"` なら、`システムは…` と書く（`フロントエンドは…`／`バックエンドは…` は
   * 誤り）。省ける（`"standalone"`）。code.backend が `"java"` なら、`"client-server"` と書く
   */
  readonly architecture?: "client-server" | "standalone"
  /** 主語の一覧に足すもの（シーンの名前の、だれがするか） */
  readonly subjects?: RobustiveSubjects
  /** 雛形の置き場と、バックエンドの言語（`robustive scaffold`）。省ける（既定の道を使う。バックエンドは TypeScript） */
  readonly code?: RobustiveCode
  /**
   * 画面のまとまりごとの、図の読み方（鍵が名前。小文字の英字で始まり、小文字の英字、数字、`-` だけ）。書けば、
   * visualize、update、check は、environment ごとに、`<out>/<名前>` へ図を作る。省ける
   */
  readonly environments?: Readonly<Record<string, RobustiveEnvironment>>
  /**
   * プロジェクトを分けた形（SPEC 8.11 節）の、3 つの根（`{ frontend, backend, contract }`）。書けば、省いた欄の既定の道が、
   * それぞれの根から決まる（書いた欄は、設定のファイルのあるフォルダから見た道のまま）。`code.backend` が `"java"` のときだけ
   * 書ける。省ける
   */
  readonly projects?: RobustiveProjects
}

/** 設定を、そのまま返す（型の検査のため） */
export function defineConfig(config: RobustiveConfig): RobustiveConfig {
  return config
}
