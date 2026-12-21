// 生成物。手で直さない（robustive scaffold で作り直す）。定義: src/domain/usecases/lending/returnBook.ts
package example.library.domain.usecases.lending;

import example.library.domain.models.BookId;
import example.library.domain.usecases.ResponseDirective;
import io.github.robustive.Scenes;
import io.github.robustive.Usecase;
import io.github.robustive.UsecaseFactory;

/** lending.returnBook の入れ物（シーンの型と {@code FACTORY}）。{@code R} のドメインの interface が継ぐ */
public interface ReturnBookUsecase {

  /** usecase: 本を返す（入口は、まだ書いていない） */
  sealed interface ReturnBook extends Scenes {

    /** 名前と、始めてよいかを確かめる関数（定義の static authorizations） */
    UsecaseFactory<ReturnBook, ResponseDirective> FACTORY =
        UsecaseFactory.of("lending", "returnBook", ReturnBookAuthorizer::canAuthorize);

    /** basics のシーン */
    sealed interface Basics extends ReturnBook, Scenes.Basic {
      record ユーザは本を返す(BookId bookId) implements Basics {}

      record バックエンドは返却を記録する(BookId bookId) implements Basics {}

      static Usecase<ReturnBook, ResponseDirective> ユーザは本を返す(BookId bookId) {
        return FACTORY.create(new ユーザは本を返す(bookId));
      }

      static Usecase<ReturnBook, ResponseDirective> バックエンドは返却を記録する(BookId bookId) {
        return FACTORY.create(new バックエンドは返却を記録する(bookId));
      }
    }

    /** goals のシーン */
    sealed interface Goals extends ReturnBook, Scenes.Goal {
      record フロントエンドは返却を表示する(String returnedAt) implements Goals {}

      static Usecase<ReturnBook, ResponseDirective> フロントエンドは返却を表示する(String returnedAt) {
        return FACTORY.create(new フロントエンドは返却を表示する(returnedAt));
      }
    }
  }
}
