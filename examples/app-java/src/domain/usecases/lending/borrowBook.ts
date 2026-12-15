import type { Availability, BookId, Loan, MemberId } from "@domain/models/book"

/** usecase: 本を借りる（会員が、棚の本を借りる。貸し出し中なら、予約になる） */
export type BorrowBookScenes = {
  basics: {
    /** 会員が、本の画面で「借りる」を押す */
    ユーザは本を借りる: { bookId: BookId }
    バックエンドは貸し出しを記録する: { bookId: BookId; memberId: MemberId }
  }
  alternatives: {
    貸し出し中の場合_バックエンドは予約を受け付ける: {
      bookId: BookId
      memberId: MemberId
      availability: Availability
    }
  }
  goals: {
    フロントエンドは貸し出しを表示する: { loan: Loan }
    貸し出し中の場合_フロントエンドは予約の順番を表示する: {
      reservation: {
        /** 待っている人の中の、順番（1 から） */
        position: number
        /** 取り置きの期限（まだ決まっていなければ null） */
        pickupBy: string | null
      }
    }
  }
}
