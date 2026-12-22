package example.library.implementation.behaviors.lending;

import static org.assertj.core.api.Assertions.assertThat;

import example.library.domain.actors.ActorKind;
import example.library.domain.models.BookId;
import example.library.domain.models.Loan;
import example.library.domain.models.MemberId;
import example.library.domain.usecases.R;
import example.library.domain.usecases.ResponseDirective;
import example.library.domain.usecases.lending.RemindOverdueLoansUsecase.RemindOverdueLoans;
import example.library.implementation.behaviors.BehaviorDelegates;
import io.github.robustive.Actor;
import io.github.robustive.DelegateMap;
import io.github.robustive.InteractResult;
import io.github.robustive.RawValues;
import io.github.robustive.Scenes;
import io.github.robustive.Usecase;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

/**
 * 延滞を知らせる（lending.remindOverdueLoans）の振る舞いの試験。Spring なしで、偽物の口を渡して、入口から流す（タイマーが
 * 渡す形。振る舞いは、道具が作る {@code BehaviorDelegates} の表で渡す）。
 */
class RemindOverdueLoansBehaviorTest {

  private static final String TODAY = "2026-12-16";

  /** タイマー（定義の authorizations で、scheduler が始められる） */
  private static final Actor SCHEDULER = () -> ActorKind.scheduler;

  /** 確かめた日の記録（偽物の口が足す） */
  private final List<String> recorded = new ArrayList<>();

  /** 振る舞いを表から引いて渡し、流す */
  private static <S extends Scenes> InteractResult<S, ResponseDirective> run(
      Usecase<S, ResponseDirective> usecase, DelegateMap delegates, Actor actor) {
    return usecase.set(delegates.get(usecase)).interactedBy(actor);
  }

  private InteractResult<?, ResponseDirective> remind(List<Loan> overdue) {
    var delegates =
        BehaviorDelegates.of(
            new BehaviorDelegates.Deps(
                new BehaviorDelegates.Deps.Lending(
                    new BorrowBookBehavior.Deps(
                        actor -> {
                          throw new IllegalStateException("この試験では使わない");
                        },
                        bookId -> {
                          throw new IllegalStateException("この試験では使わない");
                        },
                        new BorrowBookBehavior.Loans() {
                          @Override
                          public Loan lend(BookId bookId, MemberId memberId) {
                            throw new IllegalStateException("この試験では使わない");
                          }

                          @Override
                          public long reserve(BookId bookId, MemberId memberId) {
                            throw new IllegalStateException("この試験では使わない");
                          }
                        }),
                    new RemindOverdueLoansBehavior.Deps(
                        date -> overdue, item -> true, recorded::add),
                    new ReturnBookBehavior.Deps())));
    delegates.requireAll(R.FACTORIES);
    var raw = RawValues.of(Map.of("checkedOn", TODAY));
    var usecase =
        R.FACTORIES
            .usecaseFrom("lending", "remindOverdueLoans", "basics", "サービスは延滞を確かめる", raw)
            .orElseThrow();
    return run(usecase, delegates, SCHEDULER);
  }

  /** 着いたシーン（成功でなければ、試験を落とす） */
  private static Object lastScene(InteractResult<?, ?> result) {
    assertThat(result).isInstanceOf(InteractResult.Success.class);
    return ((InteractResult.Success<?, ?>) result).lastSceneContext().scene();
  }

  @Test
  void 延滞があれば_督促を送って_送った数を返す() {
    var loan = new Loan(new BookId("book-1"), new MemberId("member-1"), "2026-12-01", null);
    assertThat(lastScene(remind(List.of(loan))))
        .isEqualTo(new RemindOverdueLoans.Goals.バックエンドは送った督促の数を返す(1));
    assertThat(recorded).isEmpty();
  }

  @Test
  void 延滞が無ければ_確かめた日を記録して返す() {
    assertThat(lastScene(remind(List.of())))
        .isEqualTo(new RemindOverdueLoans.Goals.延滞が無い場合_バックエンドは確かめた日を返す(TODAY));
    assertThat(recorded).containsExactly(TODAY);
  }
}
