// 生成物。手で直さない（robustive scaffold で作り直す）。定義: src/domain/usecases/lending/remindOverdueLoans.ts
package example.library.domain.usecases.lending;

import example.library.domain.usecases.ResponseDirective;
import io.github.robustive.Robustive;
import io.github.robustive.Usecase;
import java.util.List;
import java.util.Objects;

/**
 * 延滞を知らせる（lending.remindOverdueLoans）のコース。
 * {@code R.lending.remindOverdueLoans.<コース>.<シーン>(値)} で、流せる {@code Usecase} を作る。
 */
public final class RemindOverdueLoansCourses {

  private final Robustive.UsecaseFactory<RemindOverdueLoans, ResponseDirective> usecaseFactory;

  /** basics のシーン */
  public final Basics basics = new Basics();

  /** alternatives のシーン */
  public final Alternatives alternatives = new Alternatives();

  /** goals のシーン */
  public final Goals goals = new Goals();

  public RemindOverdueLoansCourses(
      Robustive.UsecaseFactory<RemindOverdueLoans, ResponseDirective> usecaseFactory) {
    this.usecaseFactory = Objects.requireNonNull(usecaseFactory, "usecaseFactory");
  }

  /** basics のシーン */
  public final class Basics {

    private Basics() {}

    public Usecase<RemindOverdueLoans, ResponseDirective> サービスは延滞を確かめる(String checkedOn) {
      return usecaseFactory.startingWith(new RemindOverdueLoans.サービスは延滞を確かめる(checkedOn));
    }

    public Usecase<RemindOverdueLoans, ResponseDirective> バックエンドは督促を送る(
        List<RemindOverdueLoans.バックエンドは督促を送る.OverdueItem> overdue) {
      return usecaseFactory.startingWith(new RemindOverdueLoans.バックエンドは督促を送る(overdue));
    }
  }

  /** alternatives のシーン */
  public final class Alternatives {

    private Alternatives() {}

    public Usecase<RemindOverdueLoans, ResponseDirective> 延滞が無い場合_バックエンドは確かめた日を記録する(
        String checkedOn) {
      return usecaseFactory.startingWith(
          new RemindOverdueLoans.延滞が無い場合_バックエンドは確かめた日を記録する(checkedOn));
    }
  }

  /** goals のシーン */
  public final class Goals {

    private Goals() {}

    public Usecase<RemindOverdueLoans, ResponseDirective> バックエンドは送った督促の数を返す(long sent) {
      return usecaseFactory.startingWith(new RemindOverdueLoans.バックエンドは送った督促の数を返す(sent));
    }

    public Usecase<RemindOverdueLoans, ResponseDirective> 延滞が無い場合_バックエンドは確かめた日を返す(
        String checkedOn) {
      return usecaseFactory.startingWith(new RemindOverdueLoans.延滞が無い場合_バックエンドは確かめた日を返す(checkedOn));
    }
  }
}
