import { empty, withValues, type Scenes } from "@lib/robustive"
import type { BookId } from "@domain/models/book"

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
