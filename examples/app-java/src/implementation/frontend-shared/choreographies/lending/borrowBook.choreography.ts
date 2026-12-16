import { R } from "@domain/usecases"
import type { BorrowBookScenes } from "@domain/usecases/lending/borrowBook"
import type { ResponseDirective } from "@domain/usecases/directive"
import type { FrontendChoreographyContext } from "@frontend-shared/choreographies/context"
import {
  createBorrowBookBehavior,
  type BorrowBookDependencies
} from "@shared/behaviors/lending/borrowBook.behavior"
import { notImplemented } from "@shared/handOverToBackend"
import type { Choreography, Mutation } from "@shared/scenarioDelegate"

export function createFrontendBorrowBookChoreography(
  _context: FrontendChoreographyContext
): () => Choreography<"lending", "borrowBook", BorrowBookScenes, ResponseDirective> {
  const { goals: G } = R.lending.borrowBook.keys

  const mutation = (): Mutation<BorrowBookScenes> => ({
    [G.フロントエンドは貸し出しを表示する]: () => {
      throw new Error(
        "NotImplementedYet: lending.borrowBook.goals.フロントエンドは貸し出しを表示する"
      )
    },
    [G.貸し出し中の場合_フロントエンドは予約の順番を表示する]: () => {
      throw new Error(
        "NotImplementedYet: lending.borrowBook.goals.貸し出し中の場合_フロントエンドは予約の順番を表示する"
      )
    }
  })

  return () => ({
    behavior: createBorrowBookBehavior({
      frontend: {},
      backend: notImplemented<BorrowBookDependencies["backend"]>()
    }),
    mutation
  })
}
