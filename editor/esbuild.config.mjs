// エディタの拡張の、esbuild の設定（SPEC 9.1 節）。build.mjs と、試験が使う。
// - dist/extension.cjs: 拡張の側（VS Code の拡張ホスト。Node の上。vscode は外に置く）
// - dist/webview.js: 画面の側（webview の中。ブラウザ。src/core を束ねる）
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const dir = dirname(fileURLToPath(import.meta.url))
const here = (path) => join(dir, path)

/** 2 つの束の設定（試験も、同じ設定で束ねて確かめる） */
export const extensionOptions = {
  entryPoints: [here("./src/extension.ts")],
  outfile: here("./dist/extension.cjs"),
  bundle: true,
  platform: "node",
  format: "cjs",
  target: "node20",
  external: ["vscode"],
  legalComments: "none",
  logLevel: "warning"
}

export const webviewOptions = {
  entryPoints: [here("./src/webview.ts")],
  outfile: here("./dist/webview.js"),
  bundle: true,
  platform: "browser",
  format: "iife",
  target: "es2022",
  legalComments: "none",
  logLevel: "warning"
}
