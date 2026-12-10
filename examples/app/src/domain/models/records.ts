/** @entity アカウント */
export type AccountRecord = { id: string; email: string }

/** @entity 注文 */
export type OrderRecord = { id: string; items: string[] }

/** @entity 在庫 */
export interface StockRecord {
  itemId: string
  count: number
}

/** 印の無い型（エンティティにしない） */
export type CartItem = { itemId: string; quantity: number }
