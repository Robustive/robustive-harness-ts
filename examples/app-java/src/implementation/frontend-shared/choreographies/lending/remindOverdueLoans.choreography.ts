import type { RemindOverdueLoansScenes } from "@domain/usecases/lending/remindOverdueLoans"
import type { ResponseDirective } from "@domain/usecases/directive"
import type { FrontendChoreographyContext } from "@frontend-shared/choreographies/context"
import {
  createRemindOverdueLoansBehavior,
  type RemindOverdueLoansDependencies
} from "@shared/behaviors/lending/remindOverdueLoans.behavior"
import { notImplemented } from "@shared/handOverToBackend"
import type { Choreography } from "@shared/scenarioDelegate"

export function createFrontendRemindOverdueLoansChoreography(
  _context: FrontendChoreographyContext
): () => Choreography<
  "lending",
  "remindOverdueLoans",
  RemindOverdueLoansScenes,
  ResponseDirective
> {
  return () => ({
    behavior: createRemindOverdueLoansBehavior({
      frontend: {},
      backend: notImplemented<RemindOverdueLoansDependencies["backend"]>()
    })
  })
}
