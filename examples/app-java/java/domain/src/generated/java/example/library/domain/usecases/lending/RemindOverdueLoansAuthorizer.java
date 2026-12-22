// 生成物。手で直さない（robustive scaffold で作り直す）。定義: src/domain/usecases/lending/remindOverdueLoans.ts
package example.library.domain.usecases.lending;

import example.library.domain.actors.ActorKind;
import io.github.robustive.Actor;

/**
 * 延滞を知らせる（lending.remindOverdueLoans）を、始めてよいかを確かめる関数（定義の {@code static authorizations}）。
 * {@code RemindOverdueLoans.FACTORY} が持つ
 */
public final class RemindOverdueLoansAuthorizer {
  private RemindOverdueLoansAuthorizer() {}

  /**
   * アクターの種別が、コース {@code course} のシーン {@code sceneName} から始めてよいか。種別が {@code ActorKind} でなければ
   * （知らない enum、null）、断る。並びに無い種別は、断る
   */
  public static boolean canAuthorize(Actor actor, String course, String sceneName) {
    if (!(actor.kind() instanceof ActorKind kind)) {
      return false;
    }
    return switch (kind) {
      case scheduler ->
          switch (course + "." + sceneName) {
            case "basics.サービスは延滞を確かめる" -> true;
            default -> false;
          };
      case nobody, member, librarian -> false;
    };
  }
}
