# 042 シーンの名前は、シナリオ全体で 1 つだけ。Java の手で書く振る舞いは、コースで分けない

- 日付: 2026-12-22
- SPEC: 4.7 節、4.11 節、8.7 節
- 改めるもの: [041](041-java-behavior-nested-by-course.md) の「コースごとに分ける」と、追記の「定義の `@next` に、コースを書ける」

## きっかけ

041 では、同じ名前のシーンを 2 つのコース（basics と alternatives）に置けるように、Java の手で書く振る舞いを、コースごとの欄（`basics`、`alternatives`）に分けた。残りの作業として、道具の全部（図、`check`、TypeScript の雛形、定義の `@next`）を、コースつきでシーンを見分けるように直す、が残っていた。

調べると、道具の中でシーンを名前だけで指している所は多く（`@next`、コードから読んだ線、`check` の食い違い、試験の道筋、雛形の注釈）、TypeScript の behavior の表（prototype-boilerplate、Inspector）は、basics と alternatives の処理を、名前だけで平らに並べていて、同じ名前を置けない。

## 比べた案

- ア: 道具の中を全部コースつきにし、TypeScript で書けない組だけ誤りにする。
- イ: TypeScript の behavior の表も、コースごとの入れ子にする（プロダクトの全部の behavior の書き直し）。
- ウ: **同じ名前のシーンは、シナリオ全体で 1 つだけ、と決める**（同じ名前を 2 つ置くことを、やめる）。

## 決めたこと（ユーザーの決定）

ウ。

1. ロバストネス図の上で、同じ名前のシーンは、basics、alternatives にかかわらず、同じ処理を行うもの。だから、シナリオ全体で 1 つしか置けない（goals も含めて、3 つのコースを通して 1 つ）。
2. 代替コースのシーンが、基本コースのシーンへつながることは、ある（合流）。
3. 同じ名前にできるのは、同じ処理だけ。「バックエンドはデータを保存する」を、「売上データを保存する」と「仕入れデータを保存する」で共通にすることは、できない。「バックエンドは売上データを保存する」「バックエンドは仕入れデータを保存する」と、書き分ける。道具が、これを強いる（同じ名前を 2 つのコースに置いた定義は、定義の誤り）。
4. Java の手で書く振る舞いの中は、`basics`、`alternatives` で分けない（TypeScript の behavior と同じに、平ら）。欄は `endpoints`、`unauthorized`、`scenes` の 3 つ。

```java
public final class BorrowBookBehavior {
  public BorrowBookBehavior(Deps deps, Actor actor) { … }

  public final Endpoints endpoints =
      new Endpoints() {
        @Override
        public Context<BorrowBook, ResponseDirective> バックエンドは貸し出しを記録する(
            入口の値_バックエンドは貸し出しを記録する raw) { … }
      };

  public final Unauthorized unauthorized = new Unauthorized() {};

  public final Scenes scenes =
      new Scenes() {
        @Override
        public Context<BorrowBook, ResponseDirective> バックエンドは貸し出しを記録する(BookId bookId) { … }

        @Override
        public Context<BorrowBook, ResponseDirective> 貸し出し中の場合_バックエンドは予約を受け付ける(
            BookId bookId, MemberId memberId, Availability availability) { … }
      };
}
```

## 理由

- 図の上で、名前が同じなら同じもの、と読める。名前だけで、シーンが 1 つに決まる（`@next` に、コースを書く書き方が要らない）。
- TypeScript の behavior の表（名前で平ら）と、Java の手書きが、同じ形になる。プロダクトの TypeScript を、書き直さなくてよい。
- 道具の中を、コースつきに直す大きな作業が、要らなくなる。

## そのままのもの

- シーンを作る式は、コースつき（Java の `new <Usecase>.<コース>.<シーン>(…)`、TypeScript の `scenario.<コース>.<シーン>(…)`）。実行の仕組み（robustive-ts、robustive-java）の型の形。
- `static authorizations` の、コースごとの並び。
- 041 の、ほかの決定（何も継がないクラス、アクターはコンストラクタ、値はばらして受ける、権限の行き先は入口のあるシーンだけ、入口の戻りは `Context`）。
- 実行の仕組み（robustive-ts、robustive-java）は、コースが違えば同じ名前を置ける。置けなくするのは、道具の決まり。
