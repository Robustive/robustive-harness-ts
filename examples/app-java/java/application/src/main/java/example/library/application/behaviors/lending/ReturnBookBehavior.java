package example.library.application.behaviors.lending;

import example.library.domain.actors.Actor;
import example.library.domain.usecases.ResponseDirective;
import example.library.domain.usecases.lending.ReturnBook;
import robustive.Context;
import robustive.NotImplementedYet;

/**
 * 本を返す（lending.returnBook）の、バックエンドの振る舞い（手で書く所。骨組みから書き始める）。
 * アクターと、口の束を受けて、1 回の実行ごとに作る。
 */
public final class ReturnBookBehavior extends ReturnBookBehaviorBase {

  /** 口の束（振る舞いが使う口を、ここに足す） */
  public record Deps() {}

  private final Deps deps;

  public ReturnBookBehavior(Actor actor, Deps deps) {
    super(actor);
    this.deps = deps;
  }

  @Override
  protected Context<ReturnBook, ResponseDirective> バックエンドは返却を記録する(ReturnBook.バックエンドは返却を記録する scene)
      throws Exception {
    throw new NotImplementedYet("lending.returnBook/バックエンドは返却を記録する");
  }
}
