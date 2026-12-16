// 生成物。手で直さない（robustive scaffold で作り直す）。定義: contract/scenes.json
package example.library.domain.usecases;

import example.library.domain.usecases.lending.BorrowBook;
import example.library.domain.usecases.lending.BorrowBookCourses;
import example.library.domain.usecases.lending.RemindOverdueLoans;
import example.library.domain.usecases.lending.RemindOverdueLoansCourses;
import example.library.domain.usecases.lending.ReturnBook;
import example.library.domain.usecases.lending.ReturnBookCourses;
import io.github.robustive.DelegateProvider;
import io.github.robustive.Robustive;
import io.github.robustive.Scenario;
import io.github.robustive.ScenarioDelegate;
import io.github.robustive.ScenarioFactory;
import java.util.Objects;
import java.util.function.Supplier;
import java.util.function.UnaryOperator;

/**
 * ユースケースを流す入口（実行の仕組みの {@code Robustive} を継ぐ）。
 * {@code R.<ドメイン>.<ユースケース>.<コース>.<シーン>(値)} で、流せる {@code Usecase} を作る。
 * 名前と生の値からは {@code usecaseFrom}（振る舞いは {@link Delegates} で渡す）。
 * 載せるのは、言語をまたぐユースケース（定義の順）。
 */
public final class R extends Robustive {

  /** ドメイン lending */
  public final Lending lending;

  /** 振る舞いは、流す前に {@code set} で渡す形（どのユースケースも、素の {@code Scenario}） */
  public R() {
    this(Requirements.plain());
  }

  /** ユースケースごとに、{@code Scenario} の作り方を渡す形 */
  public R(Requirements requirements) {
    super();
    Objects.requireNonNull(requirements, "requirements");
    this.lending = new Lending(requirements.lending());
  }

  /**
   * ユースケースごとの、{@code Scenario} の作り方（ドメインごとに入れ子）。書かなければ、素の {@code Scenario}
   * （振る舞いは {@code set} で渡す）
   */
  public record Requirements(Lending lending) {

    public Requirements {
      Objects.requireNonNull(lending, "lending");
    }

    /** どのユースケースも、素の {@code Scenario} */
    public static Requirements plain() {
      return new Requirements(Lending.plain());
    }

    /** ドメイン lending の作り方を変える */
    public Requirements withLending(UnaryOperator<Lending> change) {
      return new Requirements(change.apply(this.lending));
    }

    /** ドメイン lending の、ユースケースごとの {@code Scenario} の作り方 */
    public record Lending(
        ScenarioFactory<BorrowBook, ResponseDirective> borrowBook,
        ScenarioFactory<ReturnBook, ResponseDirective> returnBook,
        ScenarioFactory<RemindOverdueLoans, ResponseDirective> remindOverdueLoans) {
      public Lending {
        Objects.requireNonNull(borrowBook, "borrowBook");
        Objects.requireNonNull(returnBook, "returnBook");
        Objects.requireNonNull(remindOverdueLoans, "remindOverdueLoans");
      }

      /** どのユースケースも、素の {@code Scenario} */
      public static Lending plain() {
        return new Lending(Scenario::new, Scenario::new, Scenario::new);
      }

      public Lending withBorrowBook(
          ScenarioFactory<BorrowBook, ResponseDirective> scenarioFactory) {
        return new Lending(scenarioFactory, this.returnBook, this.remindOverdueLoans);
      }

      public Lending withReturnBook(
          ScenarioFactory<ReturnBook, ResponseDirective> scenarioFactory) {
        return new Lending(this.borrowBook, scenarioFactory, this.remindOverdueLoans);
      }

      public Lending withRemindOverdueLoans(
          ScenarioFactory<RemindOverdueLoans, ResponseDirective> scenarioFactory) {
        return new Lending(this.borrowBook, this.returnBook, scenarioFactory);
      }
    }
  }

  /**
   * ユースケースごとの、振る舞いの作り方（ドメインごとに入れ子）。{@code usecaseFrom} に渡す。フィールドごとに型が
   * 決まっているので、取り違えると、コンパイルの誤り。名前が見つかったユースケースの {@code Supplier} だけが、1 回呼ばれる
   */
  public record Delegates(Lending lending) implements DelegateProvider {

    public Delegates {
      Objects.requireNonNull(lending, "lending");
    }

    /** ドメイン lending の、ユースケースごとの振る舞いの作り方 */
    public record Lending(
        Supplier<ScenarioDelegate<BorrowBook, ResponseDirective>> borrowBook,
        Supplier<ScenarioDelegate<ReturnBook, ResponseDirective>> returnBook,
        Supplier<ScenarioDelegate<RemindOverdueLoans, ResponseDirective>> remindOverdueLoans) {
      public Lending {
        Objects.requireNonNull(borrowBook, "borrowBook");
        Objects.requireNonNull(returnBook, "returnBook");
        Objects.requireNonNull(remindOverdueLoans, "remindOverdueLoans");
      }
    }

    @Override
    public ScenarioDelegate<?, ?> delegateFor(String domain, String usecase) {
      return switch (domain) {
        case "lending" ->
            switch (usecase) {
              case "borrowBook" -> this.lending.borrowBook().get();
              case "returnBook" -> this.lending.returnBook().get();
              case "remindOverdueLoans" -> this.lending.remindOverdueLoans().get();
              default -> throw new IllegalStateException("登録に無い: " + domain + "." + usecase);
            };
        default -> throw new IllegalStateException("登録に無い: " + domain + "." + usecase);
      };
    }
  }

  /** ドメイン lending */
  public final class Lending {

    /** 本を借りる（lending.borrowBook） */
    public final BorrowBookCourses borrowBook;

    /** 本を返す（lending.returnBook） */
    public final ReturnBookCourses returnBook;

    /** 延滞を知らせる（lending.remindOverdueLoans） */
    public final RemindOverdueLoansCourses remindOverdueLoans;

    private Lending(Requirements.Lending requirements) {
      this.borrowBook =
          new BorrowBookCourses(register("lending", "borrowBook", requirements.borrowBook()));
      this.returnBook =
          new ReturnBookCourses(register("lending", "returnBook", requirements.returnBook()));
      this.remindOverdueLoans =
          new RemindOverdueLoansCourses(
              register("lending", "remindOverdueLoans", requirements.remindOverdueLoans()));
    }
  }
}
