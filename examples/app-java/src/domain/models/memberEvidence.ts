import type { Evidence } from "@robustive/robustive-harness-ts"
import type { Actor } from "@domain/actors"
import type { MemberId } from "@domain/models/book"

/**
 * 会員を確かめた証拠（バックエンドが、アクターから会員を引いて確かめた所だけが作る）。項目は、確かめた会員の id
 */
export type MemberReadAccess = Evidence<"MemberRead", { readonly memberId: MemberId }>

/**
 * 証拠を作る（証拠は、ここでしか作らない。入口では作らない）。生の id を受けず、アクターを受けて、自分で確かめる。
 * 会員か司書のときだけ、その会員の id で作る。ほかのアクター（だれでもない人、タイマー）には、null を返す
 */
export const memberReadAccessOf = (actor: Actor): MemberReadAccess | null => {
  switch (actor.kind) {
    case "member":
    case "librarian":
      return { memberId: actor.memberId } as MemberReadAccess
    default:
      return null
  }
}
