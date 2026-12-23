package example.library.implementation.behaviors.lending;

import static org.assertj.core.api.Assertions.assertThat;

import example.library.domain.actors.LibraryActor;
import example.library.domain.models.Availability;
import example.library.domain.models.BookId;
import example.library.domain.models.Loan;
import example.library.domain.models.MemberEvidence;
import example.library.domain.models.MemberId;
import example.library.domain.models.MemberReadAccess;
import example.library.domain.usecases.R;
import example.library.domain.usecases.ResponseDirective;
import example.library.domain.usecases.lending.BorrowBookUsecase.BorrowBook;
import io.github.robustive.Actor;
import io.github.robustive.DelegateMap;
import io.github.robustive.FailureReason;
import io.github.robustive.InteractResult;
import io.github.robustive.RawValues;
import io.github.robustive.Scenes;
import io.github.robustive.Usecase;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

/**
 * 本を借りる（lending.borrowBook）の振る舞いの試験。Spring なしで、偽物の口を渡して、実行の仕組みを通して流す。
 *
 * <p>入口から流す形（HTTP の層と同じ。{@code R.FACTORIES} で名前から引き、振る舞いは {@code DelegateMap} で渡す）と、シーンから
 * 流す形（{@code R.Lending.BorrowBook.Basics.<シーン>(…)}）の、両方で確かめる。
 */
class BorrowBookBehaviorTest {

  private static final BookId BOOK = new BookId("book-1");
  private static final MemberId MEMBER = new MemberId("member-1");
  private static final String DUE = "2026-12-30";

  /** 会員（basics のシーンから始められる） */
  private static final Actor MEMBER_ACTOR = new LibraryActor.Member(MEMBER);

  /** だれでもない人（定義の authorizations の並びに無い） */
  private static final Actor NOBODY = new LibraryActor.Nobody();

  /** 本が {@code availability} のときの、振る舞いの表。予約の順番は、いつも 2 */
  private static DelegateMap delegates(Availability availability) {
    var deps =
        new BorrowBookBehavior.Deps(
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
            });
    return DelegateMap.builder()
        .put(
            R.Lending.BorrowBook.FACTORY,
            () -> new BorrowBookDelegate(actor -> new BorrowBookBehavior(deps, actor)))
        .build();
  }

  /** 振る舞いを表から引いて渡し、流す */
  private static <S extends Scenes> InteractResult<S, ResponseDirective> run(
      Usecase<S, ResponseDirective> usecase, DelegateMap delegates, Actor actor) {
    return usecase.set(delegates.get(usecase)).interactedBy(actor);
  }

  /** 入口 basics.バックエンドは貸し出しを記録する から流す */
  private static InteractResult<?, ResponseDirective> fromEntry(
      Availability availability, Actor actor) {
    var raw = RawValues.of(Map.of("bookId", BOOK.value()));
    var usecase =
        R.FACTORIES
            .usecaseFrom("lending", "borrowBook", "basics", "バックエンドは貸し出しを記録する", raw)
            .orElseThrow();
    return run(usecase, delegates(availability), actor);
  }

  /** 着いたシーン（成功でなければ、試験を落とす） */
  private static Object lastScene(InteractResult<?, ?> result) {
    assertThat(result).isInstanceOf(InteractResult.Success.class);
    return ((InteractResult.Success<?, ?>) result).lastSceneContext().scene();
  }

  @Test
  void 棚にあれば_貸し出しを記録して返す() {
    assertThat(lastScene(fromEntry(new Availability.onShelf("A-1"), MEMBER_ACTOR)))
        .isEqualTo(
            new BorrowBook.Goals.フロントエンドは貸し出しを表示する(new Loan(BOOK, MEMBER, DUE, null)));
  }

  @Test
  void 貸し出し中なら_予約を受け付けて順番を返す() {
    assertThat(lastScene(fromEntry(new Availability.lent(DUE), MEMBER_ACTOR)))
        .isEqualTo(
            new BorrowBook.Goals.貸し出し中の場合_フロントエンドは予約の順番を表示する(
                new BorrowBook.Goals.貸し出し中の場合_フロントエンドは予約の順番を表示する.Reservation(
                    2, null)));
  }

  @Test
  void シーンから流しても_同じ() {
    var result =
        run(
            R.Lending.BorrowBook.Basics.バックエンドは貸し出しを記録する(BOOK),
            delegates(new Availability.onShelf("A-1")),
            MEMBER_ACTOR);
    assertThat(lastScene(result))
        .isEqualTo(
            new BorrowBook.Goals.フロントエンドは貸し出しを表示する(new Loan(BOOK, MEMBER, DUE, null)));
  }

  @Test
  void 予約は_記録のシーンで確かめた会員で受け付ける() {
    List<MemberId> reservedFor = new ArrayList<>();
    var deps =
        new BorrowBookBehavior.Deps(
            bookId -> new Availability.lent(DUE),
            new BorrowBookBehavior.Loans() {
              @Override
              public Loan lend(BookId bookId, MemberId memberId) {
                throw new AssertionError("貸し出し中なので、貸し出さない");
              }

              @Override
              public long reserve(BookId bookId, MemberId memberId) {
                reservedFor.add(memberId);
                return 1;
              }
            });
    var delegates =
        DelegateMap.builder()
            .put(
                R.Lending.BorrowBook.FACTORY,
                () -> new BorrowBookDelegate(actor -> new BorrowBookBehavior(deps, actor)))
            .build();
    var result =
        run(
            R.Lending.BorrowBook.Basics.バックエンドは貸し出しを記録する(BOOK), delegates, MEMBER_ACTOR);
    assertThat(result).isInstanceOf(InteractResult.Success.class);
    // 予約のシーンは、記録のシーンが作った証拠（MemberEvidence の作る関数だけが作れる）の会員で受け付ける
    assertThat(reservedFor).containsExactly(MEMBER);
  }

  @Test
  void 司書も_自分の会員の札で借りられる() {
    var librarian = new MemberId("librarian-1");
    var result =
        run(
            R.Lending.BorrowBook.Basics.バックエンドは貸し出しを記録する(BOOK),
            delegates(new Availability.onShelf("A-1")),
            new LibraryActor.Librarian(librarian));
    assertThat(lastScene(result))
        .isEqualTo(
            new BorrowBook.Goals.フロントエンドは貸し出しを表示する(
                new Loan(BOOK, librarian, DUE, null)));
  }

  @Test
  void 証拠の作る関数は_会員と司書には証拠を返し_ほかには空を返す() {
    assertThat(MemberEvidence.memberReadAccessOf(new LibraryActor.Member(MEMBER)))
        .hasValueSatisfying(access -> assertThat(access.memberId()).isEqualTo(MEMBER));
    var librarian = new MemberId("librarian-1");
    assertThat(MemberEvidence.memberReadAccessOf(new LibraryActor.Librarian(librarian)))
        .hasValueSatisfying(access -> assertThat(access.memberId()).isEqualTo(librarian));
    assertThat(MemberEvidence.memberReadAccessOf(new LibraryActor.Nobody())).isEmpty();
    assertThat(MemberEvidence.memberReadAccessOf(new LibraryActor.Scheduler())).isEmpty();
  }

  @Test
  void 同じ会員の証拠は_等しい() {
    var first = MemberEvidence.memberReadAccessOf(new LibraryActor.Member(MEMBER)).orElseThrow();
    var second = MemberEvidence.memberReadAccessOf(new LibraryActor.Member(MEMBER)).orElseThrow();
    assertThat(first).isEqualTo(second).hasSameHashCodeAs(second);
    assertThat(first.toString()).isEqualTo("MemberReadAccess[memberId=" + MEMBER + "]");
    var other = MemberEvidence.memberReadAccessOf(new LibraryActor.Member(new MemberId("member-2")));
    assertThat(other).hasValueSatisfying(access -> assertThat(access).isNotEqualTo(first));
  }

  @Test
  void 手書きの書ける証拠は_司書にだけ返り_読める証拠として渡せる() {
    var librarian = new MemberId("librarian-1");
    var write =
        MemberEvidence.memberWriteAccessOf(new LibraryActor.Librarian(librarian)).orElseThrow();
    MemberReadAccess read = write;
    assertThat(read.memberId()).isEqualTo(librarian);
    assertThat(MemberEvidence.memberWriteAccessOf(new LibraryActor.Member(MEMBER))).isEmpty();
    assertThat(MemberEvidence.memberWriteAccessOf(new LibraryActor.Nobody())).isEmpty();
  }

  @Test
  void 並びに無い種別は_断られる() {
    var result = fromEntry(new Availability.onShelf("A-1"), NOBODY);
    assertThat(result).isInstanceOf(InteractResult.Failure.class);
    assertThat(((InteractResult.Failure<?, ?>) result).reason())
        .isInstanceOf(FailureReason.NotAuthorized.class);
  }
}
