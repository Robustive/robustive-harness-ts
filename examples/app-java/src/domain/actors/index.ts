import type { MemberId } from "@domain/models/book"

/** アクターの種別（Scenario のクラスの static authorizations の鍵） */
export const ActorKind = {
  nobody: "nobody",
  /** 図書館の会員 */
  member: "member",
  /** 司書 */
  librarian: "librarian",
  /** 毎朝のタイマー（画面を持たない） */
  scheduler: "scheduler"
} as const

export type ActorKind = (typeof ActorKind)[keyof typeof ActorKind]

/** ユースケースを始めるもの（会員と司書は、会員の id（会員の札）を持つ） */
export type Actor =
  | { readonly kind: typeof ActorKind.nobody }
  | { readonly kind: typeof ActorKind.member; readonly memberId: MemberId }
  | { readonly kind: typeof ActorKind.librarian; readonly memberId: MemberId }
  | { readonly kind: typeof ActorKind.scheduler }
