// 試験のファイル（読む所は、読まない）。ここの始める呼び出しは、図に出ない
import { R } from "@domain/usecases"
import type { Helpers } from "@lib/robustive"

export function test(helpers: Helpers): void {
  void helpers.trigger(R.shop.placeOrder.basics.ユーザは注文ボタンを押す({ cartId: "spec" }))
}
