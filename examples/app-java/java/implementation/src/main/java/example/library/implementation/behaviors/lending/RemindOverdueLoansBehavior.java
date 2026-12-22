package example.library.implementation.behaviors.lending;

import static example.library.implementation.behaviors.lending.RemindOverdueLoansDelegate.just;

import example.library.domain.models.Loan;
import example.library.domain.usecases.ResponseDirective;
import example.library.domain.usecases.lending.RemindOverdueLoansUsecase.RemindOverdueLoans;
import example.library.implementation.behaviors.lending.RemindOverdueLoansDelegate.Alternatives;
import example.library.implementation.behaviors.lending.RemindOverdueLoansDelegate.Basics;
import example.library.implementation.behaviors.lending.RemindOverdueLoansDelegate.Endpoints.Basics.入口の値_サービスは延滞を確かめる;
import example.library.implementation.behaviors.lending.RemindOverdueLoansDelegate.Endpoints;
import example.library.implementation.behaviors.lending.RemindOverdueLoansDelegate.Unauthorized;
import io.github.robustive.Actor;
import io.github.robustive.Context;
import java.util.List;
import java.util.Objects;

/**
 * 延滞を知らせる（lending.remindOverdueLoans）の、バックエンドの振る舞い（手で書く所。骨組みから書き始める）。
 * 口の束とアクターを受けて作る。欄（{@code endpoints}、{@code unauthorized}、{@code basics}、{@code alternatives}）の中に、
 * シーンの処理を書く。
 *
 * <p>注意: 欄の初期化は、コンストラクタの本体より先に走る。{@code deps} と {@code actor} は、メソッドの中で使う
 * （欄の初期化の式の中で、じかに読むと null）。
 *
 * <p>毎朝のタイマーが、確かめる日を渡す。延滞があれば督促を送り、送った数を返す。無ければ、確かめた日を記録して返す。
 */
public final class RemindOverdueLoansBehavior {

  /** 貸し出しの口 */
  public interface Loans {
    /** その日に、返す日を過ぎている貸し出し */
    List<Loan> overdueOn(String date);
  }

  /** 督促を送る口。送れたら true */
  public interface Mailer {
    boolean send(RemindOverdueLoans.Basics.バックエンドは督促を送る.OverdueItem item);
  }

  /** 確かめた日の記録の口 */
  public interface Checks {
    void record(String date);
  }

  /** この振る舞いが使う口 */
  public record Deps(Loans loans, Mailer mailer, Checks checks) {
    public Deps {
      Objects.requireNonNull(loans, "loans");
      Objects.requireNonNull(mailer, "mailer");
      Objects.requireNonNull(checks, "checks");
    }
  }

  private final Deps deps;
  private final Actor actor;

  public RemindOverdueLoansBehavior(Deps deps, Actor actor) {
    this.deps = deps;
    this.actor = actor;
  }

  public final Endpoints endpoints =
      new Endpoints(
          new Endpoints.Basics() {
            @Override
            public Context<RemindOverdueLoans, ResponseDirective> サービスは延滞を確かめる(
                入口の値_サービスは延滞を確かめる raw) {
              return just(
                  new RemindOverdueLoans.Basics.サービスは延滞を確かめる(raw.checkedOn().orElseThrow()));
            }
          });

  public final Unauthorized unauthorized = new Unauthorized(new Unauthorized.Basics() {});

  public final Basics basics =
      new Basics() {
        @Override
        public Context<RemindOverdueLoans, ResponseDirective> サービスは延滞を確かめる(String checkedOn) {
          List<RemindOverdueLoans.Basics.バックエンドは督促を送る.OverdueItem> overdue =
              deps.loans().overdueOn(checkedOn).stream()
                  .map(RemindOverdueLoansBehavior::overdueItem)
                  .toList();
          if (overdue.isEmpty()) {
            return just(
                new RemindOverdueLoans.Alternatives.延滞が無い場合_バックエンドは確かめた日を記録する(checkedOn));
          }
          return just(new RemindOverdueLoans.Basics.バックエンドは督促を送る(overdue));
        }

        @Override
        public Context<RemindOverdueLoans, ResponseDirective> バックエンドは督促を送る(
            List<RemindOverdueLoans.Basics.バックエンドは督促を送る.OverdueItem> overdue) {
          long sent = overdue.stream().filter(deps.mailer()::send).count();
          return just(new RemindOverdueLoans.Goals.バックエンドは送った督促の数を返す(sent));
        }
      };

  public final Alternatives alternatives =
      new Alternatives() {
        @Override
        public Context<RemindOverdueLoans, ResponseDirective> 延滞が無い場合_バックエンドは確かめた日を記録する(
            String checkedOn) {
          deps.checks().record(checkedOn);
          return just(new RemindOverdueLoans.Goals.延滞が無い場合_バックエンドは確かめた日を返す(checkedOn));
        }
      };

  /** 貸し出しから、督促の 1 件を作る（シーンは作らない） */
  private static RemindOverdueLoans.Basics.バックエンドは督促を送る.OverdueItem overdueItem(Loan loan) {
    return new RemindOverdueLoans.Basics.バックエンドは督促を送る.OverdueItem(
        loan.bookId(), loan.memberId(), loan.dueDate());
  }
}
