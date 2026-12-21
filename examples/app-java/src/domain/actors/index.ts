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

/** ユースケースを始めるもの */
export type Actor = { readonly kind: ActorKind }
