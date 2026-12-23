import { defineConfig } from "@robustive/robustive-harness-ts"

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
  // 既定の一覧（ユーザ、サービス、システムなど）に足す主語
  subjects: {
    actors: ["エージェント", "倉庫係"]
  },
  // 雛形（scaffold）の読み込みは、別名（@domain/…、@shared/…）で書く（既定は、相対の道）
  code: { imports: "alias" }
})
