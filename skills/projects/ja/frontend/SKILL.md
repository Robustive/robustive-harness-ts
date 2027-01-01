---
name: robustive-frontend
description: プロジェクトを分けた形の robustive 駆動開発で、フロント（TypeScript）のフォルダが受け持つ作業の手順。渡されたユースケースの behavior のフロントのシーン、choreography、画面、試験を埋めるとき、robustive check --project の言ったことを直すときに呼ぶ。
---

# robustive 駆動開発の手順（フロント）

このフォルダは、プロダクトのフロントの 1 つ。全体の流れ（定義、図、`scaffold`）は、親のフォルダのコーディネーター（親で開いたエージェントか、人）が受け持つ。このスキルは、フロントの持ち場の手順。

- 持ち場: behavior のフロントのシーン、フロントの choreography、画面、試験。behavior の中でも、バックエンドのシーンと入口の中身は、Java の側が書く。
- シーン、分岐、始められる種別、入口を変えたくなったら、コードで合わせず、コーディネーターに頼む（変えたいことと、理由を伝える）。定義が変わると、`robustive check --project` の言う書く所も変わる。
- 書く所と、終わりは、`robustive check --project <このフロントの名前>` で知る。このフォルダから流す形（1 つの命令）、直さないもの、流さない命令は、このフォルダの `CLAUDE.md` の robustive の節にある。

## どの作業で、どのファイルを読むか

| 作業 | 読むファイル |
| --- | --- |
| 渡されたユースケースを埋める | [implement.md](implement.md) |
| `robustive check --project` の言ったことを直す | [fix-check.md](fix-check.md) |

## 書き方の決まり

書き方は、このスキルでなく、規約の写し（このフォルダの `.claude/rules/robustive-typescript.md`）にある（合うファイルを触ると、読まれる）。
