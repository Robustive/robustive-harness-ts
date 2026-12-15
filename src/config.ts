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
  /** 言語ごとの、写しの頭の `paths:` の指定。書いたとおりに写す */
  readonly paths?: {
    readonly typescript?: readonly string[]
  }
}

/**
 * 主語の一覧に足すもの（SPEC 4.10 節）。既定の一覧（アクター: `ユーザ`、`user`。フロントエンド: `フロントエンド`、
 * `frontend`。バックエンド: `バックエンド`、`backend`。システム: `システム`、`system`）に、足される
 */
export interface RobustiveSubjects {
  /** アクター（`エージェント`、`PMO`） */
  readonly actors?: readonly string[]
  /** フロントエンド */
  readonly frontend?: readonly string[]
  /** バックエンド */
  readonly backend?: readonly string[]
}

/** 試験の雛形の置き場（SPEC 8.6 節）。省いた欄は、既定の道 */
export interface RobustiveCodeTests {
  /** バックエンドの試験のフォルダ。既定は `src/implementation/test/backend` */
  readonly backend?: string
  /** フロントの試験のフォルダ。既定は `src/implementation/test/frontend-shared` */
  readonly frontend?: string
}

/** 雛形の置き場（SPEC 8.6 節。`robustive scaffold`）。道は、設定のファイルのあるフォルダから見たもの */
export interface RobustiveCode {
  /** behavior のフォルダ。既定は `src/implementation/shared/behaviors` */
  readonly behaviors?: string
  /** バックエンドの choreography のフォルダ。既定は `src/implementation/backend/choreographies` */
  readonly backendChoreographies?: string
  /** フロントの choreography のフォルダ。既定は `src/implementation/frontend-shared/choreographies` */
  readonly frontendChoreographies?: string
  /** 試験のフォルダの組か、`"beside"`（choreography の隣に `<ユースケース>.choreography.spec.ts`） */
  readonly tests?: RobustiveCodeTests | "beside"
}

/** 設定。道は、設定のファイルのあるフォルダから見たもの */
export interface RobustiveConfig {
  /**
   * 定義のある所。フォルダなら、直下の `.ts` のうち定義のあるものを `out` へ、直下のフォルダ（ドメイン）の
   * 直下の `.ts` のうち定義のあるものを `out/<ドメイン>` へ出す。ファイルの並びなら、その全部を `out` へ出す
   */
  readonly usecases: string | readonly string[]
  /** 図を出すフォルダ（`--out`。ドメインがあれば `--root`） */
  readonly out: string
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
  /** 主語の一覧に足すもの（シーンの名前の、だれがするか） */
  readonly subjects?: RobustiveSubjects
  /** 雛形の置き場（`robustive scaffold`）。省ける（既定の道を使う） */
  readonly code?: RobustiveCode
}

/** 設定を、そのまま返す（型の検査のため） */
export function defineConfig(config: RobustiveConfig): RobustiveConfig {
  return config
}
