import { describe, expect, it } from "vitest"
import { readJavaBehaviors, type JavaSource } from "../src/core/javaBehavior.js"
import { parseScenesSource } from "../src/read/scenes.js"

/** 試験の定義: 取り置きを頼む（バックエンドが Java の、言語をまたぐユースケース） */
const PLACE_HOLD = parseScenesSource(
  "placeHold.ts",
  `import { empty, withValues, type Scenes } from "@robustive/robustive-ts"
export const PlaceHoldScenes = {
  basics: {
    ユーザは取り置きを頼む: withValues<{ bookId: string }>(),
    バックエンドは在庫を確かめる: withValues<{ bookId: string }>(),
    在庫がある場合_バックエンドは取り置きを記録する: withValues<{ bookId: string }>()
  },
  alternatives: {
    在庫が無い場合_バックエンドは順番待ちに入れる: withValues<{ bookId: string }>()
  },
  goals: {
    バックエンドは取り置きの期限を返す: withValues<{ until: string }>(),
    在庫が無い場合_バックエンドは待ちの順番を返す: withValues<{ position: number }>(),
    バックエンドは本が無いことを伝える: empty
  }
} satisfies Scenes
export type PlaceHoldScenes = typeof PlaceHoldScenes
`
).usecases

/** もう 1 つの定義（ほかのユースケースのシーンを作る試験のため） */
const CANCEL_HOLD = parseScenesSource(
  "cancelHold.ts",
  `import { empty, withValues, type Scenes } from "@robustive/robustive-ts"
export const CancelHoldScenes = {
  basics: {
    ユーザは取り置きを取り消す: withValues<{ holdId: string }>(),
    バックエンドは取り置きを消す: withValues<{ holdId: string }>()
  },
  alternatives: empty,
  goals: {
    バックエンドは取り消しを返す: empty
  }
} satisfies Scenes
export type CancelHoldScenes = typeof CancelHoldScenes
`
).usecases

const USECASES = [...PLACE_HOLD, ...CANCEL_HOLD]

const read = (files: readonly JavaSource[]) => readJavaBehaviors(files, USECASES)
const edges = (r: ReturnType<typeof read>, usecase = "placeHold"): string[] =>
  (r.transitions.get(usecase) ?? []).map((t) => `${t.from} -> ${t.to}`)

/** 振る舞いのクラスの頭と終わり */
const behavior = (body: string, head = "PlaceHoldBehavior extends PlaceHoldBehaviorBase") => ({
  file: "PlaceHoldBehavior.java",
  text: `package x.application.behaviors.lending;

import x.domain.usecases.lending.PlaceHold;

public final class ${head} {
${body}
}
`
})

describe("Java の振る舞いの読み手（SPEC 4.11 節）", () => {
  it("メソッドの引数に、アクター（Actor actor）があっても読む。R.<ドメイン>.<ユースケース>.<コース>.<シーン>(…) は、線にしない", () => {
    const r = read([
      behavior(`
  @Override
  protected Context<PlaceHold, ResponseDirective> 入口_バックエンドは在庫を確かめる(
      入口の値_バックエンドは在庫を確かめる raw, Actor actor) throws Exception {
    return raw.bookId()
        .map(bookId -> just(new PlaceHold.バックエンドは在庫を確かめる(bookId)))
        .orElseGet(() -> just(new PlaceHold.バックエンドは本が無いことを伝える()));
  }

  @Override
  protected Context<PlaceHold, ResponseDirective> バックエンドは在庫を確かめる(
      PlaceHold.バックエンドは在庫を確かめる scene, Actor actor) throws Exception {
    if (actor instanceof Members.Member member && member.canHold()) {
      return just(new PlaceHold.在庫がある場合_バックエンドは取り置きを記録する(scene.bookId()));
    }
    new R().lending.placeHold.goals.バックエンドは取り置きの期限を返す("2026-12-31");
    return just(new PlaceHold.在庫が無い場合_バックエンドは順番待ちに入れる(scene.bookId()));
  }`)
    ])
    expect(edges(r)).toEqual([
      "バックエンドは在庫を確かめる -> バックエンドは本が無いことを伝える",
      "バックエンドは在庫を確かめる -> 在庫がある場合_バックエンドは取り置きを記録する",
      "バックエンドは在庫を確かめる -> 在庫が無い場合_バックエンドは順番待ちに入れる"
    ])
    expect(r.unread).toEqual([])
  })

  it("シーンのメソッドの中の new <Usecase>.<シーン>( を、線にする。条件つきの return も、全部", () => {
    const r = read([
      behavior(`
  @Override
  protected Context<PlaceHold, ResponseDirective> バックエンドは在庫を確かめる(
      PlaceHold.バックエンドは在庫を確かめる scene) throws Exception {
    if (deps.shelf().count(scene.bookId()) > 0) {
      return just(new PlaceHold.在庫がある場合_バックエンドは取り置きを記録する(scene.bookId()));
    }
    return just(new PlaceHold.在庫が無い場合_バックエンドは順番待ちに入れる(scene.bookId()));
  }

  @Override
  protected Context<PlaceHold, ResponseDirective> 在庫がある場合_バックエンドは取り置きを記録する(
      PlaceHold.在庫がある場合_バックエンドは取り置きを記録する scene) {
    return just(new PlaceHold.バックエンドは取り置きの期限を返す("2026-12-31"));
  }`)
    ])
    expect(edges(r)).toEqual([
      "バックエンドは在庫を確かめる -> 在庫がある場合_バックエンドは取り置きを記録する",
      "バックエンドは在庫を確かめる -> 在庫が無い場合_バックエンドは順番待ちに入れる",
      "在庫がある場合_バックエンドは取り置きを記録する -> バックエンドは取り置きの期限を返す"
    ])
    expect(r.unread).toEqual([])
    expect(r.warnings).toEqual([])
  })

  it("同じクラスのメソッドを、たどる（呼び出し、this.f(…)、this::f、<クラス>::f）。輪は止まる", () => {
    const r = read([
      behavior(`
  protected Context<PlaceHold, ResponseDirective> バックエンドは在庫を確かめる(PlaceHold.バックエンドは在庫を確かめる scene) {
    return deps.shelf().find(scene.bookId()).map(b -> recorded(b)).orElseGet(this::missing);
  }

  protected Context<PlaceHold, ResponseDirective> 在庫が無い場合_バックエンドは順番待ちに入れる(
      PlaceHold.在庫が無い場合_バックエンドは順番待ちに入れる scene) {
    return Optional.of(1).map(PlaceHoldBehavior::position).orElseGet(() -> this.loop(0));
  }

  private Context<PlaceHold, ResponseDirective> recorded(Book b) {
    return just(new PlaceHold.在庫がある場合_バックエンドは取り置きを記録する(b.id()));
  }

  private Context<PlaceHold, ResponseDirective> missing() {
    return withStatus(new PlaceHold.バックエンドは本が無いことを伝える(), 404);
  }

  private static Context<PlaceHold, ResponseDirective> position(int n) {
    return just(new PlaceHold.在庫が無い場合_バックエンドは待ちの順番を返す(n));
  }

  private Context<PlaceHold, ResponseDirective> loop(int n) {
    return n > 3 ? missing() : loop(n + 1);
  }`)
    ])
    expect(edges(r)).toEqual([
      "バックエンドは在庫を確かめる -> 在庫がある場合_バックエンドは取り置きを記録する",
      "バックエンドは在庫を確かめる -> バックエンドは本が無いことを伝える",
      "在庫が無い場合_バックエンドは順番待ちに入れる -> 在庫が無い場合_バックエンドは待ちの順番を返す",
      "在庫が無い場合_バックエンドは順番待ちに入れる -> バックエンドは本が無いことを伝える"
    ])
    expect(r.unread).toEqual([])
  })

  it("ほかのものの、同じ名前のメソッドの参照（other::f、a.f(…)）は、たどらない", () => {
    const r = read([
      behavior(`
  protected Context<PlaceHold, ResponseDirective> バックエンドは在庫を確かめる(PlaceHold.バックエンドは在庫を確かめる scene) {
    deps.audit().missing();
    return Optional.<Context<PlaceHold, ResponseDirective>>empty().orElseGet(Helpers::missing);
  }

  private Context<PlaceHold, ResponseDirective> missing() {
    return withStatus(new PlaceHold.バックエンドは本が無いことを伝える(), 404);
  }`)
    ])
    expect(edges(r)).toEqual([])
    expect(r.unread.map((u) => [u.scene, u.reason])).toEqual([
      ["バックエンドは本が無いことを伝える", "unreached-method"]
    ])
  })

  it("入口のメソッド（入口_<シーン>）は、そのシーンの処理として読む。自分へ戻るシーンは、線にしない", () => {
    const r = read([
      behavior(`
  @Override
  protected Context<PlaceHold, ResponseDirective> 入口_バックエンドは在庫を確かめる(入口の値_バックエンドは在庫を確かめる raw)
      throws Exception {
    return raw.bookId()
        .map(id -> just(new PlaceHold.バックエンドは在庫を確かめる(id)))
        .orElseGet(() -> withStatus(new PlaceHold.バックエンドは本が無いことを伝える(), 400));
  }`)
    ])
    expect(edges(r)).toEqual(["バックエンドは在庫を確かめる -> バックエンドは本が無いことを伝える"])
    expect(r.unread).toEqual([])
  })

  it("注釈と、文字のリテラルの中は、読まない", () => {
    const r = read([
      behavior(`
  /** new PlaceHold.バックエンドは取り置きの期限を返す(…) を返す */
  protected Context<PlaceHold, ResponseDirective> 在庫がある場合_バックエンドは取り置きを記録する(Object scene) {
    // return just(new PlaceHold.バックエンドは本が無いことを伝える());
    log("new PlaceHold.在庫が無い場合_バックエンドは待ちの順番を返す(1)");
    String block = """
        new PlaceHold.在庫が無い場合_バックエンドは待ちの順番を返す(2)
        """;
    char c = '{';
    return just(new PlaceHold.バックエンドは取り置きの期限を返す("}{)"));
  }`)
    ])
    expect(edges(r)).toEqual([
      "在庫がある場合_バックエンドは取り置きを記録する -> バックエンドは取り置きの期限を返す"
    ])
    expect(r.unread).toEqual([])
  })

  it("読めない書き方 (a): ユースケースの名前を付けずに作る（new <シーン>(…)）。線にしない", () => {
    const r = read([
      behavior(`
  protected Context<PlaceHold, ResponseDirective> 在庫がある場合_バックエンドは取り置きを記録する(Object scene) {
    return just(new バックエンドは取り置きの期限を返す("2026-12-31"));
  }`)
    ])
    expect(edges(r)).toEqual([])
    expect(r.unread).toEqual([
      {
        file: "PlaceHoldBehavior.java",
        line: 8,
        usecase: "placeHold",
        course: "goals",
        scene: "バックエンドは取り置きの期限を返す",
        reason: "no-usecase-name"
      }
    ])
  })

  it("読めない書き方 (b): 振る舞いのクラスの外で作る（手伝いのクラス、間に親を挟んだクラス、ほかのユースケースのクラス）", () => {
    const helper = {
      file: "HoldReplies.java",
      text: `package x.application.behaviors.lending;

final class HoldReplies {
  static PlaceHold.バックエンドは本が無いことを伝える missing() {
    return new PlaceHold.バックエンドは本が無いことを伝える();
  }
}
`
    }
    const between = behavior(
      `
  protected Context<PlaceHold, ResponseDirective> 在庫がある場合_バックエンドは取り置きを記録する(Object scene) {
    return just(new PlaceHold.バックエンドは取り置きの期限を返す("2026-12-31"));
  }`,
      "PlaceHoldBehavior extends LoggingBehavior"
    )
    const other = {
      file: "CancelHoldBehavior.java",
      text: `public final class CancelHoldBehavior extends CancelHoldBehaviorBase {
  protected Context<CancelHold, ResponseDirective> バックエンドは取り置きを消す(Object scene) {
    return just(new PlaceHold.バックエンドは本が無いことを伝える());
  }
}
`
    }
    const r = read([helper, between, other])
    expect(edges(r)).toEqual([])
    expect(edges(r, "cancelHold")).toEqual([])
    expect(r.unread.map((u) => [u.file, u.line, u.usecase, u.scene, u.reason])).toEqual([
      [
        "HoldReplies.java",
        5,
        "placeHold",
        "バックエンドは本が無いことを伝える",
        "outside-behavior"
      ],
      [
        "PlaceHoldBehavior.java",
        8,
        "placeHold",
        "バックエンドは取り置きの期限を返す",
        "outside-behavior"
      ],
      [
        "CancelHoldBehavior.java",
        3,
        "placeHold",
        "バックエンドは本が無いことを伝える",
        "outside-behavior"
      ]
    ])
  })

  it("読めない書き方 (c): フィールドのラムダの中で作る。どこからもたどれないメソッドの中も、言う", () => {
    const r = read([
      behavior(`
  private final Supplier<Context<PlaceHold, ResponseDirective>> missing =
      () -> withStatus(new PlaceHold.バックエンドは本が無いことを伝える(), 404);

  private final Function<Integer, Context<PlaceHold, ResponseDirective>> waiting = n -> {
    return just(new PlaceHold.在庫が無い場合_バックエンドは待ちの順番を返す(n));
  };

  protected Context<PlaceHold, ResponseDirective> バックエンドは在庫を確かめる(Object scene) {
    return missing.get();
  }

  private Context<PlaceHold, ResponseDirective> unused() {
    return just(new PlaceHold.在庫がある場合_バックエンドは取り置きを記録する("x"));
  }`)
    ])
    expect(edges(r)).toEqual([])
    expect(r.unread.map((u) => [u.line, u.scene, u.reason])).toEqual([
      [8, "バックエンドは本が無いことを伝える", "field-lambda"],
      [11, "在庫が無い場合_バックエンドは待ちの順番を返す", "field-lambda"],
      [19, "在庫がある場合_バックエンドは取り置きを記録する", "unreached-method"]
    ])
  })

  it("定義に無いユースケースと、入れ子の record は、黙って飛ばす。定義のユースケースの、無いシーンは、警告する", () => {
    const r = read([
      behavior(`
  protected Context<PlaceHold, ResponseDirective> バックエンドは在庫を確かめる(Object scene) {
    new Other.何かのシーン();
    new 何かのクラス();
    return just(new PlaceHold.バックエンドは存在しない(new PlaceHold.在庫が無い場合_バックエンドは待ちの順番を返す.Item(1)));
  }`)
    ])
    expect(edges(r)).toEqual([])
    expect(r.unread).toEqual([])
    expect(r.warnings).toEqual([
      "PlaceHoldBehavior.java:10: placeHold の定義に、シーン「バックエンドは存在しない」が無い（new PlaceHold.バックエンドは存在しない(…)）"
    ])
  })

  it("パッケージを付けた名前（new a.b.PlaceHold.X(、extends a.b.PlaceHoldBehaviorBase）も読む。注釈の引数は飛ばす", () => {
    const r = read([
      behavior(
        `
  @SuppressWarnings({"unchecked", "rawtypes"})
  @Override
  protected Context<PlaceHold, ResponseDirective> 在庫がある場合_バックエンドは取り置きを記録する(Object scene) {
    return just(new x.domain.usecases.lending.PlaceHold.バックエンドは取り置きの期限を返す("2026-12-31"));
  }`,
        "PlaceHoldBehavior extends x.application.behaviors.lending.PlaceHoldBehaviorBase implements Marker"
      )
    ])
    expect(edges(r)).toEqual([
      "在庫がある場合_バックエンドは取り置きを記録する -> バックエンドは取り置きの期限を返す"
    ])
  })

  it("同じ入力からは、同じ結果（並びは、ファイルを渡した順、行の順）", () => {
    const files = [
      behavior(`
  protected Context<PlaceHold, ResponseDirective> バックエンドは在庫を確かめる(Object scene) {
    return just(new バックエンドは本が無いことを伝える());
  }`)
    ]
    expect(JSON.stringify([...read(files).transitions], null, 0)).toBe(
      JSON.stringify([...read(files).transitions], null, 0)
    )
    expect(read(files).unread).toEqual(read(files).unread)
  })
})
