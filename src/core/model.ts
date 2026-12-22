/**
 * 読む所（src/read）が作り、置く・描く所（src/core）が受け取る、定義の形。
 * 何にも寄らない、ただのデータ（SPEC D-9）。
 */

export type Course = "basics" | "alternatives" | "goals"

export const COURSES: readonly Course[] = ["basics", "alternatives", "goals"]

/**
 * シーンの名前の主語の種類（SPEC 4.10 節）。
 * - user: 画面から操作するアクター（`ユーザ`、`user`）
 * - actor: ほかのアクター（既定の `サービス`、`service` と、設定で足した `エージェント`）。入口のデータにあれば
 *   操作、無ければ、アクターから直に
 * - frontend、backend、system: コントロール
 * - unknown: 一覧に無い主語と、主語の形の無い名前。今までどおりに読む
 */
export type Subject = "user" | "actor" | "frontend" | "backend" | "system" | "unknown"

/** シーンの引数のうち、`@entity` の印が付いたもの（SPEC 4.5 節） */
export interface EntityRef {
  /** 図に出す名前（タグのあとの文字。無ければ引数の名前） */
  readonly name: string
  /** 引数の名前 */
  readonly param: string
}

export interface SceneDef {
  readonly course: Course
  /** シーンの鍵（型の項目の名前、そのまま） */
  readonly key: string
  /** 初めの `場合_` の `_` より前（`アカウントがない場合`。英語の形は、初めの `_` より前）。無ければ null */
  readonly condition: string | null
  /** 条件を除いた残り（英語の形の名前は、図に出す文字にしたもの。SPEC 4.10 節） */
  readonly body: string
  readonly subject: Subject
  /**
   * 主語の名前（一覧にあれば、一覧に書いた文字。無ければ、名前の中の文字）。主語の形が無ければ null。
   * 省けば、日本語の名前の `は` の前（今までの読み方）
   */
  readonly subjectName?: string | null
  /** `@actor` */
  readonly actor: string | null
  /** `@boundary` */
  readonly boundary: string | null
  /** `@next`（書かれた順。このシーンの次のシーン。SPEC 4.7 節） */
  readonly next: readonly string[]
  /** `@from`（やめた注記。書かれた順。線は引かず、警告だけを出す。SPEC 4.7 節）。省けば、無い */
  readonly from?: readonly string[]
  /** 引数の `@entity`（書かれた順） */
  readonly entities: readonly EntityRef[]
  /** 値を受けるシーン（`withValues<T>()`）か。省けば、受けない */
  readonly takesValues?: boolean
}

/** 定義のファイルの、Scenario のクラス（`static scenes = <この定義の名前>` を持つクラス。SPEC 4.12 節） */
export interface ScenarioClassDef {
  /** クラスの名前 */
  readonly name: string
  /** `static` の `authorizations` があるか（値の書き方は、見ない。get で書いたものも、ある） */
  readonly authorizations: boolean
  /**
   * `static authorizations` の中身（SPEC 4.12 節）: 種別ごと（書かれた順）の、始められるシーンの鍵。物の書き方で、じかに
   * 書いてあって、読めたときだけ。無いか、読めなければ、省く。その Scenes のそのコースに無い名前は、含めない
   */
  readonly grants?: readonly AuthorizationGrant[]
  /** `static authorizations` があるが、中身を読めない（物の書き方で、じかに書いていない）。省けば、読めたか、無い */
  readonly unreadable?: boolean
}

/** `static authorizations` の、1 つの種別の行（SPEC 4.12 節） */
export interface AuthorizationGrant {
  /** アクターの種別（鍵） */
  readonly kind: string
  /** basics の並びの、シーンの鍵（書かれた順） */
  readonly basics: readonly string[]
  /** alternatives の並びの、シーンの鍵（書かれた順） */
  readonly alternatives: readonly string[]
}

export interface UsecaseDef {
  /** 図の名前（`SignInScenes` → `signIn`） */
  readonly name: string
  /** 型の名前（`SignInScenes`） */
  readonly typeName: string
  /** basics、alternatives、goals の順。各コースの中は、書かれた順 */
  readonly scenes: readonly SceneDef[]
  /**
   * 同じファイルの、この定義を `static scenes` に持つクラス（ファイルの順。SPEC 4.12 節）。省けば、無い（クラスの無い
   * 定義は、見ない）
   */
  readonly scenarioClasses?: readonly ScenarioClassDef[]
  /**
   * `static authorizations` の鍵に付ける、図の名前（SPEC 4.12.1 節。設定の `subjects.actors` の表。書いた順）。省けば、
   * 無い（鍵のまま出す）
   */
  readonly actorNames?: readonly (readonly [string, string])[]
}

/**
 * コードから読んだこと（SPEC 4.3 節から 4.6 節）。読む所（src/read）が作り、組み立てが受け取る。
 * シーンは、すべて鍵（定義の項目の名前）で指す。並びは、読んだ順（ファイルの名前の順）で、重なり無し。
 */
export interface UsecaseFacts {
  /** behavior から読んだつながり（from のシーンの処理が、to のシーンを返す） */
  readonly transitions: readonly { readonly from: string; readonly to: string }[]
  /**
   * コードから読んだ、シーンを始めるファイルの名前（拡張子を除く）。
   * screen は、画面のファイル（`.vue`、`.tsx`）か。画面でない所は、バウンダリにしない（SPEC 4.4 節）。
   * 画面の一覧からたどれたときは、boundary が `Boundaries` の名前、key が その鍵（記号の id に使う）
   */
  readonly triggers: readonly {
    readonly scene: string
    readonly boundary: string
    readonly screen: boolean
    readonly key?: string
    /** `Boundaries` の鍵の並びでの順（同じ操作を始める画面を、まとめるときの順。SPEC 5.1 節） */
    readonly order?: number
  }[]
  /** goals の処理から読んだ、移る先の画面の名前 */
  readonly navigations: readonly { readonly goal: string; readonly boundary: string }[]
  /** 型の宣言の `@entity` から読んだエンティティ */
  readonly entities: readonly { readonly scene: string; readonly entity: EntityRef }[]
  /**
   * コード（`--source`）を読んだか。読んだのに、始める呼び出しも `@boundary` も無い `ユーザは` のシーンは、
   * 画面から呼ばれていない操作として、誤りの形で出す（SPEC 5.2 節）。無ければ、読んでいない
   */
  readonly sourceRead?: boolean
  /**
   * 画面の外の入口（`--entry`）から読んだ、入るシーン（SPEC 4.4.1 節）。読んだ順、重なり無し。
   * 図では、アクター → バウンダリ → 入るシーン
   */
  readonly entries?: readonly FactEntry[]
}

/** 画面の外の入口の 1 つ（SPEC 4.4.1 節） */
export interface FactEntry {
  /** 入るシーンの鍵 */
  readonly scene: string
  /** 入口のバウンダリの名前（`MCP`） */
  readonly boundary: string
  /** 入口のアクターの名前（`エージェント`） */
  readonly actor: string
}

export const NO_FACTS: UsecaseFacts = {
  transitions: [],
  triggers: [],
  navigations: [],
  entities: []
}

export type NodeKind = "actor" | "boundary" | "control" | "entity"

/** 図の記号 */
export interface DiagramNode {
  /** `actor:<名前>`、`boundary:<名前>`、`control:<コース>/<シーンの鍵>`、`entity:<名前>`（SPEC 5 節） */
  readonly id: string
  readonly kind: NodeKind
  /** 記号の名前（ふつうは記号の下に出す） */
  readonly label: string
  /** エンティティ: 共有するコントロールの id（UTF-16 の符号の順。SPEC 5 節の `for`） */
  readonly for?: readonly string[]
  /** 名前を記号の上に出すか（下の名前の上を線が通るとき。置いたあとの探しが決める。SPEC 6.6 節） */
  readonly labelAbove?: boolean
  /**
   * 名前を記号の右か左に出すか（上と下のどちらでも線が通るとき。置いたあとの探しが決める）。
   * labelAbove とは、どちらか 1 つ
   */
  readonly labelSide?: LabelSide
  /**
   * 誤りとして、記号と名前を赤で描くか（SPEC 5.2 節。入る線の無いシーンと、画面から呼ばれていない操作の
   * 「呼び出し箇所なし」のバウンダリ）
   */
  readonly error?: boolean
}

/** 名前を、記号の横に出す側 */
export type LabelSide = "left" | "right"

/** 図の線 */
export interface DiagramEdge {
  /** `<元の id>-><先の id>` */
  readonly id: string
  readonly from: string
  readonly to: string
  /** 線の中ほどに出す文字（行ごと）。無ければ空 */
  readonly labels: readonly string[]
  /** 基本コースの線（緑）か */
  readonly basics: boolean
  /** 矢印を付けるか（エンティティへの線には付けない） */
  readonly arrow: boolean
}

export interface Diagram {
  readonly usecase: string
  /**
   * id の順。組み立ての段では、エンティティを含まない（エンティティの記号は、置き方で組み分けて決まる）。
   * 置き方のあと（layoutDiagram の結果）では、エンティティを含む
   */
  readonly nodes: readonly DiagramNode[]
  /** id の順。nodes と同じく、組み立ての段では、エンティティへの線を含まない */
  readonly edges: readonly DiagramEdge[]
  /** 置く順（初めの置き方で使う。出力には出さない） */
  readonly placementOrder: readonly PlacementStep[]
  /**
   * `static authorizations` の鍵から作ったアクターの id と、前の決め方（主語、`@actor`、入口の名前）で付くはずだった id
   * （足した順。SPEC 4.12.1 節）。今の図に新しい id が無ければ、前の id の位置を引き継ぐ。出力には出さない。省けば、無い
   */
  readonly formerIds?: readonly (readonly [string, string])[]
}

export type Direction = "right" | "rightDown" | "leftDown" | "down" | "left" | "up"

/**
 * 初めの置き方の手がかり。
 * - node: どの記号を、どの記号の近くに置くか
 * - entity: コントロールが、エンティティ（名前）を使う。共有するか、分けるかは、置き方が決める（SPEC 4.5 節）
 */
export type PlacementStep =
  | {
      readonly kind: "node"
      readonly id: string
      /** 近くに置きたい、すでに置いた記号。無ければ null */
      readonly anchor: string | null
      /** 置きたい向き */
      readonly direction: Direction
      /**
       * 基本コースの並び（SPEC 6.2 節の行、6.5 節の段）の記号か。置いたあとの直しでは、動かさない。
       * 並びでない記号には、付けない
       */
      readonly main?: true
      /**
       * 新しい行を、左から始める記号か（SPEC 6.2 節。基本コースの 2 つめからの操作の、初めの記号）。
       * 行は、それまでに置いたものの下。付けるのは、基本コースの並びの記号だけ
       */
      readonly row?: true
    }
  | {
      readonly kind: "entity"
      /** エンティティの名前 */
      readonly name: string
      /** 使うコントロールの id */
      readonly control: string
    }

/** 升（列、行） */
export type Cell = readonly [number, number]

/**
 * 置き方（SPEC 6.1 節、7.1 節）。格子は、細かい升。記号は 2 × 2、線の文字は 横 2 × 縦（行の数による）を占める。
 * 位置は、占める升の左上。
 */
export interface Layout {
  /** 細かい升の大きさ（幅、高さ） */
  readonly cell: readonly [number, number]
  /** 細かい升の、列の数、行の数 */
  readonly size: readonly [number, number]
  /** 記号の id から、左上の升 */
  readonly at: ReadonlyMap<string, Cell>
  /** 線の文字の id（`label:<線の id>`）から、線の上の割合 t（元の記号の縁が 0、先の記号の縁が 1。SPEC 7.1 節） */
  readonly t: ReadonlyMap<string, number>
}

/** 文字の並びを、環境に寄らない順で比べる（UTF-16 の符号の順） */
export function compareStrings(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0
}

/** 分けた形のアクターの id の、行の番号の前の印（`actor:<名前>#<n>`。SPEC 6.2 節） */
export const ACTOR_ROW_MARK = "#"

/** 分けた形の、2 つめからの行のアクターの id か（`actor:<名前>#<n>`、n は 2 から）。そうなら、1 つめの id */
export function actorBaseOf(id: string): string | null {
  const m = /^(actor:.*)#([0-9]+)$/.exec(id)
  if (!m || m[1] === undefined || m[2] === undefined || Number(m[2]) < 2) return null
  return m[1]
}

/**
 * 入る元ごとに分けた、終わりのシーンの記号（SPEC 5.5 節）の id か。そうなら、1 つめ（まとめた形）の id。
 * コントロールは `control:<コース>/<鍵>#<n>`、その先のバウンダリは、シーンごとのバウンダリ（「（元の画面）」）なら
 * `boundary:<コース>/<鍵>#<n>`、名前で分け合うバウンダリ（移る先の画面）なら `boundary:<名前>@<コース>/<鍵>#<n>`。
 * n は 2 から
 */
export function endBaseOf(id: string): string | null {
  const m = /^((?:control|boundary):.*)#([0-9]+)$/.exec(id)
  if (!m || m[1] === undefined || m[2] === undefined || Number(m[2]) < 2) return null
  const base = m[1]
  if (base.startsWith("boundary:")) {
    const at = base.lastIndexOf("@")
    if (at >= 0 && /^(basics|alternatives|goals)\//.test(base.slice(at + 1))) {
      return base.slice(0, at)
    }
  }
  return base
}

/** 分けた記号（アクターの行ごと、終わりのシーンの入る元ごと）の id なら、1 つめの id。そうでなければ null */
export function copyBaseOf(id: string): string | null {
  return actorBaseOf(id) ?? endBaseOf(id)
}
