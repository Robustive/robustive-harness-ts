// エディタの拡張を、2 つの束にする（yarn editor:build）
import { build } from "esbuild"
import { extensionOptions, webviewOptions } from "./esbuild.config.mjs"

await build(extensionOptions)
await build(webviewOptions)
