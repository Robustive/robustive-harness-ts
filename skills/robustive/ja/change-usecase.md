# 今あるユースケースを変える

バックエンドが TypeScript のときの手順（Java なら、`robustive-java.md` の「すすめる流れ」）。書き方は、規約の写し（ドメインの `robustive-definitions.md`、実装の `robustive-typescript.md`）に従う。この文は、順番と、確かめることだけ。分岐の正は定義なので、コードより先に、定義を直す。定義と behavior のほか、画面の `trigger`、`Boundaries`、画面の外の入口（設定の `entries` の元のコード）を変えたときも、図を作り直す（8）。

## 手順

1. 定義を直す（シーンを足す・消す、名前を変える、`@next` を変える、`static authorizations` を直す）。
2. `robustive update <定義のファイル>` で図を作り直し、言われた違い（`deviated` の行）が、変えたとおりかを読む。流れを変えたときは、図を、人に確かめてもらう。
3. `robustive scaffold` を流す。登録の表が作り直され、もうある behavior と choreography には、足りないガワが `[missing]` で出る（ファイルは書き換えない）。
4. `[missing]` のガワを、そのファイルの表に足し、次のシーンへの `return` を書く。
5. 消したシーンの処理の項目を消す（型の検査が、余りを言う）。シーンの名前を変えたときは、behavior、choreography、画面の `trigger`、試験の名前を、全部、新しい名前にする（古い名前を `keys` で引くと、実行時に `UnknownScene` になる）。
6. プロダクトの型の検査（`tsc --noEmit` など）を流し、止まった所を直す。
7. 試験を直して、流す。`robustive scaffold` が言う、試験の無い道筋を足す。
8. `robustive update` で図を作り直し、`robustive check` を流す。言われたことは [fix-check.md](fix-check.md) の手順で直す。
9. 作り直した図を、変えたコードと同じ PR に入れる。同じ図を触った PR どうしがぶつかったら、main を取り込んだあとで `robustive update` で作り直す（図のファイルを、手で混ぜない）。図だけを変える PR でも、PR への貼り方は [add-usecase.md](add-usecase.md) の手順 11 に従う。

## 確かめること

- `robustive check` が 0 で終わる。`[pending]` が残っていない。
- 名前を変えたシーンの、古い名前が、コードと試験に残っていない。
- 図は `update` で作り直した（位置は引き継がれる。人が直した位置を消す `--relayout` は、要るときだけ）。
