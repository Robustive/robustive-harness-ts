import { type Authorizations, Scenario, type Scenes, withValues } from "@lib/robustive"
import type { Availability, BookId, Loan } from "@domain/models/book"
import type { MemberReadAccess } from "@domain/models/memberEvidence"
import type { ActorKind } from "@domain/actors"
import type { ResponseDirective } from "@domain/usecases/directive"

/** usecase: 本を借りる（会員が、棚の本を借りる。貸し出し中なら、予約になる） */
export const BorrowBookScenes = {
  basics: {
    /** 会員が、本の画面で「借りる」を押す */
    ユーザは本を借りる: withValues<{ bookId: BookId }>(),
    /**
     * @next 貸し出し中の場合_バックエンドは予約を受け付ける
     * @next フロントエンドは貸し出しを表示する
     */
    バックエンドは貸し出しを記録する: withValues<{ bookId: BookId }>()
  },
  alternatives: {
    /** @next 貸し出し中の場合_フロントエンドは予約の順番を表示する */
    貸し出し中の場合_バックエンドは予約を受け付ける: withValues<{
      bookId: BookId
      /** 会員を確かめた証拠（記録のシーンで、アクターから引いて確かめたもの） */
      member: MemberReadAccess
      availability: Availability
    }>()
  },
  goals: {
    フロントエンドは貸し出しを表示する: withValues<{ loan: Loan }>(),
    貸し出し中の場合_フロントエンドは予約の順番を表示する: withValues<{
      reservation: {
        /** 待っている人の中の、順番（1 から） */
        position: number
        /** 取り置きの期限（まだ決まっていなければ null） */
        pickupBy: string | null
      }
    }>()
  }
} satisfies Scenes
export type BorrowBookScenes = typeof BorrowBookScenes

export class BorrowBookScenario extends Scenario<BorrowBookScenes, ResponseDirective> {
  static readonly scenes = BorrowBookScenes
  static readonly authorizations = {
    member: { basics: ["ユーザは本を借りる", "バックエンドは貸し出しを記録する"] },
    librarian: { basics: ["ユーザは本を借りる", "バックエンドは貸し出しを記録する"] }
  } satisfies Authorizations<BorrowBookScenes, ActorKind>
}
