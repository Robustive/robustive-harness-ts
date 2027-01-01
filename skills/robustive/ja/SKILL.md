---
name: robustive
description: robustive 駆動開発（ユースケースの定義が正で、robustive-harness-ts が雛形と図を作り、check で確かめる開発）の作業の手順。ユースケースを足す・変えるとき、robustive check の言ったことを直すとき、ロバストネス図を見る・直すときに呼ぶ。
---

# robustive 駆動開発の手順

この手順は、バックエンドが TypeScript の形。バックエンドが Java（設定の `code.backend` が `"java"`）のときは、Java の規約の写し（`robustive-java.md`）の「すすめる流れ」に従う。そのとき、TypeScript の behavior の、バックエンドのシーンと入口（`endpoints`）のガワは、Java で動くので、書かない（雛形は、初めから `throw new Error("RunsInBackend: …")` で出る。`check` は数えない）。前の雛形で、`NotImplementedYet` が残っている behavior のバックエンドのシーンと入口は、`RunsInBackend: …` の形（印の頭の語だけを替える）に置き換え、中身は書かない。

このプロダクトは、ユースケースの定義（Robustive-ts の Scenes と、`Scenario` を継ぐクラス）が正。道具 robustive-harness-ts が、定義から雛形とロバストネス図を作り、`robustive check` が、定義と、図と、コードが合っているかを確かめる。人は、図で流れを確かめる。コードを、定義に合う形に直す（定義や図を、コードに合わせて曲げない）。

## どの作業で、どのファイルを読むか

要る手順のファイルだけを読む。

| 作業 | 読むファイル |
| --- | --- |
| 新しいユースケースを足す | [add-usecase.md](add-usecase.md) |
| 今あるユースケースを変える（シーンを足す・消す、名前を変える、分岐を変える） | [change-usecase.md](change-usecase.md) |
| `robustive check` の言ったことを直す | [fix-check.md](fix-check.md) |
| 図を見る、図の位置を直す | [diagram.md](diagram.md) |

## 流す命令

ここでは、命令を `robustive <命令>` と書く。頭の `npx`／`yarn`／`pnpm` は、`CLAUDE.md` の robustive の節の形に合わせる。

| 命令 | すること |
| --- | --- |
| `robustive visualize` | 図の無いユースケースの図を、初めて作る |
| `robustive scaffold` | 雛形と、登録の表を作る（もうあるファイルは書き換えず、足りないガワを言う） |
| `robustive update` | 今の図と比べ、違いを言ってから、図を作り直す（位置は引き継ぐ） |
| `robustive check` | 定義、図、コードが合っているかを確かめる（書き換えない） |
| `robustive show` | 図の中身と、見た目の警告を言う |
| `robustive rules sync` | 規約の写しと、このスキルを、道具の版に合わせて作り直す |

## 書き方の決まり

書き方は、このスキルでなく、規約の写しにある（合うファイルを触ると、読まれる）。手順の途中で書き方に迷ったら、その写しを読む。

- ドメイン（`src/domain`。定義の Scenes、`@next`、`static authorizations`、アクター、入口、証拠の型、`@entity`、画面の一覧 `Boundaries`）: 規約の写しのフォルダ（既定は `.claude/rules/`）の `robustive-definitions.md`
- 実装（behavior、画面、`Views`、入口のデータ）: 同じフォルダの `robustive-typescript.md`（バックエンドが Java なら `robustive-java.md` も）
