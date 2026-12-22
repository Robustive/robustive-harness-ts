// 生成物。手で直さない（robustive scaffold で作り直す）。定義: src/domain/usecases/lending/returnBook.ts
package example.library.implementation.behaviors.lending;

import example.library.domain.models.BookId;
import example.library.domain.usecases.ResponseDirective;
import example.library.domain.usecases.lending.ReturnBookUsecase.ReturnBook;
import io.github.robustive.Actor;
import io.github.robustive.Context;
import io.github.robustive.ScenarioDelegate;
import io.github.robustive.ShouldNotRunHere;
import io.github.robustive.Usecase;
import java.util.Objects;
import java.util.function.Function;

/**
 * 本を返す（lending.returnBook）の、バックエンドの振る舞いをつなぐ（実行の仕組みの {@code ScenarioDelegate}）。
 * 手で書く {@code ReturnBookBehavior} の欄を、名前でじかに読んで、シーンと入口と権限の行き先を振り分ける。
 * 手で書くクラスは、アクターが同じ（同じインスタンス）あいだ、1 つを使い回す。
 * 入口は、まだ無い（behavior に入口の型を書いてから、robustive scaffold を流し直す）。
 */
public final class ReturnBookDelegate implements ScenarioDelegate<ReturnBook, ResponseDirective> {
  private static final String DOMAIN = ReturnBook.FACTORY.domain();
  private static final String USECASE = ReturnBook.FACTORY.usecase();

  /** バックエンドのシーン（basics と alternatives。引数は、シーンの項目） */
  public interface Scenes {
    /** basics: バックエンドは返却を記録する */
    Context<ReturnBook, ResponseDirective> バックエンドは返却を記録する(BookId bookId) throws Exception;
  }

  /** 手で書くクラスと、それを作ったアクター（1 つの欄で持ち、組を取り違えない） */
  private record Held(Actor actor, ReturnBookBehavior behavior) {}

  private final Function<Actor, ReturnBookBehavior> create;

  private volatile Held held;

  /** @param create アクターから、手で書くクラスを作る（{@code actor -> new ReturnBookBehavior(deps, actor)}） */
  public ReturnBookDelegate(Function<Actor, ReturnBookBehavior> create) {
    this.create = Objects.requireNonNull(create, "create");
  }

  /** 来たアクターの、手で書くクラス。持っているものを作ったアクターと、同じインスタンスでなければ、作り直す */
  private ReturnBookBehavior of(Actor actor) {
    Held current = held;
    if (current == null || current.actor() != actor) {
      current = new Held(actor, Objects.requireNonNull(create.apply(actor), "behavior"));
      held = current;
    }
    return current.behavior();
  }

  /** バックエンドのシーンは、手書きの欄のメソッドへ。フロントのシーンは、ここでは動かない。goals は、流さない */
  @Override
  public Context<ReturnBook, ResponseDirective> next(
      Context<ReturnBook, ResponseDirective> to, Actor actor) throws Exception {
    return switch (to.scene()) {
      case ReturnBook.Basics.ユーザは本を返す s ->
          throw new ShouldNotRunHere(Usecase.pathOf(DOMAIN, USECASE, s));
      case ReturnBook.Basics.バックエンドは返却を記録する s -> of(actor).scenes.バックエンドは返却を記録する(s.bookId());
      case ReturnBook.Goals g ->
          throw new IllegalStateException("goals は流さない: " + Usecase.pathOf(DOMAIN, USECASE, g));
    };
  }

  /** 指示を添えない（次のシーンへ進むか、ゴールで止まる） */
  public static Context<ReturnBook, ResponseDirective> just(ReturnBook scene) {
    return Context.just(scene);
  }

  /** 指示を添える（シナリオは、ここで止まる） */
  public static Context<ReturnBook, ResponseDirective> withDirective(
      ReturnBook scene, ResponseDirective directive) {
    return Context.withDirective(scene, directive);
  }

  /** ゴールに、応答の状態の番号を添える（{@code ResponseDirective.responseWith}） */
  public static Context<ReturnBook, ResponseDirective> withStatus(
      ReturnBook.Goals goal, long statusCode) {
    return Context.withDirective(goal, new ResponseDirective.responseWith(statusCode));
  }
}
