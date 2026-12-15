import type { Empty } from "@lib/robustive"
import type { BookSummary } from "@domain/models/book"

/** usecase: 本を探す（手元の目録だけで絞る。バックエンドを呼ばない） */
export type SearchBooksScenes = {
  basics: {
    ユーザは本を探す: { keyword: string }
    フロントエンドは手元の目録を絞り込む: { keyword: string }
  }
  alternatives: Empty
  goals: {
    フロントエンドは見つかった本を並べる: { books: BookSummary[] }
    見つからない場合_フロントエンドは何も無いことを伝える: Empty
  }
}
