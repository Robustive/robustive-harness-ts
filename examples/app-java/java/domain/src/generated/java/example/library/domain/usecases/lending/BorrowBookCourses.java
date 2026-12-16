// 生成物。手で直さない（robustive scaffold で作り直す）。定義: src/domain/usecases/lending/borrowBook.ts
package example.library.domain.usecases.lending;

import example.library.domain.models.Availability;
import example.library.domain.models.BookId;
import example.library.domain.models.Loan;
import example.library.domain.models.MemberId;
import example.library.domain.usecases.ResponseDirective;
import io.github.robustive.Robustive;
import io.github.robustive.Usecase;
import java.util.Objects;

/**
 * 本を借りる（lending.borrowBook）のコース。
 * {@code R.lending.borrowBook.<コース>.<シーン>(値)} で、流せる {@code Usecase} を作る。
 */
public final class BorrowBookCourses {

  private final Robustive.UsecaseFactory<BorrowBook, ResponseDirective> usecaseFactory;

  /** basics のシーン */
  public final Basics basics = new Basics();

  /** alternatives のシーン */
  public final Alternatives alternatives = new Alternatives();

  /** goals のシーン */
  public final Goals goals = new Goals();

  public BorrowBookCourses(Robustive.UsecaseFactory<BorrowBook, ResponseDirective> usecaseFactory) {
    this.usecaseFactory = Objects.requireNonNull(usecaseFactory, "usecaseFactory");
  }

  /** basics のシーン */
  public final class Basics {

    private Basics() {}

    public Usecase<BorrowBook, ResponseDirective> ユーザは本を借りる(BookId bookId) {
      return usecaseFactory.startingWith(new BorrowBook.ユーザは本を借りる(bookId));
    }

    public Usecase<BorrowBook, ResponseDirective> バックエンドは貸し出しを記録する(
        BookId bookId, MemberId memberId) {
      return usecaseFactory.startingWith(new BorrowBook.バックエンドは貸し出しを記録する(bookId, memberId));
    }
  }

  /** alternatives のシーン */
  public final class Alternatives {

    private Alternatives() {}

    public Usecase<BorrowBook, ResponseDirective> 貸し出し中の場合_バックエンドは予約を受け付ける(
        BookId bookId, MemberId memberId, Availability availability) {
      return usecaseFactory.startingWith(
          new BorrowBook.貸し出し中の場合_バックエンドは予約を受け付ける(bookId, memberId, availability));
    }
  }

  /** goals のシーン */
  public final class Goals {

    private Goals() {}

    public Usecase<BorrowBook, ResponseDirective> フロントエンドは貸し出しを表示する(Loan loan) {
      return usecaseFactory.startingWith(new BorrowBook.フロントエンドは貸し出しを表示する(loan));
    }

    public Usecase<BorrowBook, ResponseDirective> 貸し出し中の場合_フロントエンドは予約の順番を表示する(
        BorrowBook.貸し出し中の場合_フロントエンドは予約の順番を表示する.Reservation reservation) {
      return usecaseFactory.startingWith(new BorrowBook.貸し出し中の場合_フロントエンドは予約の順番を表示する(reservation));
    }
  }
}
