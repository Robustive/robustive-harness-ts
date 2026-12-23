import { defineConfig } from "@robustive/robustive-harness-ts"

// 見本のアプリ（フロントが TypeScript、バックエンドが Java）の設定。package.json の examples のスクリプトは、
// これで scaffold を流す（中立の形と、Java の生成物と骨組みを作り直す）
export default defineConfig({
  usecases: "src/domain/usecases",
  source: ["src/implementation"],
  project: "tsconfig.json",
  out: "diagrams",
  // バックエンドが Java なら、client-server と書く（システムのシーンは、フロントエンドは…／バックエンドは… と書き分ける）
  architecture: "client-server",
  // static authorizations の鍵に、図のアクターの名前を付ける（書かない鍵 nobody は、鍵のまま出る）
  subjects: { actors: { member: "会員", librarian: "司書", scheduler: "タイマー" } },
  code: {
    backend: "java",
    java: { basePackage: "example.library" },
    // 雛形（scaffold）の読み込みは、別名（@domain/…、@shared/…）で書く（既定は、相対の道）
    imports: "alias"
  }
})
