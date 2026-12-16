package example.library.application.behaviors.lending;

import example.library.domain.models.Loan;
import example.library.domain.usecases.ResponseDirective;
import example.library.domain.usecases.lending.RemindOverdueLoans;
import io.github.robustive.Actor;
import io.github.robustive.Context;
import java.util.List;
import java.util.Objects;

/**
 * 延滞を知らせる（lending.remindOverdueLoans）の、バックエンドの振る舞い（手で書く所。骨組みから書き始める）。
 * 口の束を受けて作る。アクターは、シーンごとのメソッドの引数で受ける。
 *
 * <p>毎朝のタイマーが、確かめる日を渡す。延滞があれば督促を送り、送った数を返す。無ければ、確かめた日を記録して返す。
 */
public final class RemindOverdueLoansBehavior extends RemindOverdueLoansBehaviorBase {

  /** 貸し出しの口 */
  public interface Loans {
    /** その日に、返す日を過ぎている貸し出し */
    List<Loan> overdueOn(String date);
  }

  /** 督促を送る口。送れたら true */
  public interface Mailer {
    boolean send(RemindOverdueLoans.バックエンドは督促を送る.OverdueItem item);
  }

  /** 確かめた日の記録の口 */
  public interface Checks {
    void record(String date);
  }

  /** 口の束（振る舞いが使う口を、ここに足す） */
  public record Deps(Loans loans, Mailer mailer, Checks checks) {
    public Deps {
      Objects.requireNonNull(loans, "loans");
      Objects.requireNonNull(mailer, "mailer");
      Objects.requireNonNull(checks, "checks");
    }
  }

  private final Deps deps;

  public RemindOverdueLoansBehavior(Deps deps) {
    this.deps = deps;
  }

  @Override
  protected Context<RemindOverdueLoans, ResponseDirective> 入口_サービスは延滞を確かめる(
      入口の値_サービスは延滞を確かめる raw, Actor actor) throws Exception {
    return just(new RemindOverdueLoans.サービスは延滞を確かめる(raw.checkedOn().orElseThrow()));
  }

  @Override
  protected Context<RemindOverdueLoans, ResponseDirective> サービスは延滞を確かめる(
      RemindOverdueLoans.サービスは延滞を確かめる scene, Actor actor) throws Exception {
    List<RemindOverdueLoans.バックエンドは督促を送る.OverdueItem> overdue =
        deps.loans().overdueOn(scene.checkedOn()).stream().map(this::overdueItem).toList();
    if (overdue.isEmpty()) {
      return just(new RemindOverdueLoans.延滞が無い場合_バックエンドは確かめた日を記録する(scene.checkedOn()));
    }
    return just(new RemindOverdueLoans.バックエンドは督促を送る(overdue));
  }

  @Override
  protected Context<RemindOverdueLoans, ResponseDirective> バックエンドは督促を送る(
      RemindOverdueLoans.バックエンドは督促を送る scene, Actor actor) throws Exception {
    long sent = scene.overdue().stream().filter(deps.mailer()::send).count();
    return just(new RemindOverdueLoans.バックエンドは送った督促の数を返す(sent));
  }

  @Override
  protected Context<RemindOverdueLoans, ResponseDirective> 延滞が無い場合_バックエンドは確かめた日を記録する(
      RemindOverdueLoans.延滞が無い場合_バックエンドは確かめた日を記録する scene, Actor actor) throws Exception {
    deps.checks().record(scene.checkedOn());
    return just(new RemindOverdueLoans.延滞が無い場合_バックエンドは確かめた日を返す(scene.checkedOn()));
  }

  /** 貸し出しから、督促の 1 件を作る（シーンは作らない） */
  private RemindOverdueLoans.バックエンドは督促を送る.OverdueItem overdueItem(Loan loan) {
    return new RemindOverdueLoans.バックエンドは督促を送る.OverdueItem(
        loan.bookId(), loan.memberId(), loan.dueDate());
  }
}
