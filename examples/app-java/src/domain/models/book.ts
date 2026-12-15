/** 本の id */
export type BookId = string

/** 会員の id */
export type MemberId = string

/** 本の、今の様子 */
export type Availability =
  | {
      kind: "onShelf"
      /** 置いてある棚 */
      shelf: string
    }
  | {
      kind: "lent"
      /** 返す日（ISO 8601） */
      dueDate: string
    }
  | { kind: "lost" }

/** 貸し出し */
export type Loan = {
  bookId: BookId
  memberId: MemberId
  /** 返す日（ISO 8601） */
  dueDate: string
  /** 窓口の書き添え */
  note?: string
}

/** 目録の 1 冊 */
export type BookSummary = {
  bookId: BookId
  title: string
  availability: Availability
}
