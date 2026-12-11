import type { Course } from "@lib/robustive"

/**
 * 見本のアプリ: エージェントが使う、MCP のような道具の一覧（画面の外の入口。SPEC 4.4.1 節）。
 * 道具は、入るシーンを、データ `{ usecase, course, scene }` で持つ（`--entry "MCP=エージェント:src/agent/tools.ts"`）
 */
type UsecaseRef = { domain: string; usecase: string; course: Course; scene: string }

/** 引数から組み立てる形（呼び出しごとに、1 つの入口） */
const RESTOCK = (scene: string, course: Course): UsecaseRef => ({
  domain: "shop",
  usecase: "restock",
  course,
  scene
})

/** 定数の形 */
const FIX_STOCK: UsecaseRef = {
  domain: "shop",
  usecase: "restock",
  course: "alternatives",
  scene: "エージェントは在庫の数を直す"
}

/** 図に渡していないユースケース（黙って飛ばす） */
const REVIEW: UsecaseRef = {
  domain: "shop",
  usecase: "reviewOrders",
  course: "basics",
  scene: "システムは注文の一覧を読む"
}

export interface Tool {
  readonly name: string
  readonly ref: UsecaseRef
}

export const tools: readonly Tool[] = [
  { name: "list_stock", ref: RESTOCK("システムは在庫の一覧を読む", "alternatives") },
  { name: "fix_stock", ref: FIX_STOCK },
  { name: "review_orders", ref: REVIEW }
]
