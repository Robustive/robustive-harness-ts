# TASK-TREE

最終更新: 2026-12-25（T-11.4a: Java 版の usecaseApi の仕様を書いた。実装中）

状態: `[ ]` 未着手、`[~]` 進行中、`[x]` 完了、`[?]` ユーザーの確かめ待ち。節の番号は、`docs/SPEC.md` の節。作業の仕方の学びは `docs/LESSONS.md`、直ったが説明できていないことは `docs/UNRESOLVED.md` に書く（ここには溜めない）。

## 段取りの考え方

- **絵が読みやすいかを、いちばん先に確かめる。** 配置と線が読みにくければ、あとの段（位置の引き継ぎ、エディタ）を作っても、使われない。T-1 の終わりで、実物の図を、ユーザーに見てもらう。
- **エディタは、最後。** CLI の出す図に納得してから作る。それまで、位置は、データの行を文として直せる。
- 段ごとに、試験を書く。出力は、文として比べる（同じ入力から、同じ出力。SPEC の D-5）。

## T-0 準備

- [x] T-0.1 リポジトリを作り、`CLAUDE.md`、`docs/SPEC.md`、`docs/TASK-TREE.md` を置く
- [x] T-0.2 つながり、バウンダリ、エンティティの取り方と、進め方を、ユーザーに確かめた（SPEC の 4.2 から 4.6 節、D-9、D-10）。残りは、SPEC の 10 節

## T-1 まず、絵を出す（最初のマイルストーン）

ゴール: 見本の Scenes から、`<ユースケース>.robustive.svg` ができ、ブラウザと GitHub で、画像として読める。

- [x] T-1.1 土台（yarn、TypeScript、vitest、eslint、prettier、`bin`）。`CLAUDE.md` のコマンドの節を、実際の形に直す
- [x] T-1.2 Scenes を読む（4.1 節、4.7 節）: 型の名前、3 つのコース、シーンの並び、条件と主語の切り分け、注記のタグ（`@actor`、`@boundary`、`@from`、引数の `@entity`）
- [x] T-1.3 図の中身を組み立てる（4 節）: 記号と線の一覧。id の付け方（5 節）
- [x] T-1.4 初めの置き方（6.1 節、6.2 節）: 格子、文字の折り返し、空の列と行を詰める
- [x] T-1.5 SVG を描く（5 節、7 節の初めの形）: 記号 4 種類、線、矢印、条件の文字、データの埋め込み
- [x] T-1.6 `generate` のコマンド（8 節）
- [x] T-1.7 見本を 3 つ書き（小さいもの、代替コースが多いもの、名前が長いもの）、出力を、文の見本として試験に持つ
- [x] T-1.8 手元で、Inspector の Scenes に流し、図をユーザーに見てもらった。決まった直し: goals をコントロールとバウンダリの組に、エンティティの共有と分割、線の文字に升を取る（T-3.3）

## T-2 つながりを読み、位置を保ち、ずれを見つける

- [x] T-2.1 behavior から、つながりを読む（4.3 節）
- [x] T-2.5 画面のコードから、バウンダリを読む（4.4 節。`.vue` の `<script>` を含む）
- [x] T-2.6 型の宣言の `@entity` を読む（4.5 節。`--project` で型をたどる）
- [x] T-2.7 goals の行き先を、`navigateTo` と `Boundaries` から読む（4.6 節）
- [x] T-2.8 `--source`、`--project`、`--trigger`、`--navigate` の引数（8 節）
- [x] T-2.2 位置の引き継ぎ（6.3 節）と、`--relayout`
- [x] T-2.3 `check` のコマンド（8 節）: 定義とのずれ、升の重なり、線が記号の上を通る警告
- [x] T-2.9 操作を受けるバウンダリの名前を、`Boundaries` にそろえる（画面の一覧 `Views` を読み、部品から画面へ import をたどる。4.4 節）
- [x] T-3.15 図を、操作ごとに分ける（5.1 節。条件の無い線が、1 つのバウンダリやコントロールから 2 本以上出ない図にする）。大きなユースケース（Inspector の subscribe、organize、operate）が読めなかったことへの直し
- [x] T-3.17 同じ操作を始める画面を、1 つのバウンダリにまとめる（5.1 節。名前は ` / ` で並べる）
- [x] T-3.18 つながらないシーンを、誤りとして赤で見せる（5.2 節。画面から呼ばれていないユーザの操作は、赤い矢印を、どこにも着けずに描く）
- [x] T-3.19 呼ばれていない操作の見せ方を改める（5.2 節。赤い「呼び出し箇所なし」のバウンダリを置き、線は、ふつうにつなぐ。見えない記号は、やめる）
- [x] T-3.20 赤くなったもの（呼び出し箇所の無い操作、入る線の無いシーン）を、generate と check の終わりに、一覧で出す（5.2 節）。あわせて、Inspector の入る線の無い 3 つが、読み方の拾い漏れかを調べる
- [x] T-2.10 generate が、図の目次（出力先の README.md）を書く（5.3 節。誤りのある図が分かる）
- [x] T-2.11 behavior の読み方を広げる（4.3 節。処理の値や引数に出る、同じファイルの関数の名前もたどる）
- [x] T-2.12 目次に、作った日時と、元になったブランチとハッシュを書く（5.3 節）
- [ ] T-3.16 残る課題: 見本の placeOrder の残り。横の流れの上の記号で、線が名前を通る所（28 か所）
- [x] T-3.21 線の多い図の置き方（層に分ける置き方。boot は、交わり 6 → 1）。縦の向き（上から下）は、ユーザーが了承
- [x] T-3.22 1 枚の図に、アクターの操作が 2 つ以上あるとき、操作ごとに行を分ける（6 節。ユーザーが、registerMember の After を選んだ）
- [x] T-3.23 同じアクターが 2 つ以上の行の操作をする図: 原則は 1 つのアクターから線、込むときだけ行ごとに出す。エディタで切り替えられる（6 節、9.1 節）
- [x] T-4.8 エディタ: ダブルクリックでの切り替えが、効くときと効かないときがある（ユーザーの報告）のを直す。分けたアクターを、同じ名前のアクターに重ねて放して、まとめる（ダブルクリックは、ユーザーが実際の画面で確かめた）
- [x] T-4.9 エディタ: メッセージ欄の高さを固定にする（文の長さで、図の位置が動かないように。ユーザーの報告）。ユーザーが、実際の画面で確かめた（重ねてまとめる操作も）
- [ ] T-3.24 分けたアクターの番号（`#<n>`）の細かい所: 人が行の上下を入れ替えた、3 行以上の図をエディタで分けると、番号が CLI とずれ、作り直しで `#2` と `#3` の位置が入れ替わることがある。1 つのバウンダリを 2 つの行が共有する図の扱い
- [x] T-3.14 名前を、記号の横（左か右）にも置けるようにする（上にも下にも線が出る記号で、線が名前を通るのを減らす）
- [x] T-2.4 使い方の文書（`README.md`）: 入れ方、コマンド、注記の書き方、CI での `check`

## T-3 線を読みやすくする（T-1.8 の結果で、要るものだけ）

- [ ] T-3.1 直角の線で、記号を避けて通す
- [ ] T-3.2 同じ道を通る線を、ずらす
- [x] T-3.3 線の文字にも、升を取る（7.1 節）。記号、名前、線の文字の重なりは、見本と Inspector の 5 つで 0
- [x] T-3.5 折り返しをそろえ、升の幅を 60 に詰めた
- [x] T-3.6 言葉の途中で切らない折り返し（`Intl.Segmenter`）と、画面でない所から始まるユースケースの出し方（4.4 節）
- [x] T-3.4 入る線の無いシーンと、遠くに置かれる記号の、置き方を直す（Inspector の boot で、長い線と交わりの元になっている）
- [x] T-3.7 横幅の上限（既定 1200、`--max-width`）と、つづら折り（6.5 節）
- [x] T-3.8 置いたあとに、線の交わりを減らす形を探す（枝を、基本コースの上と下のどちらに出すかの入れ替え、アクターから出る線の通り道。見本の placeOrder の「ユーザは支払いの方法を変える」は、上を通せば交わらない）
- [x] T-3.9 線が下から来る、下へ出るときに、名前を記号の上に逃がす。わずかに斜めの線を、水平か垂直にそろえる（6.6 節）
- [x] T-3.10 置いたあとの探しを、大事さの順（横幅、交わり、線と文字の重なり）に合わせる。基本コースは斜めになってよい（6.6 節）
- [x] T-3.11 文字のある線も、始点から終点まで、まっすぐ引く。文字は、線の上の 1 点（`t`）に置く（7.1 節）。線が、ほかの線の文字を通るのを、交わりに数える
- [x] T-3.12 行きと帰りの 2 本の線を、平行にずらす。線が、ほかの記号の絵の上を通るのを、交わりに数える（6.6 節、7.1 節）
- [x] T-3.13 交わる所で、片方の線を、半円で飛び越えさせる（線のジャンプ。7.2 節）

## T-4 エディタ（VS Code の拡張。9 節）

- [x] T-4.1 配置と書き出しを、ブラウザでも動く形に分ける（Node の機能に寄らない）
- [x] T-4.2 図のファイルを開いて、表示する
- [x] T-4.3 記号を掴んで、升から升へ動かす（埋まっている升には、置けない）。元に戻す、やり直す
- [x] T-4.4 保存（CLI と同じ書き出しを通す）
- [x] T-4.6 人が、実際の VS Code で見る（ユーザーが、記号を動かす版を試して「良かった」。線の文字と名前の側を動かす版は、まだ）
- [x] T-4.7 線の文字（`t`）と、名前の側を、エディタで動かす
- [ ] T-4.5 拡張の入れ方と、配り方

## T-5 配る（T-0.2 の答えによる）

- [x] T-5.1 npm に登録する（2026-12-23 に決まった: 名前は `@robustive/robustive-harness-ts`、だれでも入れられる、Apache-2.0、初めの版は 0.1.0、`v<版>` のタグで GitHub Actions が出す。準備は済（サブエージェント。メインが、`package.json` の差分を読み、試験 819 件・lint・型の検査・見本の作り直し（図と Java の生成物の差分 0）・3 つの見本の `check`（0）を流した。配布物を空のフォルダに入れた試し（命令、型の import、`rules sync`、`check`、`scaffold`）と、定義の手順を手元で流したこと、`yarn npm publish --dry-run` は、サブエージェントの報告）。`NPM_TOKEN` は、リポジトリの Secrets に置かれた（ユーザー）。`v0.1.0` のタグを push した（2026-12-23）が、GitHub Actions は `yarn npm publish` で落ちた（PUT が 404。lint・型の検査・組み立て・試験までは通過。npm には出ていない。Release も無い）。原因: `.yarnrc.yml` に公開先が無く、Yarn 4 の既定の中継（registry.yarnpkg.com）へ出していた（robustive-ts は `npmPublishRegistry` を持つ。メインが、写すときに見落とした。トークンは正しかった）。`.yarnrc.yml` に足し、push して、タグ `v0.1.0` を付け直した（`bf5e285`）。GitHub Actions は通り、Release `v0.1.0` もできた。ただし npm には、まだ `0.1.0` が見えない: あるのは `0.0.0-stage`（説明は `Temporary package placeholder for staged publishing`。2 ファイル）だけ。npm の「段階つきの公開」で、`0.1.0` は承認待ち、と見ている。→ 承認の操作は要らなかった: 2 分あと（11:59 UTC）に、`0.1.0` が自動で出た（`latest` は `0.1.0`。仮の版 `0.0.0-stage` は残る）。メインが、空のフォルダに npm から入れて、`npx robustive --help` が動くことを確かめた。済。残り: 3 つのセッションへ知らせる。気づき: 古い名前で `Evidence` を import した定義は、分かりにくい止まり方をする（`a type whose name cannot be resolved`）。見本の tsconfig の `baseUrl` は、TypeScript 7 が断る）。前の文: npm に登録する（ユーザーの決定: 登録し、プロダクトの依存として使う。SPEC の 1.1 節）。名前は、決まった（`robustive-harness-ts`。命令は `robustive`）。確かめ待ち: 公開の範囲、時期（SPEC の 10 節の 2）
- [x] T-5.3 robustive-java の公開された jar（Maven Central の `io.github.robustive:robustive-java:0.1.0`。2026-12-23 に先方が公開。`e79b0fe`）に、雛形の出したものを当てる。メインが、見本 `examples/app-java` の Java（道具の作った層、骨組み、手書き）を、公開された jar でコンパイルし、試験 12 件が通ることを確かめた（手元の SNAPSHOT の jar のときと同じ）。SPEC 8.7 節の座標は、もう合っている。手元で見本を流すときの jar は、このあと、公開された 0.1.0 を使う
- [~] T-5.2 Inspector で使い始める（ユーザーの決定: 手元の robustive-harness-ts で図を作る（依存は足さない）。置き場は `docs/robustness-diagrams/`（古い手描きの図は残す）。全部のユースケース。`check` は、手で流すスクリプトだけ）
  - [x] T-5.2.1 全部のユースケース（7 つのドメイン、40 ほど）で作って、読めない図と、読み方の拾い漏れを洗い出す（robustive-harness-ts の側）
  - [x] T-5.2.4 目次の日時、ブランチ、コミットを、図ごとの行に持つ（5.3 節。PR どうしが、1 行でぶつからないように）
  - [~] T-5.2.2 見つかった所を直す（robustive-harness-ts の側）
    - [x] 読み方の拾い漏れ（オブジェクトの別名、シーンを返す関数、中継の誤った警告）。Inspector の赤は 38 → 28
    - [x] 画面の外から始まるユースケース（4.4.1 節。`--entry`。MCP →「エージェント」と「MCP」、定期のジョブ →「サービス」と「Timer」、PMO はアクター、HTTP は注記。ユーザーの決定）。`--entry` は入った。残り: 入口がシステムのシーンに入るとき、その前の `ユーザは…` が赤く残る（Inspector で 12 件）→ ユーザーの決定: 今のまま、赤で残す
    - [x] 2 つ以上のシーンから入る goals などを、入る元ごとの記号に分ける。エディタで、重ねてまとめる、ダブルクリックで分ける（ユーザーの決定）
    - [x] ドメインごとのフォルダと、全体の目次（`--root`。ユーザーの決定）。Inspector の交わりは 31 → 2
    - [ ] 縦に長くなった図（brief は 1152×2460）と、update の置き方を見直す
    - 「（元の画面）」は、今のまま（ユーザーの決定）
  - [x] T-5.2.3 Inspector に、図、目次、`yarn diagrams`／`yarn diagrams:check`、CLAUDE.md の決まりを入れる（Inspector の PR）。Inspector の PR #347 を出した（202 枚、`scripts/diagrams.sh`、決まり。`check` は 0）。2026-12-11 にマージ（main に 202 枚）
  - [ ] T-5.2.5 Inspector の側の残り: PR の説明に図を貼る方法の確かめ、attachFile の `@boundary` の注記、赤の 26 件を inspector-pmo に知らせる
  - [x] T-5.2.6 位置を引き継ぐとき、新しい記号が、図の遠くに置かれる（Inspector の schedule「ユーザは定期の回を元に戻す」。ユーザーの報告。6.3 節）。直した（入れ替わった記号は位置を継ぐ。新しい記号は範囲の中の、相手の近く）。原因と経緯は `docs/decisions/006-keep-human-positions.md`
  - [x] T-5.2.7 警告を足す（記号が相手から遠い、空いた行や列が大きい。直し方の手がかりつき。8.1 節）
  - [x] T-5.2.8 図を見る・直すコマンド（`show`、`move`、`label`、`name`、`split`、`merge`。8.1 節。MCP は、使ってみてから）
  - [x] T-5.2.9 Inspector の `scripts/diagrams.sh` に、置き直す口（`--relayout`）を足す（Inspector の PR）。Inspector の PR #354（マージ済み。main にあった 6 枚も、置き直した）
  - [ ] T-5.2.10 `test/layered.test.ts` が 1 回だけ落ちた件。もう一度出たら、原因を見る（分かっていることは `docs/UNRESOLVED.md` の 1 件め）

## T-6 プロダクトの 3 つの口（SPEC の 1.1 節）

- [x] T-6.1 `gen:diagram`（コードから図を作る）: `generate` が、そのまま当たる
- [?] T-6.2 `gen:code`（SPEC の 1.2 節。behavior、choreography、試験の雛形。ファイルは初めの 1 回だけ作り、あとは足りない分を標準出力に出す）。確かめ待ち: 雛形の文の形、置き場と名前、引数（SPEC の 10 節の 6）
- [x] T-6.3 `check`（口の名前は、長いので `check:code-diagram` から改めた。SPEC の 1.3 節、8.4 節）。基準（コミットされた図と目次）と比べる形に決まり、作った（T-8.1）。分かっていて残す赤は、基準に入っていれば、落とさない
- [x] T-6.4 設定のファイル `robustive.config.ts`（ユーザーの決定。SPEC の 8.2 節。引数の全部と、入口）。見本は `examples/app/robustive.config.ts`
  - [?] 細かい所（欄の名前、`usecases` のフォルダの読み方、`index.ts` も読むこと、引数と一緒のときの扱い、import の制限）は案。確かめ待ち（SPEC の 10 節の 10）

## T-8 エージェントの実装の流れを、通しでできるようにする（SPEC の 1.5 節。今のゴール）

フロント／バックエンドが、TypeScript／TypeScript と、TypeScript／Java で。

- [x] T-8.1 `check` を、基準との違いを種類（resolved、deviated、regressed、unchanged）に分けて言う形に改める（ユーザーの決定。SPEC の 1.3 節、8.4 節。落とすのは regressed だけ。警告の基準は目次。端末では、作り直すかを訊く）
- [x] T-8.1.1 図を作り直す命令を `update` に分ける（ユーザーの決定。SPEC の 8.5 節。`generate` は無い図を作るだけ。`update` は比べてから書く。`regressed` のシナリオは `--accept-regressed` が無ければ書かない。`check` は訊かない）
- [x] T-8.2 主語を、一覧で引く（ユーザーの決定。SPEC の 4.10 節。既定の一覧と、設定の `subjects`。一覧に無い主語は、警告）。`フロントエンドは`／`バックエンドは` を、コントロールとして読む。動く側ごとの描き分けと、入口との食い違いの検査は、確かめ待ち（SPEC の 10 節の 12）
- [x] T-8.2.1 英語のシーンの名前を読む（ユーザーの決定。SPEC の 4.10 節。キャメルケースと `_`。`user`／`system`／`frontend`／`backend`）。英語の見本と、`README.md` の図
- [x] T-8.2.2 README を、英語（`README.md`）と日本語（`README.ja.md`）に分ける
- [x] T-8.3 `gen:code` の TypeScript（T-6.2。behavior はガワだけ。return は、エージェントが書く）
  - 決まったこと（ユーザー。2026-12-15。SPEC には、前提がそろってから書く）: Robustive-ts は 1.2.0（型で書く）。作りの土台は、robustive-java-poc の生成の道具（`tools/scene-contract/`）を移して育てる。入口の表はコースごと、入口の本文の型は `RawOf`（prototype-boilerplate の形）。試験の置き場は、`test` フォルダにまとめるか、プロダクトのコードと並べるかを選べる。
  - [x] 読むだけの入口を GET で呼ぶ形が、prototype-boilerplate の側で決まった（2026-12-15。指示書は `docs/handoff/prototype-boilerplate-get-entries.md`。返事は、`docs/handoff/robustive-harness-ts-get-entries.md`（2026-12-17 に、prototype-boilerplate から、このリポジトリに移した）。正は、その SPEC の 3.13 節と D-46。ブランチ `template` の `8681405`）。雛形に効くこと: 呼ぶ側（`handOverToBackend` の 3 つの引数）と `entryFactory` は変わらない。GET の入口があるときだけ、behavior のファイルに `<ユースケース>Reads`（`as const satisfies ReadEntries<Z, E>`。リテラル）と、`src/implementation/shared/readEntries.ts` の `READ_ENTRIES` に 1 行が増える。既定は POST（指定が無ければ、表を出さない）。GET の入口の値は、平らな文字・数・真偽だけ。
  - [x] どの入口を GET にするかの伝え方（ユーザー。2026-12-15）: 雛形は、表を出さない（全部 POST のガワ）。`<ユースケース>Reads` と `READ_ENTRIES` の 1 行は、エージェントか人が、規約の文（`rules/typescript.md` に書き方を載せる）に沿って書く。道具に、新しい印を足さない。
  - [x] 上書きの決まり（ユーザー。2026-12-15）: 持ち主で分ける。道具が持つファイルは毎回上書き、人やエージェントが書くファイルは無いときだけ作る。TypeScript は、behavior、choreography、試験の全部が「書くファイル」（足りないシーンのガワは、標準出力に言う。手で書いたコードを、道具は触らない）。Java は、試作のまま 2 つの層。SPEC の 1.2 節を、この言い方に直す（前提がそろってから）。
  - [x] 「まだ書いていない」の印（ユーザー。2026-12-15）: ガワは、素の `Error` を投げる（`throw new Error("NotImplementedYet: <ドメイン>.<ユースケース>/<シーン>")`。読み込み無し。プロダクトは、実行時にこの道具へ依存しない）。言葉は `NotImplementedYet`（ユーザーの決定。試作の `NotWritten` から変える。prototype-boilerplate にもとからある `notImplemented<…>()` とも、名前が離れる。Java の側も、移すときに揃える）。`check` が数えるのは、この形で、名前がその関数のユースケースとシーンに合うものだけ（もとからある「Not implemented」と取り違えない）。`check` は、残っている印を一覧で言い、`--strict` のときだけ 1。
  - 登録の一覧（`requirements`、`domainChoreographiesMap`、`READ_ENTRIES` など）は、手で書くファイルなので、道具は直さず、足す行を標準出力に言う（上書きの決まりからの帰結。ユーザーに伝えた）。
  - [x] 雛形の中身（ユーザー。2026-12-15）: 入口（`Endpoints` の型と、入口の関数）は出さない（空で出す。エージェントが、return と一緒に書く。TypeScript の雛形には、フロント／バックの分け目の決まりが要らない）。出すファイルは 5 つ（behavior、バックエンドの choreography、フロントの choreography、試験 2 つ）。置き場は、設定で道を渡す（既定は prototype-boilerplate の道）。
  - [x] SPEC に書き（1.2 節、8.4 節、8.6 節、`specifications/scaffold-typescript.md`、decisions/030）、実装した（`robustive scaffold`、設定の `code`、`check` が `NotImplementedYet` を数える）。prototype-boilerplate の写しで流し、作ったファイルが、型の検査と lint を通るのを確かめた。雛形の文は、決まった 1 つの形（プロダクトの整形の命令を、あとで流す）。TypeScript の雛形は、今ある読み手（`src/read/scenes.ts`）で足りる見込み。試作の道具（中立の形）を移すのは、Java の段（T-8.5）。
- [x] T-8.3.1 図を初めて作る命令の名前を、`generate` から `visualize` に変えた（ユーザーの決定。2026-12-15。`scaffold` は、そのまま。古い名前は残さない。目次の印も新しい名前で書き、古い印は読み続ける）。Inspector と prototype-boilerplate の `gen:diagram` の行は、それぞれの側で直す。
- [x] T-8.4 ガワに書く、分岐の return の形を、規約の文に足す
  - 決まり 12 として、SPEC の 4.9 節の表に足した（表に無かった決まり 11 も足した）。規約の文（`rules/typescript.md` の 12 節）と、例 3 つ（`shell-to-return`、`shell-left`、`shell-mark-changed`）を足した。入口と、読むだけの入口（GET）の表の書き方は、プロダクトの作りの決まりなので、この規約の文には載せない（4.9 節の決まり。prototype-boilerplate は、自分の規約の文に持っている）。
- [x] T-8.5 Java の雛形と、Java の読み手（T-7.7。レビューの図を作る時点で要る）
  - 分かったこと: 試作の道具は、Scenes だけでなく、TypeScript の behavior の入口の型（`Endpoints`）、権限の表、指示の型も読む。Java の枠が出そろうのは、エージェントが入口を書いたあと（雛形を流す → 入口と return を書く → もう一度流す）。
  - [x] シーンが動く側（ユーザー。2026-12-15）: 名前を正にする。`バックエンドは` → バックエンド（Java の枠に出す）。`フロントエンドは` とアクター → フロント。**Java のプロダクトでは、`システムは` のシーンは誤り**（`フロントエンドは`／`バックエンドは` に直すまで、雛形を作らない）。`@frontend` の注記は、持ち込まない。入口は、`バックエンドは` のシーンにだけ書ける。
  - [x] 作りの持ち主（ユーザー。2026-12-15）: Java の実行の仕組み（試作の `java/robustive`）は、**別のリポジトリが配る**（プロダクトでも、この道具でもない。まだ無いので、作る段が要る。指示書は `docs/handoff/robustive-java-runtime.md`）。中立の形（定義を読んだ結果の JSON）は、プロダクトのリポジトリに持つ。命令は、`scaffold` と `check` に入れる（増やさない）。
  - [x] Java の実行の仕組みのリポジトリ（robustive-java）の返事が来た（2026-12-16。そのリポジトリの `docs/handoff/to-robustive-harness-ts.md`）。パッケージは `io.github.robustive`。流れと型が、試作から、Robustive-ts 1.3.0 に揃える形に変わった（`R`、コースの型、`Requirements`、`Delegates`、`ScenarioDelegate`）。
  - [x] 移す範囲と順（ユーザー。2026-12-15）: 試作が読むものの全部を移す。雛形が先、Java の読み手が後。SPEC の 8.7 節と decisions/031 に書いた。
  - [x] 実装: 試作の道具（`tools/scene-contract/`）を、`src/core/contract/`（中立の形、Java の文）と `src/read/contract/`（定義を読む）に移し、`scaffold` と `check` に入れた。見本は `examples/app-java/`（中立の形と Java を、試験が 1 バイトずつ比べる）。細かい説明は `docs/specifications/scaffold-java.md`。中立の形の版は 4。試作の定義（`システムは` を `バックエンドは` に直した写し）に流し、Java の 80 ファイルが、決めた違い（パッケージ、印、頭の注釈）のほかは、試作の出力と同じなのを確かめた。Java のコンパイルは、流していない（実行の仕組みのリポジトリが、まだ無い）。
  - [x] アクターの入口と goals の主語（ユーザー。2026-12-15）: `ユーザ`／`user` のほかのアクターのシーンは、入口があればバックエンド、無ければフロント（`ユーザ`／`user` に入口があれば誤り）。goals の `システムは` も誤り。SPEC の 8.7 節に書き、実装した。見本に、タイマーから始まるユースケース（`サービスは…` が入口）を足した。
  - [x] Java の読み手と、Java の規約の文（ユーザー。2026-12-15）: 自分で書く字句の読み手（依存を足さない）。規約の文は、この道具に持ち、`rules sync` で配る。SPEC の 4.11 節、8.3 節、decisions/032 に書き、実装した（`src/core/javaBehavior.ts`、`rules/java.md`、`docs/specifications/reading-java.md`）。見本（`examples/app-java/diagrams/`）の図を目で見た。試作の Java の振る舞いに流すと、ユースケース 17 のうち 15 に線が出て、線は 48 本、読めなかった式は 0（サブエージェントの報告）。
  - [x] 返事が求めていた決定（ユーザー。2026-12-16）: `R.Requirements` と `R.Delegates` は、ドメインごとに入れ子。入口の登録（`BehaviorRegistry`）と口の束（`BehaviorDependencies`）は、作らない。印の場所の文字は、実行の仕組みが作る道の形（`<ドメイン>.<ユースケース>.<コース>.<シーン>`。Java の入口は `….endpoints.<コース>.<シーン>`）にし、TypeScript の印も揃える。SPEC の 1.2 節、8.4 節、8.7 節と decisions/033 に書いた。
  - [x] 実装（2026-12-16）: 雛形を、robustive-java の形に合わせた（`R`、コースの型、入れ子の `Requirements` と `Delegates`、`ScenarioDelegate` の枠）。印の文字の形を変えた（TypeScript も）。`yarn test` は 575 件。見本（`examples/app-java/java/`）を、robustive-java のソースと合わせて、JDK 25 の `javac` でコンパイルし（誤り 0）、試験 6 件が通るのを、自分で流して確かめた。ドメインを 1 つ足した写しでも、コンパイルが通る。
  - [x] robustive-java への返事を書いた（`docs/handoff/robustive-java-scaffold-shape.md`。決めたこと、手本と違う所、確かめたこと）。ユーザーが、そのリポジトリのセッションに渡す。
  - 残り（T-8 の外）: Gradle でのビルド（座標での依存）は、試していない。言語をまたぐユースケースが 1 つも無いときの `R` は、確かめていない。
- [x] T-8.7 `R` に、型の付いた `usecaseFrom` を作る（robustive-java の頼み。2026-12-16。そのリポジトリの `docs/handoff/to-robustive-harness-ts-typed-usecase-from.md`）
  - [x] 決まったこと（ユーザー。2026-12-16）: 名前は `usecaseFrom`（実行の仕組みの口と同じ）。`R.Delegates` の `delegateFor`（`DelegateProvider` の実装）は、外す。SPEC の 8.7 節、`specifications/scaffold-java.md`、decisions/033 の追記に書いた。
  - [x] 実装（2026-12-16。`src/core/contract/javaWrite.ts`、試験、見本）。`yarn test` は 578 件。見本を、robustive-java（`a2798e9`）のソースと合わせて、JDK 25 の `javac -Xlint:all` でコンパイルし（誤り 0）、試験 6 件が通り、動きの表（名前が null・登録に無い → 空、`Supplier` は見つかった 1 つだけ、`delegates` が null → `NullPointerException`、`R.Delegates` は `DelegateProvider` に渡せない）を確かめた。`rules/java.md` は、触れる所が無く、そのまま。
  - [x] robustive-java への返事を書いた（`docs/handoff/robustive-java-typed-usecase-from.md`）。先の返事と、試作向けの指示書も、合わせた。ユーザーが渡す。
  - 残り: 同じドメインに、ユースケース `foo` と `fooFactory` があると、`R` のフィールドの名前が重なる（止める検査が無い。「Java に書けない所」に足すかは、確かめ待ち）。言語をまたぐユースケースが 0 のときの `R` の Java のコンパイルは、確かめていない。
- [x] T-8.8 定義は、値で書く形（Robustive-ts 1.3.0 から）だけを読む（2026-12-17。Robustive-ts が 1.4.0 になった、の知らせから）
  - 分かったこと: 1.4.0 は `ScenarioDelegateWrapper` を足しただけで、響かない。響くのは 1.3.0（Scenes を値で書く）。prototype-boilerplate（1.4.0）の写しで、今の道具は、定義を読めずに止まった。Inspector（^1.2.0）と robustive-java-poc（1.2.0）は、型の形のまま。
  - [x] 決まったこと（ユーザー。2026-12-17）: 読むのは、値の形だけ（型の形は、読まない）。文書と見本は、値の形に書き直す。SPEC の 4.1 節、decisions/034 に書いた。
  - [x] 実装（2026-12-17）: 定義の読み手 3 つ、試験の見本、`examples/` の定義、`rules/typescript.md` と `rules/java.md` の例、README 2 つ。`yarn test` は 596 件。図、目次、Java の生成物は、1 バイトも変わらない（`examples/app-java/contract/scenes.json` は、定義の行番号だけ）。prototype-boilerplate（1.4.0）の写しで、定義を読めて図が出て、TypeScript の雛形も、今までどおり動いた。
  - [x] Java 向けの読み手は、ユースケースの一覧（`requirements`）を、`Scenario` を継ぐクラス（`static readonly scenes` を持つ）から読む（案。1.3.0 の形だけ、の帰結。`specifications/scaffold-java.md`、decisions/034）。robustive-java-poc の作業中の状態（1.4.0 に上げている途中）の写しで、定義と一覧を読めて、主語の誤り（既知）で止まるのを確かめた。
  - [x] 試作向けの指示書に、4.0 節を足し、`project` の例を直した（試作の `tsconfig.json` は、型を辿れない。`tsconfig.test.json` で辿れた）。
  - 残り（このリポジトリの外）: Inspector（^1.2.0）は、Robustive-ts を上げて定義を書き直すまで、この版を使えない。プロダクトの規約の写しは、`rules sync` で写し直す。
- [x] T-8.10 設定のファイルの environment（画面のまとまりごとに、図を作る。2026-12-17。prototype-boilerplate の、Web とスマホの画面から）
  - [x] 決まったこと（ユーザー。2026-12-17）: 1 つの設定のファイルに `environments`。`source` は頭に足す。使わないユースケースは `exclude`。出し先は `<out>/<名前>`。まとめの目次を作る。SPEC の 8.2.1 節、`specifications/config-file.md` の「environment」、decisions/035 に書いた。
  - [x] 実装（2026-12-17）: `yarn test` は 629 件（`test/environments.test.ts` を足した）。`environments` の無い設定と、見本は、1 バイトも変わらない。手元の小さなプロダクト（Web とスマホに、同じ名前の画面のファイルと、それぞれの `Views`）で、`visualize` と `check --strict` が 0、同じユースケースのバウンダリが、environment ごとの `Views` の名前（「Webのサインイン」「スマホのサインイン」）になるのを確かめ、図を目で見た。作りで決めた細かい所は、`specifications/config-file.md` の終わり。
  - [x] prototype-boilerplate に、決まった形を知らせた（2026-12-17）
  - 残り: 本物のプロダクト（prototype-boilerplate）では、まだ流していない。`check --strict` の「まだ書いていない」の数が、environment の数だけ重なる（直すかは、使ってみてから）。
- [x] T-8.11 `scaffold` の標準出力を、ドメインごとの木と、色の付いたラベルにする（2026-12-17。ユーザーの依頼）
  - [x] 決まったこと（ユーザー。2026-12-17）: 形とラベルの色（`[gen]` 緑、`[config required]` 赤、`[INFO]` グレー、`[scaffold]` シアン、`[rewrite]` 黄色）。もうあるファイルも全部出す。道は、端末のハイパーリンク（OSC 8。端末のときだけ）。`specifications/scaffold-typescript.md` の 5 節、`scaffold-java.md` の 4.3 に書いた。`[exists]`、`[missing]`、`[delete]` の名前と色は、案。
  - [x] 実装（2026-12-17）: `yarn test` は 631 件。色とリンクは、標準出力が端末のときだけ（そうでなければ、エスケープの文字が 1 つも無い）。試作の写しで、新しい形の出力を見た。色ありの出力は、サブエージェントが、端末を装って確かめた（符号の並び）。**本物の端末での見え方（色、リンクが押せるか）は、見ていない。**
  - [x] 数の行も、ラベルで言う（`[gen] 0、[exists] 34、[missing] 0`。ユーザー。2026-12-17）
  - [x] Java の側も、一覧のあとに数の行（`Java:`、一覧、`[gen] …、[exists] …、[delete] …、[scaffold] …`。ユーザー。2026-12-17。「道具が持つ層」という言葉を、出力から無くす。`scaffold-java.md` の 4.3）。`yarn test` は 631 件。試作の写しで、出力を見た。
  - [x] 整形の案内を、出力のいちばん終わりに、英語で、任意だと言う（ユーザー。2026-12-17。仕様は書いた: `scaffold-typescript.md` の 5 節。Java のときの 2 行め（生成物は整形しない）は、案）。試作の写しで、骨組みを作ったときだけ、出力の終わりに 2 行が出るのを見た。
  - [x] 見出しで分ける形に直す（ユーザー。2026-12-17。出力を見ての依頼）: `# frontend: TypeScript`、`# Usecase API Contract`、`# backend: Java`。`STEP1:`／`STEP2:` をやめる。Java も、ドメインとユースケースの木にして、`[exists]` の行も出す。入口がまだ無い、の知らせの文を直す。仕様は書いた（`scaffold-typescript.md` の 5 節、`scaffold-java.md` の 4.3）。細かい所（`(shared)`、`(deleted)`、整形の案内を `[INFO]` に、バックエンドも TypeScript のときの見出し）は、案。`yarn test` は 631 件。Java の書き手が、ファイルごとに、属するユースケースを返すようにした（Java の中身と見本は、変わらない）。試作の写しで、1 回めと 2 回めの出力を見た（2 回めは 192 行。`[exists]` の行の数と、数の行が合う）。
- [ ] T-8.12 登録の表を、道具が持つファイルとして作る（2026-12-17。ユーザーの決定。`scaffold` の `[config required]` を、人が写す所を無くす）
  - [x] 決まったこと（ユーザー。2026-12-17）: ユースケースの表と、choreography の表を、道具が持つ生成のファイルとして、毎回作り直す。プロダクトは、それを読み込む形に直す。権限の表は、人が書く（中身は、人の判断。行の抜けは、型で見つける）。比べた案（人のファイルに差し込む、作らずに毎回正しく言う、今のまま）は、採らない。
  - [x] 続けて決まったこと（ユーザー。2026-12-17）: 並びは、ドメインもユースケースも、名前の順。**権限の表も、道具が作る**: 初めの値は、全部 `false`（中身は、あとから実装者が変える）。あとから足したユースケースの行は、今ある表のファイルに、足りない行だけを差し込む（今ある行、注釈、並びには、触らない。ファイルが無ければ、全部 `false` で作る）。「もうあるファイルは書き換えない」の決まりの、初めての例外。比べた案（ユースケースごとのファイルに分ける、無いときだけ作る）は、採らない。
  - 調べたこと（prototype-boilerplate の `5a12a77`）: ユースケースの表は `src/domain/usecases/index.ts` の `requirements`（並びは、手で決めた順。名前の順ではない）。権限の表は `src/domain/actors/usecaseAuthorization.ts`（もう、型 `UsecaseAuthorization` で、行の抜けがコンパイルの誤りになる）。フロントの choreography の表は `src/implementation/frontend-shared/service.ts` の `createChoreographies(context)`（どれも `createFrontend…Choreography(context)`。`replyAsChatMaster` だけ、引数なし）。バックエンドの表は `src/implementation/backend/domainChoreographiesMap.ts`（どれも `createBackend…Choreography(deps.<ドメイン>.<ユースケース>)`。フロントの中だけのユースケースは、引数なし）。バックエンドが Java のときは、道具は、ユースケースの表と権限の表を、もう読んでいる（中立の形のため）。
  - [x] 続けて決まったこと（ユーザー。2026-12-17）: 置き場と名前は、決まり（設定の欄を足さない）。引数の無い作り手は、道具が、今のコードの引数の数を読んで書き分ける（雛形は、いつも引数を 1 つ受ける。人が消したあと、流し直すと合う）。バックエンドが Java のときの振る舞いの表（`BehaviorDelegates`）も作る（decisions/033 の 2 を改めた）。
  - [x] 仕様を書いた（SPEC 8.8 節、`specifications/registration-tables.md`、decisions/036）。prototype-boilerplate の返事（置き場、lint、整形、権限の表の書き方、気づき方が変わること）を入れた。案で決めた所: ファイルと関数の名前、見出し `# Registry`、権限の表のファイルが無ければ作らない、`check` は生成の表をファイルがあるときだけ見る、読み手の既定のファイル
  - [x] 実装（3 つの段: TypeScript の生成の表、権限の表への差し込み、Java の振る舞いの表と読み手の既定）。`src/core/registry.ts`、`src/read/registry.ts`、`test/registry.test.ts`（24 件）。`yarn test` は 655 件。見本（`examples/app-java`）は、生成の表を読み込む形に直し、Java の並びが名前の順に変わった。README（両方）と `rules/java.md`（決まり 8）も直した
  - [x] ゼロからと、途中からの確かめ（ユーザーの頼み。見本の写しで、自分で流した）: 何も変えずに流す（全部 `[exists]`）、同じドメインに足す（権限の表は、カンマと、足した 2 行だけ）、新しいドメインを足す、作り手の引数を消す（`check` が古いと言い、流し直すと合う）、ゼロから 1 つめ（空の権限の表 `{}` から。1 度で揃い、TypeScript の型の検査と `check` が通る）
  - 気づき: バックエンドが Java で、ユースケースを消すと、権限の表に残った行を、中立の形の読み手が誤りにする（`requirements に無いユースケース … が、表にある`。前からの決まり）。道具は行を消さないので、人が消すまで、`scaffold` は 1。`[INFO]` と誤りの、両方が出る
  - [x] 定義が 1 つも無いときも、`scaffold` は、空の表を作って 0。フロントとバックエンドの表が同じファイルになる設定は、設定の誤り（2）（ユーザーの決定。2026-12-17）。`yarn test` は 660 件。見本の写しで、ユースケースを全部消した直後に流し、空の表ができて、TypeScript の型の検査が通るのを見た
  - [x] バックエンドが Java で、定義が 0 件のとき、指示の型を、指示の型のファイル（`code.definitions.directive`）が書き出す型（1 つ）から読んで、ユースケースの無い `R.java`、指示の型、空の `BehaviorDelegates.java` を作る（ユーザーの決定。2026-12-17）。`yarn test` は 662 件。ゼロのプロダクトの写しで、作られるのを見た。**Java のコンパイルは、確かめていない**（この機械に JDK が無い。空の `R.java` は `case null, default` だけの `switch` を持つ）。定義だけを消して、behavior や権限の行が残っていると、読み手の誤りで 1（前からの決まり。変えない）
  - [x] push して、試作と prototype-boilerplate に知らせた（2026-12-17）
- [ ] T-8.13 振る舞いの試験を、シナリオに沿って、道具が作る（2026-12-17。ユーザーの相談。見本は Inspector の `src/implementation/test/application/hello.spec.ts`）
  - [x] 決まったこと（ユーザー。2026-12-17）: 元は、両方。雛形のときに、定義（Scenes）から、基本コースの並びを確かめる試験の骨組みを作る。実装のあと、`scaffold` が、図と同じ読み（behavior の return）で道筋を数え、試験の無い道筋を `[missing]` で言う。比べた案（定義からだけ、behavior からだけ）は、採らない
  - 分担: 道具が作るのは、枠と、道筋と、通るシーンの並びの期待。人が書くのは、初めのシーンの値、アクター、依存の偽物、終わりの値の期待
  - 調べたこと: Hello の図の道筋は 3 本、`hello.spec.ts` が試すのは 2 本（「ユーザ情報を取得する」から Nobody の場合が、無い）。Hello の形（フロントとバックエンドを、偽の受け渡しでつないで 1 本で流す）は、Inspector の `test/harness` に頼る。prototype-boilerplate の試験は、主題ごとのファイルで、形が違う。分け目（フロントの分とバックエンドの分）は、`フロントエンドは`／`バックエンドは` の定義なら名前から分かり、`システムは` の定義では実装を読まないと分からない
  - [x] prototype-boilerplate に、試験の作りを訊いた（返事: 1 本で流す支えは無い。近いのは `endToEnd.spec.ts` の中の `browserLikePlatform(backend)`（フロントの `fetch` に、バックエンドの入口を渡す。HTTP の形を通る）。Inspector に近い、エンジンで直に流す形は `readingActors.spec.ts`。バックエンドの並びは、記録 `CompletionSummary.scenes`（`endpoints.<名前>`、`<コース>.<名前>`）で見ている。使わない import は lint の誤り。ユースケースの名前の、人が書いた試験が、もうある）
  - [x] 続けて決まったこと（ユーザー。2026-12-17）: **1 本でつないで流す**（Inspector の形。フロントの初めのシーンからバックエンドまでを、1 つの試験で流し、フロントの並びとバックエンドの並びを確かめる。側ごとに分ける案は、採らない）。**作った直後は、本物の試験（赤）**（期待の並びをコードで入れ、値の所は投げる置き物。`it.todo` の案は、採らない）。**ファイルは、決まった名前で分ける**（`<ユースケース>.scenario.spec.ts`。今の `<ユースケース>.spec.ts` の骨組みは、これに替わる）
  - [x] prototype-boilerplate に、支えの形を訊いた（返事: 作れる見立て。アクターを渡すと、支えが、アカウントを DB に入れ、試験用のサインインを済ませる。ファイルごとに 1 度だけ起こせる形が望ましい（メモリの DB が遅い）。並びは `<コース>.<名前>`、バックエンドは要求ごとの配列が自然。置き場は `src/implementation/test/scenario/<ドメイン>/<ユースケース>.scenario.spec.ts` で、設定を足さずに通る。初めのシーンが値を受けないとき、置き物を渡すと型の誤り。CI は無い。人が書いた今ある `<ユースケース>.spec.ts` には触らないこと）
  - [x] 続けて決まったこと（ユーザー。2026-12-17）: **画面の操作で始まらないユースケース（主語が `ユーザ` でないシーンで始まるもの）にも、同じ形で作る**（始め方は、プロダクトの支えに任せる。作らない案は、採らない）。**もうあるユースケースにも、全部に作る**（道筋の試験のファイルが無ければ、作る。取り入れるとき、赤い試験が一斉にできる。新しいものにだけ作る案は、採らない）。**バックエンドが Java のプロダクトは、今回は作らない**（vitest の中で、Java の振る舞いを流せない）
  - 案で決める所: 支えは、プロダクトが持つ（`test/support/scenario.ts` の `useScenarioRunner()`、`scenario.run(usecase, actor, options?)`、`todo(what)`）。道具は、形だけを決める。返す値は `{ frontend: string[], backend: string[][] }`。片方の側に処理の無いユースケースは、その側の `expect` を出さない。前の骨組み（`it.todo` だけの `<ユースケース>.spec.ts`）は、もう作らない
  - [x] 続けて決まったこと（ユーザー。2026-12-17）: ファイルの名前は `<ユースケース>.behavior.spec.ts`（`scenario` でなく `behavior`）。置き場は `src/implementation/test/behavior/<ドメイン>/`。**確かめるのは、シナリオ全体の 1 本の並び（`result.path`）**（側ごとの並びを道具が作る案は、採らない。`システムは…` の定義では、分け目が分からない）
  - [x] 仕様を書いた（SPEC 8.9 節、`specifications/behavior-spec.md`、decisions/037）
  - [x] 続けて決まったこと（ユーザー。2026-12-17）: 名前の文字を、じかに書かず、Robustive-ts の `keys` で書く（`describe(R.<ドメイン>.keys.<ユースケース>, …)`、`U.keys.<コース>.<シーン>`。`path` の要素は、シーンの名前）。基本コースは `describe("Basics")` の中の `it`（流すのは `it` の中）。ほかの道筋は `describe("Alternatives")` にまとめる
  - [x] 実装（骨組みを作る段と、試験の無い道筋を言う段）。`src/core/behaviorSpec.ts`、`src/read/behaviorSpec.ts`、`test/behaviorSpec.test.ts`（17 件）。`yarn test` は 681 件。見本の写しを、バックエンドが TypeScript の設定にして流し、骨組みと、2 回めの `[missing]` を見た
  - 気づき: 基本コースは「basics の全部を順に通り、ゴールに着く、初めの道筋」なので、behavior の条件式の書き順で、どの道筋が基本コースになるかが変わる。値を受けないシーンに置き物を渡しても、Robustive-ts 1.4.0 の型では、誤りにならない（作る文は、仕様どおり引数なし）。道筋を数えるのに読むのは、そのユースケースの behavior のファイルだけ
  - 手違い（メインのセッション）: 仕様のコミット `374d5e2` に、`git commit -a` で、サブエージェントの作業中のコードの一部が入った（その時点の HEAD だけでは、ビルドが通らない。push の前。次のコミットで揃う）
  - [ ] prototype-boilerplate に、支えの約束を知らせる（push のあと）
- [ ] 試作（robustive-java-poc）の知らせ（2026-12-17。登録の表を取り入れた。ブランチ `use-robustive-java` の `ca09fce`）: Gradle のビルドを含む検査が通った（生成した `BehaviorDelegates.java` と、名前の順の `R.java` のコンパイルは、試作の側で通った。こちらでは見ていない）。並びの変更で落ちたのは、`R.Delegates` を手で組んでいた試験の 1 か所
  - [ ] 気づき: `rules sync` が、もうあった写しを書き換えたときも「作った:」と言う（「書き換えた」と言う）
  - 確かめていない: ユースケースが 0 件のときの、空の `R.java` のコンパイル
- [x] T-8.13b 振る舞いの試験の、まとまりの形を直す（2026-12-17。ユーザーの決定。仕様は behavior-spec.md の 3 節、4 節）
  - 決まったこと（ユーザー）: 基本コースは `describe(初めのシーンの keys)` の中の `it("should follow the basic course")`（`describe` に `async` は付けない）。ほかの道筋は、`describe("Alternatives")` の中の、分岐のシーン（`〜の場合_…`）の `describe` の中の、`` it(`should reach ${ゴール}`) ``。流すのは頭から（分岐に落とす仕込みは、実装者）。確かめるのは、道筋の全体
  - 私の案（報告した）: 同じ `describe` の中で名前が重なれば、`from <外れる前のシーン>` を書き添える
  - [x] 実装した。メインで確かめた: `yarn test` 686 件（1 回めは、前と同じ 3 件が時間切れ（5 秒超え）で落ち、流し直すと全部通過。サブエージェントの終わりぎわと重なった負荷と見ている）、lint、typecheck、build が 0、見本に差分なし。写しで、作り直した骨組みの形を見た
  - [ ] 気づき: 重い試験 3 件（`environments`、設定なしの図、重ならない）が、ほかの処理と重なると、5 秒の上限を超えて落ちる。上限を延ばすかは、ユーザーに伺う
- [x] T-8.13c ほかの道筋を、2 段の `describe`（外れる前のシーン → 分岐のシーン）に置く（2026-12-17。ユーザーの決定。シーンの全部を入れ子にする案と比べて、間を取った。`from` の書き添えは、やめる）
  - [x] 仕様を書いた（behavior-spec.md の 4 節）
  - [x] 実装した。メインで確かめた: `yarn test` 686 件、lint、typecheck、build が 0、見本に差分なし。ほかの道筋を言う文は、試験が、仕様の例と比べている（写しでは、出していない）
  - [ ] prototype-boilerplate に、骨組みの形が変わったことを知らせる（push のあと。ユーザーに伺う）
- [x] T-8.12b 定義が 0 件のときの Java の生成物 2 つ（`UsecaseCatalog.java`、`UsecaseAuthorization.java`）が、閉じ（`);`）を欠いて、構文の誤りになっていた（2026-12-17。robustive-java-poc が、JDK 25 でコンパイルして見つけた。ほかの 5 つは通る）
  - [x] 直した（0 件のときは `List.of();`、`Map.ofEntries();`。1 件以上の出力は変えない）。0 件・1 件・見本の全部の生成物で、括弧の数が合うことを確かめる試験を足した。メインで確かめた: `yarn test` 693 件、lint、typecheck、build が 0、見本に差分なし。0 件の写しで、2 つのファイルが閉じているのを見た
  - [x] コンパイルは、robustive-java-poc が確かめた（2026-12-17。こちらには JDK が無い）: 定義 0 件の 7 つのファイルが、javac 25.0.5.1、`-Xlint:all` で、終了コード 0、警告 0。定義 17 件の試作でも、`scaffold` は差分なし、`check --strict` は 0
- [ ] T-8.13d prototype-boilerplate に、振る舞いの試験の支え（`scenario.ts`）を作ってもらう（2026-12-17。ユーザーの依頼）
  - [x] 指示書を書いた（`docs/handoff/prototype-boilerplate-scenario-support.md`。作るもの、約束、骨組みの使い方、できたと言える条件、知らせてほしいこと）
  - [x] push して、prototype-boilerplate に、指示書の場所を知らせた（ユーザーの指示。2026-12-17）
- [ ] T-8.17 権限で断られた実行を、シナリオの中のゴールで終える（prototype-boilerplate の相談。2026-12-18。そちらの `docs/handoff/authorize-reject-outside-scenario.md`。robustive-ts の委譲に、権限が無いときの行き先を作る口 `unauthorized` を足す案）
  - [x] 道具への 6 つの問いに、返事を送った（ユーザーの指示で、直接）。確かめたこと: 読み手（`src/read/code.ts`）は、鍵が計算された項目（`[別名.X]: …`。別名は `…keys` から作ったもの）を、入れ子の深さや外側の項目の名前によらず、シーン X の処理として読む。見本の写しの behavior に、相談の形の表（`unauthorized: { basics: { [B.X]: () => scenario.withDirective(scenario.goals.Y(), …) } }`）を足すと、次のシーンの食い違い（コードが進まない）が 1 件から 0 件になり、消すと 1 件に戻った。**今の道具のままで読める。直す要は、今は無い**
  - 返した中身: `ユーザは…` からゴールへの `@next` を消しても、検査・図・道筋に困ることは無い（図は deviated。`update` で作り直す）。権限の道筋は、ほかと同じ形で骨組みに出る。robustive-ts の口への望み: プロダクトの書き方が、シーンの鍵の表のままであること（`switch` で見分ける書き方は、読めない）
  - [ ] 決まっていない（robustive-ts の口が決まってから、ユーザーに伺う）: `scaffold` の雛形に、この表を足すか（定義の `@next` だけからは、権限の行き先かどうかが分からない。印が要る）。規約の文（決まり 1 の例）に足すか
  - [ ] Java（robustive-java-poc）に、同じ口が要るか。こちらでは決められない（実行の仕組みは robustive-java）。やるなら、道具が持つ層の振り分け、Java の読み手、雛形の 3 つを直す
  - [x] Inspector の提案（2026-12-18。`inspector` の `docs/handoff/entry-actors-in-authorize.md`。ブランチ `docs/handoff-entry-actors`）: 入口ごとのアクターの確かめ（`allowedOnly`）を `authorize` に寄せる 2 つの段（Step 1: `authorize` にコースとシーンを渡す。Step 2: 始められるアクターを、定義に `startedBy` で書く）。道具への 5 問に、返事を送った（Inspector のセッションの頼み）
    - 返した中身: `allowedOnly` が通す種別は、今は読んでいない（線は読めている）。読むようには作れるが、判定の関数の名前とアクターの名前の対応（設定）と、図での出し方の決めが要る。pb の形の表は読める。Step 2 の `withValues<T>().startedBy(…)` は、今は「ほかの式」になり、`T` が落ちる（どの書き方でも、道具の直しが要る。値に付ける形が読みやすい）。道筋は、今は基本コースの初めのシーンからだけ数える（ほかの入口や、種別ごとの道筋は、数えていない）
    - **Inspector の `check` が、今、ほぼ全部のユースケースで 1 になっている**（定義に `@next` が 1 つも無いため。食い違いの検査 `a2e1f8a` から）。`@next` を書く向きで揃える、と返した（決定 038）。コードから `@next` を書き出す移し替えの手段は、道具に無い
  - [ ] 決めること（ユーザー）: `allowedOnly` を読んで、図に、入口ごとのアクターを出すか（Step 2 の前に）。Step 2 の書き方が決まったら、定義の読み手、図、食い違いの検査、道筋の数え方を合わせる
  - [x] コードから `@next` を書き出す、移し替え用の命令は、作らない（ユーザー。2026-12-18: 不要）。Inspector は、`check` の誤りの行を見て、定義に `@next` を書く
  - [x] robustive-ts の proposal（2026-12-18。`robustive-ts` の `docs/proposal/v1_5_0_entry-actors-in-authorize.md`。ブランチ `docs/entry-actors-proposal`。1.5.0 の予定。案）: `authorize` にコースとシーンを渡す、`unauthorized` の hook、アクターの `kind`、Scenario のクラスの `static authorizations`（kind が鍵、コースごとにシーンの名前の並び）。道具への 5 問に、返事を送った（robustive-ts のセッションの頼み）
    - 返した中身: `static authorizations` は、今は読んでいない（定義の読み手は、Scenes の表だけを読む）。物の書き方なら、構文で読める（見立て。作っていない）。kind が鍵でも、シーンが鍵でも、道具には差が無い。権限の行き先は、定義の `@next` と behavior の表の組で足り、static の行き先の表は、図のためには要らない。Java へは、終わり方がシナリオの上で同じに言えること（ゴールで終える）と、行き先を書く所がシーンごとに決まっていることを望んだ
    - 道具に効いてくる所: 権限の表の差し込み（`USECASE_AUTHORIZATION`。SPEC 8.8 節）と、Java の `UsecaseAuthorization` は、表の正が `static authorizations` に移れば、作り直す
- [x] T-8.20 `static authorizations` の中身を読み、behavior の雛形に、権限で断られたときの行き先の表を、全部、注釈で書いておく（ユーザー。2026-12-19: 案 A。prototype-boilerplate の 1.5.0 用のブランチの型は、Scenario の宣言の型を渡したユースケースにだけ `unauthorized` の欄を許すので、本物の項目にはしない）。載せるシーンと候補の決まりは、案（SPEC 4.12 節、`specifications/scaffold-typescript.md` の 1 節）
  - [x] 実装（サブエージェント。メインが、差分を読み、試験 740 件・lint・型の検査・見本の作り直し（差分なし）・3 つの見本の `check`（0）を流した。見本の写しで behavior を作り直し、注釈の実物を見た）
  - [ ] 決めること（ユーザー。1.5.0 の形が決まってから）: kind と図のアクターの名前の対応（設定）。システムの主語の入口を、だれが始めるかの描き方（アクターからコントロールへの線は、図の決まりから外れる）。kind の全部を、道具がどこから読むか。入口 × kind の道筋を、骨組みにどこまで出すか
- [x] T-8.18 （閉じた。ユーザー。2026-12-23: `@robustive/robustive-ts@1.5.0` が npm に出た。公開された版での流し直しは、していない。コードは、最後に試した配布物 `ebc0afc` と同じ、と robustive-ts の知らせ）robustive-ts 1.5.0（アクターの `kind`、全部の Scenario に `static authorizations`、`authorize` の 5 引数、`unauthorized` の hook、`isAuthorizedTo` を消す）に、道具を合わせる（ユーザー。2026-12-18: 1.5.0 で Step 2 までやる。リリースの前に、robustive-ts の手元の `feature/authorizations` で試す）
  - [x] 試し（1 回め。配布物 `robustive-ts-1.5.0-local.tgz`、コミット `4544185`。道具は `10c613f` のまま）: 確かめ用のプロダクト（robustive-java-poc-scaffold-preview-ts。ユースケース 17）の写しを、tsconfig の `paths` で 1.5.0 の型に向けて検査した。何もしないと、1.5.0 だけの誤りは、登録の表の 1 件（`authorizations` が無い）と、その波及。17 個の Scenario に `authorizations` を機械的に足すと、残りは、プロダクトの委譲が `isAuthorizedTo` を呼ぶ 2 件だけ。**道具の作る形（behavior、choreography、試験の骨組み、登録の表）に、直す所は出なかった**。`authorizations` を足した定義で、`check` は 0、`scaffold` は 0。結果を robustive-ts に返した。実行（vitest）は、試していない
  - [x] 決定（ユーザー。2026-12-18。decisions/040）: 権限の表への行の差し込みを、やめる（バックエンドが Java でも、今）。`static authorizations` の無い Scenario を、`check` と `scaffold` が、名指しで全部言う。いつも誤り（`check` は 1。1.4.0 のプロダクトは、気にしない）。仕様は SPEC 4.12 節、8.8 節
  - [x] 実装（サブエージェント。メインが、差分を読み、試験 730 件・lint・型の検査・見本の作り直し（図、中立の形、Java に差分なし）・3 つの見本の `check`（0）を流した）: 定義の読み手（クラスと `static authorizations` の有無）、差し込みと、その検査を消した、見本（`examples/app-java` の 4 つの Scenario）に `authorizations`、規約の文（決まり 13）、README。プロダクトの写しで、全部にあれば `check` は 0、2 つ外すと名指しで言って 1、`scaffold` は 0 で、権限の表を書き換えないのを見た。Java の生成物のコンパイルは、流していない（生成物は変わっていない）
  - [x] 開始のルールが変わった（robustive-ts の `614cbe8`。2026-12-18。先方のユーザーの決定）: 始めるシーンは、その種別が、必ず並びに書いていること（画面が始める `ユーザは…` も、バックエンドが外から受けるシーンも、全部書く。鍵だけの `{}` は、何も始められない）。小さなユースケースで流し直し、前の宣言では、画面からの開始が reject、新しい宣言では通るのを見た。見本（`examples/app-java` の 3 つ）、規約の決まり 13、SPEC 4.12 節、README を、この意味に直した
  - [ ] 決めること（ユーザー）: Java の `UsecaseAuthorization` を `static authorizations` から作ること。規約の文に、`authorizations` の書き方を足すこと。`authorizations` を読んで、図と、試験の道筋に使うこと（T-8.17 の「決めること」）。見本（`examples/`）に `authorizations` を足すこと
  - [x] 作り直された配布物（`f0e0457`。`authorizations` の有無を `new Robustive(…)` の引数でだけ検査する）を、同じ写しで確かめた: 全部から外すと、1.5.0 だけの誤りは 3 件（前は 200 件あまり。ほかのファイルへの波及は 0 件）。全部に足すと、前と同じ 2 件
  - [x] robustive-java の相談（2026-12-18。`robustive-java` の `docs/handoff/to-robustive-harness-ts-authorization.md`、`339e2cc`。Java も 1.5.0 に合わせる）に、返事を送った: `check` は実行の並びを見ないので、入口から断られたときの並びが `[ゴール]` だけでも通る。道具の今の生成物は、もう「生成物が種別と表を持つ」形（enum の `ActorKind` と `UsecaseAuthorization`）。枠を継がない委譲に表が効かない穴は、`R` が包みでくるめば、ふさげる見込み。`Actor#isAuthorizedTo` は、消して困らない（呼ぶのは、毎回作り直す 2 か所）。行き先は、枠が名前で振り分け、入口のシーンごとのメソッドに書く形で、読める。どれも見立てで、決定ではない
  - [x] robustive-java の形が決まった（2026-12-18。先方のユーザーの決定。`robustive-java` の `docs/handoff/to-robustive-harness-ts-authorization.md` の 6 節、`89b2d42`。実装は、まだ）: 種別と表は、生成物が持ち、`register` の 4 つめに `Authorizer`（アクター、コース、シーンの名前 → 始めてよいか）を渡す。`Actor#isAuthorizedTo` は消す。入口から始めたときは、`entry` を先に呼んでから権限を確かめる（並びは `[X, ゴール]`）。`entry` の引数は、アクターが先。`unauthorized(actor, course, sceneName, scenario)` は null を返せる。返事を送った（作れない所は見当たらない）
  - [ ] 決めること（ユーザー）: **`FrontendOnlyDelegate` の答えの順が変わる**（前の決定は「権限の無いアクターは断られ、権限があれば、無いシーン」。新しい形では、`entry` が先なので、権限の無いアクターにも「無いシーン」が先に返る）。枠の `authorize` を final のままにするか（表を `Authorizer` が引くなら、理由が無くなる）。生成物がアクターから種別を取る口（`code.java.actorType` と、種別を返すメソッドの約束）。権限の行き先を書くメソッドの名前
    - robustive-java の返事（2026-12-19）: `Authorizer` は、流す頭の 1 回、開始のシーンの名前で呼ばれる（関数は「開始のシーンが、その種別の並びにあるか」だけを答える）。型の無い印の `Context` を作る口は、無い。`FrontendOnlyDelegate` の今の順を保つなら、生成物に、印だけのシーン（`record FrontendOnlyScene() implements Scene.Basic {}`）を作り、`entry` がいつもそれを返し、`next` が `SceneNotFound` を投げる形が書ける（先方の見立て。流していない。通った並びと、場所の文字に、この名前が出る）。先方の master は、こちらから知らせるまで、公開の型を変えない。新しい版は、別のブランチと作業ツリーに置く
  - [ ] Java の層（中立の形に `authorizations`、`Authorizer` の生成、枠の `entry` と `unauthorized` の振り分け、`FrontendOnlyDelegate`、読み手、骨組み、`rules/java.md`）を、1 回で入れる。`authorize` の引数が変わると、道具の枠・試作・ライブラリが、同時に直すまでコンパイルできない（入れる時を合わせる）
  - [x] 試し（2 回め。配布物 `b35dc74`）: 作業用のフォルダの、小さなユースケース 1 つ（定義、Scenario、権限の行き先の表つきの behavior、表を名前で引く委譲）を、型の検査にかけ、node で流した。入口から、許された種別は `[X, ゴール]`、鍵に無い種別は `unauthorized: true` で `[X, サインインのゴール]`、行き先の無い種別は reject。入口でないシーンと goals は、`usecaseFrom` が作らない。画面が始めるシーンからは、途中で入口に着いても断らない。同じファイルを道具で読むと、図に線が出て、`check` は 0。表を消すと、次のシーンの食い違いで 1。結果を robustive-ts に返した（リリースを止めるものは無い、と伝えた）。流していないもの: `progress`、委譲の `authorize` との AND、pb の形のプロダクトでの実行
  - 試し 3 回め（2026-12-19。robustive-ts の頼み。配布物 `robustive-ts-1.5.0-5b6b530.tgz`。`scenario.<course>.<scene>(…)` の返りの型が、そのシーンの Context に狭まった）: プロダクトの写しの型の誤りは、前の配布物と同じ 45 件（増減 0）。実装のある小さなユースケースで、分岐の書き方（注釈の無い関数の if、三項、`Context` の注釈で返す形）が通り、実行の結果も前と同じ。道具で直すものは、無い。結果を robustive-ts に返した
  - robustive-java の未公開の版ができた（2026-12-19。そちらの知らせ。ブランチ `feature/authorization` の `7b52e82`、作業ツリー `/Users/yusuke/Workspaces/jibunstyle/robustive-java-authorization`。文書の 8 節が正）。前の形から変わった所: 入口は `validateEntry(course, sceneName, raw, scenario)`（アクターを渡さない。手で書く `入口_<シーン>(raw)` から `actor` を外す）。`validateEntry` が終わりのシーンを返したら、権限を確かめずに成功。`unauthorized` に `throws Exception`（`NotImplementedYet` を投げられる）。順は、そちらの版 → 道具が Java の層を入れる → 試作が確かめる → そちらが main に入れる。道具の側は、決めること（下）をユーザーに伺ってから
  - robustive-java の相談と、道具の見立て（2026-12-19。返した。決めるのは、ユーザー）: 入口にアクターを渡さない形（P）が、試作の定義（入口のシーンが名義を持つ。17 のうち 7 つ）と当たった。案は P（今のまま。定義から名義を外す）、Q（権限を先にし、`validateEntry(actor, …)`。拒否の並びは `[Y]`）、R（アクターを渡し、順は今のまま。仮のゴール）。道具の見立て: 入口のシーンが名義を持つのは、ふつうの書き方（prototype-boilerplate の TS も同じ）。P の決まりは、道具が確かめられない。雛形と読み手は、Q がいちばん作りやすい。`Actor` の `kind` は、`Enum<?>` を返し、プロダクトが狭める形が作りやすい（`ActorKind` は domain の生成物。ユーザーとは、`Actor<K>` と比べている所）。`code.java.actorType` は、狭めのために残す
  - ユーザーの考え（2026-12-19。robustive-java に伝えた）: **R。`validateEntry` にアクターを渡し、ゴールを返したら、権限を確かめずに、そのゴールで終える**（捨てない。訊き直さない）。行き先は、入口（X を作れないとき）と `unauthorized`（X は作れたが、表が許さないとき）に分かれる。道具は、手で書く入口の形（`入口_<シーン>(raw, actor)`）を変えない。Q を勧めた見立てと、読み手の食い違いの話は、取り下げた。規約（`rules/java.md`）に「入口に副作用を書かない」を書く（Java の層を合わせるとき）。まだ決まっていない: `kind` の型（`Enum<?>` を狭めるか、`Actor<K>` か）
  - robustive-java の形が固まった（2026-12-19。そちらの知らせ。未公開の版 `3209632`。文書の 10 節、D-27、D-28）: `validateEntry(actor, course, sceneName, raw, scenario)`、ゴールを返したら、権限を確かめずに、そのゴールで終える。`Actor` は `Enum<?> kind()`
  - ユーザーの決定（2026-12-19）: 生成の抽象クラスは `authorize` を書かない（ライブラリの既定。プロダクトが上書きすれば、表との AND）。`FrontendOnlyDelegate` は `validateEntry` を書かない（だれにも「そのシーンは無い」）。権限の行き先を、シーンごとのメソッド（`権限なし_<シーン>(actor)`。生成の抽象クラスが final の `unauthorized` から振り分け、既定は null、骨組みには注釈）にするかは、前後のコードを示して、お返事待ち
  - **robustive-java が、生成物と公開の型を組み直す向き**（2026-12-20。そちらの相談。`docs/handoff/to-robustive-harness-ts-restructure.md`。D-30〜D-36。まだ実装していない）: `R` のインスタンス、`Requirements`、`Delegates`、`usecaseFrom` の `switch`、コースの型、`register` が無くなり、シーンの型がコースの interface の中に入る（`new <Usecase>.Basics.<シーン>(`）、`UsecaseFactory` の定数 `FACTORY`、`DelegateMap`。**道具の Java の層は、形が固まるまで、合わせない**（そちらの頼み）。13 点の見立てを返した: 作れる、読める（読み手は直す。規約は書き方を 1 つに）、検査は続けられる。決めが要る所: 同じ名前のシーンを、コースをまたいで置くことを支えるか（`@next` は、名前だけで引いている）、`DelegateMap` を道具の生成物が組むか、フロントの中だけのユースケースの載せ方。権限まわりと 1 回で直す
  - robustive-java の組み直しの形が決まった（2026-12-21。そちらの知らせ。文書の 7 節、`680d304`。D-37〜D-44。**実装は、まだ。道具は、まだ始めない**）: 同じ名前のシーンを、コースをまたいで置けるようにする（D-37。規約で禁じない）。`DelegateMap` は、手で組むのと、雛形が生成する口の、両方（D-36）。フロントの中だけのユースケースは、Java に載せない（D-38。`FrontendOnlyDelegate` は要らなくなる）。一覧は `R.FACTORIES = UsecaseFactoryMap.of(…)`（D-39）。上限は `Robustive.setStepLimit`、時計の差し替えは無し（D-40）。振る舞いのメソッドから `scenario` の引数を外す（D-44。`next(to, actor)`、`validateEntry(actor, course, sceneName, raw)`、`unauthorized(actor, course, sceneName)`）。仮のアクターは `() -> ActorKind.member`（D-43）
  - 返した（見立て。D-37 の分は、案。ユーザーの確認の前）: 道具は、Java の一覧のフロントの中だけの分を、当てにしていない。見本に、100 回を超える流れは無い。D-44 は困らない（道の文字を `FACTORY` から作る）。**案**: `@next` の頭にコースを書ける（`@next alternatives.<名前>`。同じ名前が 2 つ以上のコースにあるのに、コースの無い `@next` は誤り）。手で書くメソッドは、名前が重なるシーンだけ、コースを頭に付ける（`basics_<シーン>`、`入口_basics_<シーン>`）。TypeScript の behavior の表（鍵が名前の文字）での書き分けは、まだ確かめていない
  - robustive-java の組み直しの実装が、手元のブランチに入った（2026-12-21。そちらの知らせ。作業ツリー `/Users/yusuke/Workspaces/jibunstyle/robustive-java-restructure`、ブランチ `feature/restructure`、`2c04a87`。push していない。形の正は、そこの `docs/specifications/robustive-flow.md` と `examples/consumer/`。同じ名前のシーンの例は `src/test/java/io/github/robustive/sample/RelayUsecase.java`）。手本（`R`、`Delegates`、シーンの型、振る舞いの抽象クラス）を読み、雛形の側で合わない所は、見当たらなかった。**雛形を直し始めるのは、ユーザーの指示を待つ**（そちらの頼み。まだ人の目を通していない）
  - robustive-ts（`ebc0afc`。D-26、D-27）と robustive-java（D-46〜D-49）に、流すときの動きの変更が入った（2026-12-21。終わった Usecase をもう一度流すと誤り、包む口は `recursive` をちょうど 1 回）。道具の作るコード、規約の文、見本の試験（Java は 3 か所。どれも、その場で作って 1 回だけ流す）に、当たる所は無い（コードを読んで確かめ、両方に返した。流してはいない）
  - **ユーザーの決定（2026-12-21。decisions/041）**: Java の手で書くメソッドは、コースごとの入れ子の interface（`Basics`、`Alternatives`）に入れ、生成の抽象クラスが、コンストラクタで受け取って `public final` の欄に持つ（`basics.<シーン>(s, actor)`。カッコ無し）。権限の行き先は、同じ入れ子の `default` メソッド（`権限なし_<シーン>(actor)`。既定は null）。前の案（重なるシーンだけ頭にコース）は、取り下げ。小さな写しを JDK 25 でコンパイルして流した（JDK は `/opt/homebrew/opt/openjdk@25/bin/`）。まだ決まっていない: 定義の `@next` にコースを書く書き方。実装は、ユーザーの指示を待つ
  - robustive-java が、手本を decisions/041 の形に合わせた（2026-12-21。そちらの知らせ。`feature/restructure` の `bf56017`。本物の型でコンパイルして流した、とのこと）。入口のメソッドの戻りは `Context<…>`（指示を添えたゴールを返せるように。decisions/041 を直した）
  - **ユーザーの決定（2026-12-21。decisions/041 の追記）**: `権限なし_<シーン>` は、入口のあるシーンだけ。定義の `@next` にコースを書ける（`@next alternatives.<名前>`。重なるのにコースの無い `@next` は誤り。全部に書いてもよい）。残り: 始めてよい、という指示。同じ名前のシーンを、道具の全部（図の id、`check`、TypeScript の雛形）で扱えるかの調べ
  - **ユーザーの決定（2026-12-21。decisions/041 の追記「改めた形」。前の「コンストラクタで渡す」「`権限なし_<シーン>`」「`入口_<シーン>`」を置き換える）**: Java の手で書く振る舞いを、Inspector の behavior の書き方に寄せる。手書きは、継がないクラスで、コンストラクタが `(Deps, Actor)`。欄は `endpoints`、`unauthorized`、`basics`、`alternatives`（中は、その場で書くクラス。外の助けを使える）。メソッドの名前は、シーンの名前そのまま。引数は、シーンの項目。道具の作るクラス（`<Usecase>Delegate`）が、手書きの欄を名前で読む。小さな写しを JDK 25 でコンパイルして流した。実装は、ユーザーの指示を待つ
  - ユーザーの指示（2026-12-21）: Java の層を、始めてよい。仕様を先に書いた（SPEC 4.11 節、8.7 節。`specifications/scaffold-java.md` の 2 節、6 節）。調べもの（サブエージェント 2 つ。読むだけ）: robustive-java の組み直しの版の公開の型（jar は `robustive-java-restructure/build/libs/robustive-java-0.1.0-SNAPSHOT.jar`。先方の手本は、まだ前の形）、道具の Java の層の地図（シーンを名前だけで見分けている所は、`diagram.ts`、`nextScenes.ts`、`behaviorSpec.ts`、`javaBehavior.ts`、中立の形）
  - [x] 実装（サブエージェント 2 段。メインが、差分を読み、試験 758 件・lint・型の検査・見本の作り直し（図に差分なし）・3 つの見本の `check`（0）を流し、見本の Java（生成物、手書き、試験 7 件）を、robustive-java の組み直しの jar と合わせて `javac -Xlint:all`（誤りと警告 0）でコンパイルして流した）: 中立の形（`authorizations`、版 6。`usecaseAuthorization.ts` は読まない）、生成物（`<Usecase>Usecase`、`<Usecase>Authorizer`、`R`、`<Usecase>Delegate`、`BehaviorDelegates`）、骨組み、読み手（4 つの欄の、その場で書くクラスの中のメソッド。`new <Usecase>.<コース>.<シーン>(`）、見本、規約の文（決まり 10 個）、README。サブエージェントが流したと言い、メインは流していないもの: 骨組みのまま、`actorType` を書いた設定、同じ名前のユースケースが 2 つのドメインにある形、権限の行き先を書いた形のコンパイルと実行。読めなかった式の文が変わった（「ユースケースとコースの名前が無い」など。前の文で基準を持つプロダクトでは、resolved と regressed が 1 件ずつ出る）
  - **ユーザーの決定（2026-12-21）**: 入口（`endpoints` の欄のメソッド）の責務は、来た値の形のチェックだけ。アクターを見ない、名義を足さない、データを引かない、副作用を書かない。名義と権限は、同じ名前のシーンの本体（Inspector の決定 838、839 の形。Inspector と prototype-boilerplate のセッションに訊いて確かめた。Inspector の main は前の決まりのままで、新しい形はブランチ `trial/robustive-1.5.0`。prototype-boilerplate も合わせた、とユーザー）。SPEC 8.7 節、規約の決まり 9
  - [x] 実装（サブエージェント。メインが、試験 758 件・lint・型の検査・見本の作り直し（図に差分なし）・3 つの見本の `check`（0）と、見本の Java のコンパイル（誤りと警告 0）と試験 7 件を流した）: 規約の決まり 9 と例、見本（入口のシーン `バックエンドは貸し出しを記録する` から `memberId` を外し、シーンの本体でアクターから取る）、骨組みの入口の注釈。残り: 形が悪いときのゴールは、見本の定義に足していない（例外で止める）
  - [x] 別の作業（同じ名前のシーンを、道具の全部で扱う）は、やめた（T-8.23。シーンの名前は、シナリオ全体で 1 つだけ）
- [x] T-8.21 Java の層の名前（ユーザーの決定。2026-12-22）: Domain = `domain`、Infrastructure = `dependencies`、Application = `implementation`、Presentation = `presentation`。Application の層を `application` と呼ばない（名前の順で `domain` より上に出るため）。フォルダ（`java/implementation/…`）、パッケージ（`<base>.implementation.behaviors`）、設定の欄（`implementation*`。前の名前は誤り＝メインの案）。SPEC 8.7 節。実装済（サブエージェント。メインが、試験 758 件・lint・型の検査・見本の作り直し（図に差分なし）・3 つの見本の `check`（0）・見本の Java のコンパイル（誤りと警告 0）と試験 7 件を流した）。既定の置き場（`java/application/…`）のまま使っているプロダクトは、知らせ無しに新しい既定へ切り替わる。古い置き場があれば言う、などの手当ては、要らない（ユーザー。2026-12-22）。push 済（`b5fddc9`）
- [x] T-8.22 Java の権限の行き先の決まり（ユーザーの決定。2026-12-22）: `unauthorized` の欄のメソッドがゴールを返すのは、だれでもない人が断られたときだけ。ほかの種別は `null`（403）。SPEC 8.7 節、規約の決まり 11（文だけ）。規約の例と見本を合わせる。実装済（サブエージェント。メインが、試験 758 件・lint・型の検査を流した。規約の例のコンパイルは、サブエージェントが流した）。規約の例の題材は、`nobody: {}`（どのシーンも始められない種別）と、サインインを求めるゴール（401）を持つ
  - [x] 骨組みの、`unauthorized` の注釈を、決まり 11 の形（`if (actor.kind() == ActorKind.nobody)`）で出す（種別に `nobody` があるときだけ。無ければ、今の形に 1 行添える。サブエージェント。メインが、試験 759 件・lint・型の検査・見本の作り直し・`check`・見本の Java を流した）
- [x] T-8.23 シーンの名前は、シナリオ全体で 1 つだけ（ユーザーの決定。2026-12-22。方針を改めた。前の「同じ名前のシーンを 2 つのコースに置けるようにする」と、`@next alternatives.<名前>` は、やめた。[decisions/042](decisions/042-scene-name-unique-in-scenario.md)）。SPEC 4.7 節、4.11 節、8.7 節
  - 決定: 同じ名前は同じ処理。goals も含めて、3 つのコースを通して 1 つ。処理が違えば、名前を書き分ける（道具が強いる）。Java の手で書く振る舞いは、コースで分けない（欄は `endpoints`、`unauthorized`、`scenes`）
  - [x] 実装（サブエージェント。メインが、試験 765 件・lint・型の検査・見本の作り直し（図に差分なし）・3 つの見本の `check`（0）・見本の Java のコンパイル（誤りと警告 0）と試験 7 件を流し、見本の写しで、同じ名前のシーンを `check` が言って 1 になるのを見た）: 同じ名前の定義を、どの命令でも定義の誤りとして言う（`check` は 1）。Java の雛形・読み手・規約・見本・試験から、コースの分けを外した。前の形（コースごとの欄）は、警告と、読めなかった式で言う
  - [ ] robustive-java（手本が、4 つの欄の形）と、prototype-boilerplate、robustive-java-poc に知らせる（ユーザーに伺う）
- [x] T-8.24 `static authorizations` の中身を、図（だれが始めるか）と、試験の道筋に使う（ユーザー。2026-12-22: やる）
  - 決定（ユーザー。2026-12-22。[decisions/043](decisions/043-actors-from-authorizations.md)。SPEC 4.12.1 節）: 図のアクターを、`authorizations` の鍵から作る（`member`、`librarian` は、アクター）。2 人以上は、1 つの記号にまとめ、「 / 」で区切る。アクターが始めるシーンが、どの並びにも無ければ、定義の誤り。名前は、`subjects.actors` に、鍵 → 名前の表で書ける
  - [x] 実装（サブエージェント。メインが、試験 780 件・lint・型の検査・見本の作り直し（変わったのは app-java の図 4 つと目次だけ）・3 つの見本の `check`（0）を流し、app-java の図 3 つを目で見た）: 図、設定（`subjects.actors` の表）、だれも始められないシーンの誤り、`@actor` の警告、位置の引き継ぎ、見本、文書。prototype-boilerplate の写しでは（サブエージェントの報告）、誤り 0 件、32 図とも前の升を継ぎ、長い鍵（`authenticatedUser`）が語の途中で折れて「線が名前の上を通る」警告が 2 図に 1 件ずつ増えた
  - [x] だれも始められないシーンのうち、呼び出す所も無いもの（画面がまだ無い）は、警告にとどめる（ユーザーの決定。2026-12-22。Inspector で、誤りが 16 件出た。図は、今の赤い「呼び出し箇所なし」のまま）。実装済（サブエージェント。メインが、試験 783 件・lint・型の検査・見本の作り直し（差分なし）・3 つの見本の `check`（0）を流し、Inspector の写しで、前の誤り 16 件が警告 16 件・誤り 0 件になるのを見た）
  - [x] 試験の骨組み: アクターの置き物に、始められる人の初めの 1 人の名前を書くだけ（ユーザーの決定。2026-12-22。道筋は増やさない。SPEC 8.9 節）。実装済（サブエージェント。メインが、試験 802 件・lint・型の検査・見本の作り直し（差分なし）・3 つの見本の `check`（0）を流した。どの `it` も、基本コースの初めのシーンを始められる人の名前）
- [x] T-8.26 証拠の型（`Evidence<…>`）を、道具が持つ（ユーザーの決定。2026-12-22。robustive-java-poc の知らせ: 印つきの型で `scaffold` が止まる。[decisions/044](decisions/044-evidence-types.md)。SPEC 8.7.1 節）
  - 決定: TypeScript は、道具が出す型 `Evidence<名前, 項目>` で書いたものだけを、証拠と見る。Java は、証拠の型ごとに sealed な interface（生成物）と、TypeScript のファイルごとの、手書きの 1 クラス（実装と、作る関数。骨組みは 1 度だけ）。Generics には、しない
  - [x] 実装（サブエージェント。メインが、試験 800 件・lint・型の検査・見本の作り直し（図に差分なし）・3 つの見本の `check`（0）・見本の Java のコンパイル（誤りと警告 0）と試験 8 件を流し、外のパッケージでの偽造がコンパイルで止まるのを見た。ほかの偽造 4 通りと、robustive-java-poc の写し（今の定義では直し方つきで止まり、`Evidence<…>` に書き直すと通る）は、サブエージェントの報告）。中立の形は版 7。規約は Java の決まり 12、TypeScript の決まり 14
  - [x] 見本の作る関数を、アクターを受けて自分で確かめる形に直した（手書きの `LibraryActor`。会員と司書だけが会員の id を持つ。`memberReadAccessOf(Actor)` は `Optional`。口 `Members` は無くした。規約の決まり 12・14 に、悪い例「生の id を受ける」）。メインが、試験 800 件・lint・型の検査・見本の作り直し（生成物と図に差分なし）・`check` 3 つ・Java の試験 10 件を流した
  - 残り: 定義から消えた証拠の型の、手書きのクラスは、余りとして言わない
  - [x] prototype-boilerplate（定義を `Evidence<…>` に書き直す）と、robustive-java-poc、robustive-java に知らせた（2026-12-22。ユーザーの許しのうえ）。prototype-boilerplate は、`Evidence<…>` に対応し、問題ないことを確かめた（ユーザーの知らせ。2026-12-22）
- [x] T-8.27 不具合: `check` が、片方の環境にしか無いユースケースの Java の振る舞いを、取り違える（robustive-java-poc の知らせ。2026-12-22。`environments` の `exclude` で外したユースケースの、名前つきの式を、同じ名前のシーンを持つ別のユースケースに結んでいた）。直した（サブエージェント。SPEC 4.11 節。メインが、試験 804 件・lint・型の検査・見本の作り直し（差分なし）・3 つの見本の `check`（0）を流し、robustive-java-poc の写しで `check --strict` が 0 になるのを見た。直す前に 1 だったのは、サブエージェントの報告）
  - [x] 外したユースケースの振る舞いのクラスの中は、名前を付けない式も、読まない（ユーザーの決定。2026-12-22。設定の全部のユースケースと照らす。SPEC 4.11 節）。実装済（サブエージェント。メインが、試験 807 件・lint・型の検査・見本の作り直し（差分なし）・3 つの見本の `check`（0）を流した）
  - 残り: 外したユースケースの名前は、定義のファイルの名前から取る（ファイルの名前と、Scenes の型の名前がずれているユースケースには、効かない）。Scenes のファイルを渡して絞ったときに除かれるユースケースは、外したものに含めない
  - [x] robustive-java-poc の小さい気づき 2 つ（ユーザーの決定。2026-12-22）: 骨組みの `unauthorized` の注釈は、`nobody` が始められない入口のあるユースケースにだけ出す（SPEC 8.7 節）。証拠の `<型>Value` の骨組みに、`equals`・`hashCode`・`toString` を出す（SPEC 8.7.1 節）。実装済（サブエージェント。メインが、試験 806 件・lint・型の検査・見本の作り直し（生成物と図に差分なし）・3 つの見本の `check`（0）・見本の Java のコンパイル（誤りと警告 0）と試験 11 件を流した。中立の形は、変えていない）
- [x] T-8.28 生成物の、文字でシーンを引く `switch` を、`course + "." + sceneName` にする（ユーザーの決定。2026-12-22。robustive-java の頼み（名前だけにする）に対し、読みやすさのためにコースを残し、区切りを「.」に。SPEC 8.7 節）。`<Usecase>Delegate` の 2 つと、`<Usecase>Authorizer`。実装済（サブエージェント。メインが、試験 807 件・lint・型の検査・見本の作り直し（変わったのは、Authorizer 3 つと Delegate 2 つの、switch と case の行だけ）・3 つの見本の `check`（0）・見本の Java のコンパイルと試験 11 件を流した）
- [x] T-8.29 中立の形の版（`formatVersion`。7 → 1）と、図の形の版（2 → 1）を、1 に戻す（ユーザーの決定。2026-12-22。まだリリース前なので。リリースまで、形を変えても上げない。プロダクトの今ある図は、作り直してよい。SPEC 6 節、8.7 節）。実装済（サブエージェント。メインが、試験 807 件・lint・型の検査・見本の作り直し（差分は、図 18 と `contract/scenes.json` の、版の数の行だけ。19 行）・3 つの見本の `check`（0）を流した。図は、版の数のほかに 1 バイトも変わらないので、画像では見ていない。古い版（2）の図は、`check` が 1、`update` が置き直す（人が直した位置は、失われる）は、サブエージェントの報告）
- [x] T-8.30 証拠: 手書きの子を、生成物の `permits` につなぐ（ユーザーの決定。2026-12-23。前提は、フロントエンドが TypeScript、バックエンドが Java。Java でしか使わない証拠を、TypeScript に書かせない。robustive-java-poc の `docs/handoff/evidence-types.md`、Inspector の `docs/handoff/evidence-definitions.md` を受けた。証拠の定義から型を作る形は、持たない。SPEC 8.7.1 節）。実装済（サブエージェント。メインが、差分を読み、試験 811 件・lint・型の検査・見本の作り直し（生成物の差分は、`MemberReadAccess.java` の `permits` だけ）・3 つの見本の `check`（0）・見本の Java のコンパイルと試験 12 件を流した）。見ないもの: 手書きの子の形（sealed、private のコンストラクタ）、`extends @注釈 X` の書き方、import で別の型を同じ名前にした場合
  - [ ] 案（まだ決まっていない）: `check` が、証拠の型への `as` を、決まった所（証拠の型のファイルと `*.attester.ts`）の外で見つけたら 1。規約の決まり 14 に `*.attester.ts` を書く。作るときは、写した `Evidence` の型も見分ける（ユーザーの決定。2026-12-23: Inspector は、道具が npm に出るまで、`Evidence` の型を自分の中の 1 ファイルに写して持つ。今の見分け方は、印の宣言が道具のパッケージの中のものかどうかなので、写しは証拠に見えない）。Inspector は、`*.factory.ts` を `*.attester.ts` に改名済
- [x] T-8.31 `visualize` の言う文を、`scaffold` と同じ形にする（ユーザーの決定。2026-12-23。木、`[gen]`／`[exists]`、数の行。作った図の `deviated` の行は出さない。environment の見出しは、`visualize`・`update`・`check` とも `# environment: <名前>`。SPEC 8.5 節、8.2.1 節）。実装済（サブエージェント。メインが、差分を読み、試験 817 件・lint・型の検査・見本の作り直し（差分 0）・3 つの見本の `check`（0）を流し、写した見本で `visualize` の出力を見た）。残り: 目次を書いたときの `作った: <README.md>` は、前の形のまま、数の行のあとに出る
- [x] T-8.32 命令がコンソールに出す文を、英語にし、形を `scaffold` にそろえる（ユーザーの決定。2026-12-23。SPEC 8 節、8.4 節）。変えないもの: 定義とコードから来る名前、ファイルに書くもの
  - [x] 段 1: `update` と `check` の比べの文を、ドメインごとの木にする（数の行は、終わりに 1 度）。比べの文、数の行、訊く文、`visualize` の案内を英語に。図の無いユースケースは `[deviated]: no diagram yet`。「まだ書いていない」の印は `[pending]: …`、直し方は `[INFO]: …`。実装済（サブエージェント。メインが、差分を読み、試験 818 件・lint・型の検査・見本の作り直し（差分 0）・3 つの見本の `check`（0）を流し、写した見本で `check` の出力を見た）
  - [x] 段 2: 図の側の、残りの文（誤り、警告、使い方、`show`／`move` など、`rules`、設定の誤り）。行の頭は `[ERROR]:`／`[WARN]:`／`[INFO]:`／`[HINT]:`。ほかのラベル: `[gen]`（作った）、`[delete]`（消した）、`[exists]`（変わっていない）、`[ok]`（合っている）、`[rewrite]`（直した）、`[skip]`（飛ばした）。実装済（サブエージェント。メインが、試験 819 件・lint・型の検査・エディタの束・見本の作り直し（差分 0）・3 つの見本の `check`（0）を流し、誤りの文をいくつか流して見た。SPEC の差分は、引いている文の置き換えだけ）
  - [x] 段 3: `scaffold` と、中立の形・Java の側の文（止まる文、知らせる文、`[missing]` など）。`[missing]` の下に出すコードの形（ガワ、証拠の実装）は、ファイルに書く文と同じなので、変えない。実装済（サブエージェント。メインが、試験 819 件・lint・型の検査・エディタの束・見本の作り直し（差分 0）・3 つの見本の `check`（0）と `scaffold`（日本語の行 0）・見本の Java の試験 12 件を流した）。`Endpoint Not Defined` の文（前は、ユーザーの決めた日本語の文）も、英語にした
  - 読めなかった式の警告の理由は、目次（ファイル）の文を変えず、コンソールに出すときに英語に置き換える（「ファイルに書くものは変えない」の決まりから。今ある目次が、そのまま基準になる。SPEC 8 節）
- [x] T-9.4 細かい直し（ユーザー。2026-12-23）: `editor/README.md` の古い命令の名前（`robustive generate`）を、`robustive update` に直した。`rules sync` が、書き換えたときも「作った」と言う件は、ラベルが `[gen]`（作った・作り直した。`scaffold` と同じ意味）と `[exists]`（変わっていない）になったので、直しは要らない
- [x] T-9.3 `docs/SPEC.md` の細かい所を、`docs/specifications/` に移す（ユーザー。2026-12-23。案 2。SPEC には、決定と理由と、案内を残す。節の番号と題は、変えない。`CLAUDE.md` の「食い違ったら SPEC が正」を、「決定と理由は SPEC、細かい所は specifications」に直す）。済（サブエージェント 5 つが、節の組ごとに。178,806 → 121,451 バイト。見出しの行は、前と同じ。新しい文書: `reading-code.md` の節、`subjects.md`、`authorizations.md`、`diagram-file.md`、`diagram-commands.md`。メインが確かめたのは: 見出しが同じこと、SPEC から消えた backtick の語 273 個が、SPEC か specifications に残っていること（形を変えて残るもの 15 個は、目で見た）。地の文は、1 文ずつは照らしていない）。移す途中で、SPEC の古い所が見つかり、コードに合わせて直した: 8.8 節の Java の権限の表（もう読まない）、図のデータの例の版と `start`、名前を変えたシーンの位置、赤い線の一覧の順、入口のデータに無い主語の扱い、4.10 節の「道具が言う文は日本語」
  - [ ] 残り: `config-file.md` の subjects の節の誤りの文が日本語のまま（コードは英語）。environment の節の誤りの文が、前半だけ
- [x] T-9.1 `docs/SPEC.md` から、経緯の記述を省く（ユーザー。2026-12-23。今の形と、決定の理由・根拠・判断の基準は残す。要約は、しない）。省いたのは、前の形の説明、日付、だれの知らせか、タスクの番号、版を上げた歴史（177,975 → 約 174,300 バイト。見出し、コードの塊、表、`decisions/` へのリンクは、前と同じ。メインが、省いた語句を全部読んだ）。減りは小さい（経緯は、句の単位で混ざっていて、量は少なかった）
- [x] T-9.2 `docs/SPEC.md` から、役目の違う所を外す（ユーザー。2026-12-23）: 1.5 節の、古くなった予定（Java の読み手が要る、の 1 行）を消し、`check` のラベルの表と色の決まりを、8.4 節に移した（重なっていた）。10 節の、もう決まった項目（図の向き、申し送りの段 4〜7）を消し、項目 2 と 12 を、残りだけにした。1.5 節の流れと、3 節の決定の表は、ほかから指されている決定なので、残した（174,345 → 約 173,500 バイト）
- [x] T-8.25 README に、トラブルシューティングの形で、入口で値の形が悪いときの扱い（入力エラーのゴールを定義に足す／例外で止まる）を書く（ユーザーの案。2026-12-22。見本の定義には、足さない）。書いた（`## 困ったとき`／`## Troubleshooting`。例の Java のコンパイルは、サブエージェントが流した）
- [x] T-8.19 `scaffold` のラベル `[config required]` を、`[required]` に替える（ユーザー。2026-12-18。残る付く先は「振る舞いの試験の支えが無い」の 1 つで、設定の話でないため）。README の `# Registry` の例に残る、権限の表の行（やめた）も直す
- [x] T-8.16 prototype-boilerplate が、道具を取り入れた結果と、気づき（2026-12-17。そちらの知らせ。template の `b0feba4`。push していない）
  - 結果: 主語の書き分け（52 のシーン）と `architecture: "client-server"`、`@next` 59 行（18 のユースケース）。`07b6b9d` の dist で、`check --strict` が 0（web と mobile。図 32 枚が unchanged）。定義と return の、次のシーンの食い違いは 0。振る舞いの試験の支えは、今、作っている（そちらの D-51。支えと、18 の骨組みを埋める所まで）
  - [x] 実装（サブエージェント。メインが、試験 749 件・lint・型の検査・見本の作り直し（差分なし）を流し、再現で、動く記号が 13 から 0 になるのを数えた。作り直した図を 1 枚、目で見た）。継いだ先の図を書かなかったときは、前の図のファイルを消さない。残り: 終わりのシーンの、まとめた形は、名前を変えると引き継がれない
  - [x] 決定（ユーザー。2026-12-19）: **道具が当てて、位置を引き継ぎ、当てたことを言う**（対応を渡す引数は、作らない）。今の道具にも、1 つだけの入れ替わりを当てる仕組みはある（`src/core/inherit.ts`）が、まとめて変えると、隣どうしが変わるので、当たらない。再現: `examples/app` の写しで、`システムは` を全部変えて `update` を流すと、記号 57 のうち 13 が動いた。仕様は SPEC 6.3 節、`specifications/layout.md` の 2.1 節。目当ては、この再現で、動く記号が 0。実装は、T-8.20 のサブエージェントが終わってから（同じファイルに触るため）
  - [ ] 気づき 1: **シーンの名前を変えると、記号の id が変わり、`update` が位置を引き継げない**（全部が置き直され、配置の警告が 0 件から 26 件に。`--relayout` でも 2 件が残った）。そちらは、古い図の中の名前を対応表で置き換えたものを種にして `update` を流し、引き継がせた。望み: 名前の対応を渡して、位置を引き継ぐ手段（`update --rename <対応の表>` など）。「人が直した位置を、消さない」に関わる。形は、ユーザーに伺う
  - 気づき 2（そのまま）: goals の名前で、画面が受けるが、指示を出すのはバックエンドの入口、というもの（`フロントエンドはサインインを終える` など）。決まり（goals は `フロントエンドは…`）には合っている
- [x] T-8.15 シナリオの段で、人が図を確かめる形にする（2026-12-17。ユーザーの相談と決定。decisions/038。**decisions/023 を改めた**）
  - [x] 決まったこと（ユーザー。2026-12-17）: 分岐の正を、定義の注記に移す（023 を改める）。向きは、頭から。名前は `@next`。`@from` は、やめる。basics の中は、書いた順に進み、`@next` は、足す行き先と、決まった次の無いシーンの行き先だけ
  - 調べたこと: prototype-boilerplate、試作、Inspector の定義に、`@from` は 1 つも無い。使っているのは、このリポジトリの見本（`examples/scenes` の 5 ファイル）、試験、規約の文、README
  - [x] 仕様を書いた（SPEC 1.5 節の流れ、4.2 節、4.7 節、4.8 節、4.9 節。decisions/038）
  - [x] 段 1: `@next` を読み、定義だけで、図が描ける。`@from` は、やめた（見つけたら、書き直すよう言う）。見本、試験、規約の文、README を直した。見本の図は、1 バイトも変わらない。メインで確かめた: `yarn test` 685 件（1 回めは 3 件が時間切れで落ち、流し直すと全部通過。図を作る重い試験で、5 秒を少し超えた。中身の誤りではない）、lint、typecheck、build、examples、editor:build、`check`（app、app-java）が 0。Inspector の Hello の形の定義（`@next` つき、behavior なし）から、分岐 2 本とゴール 2 つの図ができるのを見た
  - [x] 段 1b: 定義の `@next` の誤り（見つからないシーン、goals の `@next`、`@from`）を、どの命令でも言い、`check` を 1 にする（2026-12-17。robustive-java-poc の気づきを、こちらで再現した: `visualize` は言うが、`check` は unchanged で 0。ユーザーの決定: A。仕様は SPEC 4.7 節、8.4 節。実装した）
    - メインで確かめた: `yarn test` 696 件、lint、typecheck、build が 0、見本に差分なし、`check`（app、app-java）は 0 のまま。Hello の定義に、無いシーンを指す `@next` を書くと、`check` が警告と `誤り:` を言って 1（書かなければ 0）
    - 私の案で決めた所（サブエージェントの形を、そのまま取った。報告した）: `check` の終わりの 2 行（`誤り: 定義の @next の誤り（<数>）がある（上の警告）`、`直し方: …`）。警告は、定義を読んだ時に出す（ほかの図の警告より前）
  - [x] 段 2: `check` が、定義（basics の並びと `@next`）と、behavior の return の食い違いを言い、1 にする（ユーザーの決定。2026-12-17: A。定義にあってコードに無いもの、コードにあって定義に無いものの両方。ガワのシーンは言わない。仕様は SPEC 4.7 節、8.4 節。実装した）
    - 見本のアプリ 3 つが、この検査で 1 になった（全部「コードにあって、定義に無い」。app 15、app-java 7、app-en 4）ので、定義に `@next` を 26 行足して、0 に戻した。図、目次、中立の形、Java の生成物は、1 バイトも変わらない
    - メインで確かめた: `yarn test` 709 件、lint、typecheck、build が 0、見本に（定義のほか）差分なし、`check`（app、app-en、app-java）が 0。`@next` の足りない写しで、`check` が食い違いを言って 1
    - サブエージェントが決めた所（言わない側に倒した。報告した）: 処理の無いシーンは、コードから出る線が 1 本も無いシーン。ガワの印が 1 つでもあるシーンは、比べない。読めなかった式が 1 つでもあれば、そのユースケースの「コードが進まない」は、全部言わない（どのシーンの式かが、今のデータでは決まらない）
  - [x] 試験の時間の上限を、20 秒に延ばした（ユーザーの決定。2026-12-17。`vitest.config.ts` の `testTimeout`）
  - [x] 段 3a: `scaffold` が、定義の `@next` から、全部の道筋の試験（`describe("Alternatives")` まで）を、骨組みに書く（ユーザーの決定。2026-12-17。試験だけ先に。仕様は behavior-spec.md の 3 節、4 節。実装した）
    - メインで確かめた: `yarn test` 691 件、lint、typecheck、build が 0、見本に差分なし。写しで、`searchBooks` の定義に `@next` を 2 つ書いて骨組みを作り直し、基本コースのゴールが置き物でなくなること、`Alternatives` が書かれること、流し直しても `[missing]` が出ないこと、Prettier の形であることを見た
    - 変わったこと: 試験の無い道筋を数える線が、basics の並びと `@next` も含む（behavior がガワだけでも、基本コースを言う）
  - [x] 段 3b: `scaffold` が、behavior のガワに、次のシーンを、コードの形の注釈で書いておく（ユーザーの決定。2026-12-17: A。印は残す。Java の骨組みも同じ。仕様は scaffold-typescript.md の 1 節、scaffold-java.md の 6 節。実装した）
    - メインで確かめた: `yarn test` 724 件、lint、typecheck、build が 0、見本に差分なし、`check`（見本 3 つ）が 0。写しで、behavior を消して作り直し、注釈つきのガワができ、型の検査を通るのを見た。中立の形（`scenes.json`）は、変えていない
    - 気づき: 雛形の引数は `_scenario`（使っていないので、下線つき）で、注釈の式は `scenario.just(…)`。注釈を外すとき、引数の名前も直す要がある（直さなければ、型の誤りで分かる）
  - [x] 段 4（済み。README の両方と、規約の文 2 つの頭に書いた）: すすめる流れ（ユーザーが書いた 11 の手順。SPEC 1.5 節に写した。人が欲しい機能を言う → シナリオ → Scenes と `@next` → `visualize` → ドラフトの PR に図を貼り、人が確かめる → `scaffold` → 実装 → 試験 → PR をひらく → 人が図とコードを見る → マージ）を、README（使い方。両方）と、規約の文（`rules/typescript.md`、`rules/java.md`）に書く（ユーザーの決定。2026-12-17。段 1 のサブエージェントに、合わせて頼んだ）
- [x] T-8.14 バックエンドが TypeScript のプロダクトでも、`システムは…` を誤りにして、`フロントエンドは`／`バックエンドは` の書き分けを求める（ユーザー。2026-12-17: 道筋の試験（T-8.13）のあとで進める。今は、Java のプロダクトだけが誤り（SPEC 8.7 節）。prototype-boilerplate と Inspector の定義、規約の文（`rules/typescript.md`）、見本が `システムは…` のまま。書き分ければ、道筋の試験で、側ごとの期待を出す道が開ける）
  - ユーザー（2026-12-17）: 分けたほうが分かりやすいので、やる。ただし、サーバーの出てこないプロダクト（Mac のネイティブアプリなど）では、`システムは…`（や `アプリは…`）で済ませられるようにする。設定の名前は `architecture: "standalone"`／`"client-server"`（ユーザーの案）
  - [x] 決まったこと（ユーザー。2026-12-17。decisions/039）: 書かなければ `standalone`。`standalone` では `フロントエンドは…`／`バックエンドは…` を誤りにする。バックエンドが Java なら `architecture: "client-server"` を書かせる（無ければ設定の誤り）。合わない主語は `check` を 1
  - 私の案（報告する）: `subjects.system` を足す。引数だけの流し方では、検査しない。誤りの文
  - [x] 仕様を書いた（SPEC 4.10 節、8.2 節、8.4 節。decisions/039）
  - [x] 実装した。見本 `examples/app-java` と `examples/app-en`（定義が `backend…`／`frontend…`）の設定に、`architecture: "client-server"` を足した。goals の主語の警告の、直す先も、`architecture` に合わせた（私の案。standalone なら「`システムは` に直す」）
    - メインで確かめた: `yarn test` 717 件、lint、typecheck、build が 0、見本は、設定 2 つのほかに差分なし、`check`（app、app-en、app-java）が 0。写しで、standalone のまま `フロントエンドは…` を書くと `check` が 1、バックエンドが Java で `architecture` が無いと、設定の誤りで 2
    - 残り: バックエンドが Java で `システムは…` と書くと、8.7 節の誤りと、今回の警告の、両方が出る（同じことを 2 度言う）
  - [ ] 決まった形を、prototype-boilerplate と robustive-java-poc に知らせる（試作は、設定に 1 行足すまで、設定の誤りで止まる。push のとき、ユーザーに伺う）
  - prototype-boilerplate は、今の道具では `システムは…` のままで通ることを確かめ、主語の書き換えを入れない、と記録した（そちらの D-50。入口の道と、答えのシーンの文字が変わるため）。これが入るときに、見直してもらう
- [ ] T-8.9 試作（robustive-java-poc）が、雛形に置き換える途中で知らせてきた、食い違い（2026-12-17。指示書の 7 節）
  - [x] 点 1（ユーザー。2026-12-17）: フロントの中だけのユースケースも、`R` に載せる（`FrontendOnlyDelegate`）。SPEC の 8.7 節、`specifications/scaffold-java.md`、decisions/033 の追記に書いた。
  - [x] 点 1 の実装（2026-12-17）: `R` が登録し、`usecaseFrom` が `FrontendOnlyDelegate`（道具が持つ層）を渡す。`yarn test` は 600 件。見本を、robustive-java（`819981d`）のソースと合わせて、JDK 25 の `javac -Xlint:all` でコンパイルし（誤り 0）、試験 6 件が通り、見本の `catalog.searchBooks` で、権限の無いアクターは `NotAuthorized`、権限があれば `NoSuchScene`、`Scenario#complete` は、どちらでも 1 回、を確かめた。robustive-java が、`DelegateProvider` と型の無い口を消した（`819981d`）ので、仕様と生成物の文を合わせた。
  - 気づいたこと: 機械が混んでいるとき（ほかのセッションが動いていて、負荷が高いとき）、図を作る試験（`test/subjects.test.ts` の 1 件など）が、5 秒の時間切れで落ちることがある。単独では通る。
  - [x] 点 3、点 4（ユーザー。2026-12-17）: 枠の `authorize` は final。設定の `code.java.actorType` で、枠が、アクターをプロダクトの型に狭める。SPEC の 8.7 節、`specifications/scaffold-java.md`、decisions/033 の追記に書いた。
  - [x] 点 3、点 4 の実装（2026-12-17）: `yarn test` は 604 件。`actorType` を書かない見本は、枠の `authorize` に final が付いただけ。見本と、アクターの型を足した写しを、robustive-java のソースと合わせて `javac -Xlint:all` でコンパイルし（誤り 0）、試験が通るのを確かめた。試作の写し（`actorType: "prototype.domain.actors.Actor"`）で、作った枠と、試作の手書きの振る舞い 15 個が、合わせてコンパイルできた（サブエージェントの報告。Gradle と、試作の試験は、流していない）。
  - 残り: `actorType` を書いたとき、シーンの名前が `productActor` だと、枠の中で名前が重なる（止める検査が無い）。null のアクターは `NullPointerException`。
  - 試作が、`97b6b97` で試しに流した結果（2026-12-17。試作の `docs/handoff/to-robustive-harness-ts.md` の 5 節）: 指示書の設定のままで読め、Java は 65 ファイル。完了のログは、足りる。気づき (1)（フロントの試験の骨組みを作らない設定）は、決まった（ユーザー。2026-12-17。側ごとに選べる。`code.tests` の `backend`／`frontend` に `false`。SPEC の 8.6 節、`specifications/scaffold-typescript.md`、decisions/030 の追記。実装した: `yarn test` は 606 件。試作の写しで、フロントの試験の骨組みが、16 個から 0 個になった）。残りは、確かめ待ち: (2) フロントのシーンが無いユースケースにも、フロントの試験の骨組みができる、(3)「登録が要る」が、登録済みのユースケースにも出る、(4)「鍵が読めないので、足りないガワを言えない」が 2 つ。
  - [x] 気づき (2)(3)(4)（ユーザー。2026-12-17）: フロントが関わらないユースケースの、フロントの choreography は、表を埋めるだけの形（試験の骨組みは作らない）。`mutation` の鍵の読み方は、変えない（別名だけ）。「登録が要る」は、behavior を作ったときに言う。SPEC の 8.6 節、`specifications/scaffold-typescript.md`、decisions/030 の追記。
  - [x] 上の実装（2026-12-17）: `yarn test` は 609 件。見本 `examples/app-java` の `remindOverdueLoans`（`サービスは…` と `バックエンドは…` だけ）のフロントの choreography を、新しい形（behavior だけ）に直し、要らなくなった試験の骨組みを消した。`check` の「まだ書いていない」は、6 から 4 に減った。図と、Java の生成物は、変わらない。試作の写しで、`replyAsChatMaster` に「鍵が読めない」が出ず、`refreshMobileTokens` には出て、「登録が要る」が出ないのを確かめた。
  - **試作の置き換えが済んだ**（2026-12-17。試作のブランチ `use-robustive-java` の `e7e756f`。この道具の `0ba74cc`。試作の `docs/handoff/to-robustive-harness-ts.md` の 6 節）: 手で書いた Java の直しは、`R` の import 3 つと注釈 1 つだけ。`check --strict` は 0、試作の全部の検査と、比べる試験も 0。`gen:code` は、2 回流して差分なし。
  - 試作の新しい気づき（確かめ待ち）: (a) `check --strict` は、図が無いと必ず 1（指示書の手順 7 と 9 の間は、検査が通らない）。(b) 図の読み手が読めない式が 7 つ（フロントの choreography の goals。「どの処理からも、たどれない関数の中」）。(c) 呼び出し箇所の無い操作が 3 つ。(d)「画面の一覧 Views が見つからない」の警告（試作の画面は `src/presentation/`）。(e) 出力の道が `../../src/…` の形になる。(f) 生成物 65 のうち 23 は、google-java-format をかけると差分が出る（試作は、生成物を整形の対象から外している）。主語の件（`ChatMasterは…` の alternatives から `フロントエンドは…` の goals に着く流れを、`scaffold` が止めない）も、まだ調べていない。
    - 済んだもの（2026-12-17）: (a)(c)(d) は、指示書を直した（手順 7 の注意、設定の `source` に画面のフォルダ）。(b) は、この道具では直さない: **prototype-boilerplate の側で直す**（ユーザーの決定。試作のフロントのコードは、そこから来る）。(e) は、仕様どおり（目次のフォルダから見た道。`specifications/toc.md`）。残りは (f) と、主語の件。
    - [x] 中立の形は、行の番号を持たない（版 5。ユーザーの決定。2026-12-17。`specifications/scaffold-java.md` の 3 節、decisions/033 の追記）。`yarn test` は 612 件。見本の Java の生成物と図は、変わらない。**プロダクトは、`scaffold` を 1 回流し直す**（版 4 の中立の形は、`check` が落とす）。
    - [x] 端末の違いの行の道を、流したフォルダから見た道にした（ユーザーの決定。2026-12-17。`specifications/check.md`）。`yarn test` は 613 件。目次の文と、見本は、変わらない。試作の写しで、`regressed  読めなかった式: … — src/…` と出るのを見た。残り: 引数を絶対の道で渡すと、終わりの一覧は絶対の道のまま（違いの行と、形がずれる。設定のファイルで流す使い方では、揃う）。
    - [x] 目次の警告の節の、ファイルの道を、Markdown のリンクにした（ユーザーの決定。2026-12-17。`specifications/toc.md` の 1.5）。`yarn test` は 616 件。見本の目次には、警告の節が無いので、変わらない。試作の写しで、前の形の目次のまま `check` が 0（知らせ 1 行）、`update` のあと `check --strict` が 0、を確かめた。
    - 主語の件（アクターで始まり、フロントを通らない流れが、`フロントエンドは…` の goals に着く定義）: **今のまま。誤りにも、警告にもしない**（ユーザーの決定。2026-12-17。goals の主語は、定義の書き方の話で、道具は縛らない）。
  - [x] **直した（重なり。2026-12-17。SPEC 6.3 節、`specifications/layout.md` の 2.4、decisions/006 の追記）**: `yarn test` は 611 件。見本の図は、変わらない。試作の写しで、前の図から `update` を流すと、2 つの図で間があき（知らせが出る）、`check --strict` が 0、もう 1 度流しても書き換えないのを確かめ、図を目で見た。`update` が、重なりの残る図を書かないことは、本物の入力で作れず、差し替えの試験だけ。 引き継ぐときは、置き直すときの「間をあける」直し（`widen`）を飛ばしていた。ユーザーの決定で、引き継ぐときも、間をあける（今ある記号も、まとめてずれる）。`update` は、重なりが残る図を書かずに 1。`check` の直し方の文も直す。元の知らせ: 試作が、設定の `source` に画面のフォルダを足して `update` を流すと（バウンダリが増えた）、`listAccounts` と `listConversations` の図で、`重なる（1）: actor:ユーザ と label:actor:ユーザ->boundary:…` が出て、`check --strict` が 1 になった（2026-12-17。試作の `9a89112`、この道具の `9582394`。試作の `docs/handoff/to-robustive-harness-ts.md` の 7 節）。`update` を 2 回流しても直らず、`robustive label … 0.7` も断られ、`update --relayout` で直った。位置を引き継ぐ作り直しで、増えた記号の置き方が、線の文字と記号の重なりを残している。誤りの文の「直し方: robustive update を、同じ引数で流す」も、この場合に当たらない。
  - 点 2（歩数の上限と時計）は、試作が、試験で使うかを見てから。点 5 は、困らない、とのこと。
- [x] T-8.6 通しの確かめ（要求 → Scenes → 雛形 → 図 → 実装 → `check`）
  - [x] TypeScript／TypeScript（2026-12-15。prototype-boilerplate の写しで。写しは作業用のフォルダ。元のリポジトリは触っていない）: 仮のユースケースの Scenes を書く → 登録の 5 か所に足す → `scaffold`（5 つのファイル）→ 整形 → 型の検査と lint が通る → `check` が印を 5 つ言い、`--strict` は 1 → return と入口を書き入れる → 型の検査と lint が通る → `visualize` で図（基本コース、代替コース、2 つの goals の線が出る。画面が無いので、操作は「呼び出し箇所なし」の赤）→ `check` は 0 で、残りの印（フロントの `mutation` の 2 つ）を言う。
  - [x] TypeScript／Java（2026-12-16）: 見本（`examples/app-java/`）で、定義 → `scaffold`（中立の形と Java）→ Java に return を書き入れる → 図（TypeScript の線と Java の線の足し合わせ）→ `check`（0。印 6 つを言う）→ Java のコンパイル（JDK 25。robustive-java のソースと合わせて、誤り 0）→ 試験（JUnit。6 件が通る。入口から流す形と、シーンから流す形）。骨組みのまま（書き入れる前）のコンパイルも通る。

## T-10 `init`（robustive 駆動開発を始める命令。SPEC の 8.10 節。ユーザーの案と決定、2026-12-23）

- [x] T-10.0 決めること（ユーザーに訊いた）: 持ち主（スキルは道具、`CLAUDE.md` は印の節）、依存（`package.json` に書き、命令を言う。`tsconfig.json` は無ければ作る）、置くコード（土台まで。見本は `--example`、端末では訊く）、バックエンド（端末では訊く。引数も）、スキルの分け方（1 つと、手順ごとのファイル）、Robustive-ts の書き方（定義のための規約 `rules/definitions.md` を足す）。SPEC 8.10 節と `specifications/init.md` に書いた
- [x] T-10.1 段 1: `init` の骨（`package.json`、`tsconfig.json`、設定のファイル、フォルダ、`CLAUDE.md` の節、規約の写し、訊く所、言う文）。済（サブエージェント。`src/core/init.ts`、`src/command.ts` の `runInit`。`rules sync` が節を作り直し、`rules check` と `check` が節の古さを見る。メインが確かめた: 試験 862 件、lint、型の検査、もうある `CLAUDE.md`（改行で終わらない）と yarn の形で流して、印の外が変わらないこと、2 度めが全部 `[exists]`）
  - [ ] 残り: `init` の直後（ユースケースが 0 個）の `check` が 2 で止まる（`usecases … has no files with definitions`。今の決まり）。0 個のときの扱いを、段 3 で決める
- [x] T-10.1a 段 3 の下調べのあとの決定（ユーザー。2026-12-24）: 雛形の読み込みは相対の道（既定。別名は `code.imports: "alias"`）、土台は流せる所まで、vitest を用意する、アクターは `nobody` と `authenticatedUser`、`architecture: "client-server"`、`endpoints` を土台に入れる、`unauthorized` の表は pb の形、言語（`--lang ja|en`。設定の `language`。新しく書くものは全部 2 つの言葉で。今ある 2 つの規約は日本語のまま）。SPEC 8.10 節、8.6 節、`specifications/init.md` に書いた
- [x] T-10.2 段 2: `scaffold` の読み込みを相対の道に（`code.imports`。`src/core/importPath.ts`）、`unauthorized` の注釈を pb の形に、ユースケースが 0 個のときの `check`（`[INFO]` で 0）、言語（`--lang`、設定の `language`、`CLAUDE.md` の節の英語の版）、vitest と `scripts.test`。済（サブエージェント。メインが確かめた: 試験 877 件、lint、型の検査、見本の差分は設定の 3 ファイルだけ、3 つの見本の `check` が 0、空のフォルダで `init --lang en` → `check` が 0）
  - [ ] 残り: 別名の根が固定（`R` と指示の型の読み込みは、`src/domain/usecases` から数える。設定の `usecases` を変えたプロダクトでは合わない）。段 3 で、設定の `usecases` から数えるように直す。README の「`check` も、定義が無ければ 2」の古い文（段 5 で README を書くときに直す）
- [x] T-10.3 段 3: 土台のファイル（`src/core/initBase/`。日本語と英語の注釈。TypeScript は 15 ファイル、Java は 11）、TypeScript の雛形の `endpoints`（候補に、入口の型とガワ）、見本のユースケース（`notes.addNote`。埋めた behavior・choreography・試験まで）、`R` と指示の型の読み込みを設定の `usecases` から数える、見本 `examples/app-java` の入口をコースで分けた形に。済（サブエージェント。`devDependencies` に `@robustive/robustive-ts` を足し、`test/initBase.test.ts` で本物に当てる。メインが確かめた: 試験 893 件、lint、型の検査、見本の図と Java の生成物の差分 0、3 つの見本の `check` が 0、通しで試したフォルダ（英語。`/private/tmp/claude-501/s/476261596076/scratchpad/e2e/s3-en`）で `tsc` 0・vitest 4 件・`check` 0、見本の図の中身（`show`）。サブエージェントの報告で、メインは流していないもの: 日本語の通し、Java の形、口の応答の試験の中身、見本の Java の試験 12 件）
  - [ ] 残り: `scripts.test` を `vitest run --passWithNoTests` に（見本を置かない `init` の直後に、試験が無くて 1 になる。段 4 で直す）。雛形の注釈と、登録の表の頭の 1 行は、英語のプロダクトでも日本語のまま。Java で `init` のあとに足りないもの（Gradle の設定、robustive-java への依存、HTTP の入口）。SPEC 8.7 節と `scaffold-java.md` の「入口がまだ無いのは、雛形を流した直後のふつうの状態」の文（今は、アクターが主語のユースケースと、候補の無いユースケースだけ）。画面が無い間、`check` が「Views が無い」と言い続ける
- [x] T-10.4 段 4: 定義のための規約（`rules/definitions.md` 32 KB と `definitions.en.md` 28 KB。決まり 10 個。例は、見本と同じ題材で、本物の Robustive-ts に当ててコンパイル）と、スキル（`skills/robustive/{ja,en}/`。`SKILL.md` と、手順 4 つ）。`rules sync` が写し、`rules check` と `check` が古さを見る。`scripts.test` は `vitest run --passWithNoTests`。済（サブエージェント。メインが確かめた: 試験 930 件、lint、型の検査、見本の差分 0、3 つの見本の `check` が 0、規約の見出しと、スキルの手順（ユースケースを足す）を読んだ。規約の全文と、ほかの 3 つの手順は、読んでいない）
  - 手順の順は、SPEC 1.5 節に従う（定義 → `visualize`（人が図を確かめる）→ `scaffold` → … → `update` → `check`）
  - [ ] 残り: 定義のファイルを触ると、実装の規約（`src/**/*.ts` に当たる）も読まれる（SPEC 8.10 節の「定義を触る時は、定義の規約だけ」と合わない）。`init` が書く `rules.paths.typescript` を、どう絞るか。今ある `typescript.md` の決まり 10・11・13 と、定義の規約の決まり 4・3・5 が重なる（T-10.6 で整理）。pb の例外（画面が無く、バックエンドで終わる流れの goals の主語）は、SPEC に無いので、規約に書いていない
  - 影響: 設定に `rules` があるプロダクト（prototype-boilerplate）は、手元の `dist` が新しいので、`rules sync` を流すまで `check` が 1 になる（定義の規約とスキルの写しが無いため）
- [x] T-10.5 段 5: 通しで確かめた（サブエージェント。道具は `yarn pack` の tarball。置き場 `/private/tmp/claude-501/s/476261596076/scratchpad/stage5/case1`〜`case5`）。5 つの場合が、どれも終わりまで通った: `npm init` だけ（日本語・見本あり）、`npm init` だけ（英語・見本なし。スキルの手順と規約だけで `todos.addTodo` を足した）、Vite の vue-ts（画面から `trigger` で始め、「呼び出し箇所なし」が消える所まで）、Vite の react-ts（TypeScript 7.1）、Java（JDK 25 と robustive-java 0.1.0 で `javac` と試験）。道具のコードの不具合は、見つからなかった。手順の抜け 5 つを、スキル（`add-usecase.md`。日本語と英語）に足した（フロントの choreography に `createHandOverToBackend` を渡す、依存を足したあと型の検査をもう一度、`unauthorized` の注釈と `mutation`、試験のアクターと依存、`trigger` の出どころ）。README（英語と日本語）を、`init` から始める形に書き直した。メインが確かめた: 試験 931 件、lint、型の検査、`case3`（vue）で `npm run build`・試験 4 件・`check` 0、`case2`（手順だけで足した英語のユースケース）で `tsc`・試験 4 件・`check` 0。README の全文と、`case1`・`case4`・`case5` は、メインは流していない
  - [x] 決まった（ユーザー。2026-12-24）: 定義の規約を `src/domain` の規約に広げ（証拠の型、`@entity`、画面の一覧）、実装の規約は `src/implementation` と画面に絞る。設定の `language` を、`scaffold` の出すものの注釈（TypeScript も Java も）にも及ぼす。フロントからバックエンドへ渡す口を、雛形に出す。Java のときのスキルの手順は、今回は作らない（スキルの頭で断る）。メインの案: 定義が 0 個のときの `visualize`／`update` は `[INFO]` で 0、断られる道筋の試験の置き物は、流せる人の名前を言う。SPEC 8.10 節、8.6 節、`init.md` に書いた
- [x] T-10.7 段 6（コードの側）: 済（サブエージェント。メインが確かめた: 試験 937 件、lint、型の検査、見本の差分は `examples/app-java` の置き物 3 つだけ、3 つの見本の `check` が 0、英語の通しのフォルダで、何も埋めない雛形の `tsc` が 0・`check` が 0・`src` に日本語の文字が無い。Java の試験 12 件と、日本語の通しは、サブエージェントの報告）。渡す口を雛形に（入口があり、フロントが関わるユースケース）、言語を `scaffold` の出すものに（`src/core/scaffoldWords.ts`、`contract/javaWords.ts`）、定義が 0 個のときの `visualize`／`update`／`scaffold` は `[INFO]` で 0、断られる道筋のアクターの置き物
  - [ ] 決めること: **prototype-boilerplate と、渡す口の形が違う**（先方の `HandOverToBackend` は引数が 3 つ `(actor, entry, scenario)`、choreography の context に `backend` が無い（`platform.backend`））。`imports: "alias"` の先方で、入口のある新しいユースケースを `scaffold` すると、フロントの choreography が型の検査で止まる。先方は npm の 0.1.0 なので、次の版に上げるまで、影響は無い
  - [ ] 残り: 英語の Java でも、型の名前 `入口の値_<シーン>` は日本語のまま（手書きの振る舞いが読み込む名前なので、言葉で変えると、途中で言葉を変えたプロダクトが壊れる）。英語の Java の題が少し不自然。日本語の断りの置き物の文が長い
- [x] T-10.9 プロダクトの規約と照らす（ユーザーの依頼。2026-12-24）: prototype-boilerplate と Inspector のセッションに訊き、こちらでも照らした（先方の 186 項目）。どのプロダクトにも当てはまるのに、こちらに無いものが、およそ 30。決まった（ユーザー）: 4 つのかたまりを全部足す、証拠を作る所は 2 つの形、入口の関数はアクターも受ける（渡す口は、今のまま）。SPEC 8.6 節、8.10 節に書いた
  - [x] 土台の口の穴を直した（サブエージェント。メインが確かめた: 試験 943 件、lint、型の検査、口の差分を読んだ）: 来た値の `meta`・`__proto__`・`constructor`・`prototype` が入口に届いていた、値が `null` だと応答にならなかった、フロントの口でも同じ鍵がゴールに残っていた。`DROPPED_KEYS` と `withoutDroppedKeys`、`goals` は口でも 404、物でない値は 400。本物の Robustive-ts に当てる試験 7 つ
  - [ ] 残り: 要求の `id` が文字でないとき（今は捨てる）と、長さの上限。HTTP の届け方（405、413、415）は、土台の外
- [x] T-10.11 段 9（先方の 2 度めの返事を受けて）: 済（サブエージェント。メインが確かめた: 試験 947 件、lint、型の検査、見本の差分 0、3 つの見本の `check` が 0、英語の通しのフォルダで `tsc`・見本の試験 4 件・`check`・`rules check` が 0、見本の本体が `entrypointsOf` で絞っていること、足したユースケースの雛形の注釈。規約の直した文は、サブエージェントの報告の要点だけで、本文は読んでいない）。土台に `entrypointsOf`・`entryRefusalOf`・`actorRefusalOf`。見本の記録のシーンが、絞ってから、アクターの名義（`authorId`）で記録する。証拠を作る関数は、絞った型を受け、`null` を返さない形だけに。先方の指摘 7 つの文の直し。`rules.paths.definitions` に `src/dependencies/**/*.ts`。README に「0.1.0 から上げるとき」の節（メイン）
- [x] T-10.12 0.2.0 を npm に出した（2026-12-24。ユーザーの承認。`latest` は `0.2.0`、Release `v0.2.0`）。1 度めの流れは、試験で落ちた（`test/initBase.test.ts` の 4 件。子のプロセスの vitest に `FORCE_COLOR` が渡り、出力に色の符号が入って、文の比べに合わなかった。手元では色が付かない）。子の環境で色を切り（サブエージェント。メインが、CI と同じ変数を付けて 947 件を流した）、タグを付け直した。2 度めは、`test/examples.test.ts` の 1 件が時間切れ（上限 20 秒に 26 秒。1 度めの CI では 2.4 秒、手元でも数秒）。流し直して通った。メインが、空のフォルダに npm から入れ、`init --example` → 入れる → 試験 4 件 → `check` 0 を確かめた。`docs/init.md`（`init` がやることの一覧）と、今あるプロダクトへの申し送り（`docs/handoff/adopt-rules-0.2.0.md`）を足した
  - [ ] 残り: CI のどこから `FORCE_COLOR` が入るかは、分かっていない。`test/examples.test.ts` の時間切れが、また起きるなら、上限を見直す
  - [ ] 残り: 雛形の、絞り方の注釈は、バックエンドが Java の behavior にも出る（本体は Java に書くので、場違い）。先方の `entrypointAt`（委譲が入口を呼ぶ直前の確かめ）は、足していない
  - 先方の見立て: prototype-boilerplate の規約は 306 行のうち 60〜70 行、Inspector は 95 行のうち半分ほどが消せる。どちらも、ファイルは残る（先方だけの仕組みの決まり）。先方のファイルを変えるのは、ユーザーの指示で、先方のセッションが行う
  - [ ] 未決（前から）: 証拠の型への `as` を、型のファイルと `*.attester.ts` の外で見つけたら、`check` が落とすか（先方から、どうなったかを訊かれている）
- [x] T-10.13 prototype-boilerplate が 0.2.0 を取り入れたフィードバック（`~/Documents/sync/handoff/2026-12-24 feedback-0.2.0-from-prototype-boilerplate.md`。6 点。どれも、コードと規約に当てて、事実と確かめた）
  - [x] 6: 申し送りの「設定が `imports: "alias"`」は、私の誤り（別名のプロダクトが**足す**もの）。申し送りを直した（`cc5009c`）
  - [x] 1: `CLAUDE.md` の節の表に、無いファイルを出さない。口の置き場を、設定（`code.backendApi`、`code.actorResolver`）で書ける（ユーザーの決定。SPEC 8.10 節に書いた。済。`5390b40`。メインが、差分を読み、試験 950 件・lint・型の検査・3 つの見本の `check`・空のフォルダの通しを流した）
  - [x] 2: 節の命令は、道具の命令の形のまま（ユーザーの決定。自分のスクリプトを持つのは prototype-boilerplate と robustive-java-poc だけ。`init` は、道具を呼ぶスクリプトを作らない。対応は、プロダクトの手書きの規約に）
  - [x] 4: 雛形の `createHandOverToBackend(context.backend)` は、固定のまま（ユーザーの決定）。スキルに、土台の形が違えば直す、と 1 行足す（サブエージェント）
  - [x] 5: 実装の規約の言葉の表に、Usecase、Scene、Scenario を足す（サブエージェント）
  - [x] 3: バックエンドの中で動くアクター（prototype-boilerplate の `chatMaster`）が主語の入口。調べた（サブエージェント。読むだけ）: 図と `check` は今のままで正しい。`scaffold` は入口を出さず、次のシーンの注釈が `frontend.handOverToBackend(…)` と出る。「画面の無い」では見分けられない（フロントで動く `サービスは…` がある）。**ユーザーの決定: 設定の欄は足さず、今のまま（手で足す）。規約の決まり 9 に、その形を書く**（済。サブエージェント。日本語と英語、実装の規約の 3 行、README の 2 つ。例は、型の検査に掛けない抜き書き。メインが、日本語の差分を読み、試験 950 件・lint・型の検査を流した。英語の文は読んでいない）
    - [ ] あとで（要ると分かったら）: 設定で言い（案は `subjects.backendActors: ["chatMaster"]`）、`scaffold` が入口の型・ガワと、`scenario.just` の注釈を出す。一緒に直す所: `nextSceneComment`、試験の骨組みの `refusalOf`、`init` の土台の試験の支え（バックエンドから流す道）、alternatives の入口から始まる道筋
    - [ ] 今ある穴: 雛形の `unauthorized` の注釈は、`authorizations` に並ぶシーンを全部載せるが、`init` の土台の `UnauthorizedGoals` の鍵は、`authenticatedUser` が始められるシーンだけ。ほかの種別だけのシーン（`サービスは…`、`ChatMasterは…`）の行は、注釈を外すと、型の検査で止まる見立て（コンパイルでは確かめていない）。見本 `examples/app` は種別が違う（`member` など）ので、絞り方は、土台ごとに違う。決めていない
- [x] T-10.10 段 8: 済（サブエージェント。メインが確かめた: 試験 946 件、lint、型の検査、見本の差分は `examples/app-java` の 3 つ（入口の型）だけ、3 つの見本の `check` が 0、英語の通しのフォルダで `tsc`・試験 4 件・`check` が 0、実装の規約の決まり 15 を読んだ。決まり 16〜18、ドメインの 14・15、英語の版、スキルの直しは、読んでいない。Java の試験 12 件と、日本語の通しは、サブエージェントの報告）
  - 入口の関数が `(raw, actor)` を受ける（`actor` は、Robustive-ts の `EntriesOf`・`AuthorizedKinds` で、宣言から絞る。`WithEndpoints<B, Z, E, T>` の 4 つめが `typeof XxxScenario.authorizations`）。雛形の入口のガワは、引数なしの `async () =>`（使わない引数が eslint の既定に掛かるため。注釈で `(raw, actor)` を言う）
  - 規約: 実装に 15（名義と、通す・断る）、16（外から来た値）、17（委譲と、側の境）、18（言葉と落とし穴）。ドメインに 14（DB の事実から作る証拠は `*.attester.ts`）、15（名義を値に載せない）。ドメインの 9・11 と、実装の 14 を、書き直した。大きさ: 実装 81 KB、ドメイン 46 KB／42 KB
  - スキル: 作り直すきっかけ、PR どうしがぶつかったとき、赤を増やした理由、PR への貼り方、エディタで位置を直してよい
  - 先方と変えて書いた所: 401 の本文（土台は、表にゴールがあれば、そのゴール）、`{ ...inner, complete }` で落ちるもの（土台では、宣言の確かめは残る。落ちるのは、入口の絞りと断りの行き先）
  - 書かなかった: 入口が断った 401 をフロントで受ける形（先方だけの名前 `isRefusedWith`）、証拠を 1 度だけ取って使い回す、EventBus
  - [ ] 残り: `src/dependencies`（リポジトリの実装）を触るとき、どちらの規約の `paths` にも当たらない（`init` の土台に、このフォルダは無い）。雛形の折り返しの判定が、文字の数（Prettier は、日本語を 2 桁に数える）。先方の 2 つのセッションに、足した結果を返して、もう 1 度見てもらう
- [x] T-10.8 段 7（文の側）: 済（サブエージェント。メインが確かめた: 試験 943 件、lint、型の検査、見本の差分 0、3 つの見本の `check` が 0、足した 3 つの決まり（日本語）を読んだ。英語の版と、スキルの直しは、読んでいない）。定義の規約を `src/domain` の規約に広げた（決まり 11 証拠の型、12 `@entity`、13 画面の一覧 `Boundaries`。38 KB／34 KB）。`init` の書く `rules.paths.typescript` を、実装と画面に絞った。`CLAUDE.md` の節に、画面の側の `.ts` の案内。スキルの頭に、TypeScript の形だけ、の断り。手順を段 6 の雛形に合わせた
  - [ ] 残り（気づき）: 見本 `examples/app`・`app-en` は `Boundaries` を `src/frontend/boundaries.ts` に置いている（規約は `src/domain`）。`typescript.md` の決まり 8 の例は `Views` を `src/screens/views.ts` に置いていて、`init` の `paths` に当たらない。prototype-boilerplate の `Views` の形は、規約の例と違う（読み手は、どちらも読む）。T-10.6 で、規約を整理するときに直す
  - [ ] 残り: ほかのセッションへの知らせは、出さない（ユーザー。2026-12-24。先方は npm の版を見ている）。npm に出す前に、README に「0.1.0 から上げるとき」の節を足す。`init` を含む版を npm に出す（版は、ユーザーに訊く）。画面が無い間、毎回 `Views` の警告が出る。`init` が `scripts` の鍵を名前の順に並べ直す（Vite の `dev`・`build`・`preview` の順が変わる）
- [ ] T-10.6 あとで: 今ある 2 つの規約（`rules/typescript.md`、`rules/java.md`）の英語の版
- 下調べで気づいた、道具の側の点（まだ決めていない）: 振る舞いの試験の骨組みのアクターの置き物は、断られる道筋でも「始められる初めの 1 人」になる（その道筋は、始められない人で流さないと通らない）。`unauthorized` の注釈が、ふつうのゴールも候補に並べる。Java の中立の形の読み手は、`tsconfig.json` の参照の先をたどらない（Vite の形の `tsconfig.json` で、型が読めない恐れ）
- [x] T-10.14 0.2.1 を npm に出した（2026-12-25。ユーザーの承認。PR #1 のマージのあと、`main` で版を上げ、タグ `v0.2.1`。公開の流れは 1 度で通った。`latest` は `0.2.1`。メインは、`main` で試験 950 件・lint・型の検査を流した。npm から入れての確かめは、していない）

## T-11 プロジェクトを分けた形（SPEC の 8.11 節。ユーザーの依頼、2026-12-24）

フロント（TypeScript。BFF も）と、バックエンド（Java）が、別々の独立したプロジェクトの形。枝は `split-projects`（PR #2。PR #1 は `main` にマージ済み。マージは、ユーザーが確認してから）。

- [x] T-11.0 検証（サブエージェント 2 つ。スクラッチ `…/scratchpad/split/` と `…/scratchpad/split-bff/`）: 見本 `examples/app-java` と、robustive-java-poc を 2 つに分けて流した。今の道具で、`scaffold`・`check` は動き、生成物は 1 バイトも違わない（メインも、`check`・`scaffold`・生成物の比べを流した）。BFF は「フロントエンド」の一部。足りないもの: 規約・節・スキルを分けて置けない、相手が無いと `scaffold` が外に偽のバックエンドを作る、Java の側に入口が無い、生成物に設定の道が入る、`init` が隣を指せない
- [x] T-11.1 決めること（ユーザー）: 親に設定を置き、親も git。`usecase-contract` に中立の形と図。設定は `projects: { frontend, backend, contract }`。今回は、並んでいる前提の分（片方だけで閉じる形は、次の段）。エージェントは 3 つ（コーディネーター、フロント、バックエンド）。定義はコーディネーター。書き換える命令はコーディネーターだけ、`check` はだれでも。規約・節・スキルは、役目ごとに分けて配る。`init` まで作る
- [x] T-11.2 段 1: 設定の `projects`（フロントは、まだ 1 つ）、既定の道、生成物の中の道、根が無いとき、子のフォルダからの `check`（`specifications/projects.md`。サブエージェント。途中で、定義の置き場を `usecase-contract` に変えた）。メインが確かめた: 試験 974 件（新しい 24 件）、lint、型の検査、3 つの見本の `check` が 0、分けた見本（`…/scratchpad/projects/example/parent`）で `check` 0・`scaffold` の 2 度めが `[gen] 0`・子のフォルダからの `check` 0・中立の形にフォルダの名前が入らない・根を消すと 1 で止まる。サブエージェントの報告だけのもの: poc を親の形に分けた通し（`check --strict` 0、分ける前との違いは Java の頭の 1 行だけ、`tsc`、試験 370 件）、Java の試験、フォルダの名前を変えた比べ
  - [ ] 決めること（メインの案）: `environments` があるとき、`source` の既定（`<f>/src`）を足さない（足すと、ほかの組の `Views` が先に見つかり、図の名前が変わる。poc では `source: []` と書いて合わせた）
  - [ ] 見つかったこと: 定義が `@robustive/robustive-ts` を読むので、`usecase-contract` から上へ `node_modules` が辿れないと、型が解けない（親に `node_modules` を置いて通した）。段 3 の `init` で、どこに依存を入れるかを決める
- [x] T-11.2a 段 1b: 入口の型を、定義の隣のファイル（`<ユースケース>.endpoints.ts`）に置く（`projects` を書いた形だけ。`specifications/projects.md` の 7 節。サブエージェント）。メインが確かめた: 試験 985 件（新しい 11 件）、lint、型の検査、3 つの見本の `check` が 0 で見本に差分なし、分けた見本（`…/scratchpad/projects-1b/example/parent`）で `check` 0・`scaffold` の 2 度めが `[gen] 0`・新しいユースケースの入口の型のファイルと behavior の読み込み・中立の形の `definedAt.file`。サブエージェントの報告だけのもの: poc の 16 の入口の型を移した通し（`check --strict` 0、`tsc -b`、試験 370 件、違いは `file` の行と Java の頭の行だけ）、behavior を退けても中立の形と Java が同じ、Java の試験
  - [ ] 残り（メインの案。段 2 で、規約と一緒に直す）: `Endpoint Not Defined` の知らせの「and WithEndpoints in the return type…」を、分けた形では外すか。Java の骨組みの注釈「write the endpoint type in the behavior…」（`src/core/contract/javaWords.ts`）。どのユースケースにも当たらない `.endpoints.ts` の検査。`scaffold-java.md` 4.2 の「TypeScript の雛形は、入口を出さない」は、今の動き（バックエンドが主語の入口の候補は出す）と合っていない
  - [ ] 分ける手順書の材料（poc で引っかかった所）: choreography と試験が、behavior から入口の型を読み込んでいる（読み込みを書き換える）。鍵の取り出しの行を、型とガワで共有している。`Endpoints` と `EntryNames` を約束の根へ。見本の定義は `@lib/robustive`（フロントの `src/lib`）を読むので、`src/lib` も約束の根へ移す
- [x] T-11.2b 段 1c: フロントのプロジェクトが 2 つ以上（`projects.frontend` が、根 → 種別の並びの物。`specifications/projects.md` の 8 節）。同じユースケース（サインインなど）を両方が始めることがあり、図は同じ形、アクターの種別と振る舞いは、フロントごとに別。どのフロントが始めるかは、定義の `static authorizations` の種別で決まる（ユーザーの決定）。サブエージェントが作り、メインが確かめた: 試験 1001 件（新しい 16 件）、lint、型の検査、3 つの見本の `check` が 0 で見本に差分なし、2 つのフロントに分けた見本（`…/scratchpad/projects-1c/example/parent-2front`。会員のフロントと司書のフロント）で `check` 0（フロントごとの見出しと、バックエンドの見出し）・`scaffold` の 2 度めが `[gen] 0`・子のフォルダからの `check` 0・図のフォルダ（フロントごとと、`backend/`）・behavior の振り分け・中立の形がフロントが 1 つの形と同じ。図は、絵で見た（同じユースケースの図が、アクターの名前だけ違う）。サブエージェントの報告だけのもの: 2 つのフロントの `tsc`、Java の試験、入口の型の食い違い、根が無いとき
  - [ ] 仕様に無く、仮に作った所（ユーザーに確かめてから、`projects.md` に書く）: バックエンドの流れの見出し `# backend: <名前>`（`--env backend` でも選べる）。ユースケースが 1 つも無いフロントは、見出しも目次も出さない。`authorizations` を読めない定義は、バックエンドのフォルダに出る。雛形の中身は、種別で絞らない（2 つのフロントで同じ）。`scaffold` の出力は、フロントごとの見出し無しで、1 つの木。種別の誤りの文、根が無いときの文、`--env` の誤りの文
  - [ ] 残り: `Views` が無い、などの警告が、フロントの流れごとに繰り返して出る。フロントが 2 つ以上での、`code.imports: "relative"` と `language: "en"` の通し。規約の写し・節・スキルの置き場は、まだ初めのフロント（段 2 で直す）
- [x] T-11.3 段 2: 規約・`CLAUDE.md` の節・スキルを、役目ごとに配る（`specifications/projects.md` の 9 節）。`check --project <名前>`（10 節。渡し方の決定: それぞれの側が `check` で知る。ユーザー、2026-12-25）。段 1 の残り 2 つ（11 節）。サブエージェントが作り、メインが確かめた: 試験 1039 件（新しい 38 件）、lint、型の検査、3 つの見本の `check` が 0 で見本に差分なし、2 つのフロントの見本（`…/scratchpad/projects-2/ex2`）で `rules sync` の 2 度めが書き換えなし・`check` 0・`check --project backend`（親から）と `--project staff-frontend`（子から）。3 つの節の全文と、日本語のスキル（コーディネーターの頭と足す手順、フロントとバックエンドの埋める手順）を読んだ。サブエージェントの報告だけのもの: 英語の節とスキル、古い写しの名指し、`[pending]` を埋めると消える、図の違いのときの終わりの 1 行、poc の通し、子から流す形（npm と pnpm は本物の道具で、yarn は偽の道具で）
  - [ ] 決めること: バックエンドが Java のとき、TypeScript の behavior の雛形の、バックエンドのシーンと入口のガワにも「まだ書いていない」の印が付き、フロントの `[pending]` に出る。今は、フロントのスキルの手順 5 に「Java で動くことを言う `throw` に置き換える」と書いた（見本の `onBackend` の形。道具の文書には無い）。雛形が、初めからその形で出すほうが筋（T-11.6 の「Java のときの雛形が poc の書き方と合わない」と同じ根）
  - [ ] 決めること: `check --project <バックエンド>` は、Java が原因の「次のシーンの食い違い」も出さず、終わりの 1 行だけになる。バックエンドが直すものなので、出すものに足すか
  - [ ] 仮に決めた所: 親に残った前の形の写しは、道具の写しの注釈のあるファイルだけを `[WARN]` で言う（手で書いた `robustive-ts.md` は言わない）。`projects` を書いた形の `[pending]` の道は、流したフォルダから見たいちばん短い道。節の作り（`src/core/projectSections.ts`）
  - [~] 読まれ方の確かめ（2026-12-25。`claude -p` で、`…/scratchpad/load/parent` の親・フロント・バックエンド。それぞれ別の git）。分かったこと: スキルは、開いた所のものだけが見える（親は `robustive`、フロントは `robustive-frontend`、バックエンドは `robustive-backend`。子から、親のスキルは見えない）。親で開いて子のファイルを読んでも、子のスキルは足されなかった。分からなかったこと: `CLAUDE.md` と規約。この確かめ方（対話でない流し方、信頼していないフォルダ）では、合言葉だけの `CLAUDE.md` も読まれなかったので、節と規約の読まれ方は、何も言えない。人が、対話で開いて確かめる必要がある
  - [ ] 確かめていない: yarn の PnP。`projects` を書いた設定での `init`（今は親に写してしまう。段 3）
- [x] T-11.3a ドメインの規約の写しを、約束の根でなく、親の `.claude/rules/` に置く（ユーザーの決定。2026-12-25。`paths:` は `<約束の根>/src/domain/**/*.ts`。`specifications/projects.md` の 9.1 節）
- [x] T-11.3b 分けた形の behavior の雛形は、Java で動くシーンと入口のガワを `RunsInBackend:` で出す（ユーザーの決定。2026-12-25。`specifications/projects.md` の 12 節）
  - [ ] 仮に決めた所: 主語がアクターのシーンは、入口があるときだけ Java で動くシーン（中立の形と同じ分け方。`sceneSideOf`）。入口のガワは、注釈 1 行と印だけ。返す物の前の「アクターを絞る形」の注釈 2 行は、残した（Java で動くシーンを指す。要るか、あとで決める）
  - [ ] 残り（前から）: もうある behavior で、入口のあるバックエンドのシーンのガワを消しても、足りないガワとして言われない（入口の鍵を、同じシーンの鍵として数える）
- [x] T-11.4 段 3: 親で流す `init --projects`（ユーザーの決定。2026-12-25。仕様は `specifications/projects.md` の 13 節。T-11.3b が済んでから、実装を渡す）
  - [x] 依存の置き場: 親の `package.json` に 1 つ。Vite 8 で、開発サーバもビルドも通った（置き方 A。メインは `vite build` と型の検査を流した。開発サーバ、ワークスペース、写しが 2 つの形は、サブエージェントの報告）。README に、Vite を使うときの 1 行（フロントに足さない。足すなら dedupe）を足すかは、返事待ち
- [~] T-11.4a リポジトリを分けたときの観点（`specifications/projects.md` の 14 節。ユーザーと整理。2026-12-25）
  - [x] 約束のフォルダは、親のリポジトリの中（ユーザーの決定。不都合が出れば、別のリポジトリ）
  - [x] `init` の終わりの `[INFO]` と README・`docs/init.md` を、この形（親に約束を含む。フロントとバックエンドはサブモジュール）に直した。README に、始める手順、つまずき、依存の注意（Vite の dedupe）、またがる変更、CI の並び
  - [x] 親は、フロントとバックエンドを、git のサブモジュールで持つ（ユーザーの決定。2026-12-25。`rg` で試した: `.gitignore` で外すと親から見えない、サブモジュールなら見える。`clone --recurse-submodules` で並びがそろう）
  - [x] 観点 5・8・10・12 を、手元の bare リポジトリで通した（サブエージェント。メインは、新しい人の clone での `check --strict` と、フロントの CI の並びでの `vite build` を流した）。GitHub Actions そのものと、非公開のリポジトリのサブモジュールの取り出し（トークン）は、流していない
  - [ ] 確かめる: 観点 3（読まれ方。対話で。人が行う）
  - [ ] 残り: 種別を直したら `rules sync`（節が古くなる）を、README と `init` の `[INFO]` に書く。`scaffold` の終わりの `[INFO]` が、分けた形でも `contract/scenes.json` と言う（道は `usecase-contract/scenes.json`）。`init` が `.gitignore` を作らない（手で書く。README に書いた）。Gradle の設定の見本（最小の `settings.gradle`／`build.gradle`）を、道具が持つか
  - [x] 観点 9（デプロイ後の食い違い）: 道具は、見ない（ユーザーの決定。2026-12-25）。README の 2 つの版に、出す順（バックエンドを先に。定義は足すだけ。消すときは 2 度に分ける）を書いた
  - [~] 観点 4（e2e）: Java 版の `usecaseApi` を、`init` が置く（ユーザーの決定。2026-12-25。「robustive-java-poc のような、Spring Boot を使った Java 版の usecaseApi。できるだけ `usecaseApi.ts` と近い作りに」）
    - [x] 決まったこと: 置き場は `implementation`（アプリケーション層。Spring に依ってよい。TypeScript の `src/implementation/backend/` とそろえる。別のモジュールにしない）。URL は `POST /api/domain/<d>/usecase/<u>/course/<c>/scene/<s>`（本文は値と `meta.id`）。値の形の 400 と、種別の断りの 401／403 を、TypeScript にそろえる（`InvalidEntryValues`、`EntryRefused` に当たる例外を置く。`rules/java.md` も直す）。Gradle の設定も置く（「作らない」を変える）
    - [x] スクラッチで試作して、通した（`scratchpad/java-api/`。サブエージェント。分けた形、0 個、1 つのフォルダの形。`gradle build` と試験 12 件、実サーバでの 1 往復、フロントの `fetch` の届け口からの 1 往復。メインは、分けた形の `gradle build` を流し直し、`UsecaseApi.java` を読んだ）
    - [x] 決まったこと（2 つめ）: 生成の `ActorKind` に、設定の `subjects.actors` の表の鍵も入れ、`init` がアクターのクラス（`AppActor`）を置く。`init` が、0 個の形の生成物も作る（`init` の直後からビルドが通り、`check` が 0）。振る舞いは、Spring に依らない
    - [x] 仕様を書いた（SPEC 8.7 節・8.10 節・8.11 節、新しい `specifications/java-usecase-api.md`、`scaffold-java.md`、`init.md`、`projects.md`）
    - [~] 実装（サブエージェント）: `actors.kinds`、`init` の Java の土台と 0 個の生成物、`rules/java.md`、README の 2 つの版、`docs/init.md`
    - [ ] そろえられない所（仕様に書いた）: だれでもない人が形の悪い値を送ると、TypeScript は 401、Java は 400（robustive-java が、入口を権限より先に呼ぶ）
    - [ ] 決める: フロントに `fetch` の届け口を置くか。`rules/java.md` の層の表の `presentation` の行
  - [ ] 決める: 観点 8（またがる変更の出し方）、10（`check` の CI）、12（立ち上げの手順）を、道具がどこまで持つか（手順書か、`init` か）
  - [ ] 決めること: `init` の直後の `check` は 1（中立の形と Java の生成物が無い。`scaffold` のあと 0。1 つのフォルダの Java の形と同じ）。`init` が作るか、定義が 0 のとき見ないか
  - [ ] 決めること: フロントが 2 つ以上の種別の仮置き（どのフロントにも全部）は、`nobody` の並ばない定義を置くと `scaffold` と `check` が 1。`init` が種別を訊くか
  - [ ] 決めること: 親の `scripts.test` を足さない（`npm test` は `npm init` の置き物のまま）
  - [ ] 残り: `--example` を `--projects` と一緒に
  - [ ] メインの案のまま書いた所（ユーザーに伝える）: 依存は親に 1 つだけ、フロントが 2 つ以上のときの種別の仮置き、`--example` は一緒に書けない（あとで）、`--backend-dir`／`--contract`／`--frontend` の引数の名前
- [ ] T-11.5 あとで（次の段）: 片方だけで閉じる形。バックエンドの側で、中立の形だけから、生成物を作り直す・古さを見る入口。中立の形に、定義の要約。フロントだけのときの `check`（Java にしか線の無いシーンの扱い）
- [ ] T-11.6 検証で見つかった、分けたことと関係ないもの: バックエンドが Java のときの TypeScript の雛形が、poc の書き方と合わない（`notImplemented`、`context.backend`、`endpoints` の中身。足したユースケースで、型の検査が 3 種類の誤り）。ユースケースを足すと、Java の `ActorKind` の並びが変わり、関係の無い生成物が書き換わる。Java の振る舞いのフォルダが無いことを、警告しない（`src/read/java.ts`）。`node_modules` の下の定義からは、中立の形を作れない
- [ ] T-11.7 道具の外（プロダクトが決める。文書で案内する）: 手で 2 つの側を合わせている HTTP の約束（道、GET か POST か、401／403／404、リアルタイムの形。poc で 10 か所ほど）。両方から要るファイル（`app.identity.json` など）の置き場。境をまたぐ確かめ（e2e）の持ち主。1 度の `scaffold` が 3 つの git に差分を作る（PR の順）

## T-7 書き方の決まりの正を、robustive-harness-ts に置く（robustive-java-poc の申し送り）

元: robustive-java-poc の `docs/handoff/robustive-d-rules.md`（段 1 から段 7。どれも案）。ユーザーの決定: 全部の段を段取りに入れ、段 1 から着手。段 2 からは、その段に入るときに確かめてから、SPEC に書く。

- [x] T-7.1 段 1: 読めなかった、シーンを作る式を言う（SPEC の 4.8 節。警告。`@from` があっても言う）
  - [x] 検査を入れた（`generate` と `check` の終わりに一覧。落とさない）
  - [x] Inspector（main の写し）と `prototype-boilerplate` で流した: Inspector 2、`prototype-boilerplate` 7。どれも、本当に読めていない式
  - [x] 引数の既定値と、呼び出しの結果の変数の式をたどる拡張は、いちど入れて、戻した（ユーザーの決定。SPEC の 1.4 節の方針: 読み手を広げず、コードを直す）
  - [x] 「もう、読めた線が入っているシーンを作る式は、言わない」は、いちど入れて、戻した（ユーザーの決定。見落としが出たため。処理の外でシーンを作る式は、例外なく言う）
  - [x] 例外の入口: 入口のファイルの中の、シーンを作る式を、入口として読む（ユーザーの決定。SPEC の 4.4.1 節）。Inspector の写しで、`signInHandler` を入口に渡すと、読めなかった式は 1 件（`withOwner`）になり、signIn の図に「Google → OAuthコールバック → アカウントを確かめる」が出る
  - [x] 強さは、警告のまま（ユーザーの決定。エージェントは、警告でも直すことを既定にする。規約の文に書く）
  - [x] `@from` の逃げ道は、閉じた（ユーザーの決定。`@from` があっても言う。数の 1 行も出さない）
- [x] T-7.2 段 2: 規約の文（`rules/typescript.md`）を持つ（SPEC の 4.9 節。ユーザーの決定: 読み手が手がかりにする全部を載せる。文の中のコードを、試験が取り出して、読み手に流す）
- [x] T-7.3 段 3: 配る命令（`rules sync`、`rules check`。SPEC の 8.3 節。ユーザーの決定: 写し先と `paths:` は設定のファイルだけから。`check` も写しを見る）
- [ ] T-7.4 段 4: 命令の名前を揃え、npm に出す（T-5.1 と同じ確かめ待ち。出すのは人）
- [ ] T-7.5 段 5: プロダクトの側の置き換え（`prototype-boilerplate`、Inspector。robustive-harness-ts の外）
  - [ ] 引数を組み立てるスクリプト（Inspector の `scripts/diagrams.sh`）を、`robustive.config.ts` に置き換える。Inspector は、`signInHandler` を `entries` に足す（signIn の図が変わる）。`profile/index.ts` の `ProfileScenes` を、図にするか、消すかを決める
  - [ ] 読めなかった式を、コードの側で直してもらう: Inspector の `withOwner` の既定値の goals（1 件）、`prototype-boilerplate` の `goalsByStatus` の goals（7 件）。直し方の例は、SPEC の 4.8 節
- [ ] T-7.6 段 6: `gen:code`（T-6.2）。申し送りの決めること: Java の道具（robustive-java-poc の `tools/scene-contract/`）を入れるか、シーンが動く側の書き方（`@frontend` か、名前で書き分けるか）、アクターと権限の表の照らし、シナリオを始めてよいシーン
- [ ] T-7.7 段 7: Java の読み手（実行時の依存を足すなら、ユーザーに確かめる）
