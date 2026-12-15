/**
 * 見本 2: 代替コースが多いもの。品物を注文する。1 つのファイルに、Scenes の型を 2 つ書く。
 * `@robustive/robustive-ts` には寄らないので、`Empty` は、ここで宣言する。
 */
type Empty = Record<string, never>

type OrderRecord = { orderId: string; items: string[] }

export type PlaceOrderScenes = {
  basics: {
    /** @boundary カートの画面 */
    ユーザは注文ボタンを押す: { cartId: string }
    システムは在庫を確かめる: {
      /** @entity 在庫 */
      stock: { itemId: string; count: number }[]
    }
    在庫がある場合_システムは支払いを行う: { amount: number }
    支払いができた場合_システムは注文を確定する: {
      /** @entity 注文 */
      order: OrderRecord
      /** @entity 在庫 */
      stock: { itemId: string; count: number }[]
    }
  }
  alternatives: {
    /** @from システムは在庫を確かめる */
    在庫がない場合_システムは入荷待ちを案内する: Empty
    /**
     * @boundary 入荷待ちの画面
     * @from 在庫がない場合_システムは入荷待ちを案内する
     */
    ユーザは入荷の知らせを申し込む: Empty
    /** @from ユーザは入荷の知らせを申し込む */
    システムは入荷の知らせを登録する: {
      /** @entity */
      subscription: { itemId: string }
    }
    /** @from 在庫がある場合_システムは支払いを行う */
    支払いができない場合_システムは支払いの誤りを伝える: Empty
    /**
     * @boundary 支払いの画面
     * @from 支払いができない場合_システムは支払いの誤りを伝える
     */
    ユーザは支払いの方法を変える: { method: string }
    /** @from ユーザは支払いの方法を変える */
    システムは支払いをやり直す: { amount: number }
    システムは注文の控えを送り直す: Empty
  }
  goals: {
    /**
     * @boundary 注文完了の画面
     * @from 支払いができた場合_システムは注文を確定する
     */
    システムは注文の完了を表示する: Empty
    /** @from システムは入荷の知らせを登録する */
    登録できた場合_システムは登録を知らせる: Empty
    /** @from システムは支払いをやり直す */
    やり直しもできない場合_バックエンドは注文を取り消す: Empty
    /**
     * 何か所からも入る終わりのシーン。図では、入る元ごとに記号を分け、先のバウンダリも、記号ごとに持つ（SPEC 5.5 節）
     * @from システムは在庫を確かめる
     * @from システムは入荷の知らせを登録する
     * @from システムは支払いをやり直す
     */
    つながらない場合_システムはエラーを通知する: Empty
  }
}

export type CancelOrderScenes = {
  basics: {
    /** @boundary 注文の一覧 */
    ユーザは注文を取り消す: { orderId: string }
    システムは注文を取り消す: {
      /** @entity 注文 */
      order: OrderRecord
    }
  }
  alternatives: Empty
  goals: {
    /** @from システムは注文を取り消す */
    システムは取り消したことを表示する: {
      /** @entity 注文 */
      order: OrderRecord
    }
  }
}
