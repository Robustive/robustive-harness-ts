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
3. エージェントが、シナリオを Scenes（TypeScript の定義）に落とす。シーンの名前は、シナリオ全体（basics、alternatives、goals を通して）で 1 つだけ。同じ名前は、同じ処理。処理が違えば、名前を書き分ける（「バックエンドは売上データを保存する」「バックエンドは仕入れデータを保存する」。同じ名前を 2 つのコースに置くと、道具が、定義の誤りとして言う）。分岐（あるシーンの次が、どのシーンか）は、定義の注記 `@next` で補う（`robustive-typescript.md` の決まり 10）。分岐の正は、この注記。だれが始められるかは、Scenario のクラスの `static authorizations` に書く（`robustive-typescript.md` の決まり 13）。
4. エージェントが `visualize` する。図（SVG）ができる。画面がまだ無いことによる赤（呼び出し箇所なし）は、許す（未実装なので）。
5. エージェントが、ドラフトで PR を書く（ロバストネス図を貼って、人が確かめられるようにする）。人が、ロバストネス図を確かめる（コードは、まだ 1 行も無い）。
6. エージェントが `scaffold` する。behavior、choreography、試験（spec）ができる（バックエンドは、Java の振る舞いの骨組み `<Usecase>Behavior` と、その試験 `<Usecase>BehaviorTest`）。
7. エージェントが、Java の振る舞い（`<Usecase>Behavior`）を実装する。次のシーンへの return の行き先は、定義の `@next` に合わせる（決まり 7）。ユースケースを足したら、依存の組み立て（`implementation` の `backend` のパッケージの `BackendDependencies.java`）に、そのユースケースの `Deps` を書き足す（依存の無いユースケースも。足りなければ、Java のコンパイルが止める）。
8. エージェントが、試験を書く。
9. エージェントが、PR をひらく（ドラフトを外す）。`check` で、定義と、図と、実装を、比べておく。警告が無いことを目指す。ふつうでない入口は、人を交えて、設定のファイルで解く。
10. 人が、PR で、ロバストネス図とコードを見る。
11. 人が、マージする。

## 決まりの一覧

| # | 決まり | 見る検査 |
| --- | --- | --- |
| 1 | シーンの処理を書くメソッドの名前は、シーンの名前のまま。3 つの欄（`endpoints`、`unauthorized`、`scenes`。コースで分けない）の、その場で書くクラスの中に書く | Java のコンパイル（生成の `<Usecase>Delegate` の interface が、名前を強いる）、読めなかった式 |
| 2 | 手で書くクラスは、何も継がない。名前は `<Usecase>Behavior` | 読めなかった式、Java のコンパイル（生成の `<Usecase>Delegate` が、この名前のクラスの欄を読む） |
| 3 | シーンは、ユースケースとコースの名前を付けて、`new <Usecase>.<コース>.<シーン>(…)` と作る（入れ子の record や、コースの型を、import して縮めない） | 読めなかった式 |
| 4 | シーンを作るのは、その振る舞いのクラスの、シーンの処理の中か、そこから呼ぶ、同じクラスのメソッドの中だけ | 読めなかった式 |
| 5 | シーンを作るのは、次へ進むためだけ | 文だけ |
| 6 | 手伝いは、外のクラスのメソッドで書く（3 つの欄のほかのフィールドや、ラムダのフィールドに置かない） | 読めなかった式 |
| 7 | 雛形のガワ（`throw new NotImplementedYet("…")`）は、次のシーンへの return に書き換える。return の行き先は、定義の `@next` に合わせる。印の文字は、書き換えるまで、形を変えない | `check` が数える印、`check` が落とす、次のシーンの食い違い |
| 8 | 手で書く振る舞いは、`Deps` を 1 つと、アクターを受けて作る（コンストラクタは `(Deps deps, Actor actor)`） | Java のコンパイル（生成の `BehaviorDelegates` が、この形で作る） |
| 9 | 入口の責務は、来た値の形のチェックだけ（アクターも `deps` も使わない）。形が悪ければ `InvalidEntryValues` を投げる（Usecase API は 400）。名義を取る、データを引く、権限を確かめるのは、同じ名前のシーンの本体（種別で断るときは `EntryRefused`） | 文だけ |
| 10 | `deps` と `actor` は、メソッドの中で使う（欄の初期化の式の中で、じかに読まない） | 文だけ |
| 11 | 権限の行き先（`unauthorized` の欄のメソッド）がゴールを返すのは、サインインしていない人（設定の `signsInAs` を持つ種別。`ActorKind` の `unauthenticated()` が true）が断られたときだけ。ほかの種別は `null` を返す | 文だけ |
| 12 | 証拠の型（権限を確かめた証拠）の interface は、道具が作る。実装と作る関数は、手書きの 1 ファイル（`<…>Evidence`）の中だけに書く。実装のコンストラクタは private のまま。証拠は、権限を確かめた所（シーンの本体）で作り、入口では作らない。シーンに出ない証拠は、Java に interface ごと手で書く（道具の作る証拠を含むなら、`extends` に書けば、`scaffold` が `permits` につなぐ） | Java のコンパイル（`permits` と private のコンストラクタ）、`scaffold` の足りない実装、`check` の無い骨組みと、古い生成物 |

「読めなかった式」は、`visualize`、`update`、`check` の終わりに出る、読めなかった、シーンを作る式の一覧（`unread scene expressions (<数>):`）。1 件に、ファイルと行、作っているシーン、理由、直し方が出る。Java の理由は、次の 4 つ。

| 理由 | 意味 |
| --- | --- |
| `the scene is made without the use case and course names (…)`（目次では、ユースケースとコースの名前が無い） | `new <シーン>(…)`、`new Goals.<シーン>(…)`、`new <Usecase>.<シーン>(…)` と書いている（入れ子の record や、コースの型を import している） |
| `outside the behavior class (<Usecase>Behavior)`（目次では、振る舞いのクラスの外） | `<Usecase>Behavior` の外（手伝いのクラス、親のクラス、ほかのユースケースの振る舞いのクラスなど）で作っている |
| `inside a field (a lambda, for example) of the behavior class`（目次では、フィールドの中） | 3 つの欄のほかのフィールドの初めの値の中か、3 つの欄の初めの値の中でも、シーンの処理でない所（欄の入れ物の外のラムダなど）で作っている。前の形（コースごとの欄 `basics`／`alternatives`、`new Endpoints(new Endpoints.Basics() {…})`）の中も、これになる（欄ごとに、書き直すように警告も出る） |
| `inside the behavior class, but in a method that no scene method reaches`（目次では、どのシーンのメソッドからも、たどれないメソッドの中） | 振る舞いのクラスの中だが、シーンの処理から、たどれない所（コンストラクタ、使わないメソッドなど）で作っている |

## 読み手が見るもの

- **ユースケース**: `class <Usecase>Behavior`。`<Usecase>` は、ユースケースの名前の頭を大文字にしたもの（`bookRoom` → `BookRoom`）。親（`extends`）は、手がかりにしない。
- **3 つの欄**: そのクラスのじかのフィールドで、名前が `endpoints`、`unauthorized`、`scenes` のもの。その初めの値の中の、その場で書くクラス（`new <名前の並び>() { … }`）のうち、名前の並びの終わりが、欄の型の名前（`Endpoints`、`Unauthorized`、`Scenes`）のもの（`new Scenes() {` など）を、欄の入れ物と見る。欄は、コースで分けない。
- **処理の鍵**: 入れ物の中の、メソッドの名前。名前が、basics か alternatives のシーンの名前のメソッドを、シーン X の処理として読む（コースは、定義から、名前で引く。シーンの名前は、シナリオ全体で 1 つなので、名前だけで決まる）。`scenes` の欄の中ならシーンのメソッド、`endpoints` の欄の中なら入口のメソッド、`unauthorized` の欄の中なら、権限で断られたときの行き先のメソッド。どれも、シーン X の処理。
- **前の形**（コースごとの欄 `basics`／`alternatives`、`new Endpoints(new Endpoints.Basics() {…})`）は、読まない。欄ごとに、`scenes` の欄に書き直すように警告し、中で作るシーンは、読めなかった式になる。
- **次のシーン**: その中の `new <Usecase>.<コース>.<シーン>(`（コースは `Basics`／`Alternatives`／`Goals`。前に `R.<ドメイン>.` やパッケージが付いてもよい）。「X から、そのシーンへ」の線になる。入口のメソッドが、X 自身を作るのは、線にしない。そのコースに、その名前のシーンが無ければ、警告。
- **たどる**: 処理の中に、外のクラスのメソッドか、同じ入れ物の中のほかのメソッドの名前が出ていれば、その中も、たどる（呼び出し `f(…)`、`this.f(…)`、`<Usecase>Behavior.this.f(…)`、メソッドの参照 `this::f`、`<Usecase>Behavior::f`）。static のメソッドも、同じ。同じメソッドは、2 度たどらない。
- **流れは、見ない**。条件つきの return も、ラムダの中も、全部、線になる。

権限の行き先と、だれが始められるか:

- だれが、どのシーンから始められるかは、定義の Scenario のクラスの `static authorizations` に書く（`robustive-typescript.md` の決まり 13）。`robustive scaffold` が、そこから、アクターの種別（`ActorKind`）と、始めてよいかを確かめる関数（`<Usecase>Authorizer`）を作る。プロダクトのアクターは、`kind()` で `ActorKind` を返す。手で書く層で、権限を確かめない。
- 権限で断られたときの行き先は、`unauthorized` の欄に書く（入口のあるシーンごとに、引数なしのメソッドを上書きして、ゴールを返す）。書かなければ、行き先なし（`null`）。ゴールを返すのは、サインインしていない人（`ActorKind` の `unauthenticated()` が true）が断られたときだけで、ほかの種別のアクターには `null` を返す（決まり 11）。

## 層の名前と置き場

Java のフォルダとパッケージは、層を次の名前で呼ぶ。道具が作るのは、`domain` と `implementation` だけ。`dependencies` は、道具は作らない（プロダクトが書く）。HTTP の入口（Usecase API）は、`robustive init` が、`implementation` の `backend` のパッケージに置く（置いたあとは、プロダクトのもの）。

| 層 | 名前 | 置くもの |
| --- | --- | --- |
| Domain | `domain` | 型、アクターの種別、ユースケース（`<basePackage>.domain.…`。`java/domain/…`）。道具が作る。証拠の型の手書きのクラス（決まり 12）だけは、手で書く（設定の `code.java.domainMain`） |
| Infrastructure | `dependencies` | 口（`Deps` の中身）を実装する所。道具は作らない |
| Application | `implementation` | 道具の作るクラス（`<Usecase>Delegate`、`BehaviorDelegates`）と、手で書く振る舞い（`<Usecase>Behavior`）、その試験（`<basePackage>.implementation.behaviors.…`。`java/implementation/…`）。フォルダは、設定の `code.java.implementationGenerated`、`implementationMain`、`implementationTest` |
| Presentation | `presentation` | HTTP などの入口。道具は、Usecase API（`UsecaseApi`、`UsecaseApiController`、`ActorResolver`、`Application`、`BackendDependencies`）を、`implementation` の `backend` のパッケージ（`<basePackage>.implementation.backend`）に置く（TypeScript の `src/implementation/backend/` とそろえる）。ほかの入口（画面の無い仕事、別の届け方など）は、プロダクトが書く |

- **振る舞い（`<Usecase>Behavior`）は、Spring を読まない。** Spring を読んでよいのは、`backend` のパッケージの `UsecaseApiController`、`ActorResolver`、`Application`、`BackendDependencies` だけ。`UsecaseApi`（要求とアクターから、応答を作る）、`GoalBody`、`shared`（`InvalidEntryValues`、`EntryRefused`、`ActorRefusal`）も、Spring を読まない（Spring を起こさずに、試験できる）。
- 入口で断る形は 2 つ。来た値の形が悪いときは、入口が `InvalidEntryValues` を投げる（400。決まり 9）。アクターの種別で断るときは、シーンの本体が `EntryRefused.of(actor, "<シーン>")` を投げる（サインインしていない人（設定の `signsInAs` を持つ種別。`ActorKind` の `unauthenticated()` が true）は 401、ほかの種別は 403）。宣言（`static authorizations`）で断られたときも、同じ答え。ほかの例外は 500 になる。

## 例の題材

例は、会議室を予約するアプリ。ユースケースは 1 つ。

- `facility.bookRoom`: 利用者が、会議室と時間を選んで、予約する。空いていなければ、空いている部屋を探して並べる。始められるのは、会員（`member`）だけ。サインインしていない人（だれでもない人。`nobody`）が始めようとすると、サインインを求める。

定義（TypeScript の Scenes）から、`robustive scaffold` が、シーンの型（`BookRoomUsecase.BookRoom`。コースごとの `BookRoom.Basics`、`BookRoom.Alternatives`、`BookRoom.Goals` の中に、シーンの record）と、振る舞いをつなぐクラス（`BookRoomDelegate`。実行の仕組みの `ScenarioDelegate` を実装する。3 つの欄の型 `Scenes`、`Endpoints`、`Unauthorized`（どれも interface。コースで分けない）、入口の値の読み手（`Endpoints` の中）、`just`、`withStatus` など）を作る。例は、そのあとに、手で書く層（`BookRoomBehavior`）を書いたもの。手で書くクラスは、何も継がず、口の束（`Deps`）と、アクターを受けて作る。シーンのメソッドの引数は、シーンの record の部品（ばらして受ける）。例のファイルの道は、手で書く層のフォルダからのもの。

例の前の `<!-- example: … -->` の行は、robustive-harness-ts の試験が、例を取り出して、読み手に流すための印。例を写すときは、要らない。

<!-- example: shared common src/domain/usecases/facility/bookRoom.ts -->
```ts
import { empty, Scenario, withValues, type Authorizations, type Scenes } from "@robustive/robustive-ts"
import type { ActorKind } from "../../actors"
import type { ResponseDirective } from "../directive"

/** 会議室を予約する */
export const BookRoomScenes = {
  basics: {
    ユーザは会議室を選ぶ: withValues<{ roomId: string; slot: string }>(),
    /** @next サインインしていない場合_フロントエンドはサインインを求める */
    バックエンドは空きを確かめる: withValues<{ roomId: string; slot: string }>(),
    空いている場合_バックエンドは予約を記録する: withValues<{ roomId: string; slot: string }>()
  },
  alternatives: {
    埋まっている場合_バックエンドは空いている部屋を探す: withValues<{ slot: string }>()
  },
  goals: {
    フロントエンドは予約の完了を表示する: withValues<{ reservationId: string }>(),
    埋まっている場合_フロントエンドは空いている部屋を並べる: withValues<{ roomIds: string[] }>(),
    部屋が無い場合_フロントエンドは部屋が無いことを伝える: empty,
    サインインしていない場合_フロントエンドはサインインを求める: empty
  }
} satisfies Scenes
export type BookRoomScenes = typeof BookRoomScenes

export class BookRoomScenario extends Scenario<BookRoomScenes, ResponseDirective> {
  static readonly scenes = BookRoomScenes
  static readonly authorizations = {
    // だれでもない人（サインインしていない人）は、どのシーンも始められない（断られる側）
    nobody: {},
    member: { basics: ["ユーザは会議室を選ぶ", "バックエンドは空きを確かめる"] }
  } satisfies Authorizations<BookRoomScenes, ActorKind>
}
```

## 1. シーンの処理を書くメソッドの名前は、シーンの名前のまま。3 つの欄の中に書く

### 理由

読み手は、3 つの欄（`endpoints`、`unauthorized`、`scenes`）の、その場で書くクラス（`new Scenes() { … }` など）の中の、メソッドの名前で、どのシーンの処理かを決める。欄は、コースで分けない（TypeScript の behavior と同じに、平ら）。シーンの名前は、シナリオ全体で 1 つなので、コースは、定義から、名前で決まる。

- `scenes` の欄: シーンのメソッド（basics と alternatives の、バックエンドのシーンの全部）。引数は、シーンの record の部品（項目の無いシーンは、引数なし）。
- `endpoints` の欄: 入口のメソッド（`endpoints.<シーン>(raw)`）。入るシーンの処理として読む。入口のメソッドが、そのシーン自身を作るのは、線にしない。入口で、値が読めずに、ゴールへ行くなら、「そのシーンから、ゴールへ」の線になる。
- `unauthorized` の欄: 権限で断られたときの行き先のメソッド（引数なし）。書いたものは、「そのシーンから、行き先のゴールへ」の線になる。書かなければ、行き先なし（線も無い）。ゴールを返すのは、サインインしていない人が断られたときだけ（決まり 11）。

生成の `<Usecase>Delegate` の interface が、この名前のメソッドを持つので、名前を変えると、コンパイルが通らない。処理を、別の名前のメソッドに分けるのは、よい（シーンの処理から呼べば、読み手が、たどる。決まり 4、6）。

### よい例

決まり 2、3、4、6、8、11 のよい例を兼ねる。基本コースの次のシーンへ、条件で代替コースへ、ゴールへ、の線と、入口と、権限の行き先の線が読める（権限の行き先は、サインインしていない人のときだけ、サインインを求めるゴールを返す。ほかは `null`）。手伝い（`noRoom`）は、外のクラスのメソッドで書き、メソッドの参照（`BookRoomBehavior.this::noRoom`）と、呼び出し（`noRoom()`）で使う。

<!-- example: scene-methods good behaviors/facility/BookRoomBehavior.java -->
```java
package example.implementation.behaviors.facility;

import static example.implementation.behaviors.facility.BookRoomDelegate.just;
import static example.implementation.behaviors.facility.BookRoomDelegate.withStatus;

import example.implementation.behaviors.facility.BookRoomDelegate.Endpoints;
import example.implementation.behaviors.facility.BookRoomDelegate.Endpoints.入口の値_バックエンドは空きを確かめる;
import example.implementation.behaviors.facility.BookRoomDelegate.Scenes;
import example.implementation.behaviors.facility.BookRoomDelegate.Unauthorized;
import example.domain.actors.ActorKind;
import example.domain.usecases.ResponseDirective;
import example.domain.usecases.facility.BookRoomUsecase.BookRoom;
import io.github.robustive.Actor;
import io.github.robustive.Context;
import java.util.List;

public final class BookRoomBehavior {

  /** 部屋の口 */
  public interface Rooms {
    boolean isFree(String roomId, String slot);

    String reserve(String roomId, String slot);

    List<String> freeRooms(String slot);
  }

  /** この振る舞いが使う口 */
  public record Deps(Rooms rooms) {}

  private final Deps deps;
  private final Actor actor;

  public BookRoomBehavior(Deps deps, Actor actor) {
    this.deps = deps;
    this.actor = actor;
  }

  public final Endpoints endpoints =
      new Endpoints() {
        @Override
        public Context<BookRoom, ResponseDirective> バックエンドは空きを確かめる(
            入口の値_バックエンドは空きを確かめる raw) {
          return raw.roomId()
              .flatMap(
                  roomId ->
                      raw.slot()
                          .map(slot -> just(new BookRoom.Basics.バックエンドは空きを確かめる(roomId, slot))))
              .orElseGet(BookRoomBehavior.this::noRoom);
        }
      };

  public final Unauthorized unauthorized =
      new Unauthorized() {
        @Override
        public Context<BookRoom, ResponseDirective> バックエンドは空きを確かめる() {
          // ゴールを返すのは、サインインしていない人が断られたときだけ（決まり 11）
          if (actor.kind() instanceof ActorKind kind && kind.unauthenticated()) {
            return withStatus(
                new BookRoom.Goals.サインインしていない場合_フロントエンドはサインインを求める(), 401);
          }
          return null;
        }
      };

  public final Scenes scenes =
      new Scenes() {
        @Override
        public Context<BookRoom, ResponseDirective> バックエンドは空きを確かめる(String roomId, String slot) {
          if (deps.rooms().isFree(roomId, slot)) {
            return just(new BookRoom.Basics.空いている場合_バックエンドは予約を記録する(roomId, slot));
          }
          return just(new BookRoom.Alternatives.埋まっている場合_バックエンドは空いている部屋を探す(slot));
        }

        @Override
        public Context<BookRoom, ResponseDirective> 空いている場合_バックエンドは予約を記録する(
            String roomId, String slot) {
          String reservationId = deps.rooms().reserve(roomId, slot);
          return just(new BookRoom.Goals.フロントエンドは予約の完了を表示する(reservationId));
        }

        @Override
        public Context<BookRoom, ResponseDirective> 埋まっている場合_バックエンドは空いている部屋を探す(String slot) {
          List<String> free = deps.rooms().freeRooms(slot);
          return free.isEmpty()
              ? noRoom()
              : just(new BookRoom.Goals.埋まっている場合_フロントエンドは空いている部屋を並べる(free));
        }
      };

  /** 部屋が無いことを伝える（手伝いは、外のクラスのメソッド） */
  private Context<BookRoom, ResponseDirective> noRoom() {
    return withStatus(new BookRoom.Goals.部屋が無い場合_フロントエンドは部屋が無いことを伝える(), 404);
  }
}
```

### 見る検査

Java のコンパイル（生成の `<Usecase>Delegate` の interface の、メソッド）。入れ物の外か、basics と alternatives に無い名前のメソッドで作るシーンは、読めなかった式（警告）。前の形（コースごとの欄）は、欄ごとに警告。

## 2. 手で書くクラスは、何も継がない。名前は `<Usecase>Behavior`

### 理由

読み手は、`class <Usecase>Behavior` の名前を見て、そのクラスが、どのユースケースの振る舞いかを決める。親は、手がかりにしない。親のクラスで作るシーンは、振る舞いのクラスの外で作ったものになり、線にならない。親のメソッドは、たどらない。

手で書くクラスは、何も継がない。3 つの欄は、その場で書くクラスなので、外の `deps`、`actor`、手伝いのメソッドを、じかに使える。共通にしたい仕組み（記録、確かめ）は、口（`Deps` の中の interface）に置き、親のクラスに置かない。

生成の `<Usecase>Delegate` は、この名前のクラスを作り（`Function<Actor, <Usecase>Behavior>`）、その欄を名前で読む。名前を変えると、コンパイルが通らない。

### よい例

決まり 1 の例（`public final class BookRoomBehavior`。何も継がない）。

### 悪い例

親のクラスに、シーンを作る手伝いを置く（理由: 振る舞いのクラスの外）。

<!-- example: parent-between bad behaviors/facility/AuditedBookRoom.java -->
```java
package example.implementation.behaviors.facility;

import static example.implementation.behaviors.facility.BookRoomDelegate.withStatus;

import example.domain.usecases.ResponseDirective;
import example.domain.usecases.facility.BookRoomUsecase.BookRoom;
import io.github.robustive.Context;

/** 手で書いた、共通の親（記録と、手伝いを足す） */
public abstract class AuditedBookRoom {

  protected void audit(String what) {
    System.out.println(what);
  }

  protected Context<BookRoom, ResponseDirective> noRoom() {
    return withStatus(new BookRoom.Goals.部屋が無い場合_フロントエンドは部屋が無いことを伝える(), 404);
  }
}
```

<!-- example: parent-between bad behaviors/facility/BookRoomBehavior.java -->
```java
package example.implementation.behaviors.facility;

import example.implementation.behaviors.facility.BookRoomDelegate.Scenes;
import example.domain.usecases.ResponseDirective;
import example.domain.usecases.facility.BookRoomUsecase.BookRoom;
import io.github.robustive.Actor;
import io.github.robustive.Context;

public final class BookRoomBehavior extends AuditedBookRoom {

  /** この振る舞いが使う口 */
  public record Deps() {}

  private final Deps deps;
  private final Actor actor;

  public BookRoomBehavior(Deps deps, Actor actor) {
    this.deps = deps;
    this.actor = actor;
  }

  public final Scenes scenes =
      new Scenes() {
        @Override
        public Context<BookRoom, ResponseDirective> 埋まっている場合_バックエンドは空いている部屋を探す(String slot) {
          audit(slot);
          return noRoom();
        }
      };
}
```

### 見る検査

読めなかった式（警告）。名前は、Java のコンパイル（生成の `<Usecase>Delegate`）。

## 3. シーンは、ユースケースとコースの名前を付けて作る

### 理由

読み手は、`new <Usecase>.<コース>.<シーン>(` の `<Usecase>` と `<コース>` で、どのユースケースの、どのコースのシーンかを決める。入れ子の record（`BookRoom.Goals.<シーン>`）や、コースの型（`BookRoom.Goals`）を import して、`new <シーン>(`、`new Goals.<シーン>(` と書くと、字面から決まらない。線にならない。前に `R.<ドメイン>.` やパッケージを付けるのは、よい。

コースの型（`BookRoom.Basics` など）を import して縮めない。骨組みは、いつも `<Usecase>.<コース>.<シーン>` と書く。

シーンの引数の、入れ子の record（`<Usecase>.<コース>.<シーン>.<項目>`）は、シーンではないので、どう書いてもよい。

### よい例

決まり 1 の例（`new BookRoom.Goals.フロントエンドは予約の完了を表示する(reservationId)`）。

### 悪い例

入れ子の record と、コースの型を import して、名前を付けずに作る（理由: ユースケースとコースの名前を付けずに、シーンを作っている。2 か所）。

<!-- example: nested-record-import bad behaviors/facility/BookRoomBehavior.java -->
```java
package example.implementation.behaviors.facility;

import static example.implementation.behaviors.facility.BookRoomDelegate.just;

import example.implementation.behaviors.facility.BookRoomDelegate.Scenes;
import example.domain.usecases.ResponseDirective;
import example.domain.usecases.facility.BookRoomUsecase.BookRoom;
import example.domain.usecases.facility.BookRoomUsecase.BookRoom.Goals;
import example.domain.usecases.facility.BookRoomUsecase.BookRoom.Goals.フロントエンドは予約の完了を表示する;
import io.github.robustive.Actor;
import io.github.robustive.Context;
import java.util.List;

public final class BookRoomBehavior {

  /** この振る舞いが使う口 */
  public record Deps() {}

  private final Deps deps;
  private final Actor actor;

  public BookRoomBehavior(Deps deps, Actor actor) {
    this.deps = deps;
    this.actor = actor;
  }

  public final Scenes scenes =
      new Scenes() {
        @Override
        public Context<BookRoom, ResponseDirective> 空いている場合_バックエンドは予約を記録する(
            String roomId, String slot) {
          return just(new フロントエンドは予約の完了を表示する("r-1"));
        }

        @Override
        public Context<BookRoom, ResponseDirective> 埋まっている場合_バックエンドは空いている部屋を探す(String slot) {
          return just(new Goals.埋まっている場合_フロントエンドは空いている部屋を並べる(List.of("r-2")));
        }
      };
}
```

### 見る検査

読めなかった式（警告）。

## 4. シーンを作るのは、その振る舞いのクラスの中だけ

### 理由

読み手は、シーンの処理（3 つの欄の、シーンの名前のメソッド）の中と、そこから、たどれる、同じクラスのメソッドの中で作るシーンだけを、線にする。次の所で作るシーンは、どのシーンから来るかが、決まらない。線が欠ける。

- 振る舞いのクラスの外（共通の手伝いのクラス、親のクラス、ほかのユースケースの振る舞いのクラス）
- 振る舞いのクラスの中でも、シーンの処理から、たどれない所（コンストラクタ、初めの処理のブロック、どこからも呼ばないメソッド）

同じクラスの private のメソッド（static も）は、よい。共通にしてよいのは、確かめの関数など、シーンを作らない所だけ。共通化は、捨てる。同じ形が、いくつかの振る舞いに出てよい。

### よい例

決まり 1 の例（手伝い `noRoom` は、同じクラスのメソッドで、シーンの処理から呼ぶ）。

### 悪い例

共通の手伝いのクラスで、作る（理由: 振る舞いのクラスの外）。

<!-- example: helper-class bad behaviors/facility/RoomReplies.java -->
```java
package example.implementation.behaviors.facility;

import example.domain.usecases.facility.BookRoomUsecase.BookRoom;

/** 共通の手伝い（シーンを作ってしまっている） */
final class RoomReplies {

  private RoomReplies() {}

  static BookRoom noRoom() {
    return new BookRoom.Goals.部屋が無い場合_フロントエンドは部屋が無いことを伝える();
  }
}
```

<!-- example: helper-class bad behaviors/facility/BookRoomBehavior.java -->
```java
package example.implementation.behaviors.facility;

import static example.implementation.behaviors.facility.BookRoomDelegate.just;

import example.implementation.behaviors.facility.BookRoomDelegate.Scenes;
import example.domain.usecases.ResponseDirective;
import example.domain.usecases.facility.BookRoomUsecase.BookRoom;
import io.github.robustive.Actor;
import io.github.robustive.Context;

public final class BookRoomBehavior {

  /** この振る舞いが使う口 */
  public record Deps() {}

  private final Deps deps;
  private final Actor actor;

  public BookRoomBehavior(Deps deps, Actor actor) {
    this.deps = deps;
    this.actor = actor;
  }

  public final Scenes scenes =
      new Scenes() {
        @Override
        public Context<BookRoom, ResponseDirective> 埋まっている場合_バックエンドは空いている部屋を探す(String slot) {
          return just(RoomReplies.noRoom());
        }
      };
}
```

コンストラクタで、先に作っておく（理由: どのシーンのメソッドからも、たどれないメソッドの中）。

<!-- example: scene-in-constructor bad behaviors/facility/BookRoomBehavior.java -->
```java
package example.implementation.behaviors.facility;

import static example.implementation.behaviors.facility.BookRoomDelegate.withStatus;

import example.implementation.behaviors.facility.BookRoomDelegate.Scenes;
import example.domain.usecases.ResponseDirective;
import example.domain.usecases.facility.BookRoomUsecase.BookRoom;
import io.github.robustive.Actor;
import io.github.robustive.Context;

public final class BookRoomBehavior {

  /** この振る舞いが使う口 */
  public record Deps() {}

  private final Deps deps;
  private final Actor actor;
  private final BookRoom.Goals.部屋が無い場合_フロントエンドは部屋が無いことを伝える noRoom;

  public BookRoomBehavior(Deps deps, Actor actor) {
    this.deps = deps;
    this.actor = actor;
    this.noRoom = new BookRoom.Goals.部屋が無い場合_フロントエンドは部屋が無いことを伝える();
  }

  public final Scenes scenes =
      new Scenes() {
        @Override
        public Context<BookRoom, ResponseDirective> 埋まっている場合_バックエンドは空いている部屋を探す(String slot) {
          return withStatus(noRoom, 404);
        }
      };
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
        public Context<BookRoom, ResponseDirective> バックエンドは空きを確かめる(String roomId, String slot) {
          deps.log().info(new BookRoom.Goals.部屋が無い場合_フロントエンドは部屋が無いことを伝える().toString());
          return just(new BookRoom.Basics.空いている場合_バックエンドは予約を記録する(roomId, slot));
        }
```

### 見る検査

文だけ。

## 6. 手伝いは、外のクラスのメソッドで書く

### 理由

読み手は、シーンの処理の中に、外のクラスのメソッドか、同じ入れ物の中のメソッドの名前が出ていれば、その中を、たどる。フィールドに入れたラムダは、メソッドではないので、たどらない。3 つの欄の初めの値の中でも、欄の入れ物（`new Scenes() {…}` など）の外（入れ物を包む呼び出しの引数に渡したラムダなど）は、シーンの処理ではない。そこで作るシーンは、線にならない。

手伝いは、外のクラス（`<Usecase>Behavior`）の private のメソッドで書き、呼ぶか、メソッドの参照（`<Usecase>Behavior.this::f`、static なら `<Usecase>Behavior::f`）で渡す。入口と、シーンの処理と、権限の行き先で、同じ手伝いを使い回せる。3 つの欄のほかに、シーンを作るフィールドを置かない。

### よい例

決まり 1 の例（`noRoom` は、外のクラスのメソッド。入口と、代替コースから使う）。

### 悪い例

ラムダを、フィールドに入れる（理由: 振る舞いのクラスの、フィールドの中）。

<!-- example: field-lambda bad behaviors/facility/BookRoomBehavior.java -->
```java
package example.implementation.behaviors.facility;

import static example.implementation.behaviors.facility.BookRoomDelegate.withStatus;

import example.implementation.behaviors.facility.BookRoomDelegate.Scenes;
import example.domain.usecases.ResponseDirective;
import example.domain.usecases.facility.BookRoomUsecase.BookRoom;
import io.github.robustive.Actor;
import io.github.robustive.Context;
import java.util.function.Supplier;

public final class BookRoomBehavior {

  /** この振る舞いが使う口 */
  public record Deps() {}

  private final Deps deps;
  private final Actor actor;

  public BookRoomBehavior(Deps deps, Actor actor) {
    this.deps = deps;
    this.actor = actor;
  }

  private final Supplier<Context<BookRoom, ResponseDirective>> noRoom =
      () -> withStatus(new BookRoom.Goals.部屋が無い場合_フロントエンドは部屋が無いことを伝える(), 404);

  public final Scenes scenes =
      new Scenes() {
        @Override
        public Context<BookRoom, ResponseDirective> 埋まっている場合_バックエンドは空いている部屋を探す(String slot) {
          return noRoom.get();
        }
      };
}
```

### 見る検査

読めなかった式（警告）。

## 7. 雛形のガワは、次のシーンへの return に書き換える

### 理由

`robustive scaffold` が作る振る舞いの骨組み（`<Usecase>Behavior`）は、メソッドごとの、ガワだけ。ガワは、決まった形の例外を投げる: シーンのメソッドは `throw new NotImplementedYet("<ドメイン>.<ユースケース>.<コース>.<シーン>")`、入口のメソッドは `throw new NotImplementedYet("<ドメイン>.<ユースケース>.endpoints.<コース>.<シーン>")`（実行の仕組みが、流したときの失敗に付ける場所と、同じ形）。権限の行き先には、印を置かない（書かなくてよいので）。

- ガワの `throw` を、次のシーンへの return（決まり 3 と 4 の形）に書き換える。
- 骨組みには、`scaffold` が、印の行の前に、そのメソッドから進む先を、コードの形の注釈で書いておく（定義の、基本コースの並びの次と `@next` から。TypeScript のガワと同じ決まり）。見出しは、進む先が 1 つなら `// 次のシーン:`、2 つ以上なら `// 次のシーン（条件を書いて、どれかへ進む）:`。その下に、`//   return just(new <Usecase>.<コース>.<シーン>(…));` の行（行き先が、フロントのシーンでも、同じ形）。入口のメソッドは、入口のシーンそのものへ進む 1 行。
- `unauthorized` の欄の前には、入口のあるシーンのうち、定義の `static authorizations` の並びにあり、ゴールへの線があるものごとに、上書きの形を注釈で書いておく。書くときは、注釈を外して、その場で書くクラスの中に入れる。注釈は、決まり 11 の形（サインインしていない人 `kind.unauthenticated()` のときだけゴールを返し、ほかは `null`）。注釈の中の `ActorKind` は読み込んでいないので、外すときに、注釈にある `import` を足す。候補のゴールが 2 つ以上なら、1 つを選ぶ。サインインしていない人の種別（設定の `subjects.actors` で `signsInAs` を持つ種別）があれば、注釈を書くのは、入口のあるシーンのうち、その種別のどれかが始められない（`static authorizations` の、その種別の並びに無い）ものが 1 つでもあるユースケースだけ。その種別の全部が、どの入口も始められるユースケース（サインインなど）には、書かない（断られることが無い。欄は `new Unauthorized() {}` だけ）。サインインしていない人の種別が無いプロダクトでは、注釈は候補のゴールを返すだけの形に、決まり 11 の 1 行を添えたもの（サインインしていない人に当たる種別のときだけゴールを返す形に直す）。
- 書き換え方: 注釈を外し、条件と値を書いて、印の行を消す。行き先は、注釈にある（定義から書き写さなくてよい）。注釈を残したまま、印の行だけを消さない。

  ```java
  // scaffold が作った骨組み（定義に @next 埋まっている場合_バックエンドは空いている部屋を探す を書いたとき）
        @Override
        public Context<BookRoom, ResponseDirective> バックエンドは空きを確かめる(String roomId, String slot) {
          // 次のシーン（条件を書いて、どれかへ進む）:
          //   return just(new BookRoom.Basics.空いている場合_バックエンドは予約を記録する(…));
          //   return just(new BookRoom.Alternatives.埋まっている場合_バックエンドは空いている部屋を探す(…));
          //   return just(new BookRoom.Goals.サインインしていない場合_フロントエンドはサインインを求める());
          throw new NotImplementedYet("facility.bookRoom.basics.バックエンドは空きを確かめる");
        }

  // 書き換えたもの（注釈を外し、条件と値を書いて、印の行を消した。サインインを求めるゴールへは、
  // 権限の行き先（unauthorized の欄）から進むので、ここには書かない。決まり 11）
        @Override
        public Context<BookRoom, ResponseDirective> バックエンドは空きを確かめる(String roomId, String slot) {
          if (deps.rooms().isFree(roomId, slot)) {
            return just(new BookRoom.Basics.空いている場合_バックエンドは予約を記録する(roomId, slot));
          }
          return just(new BookRoom.Alternatives.埋まっている場合_バックエンドは空いている部屋を探す(slot));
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
package example.implementation.behaviors.facility;

import example.implementation.behaviors.facility.BookRoomDelegate.Endpoints;
import example.implementation.behaviors.facility.BookRoomDelegate.Endpoints.入口の値_バックエンドは空きを確かめる;
import example.implementation.behaviors.facility.BookRoomDelegate.Scenes;
import example.implementation.behaviors.facility.BookRoomDelegate.Unauthorized;
import example.domain.usecases.ResponseDirective;
import example.domain.usecases.facility.BookRoomUsecase.BookRoom;
import io.github.robustive.Actor;
import io.github.robustive.Context;
import io.github.robustive.NotImplementedYet;

public final class BookRoomBehavior {

  /** この振る舞いが使う口 */
  public record Deps() {}

  private final Deps deps;
  private final Actor actor;

  public BookRoomBehavior(Deps deps, Actor actor) {
    this.deps = deps;
    this.actor = actor;
  }

  public final Endpoints endpoints =
      new Endpoints() {
        @Override
        public Context<BookRoom, ResponseDirective> バックエンドは空きを確かめる(入口の値_バックエンドは空きを確かめる raw) {
          // 入口は、来た値の形のチェックだけ（アクターも deps も使わない。規約の決まり 9）
          // 次のシーン:
          //   return just(new BookRoom.Basics.バックエンドは空きを確かめる(…));
          throw new NotImplementedYet("facility.bookRoom.endpoints.basics.バックエンドは空きを確かめる");
        }
      };

  // 権限で断られたときの行き先（書くときは、メソッドを上書きして、ゴールを返す。書かなければ、行き先なし）:
  //   // import example.domain.actors.ActorKind; を足す
  //   @Override
  //   public Context<BookRoom, ResponseDirective> バックエンドは空きを確かめる() {
  //     if (actor.kind() instanceof ActorKind kind && kind.unauthenticated()) {
  //       return just(new BookRoom.Goals.サインインしていない場合_フロントエンドはサインインを求める());
  //     }
  //     return null;
  //   }
  public final Unauthorized unauthorized = new Unauthorized() {};

  public final Scenes scenes =
      new Scenes() {
        @Override
        public Context<BookRoom, ResponseDirective> バックエンドは空きを確かめる(String roomId, String slot) {
          // 次のシーン（条件を書いて、どれかへ進む）:
          //   return just(new BookRoom.Basics.空いている場合_バックエンドは予約を記録する(…));
          //   return just(new BookRoom.Goals.サインインしていない場合_フロントエンドはサインインを求める());
          throw new NotImplementedYet("facility.bookRoom.basics.バックエンドは空きを確かめる");
        }

        @Override
        public Context<BookRoom, ResponseDirective> 空いている場合_バックエンドは予約を記録する(
            String roomId, String slot) {
          throw new NotImplementedYet("facility.bookRoom.basics.空いている場合_バックエンドは予約を記録する");
        }

        @Override
        public Context<BookRoom, ResponseDirective> 埋まっている場合_バックエンドは空いている部屋を探す(String slot) {
          throw new NotImplementedYet("facility.bookRoom.alternatives.埋まっている場合_バックエンドは空いている部屋を探す");
        }
      };
}
```

印の形を変える（`check` が数えない。書き忘れが、見えなくなる）。上から、文を言い換えたもの、別の例外に包んだもの、定数に切り出したもの、メソッドに切り出したもの。

<!-- example: shell-mark-changed bad behaviors/facility/BookRoomBehavior.java -->
```java
package example.implementation.behaviors.facility;

import example.implementation.behaviors.facility.BookRoomDelegate.Endpoints;
import example.implementation.behaviors.facility.BookRoomDelegate.Endpoints.入口の値_バックエンドは空きを確かめる;
import example.implementation.behaviors.facility.BookRoomDelegate.Scenes;
import example.domain.usecases.ResponseDirective;
import example.domain.usecases.facility.BookRoomUsecase.BookRoom;
import io.github.robustive.Actor;
import io.github.robustive.Context;
import io.github.robustive.NotImplementedYet;

public final class BookRoomBehavior {

  private static final String RECORDING = "facility.bookRoom.basics.空いている場合_バックエンドは予約を記録する";

  /** この振る舞いが使う口 */
  public record Deps() {}

  private final Deps deps;
  private final Actor actor;

  public BookRoomBehavior(Deps deps, Actor actor) {
    this.deps = deps;
    this.actor = actor;
  }

  public final Endpoints endpoints =
      new Endpoints() {
        @Override
        public Context<BookRoom, ResponseDirective> バックエンドは空きを確かめる(入口の値_バックエンドは空きを確かめる raw) {
          throw new NotImplementedYet("まだ: 空きを確かめる");
        }
      };

  public final Scenes scenes =
      new Scenes() {
        @Override
        public Context<BookRoom, ResponseDirective> バックエンドは空きを確かめる(String roomId, String slot) {
          throw new IllegalStateException(
              "NotImplementedYet: facility.bookRoom.basics.バックエンドは空きを確かめる");
        }

        @Override
        public Context<BookRoom, ResponseDirective> 空いている場合_バックエンドは予約を記録する(
            String roomId, String slot) {
          throw new NotImplementedYet(RECORDING);
        }

        @Override
        public Context<BookRoom, ResponseDirective> 埋まっている場合_バックエンドは空いている部屋を探す(String slot) {
          throw notYet("埋まっている場合_バックエンドは空いている部屋を探す");
        }
      };

  private static NotImplementedYet notYet(String scene) {
    return new NotImplementedYet("facility.bookRoom.alternatives." + scene);
  }
}
```

### 見る検査

`check` が数える印。`check` は、残っている印を、ユースケースごとに、一覧で言う（`[pending]: <コース>/<シーン> (<ファイル>)`。入口の印は `[pending]: entry of <コース>/<シーン> (<ファイル>)`）。落とすのは、`check --strict` のときだけ。数えるのは、上の形のまま、ドメイン、ユースケース、コース、シーンが、定義に合うもの（そのコースに、そのシーンがある）だけ。 Java の振る舞いの return の行き先も、TypeScript の線と足し合わせてから、定義の次のシーン（basics の並びの次と `@next`）と比べ、食い違いは、`check` が、`--strict` でなくても落とす（`robustive-typescript.md` の決まり 12。比べない場合も、同じ）。

## 8. 手で書く振る舞いは、`Deps` を 1 つと、アクターを受けて作る

### 理由

`robustive scaffold` は、振る舞いの表（`BehaviorDelegates`。生成のフォルダの `<basePackage>.implementation.behaviors` の中）を作る。ユースケースごとの依存（`<Usecase>Behavior.Deps`）を並べた record から、`new <Usecase>Delegate(actor -> new <Usecase>Behavior(deps, actor))` で、振る舞いをつなぐクラスを作り、実行の仕組みの `DelegateMap` を組み立てる。組み立ての所は、`BehaviorDelegates.of(new BehaviorDelegates.Deps(…))` を呼ぶ。`<Usecase>Delegate` は、来たアクターが変わるたびに、手で書く振る舞いを作り直す（アクターが同じあいだは、同じものを使う）。

そのため、手で書く振る舞い（`<Usecase>Behavior`）は、骨組みの形のまま、入れ子の型 `Deps` と、`(Deps deps, Actor actor)` を受ける public のコンストラクタを持つ（設定の `code.java.actorType` を書いたプロダクトでは、アクターは、その型）。使う口は、`Deps` の部品に足す。依存が無ければ、`Deps` は空の record（`public record Deps() {}`）のまま残す。コンストラクタの引数を足したり、`Deps` の名前を変えたりしない（生成の `BehaviorDelegates` が、コンパイルで落ちる）。アクターは、メソッドの引数で来ない。欄の中から、外の `actor` を使う。

### よい例

決まり 1 の例（`public record Deps(Rooms rooms) {}` と、`public BookRoomBehavior(Deps deps, Actor actor)`）。

### 悪い例

口を、コンストラクタの引数に、直に並べる（`BehaviorDelegates` の `new BookRoomBehavior(deps.facility().bookRoom(), actor)` が、コンパイルで落ちる）。

```java
  public BookRoomBehavior(Rooms rooms, Clock clock, Actor actor) {
    this.rooms = rooms;
    this.clock = clock;
    this.actor = actor;
  }
```

### 見る検査

Java のコンパイル（生成の `BehaviorDelegates`）。

## 9. 入口の責務は、来た値の形のチェックだけ

### 理由

入口のメソッド（`endpoints` の欄。実行の仕組みの `validateEntry` が呼ぶ）の責務は、来た値（`RawValues`）の形のチェックだけ。型、長さ、id の形、列挙の値など、送られた値だけで決まることを確かめ、通れば、同じ名前のシーン（入口のシーン）を作って進む。

- 役割を 1 つにする（`validateEntry` の名前のとおり）。実行の仕組みは、入口を、権限の確かめより先に、だれに対しても呼ぶ。入口でデータを引くと、権限を確かめる前に、だれにでも、中身が漏れる。入口がゴールを返すと、権限を確かめずに、そのゴールで終わる。
- サーバーの中から、シーンを直に始める道（`R.<ドメイン>.<ユースケース>.<コース>.<シーン>(…)`。入口を通らない）もある。名義を取る所と、権限を確かめる所を、シーンの本体に置けば、どちらの道でも、飛ばない。

入口に書かないもの:

- アクターを見ること（`actor` を使わない）。名義（会員の id など）を、シーンに足すこと。入口のシーンは、名義も、確かめた証拠も、項目に持たない（外から来た値だけを持つ）。
- データを引くこと（口の束 `deps` を使わない）。データを書く、送るなどの副作用。

入口がゴールを返すのは、来た値の形が悪いときだけ（入力エラーのゴールなど）。未サインインや、権限で断られたときの行き先は、入口が返さず、`unauthorized` の欄に書く（決まり 1、11）。形が悪いときのゴールが定義に無ければ、`InvalidEntryValues`（`init` が `implementation` の `shared` に置く）を投げて止める（`raw.bookId().orElseThrow(() -> new InvalidEntryValues("bookId"))`。Usecase API は 400 を返す）。`raw.bookId().orElseThrow()` のままだと、`NoSuchElementException` になり、Usecase API は 500 を返す（形の悪い値は、サーバーの誤りではない）。`InvalidEntryValues` に渡すのは、項目の名前だけ（値は入れない）。

同じ名前のシーンの本体（`scenes` の欄のメソッド）が、アクターから名義を取り、データを引いて権限を確かめ、読み書きする。アクターの種別で断るときは、`EntryRefused.of(actor, "<シーン>")` を投げる（サインインしていない人（設定の `signsInAs` を持つ種別）は 401、ほかの種別は 403。行き先のゴールにはしない）。

### よい例

決まり 1 の例（入口は、値が読めなければ `noRoom` へ。読めれば、入るシーンを作るだけ。空きを確かめるのは、シーンのメソッド）。

入口のシーンに、名義の項目を持たせず、シーンの本体で、アクターから取る（決まり 1 の例の口に、アクターから会員の id を引く口 `members` と、予約する人を受ける `reserve` を足したとして）。

```java
      new Endpoints() {
        @Override
        public Context<BookRoom, ResponseDirective> バックエンドは空きを確かめる(
            入口の値_バックエンドは空きを確かめる raw) {
          String roomId = raw.roomId().orElseThrow(() -> new InvalidEntryValues("roomId"));
          String slot = raw.slot().orElseThrow(() -> new InvalidEntryValues("slot"));
          return just(new BookRoom.Basics.バックエンドは空きを確かめる(roomId, slot));
        }
      }

  // シーンの本体（scenes の欄）
        @Override
        public Context<BookRoom, ResponseDirective> 空いている場合_バックエンドは予約を記録する(
            String roomId, String slot) {
          String memberId = deps.members().memberIdOf(actor);
          String reservationId = deps.rooms().reserve(roomId, slot, memberId);
          return just(new BookRoom.Goals.フロントエンドは予約の完了を表示する(reservationId));
        }
```

### 悪い例

(a) 入口で、データを引いて、ゴールを返す（権限を確かめる前に、だれにでも、部屋の空きが分かる）。

```java
      new Endpoints() {
        @Override
        public Context<BookRoom, ResponseDirective> バックエンドは空きを確かめる(
            入口の値_バックエンドは空きを確かめる raw) {
          String roomId = raw.roomId().orElseThrow(() -> new InvalidEntryValues("roomId"));
          String slot = raw.slot().orElseThrow(() -> new InvalidEntryValues("slot"));
          if (!deps.rooms().isFree(roomId, slot)) {
            return just(new BookRoom.Alternatives.埋まっている場合_バックエンドは空いている部屋を探す(slot));
          }
          return just(new BookRoom.Basics.バックエンドは空きを確かめる(roomId, slot));
        }
      }
```

(b) 入口で、アクターから名義を取って、入口のシーンに足す（入口のシーンに、外から来ない項目 `memberId` を足したとして。サーバーの中から、シーンを直に始めると、名義を、呼ぶ側が好きに渡せる。シーンの本体は、渡された名義を信じるしかない）。

```java
      new Endpoints() {
        @Override
        public Context<BookRoom, ResponseDirective> バックエンドは空きを確かめる(
            入口の値_バックエンドは空きを確かめる raw) {
          String roomId = raw.roomId().orElseThrow(() -> new InvalidEntryValues("roomId"));
          String slot = raw.slot().orElseThrow(() -> new InvalidEntryValues("slot"));
          String memberId = deps.members().memberIdOf(actor);
          return just(new BookRoom.Basics.バックエンドは空きを確かめる(roomId, slot, memberId));
        }
      }
```

(c) 形の悪い値を、`orElseThrow()` のまま止める（`NoSuchElementException` になり、Usecase API は 500 を返す。送った人の誤りが、サーバーの誤りに見える）。`InvalidEntryValues` を投げる（よい例）。

```java
      new Endpoints() {
        @Override
        public Context<BookRoom, ResponseDirective> バックエンドは空きを確かめる(
            入口の値_バックエンドは空きを確かめる raw) {
          String roomId = raw.roomId().orElseThrow();
          String slot = raw.slot().orElseThrow();
          return just(new BookRoom.Basics.バックエンドは空きを確かめる(roomId, slot));
        }
      }
```

### 見る検査

文だけ（robustive-harness-ts は、入口の中身を見ない）。

## 10. `deps` と `actor` は、メソッドの中で使う

### 理由

Java は、フィールドの初めの値（3 つの欄の `new Scenes() { … }` を含む）を、コンストラクタの本体より先に走らせる。欄の初めの値の式の中で、じかに `deps` や `actor` を読むと、まだ `null`。メソッドの中（呼ばれるときには、コンストラクタが終わっている）で使えば、よい。

- 欄の、その場で書くクラスのメソッドの中で、`deps.rooms()`、`actor` を使う。
- 欄の、その場で書くクラスに、`deps` や `actor` から作るフィールドを置かない。

### よい例

決まり 1 の例（`deps.rooms()` は、どれも、メソッドの中）。

### 悪い例

欄の、その場で書くクラスのフィールドで、`deps` を読む（`deps` は、まだ `null`。振る舞いを作るときに、`NullPointerException` で落ちる）。

```java
  public final Scenes scenes =
      new Scenes() {
        private final Rooms rooms = deps.rooms();

        @Override
        public Context<BookRoom, ResponseDirective> 空いている場合_バックエンドは予約を記録する(
            String roomId, String slot) {
          return just(new BookRoom.Goals.フロントエンドは予約の完了を表示する(rooms.reserve(roomId, slot)));
        }
      };
```

### 見る検査

文だけ（robustive-harness-ts は、見ない）。

## 11. 権限の行き先がゴールを返すのは、サインインしていない人が断られたときだけ

### 理由

権限の行き先（`unauthorized` の欄のメソッド）は、定義の `static authorizations` の並びに無い種別のアクターが、入口のシーンを始めようとして、断られたときに呼ばれる。返したゴールは、そのまま、応答になる。`null` を返せば、行き先なし（実行は、権限なしの失敗で終わる。HTTP なら 403）。

- ユーザーの状態が変わるのは、サインインしていない人（設定の `subjects.actors` で `signsInAs` を持つ種別。`ActorKind` の `unauthenticated()` が true）→ サインインした人（`signsInAs` の先の種別）、だけ。サインインすれば始められる人に、「サインインを求める」のゴールを返す意味があるのは、サインインしていない人だけ。
- ほかの種別のアクター（サインインした人）が、別のアクターの入口を叩いても、状態を変えて始められるようには、ならない。行き先のゴールを返さず、`null` を返す（権限なしの失敗で終わる）。そのためのゴール（エラー画面）を、定義と図に載せない。
- 書いたゴールは、どれも「そのシーンから、ゴールへ」の線になる（決まり 1）。種別ごとにゴールを返し分けると、ふつうは通らない道のゴールが、図に増える。
- サインインしていない人の種別の全部が、どの入口も始められるユースケース（サインインなど）では、断られることが無いので、書かない（欄は `new Unauthorized() {}` だけ。`scaffold` の骨組みも、注釈を出さない）。

### よい例

決まり 1 の例。サインインしていない人のときだけ、サインインを求めるゴールを返し、ほかは `null`。

```java
  public final Unauthorized unauthorized =
      new Unauthorized() {
        @Override
        public Context<BookRoom, ResponseDirective> バックエンドは空きを確かめる() {
          // ゴールを返すのは、サインインしていない人が断られたときだけ（決まり 11）
          if (actor.kind() instanceof ActorKind kind && kind.unauthenticated()) {
            return withStatus(
                new BookRoom.Goals.サインインしていない場合_フロントエンドはサインインを求める(), 401);
          }
          return null;
        }
      };
```

### 悪い例

(a) だれが断られても、同じゴールを返す（サインインした人にも、サインインを求める）。

```java
        @Override
        public Context<BookRoom, ResponseDirective> バックエンドは空きを確かめる() {
          return withStatus(
              new BookRoom.Goals.サインインしていない場合_フロントエンドはサインインを求める(), 401);
        }
```

(b) 種別ごとに、違うゴールを返し分ける（定義に、エラー画面のゴール `予約できない場合_フロントエンドは予約できないことを伝える` を足したとして。サインインしていない人でない種別に、そのゴールを返す。ふつうは通らない道のゴールと線が、定義と図に増える）。

```java
        @Override
        public Context<BookRoom, ResponseDirective> バックエンドは空きを確かめる() {
          if (actor.kind() instanceof ActorKind kind && kind.unauthenticated()) {
            return withStatus(
                new BookRoom.Goals.サインインしていない場合_フロントエンドはサインインを求める(), 401);
          }
          return withStatus(
              new BookRoom.Goals.予約できない場合_フロントエンドは予約できないことを伝える(), 403);
        }
```

### 見る検査

文だけ（robustive-harness-ts は、権限の行き先のメソッドの中身を見ない。返したゴールは、どれも線として読む）。

## 12. 証拠の型は、道具の interface と、手書きの 1 ファイルで持つ

### 理由

証拠の型（権限を確かめた証拠の値。定義では `Evidence<…>` で書く。`robustive-typescript.md` の決まり 14）は、「確かめた所だけが作れる」ことに意味がある。だれでも作れれば、確かめずに、証拠を求める関数を呼べてしまう。

- **interface は、道具が作る**（`<base>.domain.models.<型>`。`sealed`。毎回、作り直す）。項目ごとのメソッドを持ち、実装してよいクラスを `permits` で名指しする。印を含む関係（書ける証拠は、読める証拠でもある）は、`extends` になる。手で直さない。
- **実装と、作る関数は、手書きの 1 ファイルの中だけ**（定義のファイルの名前から。`accountEvidence.ts` → `AccountEvidence`。`code.java.domainMain` の下。無いときだけ、`scaffold` が骨組みを作る）。実装（`<型>Value`）は final のクラスで、コンストラクタは private のまま。`equals`、`hashCode`、`toString` も持つ（record と同じ比べ方: 同じクラスで、項目がすべて `Objects.equals` なら等しい。`hashCode` は `Objects.hash(項目…)`。`toString` は `<型>[<項目>=<値>, …]`。項目の無い証拠は、同じクラスなら等しい。骨組みが出す。項目を足したときは、3 つも、人が直す。道具は、見ない）。作れるのは、同じファイルの中の作る関数（`<型の名前の頭を小文字に>Of`）だけ。引数と中身は、プロダクトが書く。作る関数は、生の id を受けず、アクターを受けて、中で確かめる（id を受けると、だれでも、好きな id で作れる）。
- **TypeScript に書く証拠は、Scenes が運ぶもの（バックエンドのシーンの値と指示）だけ。** シーンに出ない証拠は、バックエンドが Java なら Java に手で書く（道具の作る証拠を含むなら、`extends` に書けば、`scaffold` が `permits` につなぐ）。バックエンドも TypeScript なら、全部 `Evidence<…>` で書く。手で書く証拠は、interface ごと、手書きの `<base>.domain.models` のフォルダ（`code.java.domainMain` の下）に書く（`sealed` と、実装の private のコンストラクタも、人が書く。道具は、形を見ない）。道具は、そのフォルダの `.java`（じかのファイル）に宣言された interface のうち、ファイルの頭のものと、クラス（か interface）のじかの中のもので、`extends` に道具の作る証拠の名前（短い名前か、完全な名前）を書いたものを、その証拠の `permits` に足す（クラスの中のものは `<外のクラス>.<名前>`）。注釈と文字の中は、読まない。足したあとは、`scaffold` を流す（流す前は、`check` が、古い生成物を言って落とす）。
- **証拠は、権限を確かめた所で作る。入口では作らない。** 入口の責務は、来た値の形のチェックだけ（決まり 9）。アクターから名義を引き、データを引いて確かめるのは、シーンの本体。そこで作った証拠を、次のシーン（入口の無いバックエンドのシーン）の値に渡す。証拠は、入口の値、入口のあるシーンの値、フロントエンドのシーンと goals の値に置けない（道具が、定義の誤りとして止める）。

### よい例

手書きのクラス（`MemberEvidence.java`）。作る関数の引数と中身を書く。作る関数は、アクターを受けて、自分で確かめる（会員か司書のときだけ、その会員の id で作る。ほかは空）。実装のコンストラクタは private のまま。アクター（`LibraryActor`）は、プロダクトが手で書く sealed な interface（実行の仕組みの `Actor` を継ぎ、会員と司書は、会員の id を持つ）。

```java
public final class MemberEvidence {

  private MemberEvidence() {}

  /** アクターが会員か司書のときだけ、その会員の id で作る。ほかのアクターには、空を返す */
  public static Optional<MemberReadAccess> memberReadAccessOf(Actor actor) {
    return switch (actor) {
      case LibraryActor.Member m -> Optional.of(new MemberReadAccessValue(m.memberId()));
      case LibraryActor.Librarian l -> Optional.of(new MemberReadAccessValue(l.memberId()));
      case null, default -> Optional.empty();
    };
  }

  static final class MemberReadAccessValue implements MemberReadAccess {
    private final MemberId memberId;

    private MemberReadAccessValue(MemberId memberId) {
      this.memberId = memberId;
    }

    @Override
    public MemberId memberId() {
      return memberId;
    }

    @Override
    public boolean equals(Object other) {
      return other instanceof MemberReadAccessValue that
          && Objects.equals(this.memberId, that.memberId);
    }

    @Override
    public int hashCode() {
      return Objects.hash(memberId);
    }

    @Override
    public String toString() {
      return "MemberReadAccess[memberId=" + memberId + "]";
    }
  }
}
```

シーンに出ない証拠（リポジトリの関数が受けるだけのもの）は、同じファイルに、interface ごと手で書く（TypeScript には書かない）。道具の作る `MemberReadAccess` を `extends` に書けば、`scaffold` が、生成物の `permits` に `MemberEvidence.MemberWriteAccess` を足す。

```java
  public sealed interface MemberWriteAccess extends MemberReadAccess
      permits MemberWriteAccessValue {}

  /** アクターが司書のときだけ、その会員の id で作る。ほかのアクターには、空を返す */
  public static Optional<MemberWriteAccess> memberWriteAccessOf(Actor actor) {
    return switch (actor) {
      case LibraryActor.Librarian l -> Optional.of(new MemberWriteAccessValue(l.memberId()));
      case null, default -> Optional.empty();
    };
  }

  static final class MemberWriteAccessValue implements MemberWriteAccess {
    … // MemberReadAccessValue と同じ形（private のコンストラクタ、equals、hashCode、toString）
  }
```

```java
// 道具が作る（scaffold を流したあと）
public sealed interface MemberReadAccess
    permits MemberEvidence.MemberWriteAccess, MemberEvidence.MemberReadAccessValue {
  MemberId memberId();
}
```

シーンの本体で、アクターを作る関数に渡して作り、次のシーンへ渡す。

```java
        @Override
        public Context<BorrowBook, ResponseDirective> バックエンドは貸し出しを記録する(BookId bookId) {
          // ここに来るのは、権限の並び（static authorizations）にある会員と司書だけ。証拠は、作る関数が、アクターを見て作る
          MemberReadAccess member = MemberEvidence.memberReadAccessOf(actor).orElseThrow();
          …
          return just(
              new BorrowBook.Alternatives.貸し出し中の場合_バックエンドは予約を受け付ける(
                  bookId, member, availability));
        }
```

### 悪い例

(a) 手書きのファイルの外で、証拠の interface を実装する（`permits` に無いので、Java のコンパイルが止める）。

```java
final class FakeAccess implements MemberReadAccess {
  @Override
  public MemberId memberId() {
    return new MemberId("forged");
  }
}
```

(b) 実装のコンストラクタを広げる（`private` を外す、`record` にする）。同じパッケージのどこからでも作れてしまう。

```java
  static final class MemberReadAccessValue implements MemberReadAccess {
    MemberReadAccessValue(MemberId memberId) { // private でない
      this.memberId = memberId;
    }
    …
  }
```

(c) 入口で、証拠を作る（入口は、来た値の形のチェックだけ。だれに対しても、権限を確かめる前に呼ばれる）。

```java
        @Override
        public Context<BorrowBook, ResponseDirective> バックエンドは貸し出しを記録する(
            入口の値_バックエンドは貸し出しを記録する raw) {
          MemberReadAccess member = MemberEvidence.memberReadAccessOf(actor).orElseThrow();
          …
        }
```

(d) 作る関数が、生の id を受ける（だれでも、好きな id で作れる。アクターを受けて、中で確かめる）。

```java
  public static MemberReadAccess memberReadAccessOf(MemberId memberId) {
    return new MemberReadAccessValue(Objects.requireNonNull(memberId, "memberId"));
  }
```

### 見る検査

Java のコンパイル（ファイルの外の実装は `permits` が、ファイルの外からの `new` は private のコンストラクタが止める。定義に項目を足すと、道具が interface を直し、古い実装は、コンパイルが止める）。定義に証拠の型を足したのに、手書きのファイルに `<型>Value` が無ければ、`scaffold` が `[missing]: missing evidence implementations (add them to this class, with their factory functions):` と、足す形を言う（書き換えない）。手書きのファイルが無ければ、`check` が `missing: <道>` と言って落とす（`scaffold` を流せば、骨組みができる）。手で書く証拠の子を足したのに `scaffold` を流していなければ、`check` が `differs: <生成物の道>` と言って落とす（流せば、`permits` に足される）。コンストラクタを広げること（b）、入口で作ること（c）、作る関数が生の id を受けること（d）は、文だけ（道具は、中身を見ない）。
