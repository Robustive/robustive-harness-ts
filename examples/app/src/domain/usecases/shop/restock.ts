import type { Empty } from "@lib/robustive"
import type { StockRecord } from "@domain/models/records"

/**
 * 見本のアプリ: 入荷を受け付ける。画面の外から始まる（SPEC 4.4.1 節）:
 * 定期のジョブ（`--entry "Timer=サービス:…"`）と、MCP の道具（`--entry "MCP=エージェント:…"`）と、主語のアクター（倉庫係）
 */
export type RestockScenes = {
  basics: {
    /** 定期のジョブが始める（src/jobs/restockJob.ts） */
    サービスは入荷の予定を確かめる: Empty
    システムは入荷した品物を在庫に足す: { stock: StockRecord[] }
    入荷待ちがある場合_システムは入荷の知らせを送る: { itemIds: string[] }
  }
  alternatives: {
    /** MCP の道具が、直に入る（システムのシーン。src/agent/tools.ts） */
    システムは在庫の一覧を読む: Empty
    /** MCP の道具が入る、エージェントの操作（src/agent/tools.ts） */
    エージェントは在庫の数を直す: { itemId: string; count: number }
    /** 入口のデータに無い、主語のシーン（主語を、アクターとして出す） */
    倉庫係は在庫を数え直す: { itemId: string; count: number }
    システムは数え直した在庫を保存する: { stock: StockRecord }
  }
  goals: {
    システムは入荷を記録する: Empty
    入荷待ちが無い場合_システムは何もしない: Empty
    システムは在庫の一覧を返す: { stock: StockRecord[] }
    システムは直した在庫を返す: { stock: StockRecord }
  }
}
