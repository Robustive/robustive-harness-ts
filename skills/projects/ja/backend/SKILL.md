---
name: robustive-backend
description: プロジェクトを分けた形の robustive 駆動開発で、バックエンド（Java）のフォルダが受け持つ作業の手順。渡されたユースケースの Java の振る舞いの骨組み（シーンのメソッド、入口のメソッド）と試験を埋めるとき、robustive check --project の言ったことを直すときに呼ぶ。
---

# robustive 駆動開発の手順（バックエンド）

このフォルダは、プロダクトのバックエンド（Java）。定義を書くこと、図、`scaffold` は、親で開いたコーディネーター（エージェントか、人）の仕事。このスキルは、Java を書く所の手順だけを持つ。

- 持ち場: 手で書く層の振る舞い `<Usecase>Behavior`（既定は `implementation/src/main/java`）、その試験（既定は `implementation/src/test/java`）、証拠の型の実装（既定は `domain/src/main/java`）。置き場は、このフォルダの `CLAUDE.md` の robustive の節の表にある。
- Usecase API（HTTP の入口。`implementation` の `backend` のパッケージの `UsecaseApi`、`UsecaseApiController`、`ActorResolver`、`Application`、`BackendDependencies`）と、Gradle の設定は、`robustive init` が置いた、プロダクトのもの（手で直してよい）。ユースケースを足したら、`BackendDependencies.java` に、その `Deps` を書き足す。
- 道具が持つ層（`domain/src/generated/java`、`implementation/src/generated/java`）と、中立の形（約束のフォルダの `scenes.json`）は、直さない。`robustive scaffold` が作り直す。
- 入口の値の形は、定義の隣の入口の型（約束のフォルダ）で決まる。Java の入口の値の読み手は、そこから作られる。形を変えたくなったら、Java で合わせず、コーディネーターに頼む（変えたいことと、理由を伝える）。
- 書く所と、終わりは、`robustive check --project <バックエンドの名前>` で知る。流し方と、触ってはいけないものの一覧は、`CLAUDE.md`（このフォルダ）の robustive の節を見る。

## どの作業で、どのファイルを読むか

| 作業 | 読むファイル |
| --- | --- |
| 渡されたユースケースを埋める | [implement.md](implement.md) |
| `robustive check --project` の言ったことを直す | [fix-check.md](fix-check.md) |

## 書き方の決まり

書き方は、このスキルでなく、規約の写し（このフォルダの `.claude/rules/robustive-java.md`。決まり 1〜12）にある（`.java` を触ると、読まれる）。
