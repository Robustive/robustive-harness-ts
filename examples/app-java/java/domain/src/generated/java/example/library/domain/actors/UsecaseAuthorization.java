// 生成物。手で直さない（robustive scaffold で作り直す）。定義: src/domain/actors/usecaseAuthorization.ts
package example.library.domain.actors;

import java.util.Map;
import java.util.Objects;
import java.util.Set;
import robustive.Usecase;

/**
 * ユースケースごとに、どのアクターの種別が始められるか（TypeScript の {@code USECASE_AUTHORIZATION}）。ここで決めるのは、
 * ユースケース × 種別の粒度まで。引数に対する権限は、入口と、振る舞いが確かめる
 */
public final class UsecaseAuthorization {

  /** ユースケース → 始められる種別 */
  private static final Map<Usecase, Set<ActorKind>> TABLE =
      Map.ofEntries(
          Map.entry(
              new Usecase("catalog", "searchBooks"),
              Set.of(ActorKind.nobody, ActorKind.member, ActorKind.librarian)),
          Map.entry(
              new Usecase("lending", "borrowBook"), Set.of(ActorKind.member, ActorKind.librarian)),
          Map.entry(
              new Usecase("lending", "returnBook"), Set.of(ActorKind.member, ActorKind.librarian)),
          Map.entry(new Usecase("lending", "remindOverdueLoans"), Set.of(ActorKind.scheduler)));

  private UsecaseAuthorization() {}

  /** 種別 {@code kind} が、ユースケース {@code usecase} を始められるか。表に無いユースケースは、始められない */
  public static boolean isAllowed(ActorKind kind, Usecase usecase) {
    Objects.requireNonNull(kind, "kind");
    Objects.requireNonNull(usecase, "usecase");
    return TABLE.getOrDefault(usecase, Set.of()).contains(kind);
  }
}
