import type { Scenes } from "@lib/robustive"

/**
 * 見本のための、シナリオを流す所の最小の型。型の検査が通るだけで、動かない
 */

type Args<T> = keyof T extends never ? [] : [T]

/** 流れの中の 1 つのシーン */
export type Context<Z extends Scenes> = { readonly scenes: Z; readonly scene: string }

/** シーンを作る関数の表（`scenario.basics.X(…)`） */
export type Starters<Z extends Scenes> = {
  readonly [C in keyof Z]: { readonly [K in keyof Z[C]]: (...args: Args<Z[C][K]>) => Context<Z> }
}

/** 1 回の流れ（シーンを作り、次へ進む） */
export type Scenario<Z extends Scenes> = Starters<Z> & {
  just(context: Context<Z>): Promise<Context<Z>>
}

type Handler<Z extends Scenes> = () => Promise<Context<Z>> | Context<Z>

/** basics と alternatives の、シーンの鍵ごとの処理の表 */
export type Behavior<Z extends Scenes> = {
  readonly [K in keyof Z["basics"] | keyof Z["alternatives"]]: Handler<Z>
}

/** goals の鍵ごとの、フロントの処理の表 */
export type Mutation<Z extends Scenes> = {
  readonly [K in keyof Z["goals"]]: () => void
}

/** ユースケースごとの、振る舞いと、goals の処理の組 */
export type Choreography<D extends string, U extends string, Z extends Scenes, R> = {
  readonly domain?: D
  readonly usecase?: U
  readonly directive?: R
  readonly behavior: unknown
  readonly mutation?: () => Mutation<Z>
}
