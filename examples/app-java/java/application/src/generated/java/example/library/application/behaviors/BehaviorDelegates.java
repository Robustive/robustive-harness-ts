// 生成物。手で直さない（robustive scaffold で作り直す）。定義: contract/scenes.json
package example.library.application.behaviors;

import example.library.application.behaviors.lending.BorrowBookBehavior;
import example.library.application.behaviors.lending.RemindOverdueLoansBehavior;
import example.library.application.behaviors.lending.ReturnBookBehavior;
import example.library.domain.usecases.R;
import java.util.Objects;

/** ユースケースごとの依存から、振る舞いの表（{@code R.Delegates}）を組み立てる。robustive scaffold が作る（手で直さない） */
public final class BehaviorDelegates {
  private BehaviorDelegates() {}

  /** ユースケースごとの、振る舞いに渡す依存（ドメインごとに入れ子） */
  public record Deps(Lending lending) {
    public Deps {
      Objects.requireNonNull(lending, "lending");
    }

    /** ドメイン lending の、ユースケースごとの依存 */
    public record Lending(
        BorrowBookBehavior.Deps borrowBook,
        RemindOverdueLoansBehavior.Deps remindOverdueLoans,
        ReturnBookBehavior.Deps returnBook) {
      public Lending {
        Objects.requireNonNull(borrowBook, "borrowBook");
        Objects.requireNonNull(remindOverdueLoans, "remindOverdueLoans");
        Objects.requireNonNull(returnBook, "returnBook");
      }
    }
  }

  public static R.Delegates of(Deps deps) {
    return new R.Delegates(
        new R.Delegates.Lending(
            () -> new BorrowBookBehavior(deps.lending().borrowBook()),
            () -> new RemindOverdueLoansBehavior(deps.lending().remindOverdueLoans()),
            () -> new ReturnBookBehavior(deps.lending().returnBook())));
  }
}
