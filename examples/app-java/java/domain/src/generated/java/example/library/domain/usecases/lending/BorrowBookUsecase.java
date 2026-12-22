// 生成物。手で直さない（robustive scaffold で作り直す）。定義: src/domain/usecases/lending/borrowBook.ts
package example.library.domain.usecases.lending;

import example.library.domain.models.Availability;
import example.library.domain.models.BookId;
import example.library.domain.models.Loan;
import example.library.domain.models.MemberReadAccess;
import example.library.domain.usecases.ResponseDirective;
import io.github.robustive.Scenes;
import io.github.robustive.Usecase;
import io.github.robustive.UsecaseFactory;

/** lending.borrowBook の入れ物（シーンの型と {@code FACTORY}）。{@code R} のドメインの interface が継ぐ */
public interface BorrowBookUsecase {

  /** usecase: 本を借りる（会員が、棚の本を借りる。貸し出し中なら、予約になる） */
  sealed interface BorrowBook extends Scenes {

    /** 名前と、始めてよいかを確かめる関数（定義の static authorizations） */
    UsecaseFactory<BorrowBook, ResponseDirective> FACTORY =
        UsecaseFactory.of("lending", "borrowBook", BorrowBookAuthorizer::canAuthorize);

    /** basics のシーン */
    sealed interface Basics extends BorrowBook, Scenes.Basic {
      /** 会員が、本の画面で「借りる」を押す */
      record ユーザは本を借りる(BookId bookId) implements Basics {}

      record バックエンドは貸し出しを記録する(BookId bookId) implements Basics {}

      static Usecase<BorrowBook, ResponseDirective> ユーザは本を借りる(BookId bookId) {
        return FACTORY.create(new ユーザは本を借りる(bookId));
      }

      static Usecase<BorrowBook, ResponseDirective> バックエンドは貸し出しを記録する(BookId bookId) {
        return FACTORY.create(new バックエンドは貸し出しを記録する(bookId));
      }
    }

    /** alternatives のシーン */
    sealed interface Alternatives extends BorrowBook, Scenes.Alternative {
      /** @param member 会員を確かめた証拠（記録のシーンで、アクターから引いて確かめたもの） */
      record 貸し出し中の場合_バックエンドは予約を受け付ける(
          BookId bookId, MemberReadAccess member, Availability availability)
          implements Alternatives {}

      static Usecase<BorrowBook, ResponseDirective> 貸し出し中の場合_バックエンドは予約を受け付ける(
          BookId bookId, MemberReadAccess member, Availability availability) {
        return FACTORY.create(new 貸し出し中の場合_バックエンドは予約を受け付ける(bookId, member, availability));
      }
    }

    /** goals のシーン */
    sealed interface Goals extends BorrowBook, Scenes.Goal {
      record フロントエンドは貸し出しを表示する(Loan loan) implements Goals {}

      record 貸し出し中の場合_フロントエンドは予約の順番を表示する(貸し出し中の場合_フロントエンドは予約の順番を表示する.Reservation reservation)
          implements Goals {

        /**
         * @param position 待っている人の中の、順番（1 から）
         * @param pickupBy 取り置きの期限（まだ決まっていなければ null）
         */
        public record Reservation(long position, String pickupBy) {}
      }

      static Usecase<BorrowBook, ResponseDirective> フロントエンドは貸し出しを表示する(Loan loan) {
        return FACTORY.create(new フロントエンドは貸し出しを表示する(loan));
      }

      static Usecase<BorrowBook, ResponseDirective> 貸し出し中の場合_フロントエンドは予約の順番を表示する(
          貸し出し中の場合_フロントエンドは予約の順番を表示する.Reservation reservation) {
        return FACTORY.create(new 貸し出し中の場合_フロントエンドは予約の順番を表示する(reservation));
      }
    }
  }
}
