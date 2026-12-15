/** アクターの種別 */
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

/** ユースケースごとに、どのアクターの種別が始められるか */
export const USECASE_AUTHORIZATION = {
  catalog: {
    searchBooks: { nobody: true, member: true, librarian: true, scheduler: false }
  },
  lending: {
    borrowBook: { nobody: false, member: true, librarian: true, scheduler: false },
    returnBook: { nobody: false, member: true, librarian: true, scheduler: false },
    remindOverdueLoans: { nobody: false, member: false, librarian: false, scheduler: true }
  }
}
