import { defineConfig } from "robustive-harness-ts"

// 見本のアプリ（フロントが TypeScript、バックエンドが Java）の設定。package.json の examples のスクリプトは、
// これで scaffold を流す（中立の形と、Java の生成物と骨組みを作り直す）
export default defineConfig({
  usecases: "src/domain/usecases",
  source: ["src/implementation"],
  project: "tsconfig.json",
  out: "diagrams",
  // バックエンドが Java なら、client-server と書く（システムのシーンは、フロントエンドは…／バックエンドは… と書き分ける）
  architecture: "client-server",
  code: {
    backend: "java",
    java: { basePackage: "example.library" }
  }
})
