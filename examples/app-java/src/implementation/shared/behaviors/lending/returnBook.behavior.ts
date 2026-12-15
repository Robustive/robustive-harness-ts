import type { Actor } from "@domain/actors"
import { R } from "@domain/usecases"
import type { ReturnBookScenes } from "@domain/usecases/lending/returnBook"
import type { Behavior, Scenario } from "@shared/scenarioDelegate"

// 入口（ReturnBookEndpoints）は、まだ書いていない。scaffold は、入口がまだ無いことを知らせる

export type ReturnBookDependencies = {
  frontend: Record<never, never>
  backend: Record<never, never>
}

export function createReturnBookBehavior(
  _dependencies: ReturnBookDependencies
): (actor: Actor, scenario: Scenario<ReturnBookScenes>) => Behavior<ReturnBookScenes> {
  const { basics: B } = R.lending.returnBook.keys

  return (_actor: Actor, scenario: Scenario<ReturnBookScenes>) => ({
    [B.ユーザは本を返す]: () =>
      scenario.just(scenario.basics.バックエンドは返却を記録する({ bookId: "" })),
    [B.バックエンドは返却を記録する]: () => {
      throw new Error("バックエンド（Java）で動くシーン")
    }
  })
}
