// 生成物。手で直さない（robustive scaffold で作り直す）。定義: src/domain/usecases/lending/returnBook.ts
package example.library.domain.usecases.lending;

import example.library.domain.models.BookId;
import example.library.domain.usecases.ResponseDirective;
import io.github.robustive.Robustive;
import io.github.robustive.Usecase;
import java.util.Objects;

/**
 * 本を返す（lending.returnBook）のコース。
 * {@code R.lending.returnBook.<コース>.<シーン>(値)} で、流せる {@code Usecase} を作る。
 */
public final class ReturnBookCourses {

  private final Robustive.UsecaseFactory<ReturnBook, ResponseDirective> usecaseFactory;

  /** basics のシーン */
  public final Basics basics = new Basics();

  /** goals のシーン */
  public final Goals goals = new Goals();

  public ReturnBookCourses(Robustive.UsecaseFactory<ReturnBook, ResponseDirective> usecaseFactory) {
    this.usecaseFactory = Objects.requireNonNull(usecaseFactory, "usecaseFactory");
  }

  /** basics のシーン */
  public final class Basics {

    private Basics() {}

    public Usecase<ReturnBook, ResponseDirective> ユーザは本を返す(BookId bookId) {
      return usecaseFactory.startingWith(new ReturnBook.ユーザは本を返す(bookId));
    }

    public Usecase<ReturnBook, ResponseDirective> バックエンドは返却を記録する(BookId bookId) {
      return usecaseFactory.startingWith(new ReturnBook.バックエンドは返却を記録する(bookId));
    }
  }

  /** goals のシーン */
  public final class Goals {

    private Goals() {}

    public Usecase<ReturnBook, ResponseDirective> フロントエンドは返却を表示する(String returnedAt) {
      return usecaseFactory.startingWith(new ReturnBook.フロントエンドは返却を表示する(returnedAt));
    }
  }
}
