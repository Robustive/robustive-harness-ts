import js from "@eslint/js"
import tseslint from "typescript-eslint"

export default tseslint.config(
  { ignores: ["dist/", "editor/dist/", "node_modules/", ".yarn/"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    // 置く・描く所は、エディタの画面（ブラウザ）でも使うので、Node とコンパイラに寄らない（SPEC D-9）
    files: ["src/core/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            { group: ["node:*"], message: "src/core は node: の機能を読み込まない（SPEC D-9）" },
            { group: ["typescript"], message: "src/core は typescript を読み込まない（SPEC D-9）" },
            { group: ["../read/*", "../cli", "../command"], message: "src/core は外へ寄らない" }
          ]
        }
      ]
    }
  },
  {
    // 見本のプロダクト（バックエンドが Java）は、scaffold の雛形の書き方（使わない引数は、名前の頭に _）に合わせる
    files: ["examples/app-java/src/**/*.ts"],
    rules: { "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_" }] }
  },
  {
    // エディタの画面の側（webview の中）も、Node とコンパイラと、VS Code の API に寄らない（SPEC 9.1 節）
    files: ["editor/src/webview.ts", "editor/src/drag.ts", "editor/src/messages.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            { group: ["node:*"], message: "画面の側は node: の機能を読み込まない" },
            { group: ["typescript"], message: "画面の側は typescript を読み込まない" },
            { group: ["vscode"], message: "画面の側は vscode を読み込まない（拡張の側だけ）" },
            {
              group: ["../../src/read/*", "../../src/command*", "../../src/cli*"],
              message: "画面の側は src/core だけを使う"
            }
          ]
        }
      ]
    }
  }
)
