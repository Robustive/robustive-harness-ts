# 041 Java の手で書く振る舞いを、コースごとの入れ子にする（形は、下の「改めた形」が正）

- 日付: 2026-12-21
- SPEC: 8.7 節（Java の層を、robustive-java の組み直しに合わせるときに、この決定で書き直す。今の SPEC と道具は、まだ前の形）

> **2026-12-22 に、[042](042-scene-name-unique-in-scenario.md) で、一部を改めた**: コースごとに分けること（`basics`／`alternatives` の欄）と、定義の `@next` にコースを書けることは、やめた（シーンの名前は、シナリオ全体で 1 つだけ）。
>
> **2026-12-21 に、形を改めた**（下の「追記: Inspector の behavior の書き方に寄せる」）。「決めたこと」の 2（コンストラクタで渡す）と 3 の名前（`権限なし_<シーン>`）、入口の名前（`入口_<シーン>`）は、改めた形で置き換わる。コースごとに分けることと、権限の行き先を入口のあるシーンにだけ作ることは、そのまま。

## きっかけ

robustive-java の組み直し（そちらの D-30〜D-45）で、シーンの型がコースの interface の中に入り（`BorrowBook.Basics.<シーン>`）、同じ名前のシーンを、コースをまたいで置けるようになった（D-37）。今の生成の抽象クラス（`<Usecase>BehaviorBase`）は、手で書くメソッドを、シーンの名前のまま平らに並べるので、同じ名前のシーンが 2 つのコースにあると、名前がぶつかる（入口のメソッドは、引数も同じ）。権限で断られたときの行き先を書く所も、要る。

## 決めたこと（ユーザー）

1. **手で書くメソッドは、コースごとの入れ子の interface（`Basics`、`Alternatives`）に入れる。** メソッドの名前は、シーンの名前そのまま。入口は `入口_<シーン>`。
2. **生成の抽象クラスは、コースごとの中身を、コンストラクタで受け取り、`public final` の欄（`basics`、`alternatives`）に持つ。** 呼ぶ所にカッコが無い（`basics.<シーン>(s, actor)`）。
3. **権限で断られたときの行き先は、同じ入れ子の `default` メソッド（`権限なし_<シーン>(actor)`。既定は null）。** 書きたいシーンだけ、上書きする。骨組みには、注釈で出す。

```java
// 道具が毎回作る
public abstract class BorrowBookBehaviorBase implements ScenarioDelegate<BorrowBook, ResponseDirective> {
  public interface Basics {
    Context<BorrowBook, ResponseDirective> バックエンドは貸し出しを記録する(
        BorrowBook.Basics.バックエンドは貸し出しを記録する scene, Actor actor);
    Context<BorrowBook, ResponseDirective> 入口_バックエンドは貸し出しを記録する(Actor actor, RawValues raw);
    default Context<BorrowBook, ResponseDirective> 権限なし_バックエンドは貸し出しを記録する(Actor actor) {
      return null;
    }
  }

  public interface Alternatives { … }

  public final Basics basics;
  public final Alternatives alternatives;

  protected BorrowBookBehaviorBase(Basics basics, Alternatives alternatives) { … } // null は断る

  @Override
  public final Context<BorrowBook, ResponseDirective> next(BorrowBook to, Actor actor) {
    return switch (to) {
      case BorrowBook.Basics.バックエンドは貸し出しを記録する s -> basics.バックエンドは貸し出しを記録する(s, actor);
      …
    };
  }
}

// 人が書く（道具は、無いときだけ骨組みを作る）
public class BorrowBookBehavior extends BorrowBookBehaviorBase {
  public BorrowBookBehavior(Deps deps) {
    super(new Basics(deps), new Alternatives(deps));
  }

  static final class Basics implements BorrowBookBehaviorBase.Basics {
    private final Deps deps;
    Basics(Deps deps) { this.deps = deps; }
    @Override public Context<BorrowBook, ResponseDirective> バックエンドは貸し出しを記録する(…) { … }
    @Override public Context<BorrowBook, ResponseDirective> 入口_バックエンドは貸し出しを記録する(Actor actor, RawValues raw) { … }
  }

  static final class Alternatives implements BorrowBookBehaviorBase.Alternatives { … }
}
```

## 比べた案

- **名前のぶつかりの避け方**: (A) 重なるシーンだけ、メソッドの頭にコースを付ける（`basics_<シーン>`、`入口_basics_<シーン>`）。(B) コースごとの入れ子。(C) 同じ名前のまま、引数の型の違いで書き分ける（オーバーロード）。A は、手で書く量が今と同じだが、「重なるときだけ名前が変わる」例外が残る。C は、入口の引数が同じ `(Actor, RawValues)` なので、入口だけ頭が要る。B は、名前の決まりが要らず、シーンの型（`BorrowBook.Basics.…`）と、TypeScript の behavior の表（`basics: {…}`）と、同じ形になる。どのユースケースも入れ子が 1 段増えるが、組み直しで手書きはどのみち書き直す。B を選ぶ。
- **中身の受け取り方**: (1) 抽象メソッド（`protected abstract Basics basics()`。呼ぶ所は `basics().…`）。(2) コンストラクタで受け取り、欄に持つ。(3) 欄に持つが、作る所だけ抽象メソッド（`newBasics()`。手書きの入れ子が、外の `deps` をじかに使える）。1 と 3 は、カッコの付いた決まり文句が手書きに残る。3 は、抽象クラスのコンストラクタが、子のメソッドを呼ぶ。2 は、`deps` をコースごとのクラスに渡す手間があるが、骨組みは道具が作る。渡し忘れは、コンパイルで止まる。2 を選ぶ（ユーザー: `basics()` のカッコを無くしたい。`R` が、型と static な口だけで `R.Messaging.AssignPredictions.Basics.確認する("x")` と書けるのと、同じ見た目に）。

## 確かめたこと

ライブラリを使わない小さな写し（型は仮のもの。1 ファイル）で、1、2、3 の受け取り方を、JDK 25 でコンパイルして流した（`-Xlint:all` で警告なし）。同じ名前のシーンが 2 つのコースにあっても、ぶつからない。`next` の `switch` が、シーンの型で分かれる。`default` の行き先は、書かなければ null。robustive-java の本物の型と合わせたコンパイルは、実装のときに行う。

## 案として決めた所

- シーンの無いコースの interface と、コンストラクタの引数は、作らない（alternatives にシーンが無ければ、`Alternatives` は無い）。goals は、次のシーンが無いので、入れ子を作らない。
- 権限の行き先（`権限なし_<シーン>`）を作るのは、入口のあるシーン（バックエンドが外から受けるシーン）だけ。
- 入口のメソッドの戻りは、`Context<…>`（シーンだけではない）。入口が、指示を添えたゴールを返せるように（入口がゴールを返したら、そのゴールで終える、というユーザーの考えから出る形。ライブラリの `validateEntry` の戻りと同じ。robustive-java の手本（`bf56017`）が、本物の型でコンパイルして流した）。

## 追記（2026-12-21）: 権限の行き先を作るシーンと、`@next` のコース

決めたこと（ユーザー）:

1. **`権限なし_<シーン>` を作るのは、入口のあるシーンだけ。** 比べた案は、全部のシーンに作る（進んだあとのシーンで、振る舞いの `authorize` が断ったとき（robustive-java の D-48）にも、行き先を書ける）。権限の表（`authorizations`）が効くのは、始めのシーンだけで、生成の抽象クラスは `authorize` を書かないので、途中で断るのは、プロダクトが `authorize` を上書きしたときだけ。そのときは、行き先なし（`NotAuthorized`）。
2. **定義の `@next` に、コースを書ける**（`@next alternatives.<名前>`。頭は `basics.`、`alternatives.`、`goals.`）。同じ名前が 2 つ以上のコースにあるのに、コースの無い `@next` は、誤り。ユーザー: 全部にコースを書く形でもよい。

案として決めた所: コースの頭は、どの `@next` にも書ける（書かなくてよいのは、名前が 1 つのコースにしか無いとき）。今ある定義（コースの無い `@next`）は、そのまま読める。

## 追記（2026-12-21）: Inspector の behavior の書き方に寄せる（改めた形）

ユーザー: 書き方は、今の Inspector の behavior の書き方に寄せる。Inspector（robustive-ts 1.4.0）の behavior は、`create<Usecase>Behavior(deps)` が `(actor, scenario) => 表` を返す。表は、`endpoints: { [EB.<シーン>]: (raw) => … }` と、シーンの鍵（`[B.<シーン>]: ({ 値 }) => …`）。アクターを見る助け（`forbidden()`、`withAccess` など）を、入口と、2 つのコースで使い回す。

決めたこと（ユーザー。4 つとも寄せる）:

1. **入口と、権限の行き先は、名前の頭でなく、まとまりで分ける。** 欄は `endpoints`、`unauthorized`、`basics`、`alternatives`。`endpoints` と `unauthorized` の中は、コースごと（`endpoints.basics.<シーン>(raw)`、`unauthorized.basics.<シーン>()`）。メソッドの名前は、どこでも、シーンの名前そのまま。
2. **アクターは、作るときに受け取る。** 手書きのクラスのコンストラクタが `(Deps deps, Actor actor)`。メソッドの引数に、`actor` は無い。
3. **助けを使い回せる。** 手書きは、何も継がないクラス。4 つの欄は、その場で書くクラス（無名のクラス）で、外の `deps`、`actor`、助けのメソッドを、じかに使える。
4. **シーンの値は、ばらして受ける。** メソッドの引数は、シーンの項目（項目の無いシーンは、引数なし）。

```java
// 人が書く（道具は、無いときだけ骨組みを作る）
public final class BorrowBookBehavior {
  private final Deps deps;
  private final Actor actor;

  public BorrowBookBehavior(Deps deps, Actor actor) { … }

  private Context<BorrowBook, ResponseDirective> forbidden() { … } // 助け

  public final Endpoints endpoints =
      new Endpoints(
          new Endpoints.Basics() {
            @Override
            public Context<BorrowBook, ResponseDirective> バックエンドは貸し出しを記録する(RawValues raw) { … }
          },
          new Endpoints.Alternatives() { … });

  public final Unauthorized unauthorized =
      new Unauthorized(
          new Unauthorized.Basics() {
            @Override
            public Context<BorrowBook, ResponseDirective> バックエンドは貸し出しを記録する() {
              return forbidden();
            }
          },
          new Unauthorized.Alternatives() {}); // 書かなければ null（行き先なし）

  public final Basics basics =
      new Basics() {
        @Override
        public Context<BorrowBook, ResponseDirective> バックエンドは貸し出しを記録する(
            BookId bookId, MemberId memberId) { … }
      };

  public final Alternatives alternatives = new Alternatives() { … };
}

// 道具が毎回作る
public final class BorrowBookDelegate implements ScenarioDelegate<BorrowBook, ResponseDirective> {
  public interface Basics { … }
  public interface Alternatives { … }
  public static final class Endpoints { … } // 中に interface Basics／Alternatives と、public final の欄
  public static final class Unauthorized { … } // 同じ。メソッドは default で null

  public BorrowBookDelegate(Function<Actor, BorrowBookBehavior> create) { … }

  @Override
  public Context<BorrowBook, ResponseDirective> next(Context<BorrowBook, ResponseDirective> to, Actor actor) {
    var b = of(actor); // アクターが同じあいだは、同じものを使う
    return switch (to.scene()) {
      case BorrowBook.Basics.バックエンドは貸し出しを記録する(var bookId, var memberId) ->
          b.basics.バックエンドは貸し出しを記録する(bookId, memberId);
      …
    };
  }
  // validateEntry → b.endpoints.<コース>.<シーン>(raw)、unauthorized → b.unauthorized.<コース>.<シーン>()
}
```

比べた案: 改める前の形（手書きが生成の抽象クラスを継ぎ、コースごとの static な入れ子のクラスを、コンストラクタで渡す。アクターは引数）。その形は、入れ子の中から、外の `deps`、アクター、助けを使えない（Java は、親のコンストラクタに渡す所で、自分のインスタンスに触れない）。改めた形は、道具の作るクラスが、手書きのクラスの欄を、名前でじかに読む。欄を書き忘れたときの誤りは、道具の作ったファイルに出る（コンパイルで止まるのは同じ。骨組みは、道具が作る）。

確かめたこと: 小さな写し（型は仮のもの）を、JDK 25 でコンパイルして流した（`-Xlint:all` で警告なし）。同じ名前のシーンを 2 つのコースに置き、両方に入口。助けが、入口と 2 つのコースから使え、アクターを見られる。権限の行き先は、書いたシーンだけゴール、書かなければ null。本物の型と合わせたコンパイルは、実装のときに行う。

案として決めた所: シーンの無いまとまりは、作らない（alternatives に入口が無ければ `Endpoints.Alternatives` は無い。入口が 1 つも無いユースケースには、`endpoints` と `unauthorized` の欄が無い）。道具の作るクラスの名前は `<Usecase>Delegate`（前の `<Usecase>BehaviorBase` は、無くなる）。手書きは、アクターが同じあいだ、1 つを使い回す。

robustive-java の答え（2026-12-21。そちらがコードと SPEC を読んで確かめた事実）: 1 回の `interactedBy`／`progress` の中では、アクターは 1 人。呼び出しをまたぐと、同じ Usecase に、違うアクターが来ることがある（`progress(actorA)` のあと `interactedBy(actorB)`）。1 つの Usecase を、2 つのスレッドから同時に進めない、が決まり（ライブラリは、確かめない）。`Supplier` が同じ 1 つを返すように書かれると、その 1 つに、別々の要求が同時に来る。→ 道具の作るクラスは、来たアクターが、持っているものと違えば（同じインスタンスでなければ）作り直し、取り出したものを局所変数で使う（欄を読み直さない）。道具の作る `Delegates` は、毎回 new する `Supplier` を渡す。
