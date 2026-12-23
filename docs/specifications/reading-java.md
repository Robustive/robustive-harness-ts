# Java の振る舞いの読み方の細かい所

最終更新: 2026-12-22（exclude で外したユースケースの、振る舞いのクラスの中の式を、名前が無くても読まないことを、5 節に足した）

正は [SPEC](../SPEC.md) の 4.11 節（と 4.8 節、8.3 節）。ここは、その手順と場合分けの詳しい説明。食い違ったら SPEC が正。根拠は [decisions/032](../decisions/032-java-reader.md)。書き手が守る書き方の決まりは、[`rules/java.md`](../../rules/java.md)。TypeScript の読み方は [reading-code.md](reading-code.md)。

作りの置き場: 字句に分ける所は `src/core/contract/javaTokens.ts`（「まだ書いていない」の印を数える `javaMarks.ts` と共有する）、読む所は `src/core/javaBehavior.ts`（どちらも、`node:` と `typescript` を読み込まない）、ファイルを集める所は `src/read/java.ts`、足し合わせは `src/command.ts` の `load()`。

## 1. 読む所と、読む時

- 設定の `code.backend` が `"java"` のとき、`visualize`、`update`、`check` が、設定の `code.java.implementationMain`（既定は `java/implementation/src/main/java`）の下の `.java` を、全部読む。並びは、道の文字の順（UTF-16 の符号の順。環境に寄らない）。フォルダが無ければ、読むものは無い（誤りにしない）。
- 生成のフォルダ（道具が持つ層）は、読まない。
- `"typescript"`（既定）のときと、引数だけで流したとき（設定のファイルが無い）は、Java を読まない。出力は、Java の読み手を足す前と、1 バイトも変わらない。
- Java を、実行も、コンパイルもしない（D-7）。依存は足さない（SPEC 4.11 節）。

## 2. 字句の扱い

構文木は作らない。文字の並びを、次の字句に分ける（`javaTokens`）。

| 文字 | 字句 |
| --- | --- |
| `//` から行の終わり、`/*` から `*/` | 捨てる（注釈の中は読まない。javadoc も） |
| `"…"`（閉じたもの） | 文字のリテラル（値を持つ。中の見かけは、名前や記号として読まない） |
| `'…'`、`"""…"""`、数、閉じていない `"…` | 中身を持たない 1 つの字句 |
| 名前（頭が文字か `$`、`_`。続きは、文字、数字、結合の記号） | 名前。日本語の識別子も、そのまま |
| ほかの記号 | 1 文字ずつ（`::` は `:` が 2 つ、`->` は `-` と `>`） |

- 行は 1 から数える。読めなかった式の行は、`new` の字句の行。
- 括弧（`(`、`{`、`[`）の対応は、字句の上で取る。合わない閉じは、合う開きまで戻る（読み違いを、ファイルの終わりまで引きずらない）。

## 3. 振る舞いのクラスと、シーンの処理の見つけ方

### 3.1 振る舞いのクラス

`class <名前> [<…>] … {` で、`<名前>` が `<Usecase>Behavior` のもの。`<Usecase>` は、定義（Scenes）にあるユースケースの名前の頭を大文字にしたもの（`borrowBook` → `BorrowBook`。雛形の `javaText.ts` と同じ）。

- 決まりは「何も継がない」（`rules/java.md` の決まり 2）だが、`extends …`、`implements …` が付いていても、読む。親は、手がかりにしない（親のメソッドは、たどらない。親のクラスで作るシーンは、5 節の `outside-behavior`）。前の形の `extends <Usecase>BehaviorBase` も、手がかりにしない。
- `X.class` の `class` は、宣言と見ない。同じユースケースの振る舞いのクラスが、2 つ以上あれば、どれも読む。

### 3.2 クラスの本体の、メンバー

本体の `{` と `}` の間の、すぐ下の深さの字句を、メンバーに分ける（その場で書くクラスの本体も、同じ分け方）。

| 形 | 扱い |
| --- | --- |
| `@名前` と、その `(…)` | 注釈。飛ばす（`@SuppressWarnings({…})` の括弧を、メソッドの引数と見ない） |
| `=` のある宣言（`;` まで） | フィールド。`=` から `;` までの全部（ラムダの本体、配列、その場で書くクラスを含む）が、フィールドの所。名前は、初めの `=` のすぐ前の名前 |
| `class`、`interface`、`enum`、`record` のある宣言 | 入れ子の型。中は、どのシーンの処理からも、たどれない所 |
| `<名前>(…) [throws …] { … }` | メソッド（コンストラクタも）。名前は、初めの `(` のすぐ前の名前 |
| `{ … }`、`static { … }` | 初めの処理のブロック。たどれない所 |
| `;` で終わる、`=` の無い宣言 | 何もしない（`private final Deps deps;`、abstract のメソッド） |

同じ名前のメソッドが 2 つ以上あれば（重ね定義）、どれもたどる。

### 3.3 3 つの欄と、欄の入れ物

- **3 つの欄**: 振る舞いのクラスのじかのフィールド（3.2 の表）で、名前が `endpoints`、`unauthorized`、`scenes` のもの。コースで分けない（decisions/042）。
- **欄の入れ物**: 3 つの欄の初めの値の中の（深さは問わない）、その場で書くクラス `new <名前の並び>(…) { … }` のうち、名前の並びの終わりが、その欄の型の名前（`endpoints` は `Endpoints`、`unauthorized` は `Unauthorized`、`scenes` は `Scenes`）のもの（`new Scenes() {`、`new BorrowBookDelegate.Scenes() {`）。
- 3 つの欄のほかのフィールドの中の、その場で書くクラスは、入れ物と見ない。
- **前の形**（2026-12-21 の、コースごとの欄）: 名前が `basics`／`alternatives` の欄と、3 つの欄の初めの値の中に、名前の並びの終わりがコースの型（`Basics`／`Alternatives`／`Goals`）の、その場で書くクラスがあるもの（`new Endpoints(new Endpoints.Basics() {…})`）は、入れ物を読まず、欄ごとに 1 つ警告する: `<ファイル>:<行>: the field "<欄>" of <Usecase>Behavior is in the old form (one field per course); the fields are endpoints, unauthorized and scenes, not split by course (put the scene methods of basics and alternatives in scenes = new Scenes() {…}; rule 1 of rules/java.md)`（行は、欄の宣言の頭）。中で作るシーンは、読めなかった式（`field-lambda`）になる（黙って線が 0 本になるのを、避ける）。

### 3.4 シーンの処理

- 入れ物の中のメソッドで、名前が、定義の basics か alternatives のシーンの名前のものが、シーン X の処理（コースは、定義から、名前で引く。シーンの名前は、シナリオ全体で 1 つ。SPEC 4.7 節）。`scenes` の欄の中ならシーンのメソッド、`endpoints` の欄の中なら入口のメソッド、`unauthorized` の欄の中なら権限の行き先のメソッド。読み方は、どれも同じ（4.1）。
- 入れ物の中の、ほかの名前のメソッド（goals のシーンの名前も）は、手伝い。シーンの処理から、たどれれば読む（4 節）。
- 外のクラスの、シーンの名前のメソッド（前の形）は、シーンの処理と見ない。手伝いとして、たどれれば読む。

## 4. たどり方

シーン X の処理（書かれた順）ごとに、本体の字句を歩く。

- **次のシーン**: `new A.B.…(` の名前の並びの、終わりの 3 つが `<Usecase>.<コース>.<シーン>`（`<コース>` は `Basics`／`Alternatives`／`Goals`）で、`<Usecase>` がこのクラスのユースケース、そのコースに `<シーン>` があるもの → 「X から、そのシーンへ」の線。前に何が付いていてもよい（`R.Lending.BorrowBook.Basics.X`、パッケージつき）。線のモデルは、名前だけ（`{ from, to }`）なので、コースは、確かめに使い、線には入れない。
  - X 自身（入口のメソッドの中の `new <Usecase>.<コース>.X(` など）は、線にしない（読めた、とする）。TypeScript の `addTransition` と同じ。
  - `<Usecase>` が、このクラスのユースケースで、そのコースに `<シーン>` が無ければ、警告: `<ファイル>:<行>: <ユースケース> has no scene "<名前>" in <コース> (new <Usecase>.<コースの型>.<名前>(…))`。読めなかった式には、数えない。
  - 終わりの 3 つが、この形でないもの（`new <Usecase>.<コース>.<シーン>.Item(`。シーンの引数の、入れ子の record）は、シーンではない。黙って飛ばす。
  - `a.new B()`（内側のクラス）は、見ない。
- **メソッド**: 次の形で、名前が、外のクラス（振る舞いのクラス）のメソッドか、同じ入れ物の中のメソッドの名前なら、そのメソッドの本体も歩く。static のメソッドも、同じ。
  - `f(`（前が `.` でない）、`this.f(`、`<Usecase>Behavior.this.f(`
  - `this::f`、`<Usecase>Behavior::f`（メソッドの参照。`<Usecase>Behavior.this::f` も）
  - ほかのものの同じ名前（`deps.audit().f()`、`Helpers::f`、`super.f()`）は、たどらない。
  - 名前で引くので、`this.f(` が、入れ物と、外のクラスの、どちらを指すかは、見分けない（両方をたどる）。
- 同じメソッドは、1 つの処理の中で 2 度たどらない（輪でも止まる）。
- **流れは、見ない**。条件の枝、ラムダの中、無名のクラスの中も、字句のとおりに歩く。条件つきの return も、全部、線になる（TypeScript と同じ）。
- 線の並びは、ファイルの順、入れ物の順、処理の書かれた順、字句の順。同じ線は 1 本。

### 4.1 入口と、権限の行き先（TypeScript に合わせる）

TypeScript の読み手は、`endpoints: { [EB.X]: … }` の中の入口の関数と、`unauthorized: { basics: { [B.X]: … } }` の中の権限の行き先の関数を、鍵の別名を通した処理の鍵として、ほかの処理と同じに読む（`src/read/code.ts` の `collectHandlers` は、入れ子のオブジェクトの中の鍵も拾う）。入口の関数は、シーン X の処理になり、X 自身を作る式は、線にならず、読めた式になる。値が読めずにゴールへ行く式、行き先のゴールを作る式は、「X からゴールへ」の線になる。

Java の `endpoints` と `unauthorized` の欄の中のメソッドも、同じに読む: シーン X の処理。`new <Usecase>.<コース>.X(` は線にしない。`BorrowBookBehavior.this::notFound` などでゴールへ行けば、「X からゴールへ」の線。`unauthorized` の欄に書かなかったシーン（`new Unauthorized() {}`）は、線が無い。権限の行き先がゴールを返すのは、だれでもない人（`ActorKind.nobody`）が断られたときだけ、ほかの種別は `null`（`rules/java.md` の決まり 11）だが、読み手は、メソッドの中身の条件を見ない（流れを見ないので、条件の中のゴールも線になり、`return null` は線にならない）。

## 5. 読めなかった、シーンを作る式

全部の `new` のうち、4 節で読めなかったもの（線の先にも、自分へ戻るものにもならなかったもの）で、ユースケースが決まるものを、言う（SPEC 4.8 節）。

- **ユースケースとコースの決め方**（名前の並びの終わりから）:
  - `<Usecase>.<コース>.<シーン>`: `<Usecase>` のユースケース（定義にあり、そのコースに、そのシーンがあるときだけ）。これだけが、名前を付けた形。
  - `<コース>.<シーン>`（コースの型を import している）: 囲む振る舞いのクラスのユースケースが、そのコースに、そのシーンを持てば、それ。無ければ、そのコースに、そのシーンを持つユースケースが、定義の中に 1 つだけのとき、それ。
  - `<Usecase>.<シーン>`（前の形）: `<Usecase>` のユースケース（定義にあり、そのシーンを持つときだけ）。コースは、定義から引く（定義で、その名前を持つ初めのコース）。
  - `<シーン>`（名前 1 つ。入れ子の record を import している）: `<コース>.<シーン>` と同じ決め方で、コースを問わない。コースは、定義から引く。
  - それ以外（終わりの前が、コースの型でも、ユースケースでもない）と、決まらないものは、黙って飛ばす（ほかのユースケース、ほかのクラス、シーンの引数の入れ子の record）。
- **外したユースケースの、振る舞いのクラスの中は、読まない**（SPEC 4.11 節）: 設定にはあるが、今の environment に無いユースケース（`exclude` で外したもの。名前は、定義のファイルの名前）の `class <Usecase>Behavior` の本体の中の式は、名前を付けていなくても、上の決め方に入る前に飛ばす（シーンの名前から、ほかのユースケースを当てない）。`<Usecase>` が今のユースケースと同じ名前なら、今のほう（3.1）。どの設定のユースケースでもない `…Behavior`（手伝いのクラス）の中は、今までどおり読む。environments を使わない流し方では、外したユースケースは無い。
- **理由の符号**（TypeScript の `no-table`、`unreached`、`unreadable-key` に並べて、名詞を `-` でつないだ形で付けた）。上から順に当てる:

| 符号 | 当たるもの | 一覧の文（目次の短い形／端末の比べの行の短い形） |
| --- | --- | --- |
| `outside-behavior` | そのユースケースの振る舞いのクラスの外（手伝いのクラス、親のクラス、ほかのユースケースの振る舞いのクラス） | `outside the behavior class (<Usecase>Behavior)`（振る舞いのクラスの外／`outside the behavior class`） |
| `no-usecase-name` | クラスの中で、名前を付けた形でないもの（`new <シーン>(`、`new <コース>.<シーン>(`、`new <Usecase>.<シーン>(`） | `the scene is made without the use case and course names (not written as new <Usecase>.<course>.<scene>(…))`（ユースケースとコースの名前が無い／`no use case and course names`） |
| `field-lambda` | クラスの中の、フィールドの所（3.2）の中で、入れ物の中のメソッドの中でない所（3 つの欄のほかのフィールド、3 つの欄の中でも、入れ物の外のラムダ、前の形のコースごとの欄の中など） | `inside a field (a lambda, for example) of the behavior class`（フィールドの中／`inside a field`） |
| `unreached-method` | クラスの中の、ほかの所（どのシーンの処理からも、たどれないメソッド、入れ物の中の、たどれないメソッド、コンストラクタ、初めの処理のブロック、入れ子の型） | `inside the behavior class, but in a method that no scene method reaches`（どのシーンのメソッドからも、たどれないメソッドの中／`inside a method no scene method reaches`） |

- 直し方の 1 行（`[HINT]: `）: `no-usecase-name` は `make it with the use case and course names: new <Usecase>.<コースの型>.<シーン>(…)`。ほかは `move it into a scene method in a field of <Usecase>Behavior (scenes, for example), or into a <Usecase>Behavior method called from one`。
- 出し方、目次の基準、`check` の比べは、TypeScript の読めなかった式と同じ（[check.md](check.md)）。照らす鍵は、ユースケース、コース、シーン、ファイル、理由（行は鍵にしない。理由は、目次の短い形）。ファイルは、目次のフォルダから見た道（端末に出す違いの行では、流したフォルダから見た道で、理由は英語の短い形。[check.md](check.md) の 7 節）。
- 並びは、TypeScript の読めなかった式のあと。Java の中は、ファイルの順、行の順。

## 6. 足し合わせ

- ユースケースごとに、TypeScript から読んだ線（`--source` の behavior）の後ろに、Java から読んだ線のうち、まだ無いものを足す（同じ元と先の線は 1 本）。
- 始める呼び出し、goals の行き先、エンティティ、入口は、TypeScript から読んだものだけ。
- `--source` が無く、Java だけを読んだときも、Java の線と、読めなかった式は出す。ただし、「コードを読んだか」（画面から呼ばれていない操作を、赤で見せるか。SPEC 5.2 節）は、TypeScript を読んだときだけ真にする（Java は、画面を読まないので）。
- Java のフォルダが読めない（権限など）ときは、`[ERROR]: <フォルダ>: cannot read (<符号>)` と言って 1。

## 7. 作りで決めた細かい所（案）

- 理由に `unreached-method` を足した（SPEC 4.11 節が挙げる書き方のほか）。SPEC 4.8 節の「読めた式にならなかったものは、言う」に合わせ、振る舞いのクラスの中の、たどれない所で作るシーンも、黙って捨てない。
- 理由を当てる順は、クラスの外 → 名前が無い → フィールド → たどれない所。
- 名前を付けた形でない式（`new <シーン>(`、`new <コース>.<シーン>(`、`new <Usecase>.<シーン>(`）は、シーンの処理の中でも、線にしない（読めなかった式）。
- 名前で比べるので、ほかのクラスに、シーンと同じ名前のクラスがあると、`new <その名前>(` を、シーンを作る式と見る（ユースケースが 1 つに決まるとき）。
- basics と alternatives に無い名前のメソッド（`new Scenes() {` の中の、goals のシーンの名前のメソッドなど）は、シーンの処理と見ない。警告もしない（`@Override` があれば、Java のコンパイルが止める）。その中で作るシーンは、たどれなければ `unreached-method`。
- 読めなかった式の、理由の符号は、前の形のときのまま。文は、`no-usecase-name`（「ユースケースとコースの名前を付けずに」、短い形「ユースケースとコースの名前が無い」）と、`outside-behavior`（クラスの形から `extends <Usecase>BehaviorBase` を外した）と、直し方を変えた。`field-lambda` と `unreached-method` の文は、変えていない。

## 8. 見本と、試し

- 見本: [examples/app-java](../../examples/app-java/) の `BorrowBookBehavior`（入口と、分岐と、static な手伝いのメソッド）と `RemindOverdueLoansBehavior`（入口と、分岐と、メソッドの参照。シーンの引数の入れ子の record を、static な手伝いのメソッドで作る）。`ReturnBookBehavior` は、骨組みのまま（印の一覧の見本）。図は `examples/app-java/diagrams/`。
- 試作（robustive-java-poc）の Java の振る舞い 15 個に流した結果（2026-12-15。前の形の読み手）: ユースケース 17（定義の全部）のうち、15 に線、線 48 本、読めなかった式 0、警告 0。今の形の読み手では、まだ流していない（試作の振る舞いは、前の形のまま）。
