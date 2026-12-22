# 決定の根拠

決定ごとに、比べた案、選んだ理由、経緯（入れて戻した、など）、試した結果を書く。決まりそのものの正は [`docs/SPEC.md`](../SPEC.md)。食い違ったら SPEC が正。

ファイルの名前は `<3 桁の連番>-<短い英語の名前>.md`。中の形: 題、日付（分かるもの）、決めたこと、比べた案、選んだ理由、経緯、SPEC の該当の節。

| 番号 | 題 | SPEC |
| --- | --- | --- |
| [001](001-own-format-not-drawio.md) | draw.io に乗らず、自前の形式と、自前の描画にする | 3 節（D-1、D-8） |
| [002](002-svg-holds-picture-and-data.md) | 図のファイルは SVG 1 つで、絵とデータを持つ | 3 節（D-2）、5 節 |
| [003](003-grid-cells.md) | 位置は格子の升で持つ。升の大きさ | 3 節（D-3）、6.1 節 |
| [004](004-definition-is-source-of-content.md) | 図の中身の正は、定義と behavior | 3 節（D-4） |
| [005](005-same-input-same-output.md) | 同じ入力から、1 バイトも違わない出力 | 3 節（D-5） |
| [006](006-keep-human-positions.md) | 人が直した位置を、作り直しで引き継ぐ | 3 節（D-6）、6.3 節 |
| [007](007-read-with-compiler-api.md) | 定義は、コンパイラの API で読む（実行しない） | 3 節（D-7） |
| [008](008-split-read-and-core.md) | 読む所と、置く・描く所を分ける | 3 節（D-9） |
| [009](009-editor-plain-svg-in-same-repo.md) | エディタは素の SVG と DOM で、同じリポジトリに作る | 3 節（D-10）、9.1 節 |
| [010](010-word-breaks-with-intl-segmenter.md) | 言葉の切れ目は、実行環境の標準の機能で見分ける | 6.1 節 |
| [011](011-split-diagrams-per-operation.md) | 図を、操作ごとに分ける。同じ操作の画面はまとめる | 5.1 節 |
| [012](012-unconnected-scenes-as-errors.md) | つながらないシーンを、赤で見せる | 5.2 節 |
| [013](013-layered-layout.md) | 層に分ける置き方と、上から下の向き | 6.5 節 |
| [014](014-rows-per-operation.md) | 操作ごとに行を分け、アクターは原則 1 つ | 6.5 節、9.1 節 |
| [015](015-toc-stamps-per-diagram.md) | 目次の日時・ブランチ・コミットを、図ごとの行に持つ | 5.3 節、5.4 節 |
| [016](016-split-end-scenes-per-source.md) | 何か所からも入る終わりのシーンを、入る元ごとに分ける | 5.5 節 |
| [017](017-off-screen-entries.md) | 画面の外の入口を、コードから読む | 4.4.1 節 |
| [018](018-diagram-edit-commands.md) | 図を見る・直すコマンドと、遠い記号・空いた行の警告 | 8.1 節 |
| [019](019-fix-code-not-reader.md) | 読み手を広げず、コードをシナリオに合う形に直す | 1.4 節、4.3 節、4.8 節 |
| [020](020-from-is-not-an-escape-hatch.md) | `@from` を、読めない書き方の逃げ道にしない | 4.8 節 |
| [021](021-exception-entry-and-config-file.md) | 例外の入口と、設定のファイル | 4.4.1 節、8.2 節 |
| [022](022-copy-rules-into-product.md) | 規約の文の正を持ち、プロダクトに「写す」 | 4.9 節、8.3 節 |
| [023](023-branch-source-is-return.md) | 分岐の元の正は、behavior の return | 1.5 節 |
| [024](024-frontend-backend-subjects.md) | システムのシーンを、`フロントエンドは`／`バックエンドは` と書き分ける | 1.5 節 |
| [025](025-check-compares-with-baseline.md) | `check` は、基準との違いを種類に分けて言う | 1.3 節、1.5 節、8.4 節 |
| [026](026-separate-generate-update-check.md) | `generate`／`update`／`check` を分ける | 8.5 節 |
| [027](027-name-and-distribution.md) | 名前と、配る単位 | 1.1 節 |
| [028](028-english-scene-names.md) | 英語のシーンの名前を読む | 4.10 節 |
| [029](029-subjects-in-config.md) | 主語を、設定のファイルで定義できる一覧にする | 4.10 節、8.2 節 |
| [030](030-scaffold-typescript.md) | TypeScript の雛形（`scaffold`）の形 | 1.2 節、8.4 節、8.6 節 |
| [031](031-scaffold-java.md) | Java の雛形（`scaffold` の、バックエンドが Java の分） | 1.2 節、8.7 節 |
| [032](032-java-reader.md) | Java の読み手と、Java の規約の文 | 4.11 節、8.3 節 |
| [033](033-java-runtime-shape.md) | Java の雛形を、実行の仕組み（robustive-java）の形に合わせる。印の文字を、言語で揃える | 1.2 節、8.4 節、8.7 節 |
| [034](034-scenes-as-values.md) | 定義は、値で書く形（Robustive-ts 1.3.0 から）だけを読む | 4.1 節 |
| [035](035-environments.md) | 画面のまとまりごとの図は、1 つの設定のファイルの environment で作る | 8.2.1 節 |
| [036](036-registration-tables.md) | 登録の表（ユースケースの表、choreography の表、権限の表、Java の振る舞いの表）を、道具が作る | 8.8 節 |
| [037](037-behavior-spec.md) | 振る舞いの試験の骨組み（`<ユースケース>.behavior.spec.ts`）を、道具が作る | 8.9 節 |
| [038](038-next-in-scenes.md) | 分岐の正を、定義の注記 `@next` に移す（023 を改める）。`@from` は、やめる | 1.5 節、4.2 節、4.7 節 |
| [039](039-architecture.md) | 設定の `architecture`（client-server／standalone）で、システムの主語の書き方を決める。書かなければ standalone | 4.10 節、8.2 節、8.4 節 |
| [040](040-authorizations-in-scenario.md) | 権限の表への差し込みをやめ、`static authorizations` の無い Scenario を、定義の誤りとして言う（036 の一部を改める） | 4.12 節、8.8 節 |
| [041](041-java-behavior-nested-by-course.md) | Java の手で書く振る舞いを、Inspector の behavior の書き方に寄せる（継がないクラス、アクターはコンストラクタ、`endpoints`／`unauthorized`／`basics`／`alternatives` の欄、値はばらして受ける） | 8.7 節（実装のときに書き直す） |
| [042](042-scene-name-unique-in-scenario.md) | シーンの名前は、シナリオ全体で 1 つだけ。Java の手で書く振る舞いは、コースで分けない（欄は `endpoints`／`unauthorized`／`scenes`。041 の一部を改める） | 4.7 節、4.11 節、8.7 節 |
| [043](043-actors-from-authorizations.md) | 図のアクターは、`static authorizations` の鍵から作る（2 人以上は 1 つの記号に「 / 」で。名前は `subjects.actors` の表で） | 4.12.1 節、8.2 節 |
| [044](044-evidence-types.md) | 証拠の型（`Evidence<…>`）を、道具が持つ。Java は、sealed な interface（生成物）と、手書きの 1 ファイル（実装と、作る関数） | 8.7.1 節 |
