import { R } from "@domain/usecases"
import type { Helpers } from "@lib/robustive"
import StockNotice from "../components/StockNotice.vue"

/** カートの画面（.tsx）。ユースケースに別名を付けて始める */
const S = R.shop.placeOrder

export function onOrderButton(helpers: Helpers, cartId: string): void {
  void helpers.trigger(S.basics.ユーザは注文ボタンを押す({ cartId }))
}

/** 入荷待ちの品物には、入荷の知らせの部品を出す */
export default { name: "CartPage", parts: [StockNotice] }
