#!/usr/bin/env node
import { askFromTerminal, colorOf, run } from "./command.js"

process.exitCode = run(process.argv.slice(2), {
  stdout: (text) => process.stdout.write(text),
  stderr: (text) => process.stderr.write(text),
  // 色は、標準出力が端末で、NO_COLOR が無いときだけ（SPEC 8.4 節）。update が作り直すかは、標準入力と標準出力が、どちらも
  // 端末のときだけ訊く（SPEC 8.5 節）
  color: colorOf(process.stdout.isTTY, process.env),
  ...(process.stdin.isTTY && process.stdout.isTTY ? { ask: askFromTerminal } : {})
})
