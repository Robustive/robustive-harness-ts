// 生成物。手で直さない（robustive scaffold で作り直す）。定義: src/domain/usecases/lending/returnBook.ts
package example.library.application.behaviors.lending;

import example.library.domain.usecases.ResponseDirective;
import example.library.domain.usecases.lending.ReturnBook;
import io.github.robustive.Actor;
import io.github.robustive.Context;
import io.github.robustive.RawValues;
import io.github.robustive.Scenario;
import io.github.robustive.ScenarioDelegate;
import io.github.robustive.SceneNotFound;
import io.github.robustive.ShouldNotRunHere;
import io.github.robustive.Usecase;

/**
 * 本を返す（lending.returnBook）の、バックエンドの振る舞いの枠。
 * 手書きの {@code ReturnBookBehavior} が継いで、abstract のメソッドを書く。
 * アクターは、{@link #next} と {@link #entry} の引数で受けて、シーンごとのメソッドに渡す。
 * 入口は、まだ無い（behavior に入口の型を書いてから、robustive scaffold を流し直す）。
 */
public abstract class ReturnBookBehaviorBase
    implements ScenarioDelegate<ReturnBook, ResponseDirective> {

  /** basics: バックエンドは返却を記録する */
  protected abstract Context<ReturnBook, ResponseDirective> バックエンドは返却を記録する(
      ReturnBook.バックエンドは返却を記録する scene, Actor actor) throws Exception;

  /** アクターが、このユースケースを始めてよいか（アクターの {@code isAuthorizedTo} に問う） */
  @Override
  public final boolean authorize(Actor actor, String domain, String usecase) {
    return actor.isAuthorizedTo(domain, usecase);
  }

  /** バックエンドのシーンは、手書きのメソッドへ。フロントのシーンは、ここでは動かない。goals は、流さない */
  @Override
  public final Context<ReturnBook, ResponseDirective> next(
      Context<ReturnBook, ResponseDirective> to,
      Actor actor,
      Scenario<ReturnBook, ResponseDirective> scenario) throws Exception {
    return switch (to.scene()) {
      case ReturnBook.ユーザは本を返す s ->
          throw new ShouldNotRunHere(Usecase.pathOf(scenario.domain(), scenario.usecase(), s));
      case ReturnBook.バックエンドは返却を記録する s -> バックエンドは返却を記録する(s, actor);
      case ReturnBook.Goals g ->
          throw new IllegalStateException(
              "goals は流さない: " + Usecase.pathOf(scenario.domain(), scenario.usecase(), g));
    };
  }

  /**
   * 入口: 道のコースと、シーンの名前の、両方で引く。定義のコースと合わない組（goals、知らないコース、入口の無い
   * 名前）は、無いシーン。TypeScript の {@code backendScenarioDelegate} は、名前だけで引く（わざと違える）
   */
  @Override
  public final Context<ReturnBook, ResponseDirective> entry(
      String course,
      String sceneName,
      RawValues raw,
      Actor actor,
      Scenario<ReturnBook, ResponseDirective> scenario) throws Exception {
    throw new SceneNotFound(
        Usecase.entryPathOf(scenario.domain(), scenario.usecase(), course, sceneName));
  }

  /** 指示を添えない（次のシーンへ進むか、ゴールで止まる） */
  protected static Context<ReturnBook, ResponseDirective> just(ReturnBook scene) {
    return Context.just(scene);
  }

  /** 指示を添える（シナリオは、ここで止まる） */
  protected static Context<ReturnBook, ResponseDirective> withDirective(
      ReturnBook scene, ResponseDirective directive) {
    return Context.withDirective(scene, directive);
  }

  /** ゴールに、応答の状態の番号を添える（{@code ResponseDirective.responseWith}） */
  protected static Context<ReturnBook, ResponseDirective> withStatus(
      ReturnBook.Goals goal, long statusCode) {
    return Context.withDirective(goal, new ResponseDirective.responseWith(statusCode));
  }
}
