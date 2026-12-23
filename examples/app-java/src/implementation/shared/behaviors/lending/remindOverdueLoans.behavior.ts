import type { Actor } from "@domain/actors"
import { R } from "@domain/usecases"
import type {
  RemindOverdueLoansScenario,
  RemindOverdueLoansScenes
} from "@domain/usecases/lending/remindOverdueLoans"
import type { Endpoints, WithEndpoints } from "@shared/endpoints"
import type { Behavior, Scenario } from "@shared/scenarioDelegate"

const { basics: EB } = R.lending.remindOverdueLoans.keys

/**
 * 入口（タイマーからバックエンドへ渡す所）。アクター（サービス）のシーン自身が、入口になる。入口があるので、
 * このシーンは、バックエンドで動く
 */
export type RemindOverdueLoansEndpoints = Endpoints<
  RemindOverdueLoansScenes,
  {
    [EB.サービスは延滞を確かめる]: {
      /** 確かめる日（ISO 8601。タイマーが渡す） */
      checkedOn: string
    }
  }
>

export type RemindOverdueLoansDependencies = {
  frontend: Record<never, never>
  backend: Record<never, never>
}

/** バックエンドのシーン（Java で書く） */
const onBackend = (): never => {
  throw new Error("バックエンド（Java）で動くシーン")
}

export function createRemindOverdueLoansBehavior(
  _dependencies: RemindOverdueLoansDependencies
): (
  actor: Actor,
  scenario: Scenario<RemindOverdueLoansScenes>
) => WithEndpoints<
  Behavior<RemindOverdueLoansScenes>,
  RemindOverdueLoansScenes,
  RemindOverdueLoansEndpoints,
  typeof RemindOverdueLoansScenario.authorizations
> {
  const { basics: B, alternatives: A } = R.lending.remindOverdueLoans.keys

  return (_actor: Actor, _scenario: Scenario<RemindOverdueLoansScenes>) => ({
    [B.サービスは延滞を確かめる]: onBackend,
    [B.バックエンドは督促を送る]: onBackend,
    [A.延滞が無い場合_バックエンドは確かめた日を記録する]: onBackend,
    endpoints: {
      basics: {
        [EB.サービスは延滞を確かめる]: async () => onBackend()
      }
    }
  })
}
