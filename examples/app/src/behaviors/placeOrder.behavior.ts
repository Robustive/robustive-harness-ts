import { R } from "@domain/usecases"
import type { PlaceOrderScenes } from "@domain/usecases/shop/placeOrder"
import type { Behavior, Context, Scenario } from "@lib/robustive"

export interface PlaceOrderPort {
  hasStock(cartId: string): Promise<boolean>
  cancel(orderId: string): Promise<boolean>
  readonly quiet: boolean
}

export function createPlaceOrderBehavior(port: PlaceOrderPort) {
  const { basics: B, alternatives: A } = R.shop.placeOrder.keys

  return (scenario: Scenario<PlaceOrderScenes>): Behavior<PlaceOrderScenes> => {
    /** 次のシーンは、別の関数の先で返す（読む所は、同じファイルの関数をたどる） */
    const decide = async (inStock: boolean): Promise<Context<PlaceOrderScenes>> => {
      if (!inStock) {
        return scenario.just(
          scenario.alternatives.在庫がない場合_システムは入荷待ちを案内する({ stock: [] })
        )
      }
      return confirm(0)
    }

    /** 自分を呼ぶ関数（循環しても、読む所は止まる） */
    function confirm(retry: number): Promise<Context<PlaceOrderScenes>> {
      if (retry > 0) return confirm(retry - 1)
      return scenario.just(
        scenario.basics.在庫がある場合_システムは注文を確定する({
          order: { record: { id: "", items: [] }, note: "" }
        })
      )
    }

    /** 処理の値に、名前そのものを置く関数（`[A.X]: registered`。読む所は、名前が出ていれば、たどる） */
    const registered = () =>
      scenario.just(scenario.goals.システムは入荷待ちを受け付けたことを表示する())

    /** 引数として渡す関数（呼び返しで呼ばれる）。渡した処理から、この中のシーンへ、線になる */
    const cancelled = (orderId: string) =>
      scenario.just(scenario.goals.システムは注文の取り消しを表示する({ orderId }))
    const settle = async (
      done: Promise<boolean>,
      next: (orderId: string) => Promise<Context<PlaceOrderScenes>>
    ): Promise<Context<PlaceOrderScenes>> => next(String(await done))

    return {
      [B.ユーザは注文ボタンを押す]: () =>
        scenario.just(scenario.basics.システムは在庫を確かめる({ items: [], stock: null })),
      [B.システムは在庫を確かめる]: async () => decide(await port.hasStock("")),
      [B.在庫がある場合_システムは注文を確定する]: () =>
        scenario.just(
          scenario.goals.システムは注文の完了を表示する({ order: { id: "", items: [] } })
        ),
      [A.ユーザは入荷の知らせを申し込む]: () =>
        scenario.just(scenario.alternatives.システムは入荷の知らせを登録する({ itemId: "" })),
      [A.システムは入荷の知らせを登録する]: port.quiet ? registered : () => registered(),
      [A.システムは注文を取り消す]: () => settle(port.cancel(""), cancelled)
    }
  }
}
