# 033 Java の雛形を、実行の仕組み（robustive-java）の形に合わせる。印の文字を、言語で揃える

- 日付: 2026-12-16
- SPEC: 1.2 節、8.4 節、8.7 節

## きっかけ

Java の実行の仕組みを、別のリポジトリ（robustive-java）が配る、と決めていた（決定 031）。そのリポジトリができて、返事（そのリポジトリの `docs/handoff/to-robustive-harness-ts.md`）が来た。流れと型の名前が、試作（robustive-java-poc の `java/robustive`）から、Robustive-ts 1.3.0 に揃える形に変わっていた（`R.<ドメイン>.<ユースケース>.<コース>.<シーン>(値).interactedBy(actor)`、`R.usecaseFrom(…)`、`ScenarioDelegate`）。雛形が作るものが増え（`R`、コースの型、`Requirements`、`Delegates`）、振る舞いの枠の形が変わる。返事は、いくつかの点を、こちらで決めるよう求めていた。

## 決めたこと（ユーザー）

1. **`R.Requirements` と `R.Delegates` は、ドメインごとに入れ子にする。**
2. **入口の登録（`BehaviorRegistry`）と、口の束（`BehaviorDependencies`）は、作らない。**
3. **印の場所の文字は、実行の仕組みが作る道の形にする。TypeScript の印も、同じ形に揃える。** `<ドメイン>.<ユースケース>.<コース>.<シーン>`。Java の入口は `<ドメイン>.<ユースケース>.endpoints.<コース>.<シーン>`。

## 比べた案

- **並べ方**: (A) 平ら（返事の案。全部のユースケースを、1 つの record に、`<ドメイン>_<ユースケース>` の名前で並べる）。(B) ドメインごとに入れ子。A は、作る型が少なく、robustive-java の見本が、そのまま使える。B は、書く所にドメインの名前が出て、まとまりで読め、組み立てを、ドメインごとに分けられ、`R` の呼び方と Robustive-ts の `requirements` と、同じ並びになる。名前のつなぎと、ぶつかり（`a_b`＋`c` と `a`＋`b_c`）の決まりも、要らない。ユースケースが少ないうちは差が無く、育ったときに B が効く。B を選ぶ（robustive-java の見本は、そちらで直してもらう。ライブラリ本体は、変わらない）。
- **登録の生成物**: 外すか、形を変えて残すか（口の束から `R.Delegates` を作る生成物）。残すと、組み立ては、口の束を渡すだけで済むが、骨組みのコンストラクタの形が、道具の決まりになる。`R.Delegates` が、名前から振る舞いを作る役を持ち、書き忘れはコンパイルで落ちるので、外す。
- **印の文字**: (1) Java だけ、実行の仕組みの形。(2) 今の形（`<ドメイン>.<ユースケース>/<シーン>`）のまま。(3) TypeScript も揃える。2 は、Java の骨組みが、シーン 1 つにつき、入口とシーンの 2 か所で投げるので、同じ文字が 2 つになり、流したときの、ほかの失敗の道（`SceneNotFound`、`ShouldNotRunHere`）とも、形が違う。1 は、言語で形が違う。3 を選ぶ。

## 案として決めた所

- 前の形の印（`<ドメイン>.<ユースケース>/<シーン>`）は、`check` が読まない（まだ配っていないので。命令の名前を `visualize` に変えたときと、同じ考え）。
- `check` の一覧は、入口の印を、入口と言う（`まだ書いていない: <コース>/<シーン> の入口（<ファイル>）`）。
- 入口の値の読み手（`入口の値_<シーン>`）は、枠に残す（入口の型は、実行の仕組みが持たない、プロダクトと雛形の役目）。
- `UsecaseCatalog` と `UsecaseAuthorization` は、名前の文字で引く形にして残す。
- `R` とコースの型は、ドメインの層の生成物（`<basePackage>.domain.usecases`）に置く。
- 振る舞いの骨組みのコンストラクタは、口の束（`Deps`）だけを受ける（アクターは、引数で来る）。

## 追記（2026-12-16）: 型の付いた `usecaseFrom` と、`delegateFor`

robustive-java から、頼みが来た（そのリポジトリの `docs/handoff/to-robustive-harness-ts-typed-usecase-from.md`）。`R` に、`R.Delegates` を受けて `Optional<Usecase<?, ResponseDirective>>` を返す口を足す（足すことは、ユーザーが決めていた）。HTTP の層の `instanceof ResponseDirective` と、実行の仕組みの中の未検査のキャストを、通らなくなる。

決めたこと（ユーザー）:

1. **名前は、実行の仕組みの口と同じ `usecaseFrom`。** 比べた案は、別の名前（`typedUsecaseFrom` など）。同じ名前なら、呼ぶ側の 1 行を変えずに型が付く。
2. **`R.Delegates` の `delegateFor`（`DelegateProvider` の実装）は、外す。** 頼みの案は、残す（どちらの口にも渡せる）。残すと、`delegateFor` が呼ばれるのは、型をわざと広げたときだけになり、`DelegateProvider` の型の変数で持つと、黙って型の無い口が選ばれる道が残る。生成物の中の振り分けの表も、2 つになる。外せば、道が 1 つになり、取り違えは、コンパイルの誤りになる。

指示の型（`ResponseDirective`）は、道具が持つ層の型で、プロダクトに 1 つなので、返り値に書ける。

## 追記（2026-12-17）: フロントの中だけのユースケースも、`R` に載せる

robustive-java-poc が、この道具の雛形に置き換える途中で、知らせてきた。`R` に、フロントの中だけのユースケース（Java に入口も振る舞いも無い）が無いと、`usecaseFrom` が空を返し、HTTP の層は 404 にするしかない。TypeScript の側の答えの順（権限の無いアクターは 401、権限があれば、無いシーンの 404）と、完了のログが、変わってしまう。試作の手書きの `R` は、これらも登録し、権限だけを確かめる委譲を渡していた。

決めたこと（ユーザー）: **載せる。** 道具が、権限だけを確かめる委譲（`FrontendOnlyDelegate`）を、道具が持つ層に作り、`usecaseFrom` が渡す。`R.Delegates` と `R.Requirements` に欄は置かず、コースの型も作らない（案）。

比べた案: 載せない（今のまま）。プロダクトの HTTP の層が、`UsecaseCatalog` と `UsecaseAuthorization` を引いて、自分で 401 を返す。生成物は増えないが、答えの順を守る役が、プロダクトごとの手書きになる。

## 確かめたこと

SPEC の 8.7 節と、[specifications/scaffold-java.md](../specifications/scaffold-java.md) に書く。
