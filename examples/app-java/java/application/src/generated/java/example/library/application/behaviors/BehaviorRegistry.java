// 生成物。手で直さない（robustive scaffold で作り直す）。定義: contract/scenes.json
package example.library.application.behaviors;

import example.library.application.behaviors.lending.BorrowBookBehavior;
import example.library.application.behaviors.lending.RemindOverdueLoansBehavior;
import example.library.domain.actors.Actor;
import example.library.domain.usecases.ResponseDirective;
import java.util.Objects;
import java.util.Optional;
import robustive.Choreography;

/**
 * 入口の登録。ユースケースごとに、口の束（{@code BehaviorDependencies}）の部品を渡して、振る舞いを作る。口は、各
 * {@code <Usecase>Behavior.Deps} に足し、組み立ての所が {@code BehaviorDependencies} に入れて渡す。
 */
public final class BehaviorRegistry {

  private final BehaviorDependencies deps;

  /** ユースケースごとの口の束を受ける（組み立ての所が作る） */
  public BehaviorRegistry(BehaviorDependencies deps) {
    this.deps = Objects.requireNonNull(deps, "deps");
  }

  /**
   * ドメインと、ユースケースの名前（外から来た名前でよい）から引いて、振る舞いを作る。無い名前、フロントの中だけのユースケース、
   * 入口がまだ無いユースケースは、空
   */
  public Optional<Choreography<?, ResponseDirective>> create(
      String domain, String usecase, Actor actor) {
    Objects.requireNonNull(domain, "domain");
    Objects.requireNonNull(usecase, "usecase");
    Objects.requireNonNull(actor, "actor");
    return switch (domain) {
      case "lending" ->
          switch (usecase) {
            case "borrowBook" -> Optional.of(new BorrowBookBehavior(actor, deps.borrowBook()));
            case "remindOverdueLoans" ->
                Optional.of(new RemindOverdueLoansBehavior(actor, deps.remindOverdueLoans()));
            default -> Optional.empty();
          };
      default -> Optional.empty();
    };
  }
}
