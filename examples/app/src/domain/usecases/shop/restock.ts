import { empty, withValues, type Scenes } from "@lib/robustive"
import type { StockRecord } from "@domain/models/records"

/**
 * 見本のアプリ: 入荷を受け付ける。画面の外から始まる（SPEC 4.4.1 節）:
 * 定期のジョブ（`--entry "Timer=サービス:…"`）と、MCP の道具（`--entry "MCP=エージェント:…"`）と、主語のアクター（倉庫係）
 */
export const RestockScenes = {
  basics: {
    /** 定期のジョブが始める（src/jobs/restockJob.ts） */
    サービスは入荷の予定を確かめる: empty,
    /** @next 入荷待ちが無い場合_システムは何もしない */
    システムは入荷した品物を在庫に足す: withValues<{ stock: StockRecord[] }>(),
    /** @next システムは入荷を記録する */
    入荷待ちがある場合_システムは入荷の知らせを送る: withValues<{ itemIds: string[] }>()
  },
  alternatives: {
    /**
     * MCP の道具が、直に入る（システムのシーン。src/agent/tools.ts）
     * @next システムは在庫の一覧を返す
     */
    システムは在庫の一覧を読む: empty,
    /**
     * MCP の道具が入る、エージェントの操作（src/agent/tools.ts）
     * @next システムは数え直した在庫を保存する
     */
    エージェントは在庫の数を直す: withValues<{ itemId: string; count: number }>(),
    /**
     * 入口のデータに無い、主語のシーン（主語を、アクターとして出す）
     * @next システムは数え直した在庫を保存する
     */
    倉庫係は在庫を数え直す: withValues<{ itemId: string; count: number }>(),
    /** @next システムは直した在庫を返す */
    システムは数え直した在庫を保存する: withValues<{ stock: StockRecord }>()
  },
  goals: {
    システムは入荷を記録する: empty,
    入荷待ちが無い場合_システムは何もしない: empty,
    システムは在庫の一覧を返す: withValues<{ stock: StockRecord[] }>(),
    システムは直した在庫を返す: withValues<{ stock: StockRecord }>()
  }
} satisfies Scenes
export type RestockScenes = typeof RestockScenes
