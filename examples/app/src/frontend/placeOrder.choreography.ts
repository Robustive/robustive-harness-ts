import { R } from "@domain/usecases"
import type { PlaceOrderScenes } from "@domain/usecases/shop/placeOrder"
import type { Helpers, Mutation } from "@lib/robustive"
import { Boundaries } from "@frontend/boundaries"

export function placeOrderMutation(helpers: Helpers): Mutation<PlaceOrderScenes> {
  const { goals: G } = R.shop.placeOrder.keys
  return {
    [G.システムは注文の完了を表示する]: () => {
      helpers.navigateTo(Boundaries.orderDone)
    },
    [G.システムは入荷待ちを受け付けたことを表示する]: () => {
      helpers.notify("入荷したら知らせます")
    }
  }
}
