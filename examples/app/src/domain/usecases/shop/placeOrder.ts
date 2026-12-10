import type { Empty } from "@lib/robustive"
import type { CartItem, OrderRecord, StockRecord } from "@domain/models/records"

/** 見本のアプリ: 品物を注文する */
export type PlaceOrderScenes = {
  basics: {
    ユーザは注文ボタンを押す: { cartId: string }
    システムは在庫を確かめる: { items: CartItem[]; stock: StockRecord[] | null }
    在庫がある場合_システムは注文を確定する: { order: { record: OrderRecord; note: string } }
  }
  alternatives: {
    在庫がない場合_システムは入荷待ちを案内する: { stock: readonly StockRecord[] }
    /** @from 在庫がない場合_システムは入荷待ちを案内する */
    ユーザは入荷の知らせを申し込む: { itemId: string }
    システムは入荷の知らせを登録する: { itemId: string }
    /** どの画面からも呼ばれていない操作（図では、誤りとして赤で出る。SPEC 5.2 節） */
    ユーザは注文を取り消す: { orderId: string }
    /** @from ユーザは注文を取り消す */
    システムは注文を取り消す: { orderId: string }
  }
  goals: {
    システムは注文の完了を表示する: { order: OrderRecord }
    システムは入荷待ちを受け付けたことを表示する: Empty
    システムは注文の取り消しを表示する: { orderId: string }
  }
}
