package example.library.application.behaviors.lending;

import example.library.domain.models.Availability;
import example.library.domain.models.BookId;
import example.library.domain.models.Loan;
import example.library.domain.models.MemberId;
import example.library.domain.usecases.ResponseDirective;
import example.library.domain.usecases.lending.BorrowBook;
import io.github.robustive.Actor;
import io.github.robustive.Context;
import java.util.Objects;

/**
 * 本を借りる（lending.borrowBook）の、バックエンドの振る舞い（手で書く所。骨組みから書き始める）。
 * 口の束を受けて作る。アクターは、シーンごとのメソッドの引数で受ける。
 *
 * <p>棚にあれば、貸し出しを記録して、貸し出しを返す。貸し出し中なら、予約を受け付けて、予約の順番を返す。
 */
public final class BorrowBookBehavior extends BorrowBookBehaviorBase {

  /** 会員の口（アクター（実行の仕組みの Actor）から、会員の id を引く） */
  public interface Members {
    MemberId memberIdOf(Actor actor);
  }

  /** 棚の口（本が、今どこにあるか） */
  public interface Shelf {
    Availability availabilityOf(BookId bookId);
  }

  /** 貸し出しと予約の口 */
  public interface Loans {
    Loan lend(BookId bookId, MemberId memberId);

    /** 予約を足し、待っている人の中の順番（1 から）を返す */
    long reserve(BookId bookId, MemberId memberId);
  }

  /** 口の束（振る舞いが使う口を、ここに足す） */
  public record Deps(Members members, Shelf shelf, Loans loans) {
    public Deps {
      Objects.requireNonNull(members, "members");
      Objects.requireNonNull(shelf, "shelf");
      Objects.requireNonNull(loans, "loans");
    }
  }

  private final Deps deps;

  public BorrowBookBehavior(Deps deps) {
    this.deps = deps;
  }

  @Override
  protected Context<BorrowBook, ResponseDirective> 入口_バックエンドは貸し出しを記録する(
      入口の値_バックエンドは貸し出しを記録する raw, Actor actor) throws Exception {
    BookId bookId = new BookId(raw.bookId().orElseThrow());
    MemberId memberId = deps.members().memberIdOf(actor);
    return just(new BorrowBook.バックエンドは貸し出しを記録する(bookId, memberId));
  }

  @Override
  protected Context<BorrowBook, ResponseDirective> バックエンドは貸し出しを記録する(
      BorrowBook.バックエンドは貸し出しを記録する scene, Actor actor) throws Exception {
    Availability availability = deps.shelf().availabilityOf(scene.bookId());
    if (availability instanceof Availability.onShelf) {
      Loan loan = deps.loans().lend(scene.bookId(), scene.memberId());
      return just(new BorrowBook.フロントエンドは貸し出しを表示する(loan));
    }
    return just(
        new BorrowBook.貸し出し中の場合_バックエンドは予約を受け付ける(
            scene.bookId(), scene.memberId(), availability));
  }

  @Override
  protected Context<BorrowBook, ResponseDirective> 貸し出し中の場合_バックエンドは予約を受け付ける(
      BorrowBook.貸し出し中の場合_バックエンドは予約を受け付ける scene, Actor actor) throws Exception {
    return reserved(deps.loans().reserve(scene.bookId(), scene.memberId()));
  }

  /** 予約の順番を返す（取り置きの期限は、本が戻るまで決まらない） */
  private Context<BorrowBook, ResponseDirective> reserved(long position) {
    return just(
        new BorrowBook.貸し出し中の場合_フロントエンドは予約の順番を表示する(
            new BorrowBook.貸し出し中の場合_フロントエンドは予約の順番を表示する.Reservation(position, null)));
  }
}
