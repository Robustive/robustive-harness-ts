// 生成物。手で直さない（robustive scaffold で作り直す）。定義: contract/scenes.json
package example.library.domain.usecases;

import java.util.List;
import java.util.Objects;
import java.util.Optional;
import robustive.Course;
import robustive.Usecase;

/** ユースケースの一覧（ドメイン、名前、入口、フロントの中だけか）。定義（{@code requirements}）の順 */
public final class UsecaseCatalog {

  /**
   * 入口
   *
   * @param course コース（basics か alternatives）
   * @param scene シーンの名前（定義の日本語のまま）
   */
  public record Entry(Course course, String scene) {}

  /**
   * 1 つのユースケース
   *
   * @param usecase ドメインと、名前
   * @param frontendOnly フロントの中だけのユースケースか（Java に、シーンの型と振る舞いが無い）
   * @param entries 入口（定義の順。フロントの中だけなら、空）
   */
  public record Item(Usecase usecase, boolean frontendOnly, List<Entry> entries) {}

  /** 全部のユースケース（定義の順） */
  public static final List<Item> ALL =
      List.of(
          // catalog.searchBooks（フロントの中だけ）
          new Item(new Usecase("catalog", "searchBooks"), true, List.of()),
          // lending.borrowBook
          new Item(
              new Usecase("lending", "borrowBook"),
              false,
              List.of(new Entry(Course.basics, "バックエンドは貸し出しを記録する"))),
          // lending.returnBook
          new Item(new Usecase("lending", "returnBook"), false, List.of()),
          // lending.remindOverdueLoans
          new Item(
              new Usecase("lending", "remindOverdueLoans"),
              false,
              List.of(new Entry(Course.basics, "サービスは延滞を確かめる"))));

  private UsecaseCatalog() {}

  /** ドメインと、ユースケースの名前から引く（外から来た名前でよい）。無ければ空 */
  public static Optional<Item> find(String domain, String usecase) {
    Objects.requireNonNull(domain, "domain");
    Objects.requireNonNull(usecase, "usecase");
    return ALL.stream()
        .filter(item -> item.usecase().domain().equals(domain))
        .filter(item -> item.usecase().name().equals(usecase))
        .findFirst();
  }
}
