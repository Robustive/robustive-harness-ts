import type { Scenes } from "@lib/robustive"

/**
 * 見本のための、入口（フロントからバックエンドへ渡す所）の最小の型。型の検査が通るだけで、動かない
 */

/** 入口の名前（basics か alternatives のシーンの名前） */
type EntryNames<Z extends Scenes> = keyof Z["basics"] | keyof Z["alternatives"]

/** 入口の型: 入口のシーンの名前 → 画面が送る値 */
export type Endpoints<
  Z extends Scenes,
  E extends { [K in keyof E]: K extends EntryNames<Z> ? object : never }
> = E

/** 入口ごとの、生の値を受ける処理 */
export type EndpointHandlers<E> = { readonly [K in keyof E]: (raw: unknown) => Promise<unknown> }

/** 入口を持つ振る舞い */
export type WithEndpoints<B, Z extends Scenes, E> = B & {
  readonly scenes?: Z
  readonly endpoints: EndpointHandlers<E>
}
