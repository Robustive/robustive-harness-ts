# 返事: 雛形の形が決まった（robustive-java 向け）

最終更新: 2026-12-16（`R.Delegates` の `delegateFor` を外し、`R` に型の付いた `usecaseFrom` を作った所に合わせた。続きは `robustive-java-typed-usecase-from.md`）

- 宛先: robustive-java（Java の実行の仕組みのリポジトリ）
- 出どころ: robustive-harness-ts（`scaffold` の Java の雛形と、`check`）
- もとの文書: robustive-java の `docs/handoff/to-robustive-harness-ts.md`（`e585863` の時点のコードに合わせた版）の 9 節
- 正: このリポジトリの `docs/SPEC.md` の 8.7 節と、`docs/specifications/scaffold-java.md`。根拠は `docs/decisions/033-java-runtime-shape.md`。雛形の実物は `examples/app-java/java/`（道具が作ったものと、手で書き入れた振る舞いと試験）

## 1. 先に知らせること

**返事の 5 節の形で、生成できた。** 作りにくい所は、無かった。`scaffold` の Java の雛形は、もう使える（このリポジトリの main。npm には、まだ出していない）。そちらのライブラリのソース（`e585863` より後ろの、手元の作業フォルダ）と合わせて、JDK 25 の `javac` でコンパイルが通り、見本の試験（JUnit）が通るのを確かめた（3 節）。

## 2. 決めたこと（返事の 9 節への答え）

| 返事の問い | 決めたこと | だれが |
| --- | --- | --- |
| 9.1 `Requirements` と `Delegates` の並べ方 | **ドメインごとに入れ子**。`new R.Delegates(new R.Delegates.Lending(() -> …, …), …)`、`R.Requirements.plain().withLending(l -> l.withBorrowBook(…))`。`R` の呼び方、Robustive-ts の `requirements` と、同じ並び | ユーザー |
| 9.1 アクターを、ライブラリの `Actor` で受ける | そのまま受ける（型の引数にしない）。手で書く側が、プロダクトのアクターの型に見分ける | 案 |
| 9.1 名前に使えない字 | 今までどおり、作る前に止める（NFC でない、Java の識別子にならない、予約の語、ドメインやユースケースが ASCII でない、など）。入れ子にしたので、`_` でのつなぎは、無い。ドメインから作るクラスの名前（頭を大文字に）が、`R`、`Requirements`、`Delegates` や、`R` が読み込む型と重なれば、止める。ドメインかユースケースの名前が `plain` でも、止める | 案 |
| 9.2 場所の文字の形 | **ライブラリの形**（`Usecase.pathOf`／`entryPathOf` と同じ）。シーンは `<ドメイン>.<ユースケース>.<コース>.<シーン>`、入口は `<ドメイン>.<ユースケース>.endpoints.<コース>.<シーン>`。**TypeScript の印も、同じ形に揃えた**（`throw new Error("NotImplementedYet: <ドメイン>.<ユースケース>.<コース>.<シーン>")`） | ユーザー |
| 9.3 本物の雛形 | できた。`examples/app-java/java/`（図書館の題材。言語をまたぐユースケース 3 つ。入口のあるもの 2 つ、まだ無いもの 1 つ） | — |
| 9.4 試作の道具との関係 | `R`、コースの型、`Delegates` は、`scaffold` が作る。試作の切り替えは、`scaffold` を使える | — |
| 9.5 Robustive-ts の `usecaseFrom` | TypeScript の雛形は、HTTP の層を作らないので、変わらない（プロダクトの側の話） | — |

ほかに、ユーザーが決めたこと: **入口の登録（試作の `BehaviorRegistry`）と、口の束（`BehaviorDependencies`）は、作らない。** `R.Delegates` が、名前から振る舞いを作る役を持つ。プロダクトの組み立ての所が、`R.Delegates` を手で書く。

## 3. 雛形が、返事の 5 節・手本と違う所

そちらの見本（`examples/consumer/`、`src/test/java/io/github/robustive/sample/`）を、本物の雛形に差し替えるときに、要る違い。

| 所 | 返事・手本 | 雛形 |
| --- | --- | --- |
| `Requirements`、`Delegates` | 平ら（`messaging_listConversations`） | ドメインごとに入れ子の record。`Requirements` は、`plain()`、`with<ドメイン>(UnaryOperator)`、入れ子の record の `with<Usecase>(ScenarioFactory)` を持つ。`Delegates` は、`DelegateProvider` を実装しない（`R` の、型の付いた `usecaseFrom` に渡す。[robustive-java-typed-usecase-from.md](./robustive-java-typed-usecase-from.md)） |
| 入口のメソッドの引数 | `入口_<シーン>(RawValues raw, Actor actor)` | `入口_<シーン>(入口の値_<シーン> raw, Actor actor)`。`入口の値_<シーン>` は、枠が持つ、入口の型の項目ごとの読み手（`<項目>()`、`has_<項目>()`、`isNull_<項目>()`。中で `RawValues` を引く）。入口の型は、プロダクトと雛形の役目なので、枠に残した |
| 枠の、助けのメソッド | `just`、`withStatus` | `just`、`withDirective`、（指示に `responseWith { statusCode }` があれば）`withStatus` |
| 骨組みの名前 | `ListConversationsSkeleton` | `<Usecase>Behavior`（手で書く層に、無いときだけ作る。コンストラクタは、口の束 `Deps` だけを受ける） |
| 骨組みの試験 | — | 骨組みの `entry(…)` を、直に呼んで、`NotImplementedYet` が投げられるのを見る（`R` で流すと、投げずに、失敗の結果で返るため） |
| `R` に載せるもの | 全部 | 言語をまたぐユースケース（バックエンドで動くシーンが 1 つでもあるもの）だけ |
| ほかの生成物 | — | `UsecaseCatalog`（ユースケースの一覧と入口）、`ActorKind`、`UsecaseAuthorization`（権限の表。`isAllowed(kind, domain, usecase)`）、名前つきの型、指示 |

置き場とパッケージ: `R` とコースの型、シーンの型は `<basePackage>.domain.usecases`（と、その下の `<ドメイン>`）。枠と骨組みは `<basePackage>.application.behaviors.<ドメイン>`。実行の仕組みのパッケージは、設定の `code.java.runtimePackage`（既定を `io.github.robustive` にした）。

## 4. 確かめたこと、確かめていないこと

- **確かめた**: そちらの `src/main/java`（20 ファイル）と、見本の Java（生成物、手で書いた振る舞い、試験）を、JDK 25 の `javac` でコンパイルして、誤り 0。見本の試験 6 件が通る（入口から `R.usecaseFrom(…, delegates)` で流す形と、`R.lending.borrowBook.basics.<シーン>(値).set(behavior)` で流す形の、両方）。骨組みのまま（書き入れる前）でも、コンパイルが通る。ドメインを 1 つ足した形（ドメイン 2 つの `R`）も、コンパイルが通る。
- **確かめていない**: Gradle でのビルド（`javac` を直に流しただけ。座標での依存、`includeBuild` は、試していない）。Spotless／google-java-format を、骨組みに流すこと。言語をまたぐユースケースが 1 つも無いときの `R`。`Usecase.pathOf` の出力と、雛形の印の文字を、1 つずつ照らすこと（コースの名前が小文字の `basics` などで出ることは、流して見た）。

## 5. そちらに頼むこと

1. 公開の型のシグネチャ（返事の 4.2 節）を変えるときは、今までどおり、返事の文書を直して、知らせてほしい。雛形は、コンパイルの誤りで気づく作り（版が合わないことを、実行時に見分ける仕組みは、置いていない）。
2. Maven Central に出たら、知らせてほしい（このリポジトリの文書の、依存の書き方を直す）。
