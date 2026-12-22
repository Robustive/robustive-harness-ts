// 生成物。手で直さない（robustive scaffold で作り直す）。定義: contract/scenes.json
package example.library.implementation.behaviors;

import example.library.domain.usecases.R;
import example.library.implementation.behaviors.lending.BorrowBookBehavior;
import example.library.implementation.behaviors.lending.BorrowBookDelegate;
import example.library.implementation.behaviors.lending.RemindOverdueLoansBehavior;
import example.library.implementation.behaviors.lending.RemindOverdueLoansDelegate;
import example.library.implementation.behaviors.lending.ReturnBookBehavior;
import example.library.implementation.behaviors.lending.ReturnBookDelegate;
import io.github.robustive.DelegateMap;
import java.util.Objects;

/**
 * ユースケースごとの依存から、振る舞いの表（実行の仕組みの {@code DelegateMap}）を組み立てる。robustive scaffold が作る
 * （手で直さない）。{@code BehaviorDelegates.of(deps).requireAll(R.FACTORIES)} で、入れ忘れを確かめられる
 */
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

  /** 振る舞いの表（ユースケースごとに、呼ばれるたびに、新しい振る舞いをつなぐクラスを作る） */
  public static DelegateMap of(Deps deps) {
    return DelegateMap.builder()
        .put(
            R.Lending.BorrowBook.FACTORY,
            () ->
                new BorrowBookDelegate(
                    actor -> new BorrowBookBehavior(deps.lending().borrowBook(), actor)))
        .put(
            R.Lending.RemindOverdueLoans.FACTORY,
            () ->
                new RemindOverdueLoansDelegate(
                    actor ->
                        new RemindOverdueLoansBehavior(deps.lending().remindOverdueLoans(), actor)))
        .put(
            R.Lending.ReturnBook.FACTORY,
            () ->
                new ReturnBookDelegate(
                    actor -> new ReturnBookBehavior(deps.lending().returnBook(), actor)))
        .build();
  }
}
