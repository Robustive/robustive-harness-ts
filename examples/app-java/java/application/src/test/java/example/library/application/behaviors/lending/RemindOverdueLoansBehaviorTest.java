package example.library.application.behaviors.lending;

import static org.assertj.core.api.Assertions.assertThat;

import example.library.domain.models.BookId;
import example.library.domain.models.Loan;
import example.library.domain.models.MemberId;
import example.library.domain.usecases.R;
import example.library.domain.usecases.ResponseDirective;
import example.library.domain.usecases.lending.RemindOverdueLoans;
import io.github.robustive.Actor;
import io.github.robustive.InteractResult;
import io.github.robustive.RawValues;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

/**
 * 延滞を知らせる（lending.remindOverdueLoans）の振る舞いの試験。Spring なしで、偽物の口を渡して、入口から流す（タイマーが
 * 渡す形。振る舞いは {@code R.Delegates} で渡す）。
 */
class RemindOverdueLoansBehaviorTest {

  private static final String TODAY = "2026-12-16";

  /** タイマー（見本のアクター。権限は、だれでも可） */
  private static final Actor SCHEDULER = new Actor() {};

  /** 確かめた日の記録（偽物の口が足す） */
  private final List<String> recorded = new ArrayList<>();

  private InteractResult<?, ResponseDirective> remind(List<Loan> overdue) {
    var behavior =
        new RemindOverdueLoansBehavior(
            new RemindOverdueLoansBehavior.Deps(
                date -> overdue, item -> true, recorded::add));
    var delegates =
        new R.Delegates(
            new R.Delegates.Lending(
                () -> {
                  throw new IllegalStateException("この試験では使わない");
                },
                () -> {
                  throw new IllegalStateException("この試験では使わない");
                },
                () -> behavior));
    var raw = RawValues.of(Map.of("checkedOn", TODAY));
    return new R()
        .usecaseFrom("lending", "remindOverdueLoans", "basics", "サービスは延滞を確かめる", raw, delegates)
        .orElseThrow()
        .interactedBy(SCHEDULER);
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
        .isEqualTo(new RemindOverdueLoans.バックエンドは送った督促の数を返す(1));
    assertThat(recorded).isEmpty();
  }

  @Test
  void 延滞が無ければ_確かめた日を記録して返す() {
    assertThat(lastScene(remind(List.of())))
        .isEqualTo(new RemindOverdueLoans.延滞が無い場合_バックエンドは確かめた日を返す(TODAY));
    assertThat(recorded).containsExactly(TODAY);
  }
}
