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

/** 振る舞いのクラスの頭と終わり（何も継がない、手で書くクラス） */
const behavior = (body: string, head = "PlaceHoldBehavior") => ({
  file: "PlaceHoldBehavior.java",
  text: `package x.implementation.behaviors.lending;

import static x.implementation.behaviors.lending.PlaceHoldDelegate.just;

import x.implementation.behaviors.lending.PlaceHoldDelegate.Endpoints;
import x.implementation.behaviors.lending.PlaceHoldDelegate.Scenes;
import x.implementation.behaviors.lending.PlaceHoldDelegate.Unauthorized;
import x.domain.usecases.lending.PlaceHoldUsecase.PlaceHold;

public final class ${head} {
  private final Deps deps;
  private final Actor actor;

  public PlaceHoldBehavior(Deps deps, Actor actor) {
    this.deps = deps;
    this.actor = actor;
  }
${body}
}
`
})

/** 文の中の、needle のある行（1 から） */
const lineOf = (text: string, needle: string): number => {
  const at = text.indexOf(needle)
  if (at < 0) throw new Error(`無い: ${needle}`)
  return text.slice(0, at).split("\n").length
}

describe("Java の振る舞いの読み手（SPEC 4.11 節）", () => {
  it("欄 scenes の、その場で書くクラスの中の、シーンの名前のメソッドを読む（basics と alternatives を 1 つに並べる。コースは、定義から名前で引く）。new <Usecase>.<コース>.<シーン>( を線にする。条件つきの return も、全部", () => {
    const r = read([
      behavior(`
  public final Scenes scenes =
      new Scenes() {
        @Override
        public Context<PlaceHold, ResponseDirective> バックエンドは在庫を確かめる(String bookId) {
          if (deps.shelf().count(bookId) > 0) {
            return just(new PlaceHold.Basics.在庫がある場合_バックエンドは取り置きを記録する(bookId));
          }
          return just(new PlaceHold.Alternatives.在庫が無い場合_バックエンドは順番待ちに入れる(bookId));
        }

        @Override
        public Context<PlaceHold, ResponseDirective> 在庫がある場合_バックエンドは取り置きを記録する(String bookId) {
          return just(new PlaceHold.Goals.バックエンドは取り置きの期限を返す("2026-12-31"));
        }

        @Override
        public Context<PlaceHold, ResponseDirective> 在庫が無い場合_バックエンドは順番待ちに入れる(String bookId) {
          return just(new PlaceHold.Goals.在庫が無い場合_バックエンドは待ちの順番を返す(1));
        }
      };`)
    ])
    expect(edges(r)).toEqual([
      "バックエンドは在庫を確かめる -> 在庫がある場合_バックエンドは取り置きを記録する",
      "バックエンドは在庫を確かめる -> 在庫が無い場合_バックエンドは順番待ちに入れる",
      "在庫がある場合_バックエンドは取り置きを記録する -> バックエンドは取り置きの期限を返す",
      "在庫が無い場合_バックエンドは順番待ちに入れる -> 在庫が無い場合_バックエンドは待ちの順番を返す"
    ])
    expect(r.unread).toEqual([])
    expect(r.warnings).toEqual([])
  })

  it("欄 endpoints の中の入口のメソッドは、そのシーンの処理。自分のシーンを作るのは、線にしない。ゴールへ行くのは、線", () => {
    const r = read([
      behavior(`
  public final Endpoints endpoints =
      new Endpoints() {
        @Override
        public Context<PlaceHold, ResponseDirective> バックエンドは在庫を確かめる(
            入口の値_バックエンドは在庫を確かめる raw) {
          return raw.bookId()
              .map(id -> just(new PlaceHold.Basics.バックエンドは在庫を確かめる(id)))
              .orElseGet(() -> withStatus(new PlaceHold.Goals.バックエンドは本が無いことを伝える(), 400));
        }

        @Override
        public Context<PlaceHold, ResponseDirective> 在庫が無い場合_バックエンドは順番待ちに入れる(
            入口の値_在庫が無い場合_バックエンドは順番待ちに入れる raw) {
          return just(new PlaceHold.Alternatives.在庫が無い場合_バックエンドは順番待ちに入れる("x"));
        }
      };`)
    ])
    expect(edges(r)).toEqual(["バックエンドは在庫を確かめる -> バックエンドは本が無いことを伝える"])
    expect(r.unread).toEqual([])
    expect(r.warnings).toEqual([])
  })

  it("欄 unauthorized の中の、権限の行き先のメソッドも、そのシーンの処理（行き先のゴールへの線）。書かなければ、線は無い", () => {
    const r = read([
      behavior(`
  public final Unauthorized unauthorized =
      new Unauthorized() {
        @Override
        public Context<PlaceHold, ResponseDirective> バックエンドは在庫を確かめる() {
          return forbidden();
        }
      };

  private Context<PlaceHold, ResponseDirective> forbidden() {
    return withStatus(new PlaceHold.Goals.バックエンドは本が無いことを伝える(), 403);
  }`)
    ])
    expect(edges(r)).toEqual(["バックエンドは在庫を確かめる -> バックエンドは本が無いことを伝える"])
    expect(r.unread).toEqual([])
  })

  it("外のクラスのメソッドと、同じ入れ物のメソッドを、たどる（f(…)、this.f(…)、<クラス>.this.f(…)、this::f、<クラス>::f）。輪は止まる", () => {
    const r = read([
      behavior(`
  public final Scenes scenes =
      new Scenes() {
        @Override
        public Context<PlaceHold, ResponseDirective> バックエンドは在庫を確かめる(String bookId) {
          return deps.shelf().find(bookId).map(b -> recorded(b)).orElseGet(this::missing);
        }

        @Override
        public Context<PlaceHold, ResponseDirective> 在庫がある場合_バックエンドは取り置きを記録する(String bookId) {
          return PlaceHoldBehavior.this.until(bookId);
        }

        private Context<PlaceHold, ResponseDirective> missing() {
          return withStatus(new PlaceHold.Goals.バックエンドは本が無いことを伝える(), 404);
        }

        @Override
        public Context<PlaceHold, ResponseDirective> 在庫が無い場合_バックエンドは順番待ちに入れる(String bookId) {
          return Optional.of(1).map(PlaceHoldBehavior::position).orElseGet(() -> loop(0));
        }
      };

  private Context<PlaceHold, ResponseDirective> recorded(Book b) {
    return just(new PlaceHold.Basics.在庫がある場合_バックエンドは取り置きを記録する(b.id()));
  }

  private Context<PlaceHold, ResponseDirective> until(String bookId) {
    return just(new PlaceHold.Goals.バックエンドは取り置きの期限を返す("2026-12-31"));
  }

  private static Context<PlaceHold, ResponseDirective> position(int n) {
    return just(new PlaceHold.Goals.在庫が無い場合_バックエンドは待ちの順番を返す(n));
  }

  private Context<PlaceHold, ResponseDirective> loop(int n) {
    return n > 3 ? just(new PlaceHold.Goals.バックエンドは本が無いことを伝える()) : this.loop(n + 1);
  }`)
    ])
    expect(edges(r)).toEqual([
      "バックエンドは在庫を確かめる -> 在庫がある場合_バックエンドは取り置きを記録する",
      "バックエンドは在庫を確かめる -> バックエンドは本が無いことを伝える",
      "在庫がある場合_バックエンドは取り置きを記録する -> バックエンドは取り置きの期限を返す",
      "在庫が無い場合_バックエンドは順番待ちに入れる -> 在庫が無い場合_バックエンドは待ちの順番を返す",
      "在庫が無い場合_バックエンドは順番待ちに入れる -> バックエンドは本が無いことを伝える"
    ])
    expect(r.unread).toEqual([])
  })

  it("ほかのものの、同じ名前のメソッドの参照（Other::f、a.f(…)）は、たどらない", () => {
    const r = read([
      behavior(`
  public final Scenes scenes =
      new Scenes() {
        @Override
        public Context<PlaceHold, ResponseDirective> バックエンドは在庫を確かめる(String bookId) {
          deps.audit().missing();
          return Optional.<Context<PlaceHold, ResponseDirective>>empty().orElseGet(Helpers::missing);
        }
      };

  private Context<PlaceHold, ResponseDirective> missing() {
    return withStatus(new PlaceHold.Goals.バックエンドは本が無いことを伝える(), 404);
  }`)
    ])
    expect(edges(r)).toEqual([])
    expect(r.unread.map((u) => [u.scene, u.reason])).toEqual([
      ["バックエンドは本が無いことを伝える", "unreached-method"]
    ])
  })

  it("basics と alternatives のシーンの名前でないメソッド（goals のシーンの名前など）は、シーンの処理でない（たどれなければ、その中の式は、たどれない所）", () => {
    const r = read([
      behavior(`
  public final Scenes scenes =
      new Scenes() {
        public Context<PlaceHold, ResponseDirective> 在庫が無い場合_バックエンドは待ちの順番を返す(int position) {
          return just(new PlaceHold.Goals.バックエンドは本が無いことを伝える());
        }
      };`)
    ])
    expect(edges(r)).toEqual([])
    expect(r.unread.map((u) => [u.scene, u.reason])).toEqual([
      ["バックエンドは本が無いことを伝える", "unreached-method"]
    ])
  })

  it("前の形（シーンの名前の、外のクラスのメソッド）は、シーンの処理と見ない", () => {
    const r = read([
      behavior(`
  protected Context<PlaceHold, ResponseDirective> バックエンドは在庫を確かめる(Object scene) {
    return just(new PlaceHold.Goals.バックエンドは本が無いことを伝える());
  }`)
    ])
    expect(edges(r)).toEqual([])
    expect(r.unread.map((u) => [u.scene, u.reason])).toEqual([
      ["バックエンドは本が無いことを伝える", "unreached-method"]
    ])
  })

  it("注釈と、文字のリテラルの中は、読まない", () => {
    const r = read([
      behavior(`
  public final Scenes scenes =
      new Scenes() {
        /** new PlaceHold.Goals.バックエンドは取り置きの期限を返す(…) を返す */
        public Context<PlaceHold, ResponseDirective> 在庫がある場合_バックエンドは取り置きを記録する(String id) {
          // return just(new PlaceHold.Goals.バックエンドは本が無いことを伝える());
          log("new PlaceHold.Goals.在庫が無い場合_バックエンドは待ちの順番を返す(1)");
          String block = """
              new PlaceHold.Goals.在庫が無い場合_バックエンドは待ちの順番を返す(2)
              """;
          char c = '{';
          return just(new PlaceHold.Goals.バックエンドは取り置きの期限を返す("}{)"));
        }
      };`)
    ])
    expect(edges(r)).toEqual([
      "在庫がある場合_バックエンドは取り置きを記録する -> バックエンドは取り置きの期限を返す"
    ])
    expect(r.unread).toEqual([])
  })

  it("読めない書き方 (a): ユースケースとコースの名前を付けずに作る（new <シーン>(、new Goals.<シーン>(、前の形の new <Usecase>.<シーン>(）。線にしない", () => {
    const file = behavior(`
  public final Scenes scenes =
      new Scenes() {
        public Context<PlaceHold, ResponseDirective> 在庫がある場合_バックエンドは取り置きを記録する(String id) {
          if (id.isEmpty()) return just(new バックエンドは本が無いことを伝える());
          if (id.length() > 9) return just(new Goals.在庫が無い場合_バックエンドは待ちの順番を返す(1));
          return just(new PlaceHold.バックエンドは取り置きの期限を返す("2026-12-31"));
        }
      };`)
    const r = read([file])
    expect(edges(r)).toEqual([])
    expect(r.unread).toEqual([
      {
        file: "PlaceHoldBehavior.java",
        line: lineOf(file.text, "new バックエンドは本が無いことを伝える"),
        usecase: "placeHold",
        course: "goals",
        scene: "バックエンドは本が無いことを伝える",
        reason: "no-usecase-name"
      },
      {
        file: "PlaceHoldBehavior.java",
        line: lineOf(file.text, "new Goals."),
        usecase: "placeHold",
        course: "goals",
        scene: "在庫が無い場合_バックエンドは待ちの順番を返す",
        reason: "no-usecase-name"
      },
      {
        file: "PlaceHoldBehavior.java",
        line: lineOf(file.text, "new PlaceHold.バックエンドは取り置きの期限を返す"),
        usecase: "placeHold",
        course: "goals",
        scene: "バックエンドは取り置きの期限を返す",
        reason: "no-usecase-name"
      }
    ])
  })

  it("読めない書き方 (b): 振る舞いのクラスの外で作る（手伝いのクラス、ほかのユースケースのクラス）", () => {
    const helper = {
      file: "HoldReplies.java",
      text: `package x.implementation.behaviors.lending;

final class HoldReplies {
  static PlaceHold.Goals.バックエンドは本が無いことを伝える missing() {
    return new PlaceHold.Goals.バックエンドは本が無いことを伝える();
  }
}
`
    }
    const other = {
      file: "CancelHoldBehavior.java",
      text: `public final class CancelHoldBehavior {
  public final Scenes scenes =
      new Scenes() {
        public Context<CancelHold, ResponseDirective> バックエンドは取り置きを消す(String holdId) {
          return just(new PlaceHold.Goals.バックエンドは本が無いことを伝える());
        }
      };
}
`
    }
    const r = read([helper, other])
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
        "CancelHoldBehavior.java",
        5,
        "placeHold",
        "バックエンドは本が無いことを伝える",
        "outside-behavior"
      ]
    ])
  })

  it("extends や implements が付いていても、振る舞いのクラスとして読む（親は、手がかりにしない）", () => {
    const r = read([
      behavior(
        `
  public final Scenes scenes =
      new Scenes() {
        public Context<PlaceHold, ResponseDirective> 在庫がある場合_バックエンドは取り置きを記録する(String id) {
          return just(new PlaceHold.Goals.バックエンドは取り置きの期限を返す("2026-12-31"));
        }
      };`,
        "PlaceHoldBehavior extends LoggingBehavior implements Marker"
      )
    ])
    expect(edges(r)).toEqual([
      "在庫がある場合_バックエンドは取り置きを記録する -> バックエンドは取り置きの期限を返す"
    ])
    expect(r.unread).toEqual([])
  })

  it("読めない書き方 (c): 3 つの欄のほかのフィールドの中、3 つの欄の中でも入れ物の外のラムダの中で作る。たどれないメソッド、コンストラクタ、入れ物の使わないメソッドの中も、言う", () => {
    const file = {
      file: "PlaceHoldBehavior.java",
      text: `public final class PlaceHoldBehavior {
  private final Supplier<Context<PlaceHold, ResponseDirective>> missing =
      () -> withStatus(new PlaceHold.Goals.バックエンドは本が無いことを伝える(), 404);

  private final Object first;

  public PlaceHoldBehavior(Deps deps, Actor actor) {
    this.first = new PlaceHold.Goals.バックエンドは取り置きの期限を返す("x");
  }

  public final Endpoints endpoints =
      wrap(
          new Endpoints() {
            public Context<PlaceHold, ResponseDirective> バックエンドは在庫を確かめる(入口の値 raw) {
              return missing.get();
            }
          },
          () -> just(new PlaceHold.Alternatives.在庫が無い場合_バックエンドは順番待ちに入れる("x")));

  public final Scenes scenes =
      new Scenes() {
        private Context<PlaceHold, ResponseDirective> spare() {
          return just(new PlaceHold.Basics.在庫がある場合_バックエンドは取り置きを記録する("x"));
        }
      };

  private Context<PlaceHold, ResponseDirective> unused() {
    return just(new PlaceHold.Goals.在庫が無い場合_バックエンドは待ちの順番を返す(1));
  }
}
`
    }
    const r = read([file])
    expect(edges(r)).toEqual([])
    expect(r.unread.map((u) => [u.line, u.scene, u.reason])).toEqual([
      [3, "バックエンドは本が無いことを伝える", "field-lambda"],
      [8, "バックエンドは取り置きの期限を返す", "unreached-method"],
      [18, "在庫が無い場合_バックエンドは順番待ちに入れる", "field-lambda"],
      [23, "在庫がある場合_バックエンドは取り置きを記録する", "unreached-method"],
      [28, "在庫が無い場合_バックエンドは待ちの順番を返す", "unreached-method"]
    ])
  })

  it("定義に無いユースケースと、入れ子の record は、黙って飛ばす。定義のユースケースの、そのコースに無いシーンは、警告する", () => {
    const file = behavior(`
  public final Scenes scenes =
      new Scenes() {
        public Context<PlaceHold, ResponseDirective> バックエンドは在庫を確かめる(String id) {
          new Other.Goals.何かのシーン();
          new 何かのクラス();
          new PlaceHold.Goals.在庫が無い場合_バックエンドは待ちの順番を返す.Item(1);
          if (id.isEmpty()) return just(new PlaceHold.Basics.バックエンドは本が無いことを伝える());
          return just(new PlaceHold.Goals.バックエンドは存在しない());
        }
      };`)
    const r = read([file])
    expect(edges(r)).toEqual([])
    expect(r.unread).toEqual([])
    expect(r.warnings).toEqual([
      `PlaceHoldBehavior.java:${lineOf(file.text, "new PlaceHold.Basics.バックエンドは本が無い")}: placeHold has no scene "バックエンドは本が無いことを伝える" in basics (new PlaceHold.Basics.バックエンドは本が無いことを伝える(…))`,
      `PlaceHoldBehavior.java:${lineOf(file.text, "new PlaceHold.Goals.バックエンドは存在しない")}: placeHold has no scene "バックエンドは存在しない" in goals (new PlaceHold.Goals.バックエンドは存在しない(…))`
    ])
  })

  it("渡していないユースケース（environments の exclude で外したもの）の振る舞いのシーンは、同じ名前のシーンを持つ、渡したユースケースに結ばない（読めなかった式にも、線にもしない）", () => {
    // placeHoldOnMobile は、placeHold と同じ名前のシーンを持つが、定義として渡さない
    const own = behavior(`
  public final Scenes scenes =
      new Scenes() {
        public Context<PlaceHold, ResponseDirective> バックエンドは在庫を確かめる(String id) {
          return just(new PlaceHold.Basics.在庫がある場合_バックエンドは取り置きを記録する(id));
        }
      };`)
    const other = {
      file: "PlaceHoldOnMobileBehavior.java",
      text: `package x.implementation.behaviors.lending;

public final class PlaceHoldOnMobileBehavior {
  public final Scenes scenes =
      new Scenes() {
        public Context<PlaceHoldOnMobile, ResponseDirective> バックエンドは在庫を確かめる(String id) {
          if (id.isEmpty()) return just(new PlaceHoldOnMobile.Goals.バックエンドは本が無いことを伝える());
          return just(new PlaceHoldOnMobile.Basics.在庫がある場合_バックエンドは取り置きを記録する(id));
        }

        public Context<PlaceHoldOnMobile, ResponseDirective> 在庫がある場合_バックエンドは取り置きを記録する(String id) {
          return just(new PlaceHoldOnMobile.Goals.バックエンドは取り置きの期限を返す("2026-12-31"));
        }
      };
}
`
    }
    const r = read([own, other])
    expect(edges(r)).toEqual([
      "バックエンドは在庫を確かめる -> 在庫がある場合_バックエンドは取り置きを記録する"
    ])
    expect([...r.transitions.keys()]).toEqual(["placeHold"])
    expect(r.unread).toEqual([])
    expect(r.warnings).toEqual([])
    // 振る舞いのクラスの外（手伝いのクラス）でも、同じ
    const helper = {
      file: "Helper.java",
      text: `class Helper {
  Object f() {
    return new PlaceHoldOnMobile.Basics.在庫がある場合_バックエンドは取り置きを記録する("x");
  }
}
`
    }
    expect(read([helper]).unread).toEqual([])
  })

  it("外したユースケース（excluded）の振る舞いのクラスの中は、名前を付けずに作る式（new Basics.X(、new X(）も、読まない。渡さなければ、今までどおり。手伝いのクラスと、今のユースケースの中は、今までどおり言う", () => {
    // placeHoldOnMobile は、placeHold と同じ名前のシーンを持つが、今の environment から外した
    const mobile = {
      file: "PlaceHoldOnMobileBehavior.java",
      text: `package x.implementation.behaviors.lending;

public final class PlaceHoldOnMobileBehavior {
  public final Scenes scenes =
      new Scenes() {
        public Context<PlaceHoldOnMobile, ResponseDirective> バックエンドは在庫を確かめる(String id) {
          if (id.isEmpty()) return just(new バックエンドは本が無いことを伝える());
          return just(new Basics.在庫がある場合_バックエンドは取り置きを記録する(id));
        }
      };
}
`
    }
    const excluded = ["placeHoldOnMobile"]
    // (1) 渡せば、線にも、読めなかった式にも、警告にもしない
    const skipped = readJavaBehaviors([mobile], USECASES, excluded)
    expect([...skipped.transitions.keys()]).toEqual([])
    expect(skipped.unread).toEqual([])
    expect(skipped.warnings).toEqual([])
    // (2) 渡さなければ、今までどおり（シーンの名前から、placeHold を当てて、振る舞いのクラスの外と言う）
    expect(read([mobile]).unread.map((u) => [u.line, u.usecase, u.scene, u.reason])).toEqual([
      [
        lineOf(mobile.text, "new バックエンドは本が無い"),
        "placeHold",
        "バックエンドは本が無いことを伝える",
        "outside-behavior"
      ],
      [
        lineOf(mobile.text, "new Basics."),
        "placeHold",
        "在庫がある場合_バックエンドは取り置きを記録する",
        "outside-behavior"
      ]
    ])
    // (3) 設定のどのユースケースの振る舞いでもないクラス（手伝いのクラス）の中は、渡しても、今までどおり言う
    const helper = {
      file: "RetryBehavior.java",
      text: `final class RetryBehavior {
  Object f() {
    return new Basics.在庫がある場合_バックエンドは取り置きを記録する("x");
  }
}
`
    }
    expect(
      readJavaBehaviors([helper], USECASES, excluded).unread.map((u) => [
        u.line,
        u.usecase,
        u.reason
      ])
    ).toEqual([[3, "placeHold", "outside-behavior"]])
    // (4) 今のユースケースの振る舞いの中の、名前の無い式は、渡しても、今までどおり言う
    const own = behavior(`
  public final Scenes scenes =
      new Scenes() {
        public Context<PlaceHold, ResponseDirective> 在庫がある場合_バックエンドは取り置きを記録する(String id) {
          return just(new バックエンドは本が無いことを伝える());
        }
      };`)
    expect(
      readJavaBehaviors([own], USECASES, excluded).unread.map((u) => [u.usecase, u.scene, u.reason])
    ).toEqual([["placeHold", "バックエンドは本が無いことを伝える", "no-usecase-name"]])
  })

  it("前に名前の付いた形（new R.Lending.PlaceHold.Goals.X(、パッケージつき、new a.b.PlaceHoldDelegate.Scenes() {）も読む。注釈の引数は飛ばす", () => {
    const r = read([
      behavior(`
  public final Scenes scenes =
      new x.implementation.behaviors.lending.PlaceHoldDelegate.Scenes() {
        @SuppressWarnings({"unchecked", "rawtypes"})
        @Override
        public Context<PlaceHold, ResponseDirective> 在庫がある場合_バックエンドは取り置きを記録する(String id) {
          if (id.isEmpty()) return just(new R.Lending.PlaceHold.Goals.バックエンドは本が無いことを伝える());
          return just(
              new x.domain.usecases.lending.PlaceHoldUsecase.PlaceHold.Goals.バックエンドは取り置きの期限を返す(
                  "2026-12-31"));
        }
      };`)
    ])
    expect(edges(r)).toEqual([
      "在庫がある場合_バックエンドは取り置きを記録する -> バックエンドは本が無いことを伝える",
      "在庫がある場合_バックエンドは取り置きを記録する -> バックエンドは取り置きの期限を返す"
    ])
    expect(r.unread).toEqual([])
  })

  it("前の形（コースごとの欄 basics／alternatives、new Endpoints(new Endpoints.Basics() {…})）は、読まずに、欄ごとに 1 度、書き直すように警告する。中のシーンを作る式は、読めなかった式（フィールドの中）", () => {
    const file = behavior(`
  public final Endpoints endpoints =
      new Endpoints(
          new Endpoints.Basics() {
            @Override
            public Context<PlaceHold, ResponseDirective> バックエンドは在庫を確かめる(
                入口の値_バックエンドは在庫を確かめる raw) {
              return just(new PlaceHold.Basics.バックエンドは在庫を確かめる("x"));
            }
          });

  public final Unauthorized unauthorized = new Unauthorized(new Unauthorized.Basics() {});

  public final Basics basics =
      new Basics() {
        @Override
        public Context<PlaceHold, ResponseDirective> バックエンドは在庫を確かめる(String bookId) {
          return just(new PlaceHold.Basics.在庫がある場合_バックエンドは取り置きを記録する(bookId));
        }
      };

  public final Alternatives alternatives =
      new Alternatives() {
        @Override
        public Context<PlaceHold, ResponseDirective> 在庫が無い場合_バックエンドは順番待ちに入れる(String bookId) {
          return just(new PlaceHold.Goals.在庫が無い場合_バックエンドは待ちの順番を返す(1));
        }
      };`)
    const r = read([file])
    expect(edges(r)).toEqual([])
    const fix =
      " is in the old form (one field per course); the fields are endpoints, unauthorized and scenes, not split by course (put the scene methods of basics and alternatives in scenes = new Scenes() {…}; rule 1 of rules/java.md)"
    expect(r.warnings).toEqual([
      `PlaceHoldBehavior.java:${lineOf(file.text, "public final Endpoints endpoints")}: the field "endpoints" of PlaceHoldBehavior${fix}`,
      `PlaceHoldBehavior.java:${lineOf(file.text, "public final Unauthorized unauthorized")}: the field "unauthorized" of PlaceHoldBehavior${fix}`,
      `PlaceHoldBehavior.java:${lineOf(file.text, "public final Basics basics")}: the field "basics" of PlaceHoldBehavior${fix}`,
      `PlaceHoldBehavior.java:${lineOf(file.text, "public final Alternatives alternatives")}: the field "alternatives" of PlaceHoldBehavior${fix}`
    ])
    expect(r.unread.map((u) => [u.scene, u.reason])).toEqual([
      ["バックエンドは在庫を確かめる", "field-lambda"],
      ["在庫がある場合_バックエンドは取り置きを記録する", "field-lambda"],
      ["在庫が無い場合_バックエンドは待ちの順番を返す", "field-lambda"]
    ])
  })

  it("同じ入力からは、同じ結果（並びは、ファイルを渡した順、行の順）", () => {
    const files = [
      behavior(`
  public final Scenes scenes =
      new Scenes() {
        public Context<PlaceHold, ResponseDirective> バックエンドは在庫を確かめる(String id) {
          if (id.isEmpty()) return just(new バックエンドは本が無いことを伝える());
          return just(new PlaceHold.Basics.在庫がある場合_バックエンドは取り置きを記録する(id));
        }
      };`)
    ]
    expect(JSON.stringify([...read(files).transitions], null, 0)).toBe(
      JSON.stringify([...read(files).transitions], null, 0)
    )
    expect(read(files).unread).toEqual(read(files).unread)
  })
})
