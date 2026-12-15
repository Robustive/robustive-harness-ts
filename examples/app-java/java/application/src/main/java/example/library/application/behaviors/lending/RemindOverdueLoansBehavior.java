package example.library.application.behaviors.lending;

import example.library.domain.actors.Actor;
import example.library.domain.usecases.ResponseDirective;
import example.library.domain.usecases.lending.RemindOverdueLoans;
import robustive.Context;
import robustive.NotImplementedYet;

/**
 * 延滞を知らせる（lending.remindOverdueLoans）の、バックエンドの振る舞い（手で書く所。骨組みから書き始める）。
 * アクターと、口の束を受けて、1 回の実行ごとに作る。
 */
public final class RemindOverdueLoansBehavior extends RemindOverdueLoansBehaviorBase {

  /** 口の束（振る舞いが使う口を、ここに足す） */
  public record Deps() {}

  private final Deps deps;

  public RemindOverdueLoansBehavior(Actor actor, Deps deps) {
    super(actor);
    this.deps = deps;
  }

  @Override
  protected Context<RemindOverdueLoans, ResponseDirective> 入口_サービスは延滞を確かめる(入口の値_サービスは延滞を確かめる raw)
      throws Exception {
    throw new NotImplementedYet("lending.remindOverdueLoans/サービスは延滞を確かめる");
  }

  @Override
  protected Context<RemindOverdueLoans, ResponseDirective> サービスは延滞を確かめる(
      RemindOverdueLoans.サービスは延滞を確かめる scene) throws Exception {
    throw new NotImplementedYet("lending.remindOverdueLoans/サービスは延滞を確かめる");
  }

  @Override
  protected Context<RemindOverdueLoans, ResponseDirective> バックエンドは督促を送る(
      RemindOverdueLoans.バックエンドは督促を送る scene) throws Exception {
    throw new NotImplementedYet("lending.remindOverdueLoans/バックエンドは督促を送る");
  }

  @Override
  protected Context<RemindOverdueLoans, ResponseDirective> 延滞が無い場合_バックエンドは確かめた日を記録する(
      RemindOverdueLoans.延滞が無い場合_バックエンドは確かめた日を記録する scene) throws Exception {
    throw new NotImplementedYet("lending.remindOverdueLoans/延滞が無い場合_バックエンドは確かめた日を記録する");
  }
}
