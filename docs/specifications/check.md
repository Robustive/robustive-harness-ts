# `check` の比べ方と出し方の細かい所

最終更新: 2026-12-25（6 節: RunsInBackend の印は数えないことを、projects.md の 12 節へ案内した）

正は [SPEC](../SPEC.md) の 8.4 節（細かい所は、案）と 1.3 節。ここは、その手順と場合分けの詳しい説明。食い違ったら SPEC が正。根拠は [decisions/025](../decisions/025-check-compares-with-baseline.md)。

## 1. 比べるもの

- 基準（コミットされた図と目次）と、今の定義とコードから作った図の中身を、**ユースケースごと**に比べる。
- 図を、操作ごとに分けたファイル（SPEC の 5.1 節）は、ユースケースの分を、合わせてから比べる。画面が付いて、分け方が変わっても、ファイルの増減そのものは、違いに数えない。
- 比べるのは、図の中身（記号、線、エンティティの組。データの行）と、赤と、警告（読めなかった式）。位置や、絵の文（折り返しなど）だけの違いは、違いにしない。人が直した位置は、違いにならない。

## 2. 警告の基準

- `visualize`（と `update`）が、読めなかった式の一覧を、目次に書く（[toc.md](toc.md) の 1.5）。
- `check` は、今の読めなかった式のうち、目次に無いものを、`regressed`、目次にあって、今は無いものを、`resolved` と言う。
- 照らす鍵は、ユースケース、コース、シーン、ファイル、理由（**行の番号は、鍵にしない**。コードが動くたびに、変わるため。コードを直して行がずれても、`unchanged`）。同じ鍵が、いくつもあれば、数で比べる。
- ほかの警告（画面の読み手、入口の読み手、見た目）は、標準エラーに出すだけで、基準と比べない（要ると分かったら、足す）。

## 3. 出し方（標準出力）

形は、`scaffold` と同じ（木、罫線、字下げ、空行、ラベル、色。[scaffold-typescript.md](scaffold-typescript.md) の 5 節）。文は、英語（SPEC の 8 節）。定義とコードから来る名前（ユースケース、シーン、記号の名前、id）は、書いたとおりに出す。

- **木**: ドメイン（設定の `usecases` のフォルダの直下のフォルダ）ごとに、ユースケースを並べる。ドメインも、ドメインの中のユースケースも、名前の順。ドメインとドメインの間に、空行を 1 つ。全部の組（ドメイン）を比べてから、1 つの木で言う。
- **ユースケースの下の行**: 違いを 1 つ 1 行（`[<ラベル>]: <文>`。何が、どう変わったか）。違いの無いユースケースは、`[unchanged]` の 1 行（`:` も文も無い）。
- ユースケースのラベル（その違いのうち、いちばん重いもの: `regressed` > `deviated` > `resolved` > `unchanged`）は、行には出さず、数に使う。
- **数の行**: 木のあとに空行を 1 つ置いて、`[resolved] <数>, [deviated] <数>, [regressed] <数>, [unchanged] <数>`（ユースケースの数）を 1 度だけ。ドメインごとには、出さない。environment のある設定では、environment ごとに 1 度（見出し `# environment: <名前>` の下に、木と数の行）。ユースケースが 1 つも無ければ、数の行だけ。
- `resolved` か `deviated` があれば、数の行のすぐ下に、直し方を 1 行: `[INFO]: Run "robustive update" with the same arguments to regenerate the diagrams`。
- **ドメインの無い流し方**（設定のファイルが無く、引数で渡す。設定の `usecases` が、ファイルの並びか、直下に定義のあるフォルダ）は、木の 1 段め（ドメインの行）を省く。
- 定義の無くなったユースケースの図（ドメインは、定義からは分からない）は、その図のあるフォルダの組のドメインに入れる。
- 並びは、ドメインの名前の順、ユースケースの名前の順、違いの種類と id の順（D-5）。

```
account
  ├─ signIn
  │     [unchanged]
  └─ viewPublicProfile
        [deviated]: no diagram yet

shop
  ├─ placeOrder
  │     [resolved]: operation with no call site: alternatives/ユーザは注文を取り消す
  │     [deviated]: edge added: システムは在庫を確かめる → 在庫が無い場合_システムは入荷を待つ
  └─ restock
        [regressed]: unread scene expression: goals/システムは在庫を表示する — src/behaviors/stock.ts (no handler table)

[resolved] 0, [deviated] 2, [regressed] 1, [unchanged] 1
[INFO]: Run "robustive update" with the same arguments to regenerate the diagrams
```

違いの文:

| 文 | ラベル | 当たるもの |
| --- | --- | --- |
| `no diagram yet` | `deviated` | 定義はあるのに、基準の図が無い |
| `diagram remains for a use case with no definition: <ファイル>, …` | `deviated` | 定義の無くなったユースケースの図が、残っている |
| `operation with no call site: <コース>/<シーン>` | `regressed`／`resolved` | 呼び出し箇所の無い操作（赤）が、出た／消えた |
| `scene with no incoming edge: <コース>/<シーン>` | `regressed`／`resolved` | 入る線の無いシーン（赤）が、出た／消えた |
| `unread scene expression: <コース>/<シーン> — <道> (<理由>)` | `regressed`／`resolved` | 読めなかった式が、出た／消えた（2 節）。比べる鍵は、目次の文（日本語の理由のまま。`<コース>/<シーン> — <道>（<理由>）`）。端末に出すときだけ、道を、流したフォルダから見た道にし（7 節）、理由を、英語の文にする（`no handler table` など） |
| `placeholder boundary replaced by a screen: <仮のバウンダリ> (<コース>/<シーン>) → <画面>` | `resolved` | 仮のバウンダリ（「（元の画面）」）が、名前のあるバウンダリに置き換わった |
| `screen replaced by a placeholder boundary: <画面> → <仮のバウンダリ> (<コース>/<シーン>)` | `deviated` | その逆 |
| `symbol added: <種類> <名前>`、`symbol removed: <種類> <名前>` | `deviated` | 記号が増えた・減った（種類は `actor`、`boundary`、`control`、`entity`。コントロールの名前は `<コース>/<シーン>`） |
| `renamed: <種類> <前の名前> → <今の名前>` | `deviated` | 記号の名前が変わった |
| `edge added: <元> → <先>`、`edge removed: <元> → <先>` | `deviated` | 線が増えた・減った（コントロールの端は、シーンの鍵） |
| `edge changed: <元> → <先> (<何が>; …)` | `deviated` | 線の文字が変わった（`label: <前> → <今>`。文字が無ければ `none`。複数は ` / ` でつなぐ）、基本コースの線になった（`now on the basic course`）・でなくなった（`no longer on the basic course`） |
| `entity edge added: <コントロール> → <エンティティ>`、`entity edge removed: …` | `deviated` | エンティティの組が増えた・減った |

- 色は、ラベルの文字（角括弧を含む）だけに付ける（`resolved` 緑、`deviated` 黄、`regressed` 赤、`unchanged` 水色。`[pending]` には付けない）。標準出力が端末のときだけ（パイプやファイルへは、付けない。`NO_COLOR` があれば、付けない）。意味は、いつも、ラベルの文字で言う（色だけに、持たせない）。図と目次のファイルには、入れない（D-5）。
- 赤の一覧（SPEC の 5.2 節）と、読めなかった式の一覧（行の番号つき）、図の見た目の警告は、標準エラーに出す。赤の一覧は、終わりの符号を変えない（基準に無い赤を `regressed` として落とすのは、標準出力の、基準との違いのほう）。

## 4. 終わりの符号

| 符号 | 当たるもの |
| --- | --- |
| 0 | `regressed` が無い（`resolved` と `deviated` だけなら、0） |
| 1 | `regressed` がある。記号、名前、線の文字の重なり（R2。基準の図の、今の位置で見る）。規約の写し（定義のための規約を含む）とスキルの写しが古い・無い（SPEC の 8.3 節、8.10 節。[rules.md](rules.md) の 6 節）。`CLAUDE.md` の robustive の節が古い・印が壊れている（印があるときだけ。[init.md](init.md) の 8 節）。読めない図のファイル（図のデータが読めない、形の版が違う）。定義の誤り（違いが無くても。`@next` の誤り、同じ名前のシーン、`static authorizations` の無い Scenario、だれも始められないシーン — SPEC の 4.7 節、4.12 節、4.12.1 節）。定義とコードの、次のシーンの食い違い（SPEC の 4.7 節）。主語が、設定の `architecture` と合わないシーン（SPEC の 4.10 節。設定のファイルを使うときだけ）。登録の表が古い（[registration-tables.md](registration-tables.md)）。バックエンドが Java のときの、中立の形と Java の違い（8 節） |
| 2 | 使い方の誤り |

- **定義が 1 つも無いとき**（設定のファイルを使い、`usecases` のフォルダに定義が無い。[config-file.md](config-file.md) の 6 節）: 2 にしない。標準出力の頭に `[INFO]: no use case definitions yet (<usecases の道>)`（道は、流したフォルダから見たもの）を 1 行言い、図の比べ（1〜3 節、6 節。木と数の行も）は流さない。そのあと、定義が無くてもできる検査を、ふだんと同じ順に流す: 規約の写し、`CLAUDE.md` の節、登録の表（空の表と比べる）、バックエンドが Java なら中立の形と Java の層（8 節）。終わりの符号は、その結果（何も悪くなければ 0）。図を読まないので、画面の一覧（`Views`）が無い、という警告も出ない。environment のある設定でも、見出しを出さずに、この 1 行だけ（まとめの目次も見ない）。`--strict` も、同じ（図の違いが無いので、落とさない）。

- **だれも始められないシーン**（SPEC の 4.12.1 節）: 中身を読めた `static authorizations` のある定義で、図でアクターを出すシーン（画面から操作するシーン、入口のあるシーン、アクターの主語のシーン）が、どの鍵の並びにも無いもの。入口を見るので、コード（`--source`）と入口（`entries`）を読んだあとに、シーンの順に言う（`[WARN]: <ファイル>: <定義>: <コース>/<シーン>: an actor starts this scene, but it is in no list of static authorizations (nobody can start it)`。組と environment をまたいで、同じ行は 1 度だけ）。終わりに `[ERROR]: the definitions have scenes nobody can start (<数>; see the warnings above)`（`static authorizations` の無い Scenario の行のあと。`[HINT]:` の行は、足さない）。違いの数には、入れない。ただし、呼び出す所も無いもの（画面から操作するシーンで、図で、バウンダリが赤い「呼び出し箇所なし」になるもの。SPEC の 5.2 節。図の組み立てと、同じ判定 `isUncalledOperation` を使う）は、警告にとどめる: `[WARN]: <ファイル>: <定義>: <コース>/<シーン>: in no list of static authorizations (nothing calls it either; add it to a list when you build the screen)`（誤りの行のあとに、シーンの順。同じ行は 1 度だけ）。落とさない（`--strict` でも）。終わりの `[ERROR]:` の行の数にも、入れない。コード（`--source`）を読まない流し方では、図が「呼び出し箇所なし」を出さない（ユースケースの名前のバウンダリ）ので、誤りのまま。`@actor` の警告（`… @actor is not used in a definition with static authorizations …`）は、落とさない。
- **アクターの記号の入れ替わり**（SPEC の 4.12.1 節）: 定義に `static authorizations` を足すと、図のアクターが、鍵から作る記号（`actor:member+librarian`）に変わる。`check` は、これを、アクターの記号と線の違い（`deviated`）として言う。プロダクトは、1 度 `update` を流す（位置は、前の記号から引き継ぐ。[layout.md](layout.md) の 2.5 節）。
- 余る図（今の定義では作らない、分けた図の残り）、目次（`README.md`）が無い・違うことは、違いから出るものなので、落とさない（目次だけが違うときは、`[INFO]:` の 1 行で言う）。
- 線の交わり、線が名前や記号の上を通る所、線の文字が矢印を隠す所、横幅の上限を超えていること、記号がつながる相手から遠いこと、記号の無い行が続くことも、警告だけで、落とさない（警告は `show` と同じもの。SPEC の 8.1 節）。

- **`CLAUDE.md` の節**（[init.md](init.md) の 8 節）: 設定のファイルを使うときだけ、設定のファイルのあるフォルダの `CLAUDE.md` に印があれば、印の間が `rules sync` の作るものと 1 バイトも違わないかを、規約の写しのあとに見る。違えば `[ERROR]: <道>: the robustive section differs from what rules sync would write` と `[HINT]: run robustive rules sync`（標準エラー）で 1。合えば `[ok]: <道>`（標準出力）。印が壊れていれば、`init` と同じ誤りの文で 1。印が無い `CLAUDE.md` と、無い `CLAUDE.md` は、見ない。

## 5. `--strict`

- `unchanged` でないもの（`resolved`、`deviated`、`regressed`）が 1 つでもあれば、1。目次（フォルダの目次、全体の目次）だけが違う・無いときも、1。
- 図を作り直さずに出された PR を、CI で止めるため。手元では、引数なしで流す（落とすのは `regressed` だけ）。設定のファイルがあるときも、一緒に渡せる（[config-file.md](config-file.md) の 3 節）。
- 落ちた理由の 2 行（`[ERROR]: --strict: …` と、直し方（`[HINT]:`） — `update` を流して、図と目次をコミットする —）は、標準エラーに、全部を流したあと 1 度だけ。
- 印の無い `README.md`（人の文書）は、`--strict` でも落とさない。
- `visualize` と `update` には渡せない（2）。`check` には、`--relayout` と `--accept-regressed` を渡せない（2）。

## 6. まだ書いていない印

SPEC の 8.4 節と、[scaffold-typescript.md](scaffold-typescript.md) の 7 節。

- 探すのは、`--source`（設定の `source`）から集めたファイル（図の読み手と同じ。試験のファイルは読まない）の中の、`throw new Error("NotImplementedYet: <d>.<u>.<コース>.<シーン>")`（コースは `basics`／`alternatives`／`goals`）。`Error` の引数は、文字のリテラル 1 つ（埋め込みの無いテンプレートの文字も読む）。`throw` でないもの、引数が 2 つ以上のもの、埋め込みのあるものは、数えない。形の違うもの（もとからある「Not implemented」など）も、数えない。
- 数えるのは、`<d>.<u>` が流したユースケースの定義にあり、そのコースに、その `<シーン>` があるものだけ。前の形（`<d>.<u>/<シーン>`）は、読まない（まだ配っていないので。案）。ドメイン `<d>` は、定義のファイルのあるフォルダの名前（設定の `usecases` がフォルダなら、ドメインのフォルダ）。どの関数の中にあるかは、見ない。
- 出し方（標準出力）: ユースケースの下の、違いの行（か `[unchanged]`）のあとに、`[pending]: <コース>/<シーン> (<ファイル>)`。コースは、印の文字から取る。入口の印（Java の入口（8 節）と、TypeScript の behavior の入口のガワ。[scaffold-typescript.md](scaffold-typescript.md) の 1 節）は `[pending]: entry of <コース>/<シーン> (<ファイル>)`。ファイルは、流したフォルダから見た道。並びは、シーンの定義の順、（同じシーンなら）入口が先、ファイル、行の順。数の行の終わりに `, [pending] <数>`（印の数）。
- ラベル（`resolved` など）と、終わりの符号は、変えない。`--strict` のときだけ、1 つでもあれば 1（`[ERROR]: --strict: "not written yet" marks (NotImplementedYet) remain (<数>)` と、直し方の 1 行。図の直し方の行は、図か目次の違いもあるときだけ）。
- 印が 1 つも無ければ、出力は、印を数えなかったときと 1 バイトも違わない。`update` と `visualize` は、印を数えない（出力は変わらない）。
- `RunsInBackend: …` の印（`projects` を書いた形の、behavior の Java で動くシーンと入口のガワ）は、数えない（[projects.md](projects.md) の 12 節）。

```
shop
  └─ order
        [unchanged]
        [pending]: basics/ユーザは押す (src/implementation/shared/behaviors/shop/order.behavior.ts)
        [pending]: goals/システムは出す (src/implementation/frontend-shared/choreographies/shop/order.choreography.ts)

[resolved] 0, [deviated] 0, [regressed] 0, [unchanged] 1, [pending] 2
```

## 7. 作りで決めた細かい所（案）

- 数の行の数は、ユースケースの数（いちばん重いラベルで数える。違いの行の数ではない）。
- 違いの行は、`regressed`、`resolved`、`deviated` の順。
- 赤だった所に画面が付いたときは、`resolved` の 1 行だけを言う（線の入れ替わりは、そこに含める。新しい赤も、同じ）。
- 目次の警告のファイルの道は、目次のフォルダから見た相対の道（`../../src/…`。流したフォルダや機械によらず、同じ文になる）。比べるときの鍵も、この道。
- **端末に出す違いの行のファイルの道は、流したフォルダから見た道**（`src/…`。ユーザーの決定。2026-12-17。目次の道のままでは、流したフォルダからたどれず、同じ出力の終わりの一覧（流したフォルダから見た道）と、形が 2 通りになっていた）。変えるのは、出す文字だけ。比べる中身と、終わりの符号は、変わらない。
- `check` は、ファイルを書き換えない。訊きもしない（作り直すのは `update`）。
- 順: 全部の組の読み（と、読めない図のファイル、重なりの誤り。標準エラー）のあとに、木、数の行、直し方の 1 行（標準出力）。そのあとに、組ごとに、目次の違いの知らせ、赤の一覧、読めなかった式の一覧（標準エラー）。

## 8. バックエンドが Java のとき

SPEC の 8.7 節。細かい所は [scaffold-java.md](scaffold-java.md) の 5 節。設定の `code.backend` が `"java"` なら:

- 図の比べ（1 節から 5 節）は、今までどおり。そのあと（規約の写しを見たあと）に、中立の形と、Java の道具が持つ層を、今の定義から作り直したものと比べる。違えば、どこが違うかを標準エラーに言って、1（`--strict` でなくても。規約の写しの古さと同じ強さ）。無い骨組み、余りの骨組み、生成物と同じ名前の手書きのファイルも、言って 1。全部が合っていれば、標準出力に `[ok]: <中立の形>, the Java layer owned by the tool, and the skeletons`。
- Java の手で書く層（`code.java.implementationMain`）の `throw new NotImplementedYet("<d>.<u>.<コース>.<シーン>")` と、入口の `throw new NotImplementedYet("<d>.<u>.endpoints.<コース>.<シーン>")` を数え、TypeScript の印（6 節）と同じ一覧に入れる（ユースケースの下の `[pending]:` の行と、数の行の数。落とすのは `--strict` だけ）。ファイルの道は、流したフォルダから見たもの。
- Scenes のファイルを渡して絞ったときも、中立の形と Java は、全部を見る。印は、流したユースケースの分だけを数える。
- `code.backend` が `"typescript"` なら、出力は、今までと 1 バイトも違わない。

## 9. `projects` を書いた形

`projects` を書いた形では、規約の写し、スキル、`CLAUDE.md` の節を、役目ごとの根について見る（[projects.md](projects.md) の 9 節）。`check --project <名前>`（その側の書く所だけを言う）は [projects.md](projects.md) の 10 節。
