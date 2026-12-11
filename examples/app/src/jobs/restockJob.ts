import { R } from "@domain/usecases"

/**
 * 見本のアプリ: 定期のジョブ（画面の外の入口。SPEC 4.4.1 節）。入るシーンを、鍵の表から取る
 * （`--entry "Timer=サービス:src/jobs"`）
 */
const { basics: B } = R.shop.restock.keys

export const RESTOCK_JOB = {
  domain: "shop",
  usecase: "restock",
  course: "basics",
  scene: B.サービスは入荷の予定を確かめる
} as const

/** 1 時間ごとに走る */
export const RESTOCK_JOB_INTERVAL_MS = 60 * 60 * 1000
