# Java の書き方の決まり（robustive-harness-ts で図を作る、バックエンドの振る舞い）

この文は、robustive-harness-ts が、バックエンドが Java のプロダクトで、Java の振る舞いから、ロバストネス図の線を作るときに、何を手がかりにするかを書いたもの。読み手は、コードを書く人と、エージェント。書く前に読む。フロント（TypeScript）の決まりは、別の文（`robustive-typescript.md`）。

- robustive-harness-ts は、Java を、実行も、コンパイルもせず、文字の並びとして読む。注釈と、文字のリテラルの中は、読まない。決まりの外の書き方は、コンパイルも試験も通るのに、図の線が欠けるか、警告になる。
- 読めない書き方に、読み手を合わせない。コードを、シナリオに合う形に直す。効率や共通化より、シナリオのとおりに読めることを取る。
- **警告は、`check` が落とさなくても、直す。**
- 図は、フロントの TypeScript から読んだ線と、この文の決まりで書いた Java から読んだ線を、足し合わせて作る。

## すすめる流れ

使い方の想定は、Boilerplate を元に、機能（≒ ユースケース）を 1 つずつ足しながら作っていくこと。機能を 1 つ足すときは、次の順で進める。

1. 人が、こんな機能が欲しい、と言う。
2. エージェントが、シナリオ（基本コース、代替コース）を書く。
3. エージェントが、シナリオを Scenes（TypeScript の定義）に落とす。分岐（あるシーンの次が、どのシーンか）は、定義の注記 `@next` で補う（`robustive-typescript.md` の決まり 10）。分岐の正は、この注記。
4. エージェントが `visualize` する。図（SVG）ができる。画面がまだ無いことによる赤（呼び出し箇所なし）は、許す（未実装なので）。
5. エージェントが、ドラフトで PR を書く（ロバストネス図を貼って、人が確かめられるようにする）。人が、ロバストネス図を確かめる（コードは、まだ 1 行も無い）。
6. エージェントが `scaffold` する。behavior、choreography、試験（spec）ができる（バックエンドは、Java の振る舞いの骨組み `<Usecase>Behavior` と、その試験 `<Usecase>BehaviorTest`）。
7. エージェントが、Java の振る舞い（`<Usecase>Behavior`）を実装する。次のシーンへの return の行き先は、定義の `@next` に合わせる（決まり 7）。
8. エージェントが、試験を書く。
9. エージェントが、PR をひらく（ドラフトを外す）。`check` で、定義と、図と、実装を、比べておく。警告が無いことを目指す。ふつうでない入口は、人を交えて、設定のファイルで解く。
10. 人が、PR で、ロバストネス図とコードを見る。
11. 人が、マージする。

## 決まりの一覧

| # | 決まり | 見る検査 |
| --- | --- | --- |
| 1 | シーンの処理を書くメソッドの名前は、シーンの名前のまま。入口は `入口_<シーン>` | Java のコンパイル（生成の抽象クラスが、名前を強いる） |
| 2 | 手で書くクラスは、`<Usecase>Behavior extends <Usecase>BehaviorBase`。間に、手で書く親を挟まない | 読めなかった式 |
| 3 | シーンは、ユースケースの名前を付けて、`new <Usecase>.<シーン>(…)` と作る | 読めなかった式 |
| 4 | シーンを作るのは、その振る舞いのクラスの、シーンのメソッドの中か、そこから呼ぶ、同じクラスのメソッドの中だけ | 読めなかった式 |
| 5 | シーンを作るのは、次へ進むためだけ | 文だけ |
| 6 | 手伝いは、メソッドで書く。ラムダを、フィールドに入れない | 読めなかった式 |
| 7 | 雛形のガワ（`throw new NotImplementedYet("…")`）は、次のシーンへの return に書き換える。return の行き先は、定義の `@next` に合わせる。印の文字は、書き換えるまで、形を変えない | `check` が数える印、`check` が落とす、次のシーンの食い違い |
| 8 | 手で書く振る舞いは、入れ子の型 `Deps` と、`Deps` を 1 つ受ける public のコンストラクタを持つ（骨組みの形のまま） | Java のコンパイル（生成の `BehaviorDelegates` が、この形で作る） |

「読めなかった式」は、`visualize`、`update`、`check` の終わりに出る、「読めなかった、シーンを作る式」の一覧。1 件に、ファイルと行、作っているシーン、理由、直し方が出る。Java の理由は、次の 4 つ。

| 理由 | 意味 |
| --- | --- |
| ユースケースの名前を付けずに、シーンを作っている | `new <シーン>(…)` と書いている（入れ子の record を import している） |
| 振る舞いのクラスの外 | `<Usecase>Behavior extends <Usecase>BehaviorBase` の外（手伝いのクラス、間に挟んだ親など）で作っている |
| 振る舞いのクラスの、フィールド（ラムダなど）の中 | フィールドの初めの値（ラムダなど）の中で作っている |
| どのシーンのメソッドからも、たどれないメソッドの中 | 振る舞いのクラスの中だが、シーンのメソッドから、たどれない所（コンストラクタなど）で作っている |

## 読み手が見るもの

- **ユースケース**: `class <Usecase>Behavior extends <Usecase>BehaviorBase`。`<Usecase>` は、ユースケースの名前の頭を大文字にしたもの（`bookRoom` → `BookRoom`）。
- **処理の鍵**: メソッドの名前。シーンの名前のままのメソッド（X）と、入口のメソッド（`入口_X`）を、シーン X の処理として読む。
- **次のシーン**: その中の `new <Usecase>.<シーン>(`。コースは、定義から引く。「X から、そのシーンへ」の線になる。入口のメソッドが、X 自身を作るのは、線にしない。
- **同じクラスのメソッド**: 処理の中に、同じクラスのメソッドの名前が出ていれば、その中も、たどる（呼び出し `f(…)`、`this.f(…)`、メソッドの参照 `this::f`、`<Usecase>Behavior::f`）。同じメソッドは、2 度たどらない。
- **流れは、見ない**。条件つきの return も、ラムダの中も、全部、線になる。

## 例の題材

例は、会議室を予約するアプリ。ユースケースは 1 つ。

- `facility.bookRoom`: 利用者が、会議室と時間を選んで、予約する。空いていなければ、空いている部屋を探して並べる。

定義（TypeScript の Scenes）から、`robustive scaffold` が、シーンの型（`BookRoom`。シーンは、その中の record）と、振る舞いの抽象クラス（`BookRoomBehaviorBase`。実行の仕組みの `ScenarioDelegate` を実装する。シーンごとの abstract のメソッド、入口の値の読み手、`just`、`withStatus` など）を作る。例は、そのあとに、手で書く層（`BookRoomBehavior`）を書いたもの。手で書くクラスのコンストラクタは、口の束（`Deps`）だけを受ける。アクターは、シーンごとのメソッドの引数で来る（実行の仕組みの `Actor`。設定の `code.java.actorType` を書いたプロダクトでは、その型に狭めたもの）。枠の `authorize` は final（権限の確かめは、アクターの `isAuthorizedTo`。手で書く層で、上書きしない）。例のファイルの道は、手で書く層のフォルダからのもの。

例の前の `<!-- example: … -->` の行は、robustive-harness-ts の試験が、例を取り出して、読み手に流すための印。例を写すときは、要らない。

<!-- example: shared common src/domain/usecases/facility/bookRoom.ts -->
```ts
import { empty, withValues, type Scenes } from "@robustive/robustive-ts"

/** 会議室を予約する */
export const BookRoomScenes = {
  basics: {
    ユーザは会議室を選ぶ: withValues<{ roomId: string; slot: string }>(),
    バックエンドは空きを確かめる: withValues<{ roomId: string; slot: string }>(),
    空いている場合_バックエンドは予約を記録する: withValues<{ roomId: string; slot: string }>()
  },
  alternatives: {
    埋まっている場合_バックエンドは空いている部屋を探す: withValues<{ slot: string }>()
  },
  goals: {
    フロントエンドは予約の完了を表示する: withValues<{ reservationId: string }>(),
    埋まっている場合_フロントエンドは空いている部屋を並べる: withValues<{ roomIds: string[] }>(),
    部屋が無い場合_フロントエンドは部屋が無いことを伝える: empty
  }
} satisfies Scenes
export type BookRoomScenes = typeof BookRoomScenes
```

## 1. シーンの処理を書くメソッドの名前は、シーンの名前のまま

### 理由

読み手は、メソッドの名前で、どのシーンの処理かを決める。シーンの名前のままのメソッド（`バックエンドは空きを確かめる`）と、入口のメソッド（`入口_バックエンドは空きを確かめる`）が、そのシーンの処理。

生成の抽象クラス（`<Usecase>BehaviorBase`）が、この名前の abstract のメソッドを持つので、名前を変えると、コンパイルが通らない。処理を、別の名前のメソッドに分けるのは、よい（シーンのメソッドから呼べば、読み手が、たどる。決まり 4）。

入口のメソッドは、入るシーンの処理として読む。入口のメソッドが、そのシーン自身を作るのは、線にしない。入口で、値が読めずに、ゴールへ行くなら、「そのシーンから、ゴールへ」の線になる。

### よい例

決まり 2、3、4、6 のよい例を兼ねる。基本コースの次のシーンへ、条件で代替コースへ、ゴールへ、の線が読める。手伝い（`noRoom`）は、同じクラスのメソッドで書き、メソッドの参照（`this::noRoom`）と、呼び出し（`noRoom()`）で使う。

<!-- example: scene-methods good behaviors/facility/BookRoomBehavior.java -->
```java
package example.application.behaviors.facility;

import example.domain.usecases.ResponseDirective;
import example.domain.usecases.facility.BookRoom;
import io.github.robustive.Actor;
import io.github.robustive.Context;
import java.util.List;

public final class BookRoomBehavior extends BookRoomBehaviorBase {

  /** 部屋の口 */
  public interface Rooms {
    boolean isFree(String roomId, String slot);

    String reserve(String roomId, String slot);

    List<String> freeRooms(String slot);
  }

  /** 口の束 */
  public record Deps(Rooms rooms) {}

  private final Deps deps;

  public BookRoomBehavior(Deps deps) {
    this.deps = deps;
  }

  @Override
  protected Context<BookRoom, ResponseDirective> 入口_バックエンドは空きを確かめる(
      入口の値_バックエンドは空きを確かめる raw, Actor actor) throws Exception {
    return raw.roomId()
        .flatMap(
            roomId ->
                raw.slot().map(slot -> just(new BookRoom.バックエンドは空きを確かめる(roomId, slot))))
        .orElseGet(this::noRoom);
  }

  @Override
  protected Context<BookRoom, ResponseDirective> バックエンドは空きを確かめる(
      BookRoom.バックエンドは空きを確かめる scene, Actor actor) throws Exception {
    if (deps.rooms().isFree(scene.roomId(), scene.slot())) {
      return just(new BookRoom.空いている場合_バックエンドは予約を記録する(scene.roomId(), scene.slot()));
    }
    return just(new BookRoom.埋まっている場合_バックエンドは空いている部屋を探す(scene.slot()));
  }

  @Override
  protected Context<BookRoom, ResponseDirective> 空いている場合_バックエンドは予約を記録する(
      BookRoom.空いている場合_バックエンドは予約を記録する scene, Actor actor) throws Exception {
    String reservationId = deps.rooms().reserve(scene.roomId(), scene.slot());
    return just(new BookRoom.フロントエンドは予約の完了を表示する(reservationId));
  }

  @Override
  protected Context<BookRoom, ResponseDirective> 埋まっている場合_バックエンドは空いている部屋を探す(
      BookRoom.埋まっている場合_バックエンドは空いている部屋を探す scene, Actor actor) throws Exception {
    List<String> free = deps.rooms().freeRooms(scene.slot());
    return free.isEmpty()
        ? noRoom()
        : just(new BookRoom.埋まっている場合_フロントエンドは空いている部屋を並べる(free));
  }

  /** 部屋が無いことを伝える（手伝いは、同じクラスのメソッド） */
  private Context<BookRoom, ResponseDirective> noRoom() {
    return withStatus(new BookRoom.部屋が無い場合_フロントエンドは部屋が無いことを伝える(), 404);
  }
}
```

### 見る検査

Java のコンパイル（生成の抽象クラスの、abstract のメソッド）。

## 2. 手で書くクラスは、生成の抽象クラスを、直に継ぐ

### 理由

読み手は、`class <Usecase>Behavior extends <Usecase>BehaviorBase` を見て、そのクラスが、どのユースケースの振る舞いかを決める。間に、手で書く親を挟むと（`extends AuditedBookRoom`）、どのユースケースの振る舞いか、決まらない。そのクラスで作るシーンは、どれも、振る舞いのクラスの外で作ったものになる。

共通の仕組み（記録、確かめ）は、口（`Deps` の中の interface）に置き、親のクラスに置かない。

### よい例

決まり 1 の例（`public final class BookRoomBehavior extends BookRoomBehaviorBase`）。

### 悪い例

間に、手で書く親を挟む（理由: 振る舞いのクラスの外）。

<!-- example: parent-between bad behaviors/facility/AuditedBookRoom.java -->
```java
package example.application.behaviors.facility;

/** 手で書いた、共通の親（記録を足す） */
public abstract class AuditedBookRoom extends BookRoomBehaviorBase {

  protected void audit(String what) {
    System.out.println(what);
  }
}
```

<!-- example: parent-between bad behaviors/facility/BookRoomBehavior.java -->
```java
package example.application.behaviors.facility;

import example.domain.usecases.ResponseDirective;
import example.domain.usecases.facility.BookRoom;
import io.github.robustive.Actor;
import io.github.robustive.Context;

public final class BookRoomBehavior extends AuditedBookRoom {

  @Override
  protected Context<BookRoom, ResponseDirective> 空いている場合_バックエンドは予約を記録する(
      BookRoom.空いている場合_バックエンドは予約を記録する scene, Actor actor) throws Exception {
    audit(scene.roomId());
    return just(new BookRoom.フロントエンドは予約の完了を表示する("r-1"));
  }
}
```

### 見る検査

読めなかった式（警告）。

## 3. シーンは、ユースケースの名前を付けて作る

### 理由

読み手は、`new <Usecase>.<シーン>(` の `<Usecase>` で、どのユースケースのシーンかを決める。入れ子の record を import して、`new <シーン>(` と書くと、どのユースケースのシーンか、字面から決まらない。線にならない。

シーンの引数の、入れ子の record（`<Usecase>.<シーン>.<項目>`）は、シーンではないので、どう書いてもよい。

### よい例

決まり 1 の例（`new BookRoom.フロントエンドは予約の完了を表示する(reservationId)`）。

### 悪い例

入れ子の record を import して、名前を付けずに作る（理由: ユースケースの名前を付けずに、シーンを作っている）。

<!-- example: nested-record-import bad behaviors/facility/BookRoomBehavior.java -->
```java
package example.application.behaviors.facility;

import example.domain.usecases.ResponseDirective;
import example.domain.usecases.facility.BookRoom;
import example.domain.usecases.facility.BookRoom.フロントエンドは予約の完了を表示する;
import io.github.robustive.Actor;
import io.github.robustive.Context;

public final class BookRoomBehavior extends BookRoomBehaviorBase {

  @Override
  protected Context<BookRoom, ResponseDirective> 空いている場合_バックエンドは予約を記録する(
      BookRoom.空いている場合_バックエンドは予約を記録する scene, Actor actor) throws Exception {
    return just(new フロントエンドは予約の完了を表示する("r-1"));
  }
}
```

### 見る検査

読めなかった式（警告）。

## 4. シーンを作るのは、その振る舞いのクラスの中だけ

### 理由

読み手は、シーンのメソッドの中と、そこから、たどれる、同じクラスのメソッドの中で作るシーンだけを、線にする。次の所で作るシーンは、どのシーンから来るかが、決まらない。線が欠ける。

- 振る舞いのクラスの外（共通の手伝いのクラス、ほかのユースケースの振る舞いのクラス）
- 振る舞いのクラスの中でも、シーンのメソッドから、たどれない所（コンストラクタ、初めの処理のブロック、どこからも呼ばないメソッド）

同じクラスの private のメソッドは、よい。共通にしてよいのは、確かめの関数など、シーンを作らない所だけ。共通化は、捨てる。同じ形が、いくつかの振る舞いに出てよい。

### よい例

決まり 1 の例（手伝い `noRoom` は、同じクラスのメソッドで、シーンのメソッドから呼ぶ）。

### 悪い例

共通の手伝いのクラスで、作る（理由: 振る舞いのクラスの外）。

<!-- example: helper-class bad behaviors/facility/RoomReplies.java -->
```java
package example.application.behaviors.facility;

import example.domain.usecases.facility.BookRoom;

/** 共通の手伝い（シーンを作ってしまっている） */
final class RoomReplies {

  private RoomReplies() {}

  static BookRoom noRoom() {
    return new BookRoom.部屋が無い場合_フロントエンドは部屋が無いことを伝える();
  }
}
```

<!-- example: helper-class bad behaviors/facility/BookRoomBehavior.java -->
```java
package example.application.behaviors.facility;

import example.domain.usecases.ResponseDirective;
import example.domain.usecases.facility.BookRoom;
import io.github.robustive.Actor;
import io.github.robustive.Context;

public final class BookRoomBehavior extends BookRoomBehaviorBase {

  @Override
  protected Context<BookRoom, ResponseDirective> 埋まっている場合_バックエンドは空いている部屋を探す(
      BookRoom.埋まっている場合_バックエンドは空いている部屋を探す scene, Actor actor) throws Exception {
    return just(RoomReplies.noRoom());
  }
}
```

コンストラクタで、先に作っておく（理由: どのシーンのメソッドからも、たどれないメソッドの中）。

<!-- example: scene-in-constructor bad behaviors/facility/BookRoomBehavior.java -->
```java
package example.application.behaviors.facility;

import example.domain.usecases.ResponseDirective;
import example.domain.usecases.facility.BookRoom;
import io.github.robustive.Actor;
import io.github.robustive.Context;

public final class BookRoomBehavior extends BookRoomBehaviorBase {

  private final BookRoom.部屋が無い場合_フロントエンドは部屋が無いことを伝える noRoom;

  public BookRoomBehavior() {
    this.noRoom = new BookRoom.部屋が無い場合_フロントエンドは部屋が無いことを伝える();
  }

  @Override
  protected Context<BookRoom, ResponseDirective> 埋まっている場合_バックエンドは空いている部屋を探す(
      BookRoom.埋まっている場合_バックエンドは空いている部屋を探す scene, Actor actor) throws Exception {
    return withStatus(noRoom, 404);
  }
}
```

### 見る検査

読めなかった式（警告）。

## 5. シーンを作るのは、次へ進むためだけ

### 理由

読み手は、流れを見ない。処理の中で作ったシーンは、return するかどうかに関わらず、全部、線になる。比べるため、記録のため、試験の値のために作ると、進まない先への、嘘の線になる。

シーンを作るのは、`just`、`withStatus`、`withDirective` に渡して、次へ進む所だけにする。

### 悪い例

記録のために、作る（線「空きを確かめる → 部屋が無いことを伝える」が、嘘になる）。

```java
  @Override
  protected Context<BookRoom, ResponseDirective> バックエンドは空きを確かめる(
      BookRoom.バックエンドは空きを確かめる scene, Actor actor) throws Exception {
    deps.log().info(new BookRoom.部屋が無い場合_フロントエンドは部屋が無いことを伝える().toString());
    return just(new BookRoom.空いている場合_バックエンドは予約を記録する(scene.roomId(), scene.slot()));
  }
```

### 見る検査

文だけ。

## 6. 手伝いは、メソッドで書く

### 理由

読み手は、メソッドの名前が出ていれば、その中を、たどる。フィールドに入れたラムダは、メソッドではないので、たどらない。そこで作るシーンは、線にならない。

手伝いは、同じクラスの private のメソッドで書き、呼ぶか、メソッドの参照（`this::f`）で渡す。

### よい例

決まり 1 の例（`noRoom` は、メソッド）。

### 悪い例

ラムダを、フィールドに入れる（理由: 振る舞いのクラスの、フィールドの中）。

<!-- example: field-lambda bad behaviors/facility/BookRoomBehavior.java -->
```java
package example.application.behaviors.facility;

import example.domain.usecases.ResponseDirective;
import example.domain.usecases.facility.BookRoom;
import io.github.robustive.Actor;
import io.github.robustive.Context;
import java.util.function.Supplier;

public final class BookRoomBehavior extends BookRoomBehaviorBase {

  private final Supplier<Context<BookRoom, ResponseDirective>> noRoom =
      () -> withStatus(new BookRoom.部屋が無い場合_フロントエンドは部屋が無いことを伝える(), 404);

  @Override
  protected Context<BookRoom, ResponseDirective> 埋まっている場合_バックエンドは空いている部屋を探す(
      BookRoom.埋まっている場合_バックエンドは空いている部屋を探す scene, Actor actor) throws Exception {
    return noRoom.get();
  }
}
```

### 見る検査

読めなかった式（警告）。

## 7. 雛形のガワは、次のシーンへの return に書き換える

### 理由

`robustive scaffold` が作る振る舞いの骨組み（`<Usecase>Behavior`）は、メソッドごとの、ガワだけ。ガワは、決まった形の例外を投げる: シーンのメソッドは `throw new NotImplementedYet("<ドメイン>.<ユースケース>.<コース>.<シーン>")`、入口のメソッドは `throw new NotImplementedYet("<ドメイン>.<ユースケース>.endpoints.<コース>.<シーン>")`（実行の仕組みが、流したときの失敗に付ける場所と、同じ形）。

- ガワの `throw` を、次のシーンへの return（決まり 3 と 4 の形）に書き換える。
- 骨組みには、`scaffold` が、印の行の前に、そのメソッドから進む先を、コードの形の注釈で書いておく（定義の、基本コースの並びの次と `@next` から。TypeScript のガワと同じ決まり）。見出しは、進む先が 1 つなら `// 次のシーン:`、2 つ以上なら `// 次のシーン（条件を書いて、どれかへ進む）:`。その下に、`//   return just(new <Usecase>.<シーン>(…));` の行（行き先が、フロントのシーンでも、同じ形）。入口のメソッドは、入口のシーンそのものへ進む 1 行。
- 書き換え方: 注釈を外し、条件と値を書いて、印の行を消す。行き先は、注釈にある（定義から書き写さなくてよい）。注釈を残したまま、印の行だけを消さない。

  ```java
  // scaffold が作った骨組み（定義に @next 埋まっている場合_バックエンドは空いている部屋を探す を書いたとき）
  @Override
  protected Context<BookRoom, ResponseDirective> バックエンドは空きを確かめる(
      BookRoom.バックエンドは空きを確かめる scene, Actor actor) throws Exception {
    // 次のシーン（条件を書いて、どれかへ進む）:
    //   return just(new BookRoom.空いている場合_バックエンドは予約を記録する(…));
    //   return just(new BookRoom.埋まっている場合_バックエンドは空いている部屋を探す(…));
    throw new NotImplementedYet("facility.bookRoom.basics.バックエンドは空きを確かめる");
  }

  // 書き換えたもの（注釈を外し、条件と値を書いて、印の行を消した）
  @Override
  protected Context<BookRoom, ResponseDirective> バックエンドは空きを確かめる(
      BookRoom.バックエンドは空きを確かめる scene, Actor actor) throws Exception {
    if (deps.rooms().isFree(scene.roomId(), scene.slot())) {
      return just(new BookRoom.空いている場合_バックエンドは予約を記録する(scene.roomId(), scene.slot()));
    }
    return just(new BookRoom.埋まっている場合_バックエンドは空いている部屋を探す(scene.slot()));
  }
  ```

- 分岐（代替コースへ行く所、ゴールへ行く所）は、定義の `@next` で書く（`robustive-typescript.md` の決まり 10）。return の行き先は、`@next` に合わせる。読み手は、return からも、線を引く（`@next` の線と、足し合わせる）。
- 印の文字は、書き換えるまで、形を変えない。文を言い換えない。別の例外に包まない。メソッドや定数に切り出さない。`check` は、この形のものだけを数える。形を変えると、書き忘れが、見えなくなる。
- 書き終えたメソッドには、印を残さない。

流れ: 定義（`@next`）から図を作り、人が、図でレビューする。そのあとで、雛形を作り、ガワに return を書き入れる（すすめる流れ）。

### よい例

決まり 1 の例（どのメソッドも、次のシーンへの return に書き換えてある）。

### 悪い例

ガワのまま（印が残る。`check` が、まだ書いていない所として数える。入口のメソッドの印と、そのシーンのメソッドの印は、別に数える。注釈の中の return は、読まないので、シーンの間の線は、出ない）。

<!-- example: shell-left bad behaviors/facility/BookRoomBehavior.java -->
```java
package example.application.behaviors.facility;

import example.domain.usecases.ResponseDirective;
import example.domain.usecases.facility.BookRoom;
import io.github.robustive.Actor;
import io.github.robustive.Context;
import io.github.robustive.NotImplementedYet;

public final class BookRoomBehavior extends BookRoomBehaviorBase {

  @Override
  protected Context<BookRoom, ResponseDirective> 入口_バックエンドは空きを確かめる(
      入口の値_バックエンドは空きを確かめる raw, Actor actor) throws Exception {
    // 次のシーン:
    //   return just(new BookRoom.バックエンドは空きを確かめる(…));
    throw new NotImplementedYet("facility.bookRoom.endpoints.basics.バックエンドは空きを確かめる");
  }

  @Override
  protected Context<BookRoom, ResponseDirective> バックエンドは空きを確かめる(
      BookRoom.バックエンドは空きを確かめる scene, Actor actor) throws Exception {
    // 次のシーン:
    //   return just(new BookRoom.空いている場合_バックエンドは予約を記録する(…));
    throw new NotImplementedYet("facility.bookRoom.basics.バックエンドは空きを確かめる");
  }

  @Override
  protected Context<BookRoom, ResponseDirective> 空いている場合_バックエンドは予約を記録する(
      BookRoom.空いている場合_バックエンドは予約を記録する scene, Actor actor) throws Exception {
    throw new NotImplementedYet("facility.bookRoom.basics.空いている場合_バックエンドは予約を記録する");
  }

  @Override
  protected Context<BookRoom, ResponseDirective> 埋まっている場合_バックエンドは空いている部屋を探す(
      BookRoom.埋まっている場合_バックエンドは空いている部屋を探す scene, Actor actor) throws Exception {
    throw new NotImplementedYet("facility.bookRoom.alternatives.埋まっている場合_バックエンドは空いている部屋を探す");
  }
}
```

印の形を変える（`check` が数えない。書き忘れが、見えなくなる）。上から、文を言い換えたもの、別の例外に包んだもの、定数に切り出したもの、メソッドに切り出したもの。

<!-- example: shell-mark-changed bad behaviors/facility/BookRoomBehavior.java -->
```java
package example.application.behaviors.facility;

import example.domain.usecases.ResponseDirective;
import example.domain.usecases.facility.BookRoom;
import io.github.robustive.Actor;
import io.github.robustive.Context;
import io.github.robustive.NotImplementedYet;

public final class BookRoomBehavior extends BookRoomBehaviorBase {

  private static final String CHECKING = "facility.bookRoom.basics.バックエンドは空きを確かめる";

  @Override
  protected Context<BookRoom, ResponseDirective> 入口_バックエンドは空きを確かめる(
      入口の値_バックエンドは空きを確かめる raw, Actor actor) throws Exception {
    throw new NotImplementedYet("まだ: 空きを確かめる");
  }

  @Override
  protected Context<BookRoom, ResponseDirective> バックエンドは空きを確かめる(
      BookRoom.バックエンドは空きを確かめる scene, Actor actor) throws Exception {
    throw new IllegalStateException("NotImplementedYet: facility.bookRoom.basics.バックエンドは空きを確かめる");
  }

  @Override
  protected Context<BookRoom, ResponseDirective> 空いている場合_バックエンドは予約を記録する(
      BookRoom.空いている場合_バックエンドは予約を記録する scene, Actor actor) throws Exception {
    throw new NotImplementedYet(CHECKING);
  }

  @Override
  protected Context<BookRoom, ResponseDirective> 埋まっている場合_バックエンドは空いている部屋を探す(
      BookRoom.埋まっている場合_バックエンドは空いている部屋を探す scene, Actor actor) throws Exception {
    throw notYet("埋まっている場合_バックエンドは空いている部屋を探す");
  }

  private static NotImplementedYet notYet(String scene) {
    return new NotImplementedYet("facility.bookRoom.alternatives." + scene);
  }
}
```

### 見る検査

`check` が数える印。`check` は、残っている印を、ユースケースごとに、一覧で言う（`まだ書いていない: <コース>/<シーン>（<ファイル>）`。入口の印は `まだ書いていない: <コース>/<シーン> の入口（<ファイル>）`）。落とすのは、`check --strict` のときだけ。数えるのは、上の形のまま、ドメイン、ユースケース、コース、シーンが、定義に合うもの（そのコースに、そのシーンがある）だけ。 Java の振る舞いの return の行き先も、TypeScript の線と足し合わせてから、定義の次のシーン（basics の並びの次と `@next`）と比べ、食い違いは、`check` が、`--strict` でなくても落とす（`robustive-typescript.md` の決まり 12。比べない場合も、同じ）。

## 8. 手で書く振る舞いは、`Deps` を 1 つ受けて作る

### 理由

`robustive scaffold` は、振る舞いの表（`BehaviorDelegates`。生成のフォルダの `<basePackage>.application.behaviors` の中）を作る。ユースケースごとの依存（`<Usecase>Behavior.Deps`）を並べた record から、`new <Usecase>Behavior(deps)` で振る舞いを作り、`R.Delegates` を組み立てる。組み立ての所は、`BehaviorDelegates.of(new BehaviorDelegates.Deps(…))` を呼ぶ。

そのため、手で書く振る舞い（`<Usecase>Behavior`）は、骨組みの形のまま、入れ子の型 `Deps` と、`Deps` を 1 つ受ける public のコンストラクタを持つ。使う口は、`Deps` の部品に足す。依存が無ければ、`Deps` は空の record（`public record Deps() {}`）のまま残す。コンストラクタの引数を足したり、`Deps` の名前を変えたりしない（生成の `BehaviorDelegates` が、コンパイルで落ちる）。

### よい例

決まり 1 の例（`public record Deps(Rooms rooms) {}` と、`public BookRoomBehavior(Deps deps)`）。

### 悪い例

口を、コンストラクタの引数に、直に並べる（`BehaviorDelegates` の `new BookRoomBehavior(deps.facility().bookRoom())` が、コンパイルで落ちる）。

```java
  public BookRoomBehavior(Rooms rooms, Clock clock) {
    this.rooms = rooms;
    this.clock = clock;
  }
```

### 見る検査

Java のコンパイル（生成の `BehaviorDelegates`）。
