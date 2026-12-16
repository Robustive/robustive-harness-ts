import { R } from "@domain/usecases"
import type { RemindOverdueLoansScenes } from "@domain/usecases/lending/remindOverdueLoans"
import type { ResponseDirective } from "@domain/usecases/directive"
import type { FrontendChoreographyContext } from "@frontend-shared/choreographies/context"
import {
  createRemindOverdueLoansBehavior,
  type RemindOverdueLoansDependencies
} from "@shared/behaviors/lending/remindOverdueLoans.behavior"
import { notImplemented } from "@shared/handOverToBackend"
import type { Choreography, Mutation } from "@shared/scenarioDelegate"

export function createFrontendRemindOverdueLoansChoreography(
  _context: FrontendChoreographyContext
): () => Choreography<
  "lending",
  "remindOverdueLoans",
  RemindOverdueLoansScenes,
  ResponseDirective
> {
  const { goals: G } = R.lending.remindOverdueLoans.keys

  const mutation = (): Mutation<RemindOverdueLoansScenes> => ({
    [G.バックエンドは送った督促の数を返す]: () => {
      throw new Error(
        "NotImplementedYet: lending.remindOverdueLoans.goals.バックエンドは送った督促の数を返す"
      )
    },
    [G.延滞が無い場合_バックエンドは確かめた日を返す]: () => {
      throw new Error(
        "NotImplementedYet: lending.remindOverdueLoans.goals.延滞が無い場合_バックエンドは確かめた日を返す"
      )
    }
  })

  return () => ({
    behavior: createRemindOverdueLoansBehavior({
      frontend: {},
      backend: notImplemented<RemindOverdueLoansDependencies["backend"]>()
    }),
    mutation
  })
}
