// 証拠の型（SPEC 8.7.1 節。decisions/044）。型だけ（実行時には、何も残らない）

/**
 * 道具の印の鍵。値は無い（型の中でだけ使う）。中立の形の読み手（src/read/contract/read.ts）は、この宣言を指す鍵を持つ型を、
 * 証拠の型として読む。名前を変えるときは、読み手も直す
 */
declare const evidenceMark: unique symbol

/**
 * 権限を確かめた証拠の型（SPEC 8.7.1 節）。項目 `Fields` に、道具の印（名前 `Name` を鍵に持つ物）を足した型。
 *
 * - ふつうの物の文字からは、作れない（作る関数が、`as` で作る）
 * - 印は、交わり（`&`）で重なる。`AccountWriteAccess = AccountReadAccess & Evidence<"AccountWrite">` は、
 *   `AccountReadAccess` を求める所に渡せる（逆は、渡せない）
 * - 名前つきの型（`export type X = Evidence<…>`）で書く。バックエンドが Java なら、`scaffold` が、sealed な interface と、
 *   手書きのクラスの骨組みを作る
 *
 * ```ts
 * import type { Evidence } from "@robustive/robustive-harness-ts"
 *
 * export type AccountReadAccess = Evidence<"AccountRead", { readonly accountId: AccountId }>
 * export type AccountWriteAccess = AccountReadAccess & Evidence<"AccountWrite">
 * ```
 */
export type Evidence<Name extends string, Fields extends object = Record<never, never>> = Fields & {
  readonly [evidenceMark]: { readonly [K in Name]: true }
}
