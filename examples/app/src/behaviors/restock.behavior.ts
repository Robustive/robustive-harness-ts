import { R } from "@domain/usecases"
import type { RestockScenes } from "@domain/usecases/shop/restock"
import type { Behavior, Scenario } from "@lib/robustive"

export function createRestockBehavior(waiting: () => boolean) {
  const { basics: B, alternatives: A } = R.shop.restock.keys

  return (scenario: Scenario<RestockScenes>): Behavior<RestockScenes> => ({
    [B.サービスは入荷の予定を確かめる]: () =>
      scenario.just(scenario.basics.システムは入荷した品物を在庫に足す({ stock: [] })),
    [B.システムは入荷した品物を在庫に足す]: () =>
      waiting()
        ? scenario.just(
            scenario.basics.入荷待ちがある場合_システムは入荷の知らせを送る({ itemIds: [] })
          )
        : scenario.just(scenario.goals.入荷待ちが無い場合_システムは何もしない()),
    [B.入荷待ちがある場合_システムは入荷の知らせを送る]: () =>
      scenario.just(scenario.goals.システムは入荷を記録する()),
    [A.システムは在庫の一覧を読む]: () =>
      scenario.just(scenario.goals.システムは在庫の一覧を返す({ stock: [] })),
    [A.エージェントは在庫の数を直す]: () =>
      scenario.just(
        scenario.alternatives.システムは数え直した在庫を保存する({
          stock: { itemId: "", count: 0 }
        })
      ),
    [A.倉庫係は在庫を数え直す]: () =>
      scenario.just(
        scenario.alternatives.システムは数え直した在庫を保存する({
          stock: { itemId: "", count: 0 }
        })
      ),
    [A.システムは数え直した在庫を保存する]: () =>
      scenario.just(scenario.goals.システムは直した在庫を返す({ stock: { itemId: "", count: 0 } }))
  })
}
