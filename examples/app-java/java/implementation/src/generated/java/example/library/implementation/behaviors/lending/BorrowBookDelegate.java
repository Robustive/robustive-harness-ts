// 生成物。手で直さない（robustive scaffold で作り直す）。定義: src/domain/usecases/lending/borrowBook.ts、src/implementation/shared/behaviors/lending/borrowBook.behavior.ts
package example.library.implementation.behaviors.lending;

import example.library.domain.models.Availability;
import example.library.domain.models.BookId;
import example.library.domain.models.MemberId;
import example.library.domain.usecases.ResponseDirective;
import example.library.domain.usecases.lending.BorrowBookUsecase.BorrowBook;
import io.github.robustive.Actor;
import io.github.robustive.Context;
import io.github.robustive.RawValue;
import io.github.robustive.RawValues;
import io.github.robustive.ScenarioDelegate;
import io.github.robustive.SceneNotFound;
import io.github.robustive.ShouldNotRunHere;
import io.github.robustive.Usecase;
import java.util.Objects;
import java.util.Optional;
import java.util.function.Function;

/**
 * 本を借りる（lending.borrowBook）の、バックエンドの振る舞いをつなぐ（実行の仕組みの {@code ScenarioDelegate}）。
 * 手で書く {@code BorrowBookBehavior} の欄を、名前でじかに読んで、シーンと入口と権限の行き先を振り分ける。
 * 手で書くクラスは、アクターが同じ（同じインスタンス）あいだ、1 つを使い回す。
 * 入口は、入口の型（{@code BorrowBookEndpoints}）にあるシーン。
 */
public final class BorrowBookDelegate implements ScenarioDelegate<BorrowBook, ResponseDirective> {
  private static final String DOMAIN = BorrowBook.FACTORY.domain();
  private static final String USECASE = BorrowBook.FACTORY.usecase();

  /** basics の、バックエンドのシーン（引数は、シーンの項目） */
  public interface Basics {
    /** basics: バックエンドは貸し出しを記録する */
    Context<BorrowBook, ResponseDirective> バックエンドは貸し出しを記録する(BookId bookId) throws Exception;
  }

  /** alternatives の、バックエンドのシーン（引数は、シーンの項目） */
  public interface Alternatives {
    /** alternatives: 貸し出し中の場合_バックエンドは予約を受け付ける */
    Context<BorrowBook, ResponseDirective> 貸し出し中の場合_バックエンドは予約を受け付ける(
        BookId bookId, MemberId memberId, Availability availability) throws Exception;
  }

  /**
   * 入口（外から来た、まだ確かめていない値から、始めのシーンを作る）。コースごと。
   * 入口は、来た値の形のチェックだけ（アクターも口の束も使わない。規約の決まり 9）。
   */
  public static final class Endpoints {

    /** basics の入口 */
    public interface Basics {
      /** 入口: basics.バックエンドは貸し出しを記録する。本文は、まだ確かめていない値（読み手で、項目ごとに読む） */
      Context<BorrowBook, ResponseDirective> バックエンドは貸し出しを記録する(入口の値_バックエンドは貸し出しを記録する raw)
          throws Exception;

      /**
       * 入口 basics.バックエンドは貸し出しを記録する の値の読み手（入口の型 {@code BorrowBookEndpoints} の項目ごとのメソッド）。
       * どれも、まだ確かめていない値を返す: 文字、数、真偽の項目は、型が合わなければ空。そのほかの型の項目は、生の値のまま。
       * 形の確かめは、手書きの入口が行う。
       */
      final class 入口の値_バックエンドは貸し出しを記録する {

        private final RawValues raw;

        /** 同じパッケージ（振る舞いをつなぐクラスと、試験）から作る */
        入口の値_バックエンドは貸し出しを記録する(RawValues raw) {
          this.raw = Objects.requireNonNull(raw, "raw");
        }

        /** bookId: 文字なら、その値 */
        public Optional<String> bookId() {
          return raw.string("bookId");
        }

        /** bookId があるか（値が null でも、ある） */
        public boolean has_bookId() {
          return raw.has("bookId");
        }

        /** bookId があって、値が null か */
        public boolean isNull_bookId() {
          return raw.isNull("bookId");
        }

        /** channel: 生の値（無ければ Absent） */
        public RawValue channel() {
          return raw.get("channel");
        }

        /** channel があるか（値が null でも、ある） */
        public boolean has_channel() {
          return raw.has("channel");
        }

        /** channel があって、値が null か */
        public boolean isNull_channel() {
          return raw.isNull("channel");
        }

        /** note: 文字なら、その値 */
        public Optional<String> note() {
          return raw.string("note");
        }

        /** note があるか（値が null でも、ある） */
        public boolean has_note() {
          return raw.has("note");
        }

        /** note があって、値が null か */
        public boolean isNull_note() {
          return raw.isNull("note");
        }
      }
    }

    public final Basics basics;

    public Endpoints(Basics basics) {
      this.basics = Objects.requireNonNull(basics, "basics");
    }
  }

  /** 権限で断られたときの行き先（入口のあるシーンだけ）。コースごと。書かなければ {@code null}（行き先なし） */
  public static final class Unauthorized {

    /** basics の、権限で断られたときの行き先 */
    public interface Basics {
      /** 行き先: basics.バックエンドは貸し出しを記録する。既定は {@code null}（行き先なし） */
      default Context<BorrowBook, ResponseDirective> バックエンドは貸し出しを記録する() throws Exception {
        return null;
      }
    }

    public final Basics basics;

    public Unauthorized(Basics basics) {
      this.basics = Objects.requireNonNull(basics, "basics");
    }
  }

  /** 手で書くクラスと、それを作ったアクター（1 つの欄で持ち、組を取り違えない） */
  private record Held(Actor actor, BorrowBookBehavior behavior) {}

  private final Function<Actor, BorrowBookBehavior> create;

  private volatile Held held;

  /** @param create アクターから、手で書くクラスを作る（{@code actor -> new BorrowBookBehavior(deps, actor)}） */
  public BorrowBookDelegate(Function<Actor, BorrowBookBehavior> create) {
    this.create = Objects.requireNonNull(create, "create");
  }

  /** 来たアクターの、手で書くクラス。持っているものを作ったアクターと、同じインスタンスでなければ、作り直す */
  private BorrowBookBehavior of(Actor actor) {
    Held current = held;
    if (current == null || current.actor() != actor) {
      current = new Held(actor, Objects.requireNonNull(create.apply(actor), "behavior"));
      held = current;
    }
    return current.behavior();
  }

  /** バックエンドのシーンは、手書きの欄のメソッドへ。フロントのシーンは、ここでは動かない。goals は、流さない */
  @Override
  public Context<BorrowBook, ResponseDirective> next(
      Context<BorrowBook, ResponseDirective> to, Actor actor) throws Exception {
    return switch (to.scene()) {
      case BorrowBook.Basics.ユーザは本を借りる s ->
          throw new ShouldNotRunHere(Usecase.pathOf(DOMAIN, USECASE, s));
      case BorrowBook.Basics.バックエンドは貸し出しを記録する s -> of(actor).basics.バックエンドは貸し出しを記録する(s.bookId());
      case BorrowBook.Alternatives.貸し出し中の場合_バックエンドは予約を受け付ける s ->
          of(actor).alternatives.貸し出し中の場合_バックエンドは予約を受け付ける(
              s.bookId(), s.memberId(), s.availability());
      case BorrowBook.Goals g ->
          throw new IllegalStateException("goals は流さない: " + Usecase.pathOf(DOMAIN, USECASE, g));
    };
  }

  /** 入口: 道のコースと、シーンの名前の、両方で引く。無い組（goals、知らないコース、入口の無い名前）は、無いシーン */
  @Override
  public Context<BorrowBook, ResponseDirective> validateEntry(
      Actor actor, String course, String sceneName, RawValues raw) throws Exception {
    return switch (course + "/" + sceneName) {
      case "basics/バックエンドは貸し出しを記録する" ->
          of(actor).endpoints.basics.バックエンドは貸し出しを記録する(
              new Endpoints.Basics.入口の値_バックエンドは貸し出しを記録する(raw));
      default -> throw new SceneNotFound(Usecase.entryPathOf(DOMAIN, USECASE, course, sceneName));
    };
  }

  /** 権限で断られたとき: 入口のあるシーンは、{@code unauthorized} の欄へ。ほかは、行き先なし（{@code null}） */
  @Override
  public Context<BorrowBook, ResponseDirective> unauthorized(
      Actor actor, String course, String sceneName) throws Exception {
    return switch (course + "/" + sceneName) {
      case "basics/バックエンドは貸し出しを記録する" -> of(actor).unauthorized.basics.バックエンドは貸し出しを記録する();
      default -> null;
    };
  }

  /** 指示を添えない（次のシーンへ進むか、ゴールで止まる） */
  public static Context<BorrowBook, ResponseDirective> just(BorrowBook scene) {
    return Context.just(scene);
  }

  /** 指示を添える（シナリオは、ここで止まる） */
  public static Context<BorrowBook, ResponseDirective> withDirective(
      BorrowBook scene, ResponseDirective directive) {
    return Context.withDirective(scene, directive);
  }

  /** ゴールに、応答の状態の番号を添える（{@code ResponseDirective.responseWith}） */
  public static Context<BorrowBook, ResponseDirective> withStatus(
      BorrowBook.Goals goal, long statusCode) {
    return Context.withDirective(goal, new ResponseDirective.responseWith(statusCode));
  }
}
