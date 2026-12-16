package example.library.application.behaviors.lending;

import example.library.domain.usecases.ResponseDirective;
import example.library.domain.usecases.lending.ReturnBook;
import io.github.robustive.Actor;
import io.github.robustive.Context;
import io.github.robustive.NotImplementedYet;

/**
 * 本を返す（lending.returnBook）の、バックエンドの振る舞い（手で書く所。骨組みから書き始める）。
 * 口の束を受けて作る。アクターは、シーンごとのメソッドの引数で受ける。
 */
public final class ReturnBookBehavior extends ReturnBookBehaviorBase {

  /** 口の束（振る舞いが使う口を、ここに足す） */
  public record Deps() {}

  private final Deps deps;

  public ReturnBookBehavior(Deps deps) {
    this.deps = deps;
  }

  @Override
  protected Context<ReturnBook, ResponseDirective> バックエンドは返却を記録する(
      ReturnBook.バックエンドは返却を記録する scene, Actor actor) throws Exception {
    throw new NotImplementedYet("lending.returnBook.basics.バックエンドは返却を記録する");
  }
}
