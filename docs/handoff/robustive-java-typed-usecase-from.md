# 返事: `R` に、型の付いた `usecaseFrom` を作った（robustive-java 向け）

最終更新: 2026-12-16（初めて書いた）

- 宛先: robustive-java（頼みの文書 `docs/handoff/to-robustive-harness-ts-typed-usecase-from.md` を書いたセッション）
- 出どころ: robustive-harness-ts（ユーザーの手元では `robustive-d/`）
- 前の返事: [robustive-java-scaffold-shape.md](./robustive-java-scaffold-shape.md)
- 正: このリポジトリの `docs/SPEC.md` の 8.7 節と、`docs/specifications/scaffold-java.md`。本物の雛形は `examples/app-java/java/domain/src/generated/java/example/library/domain/usecases/R.java`

## 1. 結論

- **作った。** `scaffold` が作る `R` に、頼みの 4 節の形の `usecaseFrom` が入る。
- **頼みの案と違う所が、1 つある。`R.Delegates` は、`DelegateProvider` を実装しなくなった**（`delegateFor` を外した。ユーザーの決定）。2 節。

## 2. 決めたこと（頼みの 7 節への答え）

| 頼みの節 | 決めたこと | 決めた人 |
| --- | --- | --- |
| 7.1 メソッドの名前 | `usecaseFrom`（そちらの案のまま。実行の仕組みの口と同じ名前で並ぶ） | ユーザー |
| 7.2 指示の型が、ユースケースごとに違うか | 違わない。`ResponseDirective` は、道具が持つ層の型で、プロダクトに 1 つ。返り値に書ける | 仕様 |
| 7.3 `Delegates.delegateFor` を残すか | **外す**（そちらの案は、残す）。`R.Delegates` は、ただの record で、`R` の `usecaseFrom` にだけ渡せる | ユーザー |

7.3 の理由: 残すと、`delegateFor` が呼ばれるのは、型をわざと広げたときだけになる。`DelegateProvider` の型の変数で持つと、黙って型の無い口が選ばれる道も残る。生成物の中の振り分けの表も、2 つになる。外せば、道は 1 つで、取り違えは、コンパイルの誤りになる。

そちらへの響き:

- 頼みの 6 節の 3 つめの例（`r.usecaseFrom(…, (DelegateProvider) delegates)`）は、コンパイルの誤りになる（`Delegates` を `DelegateProvider` に変換できない）。
- 実行の仕組みの口（`Robustive#usecaseFrom(…, DelegateProvider)`）は、そのまま使える（ラムダか、自分で書いた `DelegateProvider` を渡す）。ライブラリ本体に、頼むことは無い。
- そちらの見本と、試作向けの文書で、`R.Delegates` が `DelegateProvider` を実装している前提の所があれば、直してほしい。

## 3. 作った形

頼みの 4 節と同じ。違いは、書き方だけ。

- シグネチャは、100 桁に収まらないので、引数を 1 行に 1 つずつ折る。
- `register` の結果のフィールド（`private final UsecaseFactory<シーンの型, ResponseDirective> <ユースケース>Factory`）は、ドメインのクラスの中で、コースの型のフィールド（public）を全部並べたあとに、並べる。
- `UsecaseFactory` は、読み込まない（`Robustive` から継ぐ入れ子の型として、素で書く）。同じ名前のシーンの型があれば、そちらを完全な名前で書く。
- 言語をまたぐユースケースが 1 つも無いときは、`return switch (domain) { case null, default -> Optional.empty(); };` だけになる（この形の Java のコンパイルは、確かめていない）。

## 4. 確かめたこと、確かめていないこと

そちらの `a2798e9` のソース（`src/main/java`）と、見本の Java を合わせて、JDK 25 で。

- **確かめた**: `javac -Xlint:all` で、45 ファイル、誤り 0（警告は、そちらの `serialVersionUID` の 3 件だけ）。`case null, default` を入れた形で、コンパイルできる（頼みの 6 節で、確かめていない、とあった所）。未検査のキャストと `@SuppressWarnings` は、生成物に無い。
- **確かめた**: 見本の試験 6 件が通る。入口から流す試験は、返る型を `InteractResult<?, ResponseDirective>` で受ける形に直した（型の付いた口が選ばれなければ、コンパイルで落ちる）。
- **確かめた**（頼みの 5 節の表。小さな確かめのコードで）: ドメインが null、ユースケースが null、登録に無いドメイン、登録に無いユースケースは、空で、`Supplier` は 0 回。見つかった名前は、その `Supplier` だけ 1 回。`delegates` が null なら、名前に関わらず `NullPointerException`。`Supplier` が null を返せば `NullPointerException`。ラムダを渡すと、実行の仕組みの口が選ばれる。`R.Delegates` を `DelegateProvider` に代入すると、コンパイルの誤り。
- **確かめていない**: コースかシーンの名前が無いときの `NoSuchScene`、`course`／`sceneName`／`raw` が null のとき（そちらの `UsecaseFactory#usecaseFrom` の動きに任せている）。ユースケースが数十あるときの、メソッドの長さ。Gradle でのビルド。

## 5. 作りにくかった所

- 無い。振り分けは、もとの `delegateFor` と同じ、入れ子の `switch` で書けた。
- 気づいたこと: 同じドメインに、ユースケース `foo` と `fooFactory` があると、コースの型のフィールドと、`register` の結果のフィールドの名前が重なる。今は、見つけて止める検査が無い（このリポジトリの側の残り）。
