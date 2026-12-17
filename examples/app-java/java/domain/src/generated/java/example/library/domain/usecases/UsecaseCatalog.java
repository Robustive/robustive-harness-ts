// 生成物。手で直さない（robustive scaffold で作り直す）。定義: contract/scenes.json
package example.library.domain.usecases;

import io.github.robustive.Course;
import java.util.List;
import java.util.Objects;
import java.util.Optional;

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
   * @param domain ドメインの名前
   * @param usecase ユースケースの名前
   * @param frontendOnly フロントの中だけのユースケースか（Java に、シーンの型と振る舞いが無い）
   * @param entries 入口（定義の順。フロントの中だけなら、空）
   */
  public record Item(String domain, String usecase, boolean frontendOnly, List<Entry> entries) {}

  /** 全部のユースケース（定義の順） */
  public static final List<Item> ALL =
      List.of(
          // catalog.searchBooks（フロントの中だけ）
          new Item("catalog", "searchBooks", true, List.of()),
          // lending.borrowBook
          new Item(
              "lending",
              "borrowBook",
              false,
              List.of(new Entry(Course.basics, "バックエンドは貸し出しを記録する"))),
          // lending.remindOverdueLoans
          new Item(
              "lending",
              "remindOverdueLoans",
              false,
              List.of(new Entry(Course.basics, "サービスは延滞を確かめる"))),
          // lending.returnBook
          new Item("lending", "returnBook", false, List.of()));

  private UsecaseCatalog() {}

  /** ドメインと、ユースケースの名前から引く（外から来た名前でよい）。無ければ空 */
  public static Optional<Item> find(String domain, String usecase) {
    Objects.requireNonNull(domain, "domain");
    Objects.requireNonNull(usecase, "usecase");
    return ALL.stream()
        .filter(item -> item.domain().equals(domain))
        .filter(item -> item.usecase().equals(usecase))
        .findFirst();
  }
}
