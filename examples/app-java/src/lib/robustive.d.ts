/**
 * 見本のための、Robustive-ts の最小の型（`@robustive/robustive-ts` には寄らない）。型の検査が通るだけで、動かない。
 * 型の宣言のファイル（.d.ts）なので、定義を読む所は、ここの型を、外のライブラリの型として扱う
 */

/** 引数の無いシーン */
export type Empty = Record<string, never>

/** 引数の無いシーン（と、シーンの無いコース）の値 */
export declare const empty: Empty

/** 引数のあるシーンの値（`withValues<{ … }>()`。型だけを運ぶ） */
export declare function withValues<T extends object>(): T

/** Scenes の定義の形（コースごとの、シーンの名前 → 引数）。定義は `{ … } satisfies Scenes` と書く */
export type Scenes = { basics: object; alternatives: object; goals: object }

/** 判別つきの共用体（枝の名前を、項目 case に持つ） */
export type SwiftEnumCases<T> = { [K in keyof T]: { case: K } & T[K] }[keyof T]

/**
 * ユースケース（シーンの型と、指示の型）。定義のファイルで、これを継ぐクラスを作り（`static readonly scenes` に、定義の値）、
 * requirements には、そのクラスを書く（Robustive-ts 1.3.0 の形）
 */
export declare class Scenario<Z extends Scenes, D> {
  private readonly _scenes: Z
  private readonly _directive: D
}

/**
 * だれが、どの入口から始められるか（Robustive-ts 1.5.0 の形）。鍵がアクターの種別、値が、コースごとの、入口のシーンの名前の
 * 並び。Scenario を継ぐクラスに `static readonly authorizations = { … } satisfies Authorizations<XxxScenes, ActorKind>`
 * と、物の書き方で、じかに書く
 */
export type Authorizations<Z extends Scenes, Kind extends string = string> = {
  readonly [K in Kind]?: {
    readonly basics?: readonly Extract<keyof Z["basics"], string>[]
    readonly alternatives?: readonly Extract<keyof Z["alternatives"], string>[]
  }
}

/** シーンの鍵の表（`R.<domain>.<usecase>.keys.basics.X`） */
export type Keys<Z extends Scenes> = {
  readonly [C in keyof Z]: { readonly [K in keyof Z[C]]: K }
}

type ScenesOf<S> = S extends abstract new () => Scenario<infer Z, unknown> ? Z : never

/** ユースケースの一覧から作る、鍵の表（`R.<domain>.<usecase>.keys`） */
export type Usecases<R> = {
  readonly [D in keyof R]: {
    readonly [U in keyof R[D]]: { readonly keys: Keys<ScenesOf<R[D][U]>> }
  }
}

export declare function robustive<R>(requirements: R): Usecases<R>
