import type { BookId, MemberId } from "@domain/models/book"

/**
 * usecase: 延滞を知らせる（毎朝のタイマーから、サービスが始める。画面は無い。アクターのシーン自身が、入口）
 */
export type RemindOverdueLoansScenes = {
  basics: {
    /** 毎朝のタイマーが、サービスを起こす（入口があるので、バックエンドで動く） */
    サービスは延滞を確かめる: { checkedOn: string }
    バックエンドは督促を送る: {
      overdue: {
        bookId: BookId
        memberId: MemberId
        /** 返す日（ISO 8601） */
        dueDate: string
      }[]
    }
  }
  alternatives: {
    延滞が無い場合_バックエンドは確かめた日を記録する: { checkedOn: string }
  }
  goals: {
    バックエンドは送った督促の数を返す: { sent: number }
    延滞が無い場合_バックエンドは確かめた日を返す: { checkedOn: string }
  }
}
