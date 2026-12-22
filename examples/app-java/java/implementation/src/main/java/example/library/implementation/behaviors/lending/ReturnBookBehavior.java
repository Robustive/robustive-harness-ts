package example.library.implementation.behaviors.lending;

import example.library.domain.models.BookId;
import example.library.domain.usecases.ResponseDirective;
import example.library.domain.usecases.lending.ReturnBookUsecase.ReturnBook;
import example.library.implementation.behaviors.lending.ReturnBookDelegate.Basics;
import io.github.robustive.Actor;
import io.github.robustive.Context;
import io.github.robustive.NotImplementedYet;

/**
 * 本を返す（lending.returnBook）の、バックエンドの振る舞い（手で書く所。骨組みから書き始める）。
 * 口の束とアクターを受けて作る。欄（{@code endpoints}、{@code unauthorized}、{@code basics}、{@code alternatives}）の中に、
 * シーンの処理を書く。
 *
 * <p>注意: 欄の初期化は、コンストラクタの本体より先に走る。{@code deps} と {@code actor} は、メソッドの中で使う
 * （欄の初期化の式の中で、じかに読むと null）。
 */
public final class ReturnBookBehavior {

  /** この振る舞いが使う口 */
  public record Deps() {}

  private final Deps deps;
  private final Actor actor;

  public ReturnBookBehavior(Deps deps, Actor actor) {
    this.deps = deps;
    this.actor = actor;
  }

  public final Basics basics =
      new Basics() {
        @Override
        public Context<ReturnBook, ResponseDirective> バックエンドは返却を記録する(BookId bookId) {
          throw new NotImplementedYet("lending.returnBook.basics.バックエンドは返却を記録する");
        }
      };
}
