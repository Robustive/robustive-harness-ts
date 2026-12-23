import type { Scenes } from "@lib/robustive"

/**
 * 見本のための、入口（フロントからバックエンドへ渡す所）の最小の型。型の検査が通るだけで、動かない。
 * 形は、init が置く土台の `endpoints.ts` と同じ（表は、コースで分ける。SPEC 8.6 節）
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

/** 入口ごとの、生の値を受ける処理（コースごと。入口の無いコースは、書かない） */
export type EndpointHandlers<Z extends Scenes, E> = {
  readonly [C in EntryCourse as [EntryNamesIn<Z, E, C>] extends [never] ? never : C]: {
    readonly [K in EntryNamesIn<Z, E, C>]: (raw: unknown) => Promise<unknown>
  }
}

/** 入口を持つ振る舞い */
export type WithEndpoints<B, Z extends Scenes, E> = B & {
  readonly endpoints: EndpointHandlers<Z, E>
}
