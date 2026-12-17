import { empty, withValues, type Scenes } from "@lib/robustive"
import type { CartItem, OrderRecord, StockRecord } from "@domain/models/records"

/** 見本のアプリ: 品物を注文する */
export const PlaceOrderScenes = {
  basics: {
    ユーザは注文ボタンを押す: withValues<{ cartId: string }>(),
    /** @next 在庫がない場合_システムは入荷待ちを案内する */
    システムは在庫を確かめる: withValues<{ items: CartItem[]; stock: StockRecord[] | null }>(),
    /** @next システムは注文の完了を表示する */
    在庫がある場合_システムは注文を確定する: withValues<{
      order: { record: OrderRecord; note: string }
    }>()
  },
  alternatives: {
    /** @next ユーザは入荷の知らせを申し込む */
    在庫がない場合_システムは入荷待ちを案内する: withValues<{ stock: readonly StockRecord[] }>(),
    /** @next システムは入荷の知らせを登録する */
    ユーザは入荷の知らせを申し込む: withValues<{ itemId: string }>(),
    /** @next システムは入荷待ちを受け付けたことを表示する */
    システムは入荷の知らせを登録する: withValues<{ itemId: string }>(),
    /**
     * どの画面からも呼ばれていない操作（図では、誤りとして赤で出る。SPEC 5.2 節）
     * @next システムは注文を取り消す
     */
    ユーザは注文を取り消す: withValues<{ orderId: string }>(),
    /** @next システムは注文の取り消しを表示する */
    システムは注文を取り消す: withValues<{ orderId: string }>()
  },
  goals: {
    システムは注文の完了を表示する: withValues<{ order: OrderRecord }>(),
    システムは入荷待ちを受け付けたことを表示する: empty,
    システムは注文の取り消しを表示する: withValues<{ orderId: string }>()
  }
} satisfies Scenes
export type PlaceOrderScenes = typeof PlaceOrderScenes
