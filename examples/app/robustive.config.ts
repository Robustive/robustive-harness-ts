import { defineConfig } from "robustive-harness-ts"

// package.json の examples のスクリプト（examples/app の分）と、同じ意味の設定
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
  ]
})
