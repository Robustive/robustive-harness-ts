import { R } from "@domain/usecases"
import type { SearchBooksScenes } from "@domain/usecases/catalog/searchBooks"
import type { ResponseDirective } from "@domain/usecases/directive"
import type { FrontendChoreographyContext } from "@frontend-shared/choreographies/context"
import {
  createSearchBooksBehavior,
  type SearchBooksDependencies
} from "@shared/behaviors/catalog/searchBooks.behavior"
import { notImplemented } from "@shared/handOverToBackend"
import type { Choreography, Mutation } from "@shared/scenarioDelegate"

export function createFrontendSearchBooksChoreography(
  _context: FrontendChoreographyContext
): () => Choreography<"catalog", "searchBooks", SearchBooksScenes, ResponseDirective> {
  const { goals: G } = R.catalog.searchBooks.keys

  const mutation = (): Mutation<SearchBooksScenes> => ({
    [G.フロントエンドは見つかった本を並べる]: () => {
      throw new Error(
        "NotImplementedYet: catalog.searchBooks.goals.フロントエンドは見つかった本を並べる"
      )
    },
    [G.見つからない場合_フロントエンドは何も無いことを伝える]: () => {
      throw new Error(
        "NotImplementedYet: catalog.searchBooks.goals.見つからない場合_フロントエンドは何も無いことを伝える"
      )
    }
  })

  return () => ({
    behavior: createSearchBooksBehavior({
      frontend: {},
      backend: notImplemented<SearchBooksDependencies["backend"]>()
    }),
    mutation
  })
}
