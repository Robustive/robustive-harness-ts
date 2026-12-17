/**
 * 見本 2: 代替コースが多いもの。品物を注文する。1 つのファイルに、Scenes の定義を 2 つ書く。
 * `@robustive/robustive-ts` には寄らないので、`empty`、`withValues`、`Scenes` は、ここで宣言する。
 */
type Empty = Record<string, never>
const empty: Empty = {}
const withValues = <T extends object>(): T => ({}) as T
type Scenes = { basics: object; alternatives: object; goals: object }

type OrderRecord = { orderId: string; items: string[] }

export const PlaceOrderScenes = {
  basics: {
    /** @boundary カートの画面 */
    ユーザは注文ボタンを押す: withValues<{ cartId: string }>(),
    /**
     * @next 在庫がない場合_システムは入荷待ちを案内する
     * @next つながらない場合_システムはエラーを通知する
     */
    システムは在庫を確かめる: withValues<{
      /** @entity 在庫 */
      stock: { itemId: string; count: number }[]
    }>(),
    /** @next 支払いができない場合_システムは支払いの誤りを伝える */
    在庫がある場合_システムは支払いを行う: withValues<{ amount: number }>(),
    /** @next システムは注文の完了を表示する */
    支払いができた場合_システムは注文を確定する: withValues<{
      /** @entity 注文 */
      order: OrderRecord
      /** @entity 在庫 */
      stock: { itemId: string; count: number }[]
    }>()
  },
  alternatives: {
    /** @next ユーザは入荷の知らせを申し込む */
    在庫がない場合_システムは入荷待ちを案内する: empty,
    /**
     * @boundary 入荷待ちの画面
     * @next システムは入荷の知らせを登録する
     */
    ユーザは入荷の知らせを申し込む: empty,
    /**
     * @next 登録できた場合_システムは登録を知らせる
     * @next つながらない場合_システムはエラーを通知する
     */
    システムは入荷の知らせを登録する: withValues<{
      /** @entity */
      subscription: { itemId: string }
    }>(),
    /** @next ユーザは支払いの方法を変える */
    支払いができない場合_システムは支払いの誤りを伝える: empty,
    /**
     * @boundary 支払いの画面
     * @next システムは支払いをやり直す
     */
    ユーザは支払いの方法を変える: withValues<{ method: string }>(),
    /**
     * @next やり直しもできない場合_バックエンドは注文を取り消す
     * @next つながらない場合_システムはエラーを通知する
     */
    システムは支払いをやり直す: withValues<{ amount: number }>(),
    システムは注文の控えを送り直す: empty
  },
  goals: {
    /** @boundary 注文完了の画面 */
    システムは注文の完了を表示する: empty,
    登録できた場合_システムは登録を知らせる: empty,
    やり直しもできない場合_バックエンドは注文を取り消す: empty,
    /**
     * 何か所からも入る終わりのシーン。図では、入る元ごとに記号を分け、先のバウンダリも、記号ごとに持つ（SPEC 5.5 節）
     */
    つながらない場合_システムはエラーを通知する: empty
  }
} satisfies Scenes
export type PlaceOrderScenes = typeof PlaceOrderScenes

export const CancelOrderScenes = {
  basics: {
    /** @boundary 注文の一覧 */
    ユーザは注文を取り消す: withValues<{ orderId: string }>(),
    /** @next システムは取り消したことを表示する */
    システムは注文を取り消す: withValues<{
      /** @entity 注文 */
      order: OrderRecord
    }>()
  },
  alternatives: empty,
  goals: {
    システムは取り消したことを表示する: withValues<{
      /** @entity 注文 */
      order: OrderRecord
    }>()
  }
} satisfies Scenes
export type CancelOrderScenes = typeof CancelOrderScenes
