/** アクターの種別 */
export const ActorKind = {
  nobody: "nobody",
  /** 図書館の会員 */
  member: "member",
  /** 司書 */
  librarian: "librarian"
} as const

export type ActorKind = (typeof ActorKind)[keyof typeof ActorKind]

/** ユースケースごとに、どのアクターの種別が始められるか */
export const USECASE_AUTHORIZATION = {
  catalog: {
    searchBooks: { nobody: true, member: true, librarian: true }
  },
  lending: {
    borrowBook: { nobody: false, member: true, librarian: true },
    returnBook: { nobody: false, member: true, librarian: true }
  }
}
