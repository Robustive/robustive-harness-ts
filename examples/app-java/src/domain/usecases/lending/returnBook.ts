import type { Empty } from "@lib/robustive"
import type { BookId } from "@domain/models/book"

/** usecase: 本を返す（入口は、まだ書いていない） */
export type ReturnBookScenes = {
  basics: {
    ユーザは本を返す: { bookId: BookId }
    バックエンドは返却を記録する: { bookId: BookId }
  }
  alternatives: Empty
  goals: {
    フロントエンドは返却を表示する: { returnedAt: string }
  }
}
