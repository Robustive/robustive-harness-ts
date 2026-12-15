import type { Actor } from "@domain/actors"
import { R } from "@domain/usecases"
import type { SearchBooksScenes } from "@domain/usecases/catalog/searchBooks"
import type { Behavior, Scenario } from "@shared/scenarioDelegate"

export type SearchBooksDependencies = {
  frontend: Record<never, never>
  backend: Record<never, never>
}

export function createSearchBooksBehavior(
  _dependencies: SearchBooksDependencies
): (actor: Actor, scenario: Scenario<SearchBooksScenes>) => Behavior<SearchBooksScenes> {
  const { basics: B } = R.catalog.searchBooks.keys

  return (_actor: Actor, scenario: Scenario<SearchBooksScenes>) => ({
    [B.ユーザは本を探す]: () =>
      scenario.just(scenario.basics.フロントエンドは手元の目録を絞り込む({ keyword: "" })),
    [B.フロントエンドは手元の目録を絞り込む]: () =>
      scenario.just(scenario.goals.フロントエンドは見つかった本を並べる({ books: [] }))
  })
}
