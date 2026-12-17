// 生成物。手で直さない（robustive scaffold で作り直す）。定義: src/domain/actors/usecaseAuthorization.ts
package example.library.domain.actors;

import java.util.Map;
import java.util.Objects;
import java.util.Set;

/**
 * ユースケースごとに、どのアクターの種別が始められるか（TypeScript の {@code USECASE_AUTHORIZATION}）。ここで決めるのは、
 * ユースケース × 種別の粒度まで。引数に対する権限は、入口と、振る舞いが確かめる
 */
public final class UsecaseAuthorization {

  /** ドメインと、ユースケースの名前の組（表の鍵） */
  private record Key(String domain, String usecase) {}

  /** ユースケース → 始められる種別 */
  private static final Map<Key, Set<ActorKind>> TABLE =
      Map.ofEntries(
          Map.entry(
              new Key("catalog", "searchBooks"),
              Set.of(ActorKind.nobody, ActorKind.member, ActorKind.librarian)),
          Map.entry(
              new Key("lending", "borrowBook"), Set.of(ActorKind.member, ActorKind.librarian)),
          Map.entry(new Key("lending", "remindOverdueLoans"), Set.of(ActorKind.scheduler)),
          Map.entry(
              new Key("lending", "returnBook"), Set.of(ActorKind.member, ActorKind.librarian)));

  private UsecaseAuthorization() {}

  /**
   * 種別 {@code kind} が、ドメイン {@code domain} のユースケース {@code usecase} を始められるか（外から来た名前でよい）。表に
   * 無いユースケースは、始められない
   */
  public static boolean isAllowed(ActorKind kind, String domain, String usecase) {
    Objects.requireNonNull(kind, "kind");
    Objects.requireNonNull(domain, "domain");
    Objects.requireNonNull(usecase, "usecase");
    return TABLE.getOrDefault(new Key(domain, usecase), Set.of()).contains(kind);
  }
}
