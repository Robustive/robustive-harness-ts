# 007 定義は、コンパイラの API で読む（実行しない）

日付: 2026-12-10

## 決めたこと

実装は TypeScript。Node で動く CLI。定義は、TypeScript のコンパイラの API で読む（実行しない）（D-7）。

## 比べた案

- 定義を実行して、値を取る。

## 選んだ理由

- Scenes は型なので、実行しても取れない。型と、JSDoc と、behavior の構文を読む。
- あとで作るエディタ（VS Code の拡張）と、配置と書き出しのコードを共有できる。

## 経緯

- 設定のファイル（`robustive.config.ts`）だけは、実行して読む（プロダクトのコードは、読むだけで実行しないが、設定は別）。[021](021-exception-entry-and-config-file.md)。

## SPEC の該当の節

[SPEC](../SPEC.md) の 3 節（D-7）、8.2 節。
