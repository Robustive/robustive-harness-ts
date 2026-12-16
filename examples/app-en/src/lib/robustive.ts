/**
 * The smallest Robustive-ts types for the sample (no dependency on `@robustive/robustive-ts`). They only type-check.
 */
export type Empty = Record<string, never>

export type Course = "basics" | "alternatives" | "goals"

/** Scenes の定義の形（コースごとの、シーンの名前 → 引数）。定義は `{ … } satisfies Scenes` と書く */
export type Scenes = Record<Course, object>

/** 引数の無いシーン（と、シーンの無いコース） */
export const empty: Empty = Object.freeze({}) as Empty

/** 引数のあるシーン（`withValues<{ … }>()`。型だけを運ぶ） */
export const withValues = <T extends object>(): T => Object.freeze({}) as T

type Args<T> = T extends Empty ? [] : [T]

/** Functions that make scenes (`R.account.signIn.basics.X(…)`, `scenario.basics.X(…)`) */
export type Starters<S extends Record<Course, object>> = {
  readonly [C in Course]: { readonly [K in keyof S[C]]: (...args: Args<S[C][K]>) => Context<S> }
}

/** Scene keys (`R.account.signIn.keys.basics.X`) */
export type Keys<S extends Record<Course, object>> = {
  readonly [C in Course]: { readonly [K in keyof S[C]]: K }
}

export type Context<S> = { readonly scenes: S; readonly scene: string }

export type Usecase<S extends Record<Course, object>> = Starters<S> & { readonly keys: Keys<S> }

export type Scenario<S extends Record<Course, object>> = Starters<S> & {
  just(context: Context<S>): Promise<Context<S>>
}

type Handler<S> = () => Promise<Context<S>> | Context<S>

/** A handler for each scene key */
export type Behavior<S extends Record<Course, object>> = {
  readonly [K in keyof S["basics"] | keyof S["alternatives"]]?: Handler<S>
}

/** A frontend handler for each goal key */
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
