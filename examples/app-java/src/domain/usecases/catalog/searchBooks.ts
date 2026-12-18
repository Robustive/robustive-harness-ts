import { type Authorizations, empty, Scenario, type Scenes, withValues } from "@lib/robustive"
import type { BookSummary } from "@domain/models/book"
import type { ActorKind } from "@domain/actors/usecaseAuthorization"
import type { ResponseDirective } from "@domain/usecases/directive"

/** usecase: 本を探す（手元の目録だけで絞る。バックエンドを呼ばない） */
export const SearchBooksScenes = {
  basics: {
    ユーザは本を探す: withValues<{ keyword: string }>(),
    /** @next フロントエンドは見つかった本を並べる */
    フロントエンドは手元の目録を絞り込む: withValues<{ keyword: string }>()
  },
  alternatives: empty,
  goals: {
    フロントエンドは見つかった本を並べる: withValues<{ books: BookSummary[] }>(),
    見つからない場合_フロントエンドは何も無いことを伝える: empty
  }
} satisfies Scenes
export type SearchBooksScenes = typeof SearchBooksScenes

export class SearchBooksScenario extends Scenario<SearchBooksScenes, ResponseDirective> {
  static readonly scenes = SearchBooksScenes
  static readonly authorizations = {
    nobody: { basics: ["ユーザは本を探す"] },
    member: { basics: ["ユーザは本を探す"] },
    librarian: { basics: ["ユーザは本を探す"] }
  } satisfies Authorizations<SearchBooksScenes, ActorKind>
}
