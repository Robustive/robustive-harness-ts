// 生成物。手で直さない（robustive scaffold で作り直す）。定義: contract/scenes.json
package example.library.domain.usecases;

import example.library.domain.usecases.lending.BorrowBook;
import example.library.domain.usecases.lending.BorrowBookCourses;
import example.library.domain.usecases.lending.RemindOverdueLoans;
import example.library.domain.usecases.lending.RemindOverdueLoansCourses;
import example.library.domain.usecases.lending.ReturnBook;
import example.library.domain.usecases.lending.ReturnBookCourses;
import io.github.robustive.RawValues;
import io.github.robustive.Robustive;
import io.github.robustive.Scenario;
import io.github.robustive.ScenarioDelegate;
import io.github.robustive.ScenarioFactory;
import io.github.robustive.Scene;
import io.github.robustive.Usecase;
import java.util.Objects;
import java.util.Optional;
import java.util.function.Supplier;
import java.util.function.UnaryOperator;

/**
 * ユースケースを流す入口（実行の仕組みの {@code Robustive} を継ぐ）。
 * {@code R.<ドメイン>.<ユースケース>.<コース>.<シーン>(値)} で、流せる {@code Usecase} を作る。
 * 名前と生の値からは {@code usecaseFrom}（振る舞いは {@link Delegates} で渡す。返る {@code Usecase} は、指示の型が付いたまま）。
 * 載せるのは、全部のユースケース（定義の順）。フロントの中だけのユースケースは、{@code usecaseFrom} だけ
 * （{@code FrontendOnlyDelegate} を渡す。{@link Requirements} と {@link Delegates} に、欄は無い）。
 */
public final class R extends Robustive {

  /** ドメイン catalog */
  public final Catalog catalog;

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
    this.catalog = new Catalog();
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
   * ユースケースごとの、振る舞いの作り方（ドメインごとに入れ子）。{@code R} の {@code usecaseFrom} に渡す。フィールドごとに
   * 型が決まっているので、取り違えると、コンパイルの誤り。名前が見つかったユースケースの {@code Supplier} だけが、1 回呼ばれる
   */
  public record Delegates(Lending lending) {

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
  }

  /**
   * 名前と生の値から、入口から始める {@code Usecase} を作り、そのユースケースの振る舞いを {@code delegates} から渡す
   * （指示の型が付いたまま返る）。ドメインかユースケースの名前が null か、登録に無ければ、空
   * （{@code Supplier} は呼ばない）。見つかれば、そのユースケースの {@code Supplier} だけを、1 回呼ぶ
   */
  public Optional<Usecase<?, ResponseDirective>> usecaseFrom(
      String domain,
      String usecase,
      String course,
      String sceneName,
      RawValues raw,
      Delegates delegates) {
    Objects.requireNonNull(delegates, "delegates");
    return switch (domain) {
      case "catalog" ->
          switch (usecase) {
            case "searchBooks" ->
                Optional.of(
                    this.catalog.searchBooksFactory
                        .usecaseFrom(course, sceneName, raw)
                        .set(new FrontendOnlyDelegate()));
            case null, default -> Optional.empty();
          };
      case "lending" ->
          switch (usecase) {
            case "borrowBook" ->
                Optional.of(
                    this.lending.borrowBookFactory
                        .usecaseFrom(course, sceneName, raw)
                        .set(delegates.lending().borrowBook().get()));
            case "returnBook" ->
                Optional.of(
                    this.lending.returnBookFactory
                        .usecaseFrom(course, sceneName, raw)
                        .set(delegates.lending().returnBook().get()));
            case "remindOverdueLoans" ->
                Optional.of(
                    this.lending.remindOverdueLoansFactory
                        .usecaseFrom(course, sceneName, raw)
                        .set(delegates.lending().remindOverdueLoans().get()));
            case null, default -> Optional.empty();
          };
      case null, default -> Optional.empty();
    };
  }

  /** ドメイン catalog */
  public final class Catalog {

    /** catalog.searchBooks の {@code register} の結果（フロントの中だけ。{@code usecaseFrom} が使う） */
    private final UsecaseFactory<Scene, ResponseDirective> searchBooksFactory;

    private Catalog() {
      this.searchBooksFactory = register("catalog", "searchBooks", Scenario::new);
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

    /** lending.borrowBook の {@code register} の結果（コースの型と、{@code usecaseFrom} が使う） */
    private final UsecaseFactory<BorrowBook, ResponseDirective> borrowBookFactory;

    /** lending.returnBook の {@code register} の結果（コースの型と、{@code usecaseFrom} が使う） */
    private final UsecaseFactory<ReturnBook, ResponseDirective> returnBookFactory;

    /** lending.remindOverdueLoans の {@code register} の結果（コースの型と、{@code usecaseFrom} が使う） */
    private final UsecaseFactory<RemindOverdueLoans, ResponseDirective> remindOverdueLoansFactory;

    private Lending(Requirements.Lending requirements) {
      this.borrowBookFactory = register("lending", "borrowBook", requirements.borrowBook());
      this.borrowBook = new BorrowBookCourses(this.borrowBookFactory);
      this.returnBookFactory = register("lending", "returnBook", requirements.returnBook());
      this.returnBook = new ReturnBookCourses(this.returnBookFactory);
      this.remindOverdueLoansFactory =
          register("lending", "remindOverdueLoans", requirements.remindOverdueLoans());
      this.remindOverdueLoans = new RemindOverdueLoansCourses(this.remindOverdueLoansFactory);
    }
  }
}
