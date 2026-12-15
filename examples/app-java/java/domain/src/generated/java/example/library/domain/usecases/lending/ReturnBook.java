// 生成物。手で直さない（robustive scaffold で作り直す）。定義: src/domain/usecases/lending/returnBook.ts
package example.library.domain.usecases.lending;

import example.library.domain.models.BookId;
import robustive.Scene;
import robustive.Usecase;

/** usecase: 本を返す（入口は、まだ書いていない） */
public sealed interface ReturnBook extends Scene {

  /** ユースケースの名前（lending.returnBook） */
  Usecase USECASE = new Usecase("lending", "returnBook");

  /** basics のシーン */
  sealed interface Basics extends ReturnBook, Scene.Basic {}

  /** goals のシーン */
  sealed interface Goals extends ReturnBook, Scene.Goal {}

  record ユーザは本を返す(BookId bookId) implements Basics {}

  record バックエンドは返却を記録する(BookId bookId) implements Basics {}

  record フロントエンドは返却を表示する(String returnedAt) implements Goals {}
}
