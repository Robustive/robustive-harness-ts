---
name: robustive
description: プロジェクトを分けた形（約束、フロント、バックエンドを、親のフォルダの下に並べる形）の robustive 駆動開発で、親のフォルダ（コーディネーター）が受け持つ作業の手順。ユースケースを足す・変えるとき、図を見る・直すとき、robustive check の言ったことのうち、定義と図と生成物の側のものを直すときに呼ぶ。
---

# robustive 駆動開発の手順（コーディネーター）

このプロダクトは、親のフォルダの下に、約束（定義、入口の型、中立の形、図）、フロント（TypeScript。1 つか、2 つ以上）、バックエンド（Java）のプロジェクトを並べる。どのフォルダが何かは、親の `CLAUDE.md` の robustive の節の表にある。

ユースケースの定義（Robustive-ts の Scenes と、`Scenario` を継ぐクラス）が正。定義は、フロントとバックエンドの間の約束。定義と入口の型を書く・変えるのは、コーディネーター（親で開いたエージェントか、人）だけ。書き換える命令（`robustive scaffold`、`robustive visualize`、`robustive update`、`robustive rules sync`）も、親でだけ流す。人は、図で流れを確かめる。コードを、定義に合う形に直す（定義や図を、コードに合わせて曲げない）。

エージェントが 1 人でも 3 人でも、同じ手順。フロントとバックエンドの書く所は、ほかのエージェントに渡すか、自分でそれぞれのフォルダへ移って続ける。それぞれの側は、`robustive check --project <名前>` で、自分の書く所を、今の状態から知る（道具は、渡すためのファイルを作らない）。

## どの作業で、どのファイルを読むか

要る手順のファイルだけを読む。

| 作業 | 読むファイル |
| --- | --- |
| 新しいユースケースを足す | [add-usecase.md](add-usecase.md) |
| 今あるユースケースを変える（シーンを足す・消す、名前を変える、分岐を変える、始める種別を変える） | [change-usecase.md](change-usecase.md) |
| `robustive check` の言ったことを直す | [fix-check.md](fix-check.md) |
| 図を見る、図の位置を直す | [diagram.md](diagram.md) |

## 流す命令

ここでは、命令を `robustive <命令>` と書く。頭の `npx`／`yarn`／`pnpm` は、親の `CLAUDE.md` の robustive の節の形に合わせる。

| 命令 | すること | 流す所 |
| --- | --- | --- |
| `robustive visualize` | 図の無いユースケースの図を、初めて作る | 親 |
| `robustive scaffold` | 中立の形、Java の生成物と骨組み、フロントの雛形、登録の表、入口の型のファイルを作る（もうあるファイルは書き換えず、足りないガワを言う） | 親 |
| `robustive update` | 今の図と比べ、違いを言ってから、図を作り直す（位置は引き継ぐ） | 親 |
| `robustive check` | 定義、図、コード、生成物、写しが合っているかを、全部の側について確かめる（書き換えない） | どこでも |
| `robustive check --project <名前>` | その側（フロントかバックエンド）の、書く所（`[pending]`）を言う。終わりの番号は、その側の検査だけで決まる（ほかの側のことは `[INFO]` の 1 行。緑でも、全体が合っているとは限らない） | どこでも（その側のフォルダからの形は、その側の `CLAUDE.md` の節） |
| `robustive show` | 図の中身と、見た目の警告を言う | どこでも |
| `robustive rules sync` | 規約の写し、スキル、`CLAUDE.md` の節を、道具の版に合わせて、役目ごとのフォルダに作り直す | 親 |

## フロントが 2 つ以上のとき

どのフロントが、どのユースケースを始めるかは、定義の `static authorizations` の種別で決まる（設定の `projects.frontend` に、フロントごとの種別を並べる）。そのフロントの種別が 1 つでも並ぶユースケースが、そのフロントのもの。雛形と図（図のフォルダの下の `<フロントの名前>/`）は、フロントごとに作られる。どのフロントの種別も並ばないユースケース（タイマーなど、バックエンドの中で始まるもの）は、TypeScript の雛形を作らず、図は、図のフォルダの下の `<バックエンドの名前>/` に出る。`robustive check` は、フロントごとに、見出し（`# frontend: <名前>`）を出す。

## 書き方の決まり

書き方は、このスキルでなく、規約の写しにある（合うファイルを触ると、読まれる）。手順の途中で書き方に迷ったら、その写しを読む。

- 定義（ドメイン `src/domain`。Scenes、`@next`、`static authorizations`、アクター、入口の型、証拠の型、`@entity`、画面の一覧 `Boundaries`）: このフォルダ（親）の `.claude/rules/robustive-definitions.md`
- フロントの実装: フロントのフォルダの `.claude/rules/robustive-typescript.md`。Java: バックエンドのフォルダの `.claude/rules/robustive-java.md`
