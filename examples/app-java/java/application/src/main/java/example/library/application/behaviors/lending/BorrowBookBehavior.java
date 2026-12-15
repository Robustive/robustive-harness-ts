package example.library.application.behaviors.lending;

import example.library.domain.actors.Actor;
import example.library.domain.usecases.ResponseDirective;
import example.library.domain.usecases.lending.BorrowBook;
import robustive.Context;
import robustive.NotImplementedYet;

/**
 * 本を借りる（lending.borrowBook）の、バックエンドの振る舞い（手で書く所。骨組みから書き始める）。
 * アクターと、口の束を受けて、1 回の実行ごとに作る。
 */
public final class BorrowBookBehavior extends BorrowBookBehaviorBase {

  /** 口の束（振る舞いが使う口を、ここに足す） */
  public record Deps() {}

  private final Deps deps;

  public BorrowBookBehavior(Actor actor, Deps deps) {
    super(actor);
    this.deps = deps;
  }

  @Override
  protected Context<BorrowBook, ResponseDirective> 入口_バックエンドは貸し出しを記録する(入口の値_バックエンドは貸し出しを記録する raw)
      throws Exception {
    throw new NotImplementedYet("lending.borrowBook/バックエンドは貸し出しを記録する");
  }

  @Override
  protected Context<BorrowBook, ResponseDirective> バックエンドは貸し出しを記録する(
      BorrowBook.バックエンドは貸し出しを記録する scene) throws Exception {
    throw new NotImplementedYet("lending.borrowBook/バックエンドは貸し出しを記録する");
  }

  @Override
  protected Context<BorrowBook, ResponseDirective> 貸し出し中の場合_バックエンドは予約を受け付ける(
      BorrowBook.貸し出し中の場合_バックエンドは予約を受け付ける scene) throws Exception {
    throw new NotImplementedYet("lending.borrowBook/貸し出し中の場合_バックエンドは予約を受け付ける");
  }
}
