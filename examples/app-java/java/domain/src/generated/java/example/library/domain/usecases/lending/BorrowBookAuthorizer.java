// 生成物。手で直さない（robustive scaffold で作り直す）。定義: src/domain/usecases/lending/borrowBook.ts
package example.library.domain.usecases.lending;

import example.library.domain.actors.ActorKind;
import io.github.robustive.Actor;

/**
 * 本を借りる（lending.borrowBook）を、始めてよいかを確かめる関数（定義の {@code static authorizations}）。
 * {@code BorrowBook.FACTORY} が持つ
 */
public final class BorrowBookAuthorizer {
  private BorrowBookAuthorizer() {}

  /**
   * アクターの種別が、コース {@code course} のシーン {@code sceneName} から始めてよいか。種別が {@code ActorKind} でなければ
   * （知らない enum、null）、断る。並びに無い種別は、断る
   */
  public static boolean canAuthorize(Actor actor, String course, String sceneName) {
    if (!(actor.kind() instanceof ActorKind kind)) {
      return false;
    }
    return switch (kind) {
      case member ->
          switch (course + "." + sceneName) {
            case "basics.ユーザは本を借りる", "basics.バックエンドは貸し出しを記録する" -> true;
            default -> false;
          };
      case librarian ->
          switch (course + "." + sceneName) {
            case "basics.ユーザは本を借りる", "basics.バックエンドは貸し出しを記録する" -> true;
            default -> false;
          };
      case nobody, scheduler -> false;
    };
  }
}
