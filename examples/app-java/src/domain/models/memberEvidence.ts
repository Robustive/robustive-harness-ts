import type { Evidence } from "robustive-harness-ts"
import type { MemberId } from "@domain/models/book"

/**
 * 会員を確かめた証拠（バックエンドが、アクターから会員を引いて確かめた所だけが作る）。項目は、確かめた会員の id
 */
export type MemberReadAccess = Evidence<"MemberRead", { readonly memberId: MemberId }>

/** 会員を確かめた所だけが呼ぶ（証拠は、ここでしか作らない。入口では作らない） */
export const memberReadAccessOf = (memberId: MemberId): MemberReadAccess =>
  ({ memberId }) as MemberReadAccess
