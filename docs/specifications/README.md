# 込み入った仕組みの詳しい説明

細かい所（言う文の全文、文の形、場合分け、並びの順、手順、止まったときの結果、欄や引数ごとの説明）を、仕組みごとに書く。決定と、その理由は [`docs/SPEC.md`](../SPEC.md) にあり、そちらが正。細かい所は、ここが正（SPEC は、節ごとに、ここを案内する）。決定の根拠は [`docs/decisions/`](../decisions/README.md)。

| ファイル | 中身 | SPEC |
| --- | --- | --- |
| [layout.md](layout.md) | 格子と折り返し、位置の引き継ぎ、操作ごとの行と同じアクター、層に分ける置き方、つづら折り、置いたあとの探し、入る元ごとに分けた終わりのシーン | 6 節、7 節、5.5 節 |
| [reading-code.md](reading-code.md) | Scenes の読み方、behavior のたどり方、操作を受けるバウンダリの名前、画面のコードの読む書き方、画面の外の入口のデータ、エンティティ、goals、注記と定義の誤りの文、読めなかった式、規約の決まりの一覧 | 4.1 節〜4.9 節 |
| [subjects.md](subjects.md) | 主語の取り方、一覧に無い主語の警告、`architecture` と合わない主語の誤り、英語のシーンの名前 | 4.10 節 |
| [authorizations.md](authorizations.md) | `static authorizations` の読み方（見るクラス、読める形）、言う文、だれも始められないシーン、アクターの名前の表 | 4.12 節、4.12.1 節 |
| [reading-java.md](reading-java.md) | Java の振る舞いの読み方（字句の扱い、クラスとメソッドの見つけ方、たどり方、入口のメソッド、読めない書き方の符号、TypeScript の線との足し合わせ） | 4.11 節 |
| [diagram-file.md](diagram-file.md) | 図のファイルの形（データの行の欄、id の付け方、絵の決まり）、つながらないシーンの赤と、終わりの一覧 | 5 節、5.2 節 |
| [split-diagrams.md](split-diagrams.md) | 図を操作ごとに分ける決まり（数える線、1 枚に出すもの、始まり、画面のまとめ、ファイル） | 5.1 節 |
| [toc.md](toc.md) | フォルダの目次（印、並び、作成・ブランチ・コミットの列、警告の節）と、全体の目次 | 5.3 節、5.4 節 |
| [diagram-commands.md](diagram-commands.md) | 図を作る命令の引数、図を見る・直すコマンド（`show`／`move`／`label`／`name`／`split`／`merge`）と警告 | 8 節、8.1 節 |
| [init.md](init.md) | `init` の引数、訊くこと、手順、置くファイルの形（設定、`tsconfig.json`、`CLAUDE.md` の節）、言う文 | 8.10 節 |
| [java-usecase-api.md](java-usecase-api.md) | バックエンドが Java のとき、`init` が置く Usecase API（置き場、Gradle の設定、アクター、応答の分け方、Spring Boot の入口、0 個の生成物） | 8.10 節 |
| [projects.md](projects.md) | プロジェクトを分けた形（`projects`）: 置き方、設定の欄、既定の道、生成物の中の道、根が無いとき | 8.11 節 |
| [config-file.md](config-file.md) | 設定のファイルの欄の一覧、読み方（`usecases`、読み込み、引数との関係、誤り）、environment | 8.2 節、8.2.1 節 |
| [rules.md](rules.md) | 規約の文の例と試験、写しの形、`rules sync`／`rules check` の細かい所 | 4.9 節、8.3 節 |
| [check.md](check.md) | `check` の比べ方、警告の基準、出し方、終わりの符号、`--strict` | 8.4 節 |
| [visualize-update-check.md](visualize-update-check.md) | `visualize` と `update` の動き、もう作らない図を消すこと、引数 | 8.5 節 |
| [scaffold-typescript.md](scaffold-typescript.md) | TypeScript の雛形の文の形、言う文、足りないガワの見つけ方、`check` が数える印、出すファイルと対象の選び方 | 1.2 節、8.6 節、8.4 節 |
| [scaffold-java.md](scaffold-java.md) | バックエンドが Java の雛形の流れ、読むもの（動く側の決め方）、中立の形の書式、止まる条件、言う文、`check` が見るもの、Java に作るもの、試作から変えた所 | 8.7 節、1.2 節、8.4 節 |
| [registration-tables.md](registration-tables.md) | 登録の表（ユースケースの表、choreography の表、Java の振る舞いの表）の形、言う文、`check` が見るもの。権限の表への差し込みを、やめたこと | 8.8 節 |
| [behavior-spec.md](behavior-spec.md) | 振る舞いの試験の骨組み（`<ユースケース>.behavior.spec.ts`）の文の形、支えの約束、道筋の数え方、試験の無い道筋を言う文 | 8.9 節 |
