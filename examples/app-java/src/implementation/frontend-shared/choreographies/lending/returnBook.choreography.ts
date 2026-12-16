import { R } from "@domain/usecases"
import type { ReturnBookScenes } from "@domain/usecases/lending/returnBook"
import type { ResponseDirective } from "@domain/usecases/directive"
import type { FrontendChoreographyContext } from "@frontend-shared/choreographies/context"
import {
  createReturnBookBehavior,
  type ReturnBookDependencies
} from "@shared/behaviors/lending/returnBook.behavior"
import { notImplemented } from "@shared/handOverToBackend"
import type { Choreography, Mutation } from "@shared/scenarioDelegate"

export function createFrontendReturnBookChoreography(
  _context: FrontendChoreographyContext
): () => Choreography<"lending", "returnBook", ReturnBookScenes, ResponseDirective> {
  const { goals: G } = R.lending.returnBook.keys

  const mutation = (): Mutation<ReturnBookScenes> => ({
    [G.フロントエンドは返却を表示する]: () => {
      throw new Error("NotImplementedYet: lending.returnBook.goals.フロントエンドは返却を表示する")
    }
  })

  return () => ({
    behavior: createReturnBookBehavior({
      frontend: {},
      backend: notImplemented<ReturnBookDependencies["backend"]>()
    }),
    mutation
  })
}
