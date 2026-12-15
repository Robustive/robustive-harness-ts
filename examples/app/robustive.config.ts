import { defineConfig } from "robustive-harness-ts"

// 見本のアプリの設定。package.json の examples のスクリプトは、これで流す
export default defineConfig({
  usecases: [
    "src/domain/usecases/account/signIn.ts",
    "src/domain/usecases/shop/placeOrder.ts",
    "src/domain/usecases/shop/restock.ts"
  ],
  source: ["src"],
  project: "tsconfig.json",
  out: "diagrams",
  entries: [
    { boundary: "MCP", actor: "エージェント", files: ["src/agent/tools.ts"] },
    { boundary: "Timer", actor: "サービス", files: ["src/jobs"] }
  ],
  // 既定の一覧（ユーザ、システムなど）に足す主語。サービス（定期のジョブ）は、入口（Timer）から入るアクター
  subjects: {
    actors: ["エージェント", "サービス", "倉庫係"]
  }
})
