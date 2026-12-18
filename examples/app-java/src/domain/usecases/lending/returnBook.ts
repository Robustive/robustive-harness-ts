import { type Authorizations, empty, Scenario, type Scenes, withValues } from "@lib/robustive"
import type { BookId } from "@domain/models/book"
import type { ActorKind } from "@domain/actors/usecaseAuthorization"
import type { ResponseDirective } from "@domain/usecases/directive"

/** usecase: 本を返す（入口は、まだ書いていない） */
export const ReturnBookScenes = {
  basics: {
    ユーザは本を返す: withValues<{ bookId: BookId }>(),
    バックエンドは返却を記録する: withValues<{ bookId: BookId }>()
  },
  alternatives: empty,
  goals: {
    フロントエンドは返却を表示する: withValues<{ returnedAt: string }>()
  }
} satisfies Scenes
export type ReturnBookScenes = typeof ReturnBookScenes

export class ReturnBookScenario extends Scenario<ReturnBookScenes, ResponseDirective> {
  static readonly scenes = ReturnBookScenes
  static readonly authorizations = {
    member: { basics: ["ユーザは本を返す"] },
    librarian: { basics: ["ユーザは本を返す"] }
  } satisfies Authorizations<ReturnBookScenes, ActorKind>
}
