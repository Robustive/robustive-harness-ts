# `visualize`、`update` の動きの細かい所

最終更新: 2026-12-24（定義が 1 つも無いとき、visualize と update が、言って 0 で終わることを書いた）

正は [SPEC](../SPEC.md) の 8.5 節（細かい所は、案）。`check` の比べ方は [check.md](check.md)。ここは、手順と場合分けの詳しい説明。食い違ったら SPEC が正。根拠は [decisions/026](../decisions/026-separate-generate-update-check.md)。

言葉: **シナリオ**は、Scenes のファイル 1 つ（= ユースケース 1 つ）。絞れる単位は、シナリオ（Scenes のファイルを、引数に渡す）。1 つのファイルに Scenes の定義が 2 つ以上あれば、それぞれ図にする。

**定義が 1 つも無いとき**（ユーザーの決定。2026-12-24。設定のファイルを使い、設定の `usecases` のフォルダに、定義のあるファイルが 1 つも無い。`init --no-example` の直後など）: `visualize` も `update` も、標準出力に `[INFO]: no use case definitions yet (<usecases の道>)`（道は、流したフォルダから見たもの。`check` と同じ文）を 1 行言い、図も目次も作らずに 0 で終わる（前は、誤り（2）と、長い使い方の文）。environment のある設定でも、この 1 行だけ。Scenes のファイルを渡したときは、今までどおり、使い方の誤り（2。`usecases` に無いファイル）。引数だけで流すとき（設定のファイルが無い）は、Scenes のファイルを必ず渡すので、この場合に当たらない（無いファイルは、今までどおり誤り）。[config-file.md](config-file.md) の 2 節。

## 1. `visualize`

- 図がもうあるシナリオ（出力先に、そのシナリオの図のファイルが 1 つでもある）は、作らない。名前が前から重なる別のユースケース（`signIn` と `signInWithGoogle` など）の図は、図のデータのユースケースの名前でも確かめて、取り違えない。
- Scenes のファイルを名指しして、その図がもうあれば、断る（1）。`[ERROR]: <ファイル>: the diagram of <ユースケース> already exists (<図>); use robustive update to regenerate it` と言う。名指しの `visualize` は、渡したシナリオの 1 つでも図があれば、どれも作らずに 1。
- 名指ししない（設定の全部が対象）ときは、図の無いシナリオだけを作り、もうあるものは、飛ばす（0。標準出力の木に、`[exists]` で出す。1.1）。
- `--relayout` は、渡せない（使い方の誤り 2。置き直すのは、`update --relayout`）。
- 作った図について、比べの文（`check` と同じ形のログ。`[deviated]: no diagram yet`）は、出さない。赤があっても、止めない（比べる基準が、無いので）。

### 1.1 標準出力

形は、`scaffold` と同じ（木、罫線、字下げ、空行、ラベル、色、リンク、数の行。[scaffold-typescript.md](scaffold-typescript.md) の 5 節）。

```
account
  ├─ signIn
  │     [exists]: diagrams/account/signIn.robustive.svg
  └─ viewPublicProfile
        [gen]: diagrams/account/viewPublicProfile.ユーザは開く.robustive.svg
        [gen]: diagrams/account/viewPublicProfile.ユーザは閉じる.robustive.svg

authentication
  └─ issueNonce
        [gen]: diagrams/authentication/issueNonce.robustive.svg

[gen] 3, [exists] 1
[INFO]: Scenarios that already have diagrams were left as they are (run "robustive update" to regenerate them)
```

- **木**: ドメイン（設定の `usecases` のフォルダの直下のフォルダ）ごとに、シナリオ（ユースケースの名前）を並べる。ドメインも、ドメインの中のシナリオも、名前の順。ドメインとドメインの間に、空行を 1 つ。シナリオの下に、図のファイルごとの 1 行。
- **ラベル**: 作った図は `[gen]: <道>`（緑）、もうあって飛ばしたシナリオの、今ある図は `[exists]: <道>`（グレー）。操作ごとに分かれた図は、図の数だけ並ぶ（図のファイルの名前の順）。道は、出力先のフォルダと図のファイルの名前をつないだもの（設定のファイルを使うときは、流したフォルダから見たもの。引数で渡したときは、`--out` の書き方のまま）。
- **数の行**: 木のあとに空行を 1 つ置いて、`[gen] <数>, [exists] <数>`（図のファイルの数）。
- **案内**: `[exists]` が 1 つでもあれば、数の行のすぐ下に、1 度だけ `[INFO]: Scenarios that already have diagrams were left as they are (run "robustive update" to regenerate them)`（グレー）。
- **ドメインの無い流し方**（設定のファイルが無く、引数で渡す。設定の `usecases` が、ファイルの並びか、直下に定義のあるフォルダ）は、木の 1 段め（ドメインの行）を省く。シナリオの行（`  ├─ `、`  └─ `）と、その下の行は、そのまま。
- **色とリンク**は、`scaffold` と同じ決まり（標準出力が端末で、`NO_COLOR` が無いときだけ。道は、端末のハイパーリンク）。
- **順**: 全部の組（ドメイン）の図を書いてから、木と数の行を出す。そのあとに、赤くしたものの一覧と、読めなかった式の警告（標準エラー。今までと同じ文）を出し、最後に、目次を書いて `[gen]: <目次のファイル>` と言う（フォルダの目次、全体の目次、environment のあるときは、まとめの目次。中身が変わったときだけ）。
- environment のある設定では、environment ごとに、見出し（[config-file.md](config-file.md) の environment の節）、木、数の行（と案内）を出す。案内は、environment ごとに 1 度。
- 名指しで図がもうあるときの誤り（標準エラー、1）は、木を出さない（何も書かないので）。

## 2. `update`

- `check` と同じに比べ、同じログ（ドメインごとの木、違いの行、数の行。色の付け方も同じ。[check.md](check.md) の 3 節）を標準出力に出してから、書き換える。全部の組を比べてから、1 つの木で言い、数の行は 1 度だけ（environment のある設定では、environment ごと）。直し方の 1 行（`[INFO]: Run "robustive update" …`）と、`[pending]` の行は、出さない。ログは、書き換える前に出す（そのあとに、赤の一覧と読めなかった式の一覧（標準エラー）、訊く文、`[gen]:`、`[delete]:` の行）。
- **`regressed` のシナリオは、書き換えない**（そのシナリオだけを止める。ほかは、書き換える）。1 つでも止めたら、終わりの符号は 1。標準エラーに、`[ERROR]: regressed scenarios were not written: <名前…>` と `[HINT]: fix the implementation; to pass them knowingly, run with --accept-regressed` を出す。分かっていて通すときは、`--accept-regressed`（シナリオを変えて、未実装の赤が出た図を、人のレビューに出すとき。ログには、`regressed` の行が残る）。
- **作り直しても、必須の重なりが残る図は、書き換えない**（その図のファイルだけを止める。ほかは、書き換える。消しもしない）。終わりの符号は 1。標準エラーに、`[ERROR]: <図>: the regenerated diagram still has overlaps, so it was not written: overlaps (n): …` と `[HINT]: lay it out again with --relayout (positions fixed by hand are lost), or move symbols with robustive move and run robustive update again` を出す（SPEC の 6.3 節）。
- **端末（標準入力と標準出力が、どちらも端末）では、書き換える前に訊く**: `Regenerate the diagrams? [Y/n] `。Y（か、そのまま Enter）で、書き換える。n なら、書き換えずに 0（`regressed` があっても 0。何も書かないので）。書き換えるものが無ければ、訊かない。訊くのは、全部のログを出したあとに、1 度だけ。
- **端末でないとき（エージェント、CI、パイプ）は、訊かずに書く**。
- 図の無いシナリオは、`update` も作る（`[deviated]: no diagram yet` と言う）。
- 位置は、引き継ぐ（SPEC の 6.3 節）。`--relayout` で、置き直す（中身が `unchanged` でも、書き換える）。中身が `unchanged` でも、絵の文が違えば（道具の版が上がった、など）、書き換える。
- 目次と、目次の警告の節も、書き換える（書き換えなかった `regressed` のシナリオの分は、今のまま）。
- 書くのは、中身の変わったファイルだけ。書いたファイルは `[gen]: <ファイル>`、消したファイルは `[delete]: <ファイル>`。

### 2.1 もう作らない図を消す（案）

シナリオごとに比べるので、古い分けた図が残ると、基準が狂う。そのため:

- 作り直したシナリオの名前で始まる図のファイル（`<シナリオ>.robustive.svg`、`<シナリオ>.<始まり>.robustive.svg`）のうち、今回作らなかったものを、消し、`[delete]: <ファイル>` と言う。名前が前から重なる別のユースケースの図は、図のデータのユースケースの名前でも確かめて、消さない。
- 書き換えなかったシナリオの分は、消さない。
- 定義の無くなったシナリオの図は、消さない（`check` が、`deviated` として言う。人か、エージェントが消す）。

## 3. 引数

- 一緒に渡せる引数（設定のファイルがあるとき。SPEC の 8.2 節）: `visualize` は、Scenes のファイルと `--config`。`update` は、それに `--relayout` と `--accept-regressed`。`check` は、Scenes のファイル、`--config`、`--strict`。
- `--strict` は、`check` だけ。`check` に `--relayout` を渡したら、2。
- `--source` は、次の `-` で始まる引数までを読む。試験のファイル（`*.spec.*`、`*.test.*`）と `.d.ts` は読まない。
