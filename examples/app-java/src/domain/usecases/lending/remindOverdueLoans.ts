import { type Authorizations, Scenario, type Scenes, withValues } from "@lib/robustive"
import type { BookId, MemberId } from "@domain/models/book"
import type { ActorKind } from "@domain/actors/usecaseAuthorization"
import type { ResponseDirective } from "@domain/usecases/directive"

/**
 * usecase: 延滞を知らせる（毎朝のタイマーから、サービスが始める。画面は無い。アクターのシーン自身が、入口）
 */
export const RemindOverdueLoansScenes = {
  basics: {
    /**
     * 毎朝のタイマーが、サービスを起こす（入口があるので、バックエンドで動く）
     * @next 延滞が無い場合_バックエンドは確かめた日を記録する
     */
    サービスは延滞を確かめる: withValues<{ checkedOn: string }>(),
    /** @next バックエンドは送った督促の数を返す */
    バックエンドは督促を送る: withValues<{
      overdue: {
        bookId: BookId
        memberId: MemberId
        /** 返す日（ISO 8601） */
        dueDate: string
      }[]
    }>()
  },
  alternatives: {
    /** @next 延滞が無い場合_バックエンドは確かめた日を返す */
    延滞が無い場合_バックエンドは確かめた日を記録する: withValues<{ checkedOn: string }>()
  },
  goals: {
    バックエンドは送った督促の数を返す: withValues<{ sent: number }>(),
    延滞が無い場合_バックエンドは確かめた日を返す: withValues<{ checkedOn: string }>()
  }
} satisfies Scenes
export type RemindOverdueLoansScenes = typeof RemindOverdueLoansScenes

export class RemindOverdueLoansScenario extends Scenario<
  RemindOverdueLoansScenes,
  ResponseDirective
> {
  static readonly scenes = RemindOverdueLoansScenes
  static readonly authorizations = {
    scheduler: { basics: ["サービスは延滞を確かめる"] }
  } satisfies Authorizations<RemindOverdueLoansScenes, ActorKind>
}
