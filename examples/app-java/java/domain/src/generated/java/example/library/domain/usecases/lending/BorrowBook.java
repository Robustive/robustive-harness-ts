// 生成物。手で直さない（robustive scaffold で作り直す）。定義: src/domain/usecases/lending/borrowBook.ts
package example.library.domain.usecases.lending;

import example.library.domain.models.Availability;
import example.library.domain.models.BookId;
import example.library.domain.models.Loan;
import example.library.domain.models.MemberId;
import robustive.Scene;
import robustive.Usecase;

/** usecase: 本を借りる（会員が、棚の本を借りる。貸し出し中なら、予約になる） */
public sealed interface BorrowBook extends Scene {

  /** ユースケースの名前（lending.borrowBook） */
  Usecase USECASE = new Usecase("lending", "borrowBook");

  /** basics のシーン */
  sealed interface Basics extends BorrowBook, Scene.Basic {}

  /** alternatives のシーン */
  sealed interface Alternatives extends BorrowBook, Scene.Alternative {}

  /** goals のシーン */
  sealed interface Goals extends BorrowBook, Scene.Goal {}

  /** 会員が、本の画面で「借りる」を押す */
  record ユーザは本を借りる(BookId bookId) implements Basics {}

  record バックエンドは貸し出しを記録する(BookId bookId, MemberId memberId) implements Basics {}

  record 貸し出し中の場合_バックエンドは予約を受け付ける(BookId bookId, MemberId memberId, Availability availability)
      implements Alternatives {}

  record フロントエンドは貸し出しを表示する(Loan loan) implements Goals {}

  record 貸し出し中の場合_フロントエンドは予約の順番を表示する(貸し出し中の場合_フロントエンドは予約の順番を表示する.Reservation reservation)
      implements Goals {

    /**
     * @param position 待っている人の中の、順番（1 から）
     * @param pickupBy 取り置きの期限（まだ決まっていなければ null）
     */
    public record Reservation(long position, String pickupBy) {}
  }
}
