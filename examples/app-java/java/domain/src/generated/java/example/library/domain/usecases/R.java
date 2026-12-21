// 生成物。手で直さない（robustive scaffold で作り直す）。定義: contract/scenes.json
package example.library.domain.usecases;

import example.library.domain.usecases.lending.BorrowBookUsecase;
import example.library.domain.usecases.lending.RemindOverdueLoansUsecase;
import example.library.domain.usecases.lending.ReturnBookUsecase;
import io.github.robustive.UsecaseFactoryMap;

/**
 * ユースケースの名前の入れ物（インスタンスを作らない）。{@code R.<ドメイン>.<ユースケース>.<コース>.<シーン>(値)} で、
 * 流せる {@code Usecase} を作る（{@code new} を付けると、シーンの値）。外から来た名前で引くときは {@link #FACTORIES}。
 * 載せるのは、言語をまたぐユースケース（定義の順）。
 */
public final class R {
  private R() {}

  /** ドメイン lending */
  public interface Lending
      extends BorrowBookUsecase, RemindOverdueLoansUsecase, ReturnBookUsecase {}

  /** {@code FACTORY} の一覧（外から来た名前で引く） */
  public static final UsecaseFactoryMap<ResponseDirective> FACTORIES =
      UsecaseFactoryMap.of(
          Lending.BorrowBook.FACTORY,
          Lending.RemindOverdueLoans.FACTORY,
          Lending.ReturnBook.FACTORY);
}
