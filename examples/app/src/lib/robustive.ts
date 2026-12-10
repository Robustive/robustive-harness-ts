/**
 * 見本のための、Robustive-ts の最小の型（`@robustive/robustive-ts` には寄らない）。型の検査が通るだけで、動かない。
 */
export type Empty = Record<string, never>

export type Course = "basics" | "alternatives" | "goals"

type Args<T> = T extends Empty ? [] : [T]

/** シーンを作る関数の表（`R.shop.placeOrder.basics.X(…)`、`scenario.basics.X(…)`） */
export type Starters<S extends Record<Course, object>> = {
  readonly [C in Course]: { readonly [K in keyof S[C]]: (...args: Args<S[C][K]>) => Context<S> }
}

/** シーンの鍵の表（`R.shop.placeOrder.keys.basics.X`） */
export type Keys<S extends Record<Course, object>> = {
  readonly [C in Course]: { readonly [K in keyof S[C]]: K }
}

export type Context<S> = { readonly scenes: S; readonly scene: string }

export type Usecase<S extends Record<Course, object>> = Starters<S> & { readonly keys: Keys<S> }

export type Scenario<S extends Record<Course, object>> = Starters<S> & {
  just(context: Context<S>): Promise<Context<S>>
}

type Handler<S> = () => Promise<Context<S>> | Context<S>

/** シーンの鍵ごとの処理の表 */
export type Behavior<S extends Record<Course, object>> = {
  readonly [K in keyof S["basics"] | keyof S["alternatives"]]?: Handler<S>
}

/** goals の鍵ごとの、フロントの処理の表 */
export type Mutation<S extends Record<Course, object>> = {
  readonly [K in keyof S["goals"]]?: () => void
}

export interface Helpers {
  trigger<S>(context: Context<S>): Promise<void>
  navigateTo(
    boundary: { readonly name: string; readonly path: string },
    options?: { replace?: boolean }
  ): void
  notify(message: string): void
}
