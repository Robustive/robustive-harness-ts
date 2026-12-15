# 027 名前と、配る単位

日付: 2026-12-15

## 決めたこと

- npm のパッケージは `robustive-harness-ts`。CLI の命令は `robustive`（`robustive check`）。リポジトリは `github.com/Robustive/robustive-harness-ts`（ユーザーの決定）。
- 設定のファイル（`robustive.config.ts`）と、図のファイル（`*.robustive.svg`）の名前は、変えない。規約の写しは `robustive-typescript.md`。目次の印は、古いもの（`<!-- robustive-d: …`）も、目次として読み続ける。
- 配る単位（案）: リポジトリは 1 つ。配るのは、npm のパッケージ 1 つと、VS Code の拡張（エディタ）1 つ。
- robustive-harness-ts は、npm に登録し、プロダクトが、依存として入れて使う（ユーザーの決定）。

## 比べた案

- はじめの名前 `robustive-d`（パッケージと命令が同じ名前）のままにする。
- 言語ごとに、パッケージを分ける。

## 選んだ理由

- `-ts` は、フロントが TypeScript のプロダクト向け、の意味: この 1 つのパッケージに、バックエンドが TypeScript の分も、Java の分（読み手、雛形）も入れる。
- 設計の判断は、使われ方の前提に合わせる: プロダクトの `node_modules` から動く。プロダクトの版の `typescript` と食い違わない。CI で流せる（終了の符号で、落とせる）。

## 経緯

- はじめは `robustive-d` と呼んだ。2026-12-15 に、今の名前に改めた。
- 今は、まだ登録していない（`package.json` は `private`）。Inspector は、手元の robustive-harness-ts を、依存に足さずに使っている。登録したら、依存に切り替える。
- 公開の範囲、登録する時期、エディタの配り方は、未確定（SPEC の 10 節の 2）。

## SPEC の該当の節

[SPEC](../SPEC.md) の 1.1 節、10 節の 2。
