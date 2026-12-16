// 生成物。手で直さない（robustive scaffold で作り直す）。定義: src/domain/usecases/lending/borrowBook.ts、src/implementation/shared/behaviors/lending/borrowBook.behavior.ts
package example.library.application.behaviors.lending;

import example.library.domain.usecases.ResponseDirective;
import example.library.domain.usecases.lending.BorrowBook;
import io.github.robustive.Actor;
import io.github.robustive.Context;
import io.github.robustive.RawValue;
import io.github.robustive.RawValues;
import io.github.robustive.Scenario;
import io.github.robustive.ScenarioDelegate;
import io.github.robustive.SceneNotFound;
import io.github.robustive.ShouldNotRunHere;
import io.github.robustive.Usecase;
import java.util.Objects;
import java.util.Optional;

/**
 * 本を借りる（lending.borrowBook）の、バックエンドの振る舞いの枠。
 * 手書きの {@code BorrowBookBehavior} が継いで、abstract のメソッドを書く。
 * アクターは、{@link #next} と {@link #entry} の引数で受けて、シーンごとのメソッドに渡す。
 * 入口は、入口の型（{@code BorrowBookEndpoints}）にあるシーン。
 */
public abstract class BorrowBookBehaviorBase
    implements ScenarioDelegate<BorrowBook, ResponseDirective> {

  /**
   * 入口 basics.バックエンドは貸し出しを記録する の値の読み手（入口の型 {@code BorrowBookEndpoints} の項目ごとのメソッド）。
   * どれも、まだ確かめていない値を返す: 文字、数、真偽の項目は、型が合わなければ空。そのほかの型の項目は、生の値のまま。
   * 形の確かめは、手書きの入口が行う。
   */
  public static final class 入口の値_バックエンドは貸し出しを記録する {

    private final RawValues raw;

    private 入口の値_バックエンドは貸し出しを記録する(RawValues raw) {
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

  /** 入口: basics.バックエンドは貸し出しを記録する。本文は、まだ確かめていない値（読み手で、項目ごとに読む） */
  protected abstract Context<BorrowBook, ResponseDirective> 入口_バックエンドは貸し出しを記録する(
      入口の値_バックエンドは貸し出しを記録する raw, Actor actor) throws Exception;

  /** basics: バックエンドは貸し出しを記録する */
  protected abstract Context<BorrowBook, ResponseDirective> バックエンドは貸し出しを記録する(
      BorrowBook.バックエンドは貸し出しを記録する scene, Actor actor) throws Exception;

  /** alternatives: 貸し出し中の場合_バックエンドは予約を受け付ける */
  protected abstract Context<BorrowBook, ResponseDirective> 貸し出し中の場合_バックエンドは予約を受け付ける(
      BorrowBook.貸し出し中の場合_バックエンドは予約を受け付ける scene, Actor actor) throws Exception;

  /** アクターが、このユースケースを始めてよいか（アクターの {@code isAuthorizedTo} に問う） */
  @Override
  public final boolean authorize(Actor actor, String domain, String usecase) {
    return actor.isAuthorizedTo(domain, usecase);
  }

  /** バックエンドのシーンは、手書きのメソッドへ。フロントのシーンは、ここでは動かない。goals は、流さない */
  @Override
  public final Context<BorrowBook, ResponseDirective> next(
      Context<BorrowBook, ResponseDirective> to,
      Actor actor,
      Scenario<BorrowBook, ResponseDirective> scenario) throws Exception {
    return switch (to.scene()) {
      case BorrowBook.ユーザは本を借りる s ->
          throw new ShouldNotRunHere(Usecase.pathOf(scenario.domain(), scenario.usecase(), s));
      case BorrowBook.バックエンドは貸し出しを記録する s -> バックエンドは貸し出しを記録する(s, actor);
      case BorrowBook.貸し出し中の場合_バックエンドは予約を受け付ける s -> 貸し出し中の場合_バックエンドは予約を受け付ける(s, actor);
      case BorrowBook.Goals g ->
          throw new IllegalStateException(
              "goals は流さない: " + Usecase.pathOf(scenario.domain(), scenario.usecase(), g));
    };
  }

  /**
   * 入口: 道のコースと、シーンの名前の、両方で引く。定義のコースと合わない組（goals、知らないコース、入口の無い
   * 名前）は、無いシーン。TypeScript の {@code backendScenarioDelegate} は、名前だけで引く（わざと違える）
   */
  @Override
  public final Context<BorrowBook, ResponseDirective> entry(
      String course,
      String sceneName,
      RawValues raw,
      Actor actor,
      Scenario<BorrowBook, ResponseDirective> scenario) throws Exception {
    return switch (course + "/" + sceneName) {
      case "basics/バックエンドは貸し出しを記録する" -> 入口_バックエンドは貸し出しを記録する(new 入口の値_バックエンドは貸し出しを記録する(raw), actor);
      default ->
          throw new SceneNotFound(
              Usecase.entryPathOf(scenario.domain(), scenario.usecase(), course, sceneName));
    };
  }

  /** 指示を添えない（次のシーンへ進むか、ゴールで止まる） */
  protected static Context<BorrowBook, ResponseDirective> just(BorrowBook scene) {
    return Context.just(scene);
  }

  /** 指示を添える（シナリオは、ここで止まる） */
  protected static Context<BorrowBook, ResponseDirective> withDirective(
      BorrowBook scene, ResponseDirective directive) {
    return Context.withDirective(scene, directive);
  }

  /** ゴールに、応答の状態の番号を添える（{@code ResponseDirective.responseWith}） */
  protected static Context<BorrowBook, ResponseDirective> withStatus(
      BorrowBook.Goals goal, long statusCode) {
    return Context.withDirective(goal, new ResponseDirective.responseWith(statusCode));
  }
}
