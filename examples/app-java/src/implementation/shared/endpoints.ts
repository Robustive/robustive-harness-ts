import type { Actor } from "@domain/actors"
import type { Scenes } from "@lib/robustive"

/**
 * 見本のための、入口（フロントからバックエンドへ渡す所）の最小の型。型の検査が通るだけで、動かない。
 * 形は、init が置く土台の `endpoints.ts` と同じ（表は、コースで分ける。入口の関数は、確かめる前の値と、そのシーンを
 * 始められるアクターを受ける。SPEC 8.6 節）
 */

/** 入口になれるコース */
type EntryCourse = "basics" | "alternatives"

/** 入口の名前（basics か alternatives のシーンの名前） */
type EntryNames<Z extends Scenes> = keyof Z["basics"] | keyof Z["alternatives"]

/** 入口の型: 入口のシーンの名前 → 画面が送る値 */
export type Endpoints<
  Z extends Scenes,
  E extends { [K in keyof E]: K extends EntryNames<Z> ? object : never }
> = E

/** 入口の型 E の名前のうち、コース C にあるもの */
type EntryNamesIn<Z extends Scenes, E, C extends EntryCourse> = Extract<keyof E, keyof Z[C]>

/** 宣言 T（`static authorizations` の型）で、コース C のシーン S を始められる種別 */
type EntryKinds<T, C extends EntryCourse, S> = {
  [K in keyof T]: T[K] extends { readonly [P in C]: readonly (infer N)[] }
    ? S extends N
      ? K
      : never
    : never
}[keyof T]

/** 宣言 T で、コース C のシーン S を始められるアクター（種別で絞った型） */
type EntryActor<T, C extends EntryCourse, S> = Extract<
  Actor,
  { readonly kind: EntryKinds<T, C, S> }
>

/** 入口ごとの、生の値とアクターを受ける処理（コースごと。入口の無いコースは、書かない） */
export type EndpointHandlers<Z extends Scenes, E, T> = {
  readonly [C in EntryCourse as [EntryNamesIn<Z, E, C>] extends [never] ? never : C]: {
    readonly [K in EntryNamesIn<Z, E, C>]: (
      raw: unknown,
      actor: EntryActor<T, C, K>
    ) => Promise<unknown>
  }
}

/** 入口を持つ振る舞い（T は、Scenario のクラスの宣言の型 `typeof XxxScenario.authorizations`） */
export type WithEndpoints<B, Z extends Scenes, E, T> = B & {
  readonly endpoints: EndpointHandlers<Z, E, T>
}
