// 生成物。手で直さない（robustive scaffold で作り直す）。定義: contract/scenes.json
package example.library.domain.usecases;

import io.github.robustive.Actor;
import io.github.robustive.Context;
import io.github.robustive.Scenario;
import io.github.robustive.ScenarioDelegate;
import io.github.robustive.Scene;
import io.github.robustive.Usecase;

/**
 * フロントの中だけのユースケース（Java に、シーンの型と振る舞いが無い）の委譲。{@code R} の {@code usecaseFrom} が渡す。
 * 入口を持たないので、どのシーンから始めても、無いシーン（実行の仕組みの {@code ScenarioDelegate#entry} の既定）。
 * 流す前に、アクターの権限の表を確かめる。
 */
public final class FrontendOnlyDelegate implements ScenarioDelegate<Scene, ResponseDirective> {

  /** 始めてよいか: アクターの権限の表（{@code Actor#isAuthorizedTo}） */
  @Override
  public boolean authorize(Actor actor, String domain, String usecase) {
    return actor.isAuthorizedTo(domain, usecase);
  }

  /** 入口が無いので、ここへは来ない */
  @Override
  public Context<Scene, ResponseDirective> next(
      Context<Scene, ResponseDirective> to,
      Actor actor,
      Scenario<Scene, ResponseDirective> scenario) {
    throw new IllegalStateException(
        "フロントの中だけのユースケースは、流さない: "
            + Usecase.pathOf(scenario.domain(), scenario.usecase(), to.scene()));
  }
}
