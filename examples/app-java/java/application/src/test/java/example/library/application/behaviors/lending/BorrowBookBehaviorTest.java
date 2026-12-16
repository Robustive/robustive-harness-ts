package example.library.application.behaviors.lending;

import static org.assertj.core.api.Assertions.assertThat;

import example.library.domain.models.Availability;
import example.library.domain.models.BookId;
import example.library.domain.models.Loan;
import example.library.domain.models.MemberId;
import example.library.domain.usecases.R;
import example.library.domain.usecases.ResponseDirective;
import example.library.domain.usecases.lending.BorrowBook;
import io.github.robustive.Actor;
import io.github.robustive.InteractResult;
import io.github.robustive.RawValues;
import java.util.Map;
import org.junit.jupiter.api.Test;

/**
 * 本を借りる（lending.borrowBook）の振る舞いの試験。Spring なしで、偽物の口を渡して流す。
 *
 * <p>入口から流す形（HTTP の層と同じ。振る舞いは {@code R.Delegates} で渡す）と、シーンから流す形（振る舞いは {@code set}
 * で渡す）の、両方で確かめる。
 */
class BorrowBookBehaviorTest {

  private static final BookId BOOK = new BookId("book-1");
  private static final MemberId MEMBER = new MemberId("member-1");
  private static final String DUE = "2026-12-30";

  /** 見本のアクター（権限は、だれでも可） */
  private static final Actor ACTOR = new Actor() {};

  /** 本が {@code availability} のときの振る舞い。予約の順番は、いつも 2 */
  private static BorrowBookBehavior behavior(Availability availability) {
    return new BorrowBookBehavior(
        new BorrowBookBehavior.Deps(
            actor -> MEMBER,
            bookId -> availability,
            new BorrowBookBehavior.Loans() {
              @Override
              public Loan lend(BookId bookId, MemberId memberId) {
                return new Loan(bookId, memberId, DUE, null);
              }

              @Override
              public long reserve(BookId bookId, MemberId memberId) {
                return 2;
              }
            }));
  }

  /** 入口 basics.バックエンドは貸し出しを記録する から流す */
  private static InteractResult<?, ResponseDirective> fromEntry(Availability availability) {
    var delegates =
        new R.Delegates(
            new R.Delegates.Lending(
                () -> behavior(availability),
                () -> new ReturnBookBehavior(new ReturnBookBehavior.Deps()),
                () -> {
                  throw new IllegalStateException("この試験では使わない");
                }));
    var raw = RawValues.of(Map.of("bookId", BOOK.value()));
    return new R()
        .usecaseFrom("lending", "borrowBook", "basics", "バックエンドは貸し出しを記録する", raw, delegates)
        .orElseThrow()
        .interactedBy(ACTOR);
  }

  /** 着いたシーン（成功でなければ、試験を落とす） */
  private static Object lastScene(InteractResult<?, ?> result) {
    assertThat(result).isInstanceOf(InteractResult.Success.class);
    return ((InteractResult.Success<?, ?>) result).lastSceneContext().scene();
  }

  @Test
  void 棚にあれば_貸し出しを記録して返す() {
    assertThat(lastScene(fromEntry(new Availability.onShelf("A-1"))))
        .isEqualTo(new BorrowBook.フロントエンドは貸し出しを表示する(new Loan(BOOK, MEMBER, DUE, null)));
  }

  @Test
  void 貸し出し中なら_予約を受け付けて順番を返す() {
    assertThat(lastScene(fromEntry(new Availability.lent(DUE))))
        .isEqualTo(
            new BorrowBook.貸し出し中の場合_フロントエンドは予約の順番を表示する(
                new BorrowBook.貸し出し中の場合_フロントエンドは予約の順番を表示する.Reservation(2, null)));
  }

  @Test
  void シーンから流しても_同じ() {
    var result =
        new R()
            .lending
            .borrowBook
            .basics
            .バックエンドは貸し出しを記録する(BOOK, MEMBER)
            .set(behavior(new Availability.onShelf("A-1")))
            .interactedBy(ACTOR);
    assertThat(lastScene(result))
        .isEqualTo(new BorrowBook.フロントエンドは貸し出しを表示する(new Loan(BOOK, MEMBER, DUE, null)));
  }
}
