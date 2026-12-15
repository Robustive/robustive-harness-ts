// 生成物。手で直さない（robustive scaffold で作り直す）。定義: contract/scenes.json
package example.library.application.behaviors;

import example.library.application.behaviors.lending.BorrowBookBehavior;
import example.library.application.behaviors.lending.RemindOverdueLoansBehavior;
import example.library.application.behaviors.lending.ReturnBookBehavior;
import java.util.Objects;

/**
 * ユースケースごとの口の束（手書きの {@code <Usecase>Behavior.Deps}）を、1 つにまとめたもの（TypeScript の
 * {@code ChoreographyDependencies} に当たる）。組み立ての所が作り、生成の {@code BehaviorRegistry} が受ける。
 * ユースケースを足すと、組み立ての所が、部品を渡していない、というコンパイルの誤りで落ちる。
 */
public record BehaviorDependencies(
    BorrowBookBehavior.Deps borrowBook,
    ReturnBookBehavior.Deps returnBook,
    RemindOverdueLoansBehavior.Deps remindOverdueLoans) {
  public BehaviorDependencies {
    Objects.requireNonNull(borrowBook, "borrowBook");
    Objects.requireNonNull(returnBook, "returnBook");
    Objects.requireNonNull(remindOverdueLoans, "remindOverdueLoans");
  }
}
