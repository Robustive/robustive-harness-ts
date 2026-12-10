import js from "@eslint/js"
import tseslint from "typescript-eslint"

export default tseslint.config(
  { ignores: ["dist/", "node_modules/", ".yarn/"] },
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
  }
)
