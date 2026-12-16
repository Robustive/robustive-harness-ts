import { empty, withValues, type Scenes } from "@lib/robustive"
import type { BookSummary } from "@domain/models/book"

/** usecase: 本を探す（手元の目録だけで絞る。バックエンドを呼ばない） */
export const SearchBooksScenes = {
  basics: {
    ユーザは本を探す: withValues<{ keyword: string }>(),
    フロントエンドは手元の目録を絞り込む: withValues<{ keyword: string }>()
  },
  alternatives: empty,
  goals: {
    フロントエンドは見つかった本を並べる: withValues<{ books: BookSummary[] }>(),
    見つからない場合_フロントエンドは何も無いことを伝える: empty
  }
} satisfies Scenes
export type SearchBooksScenes = typeof SearchBooksScenes
