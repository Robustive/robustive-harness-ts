// 生成物。手で直さない（robustive scaffold で作り直す）。定義: src/domain/usecases/lending/returnBook.ts
package example.library.application.behaviors.lending;

import example.library.domain.actors.Actor;
import example.library.domain.usecases.ResponseDirective;
import example.library.domain.usecases.lending.ReturnBook;
import java.util.Objects;
import robustive.Choreography;
import robustive.Context;
import robustive.RawValues;
import robustive.SceneNotFound;
import robustive.ShouldNotRunHere;
import robustive.Usecase;

/**
 * 本を返す（lending.returnBook）の、バックエンドの振る舞いの枠。
 * 手書きの {@code ReturnBookBehavior} が継いで、abstract のメソッドを書く。入口は、まだ無い（behavior に入口の型を書いてから、robustive scaffold を流し直す）。
 */
public abstract class ReturnBookBehaviorBase
    implements Choreography<ReturnBook, ResponseDirective> {

  /** 流すアクター */
  protected final Actor actor;

  protected ReturnBookBehaviorBase(Actor actor) {
    this.actor = Objects.requireNonNull(actor, "actor");
  }

  /** basics: バックエンドは返却を記録する */
  protected abstract Context<ReturnBook, ResponseDirective> バックエンドは返却を記録する(
      ReturnBook.バックエンドは返却を記録する scene) throws Exception;

  @Override
  public final Usecase usecase() {
    return ReturnBook.USECASE;
  }

  /** バックエンドのシーンは、手書きのメソッドへ。フロントのシーンは、ここでは動かない。goals は、流さない */
  @Override
  public final Context<ReturnBook, ResponseDirective> next(ReturnBook scene) throws Exception {
    return switch (scene) {
      case ReturnBook.ユーザは本を返す s -> throw new ShouldNotRunHere(usecase().pathOf(s));
      case ReturnBook.バックエンドは返却を記録する s -> バックエンドは返却を記録する(s);
      case ReturnBook.Goals g ->
          throw new IllegalStateException("goals は流さない: " + usecase().pathOf(g));
    };
  }

  /**
   * 入口: 道のコースと、シーンの名前の、両方で引く。定義のコースと合わない組（goals、知らないコース、入口の無い
   * 名前）は、無いシーン。TypeScript の {@code backendScenarioDelegate} は、名前だけで引く（わざと違える）
   */
  @Override
  public final Context<ReturnBook, ResponseDirective> entry(
      String course, String sceneName, RawValues raw) throws Exception {
    throw new SceneNotFound(usecase().entryPathOf(course, sceneName));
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
